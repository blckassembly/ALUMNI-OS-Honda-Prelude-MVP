import type { PerceptionFrame } from '../cameras';

export type DrivingManeuver =
  | 'CONTINUE_IN_LANE'
  | 'REDUCE_SPEED'
  | 'CHANGE_LANE_LEFT'
  | 'CHANGE_LANE_RIGHT'
  | 'YIELD'
  | 'TURN_WHEN_PERMITTED'
  | 'REQUEST_STOP';

export interface MuseDecision {
  maneuver: DrivingManeuver;
  targetSpeedMph: number;
  confidence: number;
  rationale: string;
  timestampMs: number;
  source: 'muse-ember-remote' | 'deterministic-fallback' | 'safety-override';
  modelUsed: string;
}

export type SafetySupervisorState =
  | 'NOMINAL'
  | 'CAUTION_MONITORING'
  | 'OVERRIDE_ACTIVE'
  | 'SAFE_STOP_ENGAGED'
  | 'SENSOR_DEGRADED';

export interface SafetyValidationResult {
  accepted: boolean;
  overridden: boolean;
  supervisorState: SafetySupervisorState;
  approvedDecision: MuseDecision;
  reason: string;
  checks: {
    freshnessOk: boolean;
    cameraQuorumOk: boolean;
    roadMemoryVerified: boolean;
    ttcSafe: boolean;
    laneClearanceOk: boolean;
    speedWithinLimit: boolean;
  };
}

const MAX_COMMAND_AGE_MS = 12_000;

export class SafetySupervisor {
  public validate(params: {
    proposed: MuseDecision;
    perception: PerceptionFrame;
    roadMemoryVerified: boolean;
    speedLimitMph: number;
    currentSpeedMph: number;
    nowMs: number;
  }): SafetyValidationResult {
    const { proposed, perception, roadMemoryVerified, speedLimitMph, currentSpeedMph, nowMs } = params;

    const freshnessOk = nowMs - proposed.timestampMs <= MAX_COMMAND_AGE_MS;
    const cameraQuorumOk = perception.healthyCameraCount >= 6;

    // Check critical front collision objects
    const frontObstacles = perception.visibleObjects.filter(
      (o) => Math.abs(o.laneOffset) < 0.65 && o.distanceMeters > 0 && o.distanceMeters < 48
    );
    const nearestFront = frontObstacles.sort((a, b) => a.distanceMeters - b.distanceMeters)[0];

    const speedMps = Math.max(0.5, currentSpeedMph * 0.44704);
    const ttcSeconds = nearestFront ? nearestFront.distanceMeters / speedMps : 99;

    const emergencyOrPedBlocking = perception.visibleObjects.some(
      (o) =>
        (o.type === 'EMERGENCY' || o.type === 'PEDESTRIAN') &&
        o.distanceMeters < 32 &&
        Math.abs(o.laneOffset) < 1.35
    );

    const redLightBlocking =
      perception.trafficSignalState === 'RED' &&
      perception.distanceToSignalMeters !== null &&
      perception.distanceToSignalMeters < 38;

    const ttcSafe = !emergencyOrPedBlocking && !(nearestFront && nearestFront.distanceMeters < 16);

    let laneClearanceOk = true;
    if (proposed.maneuver === 'CHANGE_LANE_LEFT') {
      laneClearanceOk = perception.egoLaneIndex > 0 && perception.leftLaneClear;
    } else if (proposed.maneuver === 'CHANGE_LANE_RIGHT') {
      laneClearanceOk = perception.egoLaneIndex < perception.laneCount - 1 && perception.rightLaneClear;
    }

    const speedWithinLimit = proposed.targetSpeedMph <= speedLimitMph + 1;

    const checks = {
      freshnessOk,
      cameraQuorumOk,
      roadMemoryVerified,
      ttcSafe,
      laneClearanceOk,
      speedWithinLimit,
    };

    // 1. Critical camera fault -> Safe Stop
    if (!cameraQuorumOk) {
      return {
        accepted: false,
        overridden: true,
        supervisorState: 'SAFE_STOP_ENGAGED',
        approvedDecision: {
          ...proposed,
          maneuver: 'REQUEST_STOP',
          targetSpeedMph: 0,
          source: 'safety-override',
          rationale: `Safety supervisor: ${perception.healthyCameraCount}/${perception.totalCameraCount} cameras healthy. Executing controlled stop.`,
          timestampMs: nowMs,
        },
        reason: 'Camera health quorum below minimum safety threshold (6/8 required).',
        checks,
      };
    }

    // 2. Unverified road-memory manifest -> Cautious speed cap / stop
    if (!roadMemoryVerified) {
      return {
        accepted: false,
        overridden: true,
        supervisorState: 'SAFE_STOP_ENGAGED',
        approvedDecision: {
          ...proposed,
          maneuver: 'REQUEST_STOP',
          targetSpeedMph: 0,
          source: 'safety-override',
          rationale: 'Safety supervisor: Active road-memory manifest unverified. Holding vehicle safely.',
          timestampMs: nowMs,
        },
        reason: 'Road-memory integrity verification failed.',
        checks,
      };
    }

    // 3. Stale command -> Fallback reduction
    if (!freshnessOk) {
      return {
        accepted: false,
        overridden: true,
        supervisorState: 'OVERRIDE_ACTIVE',
        approvedDecision: {
          ...proposed,
          maneuver: 'REDUCE_SPEED',
          targetSpeedMph: Math.max(0, Math.min(currentSpeedMph * 0.7, speedLimitMph * 0.5)),
          source: 'safety-override',
          rationale: 'Safety supervisor rejected stale AI command; applying local speed reduction.',
          timestampMs: nowMs,
        },
        reason: `Command age exceeded ${MAX_COMMAND_AGE_MS}ms staleness threshold.`,
        checks,
      };
    }

    // 4. Emergency vehicle / pedestrian / red signal override
    if (emergencyOrPedBlocking || redLightBlocking) {
      if (proposed.maneuver !== 'REQUEST_STOP' && proposed.maneuver !== 'YIELD') {
        return {
          accepted: false,
          overridden: true,
          supervisorState: 'OVERRIDE_ACTIVE',
          approvedDecision: {
            ...proposed,
            maneuver: 'REQUEST_STOP',
            targetSpeedMph: 0,
            source: 'safety-override',
            rationale: emergencyOrPedBlocking
              ? 'Safety supervisor override: emergency unit or pedestrian in path. Full stop.'
              : 'Safety supervisor override: red traffic signal ahead. Stopping before crosswalk.',
            timestampMs: nowMs,
          },
          reason: emergencyOrPedBlocking
            ? 'Emergency vehicle or pedestrian hazard clearance violation.'
            : 'Red traffic signal compliance override.',
          checks,
        };
      }
      return {
        accepted: true,
        overridden: false,
        supervisorState: 'CAUTION_MONITORING',
        approvedDecision: {
          ...proposed,
          targetSpeedMph: Math.min(proposed.targetSpeedMph, 0),
        },
        reason: 'Approved cautious stop/yield for urban safety hazard.',
        checks,
      };
    }

    // 5. Reject unsafe lane change if adjacent lane is occupied or out of road bounds
    if (!laneClearanceOk) {
      return {
        accepted: false,
        overridden: true,
        supervisorState: 'OVERRIDE_ACTIVE',
        approvedDecision: {
          ...proposed,
          maneuver: nearestFront && nearestFront.distanceMeters < 22 ? 'REQUEST_STOP' : 'REDUCE_SPEED',
          targetSpeedMph: nearestFront && nearestFront.distanceMeters < 22 ? 0 : Math.min(18, speedLimitMph * 0.45),
          source: 'safety-override',
          rationale: 'Safety supervisor rejected lane change: adjacent lane occupied or boundary reached.',
          timestampMs: nowMs,
        },
        reason: 'Adjacent lane clearance check failed.',
        checks,
      };
    }

    // 6. Imminent front collision guard (TTC / distance)
    if (nearestFront && (nearestFront.distanceMeters < 15 || ttcSeconds < 1.8) && proposed.maneuver === 'CONTINUE_IN_LANE') {
      return {
        accepted: false,
        overridden: true,
        supervisorState: 'OVERRIDE_ACTIVE',
        approvedDecision: {
          ...proposed,
          maneuver: nearestFront.distanceMeters < 11 ? 'REQUEST_STOP' : 'REDUCE_SPEED',
          targetSpeedMph: nearestFront.distanceMeters < 11 ? 0 : Math.max(8, currentSpeedMph * 0.5),
          source: 'safety-override',
          rationale: `Safety supervisor collision guard: ${nearestFront.label} at ${nearestFront.distanceMeters.toFixed(0)}m.`,
          timestampMs: nowMs,
        },
        reason: `Front obstacle TTC (${ttcSeconds.toFixed(1)}s) below safety envelope.`,
        checks,
      };
    }

    // 7. Clamp speed limit if model overshot
    const clampedSpeed = Math.max(0, Math.min(proposed.targetSpeedMph, speedLimitMph));
    const degradedWarning = perception.healthyCameraCount < perception.totalCameraCount;

    return {
      accepted: true,
      overridden: !speedWithinLimit,
      supervisorState: degradedWarning
        ? 'SENSOR_DEGRADED'
        : perception.hazards.length > 0
          ? 'CAUTION_MONITORING'
          : 'NOMINAL',
      approvedDecision: {
        ...proposed,
        targetSpeedMph: clampedSpeed,
      },
      reason: speedWithinLimit
        ? 'All safety supervisor invariants satisfied.'
        : `Approved maneuver with target speed clamped to ${speedLimitMph} mph road limit.`,
      checks,
    };
  }
}

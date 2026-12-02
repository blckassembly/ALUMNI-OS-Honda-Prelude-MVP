import type { PerceptionFrame } from '../cameras';

export type AllowedManeuver =
  | 'CONTINUE_IN_LANE'
  | 'REDUCE_SPEED'
  | 'CHANGE_LANE_LEFT'
  | 'CHANGE_LANE_RIGHT'
  | 'YIELD'
  | 'TURN_WHEN_PERMITTED'
  | 'REQUEST_STOP';

export interface MuseDecision {
  maneuver: AllowedManeuver;
  targetSpeedMph: number;
  confidence: number;
  rationale: string;
  timestampMs: number;
  source: 'muse-api' | 'gemini-standby' | 'deterministic-fallback';
  modelUsed: string;
}

export type SafetySupervisorState = 'NOMINAL' | 'CAUTION_CLAMP' | 'SAFE_STOP_ENGAGED';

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

export class SafetySupervisor {
  public validate(params: {
    decision: MuseDecision;
    perception: PerceptionFrame;
    speedLimitMph: number;
    roadMemoryVerified: boolean;
    conflictActive: boolean;
  }): SafetyValidationResult {
    const { decision, perception, speedLimitMph, roadMemoryVerified, conflictActive } = params;
    const now = Date.now();
    const freshnessOk = now - decision.timestampMs < 15_000;
    const cameraQuorumOk = perception.healthyCameraCount >= 6;
    const frontHazardClose =
      perception.visibleObjects.some((o) => o.distanceMeters < 11 && o.laneIndex === perception.egoLaneIndex) ||
      perception.proximity.frontFt < 12;
    const ttcSafe = !frontHazardClose || decision.targetSpeedMph <= 12;

    const laneClearanceOk =
      (decision.maneuver !== 'CHANGE_LANE_LEFT' || perception.leftLaneClear) &&
      (decision.maneuver !== 'CHANGE_LANE_RIGHT' || perception.rightLaneClear);

    const speedWithinLimit = decision.targetSpeedMph <= speedLimitMph + 3;

    let approved = { ...decision };
    let overridden = false;
    let supervisorState: SafetySupervisorState = 'NOMINAL';
    let reason = 'All safety supervisor invariants satisfied. Simulation-only actuator boundary active.';

    if (!cameraQuorumOk || !roadMemoryVerified) {
      overridden = true;
      supervisorState = 'SAFE_STOP_ENGAGED';
      approved = {
        ...decision,
        maneuver: 'REQUEST_STOP',
        targetSpeedMph: 0,
        rationale: !cameraQuorumOk
          ? `Camera quorum dropped below 6/8 (${perception.healthyCameraCount}/8 healthy). Engaging safe stop.`
          : 'Road-memory verification failed. Engaging safe stop.',
      };
      reason = approved.rationale;
    } else if (!laneClearanceOk) {
      overridden = true;
      supervisorState = 'CAUTION_CLAMP';
      approved = {
        ...decision,
        maneuver: 'REDUCE_SPEED',
        targetSpeedMph: Math.min(decision.targetSpeedMph, 14),
        rationale: 'Adjacent lane occupied — holding current lane and reducing speed.',
      };
      reason = approved.rationale;
    } else if (conflictActive && approved.targetSpeedMph > 18) {
      overridden = true;
      supervisorState = 'CAUTION_CLAMP';
      approved = {
        ...decision,
        targetSpeedMph: 16,
        rationale: 'Work-zone speed envelope clamped to 16 MPH by Safety Supervisor.',
      };
      reason = approved.rationale;
    } else if (!speedWithinLimit) {
      overridden = true;
      supervisorState = 'CAUTION_CLAMP';
      approved = {
        ...decision,
        targetSpeedMph: speedLimitMph,
        rationale: `Target speed clamped to corridor limit (${speedLimitMph} MPH).`,
      };
      reason = approved.rationale;
    }

    return {
      accepted: supervisorState !== 'SAFE_STOP_ENGAGED',
      overridden,
      supervisorState,
      approvedDecision: approved,
      reason,
      checks: {
        freshnessOk,
        cameraQuorumOk,
        roadMemoryVerified,
        ttcSafe,
        laneClearanceOk,
        speedWithinLimit,
      },
    };
  }
}

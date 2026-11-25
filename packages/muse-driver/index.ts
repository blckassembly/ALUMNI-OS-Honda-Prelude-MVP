import type { PerceptionFrame } from '../cameras';
import type { RoadMemoryRecord, ScenarioId } from '../road-memory';
import type { MuseDecision } from '../safety';
import type { VehicleTelemetryState } from '../vehicle-adapter';

export type MuseAdapterMode =
  | 'muse-ember-api'
  | 'muse-ember-lite'
  | 'muse-ember-hydrogen'
  | 'local-deterministic';

export interface RedundantComputeNodeStatus {
  id: 'NODE_A_MUSE_PRIMARY' | 'NODE_B_GEMINI_STANDBY' | 'NODE_C_EDGE_DETERMINISTIC';
  label: string;
  role: 'PRIMARY' | 'HOT_STANDBY' | 'EDGE_LOCK';
  status: 'ONLINE' | 'DEGRADED' | 'CIRCUIT_OPEN' | 'UNCONFIGURED' | 'STANDBY';
  lastLatencyMs: number | null;
  successCount: number;
  errorCount: number;
  consecutiveFailures: number;
  circuitOpenUntilMs: number;
  lastError: string | null;
}

export interface MuseStressTestResult {
  ok: boolean;
  adapterRequested: string;
  allowFailover: boolean;
  totalRequests: number;
  concurrency: number;
  succeeded: number;
  failed: number;
  failoverCount: number;
  latencyStatsMs: {
    min: number;
    p50: number;
    p95: number;
    max: number;
  };
  detectedProblems: string[];
  redundantArchitecture?: {
    totalFailovers: number;
    nodes: RedundantComputeNodeStatus[];
  };
}

export interface MuseGatewayStatus {
  ok: boolean;
  service: string;
  activeProvider: 'muse-external-api' | 'gemini-muse-gateway' | 'unconfigured';
  externalMuseConfigured: boolean;
  externalMuseHost: string | null;
  externalMuseModel: string;
  externalMuseConfigError: string | null;
  externalMuseConfigWarning?: string | null;
  geminiConfigured: boolean;
  serverSpendUsd: number;
  budgetCeilingUsd: number;
  softCapUsd: number;
  callCount: number;
  lastProbe: {
    ok: boolean;
    provider: string;
    modelUsed: string;
    latencyMs: number;
    maneuver?: string;
    targetSpeedMph?: number;
    timestampIso: string;
    error?: string;
  } | null;
  redundantArchitecture?: {
    totalFailovers: number;
    nodes: RedundantComputeNodeStatus[];
  };
}

export interface MuseProbeResult {
  ok: boolean;
  provider?: string;
  activeTier?: string;
  decision?: MuseDecision;
  latencyMs: number;
  promptTokens?: number;
  outputTokens?: number;
  estimatedCostUsd?: number;
  error?: string;
}

export interface StructuredSceneSnapshot {
  scenarioId: ScenarioId;
  corridorName: string;
  roadMemoryVerified: boolean;
  roadMemoryHashShort: string;
  speedLimitMph: number;
  ego: {
    speedMph: number;
    laneIndex: number;
    laneCount: number;
    distanceTraveledMeters: number;
    remainingRouteMeters: number;
  };
  routeGoal: {
    nextWaypoint: string;
    expectedManeuver: string;
    distanceToWaypointMeters: number;
  };
  perception: {
    healthyCameras: string;
    roadCondition: PerceptionFrame['roadCondition'];
    trafficSignal: PerceptionFrame['trafficSignalState'];
    distanceToSignalMeters: number | null;
    leftLaneClear: boolean;
    rightLaneClear: boolean;
    hazards: string[];
    nearestObjects: Array<{
      type: string;
      label: string;
      distanceMeters: number;
      laneOffset: number;
      threat: string;
    }>;
  };
  triggerReason: string;
}

export interface MuseCallOutcome {
  decision: MuseDecision;
  provider?: 'muse-external-api' | 'gemini-muse-gateway' | 'local-deterministic';
  activeTier?: string;
  failoverTriggered?: boolean;
  primaryError?: string | null;
  latencyMs: number;
  promptTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
  connected: boolean;
  errorNote?: string;
}

export function buildCompactSceneSnapshot(params: {
  scenarioId: ScenarioId;
  roadRecord: RoadMemoryRecord;
  vehicle: VehicleTelemetryState;
  perception: PerceptionFrame;
  triggerReason: string;
  zoneSpeedLimitMph?: number;
  zoneLabel?: string;
}): StructuredSceneSnapshot {
  const { scenarioId, roadRecord, vehicle, perception, triggerReason, zoneSpeedLimitMph, zoneLabel } = params;
  const remaining = Math.max(0, roadRecord.totalLengthMeters - vehicle.distanceTraveledMeters);
  const nextWp =
    roadRecord.waypoints.find((w) => w.zMeters > vehicle.distanceTraveledMeters + 15) ??
    roadRecord.waypoints[roadRecord.waypoints.length - 1];

  const effectiveLimit = zoneSpeedLimitMph ?? roadRecord.speedLimitMph;

  return {
    scenarioId,
    corridorName: zoneLabel ? `${roadRecord.corridorName} (${zoneLabel})` : roadRecord.corridorName,
    roadMemoryVerified: roadRecord.verified,
    roadMemoryHashShort: roadRecord.contentHash.slice(0, 18),
    speedLimitMph: effectiveLimit,
    ego: {
      speedMph: Number(vehicle.speedMph.toFixed(1)),
      laneIndex: vehicle.laneIndex,
      laneCount: perception.laneCount,
      distanceTraveledMeters: Math.round(vehicle.distanceTraveledMeters),
      remainingRouteMeters: Math.round(remaining),
    },
    routeGoal: {
      nextWaypoint: nextWp.label,
      expectedManeuver: nextWp.expectedManeuver,
      distanceToWaypointMeters: Math.max(0, Math.round(nextWp.zMeters - vehicle.distanceTraveledMeters)),
    },
    perception: {
      healthyCameras: `${perception.healthyCameraCount}/${perception.totalCameraCount}`,
      roadCondition: perception.roadCondition,
      trafficSignal: perception.trafficSignalState,
      distanceToSignalMeters:
        perception.distanceToSignalMeters !== null ? Math.round(perception.distanceToSignalMeters) : null,
      leftLaneClear: perception.leftLaneClear,
      rightLaneClear: perception.rightLaneClear,
      hazards: perception.hazards.slice(0, 4),
      nearestObjects: perception.visibleObjects
        .slice()
        .sort((a, b) => a.distanceMeters - b.distanceMeters)
        .slice(0, 5)
        .map((o) => ({
          type: o.type,
          label: o.label,
          distanceMeters: Math.round(o.distanceMeters),
          laneOffset: Number(o.laneOffset.toFixed(1)),
          threat: o.threatLevel,
        })),
    },
    triggerReason,
  };
}

/** Local deterministic fallback controller (zero API spend, immediate response) */
export function computeDeterministicDecision(
  snapshot: StructuredSceneSnapshot,
  reasonPrefix = 'Local deterministic controller'
): MuseDecision {
  const nowMs = Date.now();
  const limit = snapshot.speedLimitMph;
  const { perception, ego, routeGoal } = snapshot;

  if (ego.remainingRouteMeters <= 28) {
    return {
      maneuver: 'REQUEST_STOP',
      targetSpeedMph: 0,
      confidence: 0.99,
      rationale: `${reasonPrefix}: Destination waypoint reached; bringing vehicle to stop.`,
      timestampMs: nowMs,
      source: 'deterministic-fallback',
      modelUsed: 'alumni-deterministic-v0.4',
    };
  }

  // Emergency vehicle or pedestrian in path
  const emergencyOrPed = perception.nearestObjects.find(
    (o) => (o.type === 'EMERGENCY' || o.type === 'PEDESTRIAN') && o.distanceMeters < 42 && Math.abs(o.laneOffset) < 1.5
  );
  if (emergencyOrPed) {
    return {
      maneuver: emergencyOrPed.distanceMeters < 26 ? 'REQUEST_STOP' : 'YIELD',
      targetSpeedMph: emergencyOrPed.distanceMeters < 26 ? 0 : 6,
      confidence: 0.97,
      rationale: `${reasonPrefix}: Yielding to ${emergencyOrPed.label} at ${emergencyOrPed.distanceMeters}m.`,
      timestampMs: nowMs,
      source: 'deterministic-fallback',
      modelUsed: 'alumni-deterministic-v0.4',
    };
  }

  // Red/Yellow signal compliance
  if (
    (perception.trafficSignal === 'RED' || perception.trafficSignal === 'YELLOW') &&
    perception.distanceToSignalMeters !== null &&
    perception.distanceToSignalMeters < 45
  ) {
    return {
      maneuver: perception.trafficSignal === 'RED' ? 'REQUEST_STOP' : 'REDUCE_SPEED',
      targetSpeedMph: perception.trafficSignal === 'RED' ? 0 : Math.min(12, Math.round(limit * 0.5)),
      confidence: 0.96,
      rationale: `${reasonPrefix}: ${perception.trafficSignal} signal at ${perception.distanceToSignalMeters}m.`,
      timestampMs: nowMs,
      source: 'deterministic-fallback',
      modelUsed: 'alumni-deterministic-v0.4',
    };
  }

  // Front lane hazard or slow vehicle
  const frontSameLane = perception.nearestObjects.find(
    (o) => Math.abs(o.laneOffset) < 0.65 && o.distanceMeters > 0 && o.distanceMeters < 58
  );

  if (frontSameLane) {
    const isHazard = frontSameLane.type === 'HAZARD' || frontSameLane.type === 'TRUCK';
    if (isHazard || frontSameLane.distanceMeters < 32) {
      if (ego.laneIndex > 0 && perception.leftLaneClear) {
        return {
          maneuver: 'CHANGE_LANE_LEFT',
          targetSpeedMph: Math.max(18, Math.round(limit * 0.8)),
          confidence: 0.93,
          rationale: `${reasonPrefix}: Signaling left before merging around ${frontSameLane.label} (${frontSameLane.distanceMeters}m).`,
          timestampMs: nowMs,
          source: 'deterministic-fallback',
          modelUsed: 'alumni-deterministic-v0.4',
        };
      }
      if (ego.laneIndex < ego.laneCount - 1 && perception.rightLaneClear) {
        return {
          maneuver: 'CHANGE_LANE_RIGHT',
          targetSpeedMph: Math.max(18, Math.round(limit * 0.8)),
          confidence: 0.92,
          rationale: `${reasonPrefix}: Signaling right before merging around ${frontSameLane.label} (${frontSameLane.distanceMeters}m).`,
          timestampMs: nowMs,
          source: 'deterministic-fallback',
          modelUsed: 'alumni-deterministic-v0.4',
        };
      }
      return {
        maneuver: frontSameLane.distanceMeters < 18 ? 'REQUEST_STOP' : 'REDUCE_SPEED',
        targetSpeedMph: frontSameLane.distanceMeters < 18 ? 0 : Math.max(10, Math.round(limit * 0.5)),
        confidence: 0.94,
        rationale: `${reasonPrefix}: Adjacent lanes occupied; slowing behind ${frontSameLane.label}.`,
        timestampMs: nowMs,
        source: 'deterministic-fallback',
        modelUsed: 'alumni-deterministic-v0.4',
      };
    }
  }

  // Gentle right lane return after clearing work zone (only when clear)
  if (ego.laneIndex === 0 && perception.rightLaneClear && perception.hazards.length === 0 && ego.distanceTraveledMeters > 920) {
    return {
      maneuver: 'CHANGE_LANE_RIGHT',
      targetSpeedMph: Math.max(18, Math.round(limit * 0.86)),
      confidence: 0.91,
      rationale: `${reasonPrefix}: Signaling right to return to cruise lane.`,
      timestampMs: nowMs,
      source: 'deterministic-fallback',
      modelUsed: 'alumni-deterministic-v0.4',
    };
  }

  return {
    maneuver: 'CONTINUE_IN_LANE',
    targetSpeedMph: Math.max(16, Math.round(limit * 0.88)),
    confidence: 0.95,
    rationale: `${reasonPrefix}: Corridor clear, cruising at ${Math.round(limit * 0.88)} MPH toward ${routeGoal.nextWaypoint}.`,
    timestampMs: nowMs,
    source: 'deterministic-fallback',
    modelUsed: 'alumni-deterministic-v0.4',
  };
}

export class MuseDriverClient {
  public async fetchGatewayStatus(): Promise<MuseGatewayStatus | null> {
    try {
      const res = await fetch('/api/muse/status');
      if (!res.ok) return null;
      return (await res.json()) as MuseGatewayStatus;
    } catch {
      return null;
    }
  }

  public async probeGateway(adapterMode: MuseAdapterMode): Promise<MuseProbeResult> {
    const t0 = performance.now();
    if (adapterMode === 'local-deterministic') {
      return {
        ok: true,
        provider: 'local-deterministic',
        latencyMs: Math.max(4, Math.round(performance.now() - t0 + 5)),
      };
    }

    try {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 9000);
      const res = await fetch('/api/muse/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modelAdapter: adapterMode }),
        signal: controller.signal,
      });
      window.clearTimeout(timeoutId);
      const data = await res.json();
      const latencyMs = data?.usage?.latencyMs ?? data?.latencyMs ?? Math.round(performance.now() - t0);
      if (!res.ok || !data?.ok) {
        return {
          ok: false,
          provider: data?.provider,
          latencyMs,
          error: data?.error || `Muse API probe failed (HTTP ${res.status})`,
        };
      }
      return {
        ok: true,
        provider: data.provider,
        decision: data.decision,
        latencyMs,
        promptTokens: data.usage?.promptTokens ?? 0,
        outputTokens: data.usage?.outputTokens ?? 0,
        estimatedCostUsd: data.usage?.estimatedCostUsd ?? 0,
      };
    } catch (err) {
      return {
        ok: false,
        latencyMs: Math.round(performance.now() - t0),
        error: err instanceof Error ? err.message : 'Network error probing Muse API gateway',
      };
    }
  }

  public async requestDecision(params: {
    snapshot: StructuredSceneSnapshot;
    adapterMode: MuseAdapterMode;
    offlineMode: boolean;
    budgetAllowed: boolean;
    budgetBlockReason?: string;
  }): Promise<MuseCallOutcome> {
    const { snapshot, adapterMode, offlineMode, budgetAllowed, budgetBlockReason } = params;
    const t0 = performance.now();

    if (offlineMode || adapterMode === 'local-deterministic' || !budgetAllowed) {
      const reasonPrefix = offlineMode
        ? 'Offline fallback'
        : !budgetAllowed
          ? 'Budget-guard fallback'
          : 'Muse Local Deterministic';
      return {
        decision: computeDeterministicDecision(snapshot, reasonPrefix),
        provider: 'local-deterministic',
        latencyMs: Math.max(6, Math.round(performance.now() - t0 + 8)),
        promptTokens: 0,
        outputTokens: 0,
        estimatedCostUsd: 0,
        connected: !offlineMode && adapterMode !== 'local-deterministic',
        errorNote: !budgetAllowed ? budgetBlockReason : undefined,
      };
    }

    try {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 8500);
      const res = await fetch('/api/muse/decide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          snapshot,
          modelAdapter: adapterMode,
        }),
        signal: controller.signal,
      });
      window.clearTimeout(timeoutId);

      const data = await res.json();
      if (!res.ok) {
        const latencyMs = Math.round(performance.now() - t0);
        return {
          decision: computeDeterministicDecision(snapshot, 'Fallback after gateway error'),
          provider: 'local-deterministic',
          latencyMs,
          promptTokens: 0,
          outputTokens: 0,
          estimatedCostUsd: 0,
          connected: false,
          errorNote: data?.error || `Muse gateway HTTP ${res.status}`,
        };
      }

      return {
        decision: data.decision,
        provider: data.provider ?? 'gemini-muse-gateway',
        activeTier: data.activeTier,
        failoverTriggered: Boolean(data.failoverTriggered),
        primaryError: data.primaryError ?? null,
        latencyMs: data.usage?.latencyMs ?? Math.round(performance.now() - t0),
        promptTokens: data.usage?.promptTokens ?? 0,
        outputTokens: data.usage?.outputTokens ?? 0,
        estimatedCostUsd: data.usage?.estimatedCostUsd ?? 0,
        connected: true,
        errorNote: data.failoverTriggered && data.primaryError
          ? `Redundant failover (${data.activeTier}): ${data.primaryError}`
          : undefined,
      };
    } catch (err) {
      const latencyMs = Math.round(performance.now() - t0);
      const msg = err instanceof Error ? err.message : 'Network error contacting Muse Ember gateway';
      return {
        decision: computeDeterministicDecision(snapshot, 'Fallback after timeout/network error'),
        provider: 'local-deterministic',
        latencyMs,
        promptTokens: 0,
        outputTokens: 0,
        estimatedCostUsd: 0,
        connected: false,
        errorNote: msg,
      };
    }
  }

  public async runStressTest(params?: {
    totalRequests?: number;
    concurrency?: number;
    allowFailover?: boolean;
    adapterMode?: MuseAdapterMode;
  }): Promise<MuseStressTestResult> {
    try {
      const res = await fetch('/api/muse/stress-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          totalRequests: params?.totalRequests ?? 6,
          concurrency: params?.concurrency ?? 3,
          allowFailover: params?.allowFailover ?? true,
          modelAdapter: params?.adapterMode ?? 'muse-ember-api',
        }),
      });
      return (await res.json()) as MuseStressTestResult;
    } catch (err) {
      return {
        ok: false,
        adapterRequested: params?.adapterMode ?? 'muse-ember-api',
        allowFailover: params?.allowFailover ?? true,
        totalRequests: params?.totalRequests ?? 6,
        concurrency: params?.concurrency ?? 3,
        succeeded: 0,
        failed: params?.totalRequests ?? 6,
        failoverCount: 0,
        latencyStatsMs: { min: 0, p50: 0, p95: 0, max: 0 },
        detectedProblems: [
          err instanceof Error ? err.message : 'Network error executing stress test',
        ],
      };
    }
  }
}

import type { PerceptionFrame } from '../cameras';
import type { MuseDecision } from '../safety';
import type { VehicleTelemetryState } from '../vehicle-adapter';

export type MuseAdapterMode = 'muse-ember-api' | 'muse-ember-lite' | 'muse-ember-hydrogen';

export interface MuseNodeHealth {
  id: string;
  label: string;
  role: 'PRIMARY' | 'HOT_STANDBY' | 'EDGE_LOCK';
  status: 'ONLINE' | 'DEGRADED' | 'CIRCUIT_OPEN' | 'UNCONFIGURED' | 'STANDBY';
  lastLatencyMs: number | null;
  successCount: number;
  errorCount: number;
  lastError: string | null;
}

export interface MuseGatewayStatus {
  configured: boolean;
  metaMuseConfigured?: boolean;
  geminiConfigured: boolean;
  liveVerified?: boolean;
  model: string;
  host: string | null;
  configWarning?: string | null;
  nodes: MuseNodeHealth[];
  totalFailovers: number;
}

export interface MuseProbeResult {
  ok: boolean;
  provider: string;
  modelUsed: string;
  latencyMs: number;
  maneuver?: string;
  targetSpeedMph?: number;
  error?: string;
  metaMuseError?: string | null;
}

export interface MuseStressTestResult {
  ok: boolean;
  totalCalls: number;
  succeeded: number;
  failed: number;
  avgLatencyMs: number;
  failoversObserved: number;
  summary: string;
}

export interface CompactSceneSnapshot {
  speedMph: number;
  speedLimitMph: number;
  distanceMeters: number;
  laneConfidence: number;
  leftLaneClear: boolean;
  rightLaneClear: boolean;
  trafficSignalState: string;
  distanceToSignalMeters: number | null;
  stopSignDistanceMeters: number | null;
  conflictActive: boolean;
  nearestFrontMeters: number | null;
  reason?: string;
}

export function buildCompactSceneSnapshot(params: {
  vehicle: VehicleTelemetryState;
  perception: PerceptionFrame;
  speedLimitMph: number;
  conflictActive: boolean;
  reason?: string;
}): CompactSceneSnapshot {
  const { vehicle, perception, speedLimitMph, conflictActive, reason } = params;
  const frontObj = perception.visibleObjects
    .filter((o) => o.laneIndex === perception.egoLaneIndex)
    .sort((a, b) => a.distanceMeters - b.distanceMeters)[0];

  return {
    speedMph: Math.round(vehicle.speedMph),
    speedLimitMph,
    distanceMeters: Math.round(vehicle.distanceTraveledMeters),
    laneConfidence: Number(perception.laneConfidence.toFixed(2)),
    leftLaneClear: perception.leftLaneClear,
    rightLaneClear: perception.rightLaneClear,
    trafficSignalState: perception.trafficSignalState,
    distanceToSignalMeters: perception.distanceToSignalMeters,
    stopSignDistanceMeters: perception.stopSignDistanceMeters,
    conflictActive,
    nearestFrontMeters: frontObj ? Math.round(frontObj.distanceMeters) : null,
    reason,
  };
}

export function computeDeterministicDecision(snapshot: CompactSceneSnapshot): MuseDecision {
  const now = Date.now();

  if (snapshot.stopSignDistanceMeters !== null && snapshot.stopSignDistanceMeters < 22) {
    return {
      maneuver: 'REQUEST_STOP',
      targetSpeedMph: 0,
      confidence: 0.98,
      rationale: 'Stopping smoothly for San Francisco corridor stop sign.',
      timestampMs: now,
      source: 'deterministic-fallback',
      modelUsed: 'edge-supervisor-v1',
    };
  }

  if (
    (snapshot.trafficSignalState === 'RED' || snapshot.trafficSignalState === 'YELLOW') &&
    snapshot.distanceToSignalMeters !== null &&
    snapshot.distanceToSignalMeters < 38
  ) {
    return {
      maneuver: 'REQUEST_STOP',
      targetSpeedMph: 0,
      confidence: 0.97,
      rationale: `Halting for ${snapshot.trafficSignalState} traffic signal ahead.`,
      timestampMs: now,
      source: 'deterministic-fallback',
      modelUsed: 'edge-supervisor-v1',
    };
  }

  if (snapshot.conflictActive) {
    if (snapshot.leftLaneClear) {
      return {
        maneuver: 'CHANGE_LANE_LEFT',
        targetSpeedMph: Math.min(18, snapshot.speedLimitMph),
        confidence: 0.94,
        rationale: 'Work-zone hazard ahead; merging left into clear adjacent lane.',
        timestampMs: now,
        source: 'deterministic-fallback',
        modelUsed: 'edge-supervisor-v1',
      };
    }
    return {
      maneuver: 'REDUCE_SPEED',
      targetSpeedMph: 14,
      confidence: 0.95,
      rationale: 'Work-zone hazard active; reducing speed safely in lane.',
      timestampMs: now,
      source: 'deterministic-fallback',
      modelUsed: 'edge-supervisor-v1',
    };
  }

  if (snapshot.nearestFrontMeters !== null && snapshot.nearestFrontMeters < 18) {
    return {
      maneuver: 'REDUCE_SPEED',
      targetSpeedMph: Math.max(10, snapshot.speedLimitMph - 10),
      confidence: 0.93,
      rationale: 'Maintaining safe following distance behind lead traffic.',
      timestampMs: now,
      source: 'deterministic-fallback',
      modelUsed: 'edge-supervisor-v1',
    };
  }

  return {
    maneuver: 'CONTINUE_IN_LANE',
    targetSpeedMph: snapshot.speedLimitMph,
    confidence: 0.96,
    rationale: `Cruising smoothly within ${snapshot.speedLimitMph} MPH corridor envelope.`,
    timestampMs: now,
    source: 'deterministic-fallback',
    modelUsed: 'edge-supervisor-v1',
  };
}

export class MuseDriverClient {
  public async getStatus(): Promise<MuseGatewayStatus> {
    const res = await fetch('/api/muse/status');
    if (!res.ok) throw new Error(`Status check failed (${res.status})`);
    return (await res.json()) as MuseGatewayStatus;
  }

  public async probe(adapter: MuseAdapterMode): Promise<MuseProbeResult> {
    const res = await fetch('/api/muse/probe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adapter }),
    });
    return (await res.json()) as MuseProbeResult;
  }

  public async decide(
    adapter: MuseAdapterMode,
    snapshot: CompactSceneSnapshot
  ): Promise<{
    decision: MuseDecision;
    latencyMs: number;
    fallbackUsed: boolean;
    liveConnected?: boolean;
    standbyFailover?: boolean;
    metaMuseError?: string | null;
  }> {
    const res = await fetch('/api/muse/decide', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adapter, snapshot }),
    });
    if (!res.ok) {
      throw new Error(`Muse API HTTP ${res.status}`);
    }
    return (await res.json()) as {
      decision: MuseDecision;
      latencyMs: number;
      fallbackUsed: boolean;
      liveConnected?: boolean;
      standbyFailover?: boolean;
      metaMuseError?: string | null;
    };
  }

  public async stressTest(allowFailover: boolean): Promise<MuseStressTestResult> {
    const res = await fetch('/api/muse/stress-test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ allowFailover }),
    });
    return (await res.json()) as MuseStressTestResult;
  }
}

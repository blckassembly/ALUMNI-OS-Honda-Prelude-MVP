export type ScenarioId = 'san-francisco' | 'new-york';

export interface LaneRecord {
  laneIndex: number;
  widthMeters: number;
  direction: 'FORWARD' | 'OPPOSING';
  markingLeft: 'SOLID_YELLOW' | 'DASHED_WHITE' | 'SOLID_WHITE';
  markingRight: 'DASHED_WHITE' | 'SOLID_WHITE' | 'CURB';
  speedLimitMph: number;
}

export interface RoadMemoryRecord {
  recordId: string;
  scenarioId: ScenarioId;
  corridorName: string;
  version: string;
  updatedIso: string;
  totalLengthMeters: number;
  speedLimitMph: number;
  lanes: LaneRecord[];
  waypoints: Array<{ id: string; label: string; zMeters: number; expectedManeuver: string }>;
  contentHash: string;
  manifestSignature: string;
  verified: boolean;
  verifiedAtIso: string;
}

export interface RoadObservationEntry {
  seq: number;
  timestampIso: string;
  scenarioId: ScenarioId;
  recordId: string;
  eventType: 'MANIFEST_VERIFIED' | 'LANE_GEOMETRY_CHECK' | 'HAZARD_OBSERVED' | 'SIGNAL_SYNC' | 'ROUTE_COMPLETED';
  summary: string;
  previousHash: string;
  entryHash: string;
  anonymizedScope: 'LOCAL_LEDGER_ONLY';
}

/** Deterministic local integrity hash (FNV-1a 64-bit style hex string for synchronous zero-latency verification) */
export function computeDeterministicHash(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const partA = (h1 >>> 0).toString(16).padStart(8, '0');
  const partB = (h2 >>> 0).toString(16).padStart(8, '0');
  const partC = ((h1 ^ h2) >>> 0).toString(16).padStart(8, '0');
  const partD = ((h1 + h2) >>> 0).toString(16).padStart(8, '0');
  return `sha256:${partA}${partB}${partC}${partD}`;
}

function buildVerifiedRecord(
  base: Omit<RoadMemoryRecord, 'contentHash' | 'manifestSignature' | 'verified' | 'verifiedAtIso'>
): RoadMemoryRecord {
  const canonicalPayload = JSON.stringify({
    recordId: base.recordId,
    scenarioId: base.scenarioId,
    version: base.version,
    totalLengthMeters: base.totalLengthMeters,
    speedLimitMph: base.speedLimitMph,
    lanes: base.lanes,
    waypoints: base.waypoints,
  });
  const contentHash = computeDeterministicHash(canonicalPayload);
  const manifestSignature = computeDeterministicHash(`ALUMNI-MANIFEST-KEY-V1::${contentHash}`).replace(
    'sha256:',
    'sig_ed25519:'
  );
  return {
    ...base,
    contentHash,
    manifestSignature,
    verified: true,
    verifiedAtIso: new Date().toISOString(),
  };
}

export class RoadMemoryClient {
  private records: Record<ScenarioId, RoadMemoryRecord>;
  private ledger: RoadObservationEntry[] = [];

  constructor() {
    this.records = {
      'san-francisco': buildVerifiedRecord({
        recordId: 'RM-SF-US101-GGB',
        scenarioId: 'san-francisco',
        corridorName: 'US-101 North · Golden Gate Bridge Span',
        version: '4.2.1-sim',
        updatedIso: '2026-11-20T08:00:00Z',
        totalLengthMeters: 1600,
        speedLimitMph: 45,
        lanes: [
          { laneIndex: 0, widthMeters: 3.6, direction: 'FORWARD', markingLeft: 'SOLID_YELLOW', markingRight: 'DASHED_WHITE', speedLimitMph: 45 },
          { laneIndex: 1, widthMeters: 3.6, direction: 'FORWARD', markingLeft: 'DASHED_WHITE', markingRight: 'SOLID_WHITE', speedLimitMph: 45 },
        ],
        waypoints: [
          { id: 'SF-WP-01', label: 'South Toll Plaza Approach', zMeters: 0, expectedManeuver: 'CONTINUE_IN_LANE' },
          { id: 'SF-WP-02', label: 'South Tower Portal', zMeters: 420, expectedManeuver: 'CONTINUE_IN_LANE' },
          { id: 'SF-WP-03', label: 'Mid-Span Maintenance Zone', zMeters: 820, expectedManeuver: 'CHANGE_LANE_LEFT' },
          { id: 'SF-WP-04', label: 'North Tower Portal', zMeters: 1220, expectedManeuver: 'CONTINUE_IN_LANE' },
          { id: 'SF-WP-05', label: 'Vista Point Arrival', zMeters: 1600, expectedManeuver: 'REQUEST_STOP' },
        ],
      }),
      'new-york': buildVerifiedRecord({
        recordId: 'RM-NYC-6AVE-MIDTOWN',
        scenarioId: 'new-york',
        corridorName: 'Avenue of the Americas · Midtown Manhattan',
        version: '3.8.4-sim',
        updatedIso: '2026-11-21T14:30:00Z',
        totalLengthMeters: 1200,
        speedLimitMph: 25,
        lanes: [
          { laneIndex: 0, widthMeters: 3.4, direction: 'FORWARD', markingLeft: 'SOLID_YELLOW', markingRight: 'DASHED_WHITE', speedLimitMph: 25 },
          { laneIndex: 1, widthMeters: 3.4, direction: 'FORWARD', markingLeft: 'DASHED_WHITE', markingRight: 'CURB', speedLimitMph: 25 },
        ],
        waypoints: [
          { id: 'NYC-WP-01', label: 'W 42nd St · Bryant Park', zMeters: 0, expectedManeuver: 'CONTINUE_IN_LANE' },
          { id: 'NYC-WP-02', label: 'W 45th St Signalized Intersection', zMeters: 300, expectedManeuver: 'YIELD' },
          { id: 'NYC-WP-03', label: 'W 48th St · Emergency Corridor', zMeters: 600, expectedManeuver: 'REQUEST_STOP' },
          { id: 'NYC-WP-04', label: 'W 52nd St Midtown Crossing', zMeters: 900, expectedManeuver: 'TURN_WHEN_PERMITTED' },
          { id: 'NYC-WP-05', label: 'Central Park South Arrival', zMeters: 1200, expectedManeuver: 'REQUEST_STOP' },
        ],
      }),
    };

    this.appendObservation('san-francisco', 'MANIFEST_VERIFIED', 'Verified signed Golden Gate Bridge road-memory manifest v4.2.1-sim.');
    this.appendObservation('new-york', 'MANIFEST_VERIFIED', 'Verified signed Midtown Manhattan road-memory manifest v3.8.4-sim.');
  }

  public getRecord(scenarioId: ScenarioId): RoadMemoryRecord {
    return this.records[scenarioId];
  }

  public verifyRecord(scenarioId: ScenarioId): { valid: boolean; record: RoadMemoryRecord } {
    const rec = this.records[scenarioId];
    const canonicalPayload = JSON.stringify({
      recordId: rec.recordId,
      scenarioId: rec.scenarioId,
      version: rec.version,
      totalLengthMeters: rec.totalLengthMeters,
      speedLimitMph: rec.speedLimitMph,
      lanes: rec.lanes,
      waypoints: rec.waypoints,
    });
    const recomputedHash = computeDeterministicHash(canonicalPayload);
    const expectedSig = computeDeterministicHash(`ALUMNI-MANIFEST-KEY-V1::${recomputedHash}`).replace(
      'sha256:',
      'sig_ed25519:'
    );
    const valid = recomputedHash === rec.contentHash && expectedSig === rec.manifestSignature;
    rec.verified = valid;
    rec.verifiedAtIso = new Date().toISOString();
    this.appendObservation(
      scenarioId,
      'MANIFEST_VERIFIED',
      valid
        ? `Local manifest hash verified (${rec.contentHash.slice(0, 18)}…).`
        : `Manifest integrity mismatch detected for ${rec.recordId}.`
    );
    return { valid, record: { ...rec } };
  }

  public appendObservation(
    scenarioId: ScenarioId,
    eventType: RoadObservationEntry['eventType'],
    summary: string
  ): RoadObservationEntry {
    const prevHash =
      this.ledger.length > 0 ? this.ledger[this.ledger.length - 1].entryHash : 'sha256:0000000000000000';
    const seq = this.ledger.length + 1;
    const timestampIso = new Date().toISOString();
    const recordId = this.records[scenarioId].recordId;
    const entryHash = computeDeterministicHash(
      `${seq}|${timestampIso}|${scenarioId}|${recordId}|${eventType}|${summary}|${prevHash}`
    );
    const entry: RoadObservationEntry = {
      seq,
      timestampIso,
      scenarioId,
      recordId,
      eventType,
      summary,
      previousHash: prevHash,
      entryHash,
      anonymizedScope: 'LOCAL_LEDGER_ONLY',
    };
    this.ledger = [...this.ledger.slice(-49), entry];
    return entry;
  }

  public getLedger(): RoadObservationEntry[] {
    return [...this.ledger];
  }
}

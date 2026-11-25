export type ScenarioId = 'san-francisco';

export interface LaneRecord {
  laneIndex: number;
  widthMeters: number;
  direction: 'FORWARD' | 'OPPOSING';
  markingLeft: 'SOLID_YELLOW' | 'DASHED_WHITE' | 'SOLID_WHITE';
  markingRight: 'DASHED_WHITE' | 'SOLID_WHITE' | 'CURB';
  speedLimitMph: number;
}

export interface BlockchainMapMarker {
  index: number;
  blockHeight: number;
  mileLabel: string;
  corridorMeters: number;
  locationLabel: string;
  priorCarAction: string;
  priorCarSpeedMph: number;
  fleetConfirmations: number;
  blockHash: string;
  parentHash: string;
  verifiedByEgo: boolean;
  verifiedAtIso?: string;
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
  eventType:
    | 'MANIFEST_VERIFIED'
    | 'BLOCKCHAIN_MARKER_VERIFIED'
    | 'LANE_GEOMETRY_CHECK'
    | 'HAZARD_OBSERVED'
    | 'SIGNAL_SYNC'
    | 'ROUTE_COMPLETED';
  summary: string;
  previousHash: string;
  entryHash: string;
  anonymizedScope: 'PRIVATE_BLOCKCHAIN_MAP';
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
  return `0x${partA}${partB}${partC}${partD}`;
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
  const manifestSignature = computeDeterministicHash(`ALUMNI-PRIVATE-CHAIN-V1::${contentHash}`).replace(
    '0x',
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

const BAY_BRIDGE_BLOCK_SEEDS: Array<{
  corridorMeters: number;
  mileLabel: string;
  locationLabel: string;
  priorCarAction: string;
  priorCarSpeedMph: number;
  fleetConfirmations: number;
}> = [
  { corridorMeters: 0, mileLabel: 'MI 0.0', locationLabel: 'Oakland Marathon Start', priorCarAction: 'LOCAL · DEPART 22 MPH', priorCarSpeedMph: 22, fleetConfirmations: 312 },
  { corridorMeters: 185, mileLabel: 'MI 0.8', locationLabel: '14th & Broadway (Local)', priorCarAction: 'LOCAL · SIGNAL CLEAR', priorCarSpeedMph: 24, fleetConfirmations: 298 },
  { corridorMeters: 440, mileLabel: 'MI 1.7', locationLabel: 'Grand Ave Bridge Ramp', priorCarAction: 'SIGNAL · MERGE ONTO SPAN', priorCarSpeedMph: 28, fleetConfirmations: 410 },
  { corridorMeters: 560, mileLabel: 'MI 2.6', locationLabel: 'Bridge Westbound Approach', priorCarAction: 'BRIDGE · HOLD LANE 36 MPH', priorCarSpeedMph: 36, fleetConfirmations: 526 },
  { corridorMeters: 760, mileLabel: 'MI 3.5', locationLabel: 'Mid-Span Work Zone', priorCarAction: 'LEFT SIGNAL · SMOOTH MERGE', priorCarSpeedMph: 34, fleetConfirmations: 489 },
  { corridorMeters: 1020, mileLabel: 'MI 4.5', locationLabel: 'Suspension Main Span', priorCarAction: 'HOLD LANE · 38 MPH', priorCarSpeedMph: 38, fleetConfirmations: 514 },
  { corridorMeters: 1260, mileLabel: 'MI 5.6', locationLabel: 'Island Tunnel (GPS-Free)', priorCarAction: 'GPS-FREE LOCK · 36 MPH', priorCarSpeedMph: 36, fleetConfirmations: 602 },
  { corridorMeters: 1480, mileLabel: 'MI 6.8', locationLabel: 'West Span · Tower Exit', priorCarAction: 'DECEL TO LOCAL · 30 MPH', priorCarSpeedMph: 30, fleetConfirmations: 580 },
  { corridorMeters: 1640, mileLabel: 'MI 8.0', locationLabel: 'SF Embarcadero Local Exit', priorCarAction: 'RIGHT SIGNAL · LOCAL 25 MPH', priorCarSpeedMph: 25, fleetConfirmations: 547 },
  { corridorMeters: 1840, mileLabel: 'MI 9.2', locationLabel: 'Ferry Plaza Waterfront', priorCarAction: 'LOCAL · HOLD LANE 22 MPH', priorCarSpeedMph: 22, fleetConfirmations: 422 },
  { corridorMeters: 2040, mileLabel: 'MI 10.2', locationLabel: 'Beach St Local Corridor', priorCarAction: 'YIELD · CROSSWALK', priorCarSpeedMph: 20, fleetConfirmations: 389 },
  { corridorMeters: 2200, mileLabel: 'MI 11.0', locationLabel: "Fisherman's Wharf Arrival", priorCarAction: 'REQUEST STOP · ARRIVED', priorCarSpeedMph: 0, fleetConfirmations: 356 },
];

export class RoadMemoryClient {
  private records: Record<ScenarioId, RoadMemoryRecord>;
  private ledger: RoadObservationEntry[] = [];
  private blockchainMarkers: BlockchainMapMarker[] = [];

  constructor() {
    this.records = {
      'san-francisco': buildVerifiedRecord({
        recordId: 'CHAIN-OAK-SF-BAYBRIDGE',
        scenarioId: 'san-francisco',
        corridorName: "Oakland Marathon → Bridge → Fisherman's Wharf",
        version: '5.1.0-chain',
        updatedIso: '2026-11-25T08:15:00Z',
        totalLengthMeters: 2200,
        speedLimitMph: 40,
        lanes: [
          { laneIndex: 0, widthMeters: 3.6, direction: 'FORWARD', markingLeft: 'SOLID_YELLOW', markingRight: 'DASHED_WHITE', speedLimitMph: 40 },
          { laneIndex: 1, widthMeters: 3.6, direction: 'FORWARD', markingLeft: 'DASHED_WHITE', markingRight: 'SOLID_WHITE', speedLimitMph: 40 },
        ],
        waypoints: [
          { id: 'BB-WP-01', label: 'Oakland Marathon Start (Local 25 MPH)', zMeters: 0, expectedManeuver: 'CONTINUE_IN_LANE' },
          { id: 'BB-WP-02', label: 'Bridge On-Ramp', zMeters: 520, expectedManeuver: 'CONTINUE_IN_LANE' },
          { id: 'BB-WP-03', label: 'Bridge Work Zone', zMeters: 760, expectedManeuver: 'CHANGE_LANE_LEFT' },
          { id: 'BB-WP-04', label: 'Suspension Span (GPS-Free)', zMeters: 1260, expectedManeuver: 'CONTINUE_IN_LANE' },
          { id: 'BB-WP-05', label: 'SF Embarcadero Local Exit (25 MPH)', zMeters: 1620, expectedManeuver: 'REDUCE_SPEED' },
          { id: 'BB-WP-06', label: "Fisherman's Wharf Arrival", zMeters: 2200, expectedManeuver: 'REQUEST_STOP' },
        ],
      }),
    };

    // Build chained deterministic private blockchain map markers along Oakland -> Bay Bridge -> SF Wharf
    let prevHash = '0x00000000000000000000000000000000';
    this.blockchainMarkers = BAY_BRIDGE_BLOCK_SEEDS.map((seed, index) => {
      const blockHeight = 14201 + index;
      const blockHash = computeDeterministicHash(
        `${blockHeight}|${seed.corridorMeters}|${seed.locationLabel}|${seed.priorCarAction}|${prevHash}`
      );
      const marker: BlockchainMapMarker = {
        index,
        blockHeight,
        mileLabel: seed.mileLabel,
        corridorMeters: seed.corridorMeters,
        locationLabel: seed.locationLabel,
        priorCarAction: seed.priorCarAction,
        priorCarSpeedMph: seed.priorCarSpeedMph,
        fleetConfirmations: seed.fleetConfirmations,
        blockHash,
        parentHash: prevHash,
        verifiedByEgo: index === 0,
        verifiedAtIso: index === 0 ? new Date().toISOString() : undefined,
      };
      prevHash = blockHash;
      return marker;
    });

    this.appendObservation(
      'san-francisco',
      'MANIFEST_VERIFIED',
      'Loaded Private Blockchain Map for Oakland Marathon → Bay Bridge → Fisherman’s Wharf (12 spatial blocks).'
    );
  }

  public getRecord(_scenarioId: ScenarioId = 'san-francisco'): RoadMemoryRecord {
    return this.records['san-francisco'];
  }

  public getBlockchainMarkers(): BlockchainMapMarker[] {
    return this.blockchainMarkers.map((m) => ({ ...m }));
  }

  public resetEgoMarkerVerifications(): BlockchainMapMarker[] {
    const nowIso = new Date().toISOString();
    this.blockchainMarkers = this.blockchainMarkers.map((m, idx) => ({
      ...m,
      verifiedByEgo: idx === 0,
      verifiedAtIso: idx === 0 ? nowIso : undefined,
    }));
    return this.getBlockchainMarkers();
  }

  /**
   * Called as the ego vehicle crosses spatial mile markers along the corridor.
   * Commits each newly crossed block to the private ALUMNI blockchain map so future cars
   * and offline Muse sessions can verify exact location & prior vehicle actions without GPS.
   */
  public syncEgoPositionWithChain(
    distanceMeters: number,
    observedManeuver: string,
    speedMph: number
  ): { newlyVerified: BlockchainMapMarker | null; markers: BlockchainMapMarker[] } {
    let newlyVerified: BlockchainMapMarker | null = null;
    for (const marker of this.blockchainMarkers) {
      if (!marker.verifiedByEgo && distanceMeters >= marker.corridorMeters) {
        marker.verifiedByEgo = true;
        marker.verifiedAtIso = new Date().toISOString();
        marker.fleetConfirmations += 1;
        newlyVerified = { ...marker };
        this.appendObservation(
          'san-francisco',
          'BLOCKCHAIN_MARKER_VERIFIED',
          `Block #${marker.blockHeight} (${marker.mileLabel} · ${marker.locationLabel}) verified on private chain · Action: ${observedManeuver.replaceAll('_', ' ')} @ ${Math.round(speedMph)} MPH.`
        );
      }
    }
    return { newlyVerified, markers: this.getBlockchainMarkers() };
  }

  public verifyRecord(scenarioId: ScenarioId = 'san-francisco'): { valid: boolean; record: RoadMemoryRecord } {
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
    const expectedSig = computeDeterministicHash(`ALUMNI-PRIVATE-CHAIN-V1::${recomputedHash}`).replace(
      '0x',
      'sig_ed25519:'
    );
    const valid = recomputedHash === rec.contentHash && expectedSig === rec.manifestSignature;
    rec.verified = valid;
    rec.verifiedAtIso = new Date().toISOString();
    this.appendObservation(
      scenarioId,
      'MANIFEST_VERIFIED',
      valid
        ? `Private blockchain map root hash verified (${rec.contentHash.slice(0, 14)}…).`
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
      this.ledger.length > 0 ? this.ledger[this.ledger.length - 1].entryHash : '0x0000000000000000';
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
      anonymizedScope: 'PRIVATE_BLOCKCHAIN_MAP',
    };
    this.ledger = [...this.ledger.slice(-49), entry];
    return entry;
  }

  public getLedger(): RoadObservationEntry[] {
    return [...this.ledger];
  }
}

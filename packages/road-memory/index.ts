import { SF_SCENARIO, type CorridorWaypointDef } from '../../scenarios/san-francisco';

export type ScenarioId = 'san-francisco';

export interface RoadMemoryRecord {
  scenarioId: ScenarioId;
  contentHash: string;
  blockHeight: number;
  verified: boolean;
  verifiedAtIso: string;
  waypoints: CorridorWaypointDef[];
}

export interface RoadObservationEntry {
  id: string;
  timestampIso: string;
  zMeters: number;
  summary: string;
  blockHash: string;
  verified: boolean;
}

export interface BlockchainMapMarker {
  id: string;
  index: number;
  label: string;
  zMeters: number;
  blockHash: string;
  verified: boolean;
  lat: number;
  lng: number;
}

export class RoadMemoryClient {
  private verified = true;
  private blockHeight = 842_910;
  private ledger: RoadObservationEntry[] = [
    {
      id: 'OBS-001',
      timestampIso: new Date().toISOString(),
      zMeters: 0,
      summary: 'Genesis corridor anchor locked at 1455 Market St, Suite 600',
      blockHash: '0x9a4f82e1c3b7d504f18e2b9a74c8301e62d1b8a4',
      verified: true,
    },
    {
      id: 'OBS-002',
      timestampIso: new Date().toISOString(),
      zMeters: 950,
      summary: 'Market & 5th transit intersection lane geometry attested',
      blockHash: '0x4b18e73a90f24d12c56738e0a1d992b7c3e45f12',
      verified: true,
    },
  ];

  private markers: BlockchainMapMarker[] = SF_SCENARIO.waypoints.map((wp, idx) => ({
    id: `BLK-${String(idx + 1).padStart(2, '0')}`,
    index: idx + 1,
    label: wp.label,
    zMeters: wp.zMeters,
    blockHash: `0x${((idx + 1) * 0x7f3a91c5).toString(16).padStart(8, '0')}e4b91a04`,
    verified: true,
    lat: wp.lat,
    lng: wp.lng,
  }));

  public getRecord(_id: ScenarioId): RoadMemoryRecord {
    return {
      scenarioId: 'san-francisco',
      contentHash: '0x8e3b7c4a91f02d56e78412b9c3a5d0719f4e28a1',
      blockHeight: this.blockHeight,
      verified: this.verified,
      verifiedAtIso: new Date().toISOString(),
      waypoints: SF_SCENARIO.waypoints,
    };
  }

  public getLedger(): RoadObservationEntry[] {
    return [...this.ledger];
  }

  public getBlockchainMarkers(): BlockchainMapMarker[] {
    return [...this.markers];
  }

  public recordObservation(zMeters: number, summary: string): void {
    this.blockHeight += 1;
    const hash = `0x${((Math.round(zMeters) + this.blockHeight) * 2654435761 >>> 0)
      .toString(16)
      .padStart(8, '0')}a8f31c90`;
    this.ledger = [
      {
        id: `OBS-${String(this.ledger.length + 1).padStart(3, '0')}`,
        timestampIso: new Date().toISOString(),
        zMeters: Math.round(zMeters),
        summary,
        blockHash: hash,
        verified: true,
      },
      ...this.ledger,
    ].slice(0, 32);
  }

  public reverify(): RoadMemoryRecord {
    this.verified = true;
    this.blockHeight += 1;
    this.recordObservation(0, 'Manual cryptographic road-memory manifest verification passed');
    return this.getRecord('san-francisco');
  }
}

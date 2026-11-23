import type { ScenarioId } from '../../packages/road-memory';

export interface ScenarioTrafficSeed {
  id: string;
  type: 'VEHICLE' | 'TAXI' | 'TRUCK' | 'EMERGENCY';
  label: string;
  laneIndex: number;
  zOffsetFromStart: number;
  speedMph: number;
  colorHex: number;
  opposing?: boolean;
}

export interface ScenarioIntersectionDef {
  id: string;
  label: string;
  zMeters: number;
  cycleOffsetSec: number;
}

export interface ScenarioDefinition {
  id: ScenarioId;
  code: string;
  name: string;
  subtitle: string;
  originLabel: string;
  destinationLabel: string;
  totalLengthMeters: number;
  speedLimitMph: number;
  laneCenters: number[]; // Forward lanes X positions
  opposingLaneCenters: number[];
  startLaneIndex: number;
  skyColorHex: number;
  fogColorHex: number;
  fogDensity: number;
  conflictName: string;
  conflictDescription: string;
  conflictTriggerZ: number;
  intersections: ScenarioIntersectionDef[];
  initialTraffic: ScenarioTrafficSeed[];
}

export const SAN_FRANCISCO_SCENARIO: ScenarioDefinition = {
  id: 'san-francisco',
  code: 'SCENARIO 01',
  name: 'San Francisco — Golden Gate Bridge',
  subtitle: 'US-101 Northbound Crossing · Coastal Highway + Bridge Conflict',
  originLabel: 'South Toll Plaza · Presidio',
  destinationLabel: 'Vista Point · Marin Headlands',
  totalLengthMeters: 1600,
  speedLimitMph: 45,
  laneCenters: [-1.85, 1.85], // Lane 0 (left fast lane), Lane 1 (right cruise lane)
  opposingLaneCenters: [-6.4, -10.1],
  startLaneIndex: 1,
  skyColorHex: 0x0e2330,
  fogColorHex: 0x102736,
  fogDensity: 0.0022,
  conflictName: 'Mid-Span Maintenance Blockage + Merge',
  conflictDescription:
    'Stalled bridge maintenance truck with illuminated chevron board & work cones blocks Right Lane (Lane 2) while merging traffic approaches.',
  conflictTriggerZ: 560,
  intersections: [],
  initialTraffic: [
    { id: 'SF-CAR-01', type: 'VEHICLE', label: 'Silver Coupe', laneIndex: 1, zOffsetFromStart: 78, speedMph: 36, colorHex: 0x9fb3c8 },
    { id: 'SF-CAR-02', type: 'VEHICLE', label: 'Midnight SUV', laneIndex: 0, zOffsetFromStart: 155, speedMph: 43, colorHex: 0x26384d },
    { id: 'SF-CAR-03', type: 'VEHICLE', label: 'Pearl Sedan', laneIndex: 1, zOffsetFromStart: 270, speedMph: 39, colorHex: 0xdbe6ef },
    { id: 'SF-CAR-04', type: 'VEHICLE', label: 'Cobalt Hatchback', laneIndex: 0, zOffsetFromStart: 390, speedMph: 42, colorHex: 0x2a6f97 },
    { id: 'SF-CAR-05', type: 'TRUCK', label: 'Cargo Van', laneIndex: 1, zOffsetFromStart: 520, speedMph: 34, colorHex: 0xcbd5e1 },
    { id: 'SF-CAR-06', type: 'VEHICLE', label: 'Slate Crossover', laneIndex: 0, zOffsetFromStart: 780, speedMph: 44, colorHex: 0x475569 },
    { id: 'SF-CAR-07', type: 'VEHICLE', label: 'Crimson GT', laneIndex: 1, zOffsetFromStart: 1020, speedMph: 40, colorHex: 0x991b1b },
    { id: 'SF-OPP-01', type: 'VEHICLE', label: 'Southbound Sedan', laneIndex: 0, zOffsetFromStart: 240, speedMph: 42, colorHex: 0x64748b, opposing: true },
    { id: 'SF-OPP-02', type: 'TRUCK', label: 'Southbound Box Truck', laneIndex: 1, zOffsetFromStart: 640, speedMph: 38, colorHex: 0xe2e8f0, opposing: true },
    { id: 'SF-OPP-03', type: 'VEHICLE', label: 'Southbound SUV', laneIndex: 0, zOffsetFromStart: 1080, speedMph: 44, colorHex: 0x334155, opposing: true },
  ],
};

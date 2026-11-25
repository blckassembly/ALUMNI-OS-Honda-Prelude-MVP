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

export interface ScenarioMapRouteConfig {
  originQuery: string;
  destinationQuery: string;
  initialCenter: { lat: number; lng: number };
  birdEyeZoom: number;
  overviewZoom: number;
  initialHeadingDeg: number;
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
  mapRouteConfig: ScenarioMapRouteConfig;
  intersections: ScenarioIntersectionDef[];
  initialTraffic: ScenarioTrafficSeed[];
}

export const SAN_FRANCISCO_SCENARIO: ScenarioDefinition = {
  id: 'san-francisco',
  code: 'CORRIDOR 01',
  name: 'Oakland Marathon → San Francisco Wharf',
  subtitle: 'I-80 Westbound · San Francisco–Oakland Bay Bridge Crossing',
  originLabel: 'Oakland Marathon · Frank H. Ogawa Plaza',
  destinationLabel: "Fisherman's Wharf · San Francisco",
  totalLengthMeters: 2200,
  speedLimitMph: 50,
  laneCenters: [-1.85, 1.85], // Lane 0 (left fast lane), Lane 1 (right cruise lane)
  opposingLaneCenters: [-6.4, -10.1],
  startLaneIndex: 1,
  // Bright minimalist white / light-gray semantic studio atmosphere
  skyColorHex: 0xf4f5f7,
  fogColorHex: 0xf4f5f7,
  fogDensity: 0.0085,
  mapRouteConfig: {
    originQuery: 'Frank H. Ogawa Plaza, Oakland, CA',
    destinationQuery: "Fisherman's Wharf, San Francisco, CA",
    initialCenter: { lat: 37.8051, lng: -122.2725 },
    birdEyeZoom: 15.8,
    overviewZoom: 12.2,
    initialHeadingDeg: 276,
  },
  conflictName: 'Bay Bridge Lane Closure + Work Cones',
  conflictDescription:
    'Maintenance truck with safety-orange traffic cones closes the right lane mid-span on the San Francisco–Oakland Bay Bridge.',
  conflictTriggerZ: 680,
  intersections: [],
  // Simplified matte clay-gray surrounding vehicles matching semantic driving visualization
  initialTraffic: [
    { id: 'BB-CAR-01', type: 'VEHICLE', label: 'Sedan · Lane 2', laneIndex: 1, zOffsetFromStart: 62, speedMph: 41, colorHex: 0x9ca3af },
    { id: 'BB-CAR-02', type: 'VEHICLE', label: 'SUV · Lane 1', laneIndex: 0, zOffsetFromStart: 125, speedMph: 46, colorHex: 0x7c8594 },
    { id: 'BB-CAR-03', type: 'TRUCK', label: 'Box Truck · Lane 1', laneIndex: 0, zOffsetFromStart: 220, speedMph: 39, colorHex: 0x8b94a3 },
    { id: 'BB-CAR-04', type: 'VEHICLE', label: 'Hatchback · Lane 2', laneIndex: 1, zOffsetFromStart: 310, speedMph: 44, colorHex: 0xaab2bf },
    { id: 'BB-CAR-05', type: 'VEHICLE', label: 'Crossover · Lane 1', laneIndex: 0, zOffsetFromStart: 440, speedMph: 47, colorHex: 0x6b7280 },
    { id: 'BB-CAR-06', type: 'TRUCK', label: 'Freight Van · Lane 2', laneIndex: 1, zOffsetFromStart: 610, speedMph: 38, colorHex: 0x94a3b8 },
    { id: 'BB-CAR-07', type: 'VEHICLE', label: 'Coupe · Lane 1', laneIndex: 0, zOffsetFromStart: 860, speedMph: 48, colorHex: 0x86909e },
    { id: 'BB-OPP-01', type: 'VEHICLE', label: 'Eastbound SUV', laneIndex: 0, zOffsetFromStart: 140, speedMph: 48, colorHex: 0xb8c0cc, opposing: true },
    { id: 'BB-OPP-02', type: 'TRUCK', label: 'Eastbound Cargo', laneIndex: 1, zOffsetFromStart: 420, speedMph: 42, colorHex: 0xc2c9d4, opposing: true },
    { id: 'BB-OPP-03', type: 'VEHICLE', label: 'Eastbound Sedan', laneIndex: 0, zOffsetFromStart: 780, speedMph: 46, colorHex: 0xb4bcc8, opposing: true },
  ],
};

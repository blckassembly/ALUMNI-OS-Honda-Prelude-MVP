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

export interface CorridorZoneDef {
  id: 'LOCAL_OAKLAND_MARATHON' | 'BRIDGE_CROSSING' | 'LOCAL_SF_WHARF';
  label: string;
  startMeters: number;
  endMeters: number;
  speedLimitMph: number;
  isBridge: boolean;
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
  zones: CorridorZoneDef[];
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

export function getCorridorZoneAt(
  scenario: ScenarioDefinition,
  distanceMeters: number
): CorridorZoneDef {
  return (
    scenario.zones.find((z) => distanceMeters >= z.startMeters && distanceMeters < z.endMeters) ??
    scenario.zones[scenario.zones.length - 1]
  );
}

export const SAN_FRANCISCO_SCENARIO: ScenarioDefinition = {
  id: 'san-francisco',
  code: 'CORRIDOR 01',
  name: 'Oakland Marathon → Bridge → San Francisco Wharf',
  subtitle: 'Local Oakland Start → Bay Bridge Crossing → Local Waterfront Arrival',
  originLabel: 'Oakland Marathon · Frank H. Ogawa Plaza',
  destinationLabel: "Fisherman's Wharf · San Francisco",
  totalLengthMeters: 2200,
  speedLimitMph: 40,
  zones: [
    {
      id: 'LOCAL_OAKLAND_MARATHON',
      label: 'LOCAL · OAKLAND MARATHON',
      startMeters: 0,
      endMeters: 520,
      speedLimitMph: 25,
      isBridge: false,
    },
    {
      id: 'BRIDGE_CROSSING',
      label: 'BRIDGE SPAN · I-80 W',
      startMeters: 520,
      endMeters: 1620,
      speedLimitMph: 40,
      isBridge: true,
    },
    {
      id: 'LOCAL_SF_WHARF',
      label: "LOCAL · SF EMBARCADERO / WHARF",
      startMeters: 1620,
      endMeters: 2200,
      speedLimitMph: 25,
      isBridge: false,
    },
  ],
  laneCenters: [-1.85, 1.85], // Lane 0 (left lane), Lane 1 (right lane)
  opposingLaneCenters: [-6.4, -10.1],
  startLaneIndex: 1,
  // High-contrast crisp studio atmosphere
  skyColorHex: 0xf7f8fa,
  fogColorHex: 0xf7f8fa,
  fogDensity: 0.0072,
  mapRouteConfig: {
    originQuery: 'Frank H. Ogawa Plaza, Oakland, CA',
    destinationQuery: "Fisherman's Wharf, San Francisco, CA",
    initialCenter: { lat: 37.8051, lng: -122.2725 },
    birdEyeZoom: 16.0,
    overviewZoom: 12.2,
    initialHeadingDeg: 276,
  },
  conflictName: 'Bridge Lane Closure + Work Cones',
  conflictDescription:
    'Maintenance truck with safety-orange traffic cones closes the right lane mid-span on the bridge.',
  conflictTriggerZ: 760,
  intersections: [
    { id: 'OAK-INT-01', label: '14th St & Broadway (Marathon Zone)', zMeters: 185, cycleOffsetSec: 2 },
    { id: 'OAK-INT-02', label: 'Grand Ave Bridge On-Ramp', zMeters: 440, cycleOffsetSec: 9 },
    { id: 'SF-INT-01', label: 'Embarcadero & Ferry Plaza', zMeters: 1760, cycleOffsetSec: 5 },
    { id: 'SF-INT-02', label: 'Beach St · Fisherman’s Wharf Approach', zMeters: 2040, cycleOffsetSec: 11 },
  ],
  // Higher-contrast slate-gray clay traffic vehicles so they stand out sharply on white-clay roads
  initialTraffic: [
    { id: 'CORR-CAR-01', type: 'VEHICLE', label: 'Sedan · Lane 1', laneIndex: 0, zOffsetFromStart: 88, speedMph: 23, colorHex: 0x4b5563 },
    { id: 'CORR-CAR-02', type: 'VEHICLE', label: 'SUV · Lane 2', laneIndex: 1, zOffsetFromStart: 195, speedMph: 24, colorHex: 0x64748b },
    { id: 'CORR-CAR-03', type: 'TRUCK', label: 'Utility Van · Lane 1', laneIndex: 0, zOffsetFromStart: 360, speedMph: 24, colorHex: 0x52525b },
    { id: 'CORR-CAR-04', type: 'VEHICLE', label: 'Hatchback · Lane 2', laneIndex: 1, zOffsetFromStart: 580, speedMph: 34, colorHex: 0x475569 },
    { id: 'CORR-CAR-05', type: 'VEHICLE', label: 'Crossover · Lane 1', laneIndex: 0, zOffsetFromStart: 820, speedMph: 38, colorHex: 0x334155 },
    { id: 'CORR-CAR-06', type: 'TRUCK', label: 'Box Truck · Lane 2', laneIndex: 1, zOffsetFromStart: 1140, speedMph: 34, colorHex: 0x52525b },
    { id: 'CORR-CAR-07', type: 'VEHICLE', label: 'Coupe · Lane 1', laneIndex: 0, zOffsetFromStart: 1510, speedMph: 35, colorHex: 0x475569 },
    { id: 'CORR-CAR-08', type: 'VEHICLE', label: 'Wharf Shuttle · Lane 2', laneIndex: 1, zOffsetFromStart: 1840, speedMph: 22, colorHex: 0x64748b },
    { id: 'CORR-OPP-01', type: 'VEHICLE', label: 'Eastbound SUV', laneIndex: 0, zOffsetFromStart: 150, speedMph: 24, colorHex: 0x94a3b8, opposing: true },
    { id: 'CORR-OPP-02', type: 'TRUCK', label: 'Eastbound Cargo', laneIndex: 1, zOffsetFromStart: 620, speedMph: 36, colorHex: 0x94a3b8, opposing: true },
    { id: 'CORR-OPP-03', type: 'VEHICLE', label: 'Eastbound Sedan', laneIndex: 0, zOffsetFromStart: 1280, speedMph: 36, colorHex: 0x94a3b8, opposing: true },
    { id: 'CORR-OPP-04', type: 'VEHICLE', label: 'Waterfront Taxi', laneIndex: 0, zOffsetFromStart: 1820, speedMph: 22, colorHex: 0x94a3b8, opposing: true },
  ],
};

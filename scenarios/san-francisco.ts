export type CorridorRoadCondition = 'COASTAL_FOG' | 'CLEAR_URBAN' | 'BAYFRONT_WIND' | 'WORK_ZONE';

export interface CorridorZoneDef {
  id: string;
  label: string;
  startZ: number;
  endZ: number;
  speedLimitMph: number;
  roadCondition: CorridorRoadCondition;
}

export interface CorridorWaypointDef {
  id: string;
  label: string;
  zMeters: number;
  expectedManeuver:
    | 'CONTINUE_IN_LANE'
    | 'REDUCE_SPEED'
    | 'CHANGE_LANE_LEFT'
    | 'CHANGE_LANE_RIGHT'
    | 'YIELD'
    | 'TURN_WHEN_PERMITTED'
    | 'REQUEST_STOP';
  lat: number;
  lng: number;
}

export interface CorridorStageDef {
  code: string;
  title: string;
  statusBanner: string;
  intersection: string;
  keyTag: string;
  zMeters: number;
  targetSpeedMph: number;
  lat: number;
  lng: number;
}

export interface ScenarioDefinition {
  id: 'san-francisco';
  title: string;
  subtitle: string;
  totalLengthMeters: number;
  conflictName: string;
  conflictZMeters: number;
  zones: CorridorZoneDef[];
  waypoints: CorridorWaypointDef[];
  stages: CorridorStageDef[];
  polylineLatLngs: Array<{ lat: number; lng: number }>;
}

export const SF_DEFAULT_ORIGIN_ADDRESS = '1455 Market St, San Francisco, CA 94103';
export const SF_DEFAULT_DESTINATION_ADDRESS = '505 Beach St, San Francisco, CA 94133';

export const SF_CORRIDOR_STAGES: CorridorStageDef[] = [
  {
    code: 'UX-001',
    title: 'TRIP INITIALIZATION',
    statusBanner: 'ROUTE INITIALIZED',
    intersection: '1455 Market St',
    keyTag: 'MKT-1455',
    zMeters: 0,
    targetSpeedMph: 0,
    lat: 37.7759,
    lng: -122.4176,
  },
  {
    code: 'UX-002',
    title: 'URBAN DEPARTURE',
    statusBanner: 'URBAN DEPARTURE',
    intersection: 'Market & Van Ness Ave',
    keyTag: 'MKT-VN02',
    zMeters: 172,
    targetSpeedMph: 18,
    lat: 37.7750,
    lng: -122.4191,
  },
  {
    code: 'UX-003',
    title: 'RED-LIGHT RECOGNITION',
    statusBanner: 'RED SIGNAL — HOLDING',
    intersection: 'Van Ness Ave & Hayes St',
    keyTag: 'VN-HAYES',
    zMeters: 486,
    targetSpeedMph: 0,
    lat: 37.7777,
    lng: -122.4195,
  },
  {
    code: 'UX-004',
    title: 'GREEN-LIGHT RELEASE',
    statusBanner: 'GREEN SIGNAL — PROCEEDING',
    intersection: 'Van Ness Ave & Hayes St',
    keyTag: 'VN-HAYES',
    zMeters: 520,
    targetSpeedMph: 12,
    lat: 37.7781,
    lng: -122.4196,
  },
  {
    code: 'UX-005',
    title: 'PEDESTRIAN RECOGNITION',
    statusBanner: 'PEDESTRIAN DETECTED — YIELDING',
    intersection: 'Van Ness Ave & Grove St',
    keyTag: 'SFO-CIVIC-05',
    zMeters: 651,
    targetSpeedMph: 6,
    lat: 37.7791,
    lng: -122.4198,
  },
  {
    code: 'UX-006',
    title: 'SPEED-LIMIT COMPLIANCE',
    statusBanner: 'SPEED COMPLIANCE ACTIVE',
    intersection: 'Opera Plaza to Turk St',
    keyTag: 'S-LIMIT-006',
    zMeters: 1036,
    targetSpeedMph: 21,
    lat: 37.7824,
    lng: -122.4204,
  },
  {
    code: 'UX-007',
    title: 'LANE TRANSITION',
    statusBanner: 'CHECKING ADJACENT LANE',
    intersection: 'Van Ness Ave & Geary Blvd',
    keyTag: 'VN-GEARY',
    zMeters: 1434,
    targetSpeedMph: 22,
    lat: 37.7858,
    lng: -122.4211,
  },
  {
    code: 'UX-008',
    title: 'COMMERCIAL CORRIDOR',
    statusBanner: 'MONITORING URBAN TRAFFIC',
    intersection: 'Van Ness Ave & Sutter St',
    keyTag: 'VAN-NESS-008',
    zMeters: 1691,
    targetSpeedMph: 23,
    lat: 37.7880,
    lng: -122.4215,
  },
  {
    code: 'UX-009',
    title: 'TRANSIT AWARENESS',
    statusBanner: 'TRANSIT INFRASTRUCTURE RECOGNIZED',
    intersection: 'Van Ness Ave & California St',
    keyTag: 'TRANS-009',
    zMeters: 2020,
    targetSpeedMph: 20,
    lat: 37.7908,
    lng: -122.4221,
  },
  {
    code: 'UX-010',
    title: 'STOP-AND-GO TRAFFIC',
    statusBanner: 'FOLLOWING LEAD VEHICLE',
    intersection: 'Van Ness Ave & Broadway',
    keyTag: 'SNG-2000',
    zMeters: 2570,
    targetSpeedMph: 10,
    lat: 37.7955,
    lng: -122.4230,
  },
  {
    code: 'UX-011',
    title: 'COMPLEX SIGNALIZED INTERSECTION',
    statusBanner: 'INTERSECTION CONTROL VERIFIED',
    intersection: 'Van Ness Ave & Lombard St',
    keyTag: 'VNL-011',
    zMeters: 3238,
    targetSpeedMph: 19,
    lat: 37.8012,
    lng: -122.4242,
  },
  {
    code: 'UX-012',
    title: 'RANDOMIZED CONSTRUCTION ZONE',
    statusBanner: 'TEMPORARY LANE RESTRICTION',
    intersection: 'Lombard to Bay St (2850 Van Ness)',
    keyTag: 'VN-2850',
    zMeters: 3436,
    targetSpeedMph: 14,
    lat: 37.8029,
    lng: -122.4245,
  },
  {
    code: 'UX-013',
    title: 'RIGHT-TURN EXECUTION',
    statusBanner: 'PREPARING RIGHT TURN',
    intersection: 'Van Ness Ave & Bay St',
    keyTag: 'VN-BAY',
    zMeters: 3589,
    targetSpeedMph: 11,
    lat: 37.8042,
    lng: -122.4248,
  },
  {
    code: 'UX-014A',
    title: 'WATERFRONT TRANSITION',
    statusBanner: 'WATERFRONT TRANSITION',
    intersection: 'Bay St & Polk St',
    keyTag: 'BAY-POLK-014A',
    zMeters: 3746,
    targetSpeedMph: 18,
    lat: 37.8044,
    lng: -122.4231,
  },
  {
    code: 'UX-014B',
    title: 'WATERFRONT TRANSITION',
    statusBanner: 'WATERFRONT STOP CONTROL',
    intersection: 'Bay St & Larkin St',
    keyTag: 'SFO-014B',
    zMeters: 3894,
    targetSpeedMph: 16,
    lat: 37.8046,
    lng: -122.4215,
  },
  {
    code: 'UX-014C',
    title: 'WATERFRONT TRANSITION',
    statusBanner: 'CABLE CAR CROSSING',
    intersection: 'Bay St & Hyde St',
    keyTag: 'BAY-HYDE-014C',
    zMeters: 4051,
    targetSpeedMph: 15,
    lat: 37.8048,
    lng: -122.4198,
  },
  {
    code: 'UX-015',
    title: 'WATERFRONT SIGNAL RECOGNITION',
    statusBanner: "APPROACHING FISHERMAN'S WHARF",
    intersection: 'Bay St & Leavenworth St',
    keyTag: 'BAY-LVN-015',
    zMeters: 4199,
    targetSpeedMph: 13,
    lat: 37.8050,
    lng: -122.4182,
  },
  {
    code: 'UX-016',
    title: 'NORTH POINT STREET CROSSING',
    statusBanner: 'MONITORING PEDESTRIAN ACTIVITY',
    intersection: 'Leavenworth St & North Point St',
    keyTag: 'SFO-016',
    zMeters: 4316,
    targetSpeedMph: 12,
    lat: 37.8060,
    lng: -122.4184,
  },
  {
    code: 'UX-017',
    title: 'ALL-WAY STOP',
    statusBanner: 'FULL STOP — CHECKING RIGHT OF WAY',
    intersection: 'Leavenworth St & Beach St',
    keyTag: 'LNV-580',
    zMeters: 4433,
    targetSpeedMph: 0,
    lat: 37.8070,
    lng: -122.4186,
  },
  {
    code: 'UX-018',
    title: 'DESTINATION APPROACH',
    statusBanner: 'DESTINATION APPROACH · 120 FT',
    intersection: "Beach St · Fisherman's Wharf",
    keyTag: 'WHARF-505',
    zMeters: 4788,
    targetSpeedMph: 7,
    lat: 37.8076,
    lng: -122.4148,
  },
  {
    code: 'UX-019',
    title: 'ARRIVAL',
    statusBanner: 'ARRIVED AT 505 BEACH ST',
    intersection: '505 Beach St, San Francisco',
    keyTag: 'ARRIVAL-505',
    zMeters: 4990,
    targetSpeedMph: 0,
    lat: 37.8078,
    lng: -122.4126,
  },
];

export const SF_SCENARIO: ScenarioDefinition = {
  id: 'san-francisco',
  title: 'Market → Van Ness → Bay → Leavenworth → Beach St',
  subtitle: '1455 Market St to 505 Beach St · 3.1 mi · 25 MPH',
  totalLengthMeters: 4990,
  conflictName: 'Lombard to Bay Construction Zone (2850 Van Ness)',
  conflictZMeters: 3436,
  zones: [
    {
      id: 'SF_MARKET_DEPART',
      label: 'Market St · Civic Center Departure',
      startZ: 0,
      endZ: 450,
      speedLimitMph: 25,
      roadCondition: 'CLEAR_URBAN',
    },
    {
      id: 'SF_VAN_NESS_LOWER',
      label: 'Van Ness Ave · Civic & Opera Plaza',
      startZ: 450,
      endZ: 1980,
      speedLimitMph: 25,
      roadCondition: 'CLEAR_URBAN',
    },
    {
      id: 'SF_VAN_NESS_UPPER',
      label: 'Van Ness Ave · Nob Hill & Construction',
      startZ: 1980,
      endZ: 3620,
      speedLimitMph: 25,
      roadCondition: 'WORK_ZONE',
    },
    {
      id: 'SF_BAY_LEAVENWORTH',
      label: 'Bay St & Leavenworth · Waterfront',
      startZ: 3620,
      endZ: 4460,
      speedLimitMph: 25,
      roadCondition: 'BAYFRONT_WIND',
    },
    {
      id: 'SF_BEACH_WHARF',
      label: 'Beach St · Fisherman’s Wharf',
      startZ: 4460,
      endZ: 4990,
      speedLimitMph: 25,
      roadCondition: 'COASTAL_FOG',
    },
  ],
  waypoints: [
    {
      id: 'WP_01_ORIGIN',
      label: 'Depart 1455 Market St (UX-001)',
      zMeters: 0,
      expectedManeuver: 'CONTINUE_IN_LANE',
      lat: 37.7759,
      lng: -122.4176,
    },
    {
      id: 'WP_02_VAN_NESS',
      label: 'Right onto Van Ness Ave (UX-002)',
      zMeters: 172,
      expectedManeuver: 'TURN_WHEN_PERMITTED',
      lat: 37.7750,
      lng: -122.4191,
    },
    {
      id: 'WP_03_HAYES',
      label: 'Signal at Van Ness & Hayes St (UX-003/004)',
      zMeters: 486,
      expectedManeuver: 'YIELD',
      lat: 37.7777,
      lng: -122.4195,
    },
    {
      id: 'WP_04_GROVE',
      label: 'Pedestrian Crosswalk · Van Ness & Grove (UX-005)',
      zMeters: 651,
      expectedManeuver: 'REDUCE_SPEED',
      lat: 37.7791,
      lng: -122.4198,
    },
    {
      id: 'WP_05_CONSTRUCTION',
      label: 'Merge Left · 2850 Van Ness Construction (UX-012)',
      zMeters: 3436,
      expectedManeuver: 'CHANGE_LANE_LEFT',
      lat: 37.8029,
      lng: -122.4245,
    },
    {
      id: 'WP_06_BAY',
      label: 'Turn Right onto Bay St (UX-013)',
      zMeters: 3589,
      expectedManeuver: 'TURN_WHEN_PERMITTED',
      lat: 37.8042,
      lng: -122.4248,
    },
    {
      id: 'WP_07_LEAVENWORTH',
      label: 'Turn Left onto Leavenworth St (UX-015)',
      zMeters: 4199,
      expectedManeuver: 'TURN_WHEN_PERMITTED',
      lat: 37.8050,
      lng: -122.4182,
    },
    {
      id: 'WP_08_ALLWAY_STOP',
      label: 'All-Way Stop · Leavenworth & Beach St (UX-017)',
      zMeters: 4433,
      expectedManeuver: 'REQUEST_STOP',
      lat: 37.8070,
      lng: -122.4186,
    },
    {
      id: 'WP_09_DEST',
      label: 'Arrive 505 Beach St, San Francisco (UX-019)',
      zMeters: 4990,
      expectedManeuver: 'REQUEST_STOP',
      lat: 37.8078,
      lng: -122.4126,
    },
  ],
  stages: SF_CORRIDOR_STAGES,
  polylineLatLngs: [
    { lat: 37.7759, lng: -122.4176 }, // UX-001 1455 Market St
    { lat: 37.7750, lng: -122.4191 }, // UX-002 Market & Van Ness
    { lat: 37.7777, lng: -122.4195 }, // UX-003/004 Van Ness & Hayes
    { lat: 37.7791, lng: -122.4198 }, // UX-005 Van Ness & Grove (City Hall)
    { lat: 37.7824, lng: -122.4204 }, // UX-006 Opera Plaza / Turk
    { lat: 37.7858, lng: -122.4211 }, // UX-007 Van Ness & Geary
    { lat: 37.7880, lng: -122.4215 }, // UX-008 Van Ness & Sutter
    { lat: 37.7908, lng: -122.4221 }, // UX-009 Van Ness & California (Cable Car)
    { lat: 37.7955, lng: -122.4230 }, // UX-010 Van Ness & Broadway
    { lat: 37.8012, lng: -122.4242 }, // UX-011 Van Ness & Lombard
    { lat: 37.8029, lng: -122.4245 }, // UX-012 Construction Zone
    { lat: 37.8042, lng: -122.4248 }, // UX-013 Van Ness & Bay
    { lat: 37.8044, lng: -122.4231 }, // UX-014A Bay & Polk
    { lat: 37.8046, lng: -122.4215 }, // UX-014B Bay & Larkin
    { lat: 37.8048, lng: -122.4198 }, // UX-014C Bay & Hyde (Cable Car)
    { lat: 37.8050, lng: -122.4182 }, // UX-015 Bay & Leavenworth
    { lat: 37.8060, lng: -122.4184 }, // UX-016 Leavenworth & North Point
    { lat: 37.8070, lng: -122.4186 }, // UX-017 Leavenworth & Beach (All-Way Stop)
    { lat: 37.8076, lng: -122.4148 }, // UX-018 Beach St Fisherman's Wharf Approach
    { lat: 37.8078, lng: -122.4126 }, // UX-019 505 Beach St
  ],
};

export function getScenarioDefinition(_id?: string): ScenarioDefinition {
  return SF_SCENARIO;
}

export function getCorridorZoneAt(_id: string, distanceMeters: number): CorridorZoneDef {
  const z = Math.max(0, distanceMeters);
  return (
    SF_SCENARIO.zones.find((zone) => z >= zone.startZ && z < zone.endZ) ??
    SF_SCENARIO.zones[SF_SCENARIO.zones.length - 1]
  );
}

export function getCorridorStageAt(distanceMeters: number): CorridorStageDef {
  const z = Math.max(0, distanceMeters);
  let active = SF_CORRIDOR_STAGES[0];
  for (const st of SF_CORRIDOR_STAGES) {
    if (z >= st.zMeters - 18) {
      active = st;
    }
  }
  return active;
}

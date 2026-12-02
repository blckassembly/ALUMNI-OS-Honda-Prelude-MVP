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

export interface ScenarioDefinition {
  id: 'san-francisco';
  title: string;
  subtitle: string;
  totalLengthMeters: number;
  conflictName: string;
  conflictZMeters: number;
  zones: CorridorZoneDef[];
  waypoints: CorridorWaypointDef[];
  polylineLatLngs: Array<{ lat: number; lng: number }>;
}

export const SF_DEFAULT_ORIGIN_ADDRESS = '1455 Market Street, Suite 600, San Francisco, CA';
export const SF_DEFAULT_DESTINATION_ADDRESS = '505 Beach Street Ste 110, San Francisco, CA';

export const SF_SCENARIO: ScenarioDefinition = {
  id: 'san-francisco',
  title: 'San Francisco Market → Wharf Corridor',
  subtitle: '1455 Market St to 505 Beach St · Rush Hour 25 MPH',
  totalLengthMeters: 4820,
  conflictName: 'Market & Embarcadero Lane Work Zone',
  conflictZMeters: 1650,
  zones: [
    {
      id: 'SF_MARKET_MIDTOWN',
      label: 'Market St · Civic Center',
      startZ: 0,
      endZ: 1400,
      speedLimitMph: 25,
      roadCondition: 'COASTAL_FOG',
    },
    {
      id: 'SF_MARKET_FINANCIAL',
      label: 'Market St · Financial District',
      startZ: 1400,
      endZ: 2700,
      speedLimitMph: 25,
      roadCondition: 'WORK_ZONE',
    },
    {
      id: 'SF_EMBARCADERO',
      label: 'The Embarcadero · Ferry Waterfront',
      startZ: 2700,
      endZ: 4050,
      speedLimitMph: 30,
      roadCondition: 'BAYFRONT_WIND',
    },
    {
      id: 'SF_BEACH_WHARF',
      label: 'Beach St · Fisherman’s Wharf',
      startZ: 4050,
      endZ: 4820,
      speedLimitMph: 20,
      roadCondition: 'CLEAR_URBAN',
    },
  ],
  waypoints: [
    {
      id: 'WP_01_ORIGIN',
      label: 'Depart 1455 Market St, Suite 600',
      zMeters: 0,
      expectedManeuver: 'CONTINUE_IN_LANE',
      lat: 37.7755,
      lng: -122.4184,
    },
    {
      id: 'WP_02_POWELL',
      label: 'Market & 5th / Powell Transit Crossing',
      zMeters: 950,
      expectedManeuver: 'YIELD',
      lat: 37.7844,
      lng: -122.4079,
    },
    {
      id: 'WP_03_FERRY',
      label: 'Merge Left at Embarcadero Ferry Plaza',
      zMeters: 2150,
      expectedManeuver: 'CHANGE_LANE_LEFT',
      lat: 37.7955,
      lng: -122.3937,
    },
    {
      id: 'WP_04_PIER27',
      label: 'Embarcadero Cruise Terminal Straight',
      zMeters: 3350,
      expectedManeuver: 'CONTINUE_IN_LANE',
      lat: 37.8057,
      lng: -122.4017,
    },
    {
      id: 'WP_05_BEACH',
      label: 'Turn onto Beach St · Wharf Approach',
      zMeters: 4280,
      expectedManeuver: 'TURN_WHEN_PERMITTED',
      lat: 37.8077,
      lng: -122.4148,
    },
    {
      id: 'WP_06_DEST',
      label: 'Arrive 505 Beach St Ste 110',
      zMeters: 4820,
      expectedManeuver: 'REQUEST_STOP',
      lat: 37.8069,
      lng: -122.4175,
    },
  ],
  polylineLatLngs: [
    { lat: 37.7755, lng: -122.4184 },
    { lat: 37.7798, lng: -122.4133 },
    { lat: 37.7844, lng: -122.4079 },
    { lat: 37.7897, lng: -122.4013 },
    { lat: 37.7955, lng: -122.3937 },
    { lat: 37.8013, lng: -122.3982 },
    { lat: 37.8057, lng: -122.4017 },
    { lat: 37.8081, lng: -122.4086 },
    { lat: 37.8077, lng: -122.4148 },
    { lat: 37.8069, lng: -122.4175 },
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

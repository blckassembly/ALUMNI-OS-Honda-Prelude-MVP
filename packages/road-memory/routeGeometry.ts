import { SF_DEFAULT_DESTINATION_ADDRESS, SF_DEFAULT_ORIGIN_ADDRESS, SF_SCENARIO } from '../../scenarios/san-francisco';

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export interface RouteStepCue {
  instruction: string;
  maneuver: string;
  distanceMeters: number;
  startZMeters: number;
  endZMeters: number;
  lat: number;
  lng: number;
  turnDirection: 'LEFT' | 'RIGHT' | 'STRAIGHT';
}

export interface LocalPointXZ {
  x: number;
  z: number;
}

export interface RouteControlPoint {
  id: string;
  kind: 'STOP_SIGN' | 'TRAFFIC_SIGNAL';
  label: string;
  zMeters: number;
  lat: number;
  lng: number;
  x: number;
  z: number;
  headingRad: number;
  forwardX: number;
  forwardZ: number;
  rightX: number;
  rightZ: number;
  signalPhaseOffsetSec?: number;
}

export interface CorridorHazardZone {
  id: string;
  kind: 'PEDESTRIAN_CROSSWALK' | 'CABLE_CAR_CROSSING' | 'CONSTRUCTION_ZONE';
  label: string;
  zMeters: number;
  lat: number;
  lng: number;
  x: number;
  z: number;
  headingRad: number;
  forwardX: number;
  forwardZ: number;
  rightX: number;
  rightZ: number;
}

export interface ActiveRouteGeometry {
  originAddress: string;
  destinationAddress: string;
  polylineLatLngs: LatLngPoint[];
  localPoints: LocalPointXZ[];
  cumulativeMeters: number[];
  totalDistanceMeters: number;
  durationMillis: number;
  steps: RouteStepCue[];
  controls: RouteControlPoint[];
  hazardZones: CorridorHazardZone[];
  refLat: number;
  refLng: number;
  source: 'routes-api' | 'corridor-fallback';
}

export interface RouteSample {
  lat: number;
  lng: number;
  x: number;
  z: number;
  headingDeg: number;
  headingRad: number;
  forwardX: number;
  forwardZ: number;
  rightX: number;
  rightZ: number;
  upcomingTurn: 'LEFT' | 'RIGHT' | 'OFF';
  nextStep: RouteStepCue | null;
  distToNextStepMeters: number;
}

const EARTH_RADIUS_M = 6371000;

export function haversineMeters(a: LatLngPoint, b: LatLngPoint): number {
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function bearingDegBetween(a: LatLngPoint, b: LatLngPoint): number {
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  const deg = (Math.atan2(y, x) * 180) / Math.PI;
  return (deg + 360) % 360;
}

export function latLngToLocalXZ(
  pt: LatLngPoint,
  refLat: number,
  refLng: number
): LocalPointXZ {
  const latRad = (refLat * Math.PI) / 180;
  const x = ((pt.lng - refLng) * Math.PI) / 180 * EARTH_RADIUS_M * Math.cos(latRad);
  const z = -(((pt.lat - refLat) * Math.PI) / 180 * EARTH_RADIUS_M);
  return { x, z };
}

export function distToSegment2DSquared(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq <= 1e-8) {
    const dx = px - ax;
    const dz = pz - az;
    return dx * dx + dz * dz;
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / lenSq));
  const cx = ax + vx * t;
  const cz = az + vz * t;
  const dx = px - cx;
  const dz = pz - cz;
  return dx * dx + dz * dz;
}

function findDistanceForLocalXZ(
  localPoints: LocalPointXZ[],
  cumulativeMeters: number[],
  px: number,
  pz: number
): number {
  let bestDistSq = Infinity;
  let bestMeters = 0;
  for (let i = 0; i < localPoints.length - 1; i++) {
    const a = localPoints[i];
    const b = localPoints[i + 1];
    const vx = b.x - a.x;
    const vz = b.z - a.z;
    const lenSq = vx * vx + vz * vz;
    const t =
      lenSq <= 1e-8
        ? 0
        : Math.max(0, Math.min(1, ((px - a.x) * vx + (pz - a.z) * vz) / lenSq));
    const cx = a.x + vx * t;
    const cz = a.z + vz * t;
    const dSq = (px - cx) * (px - cx) + (pz - cz) * (pz - cz);
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      const startM = cumulativeMeters[i] ?? 0;
      const endM = cumulativeMeters[i + 1] ?? startM;
      bestMeters = startM + (endM - startM) * t;
    }
  }
  return bestMeters;
}

export function projectLatLngToRouteDistance(
  route: ActiveRouteGeometry,
  lat: number,
  lng: number
): number {
  const local = latLngToLocalXZ({ lat, lng }, route.refLat, route.refLng);
  return findDistanceForLocalXZ(route.localPoints, route.cumulativeMeters, local.x, local.z);
}

export function inferTurnDirection(maneuverText: string): 'LEFT' | 'RIGHT' | 'STRAIGHT' {
  const upper = maneuverText.toUpperCase();
  if (upper.includes('LEFT') || upper.includes('UTURN_LEFT')) return 'LEFT';
  if (upper.includes('RIGHT') || upper.includes('UTURN_RIGHT')) return 'RIGHT';
  return 'STRAIGHT';
}

export function getSignalStateAtTime(
  ctrl: Pick<RouteControlPoint, 'signalPhaseOffsetSec'>,
  timeMs: number
): 'GREEN' | 'YELLOW' | 'RED' {
  const phaseSec = ((timeMs / 1000) + (ctrl.signalPhaseOffsetSec ?? 0)) % 22;
  if (phaseSec < 10) return 'GREEN';
  if (phaseSec < 13) return 'YELLOW';
  return 'RED';
}

function normalizeSignedAngleDeg(delta: number): number {
  return ((delta + 180) % 360 + 360) % 360 - 180;
}

function sampleGeometryCore(
  polylineLatLngs: LatLngPoint[],
  localPoints: LocalPointXZ[],
  cumulativeMeters: number[],
  totalDistanceMeters: number,
  distanceMeters: number
): {
  lat: number;
  lng: number;
  x: number;
  z: number;
  headingDeg: number;
  headingRad: number;
  forwardX: number;
  forwardZ: number;
  rightX: number;
  rightZ: number;
  segIdx: number;
} {
  const clampedD = Math.max(0, Math.min(totalDistanceMeters, distanceMeters));

  let segIdx = 0;
  while (segIdx < cumulativeMeters.length - 2 && cumulativeMeters[segIdx + 1] < clampedD) {
    segIdx++;
  }

  const segStart = cumulativeMeters[segIdx] ?? 0;
  const segEnd = cumulativeMeters[segIdx + 1] ?? totalDistanceMeters;
  const segLen = Math.max(0.001, segEnd - segStart);
  const t = Math.max(0, Math.min(1, (clampedD - segStart) / segLen));

  const p0 = polylineLatLngs[segIdx];
  const p1 = polylineLatLngs[segIdx + 1] ?? p0;
  const l0 = localPoints[segIdx];
  const l1 = localPoints[segIdx + 1] ?? l0;

  const lat = p0.lat + (p1.lat - p0.lat) * t;
  const lng = p0.lng + (p1.lng - p0.lng) * t;
  const x = l0.x + (l1.x - l0.x) * t;
  const z = l0.z + (l1.z - l0.z) * t;

  // Smooth heading across corners by blending a 12m look-ahead point
  const lookDist = Math.min(totalDistanceMeters, clampedD + 12);
  let lookIdx = segIdx;
  while (lookIdx < cumulativeMeters.length - 2 && cumulativeMeters[lookIdx + 1] < lookDist) {
    lookIdx++;
  }
  const ls = cumulativeMeters[lookIdx] ?? 0;
  const le = cumulativeMeters[lookIdx + 1] ?? totalDistanceMeters;
  const lt = Math.max(0, Math.min(1, (lookDist - ls) / Math.max(0.001, le - ls)));
  const ll0 = localPoints[lookIdx];
  const ll1 = localPoints[lookIdx + 1] ?? ll0;
  const lx = ll0.x + (ll1.x - ll0.x) * lt;
  const lz = ll0.z + (ll1.z - ll0.z) * lt;

  let dx = lx - x;
  let dz = lz - z;
  if (Math.hypot(dx, dz) < 0.2) {
    dx = l1.x - l0.x;
    dz = l1.z - l0.z;
  }

  const headingRad = Math.atan2(dx, -dz);
  const headingDeg = ((headingRad * 180) / Math.PI + 360) % 360;
  const forwardX = Math.sin(headingRad);
  const forwardZ = -Math.cos(headingRad);
  const rightX = Math.cos(headingRad);
  const rightZ = Math.sin(headingRad);

  return { lat, lng, x, z, headingDeg, headingRad, forwardX, forwardZ, rightX, rightZ, segIdx };
}

export function buildRouteGeometryFromPoints(params: {
  originAddress: string;
  destinationAddress: string;
  polylineLatLngs: LatLngPoint[];
  durationMillis?: number;
  reportedDistanceMeters?: number;
  steps?: RouteStepCue[];
  source: 'routes-api' | 'corridor-fallback';
}): ActiveRouteGeometry {
  const rawPts =
    params.polylineLatLngs.length >= 2
      ? params.polylineLatLngs
      : SF_SCENARIO.polylineLatLngs;

  // Filter duplicate adjacent coordinates so segment tangents stay well-defined
  const pts: LatLngPoint[] = [rawPts[0]];
  for (let i = 1; i < rawPts.length; i++) {
    if (haversineMeters(pts[pts.length - 1], rawPts[i]) >= 1.5 || i === rawPts.length - 1) {
      pts.push(rawPts[i]);
    }
  }
  if (pts.length < 2) {
    pts.push({ lat: rawPts[0].lat + 0.001, lng: rawPts[0].lng + 0.001 });
  }

  const refLat = pts[0].lat;
  const refLng = pts[0].lng;
  const localPoints = pts.map((p) => latLngToLocalXZ(p, refLat, refLng));

  const cumulativeMeters: number[] = [0];
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const dx = localPoints[i].x - localPoints[i - 1].x;
    const dz = localPoints[i].z - localPoints[i - 1].z;
    acc += Math.hypot(dx, dz);
    cumulativeMeters.push(acc);
  }

  const totalDistanceMeters = Math.max(
    10,
    params.reportedDistanceMeters && params.reportedDistanceMeters > 20
      ? params.reportedDistanceMeters
      : acc
  );

  // Rescale cumulativeMeters proportionally if reportedDistanceMeters differs slightly from polyline chord sum
  if (acc > 0 && Math.abs(totalDistanceMeters - acc) > 5) {
    const scale = totalDistanceMeters / acc;
    for (let i = 0; i < cumulativeMeters.length; i++) {
      cumulativeMeters[i] *= scale;
    }
  }

  const defaultSteps: RouteStepCue[] =
    params.steps && params.steps.length > 0
      ? params.steps
      : SF_SCENARIO.waypoints.map((wp, idx) => {
          const prevZ = idx === 0 ? 0 : SF_SCENARIO.waypoints[idx - 1].zMeters;
          const scaledEnd = (wp.zMeters / Math.max(1, SF_SCENARIO.totalLengthMeters)) * totalDistanceMeters;
          const scaledStart = (prevZ / Math.max(1, SF_SCENARIO.totalLengthMeters)) * totalDistanceMeters;
          return {
            instruction: wp.label,
            maneuver: wp.expectedManeuver,
            distanceMeters: Math.max(0, scaledEnd - scaledStart),
            startZMeters: scaledStart,
            endZMeters: scaledEnd,
            lat: wp.lat,
            lng: wp.lng,
            turnDirection:
              wp.expectedManeuver === 'CHANGE_LANE_LEFT' || wp.label.includes('Left')
                ? 'LEFT'
                : wp.expectedManeuver === 'TURN_WHEN_PERMITTED' || wp.label.includes('Right')
                  ? 'RIGHT'
                  : 'STRAIGHT',
          };
        });

  // Derive synchronized map & 3D road traffic controls (Stop Signs + Signals) along the route
  const controlSpecs: Array<{
    id: string;
    kind: 'STOP_SIGN' | 'TRAFFIC_SIGNAL';
    label: string;
    zMeters: number;
    signalPhaseOffsetSec?: number;
  }> = [];

  const hazardSpecs: Array<{
    id: string;
    kind: CorridorHazardZone['kind'];
    label: string;
    zMeters: number;
  }> = [];

  const isDefaultSfCorridor =
    params.source === 'corridor-fallback' ||
    (params.originAddress.toLowerCase().includes('1455 market') &&
      params.destinationAddress.toLowerCase().includes('505 beach'));
  const snapLatLng = (lat: number, lng: number, offsetMeters = 0) => {
    const local = latLngToLocalXZ({ lat, lng }, refLat, refLng);
    const d = findDistanceForLocalXZ(localPoints, cumulativeMeters, local.x, local.z);
    return Math.max(12, Math.min(totalDistanceMeters - 12, d + offsetMeters));
  };

  if (isDefaultSfCorridor) {
    const corridorControls: Array<{
      id: string;
      kind: 'STOP_SIGN' | 'TRAFFIC_SIGNAL';
      label: string;
      zMeters: number;
      signalPhaseOffsetSec?: number;
    }> = [
      { id: 'CTRL_01_MARKET_VANNESS', kind: 'TRAFFIC_SIGNAL', label: 'Market & Van Ness Signal', zMeters: snapLatLng(37.7750, -122.4191, -11), signalPhaseOffsetSec: 2 },
      { id: 'CTRL_02_VANNESS_HAYES', kind: 'TRAFFIC_SIGNAL', label: 'Van Ness & Hayes St Signal', zMeters: snapLatLng(37.7777, -122.4195), signalPhaseOffsetSec: 15 },
      { id: 'CTRL_03_VANNESS_GROVE', kind: 'TRAFFIC_SIGNAL', label: 'Van Ness & Grove Signal', zMeters: snapLatLng(37.7791, -122.4198), signalPhaseOffsetSec: 3 },
      { id: 'CTRL_04_VANNESS_GEARY', kind: 'TRAFFIC_SIGNAL', label: 'Van Ness & Geary Blvd Signal', zMeters: snapLatLng(37.7858, -122.4211), signalPhaseOffsetSec: 5 },
      { id: 'CTRL_05_VANNESS_CALIFORNIA', kind: 'TRAFFIC_SIGNAL', label: 'Van Ness & California Signal', zMeters: snapLatLng(37.7908, -122.4221), signalPhaseOffsetSec: 1 },
      { id: 'CTRL_06_VANNESS_LOMBARD', kind: 'TRAFFIC_SIGNAL', label: 'Van Ness & Lombard Signal', zMeters: snapLatLng(37.8012, -122.4242), signalPhaseOffsetSec: 4 },
      { id: 'CTRL_07_VANNESS_BAY', kind: 'TRAFFIC_SIGNAL', label: 'Van Ness & Bay St Signal', zMeters: snapLatLng(37.8042, -122.4248, -11), signalPhaseOffsetSec: 3 },
      { id: 'CTRL_08_BAY_LARKIN', kind: 'STOP_SIGN', label: 'Bay & Larkin Stop Sign', zMeters: snapLatLng(37.8046, -122.4215) },
      { id: 'CTRL_09_BAY_LEAVENWORTH', kind: 'TRAFFIC_SIGNAL', label: 'Bay & Leavenworth Signal', zMeters: snapLatLng(37.8050, -122.4182, -11), signalPhaseOffsetSec: 2 },
      { id: 'CTRL_10_LEAVENWORTH_BEACH', kind: 'STOP_SIGN', label: 'Leavenworth & Beach All-Way Stop', zMeters: snapLatLng(37.8070, -122.4186, -11) },
    ];
    for (const c of corridorControls) {
      if (c.zMeters < totalDistanceMeters - 25) {
        controlSpecs.push(c);
      }
    }

    hazardSpecs.push(
      { id: 'HAZ_PED_GROVE', kind: 'PEDESTRIAN_CROSSWALK', label: 'Van Ness & Grove Crosswalk (UX-005)', zMeters: snapLatLng(37.7791, -122.4198) },
      { id: 'HAZ_TRAM_CALIF', kind: 'CABLE_CAR_CROSSING', label: 'California St Cable Car Line (UX-009)', zMeters: snapLatLng(37.7908, -122.4221) },
      { id: 'HAZ_CONSTR_2850', kind: 'CONSTRUCTION_ZONE', label: '2850 Van Ness Construction Zone (UX-012)', zMeters: snapLatLng(37.8029, -122.4245) },
      { id: 'HAZ_TRAM_HYDE', kind: 'CABLE_CAR_CROSSING', label: 'Hyde St Cable Car Crossing (UX-014C)', zMeters: snapLatLng(37.8048, -122.4198) },
      { id: 'HAZ_PED_NORTHPT', kind: 'PEDESTRIAN_CROSSWALK', label: 'Leavenworth & North Point Crosswalk (UX-016)', zMeters: snapLatLng(37.8060, -122.4184) },
      { id: 'HAZ_PED_BEACH', kind: 'PEDESTRIAN_CROSSWALK', label: 'Leavenworth & Beach Crosswalk (UX-017)', zMeters: snapLatLng(37.8070, -122.4186, -11) }
    );
  } else {
    // Dynamic custom-address Routes API mode: place initial Stop Sign ahead + controls at turn/step intersections
    const usedZ: number[] = [];
    const pushIfClear = (spec: {
      id: string;
      kind: 'STOP_SIGN' | 'TRAFFIC_SIGNAL';
      label: string;
      zMeters: number;
      signalPhaseOffsetSec?: number;
    }) => {
      if (spec.zMeters < 55 || spec.zMeters > totalDistanceMeters - 35) return;
      if (usedZ.some((z) => Math.abs(z - spec.zMeters) < 110)) return;
      usedZ.push(spec.zMeters);
      controlSpecs.push(spec);
    };

    pushIfClear({
      id: 'CTRL_ROUTE_START_STOP',
      kind: 'STOP_SIGN',
      label: 'Corridor Entry Stop Sign',
      zMeters: Math.min(95, totalDistanceMeters * 0.25),
    });

    defaultSteps.forEach((step, idx) => {
      const z = step.endZMeters;
      const isTurn = step.turnDirection !== 'STRAIGHT';
      pushIfClear({
        id: `CTRL_STEP_${idx}`,
        kind: isTurn ? 'STOP_SIGN' : 'TRAFFIC_SIGNAL',
        label: step.instruction,
        zMeters: z,
        signalPhaseOffsetSec: (idx * 7) % 22,
      });
    });

    controlSpecs.sort((a, b) => a.zMeters - b.zMeters);
  }

  const controls: RouteControlPoint[] = controlSpecs.map((spec) => {
    const sampled = sampleGeometryCore(
      pts,
      localPoints,
      cumulativeMeters,
      totalDistanceMeters,
      spec.zMeters
    );
    return {
      ...spec,
      lat: sampled.lat,
      lng: sampled.lng,
      x: sampled.x,
      z: sampled.z,
      headingRad: sampled.headingRad,
      forwardX: sampled.forwardX,
      forwardZ: sampled.forwardZ,
      rightX: sampled.rightX,
      rightZ: sampled.rightZ,
    };
  });

  const hazardZones: CorridorHazardZone[] = hazardSpecs
    .filter((h) => h.zMeters < totalDistanceMeters - 20)
    .map((spec) => {
      const sampled = sampleGeometryCore(
        pts,
        localPoints,
        cumulativeMeters,
        totalDistanceMeters,
        spec.zMeters
      );
      return {
        ...spec,
        lat: sampled.lat,
        lng: sampled.lng,
        x: sampled.x,
        z: sampled.z,
        headingRad: sampled.headingRad,
        forwardX: sampled.forwardX,
        forwardZ: sampled.forwardZ,
        rightX: sampled.rightX,
        rightZ: sampled.rightZ,
      };
    });

  return {
    originAddress: params.originAddress,
    destinationAddress: params.destinationAddress,
    polylineLatLngs: pts,
    localPoints,
    cumulativeMeters,
    totalDistanceMeters,
    durationMillis: params.durationMillis && params.durationMillis > 0 ? params.durationMillis : 19 * 60 * 1000,
    steps: defaultSteps,
    controls,
    hazardZones,
    refLat,
    refLng,
    source: params.source,
  };
}

export function createDefaultCorridorGeometry(): ActiveRouteGeometry {
  return buildRouteGeometryFromPoints({
    originAddress: SF_DEFAULT_ORIGIN_ADDRESS,
    destinationAddress: SF_DEFAULT_DESTINATION_ADDRESS,
    polylineLatLngs: SF_SCENARIO.polylineLatLngs,
    reportedDistanceMeters: SF_SCENARIO.totalLengthMeters,
    durationMillis: 19 * 60 * 1000,
    source: 'corridor-fallback',
  });
}

export function sampleRouteAtDistance(
  route: ActiveRouteGeometry,
  distanceMeters: number
): RouteSample {
  const { polylineLatLngs, localPoints, cumulativeMeters, totalDistanceMeters, steps } = route;
  const clampedD = Math.max(0, Math.min(totalDistanceMeters, distanceMeters));

  const core = sampleGeometryCore(
    polylineLatLngs,
    localPoints,
    cumulativeMeters,
    totalDistanceMeters,
    clampedD
  );

  // Detect upcoming map curve / turn within next 55 meters
  let upcomingTurn: 'LEFT' | 'RIGHT' | 'OFF' = 'OFF';
  const farDist = Math.min(totalDistanceMeters, clampedD + 55);
  let farIdx = core.segIdx;
  while (farIdx < cumulativeMeters.length - 2 && cumulativeMeters[farIdx + 1] < farDist) {
    farIdx++;
  }
  if (farIdx > core.segIdx && farIdx < polylineLatLngs.length - 1) {
    const p0 = polylineLatLngs[core.segIdx];
    const p1 = polylineLatLngs[core.segIdx + 1] ?? p0;
    const segHeading = bearingDegBetween(p0, p1);
    const nextHeading = bearingDegBetween(polylineLatLngs[farIdx], polylineLatLngs[farIdx + 1]);
    const turnDelta = normalizeSignedAngleDeg(nextHeading - segHeading);
    if (turnDelta < -18) upcomingTurn = 'LEFT';
    else if (turnDelta > 18) upcomingTurn = 'RIGHT';
  }

  const nextStep =
    steps.find((s) => clampedD < s.endZMeters - 10) ?? steps[steps.length - 1] ?? null;
  const distToNextStepMeters = nextStep ? Math.max(0, nextStep.endZMeters - clampedD) : 0;

  return {
    lat: core.lat,
    lng: core.lng,
    x: core.x,
    z: core.z,
    headingDeg: core.headingDeg,
    headingRad: core.headingRad,
    forwardX: core.forwardX,
    forwardZ: core.forwardZ,
    rightX: core.rightX,
    rightZ: core.rightZ,
    upcomingTurn,
    nextStep,
    distToNextStepMeters,
  };
}

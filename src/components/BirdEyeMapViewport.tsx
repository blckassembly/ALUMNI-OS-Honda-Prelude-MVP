/// <reference types="google.maps" />
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  Map as GoogleMap,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { Compass, Navigation } from 'lucide-react';
import { useSimulation } from '../context/SimulationContext';
import {
  buildRouteGeometryFromPoints,
  getSignalStateAtTime,
  inferTurnDirection,
  type LatLngPoint,
  type RouteControlPoint,
  type RouteStepCue,
} from '../../packages/road-memory/routeGeometry';

const GOOGLE_MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) ?? '';

type MapPovMode = 'CAR_POV' | 'ROUTE_OVERVIEW';

function toLatLngLiteral(pt: unknown): LatLngPoint | null {
  if (!pt || typeof pt !== 'object') return null;
  const p = pt as { lat?: number | (() => number); lng?: number | (() => number) };
  const lat = typeof p.lat === 'function' ? p.lat() : p.lat;
  const lng = typeof p.lng === 'function' ? p.lng() : p.lng;
  if (typeof lat !== 'number' || typeof lng !== 'number' || Number.isNaN(lat) || Number.isNaN(lng)) {
    return null;
  }
  return { lat, lng };
}

const MapRouteAndFollower: React.FC<{
  originAddress: string;
  destinationAddress: string;
  routePath: LatLngPoint[];
  controls: RouteControlPoint[];
  signalClockMs: number;
  egoPos: LatLngPoint;
  headingDeg: number;
  povMode: MapPovMode;
  onRouteComputed: (route: ReturnType<typeof buildRouteGeometryFromPoints>) => void;
}> = ({
  originAddress,
  destinationAddress,
  routePath,
  controls,
  signalClockMs,
  egoPos,
  headingDeg,
  povMode,
  onRouteComputed,
}) => {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastRouteKeyRef = useRef<string>('');
  const lastViewportRef = useRef<google.maps.LatLngBounds | null>(null);

  // Compute live driving route via modern Maps JS Routes SDK (no legacy DirectionsService / no CORS fetch)
  useEffect(() => {
    if (!routesLib || !map || !originAddress.trim() || !destinationAddress.trim()) return;
    const key = `${originAddress.trim()}=>${destinationAddress.trim()}`;
    if (lastRouteKeyRef.current === key) return;
    lastRouteKeyRef.current = key;

    const RouteClass = (routesLib as unknown as {
      Route?: {
        computeRoutes: (req: Record<string, unknown>) => Promise<{ routes?: unknown[] }>;
      };
    }).Route;

    if (!RouteClass?.computeRoutes) return;

    let cancelled = false;
    RouteClass.computeRoutes({
      origin: originAddress.trim(),
      destination: destinationAddress.trim(),
      travelMode: 'DRIVING',
      fields: ['path', 'distanceMeters', 'durationMillis', 'viewport', 'legs'],
    })
      .then(({ routes }) => {
        if (cancelled || !routes || routes.length === 0) return;
        const primary = routes[0] as {
          path?: unknown[];
          distanceMeters?: number;
          durationMillis?: number;
          viewport?: google.maps.LatLngBounds;
          legs?: Array<{
            steps?: Array<{
              distanceMeters?: number;
              instructions?: string;
              maneuver?: string;
              path?: unknown[];
              startLocation?: unknown;
              endLocation?: unknown;
            }>;
          }>;
        };

        const pts: LatLngPoint[] = [];
        for (const raw of primary.path ?? []) {
          const lit = toLatLngLiteral(raw);
          if (lit) pts.push(lit);
        }

        const steps: RouteStepCue[] = [];
        let accMeters = 0;
        for (const leg of primary.legs ?? []) {
          for (const st of leg.steps ?? []) {
            const dist = Math.max(0, Number(st.distanceMeters ?? 0));
            const startLoc =
              toLatLngLiteral(st.endLocation) ??
              toLatLngLiteral(st.startLocation) ??
              pts[pts.length - 1] ??
              egoPos;
            const instr = String(st.instructions ?? 'Continue along route')
              .replace(/<[^>]+>/g, ' ')
              .replace(/\s+/g, ' ')
              .trim();
            const maneuver = String(st.maneuver ?? '');
            steps.push({
              instruction: instr || 'Continue along route',
              maneuver,
              distanceMeters: dist,
              startZMeters: accMeters,
              endZMeters: accMeters + dist,
              lat: startLoc.lat,
              lng: startLoc.lng,
              turnDirection: inferTurnDirection(`${maneuver} ${instr}`),
            });
            accMeters += dist;
          }
        }

        if (pts.length >= 2) {
          onRouteComputed(
            buildRouteGeometryFromPoints({
              originAddress: originAddress.trim(),
              destinationAddress: destinationAddress.trim(),
              polylineLatLngs: pts,
              reportedDistanceMeters: primary.distanceMeters,
              durationMillis: primary.durationMillis,
              steps,
              source: 'routes-api',
            })
          );
        }

        if (primary.viewport) {
          lastViewportRef.current = primary.viewport;
          if (povMode === 'ROUTE_OVERVIEW') {
            map.fitBounds(primary.viewport);
          }
        }
      })
      .catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err ?? '');
        if (msg.includes('OVER_QUERY_LIMIT') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [destinationAddress, egoPos, map, onRouteComputed, originAddress, povMode, routesLib]);

  // Draw route polyline directly from activeRoute in Google Maps signature blue
  useEffect(() => {
    if (!map || !mapsLib || routePath.length < 2) return;
    polylinesRef.current.forEach((p) => p.setMap(null));
    const poly = new mapsLib.Polyline({
      path: routePath,
      geodesic: true,
      strokeColor: '#2563eb',
      strokeOpacity: 0.92,
      strokeWeight: 6,
      map,
    });
    polylinesRef.current = [poly];
    return () => {
      poly.setMap(null);
    };
  }, [map, mapsLib, routePath]);

  // Keep map camera locked to Car POV (heading-up follow) or Route Overview
  useEffect(() => {
    if (!map) return;
    if (povMode === 'CAR_POV') {
      map.moveCamera({
        center: egoPos,
        heading: headingDeg,
        tilt: 45,
        zoom: 17.2,
      });
    } else if (lastViewportRef.current) {
      map.fitBounds(lastViewportRef.current);
      map.moveCamera({ heading: 0, tilt: 0 });
    } else if (routePath.length >= 2) {
      const bounds = new google.maps.LatLngBounds();
      for (const p of routePath) bounds.extend(p);
      map.fitBounds(bounds);
      map.moveCamera({ heading: 0, tilt: 0 });
    }
  }, [egoPos, headingDeg, map, povMode, routePath]);

  return (
    <>
      {controls.map((ctrl) => {
        if (ctrl.kind === 'STOP_SIGN') {
          return (
            <AdvancedMarker
              key={ctrl.id}
              position={{ lat: ctrl.lat, lng: ctrl.lng }}
              title={ctrl.label}
            >
              <div className="px-1.5 py-0.5 rounded bg-red-600 border-2 border-white text-white font-mono-num text-[9px] font-extrabold tracking-wider shadow-md">
                STOP
              </div>
            </AdvancedMarker>
          );
        }
        const st = getSignalStateAtTime(ctrl, signalClockMs);
        const bg =
          st === 'RED'
            ? 'bg-red-600'
            : st === 'YELLOW'
              ? 'bg-amber-400'
              : 'bg-emerald-500';
        return (
          <AdvancedMarker
            key={ctrl.id}
            position={{ lat: ctrl.lat, lng: ctrl.lng }}
            title={`${ctrl.label} (${st})`}
          >
            <div className={`w-4 h-4 rounded-full ${bg} border-2 border-white shadow-md`} />
          </AdvancedMarker>
        );
      })}

      <AdvancedMarker position={egoPos} title="Honda Prelude (Ego)" zIndex={50}>
        <div
          style={{
            transform: `rotate(${povMode === 'CAR_POV' ? 0 : headingDeg}deg)`,
            transition: 'transform 120ms linear',
          }}
          className="w-8 h-8 rounded-full bg-white border-[2.5px] border-blue-600 shadow-lg flex items-center justify-center"
        >
          <Navigation className="w-4 h-4 text-blue-600 fill-blue-600" />
        </div>
      </AdvancedMarker>
    </>
  );
};

/**
 * High-contrast minimalist Google Maps-style vector cartography pane for the right 40% of the split screen.
 * Follows the Prelude in Car POV (heading-up) or Route Overview, synced 1:1 with the 3D drive path,
 * Stop Signs, Signals, Construction Zones, and Landmarks.
 */
export const BirdEyeMapViewport: React.FC<{
  defaultView: 'BIRD_EYE' | 'ROUTE_OVERVIEW';
  compactHud?: boolean;
  zeroDistraction?: boolean;
}> = ({ defaultView, zeroDistraction = false }) => {
  const {
    activeRoute,
    setActiveRouteGeometry,
    currentRouteSample,
    originAddress,
    destinationAddress,
    perception,
    activeStage,
  } = useSimulation();

  const [povMode, setPovMode] = useState<MapPovMode>(
    defaultView === 'ROUTE_OVERVIEW' ? 'ROUTE_OVERVIEW' : 'CAR_POV'
  );
  const [mapFailed, setMapFailed] = useState(false);
  const [signalClockMs, setSignalClockMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setSignalClockMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);

  const routePath = activeRoute.polylineLatLngs;
  const egoPos = useMemo(
    () => ({ lat: currentRouteSample.lat, lng: currentRouteSample.lng }),
    [currentRouteSample.lat, currentRouteSample.lng]
  );

  const bounds = useMemo(() => {
    let minLat = 37.772;
    let maxLat = 37.812;
    let minLng = -122.432;
    let maxLng = -122.406;
    if (routePath.length >= 2) {
      const lats = routePath.map((p) => p.lat);
      const lngs = routePath.map((p) => p.lng);
      minLat = Math.min(...lats);
      maxLat = Math.max(...lats);
      minLng = Math.min(...lngs);
      maxLng = Math.max(...lngs);
      const padLat = Math.max(0.004, (maxLat - minLat) * 0.22);
      const padLng = Math.max(0.005, (maxLng - minLng) * 0.22);
      minLat -= padLat;
      maxLat += padLat;
      minLng -= padLng;
      maxLng += padLng;
    }
    return { minLat, maxLat, minLng, maxLng };
  }, [routePath]);

  const useLiveGoogleMap = Boolean(GOOGLE_MAPS_API_KEY) && !mapFailed;

  if (useLiveGoogleMap) {
    return (
      <div data-swipe-ignore="true" className="relative w-full h-full bg-[#e5e9f0]">
        <GoogleMap
          mapId="DEMO_MAP_ID"
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          defaultCenter={egoPos}
          defaultZoom={povMode === 'CAR_POV' ? 17.2 : 13.6}
          defaultTilt={povMode === 'CAR_POV' ? 45 : 0}
          disableDefaultUI
          gestureHandling="greedy"
          onTilesLoaded={() => setMapFailed(false)}
          className="w-full h-full"
        >
          <MapRouteAndFollower
            originAddress={originAddress}
            destinationAddress={destinationAddress}
            routePath={routePath}
            controls={activeRoute.controls}
            signalClockMs={signalClockMs}
            egoPos={egoPos}
            headingDeg={currentRouteSample.headingDeg}
            povMode={povMode}
            onRouteComputed={setActiveRouteGeometry}
          />
        </GoogleMap>

        {!zeroDistraction && (
          <button
            type="button"
            onClick={() => setPovMode((m) => (m === 'CAR_POV' ? 'ROUTE_OVERVIEW' : 'CAR_POV'))}
            className="absolute top-3 right-3 z-10 bg-white/95 hover:bg-white border border-neutral-300 rounded px-2 py-1 flex items-center gap-1.5 text-[10px] font-mono-num font-semibold text-neutral-700 shadow-xs cursor-pointer"
          >
            <Compass className="w-3 h-3 text-blue-600" />
            <span>{povMode === 'CAR_POV' ? 'CAR POV' : 'OVERVIEW'}</span>
          </button>
        )}
      </div>
    );
  }

  // Vector cartography synced 1:1 to real Market -> Van Ness -> Bay -> Leavenworth -> Beach coordinates
  const toSvg = (pt: LatLngPoint) => ({
    x: ((pt.lng - bounds.minLng) / Math.max(0.0001, bounds.maxLng - bounds.minLng)) * 520 + 60,
    y: ((bounds.maxLat - pt.lat) / Math.max(0.0001, bounds.maxLat - bounds.minLat)) * 640 + 50,
  });

  const svgPoints = routePath.map(toSvg);
  const pathD = svgPoints
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const egoSvg = toSvg(egoPos);

  const cameraTransform =
    povMode === 'CAR_POV'
      ? `translate(320, 430) scale(2.7) rotate(${(-currentRouteSample.headingDeg).toFixed(1)}) translate(${-egoSvg.x.toFixed(1)}, ${-egoSvg.y.toFixed(1)})`
      : '';

  // Compute exact SVG positions for named cross streets & SF landmarks
  const marketStart = toSvg({ lat: 37.7795, lng: -122.4110 });
  const marketEnd = toSvg({ lat: 37.7720, lng: -122.4235 });
  const vnBottom = toSvg({ lat: 37.7720, lng: -122.4188 });
  const vnTop = toSvg({ lat: 37.8075, lng: -122.4254 });
  const bayLeft = toSvg({ lat: 37.8038, lng: -122.4320 });
  const bayRight = toSvg({ lat: 37.8054, lng: -122.4080 });
  const lvnBottom = toSvg({ lat: 37.7980, lng: -122.4168 });
  const lvnTop = toSvg({ lat: 37.8090, lng: -122.4190 });
  const beachLeft = toSvg({ lat: 37.8068, lng: -122.4240 });
  const beachRight = toSvg({ lat: 37.8082, lng: -122.4070 });

  const cityHallPt = toSvg({ lat: 37.7793, lng: -122.4191 });
  const wharfPt = toSvg({ lat: 37.8086, lng: -122.4156 });
  const originPt = toSvg({ lat: 37.7759, lng: -122.4176 });
  const destPt = toSvg({ lat: 37.8078, lng: -122.4126 });

  const gridLinesX = Array.from({ length: 34 }, (_, i) => -500 + i * 44);
  const gridLinesY = Array.from({ length: 34 }, (_, i) => -500 + i * 44);

  return (
    <div
      data-swipe-ignore="true"
      className="relative w-full h-full bg-[#eef2f6] overflow-hidden select-none"
      aria-label="Minimalist San Francisco Corridor Vector Map"
    >
      <svg
        className="w-full h-full"
        viewBox="0 0 640 740"
        preserveAspectRatio="xMidYMid slice"
      >
        <g transform={cameraTransform}>
          {/* Base city block fill */}
          <rect x="-1200" y="-1200" width="3000" height="3000" fill="#eef2f6" />

          {/* San Francisco Bay waterfront water along north boundary */}
          <path
            d={`M -600 -500 L 1400 -500 L 1400 ${(beachRight.y - 26).toFixed(1)} L ${(bayRight.x + 20).toFixed(1)} ${(beachRight.y - 22).toFixed(1)} L ${wharfPt.x.toFixed(1)} ${(wharfPt.y - 16).toFixed(1)} L ${(beachLeft.x - 160).toFixed(1)} ${(beachLeft.y - 18).toFixed(1)} L -600 ${(beachLeft.y - 14).toFixed(1)} Z`}
            fill="#d3e3f4"
          />

          {/* Urban SF street grid */}
          <g stroke="#ffffff" strokeWidth="2.8" opacity="0.95">
            {gridLinesY.map((y) => (
              <line key={`h-${y}`} x1="-700" y1={y} x2="1400" y2={y} />
            ))}
            {gridLinesX.map((x) => (
              <line key={`v-${x}`} x1={x} y1="-700" x2={x} y2="1400" />
            ))}
          </g>

          {/* Major Arteries: Market St, Van Ness Ave, Bay St, Leavenworth St, Beach St */}
          <g stroke="#ffffff" strokeWidth="7.5" strokeLinecap="round">
            <line x1={marketStart.x} y1={marketStart.y} x2={marketEnd.x} y2={marketEnd.y} />
            <line x1={vnBottom.x} y1={vnBottom.y} x2={vnTop.x} y2={vnTop.y} />
            <line x1={bayLeft.x} y1={bayLeft.y} x2={bayRight.x} y2={bayRight.y} />
            <line x1={lvnBottom.x} y1={lvnBottom.y} x2={lvnTop.x} y2={lvnTop.y} />
            <line x1={beachLeft.x} y1={beachLeft.y} x2={beachRight.x} y2={beachRight.y} />
          </g>

          {/* Landmarks & Street Labels */}
          <g fill="#475569" fontFamily="Inter, system-ui, sans-serif" fontSize={povMode === 'CAR_POV' ? 4.8 : 9} fontWeight="600">
            <text x={cityHallPt.x + 12} y={cityHallPt.y + 4} fill="#64748b">SF City Hall</text>
            <text x={wharfPt.x - 18} y={wharfPt.y - 10} fill="#475569">Fisherman&apos;s Wharf</text>
            <text x={originPt.x + 8} y={originPt.y + 10} fill="#1e293b">1455 Market St</text>
            <text x={destPt.x + 8} y={destPt.y - 6} fill="#1e293b">505 Beach St</text>
          </g>

          {/* Active route casing + Google Maps signature blue line */}
          <path
            d={pathD}
            fill="none"
            stroke="#93c5fd"
            strokeWidth={povMode === 'CAR_POV' ? 7 : 10}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d={pathD}
            fill="none"
            stroke="#2563eb"
            strokeWidth={povMode === 'CAR_POV' ? 3.8 : 5.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Origin & Destination pins */}
          <circle
            cx={originPt.x}
            cy={originPt.y}
            r={povMode === 'CAR_POV' ? 3.5 : 5.5}
            fill="#ffffff"
            stroke="#2563eb"
            strokeWidth="2"
          />
          <circle
            cx={destPt.x}
            cy={destPt.y}
            r={povMode === 'CAR_POV' ? 4.2 : 6.5}
            fill="#2563eb"
            stroke="#ffffff"
            strokeWidth="2"
          />

          {/* Synchronized Hazard Markers (Construction Zone / Crosswalks / Cable Cars) */}
          {activeRoute.hazardZones.map((haz) => {
            const p = toSvg({ lat: haz.lat, lng: haz.lng });
            const scale = povMode === 'CAR_POV' ? 0.48 : 0.78;
            if (haz.kind === 'CONSTRUCTION_ZONE') {
              return (
                <g key={haz.id} transform={`translate(${p.x.toFixed(1)}, ${p.y.toFixed(1)}) scale(${scale})`}>
                  <polygon points="0,-11 10,8 -10,8" fill="#f97316" stroke="#ffffff" strokeWidth="2" />
                </g>
              );
            }
            if (haz.kind === 'CABLE_CAR_CROSSING') {
              return (
                <g key={haz.id} transform={`translate(${p.x.toFixed(1)}, ${p.y.toFixed(1)}) scale(${scale})`}>
                  <rect x="-7" y="-7" width="14" height="14" rx="3" fill="#0ea5e9" stroke="#ffffff" strokeWidth="2" />
                </g>
              );
            }
            return null;
          })}

          {/* Synchronized Stop Signs & Traffic Signals directly on the map path */}
          {activeRoute.controls.map((ctrl) => {
            const p = toSvg({ lat: ctrl.lat, lng: ctrl.lng });
            const scale = povMode === 'CAR_POV' ? 0.52 : 0.85;
            if (ctrl.kind === 'STOP_SIGN') {
              return (
                <g
                  key={ctrl.id}
                  transform={`translate(${p.x.toFixed(1)}, ${p.y.toFixed(1)}) scale(${scale})`}
                >
                  <line x1="-10" y1="0" x2="10" y2="0" stroke="#ffffff" strokeWidth="3.5" />
                  <polygon
                    points="-6,-14 6,-14 14,-6 14,6 6,14 -6,14 -14,6 -14,-6"
                    fill="#dc2626"
                    stroke="#ffffff"
                    strokeWidth="2.2"
                  />
                  <text
                    x="0"
                    y="3.5"
                    textAnchor="middle"
                    fill="#ffffff"
                    fontFamily="JetBrains Mono, monospace"
                    fontSize="7.5"
                    fontWeight="800"
                  >
                    STOP
                  </text>
                </g>
              );
            }

            const sigState = getSignalStateAtTime(ctrl, signalClockMs);
            const sigFill =
              sigState === 'RED'
                ? '#dc2626'
                : sigState === 'YELLOW'
                  ? '#f59e0b'
                  : '#16a34a';
            return (
              <g
                key={ctrl.id}
                transform={`translate(${p.x.toFixed(1)}, ${p.y.toFixed(1)}) scale(${scale})`}
              >
                <circle r="8.5" fill={sigFill} stroke="#ffffff" strokeWidth="2.2" />
              </g>
            );
          })}

          {/* Ego Honda Prelude car navigation arrow */}
          <g
            transform={`translate(${egoSvg.x.toFixed(1)}, ${egoSvg.y.toFixed(1)}) rotate(${currentRouteSample.headingDeg.toFixed(1)})`}
          >
            <circle r={povMode === 'CAR_POV' ? 9.5 : 15} fill="#2563eb" fillOpacity="0.2" />
            <circle r={povMode === 'CAR_POV' ? 5.8 : 9} fill="#ffffff" stroke="#2563eb" strokeWidth="1.4" />
            <polygon
              points={povMode === 'CAR_POV' ? '0,-4.4 3.2,3.4 0,1.6 -3.2,3.4' : '0,-7 5,5 0,2.5 -5,5'}
              fill="#2563eb"
              strokeLinejoin="round"
            />
          </g>
        </g>
      </svg>

      {/* Active stage & map control indicator */}
      {!zeroDistraction && (
        <div className="absolute top-3 left-3 z-10 pointer-events-none bg-white/95 border border-neutral-300 rounded px-2.5 py-1 shadow-2xs">
          <div className="font-mono-num text-[10px] font-bold text-neutral-900 truncate max-w-[210px]">
            {activeStage.intersection}
          </div>
          {(perception.stopSignDistanceMeters !== null && perception.stopSignDistanceMeters < 75) && (
            <div className="font-mono-num text-[9px] font-bold text-red-600">
              STOP SIGN · {perception.stopSignDistanceMeters}m
            </div>
          )}
          {perception.trafficSignalState !== 'NONE' &&
            perception.distanceToSignalMeters !== null &&
            perception.distanceToSignalMeters < 75 && (
              <div
                className={`font-mono-num text-[9px] font-bold ${
                  perception.trafficSignalState === 'RED'
                    ? 'text-red-600'
                    : perception.trafficSignalState === 'YELLOW'
                      ? 'text-amber-600'
                      : 'text-emerald-600'
                }`}
              >
                {perception.trafficSignalState} LIGHT · {perception.distanceToSignalMeters}m
              </div>
            )}
        </div>
      )}

      {!zeroDistraction && (
        <button
          type="button"
          onClick={() => setPovMode((m) => (m === 'CAR_POV' ? 'ROUTE_OVERVIEW' : 'CAR_POV'))}
          className="absolute top-3 right-3 z-10 bg-white/95 hover:bg-white border border-neutral-300 rounded px-2 py-1 flex items-center gap-1.5 text-[10px] font-mono-num font-semibold text-neutral-700 shadow-2xs cursor-pointer"
        >
          <Compass className="w-3 h-3 text-blue-600" />
          <span>{povMode === 'CAR_POV' ? 'CAR POV' : 'OVERVIEW'}</span>
        </button>
      )}
    </div>
  );
};

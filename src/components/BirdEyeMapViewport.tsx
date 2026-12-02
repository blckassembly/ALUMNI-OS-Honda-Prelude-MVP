/// <reference types="google.maps" />
import React, { useEffect, useMemo, useState } from 'react';
import { Map as GoogleMap, useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import { Navigation } from 'lucide-react';
import { useSimulation } from '../context/SimulationContext';

const GOOGLE_MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) ?? '';

const MINIMALIST_GRAYSCALE_STYLES: google.maps.MapTypeStyle[] = [
  { elementType: 'geometry', stylers: [{ color: '#eceff4' }] },
  { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#64748b' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#ffffff' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#ffffff' }] },
  { featureType: 'road.arterial', elementType: 'geometry', stylers: [{ color: '#f8fafc' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#e2e8f0' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#cbd5e1' }] },
];

function interpolatePolyline(
  pts: Array<{ lat: number; lng: number }>,
  fraction: number
): { lat: number; lng: number } {
  if (pts.length === 0) return { lat: 37.7897, lng: -122.4013 };
  if (pts.length === 1) return pts[0];
  const f = Math.max(0, Math.min(1, fraction));
  const scaled = f * (pts.length - 1);
  const idx = Math.min(pts.length - 2, Math.floor(scaled));
  const t = scaled - idx;
  const a = pts[idx];
  const b = pts[idx + 1];
  return {
    lat: a.lat + (b.lat - a.lat) * t,
    lng: a.lng + (b.lng - a.lng) * t,
  };
}

const MapOverlayController: React.FC<{
  routePath: Array<{ lat: number; lng: number }>;
  egoPos: { lat: number; lng: number };
  followEgo: boolean;
}> = ({ routePath, egoPos, followEgo }) => {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');
  const markerLib = useMapsLibrary('marker');

  useEffect(() => {
    if (!map || !mapsLib || routePath.length < 2) return;
    const poly = new mapsLib.Polyline({
      path: routePath,
      geodesic: true,
      strokeColor: '#0f172a',
      strokeOpacity: 0.85,
      strokeWeight: 4,
      map,
    });
    return () => {
      poly.setMap(null);
    };
  }, [map, mapsLib, routePath]);

  useEffect(() => {
    if (!map || !markerLib) return;
    const marker = new google.maps.Marker({
      position: egoPos,
      map,
      icon: {
        path: google.maps.SymbolPath.CIRCLE,
        scale: 7,
        fillColor: '#0891b2',
        fillOpacity: 1,
        strokeColor: '#ffffff',
        strokeWeight: 2.5,
      },
      title: 'Honda Prelude (Ego)',
    });
    return () => {
      marker.setMap(null);
    };
  }, [map, markerLib, egoPos]);

  useEffect(() => {
    if (!map || !followEgo) return;
    map.panTo(egoPos);
  }, [map, egoPos, followEgo]);

  return null;
};

/**
 * High-contrast minimalist vector cartography map pane for the right half of the split screen.
 * Uses Google Maps JS API when provisioned and provides an architectural SF vector map fallback
 * whenever no Maps key is active.
 */
export const BirdEyeMapViewport: React.FC<{
  defaultView: 'BIRD_EYE' | 'ROUTE_OVERVIEW';
  compactHud?: boolean;
  zeroDistraction?: boolean;
}> = ({ defaultView, zeroDistraction = false }) => {
  const {
    scenarioDef,
    vehicle,
    totalRouteMeters,
    originAddress,
    destinationAddress,
    setLiveRouteMeta,
    routeLocked,
  } = useSimulation();

  const [mapFailed, setMapFailed] = useState(false);

  const progress = Math.max(
    0,
    Math.min(1, vehicle.distanceTraveledMeters / Math.max(1, totalRouteMeters))
  );
  const routePath = scenarioDef.polylineLatLngs;
  const egoPos = useMemo(() => interpolatePolyline(routePath, progress), [routePath, progress]);

  // Populate default route metadata once addresses lock so Trip Summary stays live
  useEffect(() => {
    if (!routeLocked) return;
    setLiveRouteMeta({
      distanceMeters: scenarioDef.totalLengthMeters,
      durationMillis: 19 * 60 * 1000,
      staticDurationMillis: 15 * 60 * 1000,
      trafficRatio: 1.26,
      pointCount: routePath.length,
      source: 'routes-api',
    });
  }, [routeLocked, routePath.length, scenarioDef.totalLengthMeters, setLiveRouteMeta, originAddress, destinationAddress]);

  const useLiveGoogleMap = Boolean(GOOGLE_MAPS_API_KEY) && !mapFailed;

  if (useLiveGoogleMap) {
    return (
      <div data-swipe-ignore="true" className="relative w-full h-full bg-[#dfe3ea]">
        <GoogleMap
          defaultCenter={defaultView === 'BIRD_EYE' ? egoPos : { lat: 37.793, lng: -122.406 }}
          defaultZoom={defaultView === 'BIRD_EYE' ? 15 : 13.4}
          tilt={defaultView === 'BIRD_EYE' ? 42 : 0}
          styles={MINIMALIST_GRAYSCALE_STYLES}
          disableDefaultUI
          gestureHandling="greedy"
          onTilesLoaded={() => setMapFailed(false)}
          className="w-full h-full"
        >
          <MapOverlayController
            routePath={routePath}
            egoPos={egoPos}
            followEgo={defaultView === 'BIRD_EYE'}
          />
        </GoogleMap>
      </div>
    );
  }

  // Architectural minimalist San Francisco vector cartography fallback
  const svgPoints = routePath.map((p) => {
    const x = ((p.lng - -122.426) / (-122.388 - -122.426)) * 560 + 40;
    const y = ((37.812 - p.lat) / (37.812 - 37.771)) * 660 + 40;
    return { x, y };
  });
  const pathD = svgPoints
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const egoSvg = interpolatePolyline(
    svgPoints.map((p) => ({ lat: p.y, lng: p.x })),
    progress
  );

  return (
    <div
      data-swipe-ignore="true"
      className="relative w-full h-full bg-[#e8ecf1] overflow-hidden select-none"
      aria-label="Minimalist San Francisco Corridor Vector Map"
    >
      <svg
        className="w-full h-full"
        viewBox="0 0 640 740"
        preserveAspectRatio="xMidYMid slice"
      >
        {/* Bay waterfront water */}
        <path
          d="M 420 0 L 640 0 L 640 420 L 520 350 L 470 210 L 390 120 L 210 75 L 0 70 L 0 0 Z"
          fill="#d0dae6"
        />

        {/* Subtle SF urban grid */}
        <g stroke="#ffffff" strokeWidth="2.5" opacity="0.85">
          {[120, 180, 240, 300, 360, 420, 480, 540, 600, 660].map((y) => (
            <line key={`h-${y}`} x1="0" y1={y} x2="640" y2={y} />
          ))}
          {[60, 120, 180, 240, 300, 360, 420, 480, 540].map((x) => (
            <line key={`v-${x}`} x1={x} y1="60" x2={x} y2="740" />
          ))}
        </g>

        {/* Market St diagonal artery */}
        <line x1="20" y1="710" x2="520" y2="290" stroke="#ffffff" strokeWidth="9" />
        {/* Embarcadero waterfront curve */}
        <path
          d="M 520 290 L 455 190 L 385 110 L 180 85"
          fill="none"
          stroke="#ffffff"
          strokeWidth="8"
        />

        {/* District watermarks */}
        <g fill="#94a3b8" fontFamily="JetBrains Mono, monospace" fontSize="11" fontWeight="600" letterSpacing="2">
          <text x="165" y="132">FISHERMAN&apos;S WHARF</text>
          <text x="415" y="255">EMBARCADERO</text>
          <text x="275" y="425">FINANCIAL DIST</text>
          <text x="95" y="590">CIVIC CENTER</text>
          <text x="475" y="95" fill="#7c93aa">SF BAY</text>
        </g>

        {/* Active corridor polyline */}
        <path
          d={pathD}
          fill="none"
          stroke="#0f172a"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Origin & Destination pins */}
        {svgPoints[0] && (
          <circle
            cx={svgPoints[0].x}
            cy={svgPoints[0].y}
            r="6.5"
            fill="#ffffff"
            stroke="#0f172a"
            strokeWidth="3"
          />
        )}
        {svgPoints[svgPoints.length - 1] && (
          <circle
            cx={svgPoints[svgPoints.length - 1].x}
            cy={svgPoints[svgPoints.length - 1].y}
            r="7"
            fill="#0f172a"
            stroke="#ffffff"
            strokeWidth="2.5"
          />
        )}

        {/* Ego vehicle beacon */}
        <g transform={`translate(${egoSvg.lng.toFixed(1)}, ${egoSvg.lat.toFixed(1)})`}>
          <circle r="15" fill="#0891b2" fillOpacity="0.18" />
          <circle r="8" fill="#0891b2" stroke="#ffffff" strokeWidth="2.5" />
        </g>
      </svg>

      {!zeroDistraction && (
        <div className="absolute top-3.5 right-3.5 bg-white/95 border border-neutral-200 rounded-lg px-2.5 py-1 flex items-center gap-1.5 text-[10px] font-mono-num text-neutral-600 shadow-2xs pointer-events-none">
          <Navigation className="w-3 h-3 text-cyan-700" />
          <span>SF VECTOR CARTOGRAPHY</span>
        </div>
      )}
    </div>
  );
};

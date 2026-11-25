import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  APILoadingStatus,
  Map as GoogleMap,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { AlertTriangle, Compass, Crosshair } from 'lucide-react';
import { useSimulation } from '../context/SimulationContext';
import { ActionButton } from '../design-system';

export interface LiveMapRouteMeta {
  distanceMeters: number;
  durationMillis: number;
  pointCount: number;
  source: 'routes-api';
}

export interface BirdEyeMapViewportProps {
  /** 'BIRD_EYE' follows the Honda Prelude up-close; 'ROUTE_OVERVIEW' frames the full corridor. */
  defaultView?: 'BIRD_EYE' | 'ROUTE_OVERVIEW';
  /** Compact mode hides extra status chips when embedded in split-screen drive mode. */
  compactHud?: boolean;
  /** Zero-distraction drive mode hides floating camera buttons while driving. */
  zeroDistraction?: boolean;
  /** Optional callback to surface real-world Routes API distance & duration to parent panels. */
  onRouteMetaChange?: (meta: LiveMapRouteMeta | null) => void;
}

interface LatLngPoint {
  lat: number;
  lng: number;
}

interface SampledPose {
  position: LatLngPoint;
  bearingDeg: number;
}

/**
 * Minimalist Vector Cartography Styles
 * - Desaturated light-gray geographic features & water
 * - Pure white road networks
 * - Hidden POI/business/transit clutter
 * - Minimal subtle geographic & highway labels
 * - Leaves vivid navigation blue exclusively for the active route polyline
 */
const MINIMALIST_CARTOGRAPHY_STYLES: google.maps.MapTypeStyle[] = [
  { elementType: 'geometry', stylers: [{ color: '#dfe3ea' }] },
  { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#4b5563' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#f8fafc' }, { weight: 2.5 }] },
  { featureType: 'administrative.land_parcel', stylers: [{ visibility: 'off' }] },
  { featureType: 'administrative.neighborhood', stylers: [{ visibility: 'off' }] },
  {
    featureType: 'administrative.locality',
    elementType: 'labels.text.fill',
    stylers: [{ color: '#1f2937' }],
  },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#d5dbe3' }] },
  { featureType: 'poi.park', elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'road', elementType: 'geometry.fill', stylers: [{ color: '#ffffff' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#b8c2cf' }] },
  { featureType: 'road.local', elementType: 'labels', stylers: [{ visibility: 'off' }] },
  {
    featureType: 'road.arterial',
    elementType: 'labels.text.fill',
    stylers: [{ color: '#4b5563' }],
  },
  {
    featureType: 'road.highway',
    elementType: 'geometry.fill',
    stylers: [{ color: '#ffffff' }],
  },
  {
    featureType: 'road.highway',
    elementType: 'geometry.stroke',
    stylers: [{ color: '#94a3b8' }],
  },
  {
    featureType: 'road.highway',
    elementType: 'labels.text.fill',
    stylers: [{ color: '#1f2937' }],
  },
  {
    featureType: 'water',
    elementType: 'geometry',
    stylers: [{ color: '#c7d0dc' }],
  },
  {
    featureType: 'water',
    elementType: 'labels.text.fill',
    stylers: [{ color: '#64748b' }],
  },
];

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

function haversineMeters(a: LatLngPoint, b: LatLngPoint): number {
  const R = 6371000;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function computeBearingDeg(a: LatLngPoint, b: LatLngPoint): number {
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const dLng = toRad(b.lng - a.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

function samplePathAtProgress(
  points: LatLngPoint[],
  cumulativeMeters: number[],
  totalMeters: number,
  progress01: number
): SampledPose | null {
  if (points.length < 2 || totalMeters <= 0) return null;
  const clamped = Math.max(0, Math.min(1, progress01));
  const targetDist = clamped * totalMeters;

  let idx = 0;
  while (idx < cumulativeMeters.length - 2 && cumulativeMeters[idx + 1] < targetDist) {
    idx++;
  }

  const segStart = cumulativeMeters[idx];
  const segEnd = cumulativeMeters[idx + 1] ?? segStart;
  const segLen = Math.max(0.001, segEnd - segStart);
  const t = Math.max(0, Math.min(1, (targetDist - segStart) / segLen));

  const a = points[idx];
  const b = points[idx + 1] ?? a;
  const position: LatLngPoint = {
    lat: a.lat + (b.lat - a.lat) * t,
    lng: a.lng + (b.lng - a.lng) * t,
  };
  const bearingDeg = computeBearingDeg(a, b);
  return { position, bearingDeg };
}

function isQuotaError(err: unknown): boolean {
  const msg = String(err instanceof Error ? err.message : err ?? '');
  return (
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('QuotaExceeded') ||
    msg.includes('OverQuota') ||
    msg.includes('429')
  );
}

interface OverlayRenderData {
  egoPosition: LatLngPoint;
  egoBearingDeg: number;
  originPoint: LatLngPoint | null;
  destinationPoint: LatLngPoint | null;
  conflictPoint: LatLngPoint | null;
  checkpoints: Array<{
    blockHeight: number;
    position: LatLngPoint;
    verified: boolean;
  }>;
}

/**
 * Lightweight, non-deprecated google.maps.OverlayView that renders:
 * - Crisp directional navigation arrow tracking the live Honda Prelude pose
 * - Subtle verified private blockchain checkpoints along the blue route
 * - Minimal OAKLAND start & SF WHARF destination badges
 * Works seamlessly alongside custom minimalist JSON `styles` (no mapId required).
 */
const MinimalistMapOverlays: React.FC<{
  dataRef: React.MutableRefObject<OverlayRenderData>;
  renderTick: number;
}> = ({ dataRef, renderTick }) => {
  const map = useMap();
  const overlayRef = useRef<google.maps.OverlayView | null>(null);

  useEffect(() => {
    if (!map || typeof google === 'undefined' || !google.maps?.OverlayView) return;

    class NavigationArrowOverlay extends google.maps.OverlayView {
      private layer: HTMLDivElement | null = null;
      private egoEl: HTMLDivElement | null = null;
      private originEl: HTMLDivElement | null = null;
      private destEl: HTMLDivElement | null = null;
      private conflictEl: HTMLDivElement | null = null;
      private checkpointPool: HTMLDivElement[] = [];

      onAdd() {
        const layer = document.createElement('div');
        layer.style.position = 'absolute';
        layer.style.pointerEvents = 'none';
        layer.style.left = '0';
        layer.style.top = '0';

        // Origin badge (Oakland Marathon)
        const originEl = document.createElement('div');
        originEl.style.position = 'absolute';
        originEl.style.transform = 'translate(-50%, -130%)';
        originEl.style.background = '#ffffff';
        originEl.style.border = '1px solid #d1d5db';
        originEl.style.borderRadius = '6px';
        originEl.style.padding = '2px 7px';
        originEl.style.fontSize = '10px';
        originEl.style.fontWeight = '600';
        originEl.style.fontFamily = 'JetBrains Mono, monospace';
        originEl.style.color = '#374151';
        originEl.style.whiteSpace = 'nowrap';
        originEl.style.boxShadow = '0 1px 4px rgba(17,24,39,0.12)';
        originEl.textContent = 'OAKLAND';
        layer.appendChild(originEl);

        // Destination badge (San Francisco Wharf)
        const destEl = document.createElement('div');
        destEl.style.position = 'absolute';
        destEl.style.transform = 'translate(-50%, -130%)';
        destEl.style.background = '#2563eb';
        destEl.style.border = '1px solid #1d4ed8';
        destEl.style.borderRadius = '6px';
        destEl.style.padding = '2px 7px';
        destEl.style.fontSize = '10px';
        destEl.style.fontWeight = '600';
        destEl.style.fontFamily = 'JetBrains Mono, monospace';
        destEl.style.color = '#ffffff';
        destEl.style.whiteSpace = 'nowrap';
        destEl.style.boxShadow = '0 2px 6px rgba(37,99,235,0.28)';
        destEl.textContent = 'SF WHARF';
        layer.appendChild(destEl);

        // Conflict hazard badge (only shown when bridge hazard active)
        const conflictEl = document.createElement('div');
        conflictEl.style.position = 'absolute';
        conflictEl.style.transform = 'translate(-50%, -135%)';
        conflictEl.style.background = '#ea580c';
        conflictEl.style.borderRadius = '6px';
        conflictEl.style.padding = '2px 7px';
        conflictEl.style.fontSize = '10px';
        conflictEl.style.fontWeight = '700';
        conflictEl.style.fontFamily = 'JetBrains Mono, monospace';
        conflictEl.style.color = '#ffffff';
        conflictEl.style.whiteSpace = 'nowrap';
        conflictEl.style.boxShadow = '0 2px 6px rgba(234,88,12,0.35)';
        conflictEl.textContent = 'WORK ZONE';
        conflictEl.style.display = 'none';
        layer.appendChild(conflictEl);

        // Ego directional navigation arrow (clean automotive chevron matching reference UI)
        const egoEl = document.createElement('div');
        egoEl.style.position = 'absolute';
        egoEl.style.width = '30px';
        egoEl.style.height = '30px';
        egoEl.style.marginLeft = '-15px';
        egoEl.style.marginTop = '-15px';
        egoEl.style.display = 'flex';
        egoEl.style.alignItems = 'center';
        egoEl.style.justifyContent = 'center';
        egoEl.innerHTML = `
          <svg width="28" height="28" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter: drop-shadow(0 2px 4px rgba(17,24,39,0.32));">
            <path d="M14 2.5L23.5 23.5L14 18.8L4.5 23.5L14 2.5Z" fill="#DC2626" stroke="#FFFFFF" stroke-width="2" stroke-linejoin="round"/>
          </svg>
        `;
        layer.appendChild(egoEl);

        this.layer = layer;
        this.egoEl = egoEl;
        this.originEl = originEl;
        this.destEl = destEl;
        this.conflictEl = conflictEl;

        const panes = this.getPanes();
        panes?.overlayLayer.appendChild(layer);
      }

      draw() {
        const projection = this.getProjection();
        if (!projection || !this.layer || !this.egoEl) return;
        const d = dataRef.current;

        // Place ego directional arrow
        const egoPx = projection.fromLatLngToDivPixel(
          new google.maps.LatLng(d.egoPosition.lat, d.egoPosition.lng)
        );
        if (egoPx) {
          this.egoEl.style.left = `${egoPx.x}px`;
          this.egoEl.style.top = `${egoPx.y}px`;
          this.egoEl.style.transform = `rotate(${d.egoBearingDeg}deg)`;
        }

        // Origin label
        if (this.originEl) {
          if (d.originPoint) {
            const pt = projection.fromLatLngToDivPixel(
              new google.maps.LatLng(d.originPoint.lat, d.originPoint.lng)
            );
            if (pt) {
              this.originEl.style.display = 'block';
              this.originEl.style.left = `${pt.x}px`;
              this.originEl.style.top = `${pt.y}px`;
            }
          } else {
            this.originEl.style.display = 'none';
          }
        }

        // Destination label
        if (this.destEl) {
          if (d.destinationPoint) {
            const pt = projection.fromLatLngToDivPixel(
              new google.maps.LatLng(d.destinationPoint.lat, d.destinationPoint.lng)
            );
            if (pt) {
              this.destEl.style.display = 'block';
              this.destEl.style.left = `${pt.x}px`;
              this.destEl.style.top = `${pt.y}px`;
            }
          } else {
            this.destEl.style.display = 'none';
          }
        }

        // Conflict label
        if (this.conflictEl) {
          if (d.conflictPoint) {
            const pt = projection.fromLatLngToDivPixel(
              new google.maps.LatLng(d.conflictPoint.lat, d.conflictPoint.lng)
            );
            if (pt) {
              this.conflictEl.style.display = 'block';
              this.conflictEl.style.left = `${pt.x}px`;
              this.conflictEl.style.top = `${pt.y}px`;
            }
          } else {
            this.conflictEl.style.display = 'none';
          }
        }

        // Subtle blockchain checkpoint nodes along the blue corridor
        while (this.checkpointPool.length < d.checkpoints.length) {
          const dot = document.createElement('div');
          dot.style.position = 'absolute';
          dot.style.width = '7px';
          dot.style.height = '7px';
          dot.style.marginLeft = '-3.5px';
          dot.style.marginTop = '-3.5px';
          dot.style.borderRadius = '9999px';
          this.layer.insertBefore(dot, this.egoEl);
          this.checkpointPool.push(dot);
        }

        for (let i = 0; i < this.checkpointPool.length; i++) {
          const dot = this.checkpointPool[i];
          const cp = d.checkpoints[i];
          if (!cp) {
            dot.style.display = 'none';
            continue;
          }
          const pt = projection.fromLatLngToDivPixel(
            new google.maps.LatLng(cp.position.lat, cp.position.lng)
          );
          if (!pt) {
            dot.style.display = 'none';
            continue;
          }
          dot.style.display = 'block';
          dot.style.left = `${pt.x}px`;
          dot.style.top = `${pt.y}px`;
          dot.style.background = cp.verified ? '#2563eb' : '#ffffff';
          dot.style.border = cp.verified ? '1.5px solid #ffffff' : '1.5px solid #9ca3af';
        }
      }

      onRemove() {
        if (this.layer && this.layer.parentNode) {
          this.layer.parentNode.removeChild(this.layer);
        }
        this.layer = null;
        this.egoEl = null;
        this.originEl = null;
        this.destEl = null;
        this.conflictEl = null;
        this.checkpointPool = [];
      }
    }

    const overlay = new NavigationArrowOverlay();
    overlay.setMap(map);
    overlayRef.current = overlay;

    return () => {
      overlay.setMap(null);
      overlayRef.current = null;
    };
  }, [map, dataRef]);

  useEffect(() => {
    overlayRef.current?.draw();
  }, [renderTick]);

  return null;
};

/**
 * Inner map controller mounted inside <GoogleMap> to compute the real Oakland Marathon →
 * San Francisco–Oakland Bay Bridge → Fisherman's Wharf route via Route.computeRoutes(),
 * draw the vivid navigation-blue route polyline, and smoothly follow the Honda Prelude.
 */
const BirdEyeMapInner: React.FC<{
  defaultView: 'BIRD_EYE' | 'ROUTE_OVERVIEW';
  followLocked: boolean;
  setFollowLocked: React.Dispatch<React.SetStateAction<boolean>>;
  onRouteMetaChange?: (meta: LiveMapRouteMeta | null) => void;
  onRouteError: (msg: string | null) => void;
  onRouteLoading: (loading: boolean) => void;
}> = ({
  defaultView,
  followLocked,
  setFollowLocked,
  onRouteMetaChange,
  onRouteError,
  onRouteLoading,
}) => {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const {
    scenarioId,
    scenarioDef,
    simStatus,
    vehicle,
    conflictActive,
    blockchainMarkers,
  } = useSimulation();

  const [routePoints, setRoutePoints] = useState<LatLngPoint[]>([]);
  const [cumulativeMeters, setCumulativeMeters] = useState<number[]>([]);
  const [routeTotalMeters, setRouteTotalMeters] = useState<number>(0);

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const routeViewportRef = useRef<google.maps.LatLngBounds | null>(null);
  const lastCameraSyncRef = useRef<number>(0);

  // 1. Compute real-world driving route via modern Routes API JS SDK wrapper (Route.computeRoutes)
  useEffect(() => {
    if (!map || !routesLib) return;

    let cancelled = false;
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];
    routeViewportRef.current = null;
    setRoutePoints([]);
    setCumulativeMeters([]);
    setRouteTotalMeters(0);
    onRouteError(null);
    onRouteLoading(true);
    onRouteMetaChange?.(null);

    const request = {
      origin: scenarioDef.mapRouteConfig.originQuery,
      destination: scenarioDef.mapRouteConfig.destinationQuery,
      travelMode: 'DRIVING',
      fields: ['path', 'distanceMeters', 'durationMillis', 'viewport', 'legs'],
    };

    const routeClass = (routesLib as unknown as {
      Route?: {
        computeRoutes: (req: Record<string, unknown>) => Promise<{
          routes?: Array<{
            path?: Array<google.maps.LatLng | LatLngPoint>;
            distanceMeters?: number;
            durationMillis?: number;
            viewport?: google.maps.LatLngBounds;
            createPolylines?: () => google.maps.Polyline[];
          }>;
        }>;
      };
    }).Route;

    if (!routeClass?.computeRoutes) {
      onRouteLoading(false);
      onRouteError('Routes library unavailable.');
      return;
    }

    routeClass
      .computeRoutes(request)
      .then((response) => {
        if (cancelled) return;
        onRouteLoading(false);

        const primaryRoute = response?.routes?.[0];
        if (!primaryRoute) {
          onRouteError('No route returned for this corridor.');
          return;
        }

        // Render bold navigation-blue route path (casing + inner vivid blue)
        const createdPolys: google.maps.Polyline[] = [];
        if (typeof primaryRoute.createPolylines === 'function') {
          const outerPolylines = primaryRoute.createPolylines();
          outerPolylines.forEach((polyline) => {
            polyline.setOptions({
              strokeColor: '#1d4ed8',
              strokeOpacity: 0.92,
              strokeWeight: 8,
              zIndex: 10,
            });
            polyline.setMap(map);
            createdPolys.push(polyline);
          });

          const innerPolylines = primaryRoute.createPolylines();
          innerPolylines.forEach((polyline) => {
            polyline.setOptions({
              strokeColor: '#2563eb',
              strokeOpacity: 1,
              strokeWeight: 5,
              zIndex: 11,
            });
            polyline.setMap(map);
            createdPolys.push(polyline);
          });
        }
        polylinesRef.current = createdPolys;

        // Normalize LatLng path into plain { lat, lng } array + cumulative distances
        const rawPath = primaryRoute.path ?? [];
        const pts: LatLngPoint[] = rawPath
          .map((pt) => {
            if (typeof (pt as google.maps.LatLng).lat === 'function') {
              const ll = pt as google.maps.LatLng;
              return { lat: ll.lat(), lng: ll.lng() };
            }
            const lit = pt as LatLngPoint;
            return { lat: lit.lat, lng: lit.lng };
          })
          .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));

        const cum: number[] = [0];
        let acc = 0;
        for (let i = 1; i < pts.length; i++) {
          acc += haversineMeters(pts[i - 1], pts[i]);
          cum.push(acc);
        }

        setRoutePoints(pts);
        setCumulativeMeters(cum);
        setRouteTotalMeters(acc);

        if (primaryRoute.viewport) {
          routeViewportRef.current = primaryRoute.viewport;
          if (defaultView === 'ROUTE_OVERVIEW') {
            map.fitBounds(primaryRoute.viewport, 48);
          }
        }

        onRouteMetaChange?.({
          distanceMeters: primaryRoute.distanceMeters ?? Math.round(acc),
          durationMillis: primaryRoute.durationMillis ?? 0,
          pointCount: pts.length,
          source: 'routes-api',
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        onRouteLoading(false);
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        onRouteError(
          err instanceof Error ? err.message : 'Unable to load route from Google Maps Routes API.'
        );
      });

    return () => {
      cancelled = true;
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, [
    map,
    routesLib,
    scenarioId,
    scenarioDef.mapRouteConfig.originQuery,
    scenarioDef.mapRouteConfig.destinationQuery,
    defaultView,
    onRouteError,
    onRouteLoading,
    onRouteMetaChange,
  ]);

  // 2. Compute live Honda Prelude geographic position & bearing along the Bay Bridge route
  const progress01 = Math.max(
    0,
    Math.min(1, vehicle.distanceTraveledMeters / Math.max(1, scenarioDef.totalLengthMeters))
  );

  const livePose = useMemo<SampledPose>(() => {
    const sampled = samplePathAtProgress(routePoints, cumulativeMeters, routeTotalMeters, progress01);
    if (sampled) return sampled;
    return {
      position: scenarioDef.mapRouteConfig.initialCenter,
      bearingDeg: scenarioDef.mapRouteConfig.initialHeadingDeg,
    };
  }, [
    routePoints,
    cumulativeMeters,
    routeTotalMeters,
    progress01,
    scenarioDef.mapRouteConfig.initialCenter,
    scenarioDef.mapRouteConfig.initialHeadingDeg,
  ]);

  const conflictPose = useMemo<SampledPose | null>(() => {
    if (!conflictActive || routePoints.length < 2) return null;
    const conflictFrac = Math.min(
      0.95,
      (vehicle.distanceTraveledMeters + 50) / Math.max(1, scenarioDef.totalLengthMeters)
    );
    return samplePathAtProgress(routePoints, cumulativeMeters, routeTotalMeters, conflictFrac);
  }, [
    conflictActive,
    routePoints,
    cumulativeMeters,
    routeTotalMeters,
    vehicle.distanceTraveledMeters,
    scenarioDef.totalLengthMeters,
  ]);

  const checkpoints = useMemo(() => {
    if (routePoints.length < 2) return [];
    const totalLen = Math.max(1, scenarioDef.totalLengthMeters);
    return blockchainMarkers
      .map((m) => {
        const frac = Math.min(1, Math.max(0, m.corridorMeters / totalLen));
        const pose = samplePathAtProgress(routePoints, cumulativeMeters, routeTotalMeters, frac);
        if (!pose) return null;
        return {
          blockHeight: m.blockHeight,
          position: pose.position,
          verified: m.verifiedByEgo,
        };
      })
      .filter((item): item is { blockHeight: number; position: LatLngPoint; verified: boolean } => Boolean(item));
  }, [blockchainMarkers, routePoints, cumulativeMeters, routeTotalMeters, scenarioDef.totalLengthMeters]);

  const originPoint = routePoints[0] ?? null;
  const destinationPoint = routePoints.length > 1 ? routePoints[routePoints.length - 1] : null;

  const overlayDataRef = useRef<OverlayRenderData>({
    egoPosition: livePose.position,
    egoBearingDeg: livePose.bearingDeg,
    originPoint,
    destinationPoint,
    conflictPoint: conflictPose?.position ?? null,
    checkpoints,
  });

  overlayDataRef.current = {
    egoPosition: livePose.position,
    egoBearingDeg: livePose.bearingDeg,
    originPoint,
    destinationPoint,
    conflictPoint: conflictPose?.position ?? null,
    checkpoints,
  };

  // 3. Smooth bird's-eye camera tracking when followLocked is enabled
  useEffect(() => {
    if (!map || !followLocked) return;

    if (defaultView === 'ROUTE_OVERVIEW' && simStatus === 'READY' && routeViewportRef.current) {
      map.fitBounds(routeViewportRef.current, 48);
      return;
    }

    const now = performance.now();
    if (now - lastCameraSyncRef.current < 95) return;
    lastCameraSyncRef.current = now;

    map.panTo(livePose.position);
    const targetZoom =
      defaultView === 'BIRD_EYE'
        ? scenarioDef.mapRouteConfig.birdEyeZoom
        : scenarioDef.mapRouteConfig.overviewZoom;
    if (map.getZoom() !== targetZoom) {
      map.setZoom(targetZoom);
    }
  }, [
    map,
    followLocked,
    defaultView,
    simStatus,
    livePose.position.lat,
    livePose.position.lng,
    scenarioDef.mapRouteConfig.birdEyeZoom,
    scenarioDef.mapRouteConfig.overviewZoom,
  ]);

  // Unlock camera follow if user drags the map manually
  useEffect(() => {
    if (!map) return;
    const listener = map.addListener('dragstart', () => {
      setFollowLocked(false);
    });
    return () => {
      listener.remove();
    };
  }, [map, setFollowLocked]);

  const renderTick = Math.round(vehicle.distanceTraveledMeters * 10) + checkpoints.filter((c) => c.verified).length * 10000;

  return <MinimalistMapOverlays dataRef={overlayDataRef} renderTick={renderTick} />;
};

export const BirdEyeMapViewport: React.FC<BirdEyeMapViewportProps> = ({
  defaultView = 'BIRD_EYE',
  compactHud = false,
  zeroDistraction = false,
  onRouteMetaChange,
}) => {
  const { scenarioId, scenarioDef } = useSimulation();
  const apiStatus = useApiLoadingStatus();
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  const [followLocked, setFollowLocked] = useState<boolean>(true);
  const [routeLoading, setRouteLoading] = useState<boolean>(false);
  const [routeError, setRouteError] = useState<string | null>(null);

  useEffect(() => {
    setFollowLocked(true);
  }, [scenarioId]);

  if (!apiKey) {
    return (
      <div className="w-full h-full min-h-[280px] flex flex-col items-center justify-center bg-[#e5e7eb] text-center p-6">
        <AlertTriangle className="w-7 h-7 text-neutral-500 mb-2" />
        <div className="font-display text-sm font-bold text-neutral-800">
          GOOGLE MAPS API KEY NOT CONFIGURED
        </div>
        <p className="text-xs text-neutral-600 max-w-md mt-1">
          Configure VITE_GOOGLE_MAPS_API_KEY to activate minimalist vector cartography.
        </p>
      </div>
    );
  }

  if (apiStatus === APILoadingStatus.FAILED || apiStatus === APILoadingStatus.AUTH_FAILURE) {
    return (
      <div className="w-full h-full min-h-[280px] flex flex-col items-center justify-center bg-[#e5e7eb] text-center p-6">
        <AlertTriangle className="w-7 h-7 text-neutral-500 mb-2" />
        <div className="font-display text-sm font-bold text-neutral-800">
          UNABLE TO LOAD GOOGLE MAPS
        </div>
        <p className="text-xs text-neutral-600 max-w-md mt-1">
          Private Blockchain Map local memory remains active for GPS-free driving.
        </p>
      </div>
    );
  }

  return (
    <div
      data-swipe-ignore="true"
      className="relative w-full h-full min-h-[280px] bg-[#e5e7eb] overflow-hidden"
    >
      <GoogleMap
        key={scenarioId}
        styles={MINIMALIST_CARTOGRAPHY_STYLES}
        mapTypeId="roadmap"
        defaultCenter={scenarioDef.mapRouteConfig.initialCenter}
        defaultZoom={
          defaultView === 'BIRD_EYE'
            ? scenarioDef.mapRouteConfig.birdEyeZoom
            : scenarioDef.mapRouteConfig.overviewZoom
        }
        gestureHandling="greedy"
        disableDefaultUI
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        style={{ width: '100%', height: '100%' }}
      >
        <BirdEyeMapInner
          defaultView={defaultView}
          followLocked={followLocked}
          setFollowLocked={setFollowLocked}
          onRouteMetaChange={onRouteMetaChange}
          onRouteError={setRouteError}
          onRouteLoading={setRouteLoading}
        />
      </GoogleMap>

      {/* Minimal top-right compass / re-center controls (hidden during zero-distraction driving unless unlocked) */}
      {(!zeroDistraction || !followLocked) && (
        <div className="absolute top-3.5 right-3.5 z-10 flex items-center gap-1.5">
          {!followLocked && (
            <ActionButton
              size="xs"
              pill
              variant="primary"
              onClick={() => setFollowLocked(true)}
            >
              <Crosshair className="w-3 h-3" />
              RE-CENTER
            </ActionButton>
          )}
          {!zeroDistraction && (
            <div className="w-8 h-8 rounded-full bg-white/95 border border-neutral-200 shadow-sm flex items-center justify-center text-neutral-600">
              <Compass className="w-4 h-4" />
            </div>
          )}
        </div>
      )}

      {!compactHud && routeLoading && (
        <div className="absolute bottom-3 right-3 z-10 bg-white/95 border border-neutral-200 rounded-md px-2.5 py-1 text-[10px] font-mono-num text-neutral-600 shadow-sm">
          COMPUTING BAY BRIDGE ROUTE…
        </div>
      )}

      {routeError && (
        <div className="absolute top-16 left-4 z-10 max-w-sm bg-white/96 border border-neutral-300 rounded-lg px-3 py-1.5 text-[11px] font-mono-num text-neutral-700 shadow-sm">
          {routeError}
        </div>
      )}
    </div>
  );
};

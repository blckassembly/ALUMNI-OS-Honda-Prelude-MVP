import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  cloneCameraSpecs,
  type CameraHealth,
  type CameraId,
  type PerceptionFrame,
  type VirtualCameraSpec,
} from '../../packages/cameras';
import {
  RoadMemoryClient,
  type BlockchainMapMarker,
  type RoadMemoryRecord,
  type RoadObservationEntry,
  type ScenarioId,
} from '../../packages/road-memory';
import {
  createDefaultCorridorGeometry,
  getSignalStateAtTime,
  projectLatLngToRouteDistance,
  sampleRouteAtDistance,
  type ActiveRouteGeometry,
  type RouteSample,
} from '../../packages/road-memory/routeGeometry';
import {
  SafetySupervisor,
  type MuseDecision,
  type SafetyValidationResult,
} from '../../packages/safety';
import {
  TelemetryAndBudgetTracker,
  type BudgetSnapshot,
  type DataAccessLogEntry,
  type DrivingEventRecord,
  type ModelCallTrace,
} from '../../packages/telemetry';
import {
  HondaPreludeVehicleAdapter,
  type DriveMode,
  type TurnSignalState,
  type VehicleTelemetryState,
} from '../../packages/vehicle-adapter';
import {
  buildCompactSceneSnapshot,
  computeDeterministicDecision,
  MuseDriverClient,
  type MuseAdapterMode,
  type MuseGatewayStatus,
  type MuseProbeResult,
  type MuseStressTestResult,
} from '../../packages/muse-driver';
import { SimulatorEngine, type ViewportCameraMode } from '../../packages/simulator/SimulatorEngine';
import {
  getCorridorStageAt,
  getCorridorZoneAt,
  SF_CORRIDOR_STAGES,
  SF_DEFAULT_DESTINATION_ADDRESS,
  SF_DEFAULT_ORIGIN_ADDRESS,
  type CorridorStageDef,
  type CorridorZoneDef,
  type ScenarioDefinition,
} from '../../scenarios/san-francisco';

export type SimulationStatus = 'READY' | 'RUNNING' | 'PAUSED' | 'FINISHED' | 'SAFE_STOPPED';
export type AutonomyState = 'DISENGAGED' | 'ENGAGED_MUSE' | 'FALLBACK_LOCAL' | 'SAFETY_OVERRIDE';
export type DriverPillState =
  | 'DEMO_UNCONNECTED'
  | 'CONNECTING'
  | 'FALLBACK_ACTIVE'
  | 'MUSE_CONNECTED'
  | 'STANDBY_CONNECTED';

export interface LiveRouteMetaState {
  distanceMeters: number;
  durationMillis: number;
  staticDurationMillis?: number;
  trafficRatio?: number;
  pointCount: number;
  source: 'routes-api';
}

export interface DataSharingPreferences {
  location: boolean;
  drivingBehavior: boolean;
  diagnostics: boolean;
  cabinMedia: boolean;
}

export interface CabinDemoState {
  driverTempF: number;
  passengerTempF: number;
  seatProfile: 'Owner — Prelude Sport' | 'Comfort Touring' | 'Guest';
  audioSource: 'ALUMNI Spatial Audio' | 'Bluetooth Media' | 'Muted';
  ambientTheme: 'Cyan Pulse (Static)' | 'Midnight Stealth' | 'Amber Horizon';
}

export interface SimulationContextValue {
  activeScreen: number;
  setActiveScreen: (screen: number) => void;

  carUnlocked: boolean;
  unlockCarWithPin: (pin: string) => boolean;
  lockCar: () => void;
  originAddress: string;
  destinationAddress: string;
  routeLocked: boolean;
  lockRouteAddresses: (origin: string, destination: string) => void;
  unlockRouteAddresses: () => void;

  scenarioId: ScenarioId;
  scenarioDef: ScenarioDefinition;
  currentCorridorZone: CorridorZoneDef;
  activeStage: CorridorStageDef;
  jumpToStage: (stageCode: string) => void;
  simStatus: SimulationStatus;
  autonomyState: AutonomyState;
  selectScenario: (id: ScenarioId) => void;
  startSimulation: () => void;
  pauseSimulation: () => void;
  resumeSimulation: () => void;
  disengageAutonomy: () => void;
  engageMuseAutonomy: () => void;
  stopSimulation: () => void;
  finishSimulation: () => void;

  conflictActive: boolean;
  triggerConflictNow: () => void;
  clearConflictNow: () => void;
  toggleCameraHealth: (id: CameraId) => void;
  restoreAllCameras: () => void;

  vehicle: VehicleTelemetryState;
  setDriveMode: (mode: DriveMode) => void;

  cameras: VirtualCameraSpec[];
  selectedCameraId: CameraId | 'SURROUNDINGS';
  setSelectedCameraId: (id: CameraId | 'SURROUNDINGS') => void;
  perception: PerceptionFrame;

  adapterMode: MuseAdapterMode;
  setAdapterMode: (mode: MuseAdapterMode) => void;
  museConnected: boolean;
  driverPillState: DriverPillState;
  driverPillText: string;
  liveRouteMeta: LiveRouteMetaState | null;
  setLiveRouteMeta: (meta: LiveRouteMetaState | null) => void;
  activeRoute: ActiveRouteGeometry;
  setActiveRouteGeometry: (route: ActiveRouteGeometry) => void;
  currentRouteSample: RouteSample;
  totalRouteMeters: number;
  museCalling: boolean;
  museProbing: boolean;
  stressTesting: boolean;
  museGatewayStatus: MuseGatewayStatus | null;
  lastMuseProbe: MuseProbeResult | null;
  lastStressTest: MuseStressTestResult | null;
  lastMuseError: string | null;
  lastDecisionLatencyMs: number;
  lastDecision: MuseDecision;
  lastSafetyValidation: SafetyValidationResult;
  requestManualMuseDecision: (reason?: string) => Promise<void>;
  refreshMuseStatus: () => Promise<void>;
  probeMuseApi: (overrideAdapter?: MuseAdapterMode) => Promise<MuseProbeResult>;
  runMuseStressTest: (allowFailover?: boolean) => Promise<MuseStressTestResult>;

  roadMemoryRecord: RoadMemoryRecord;
  roadLedger: RoadObservationEntry[];
  blockchainMarkers: BlockchainMapMarker[];
  activeBlockchainMarker: BlockchainMapMarker | null;
  verifyRoadMemoryNow: () => void;

  offlineMode: boolean;
  setOfflineMode: (offline: boolean) => void;
  dataPrefs: DataSharingPreferences;
  toggleDataPref: (key: keyof DataSharingPreferences) => void;
  budget: BudgetSnapshot;
  traces: ModelCallTrace[];
  events: DrivingEventRecord[];
  accessLogs: DataAccessLogEntry[];
  resetSessionBudget: () => void;

  cabin: CabinDemoState;
  setCabin: React.Dispatch<React.SetStateAction<CabinDemoState>>;

  attachViewport: (el: HTMLElement | null, mode: ViewportCameraMode) => void;
  updateViewportMode: (mode: ViewportCameraMode) => void;
  isSoftwareGl: boolean;
}

const SimulationContext = createContext<SimulationContextValue | null>(null);

const INITIAL_PERCEPTION: PerceptionFrame = {
  timestampMs: Date.now(),
  activeCameraId: 'SURROUNDINGS',
  visibleObjects: [],
  laneConfidence: 0.97,
  egoLaneIndex: 1,
  laneCount: 2,
  leftLaneClear: true,
  rightLaneClear: false,
  roadCondition: 'COASTAL_FOG',
  trafficSignalState: 'NONE',
  distanceToSignalMeters: null,
  stopSignDistanceMeters: null,
  activeStopControlLabel: null,
  trafficCongestionLevel: 'MODERATE',
  hazards: [],
  proximity: { frontFt: 92, rearFt: 74, leftFt: 18, rightFt: 7.4, nearestZone: 'RIGHT' },
  healthyCameraCount: 8,
  totalCameraCount: 8,
};

const INITIAL_DECISION: MuseDecision = {
  maneuver: 'REQUEST_STOP',
  targetSpeedMph: 0,
  confidence: 0.99,
  rationale: 'Honda Prelude loaded in Drive Ready state. Engage Muse Ember to begin.',
  timestampMs: Date.now(),
  source: 'deterministic-fallback',
  modelUsed: 'muse-ember-v0.4',
};

const INITIAL_SAFETY: SafetyValidationResult = {
  accepted: true,
  overridden: false,
  supervisorState: 'NOMINAL',
  approvedDecision: INITIAL_DECISION,
  reason: 'All safety supervisor invariants satisfied. Simulation-only actuator boundary active.',
  checks: {
    freshnessOk: true,
    cameraQuorumOk: true,
    roadMemoryVerified: true,
    ttcSafe: true,
    laneClearanceOk: true,
    speedWithinLimit: true,
  },
};

export const SimulationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeScreen, setActiveScreen] = useState<number>(16);

  const engineRef = useRef<SimulatorEngine | null>(null);
  const attachedViewportRef = useRef<{
    el: HTMLElement | null;
    mode: ViewportCameraMode;
  }>({ el: null, mode: { kind: 'DRIVE_CHASE' } });
  const activeRouteRef = useRef<ActiveRouteGeometry | null>(null);

  const ensureEngine = useCallback((): SimulatorEngine | null => {
    if (typeof window === 'undefined') return null;
    if (!engineRef.current || engineRef.current.isDisposed()) {
      const next = new SimulatorEngine();
      if (activeRouteRef.current) {
        next.setRouteGeometry(activeRouteRef.current);
      }
      engineRef.current = next;
      if (attachedViewportRef.current.el) {
        next.attachViewport(attachedViewportRef.current.el, attachedViewportRef.current.mode);
      }
    }
    return engineRef.current;
  }, []);

  if (!engineRef.current && typeof window !== 'undefined') {
    engineRef.current = new SimulatorEngine();
  }

  const vehicleAdapterRef = useRef<HondaPreludeVehicleAdapter>(new HondaPreludeVehicleAdapter());
  const roadMemoryRef = useRef<RoadMemoryClient>(new RoadMemoryClient());
  const safetyRef = useRef<SafetySupervisor>(new SafetySupervisor());
  const telemetryRef = useRef<TelemetryAndBudgetTracker>(new TelemetryAndBudgetTracker());
  const museClientRef = useRef<MuseDriverClient>(new MuseDriverClient());

  const [carUnlocked, setCarUnlocked] = useState<boolean>(true);
  const [originAddress, setOriginAddress] = useState<string>(SF_DEFAULT_ORIGIN_ADDRESS);
  const [destinationAddress, setDestinationAddress] = useState<string>(SF_DEFAULT_DESTINATION_ADDRESS);
  const [routeLocked, setRouteLocked] = useState<boolean>(true);

  const [scenarioId, setScenarioId] = useState<ScenarioId>('san-francisco');
  const [simStatus, setSimStatus] = useState<SimulationStatus>('READY');
  const [autonomyState, setAutonomyState] = useState<AutonomyState>('DISENGAGED');
  const [cameras, setCameras] = useState<VirtualCameraSpec[]>(() => cloneCameraSpecs());
  const [selectedCameraId, setSelectedCameraId] = useState<CameraId | 'SURROUNDINGS'>('CAM_01_FRONT_LONG');
  const [adapterMode, setAdapterMode] = useState<MuseAdapterMode>('muse-ember-api');
  const [offlineMode, setOfflineMode] = useState<boolean>(false);
  const [museConnected, setMuseConnected] = useState<boolean>(false);
  const [driverPillState, setDriverPillState] = useState<DriverPillState>('DEMO_UNCONNECTED');
  const [activeRoute, setActiveRouteState] = useState<ActiveRouteGeometry>(() =>
    createDefaultCorridorGeometry()
  );
  const [liveRouteMeta, setLiveRouteMeta] = useState<LiveRouteMetaState | null>(null);
  const [museCalling, setMuseCalling] = useState<boolean>(false);
  const [museProbing, setMuseProbing] = useState<boolean>(false);
  const [stressTesting, setStressTesting] = useState<boolean>(false);
  const [museGatewayStatus, setMuseGatewayStatus] = useState<MuseGatewayStatus | null>(null);
  const [lastMuseProbe, setLastMuseProbe] = useState<MuseProbeResult | null>(null);
  const [lastStressTest, setLastStressTest] = useState<MuseStressTestResult | null>(null);
  const [lastMuseError, setLastMuseError] = useState<string | null>(null);
  const [lastDecisionLatencyMs, setLastDecisionLatencyMs] = useState<number>(0);
  const [conflictActive, setConflictActive] = useState<boolean>(false);

  const [vehicleState, setVehicleState] = useState<VehicleTelemetryState>(() => ({
    ...vehicleAdapterRef.current.state,
  }));
  const [perception, setPerception] = useState<PerceptionFrame>(INITIAL_PERCEPTION);
  const [lastDecision, setLastDecision] = useState<MuseDecision>(INITIAL_DECISION);
  const [lastSafetyValidation, setLastSafetyValidation] = useState<SafetyValidationResult>(INITIAL_SAFETY);

  const [roadMemoryRecord, setRoadMemoryRecord] = useState<RoadMemoryRecord>(() =>
    roadMemoryRef.current.getRecord('san-francisco')
  );
  const [roadLedger, setRoadLedger] = useState<RoadObservationEntry[]>(() =>
    roadMemoryRef.current.getLedger()
  );
  const [blockchainMarkers] = useState<BlockchainMapMarker[]>(() =>
    roadMemoryRef.current.getBlockchainMarkers()
  );

  const [budget, setBudget] = useState<BudgetSnapshot>(() => telemetryRef.current.getBudgetSnapshot());
  const [traces, setTraces] = useState<ModelCallTrace[]>(() => telemetryRef.current.getTraces());
  const [events, setEvents] = useState<DrivingEventRecord[]>(() => telemetryRef.current.getEvents());
  const [accessLogs, setAccessLogs] = useState<DataAccessLogEntry[]>(() => telemetryRef.current.getAccessLogs());

  const [dataPrefs, setDataPrefs] = useState<DataSharingPreferences>({
    location: false,
    drivingBehavior: true,
    diagnostics: true,
    cabinMedia: false,
  });

  const [cabin, setCabin] = useState<CabinDemoState>({
    driverTempF: 69,
    passengerTempF: 71,
    seatProfile: 'Owner — Prelude Sport',
    audioSource: 'ALUMNI Spatial Audio',
    ambientTheme: 'Cyan Pulse (Static)',
  });

  const simStatusRef = useRef<SimulationStatus>(simStatus);
  const autonomyStateRef = useRef<AutonomyState>(autonomyState);
  const camerasRef = useRef<VirtualCameraSpec[]>(cameras);
  const offlineModeRef = useRef<boolean>(offlineMode);
  const conflictActiveRef = useRef<boolean>(conflictActive);
  const selectedCameraIdRef = useRef<CameraId | 'SURROUNDINGS'>(selectedCameraId);
  const lastSafetyRef = useRef<SafetyValidationResult>(lastSafetyValidation);
  const latestPerceptionRef = useRef<PerceptionFrame>(INITIAL_PERCEPTION);
  const totalRouteMetersRef = useRef<number>(4820);
  activeRouteRef.current = activeRoute;
  const destinationAddressRef = useRef<string>(destinationAddress);
  const lastMuseProbeRef = useRef<MuseProbeResult | null>(lastMuseProbe);
  lastMuseProbeRef.current = lastMuseProbe;
  const museCallInFlightRef = useRef<boolean>(false);
  const museProbeInFlightRef = useRef<boolean>(false);
  const bootProbedRef = useRef<boolean>(false);
  const clearedStopIdsRef = useRef<Set<string>>(new Set());
  const activeStopHoldRef = useRef<{ id: string; stoppedSinceMs: number | null; label: string } | null>(null);

  simStatusRef.current = simStatus;
  autonomyStateRef.current = autonomyState;
  camerasRef.current = cameras;
  offlineModeRef.current = offlineMode;
  conflictActiveRef.current = conflictActive;
  selectedCameraIdRef.current = selectedCameraId;
  lastSafetyRef.current = lastSafetyValidation;
  activeRouteRef.current = activeRoute;
  destinationAddressRef.current = destinationAddress;
  totalRouteMetersRef.current =
    activeRoute.totalDistanceMeters > 0
      ? activeRoute.totalDistanceMeters
      : liveRouteMeta?.distanceMeters && liveRouteMeta.distanceMeters > 0
        ? liveRouteMeta.distanceMeters
        : (engineRef.current?.getScenarioDefinition().totalLengthMeters ?? 4820);

  const setActiveRouteGeometry = useCallback((route: ActiveRouteGeometry) => {
    activeRouteRef.current = route;
    clearedStopIdsRef.current.clear();
    activeStopHoldRef.current = null;
    setActiveRouteState(route);
    ensureEngine()?.setRouteGeometry(route);
    setLiveRouteMeta({
      distanceMeters: route.totalDistanceMeters,
      durationMillis: route.durationMillis,
      staticDurationMillis: Math.round(route.durationMillis * 0.84),
      trafficRatio: 1.19,
      pointCount: route.polylineLatLngs.length,
      source: 'routes-api',
    });
  }, [ensureEngine]);

  const syncTelemetryState = useCallback(() => {
    setBudget(telemetryRef.current.getBudgetSnapshot());
    setTraces(telemetryRef.current.getTraces());
    setEvents(telemetryRef.current.getEvents());
    setAccessLogs(telemetryRef.current.getAccessLogs());
  }, []);

  const refreshMuseStatus = useCallback(async () => {
    try {
      const status = await museClientRef.current.getStatus();
      setMuseGatewayStatus(status);
      if (offlineModeRef.current) {
        setMuseConnected(false);
        setDriverPillState('FALLBACK_ACTIVE');
        return;
      }
      if (status.liveVerified) {
        const primaryOnline = status.nodes.some(
          (n) => n.id === 'NODE_A_MUSE_PRIMARY' && n.status === 'ONLINE'
        );
        setMuseConnected(true);
        setDriverPillState(primaryOnline ? 'MUSE_CONNECTED' : 'STANDBY_CONNECTED');
      } else {
        setMuseConnected(false);
        setDriverPillState((prev) =>
          prev === 'CONNECTING'
            ? 'CONNECTING'
            : simStatusRef.current === 'RUNNING'
              ? 'FALLBACK_ACTIVE'
              : 'DEMO_UNCONNECTED'
        );
      }
    } catch {
      setMuseConnected(false);
    }
  }, []);

  // 60fps simulation loop driving Three.js viewport + vehicle physics + safety supervisor
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let lastUiSync = 0;

    const frame = (now: number) => {
      const dtSec = Math.min(0.08, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const wallNowMs = Date.now();

      const engine = ensureEngine();
      const adapter = vehicleAdapterRef.current;
      const isRunning = simStatusRef.current === 'RUNNING';
      const egoDist = adapter.state.distanceTraveledMeters;
      const activeDecision = lastSafetyRef.current.approvedDecision;
      const zone = getCorridorZoneAt('san-francisco', egoDist);
      const route = activeRouteRef.current ?? activeRoute;
      const routeSample = sampleRouteAtDistance(route, egoDist);

      // Synchronized speed cap & lane maneuvers for map Stop Signs, Signals, Pedestrians, Construction & Traffic
      let controlSpeedCapMph = zone.speedLimitMph;
      let stopControlActive = false;
      let autoConstrDetour = false;

      if (isRunning) {
        const nextStop = route.controls.find(
          (c) =>
            c.kind === 'STOP_SIGN' &&
            !clearedStopIdsRef.current.has(c.id) &&
            c.zMeters - egoDist >= -2.5 &&
            c.zMeters - egoDist <= 65
        );
        if (nextStop) {
          const stopLineDist = nextStop.zMeters - 3.5 - egoDist;
          stopControlActive = true;
          if (stopLineDist <= 2.4) {
            controlSpeedCapMph = 0;
            if (adapter.state.speedMph < 0.45) {
              if (!activeStopHoldRef.current || activeStopHoldRef.current.id !== nextStop.id) {
                activeStopHoldRef.current = {
                  id: nextStop.id,
                  stoppedSinceMs: wallNowMs,
                  label: nextStop.label,
                };
              } else if (
                activeStopHoldRef.current.stoppedSinceMs !== null &&
                wallNowMs - activeStopHoldRef.current.stoppedSinceMs >= 1600
              ) {
                clearedStopIdsRef.current.add(nextStop.id);
                activeStopHoldRef.current = null;
                stopControlActive = false;
                controlSpeedCapMph = zone.speedLimitMph;
                telemetryRef.current.recordEvent('NAVIGATION', `Completed stop at ${nextStop.label}.`);
                syncTelemetryState();
              }
            }
          } else {
            controlSpeedCapMph = Math.min(
              controlSpeedCapMph,
              Math.max(4, stopLineDist * 0.52)
            );
          }
        }

        const nextSignal = route.controls.find(
          (c) => c.kind === 'TRAFFIC_SIGNAL' && c.zMeters - egoDist >= -1.5 && c.zMeters - egoDist <= 68
        );
        if (nextSignal) {
          const sigState = getSignalStateAtTime(nextSignal, wallNowMs);
          if (sigState === 'RED' || sigState === 'YELLOW') {
            const sigLineDist = nextSignal.zMeters - 3.5 - egoDist;
            if (sigLineDist <= 58) {
              stopControlActive = true;
              controlSpeedCapMph =
                sigLineDist <= 2.4
                  ? 0
                  : Math.min(controlSpeedCapMph, Math.max(4, sigLineDist * 0.5));
            }
          }
        }

        // Pedestrian crosswalk yielding (UX-005 Van Ness & Grove, UX-016 North Point, UX-017 Beach)
        const nearPedZone = route.hazardZones.find(
          (h) =>
            h.kind === 'PEDESTRIAN_CROSSWALK' &&
            h.zMeters - egoDist >= -2 &&
            h.zMeters - egoDist <= 30
        );
        if (nearPedZone) {
          controlSpeedCapMph = Math.min(controlSpeedCapMph, 6);
        }

        // Cable car crossing awareness (UX-009 California St, UX-014C Hyde St)
        const nearTramZone = route.hazardZones.find(
          (h) =>
            h.kind === 'CABLE_CAR_CROSSING' &&
            h.zMeters - egoDist >= -2 &&
            h.zMeters - egoDist <= 38
        );
        if (nearTramZone) {
          controlSpeedCapMph = Math.min(controlSpeedCapMph, 16);
        }

        // 2850 Van Ness Construction Zone detour left around cones (UX-012)
        const nearConstr = route.hazardZones.find(
          (h) =>
            h.kind === 'CONSTRUCTION_ZONE' &&
            h.zMeters - egoDist >= -10 &&
            h.zMeters - egoDist <= 42
        );
        if (nearConstr) {
          autoConstrDetour = true;
          controlSpeedCapMph = Math.min(controlSpeedCapMph, 14);
        }

        // UX-010 Broadway stop-and-go corridor pacing (scaled to active route)
        const broadwayRatio = egoDist / Math.max(1, totalRouteMetersRef.current);
        if (broadwayRatio >= 0.495 && broadwayRatio <= 0.535) {
          controlSpeedCapMph = Math.min(controlSpeedCapMph, 10);
        }

        // UX-018 Destination approach deceleration into 505 Beach St
        const distToDest = totalRouteMetersRef.current - egoDist;
        if (distToDest <= 280) {
          controlSpeedCapMph = Math.min(controlSpeedCapMph, distToDest < 25 ? 4 : 8);
        }
      }

      const decisionSpeed = activeDecision.targetSpeedMph > 0 ? activeDecision.targetSpeedMph : zone.speedLimitMph;
      const targetSpeed = isRunning
        ? Math.min(zone.speedLimitMph, decisionSpeed, controlSpeedCapMph)
        : 0;
      const targetLaneOffset =
        activeDecision.maneuver === 'CHANGE_LANE_LEFT' || autoConstrDetour
          ? -3.6
          : activeDecision.maneuver === 'CHANGE_LANE_RIGHT'
            ? 0
            : 0;
      const turnSignal: TurnSignalState =
        activeDecision.maneuver === 'CHANGE_LANE_LEFT' || autoConstrDetour
          ? 'LEFT'
          : activeDecision.maneuver === 'CHANGE_LANE_RIGHT' ||
              activeDecision.maneuver === 'TURN_WHEN_PERMITTED'
            ? 'RIGHT'
            : isRunning && routeSample.upcomingTurn !== 'OFF'
              ? routeSample.upcomingTurn
              : 'OFF';

      const steppedVehicle = adapter.step({
        dtSec,
        running: isRunning,
        targetSpeedMph: targetSpeed,
        targetLaneOffsetMeters: targetLaneOffset,
        turnSignal,
      });

      if (isRunning && steppedVehicle.distanceTraveledMeters >= totalRouteMetersRef.current) {
        setSimStatus('FINISHED');
        setAutonomyState('DISENGAGED');
        telemetryRef.current.recordEvent('NAVIGATION', `Arrived at ${destinationAddressRef.current}.`);
        syncTelemetryState();
      }

      if (engine) {
        const perc = engine.stepAndRender({
          dtSec,
          vehicle: steppedVehicle,
          cameras: camerasRef.current,
          selectedCameraId: selectedCameraIdRef.current,
          conflictActive: conflictActiveRef.current,
          running: isRunning,
          timeMs: wallNowMs,
        });
        latestPerceptionRef.current = perc;

        if (now - lastUiSync > 90) {
          lastUiSync = now;
          setVehicleState({ ...steppedVehicle });
          setPerception(perc);

          if (isRunning) {
            const snap = buildCompactSceneSnapshot({
              vehicle: steppedVehicle,
              perception: perc,
              speedLimitMph: zone.speedLimitMph,
              conflictActive: conflictActiveRef.current,
            });
            const currentDecision = lastSafetyRef.current.approvedDecision;
            const hasFreshRemoteDecision =
              (currentDecision.source === 'muse-api' || currentDecision.source === 'gemini-standby') &&
              Date.now() - currentDecision.timestampMs < 5500;
            const det = computeDeterministicDecision(snap);
            const urgentLocalOverride =
              conflictActiveRef.current ||
              stopControlActive ||
              det.maneuver === 'REQUEST_STOP' ||
              det.maneuver === 'REDUCE_SPEED' ||
              det.maneuver === 'CHANGE_LANE_LEFT';
            const candidateDecision =
              hasFreshRemoteDecision && !urgentLocalOverride ? currentDecision : det;

            const val = safetyRef.current.validate({
              decision: candidateDecision,
              perception: perc,
              speedLimitMph: zone.speedLimitMph,
              roadMemoryVerified: true,
              conflictActive: conflictActiveRef.current,
            });
            setLastDecision(val.approvedDecision);
            setLastSafetyValidation(val);
            if (val.supervisorState === 'SAFE_STOP_ENGAGED') {
              setSimStatus('SAFE_STOPPED');
              setAutonomyState('SAFETY_OVERRIDE');
            }
          }
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [activeRoute, ensureEngine, syncTelemetryState]);

  const unlockCarWithPin = useCallback((_pin: string): boolean => {
    setCarUnlocked(true);
    return true;
  }, []);

  const lockCar = useCallback(() => {
    setSimStatus('READY');
    setAutonomyState('DISENGAGED');
    clearedStopIdsRef.current.clear();
    activeStopHoldRef.current = null;
    vehicleAdapterRef.current.reset();
    setVehicleState({ ...vehicleAdapterRef.current.state });
  }, []);

  const lockRouteAddresses = useCallback(
    (origin: string, destination: string) => {
      const nextOrigin = origin.trim() || SF_DEFAULT_ORIGIN_ADDRESS;
      const nextDest = destination.trim() || SF_DEFAULT_DESTINATION_ADDRESS;
      setOriginAddress(nextOrigin);
      setDestinationAddress(nextDest);
      setRouteLocked(true);
      setSimStatus('READY');
      setAutonomyState('DISENGAGED');
      clearedStopIdsRef.current.clear();
      activeStopHoldRef.current = null;
      vehicleAdapterRef.current.reset();
      setVehicleState({ ...vehicleAdapterRef.current.state });
      setActiveRouteState((prev) => ({
        ...prev,
        originAddress: nextOrigin,
        destinationAddress: nextDest,
      }));
      telemetryRef.current.recordEvent('NAVIGATION', `Locked route: ${nextOrigin} -> ${nextDest}`);
      syncTelemetryState();
    },
    [syncTelemetryState]
  );

  const unlockRouteAddresses = useCallback(() => {
    setRouteLocked(false);
  }, []);

  const requestManualMuseDecision = useCallback(
    async (reason?: string) => {
      if (museCallInFlightRef.current) return;
      museCallInFlightRef.current = true;
      setMuseCalling(true);
      const started = performance.now();
      const zone = getCorridorZoneAt('san-francisco', vehicleAdapterRef.current.state.distanceTraveledMeters);
      const snap = buildCompactSceneSnapshot({
        vehicle: vehicleAdapterRef.current.state,
        perception: latestPerceptionRef.current,
        speedLimitMph: zone.speedLimitMph,
        conflictActive: conflictActiveRef.current,
        reason,
      });

      try {
        let decision: MuseDecision;
        let latencyMs = 0;
        if (offlineModeRef.current) {
          decision = computeDeterministicDecision(snap);
          latencyMs = 2;
          setMuseConnected(false);
          setDriverPillState('FALLBACK_ACTIVE');
          if (simStatusRef.current === 'RUNNING') {
            setAutonomyState('FALLBACK_LOCAL');
          }
        } else {
          const res = await museClientRef.current.decide(adapterMode, snap);
          decision = res.decision;
          latencyMs = res.latencyMs;
          const isLive =
            res.liveConnected ?? (!res.fallbackUsed && decision.source !== 'deterministic-fallback');
          setMuseConnected(isLive);
          if (isLive) {
            setDriverPillState(
              decision.source === 'muse-api' ? 'MUSE_CONNECTED' : 'STANDBY_CONNECTED'
            );
            if (simStatusRef.current === 'RUNNING') {
              setAutonomyState('ENGAGED_MUSE');
            }
            setLastMuseError(res.metaMuseError ?? null);
          } else {
            setDriverPillState(
              simStatusRef.current === 'RUNNING' ? 'FALLBACK_ACTIVE' : 'DEMO_UNCONNECTED'
            );
            if (simStatusRef.current === 'RUNNING') {
              setAutonomyState('FALLBACK_LOCAL');
            }
            setLastMuseError(
              res.metaMuseError ?? 'Muse API and Standby unavailable; using Edge Supervisor.'
            );
          }
        }

        const validated = safetyRef.current.validate({
          decision,
          perception: latestPerceptionRef.current,
          speedLimitMph: zone.speedLimitMph,
          roadMemoryVerified: roadMemoryRecord.verified,
          conflictActive: conflictActiveRef.current,
        });
        setLastDecision(validated.approvedDecision);
        setLastSafetyValidation(validated);
        setLastDecisionLatencyMs(Math.round(latencyMs || performance.now() - started));
        telemetryRef.current.recordTrace({
          provider: decision.source,
          model: decision.modelUsed,
          latencyMs: Math.round(latencyMs),
          maneuver: validated.approvedDecision.maneuver,
          targetSpeedMph: validated.approvedDecision.targetSpeedMph,
          ok: decision.source !== 'deterministic-fallback',
          estimatedCostUsd: decision.source === 'deterministic-fallback' ? 0 : 0.00018,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Muse decision request failed';
        setLastMuseError(msg);
        setMuseConnected(false);
        const fallback = computeDeterministicDecision(snap);
        setLastDecision(fallback);
        setDriverPillState(
          simStatusRef.current === 'RUNNING' ? 'FALLBACK_ACTIVE' : 'DEMO_UNCONNECTED'
        );
        if (simStatusRef.current === 'RUNNING') {
          setAutonomyState('FALLBACK_LOCAL');
        }
      } finally {
        museCallInFlightRef.current = false;
        setMuseCalling(false);
        syncTelemetryState();
        void refreshMuseStatus();
      }
    },
    [adapterMode, refreshMuseStatus, roadMemoryRecord.verified, syncTelemetryState]
  );

  const probeMuseApi = useCallback(
    async (overrideAdapter?: MuseAdapterMode): Promise<MuseProbeResult> => {
      if (museProbeInFlightRef.current && lastMuseProbeRef.current) {
        return lastMuseProbeRef.current;
      }
      museProbeInFlightRef.current = true;
      setMuseProbing(true);
      setDriverPillState((prev) =>
        prev === 'MUSE_CONNECTED' || prev === 'STANDBY_CONNECTED' ? prev : 'CONNECTING'
      );
      try {
        const result = await museClientRef.current.probe(overrideAdapter ?? adapterMode);
        setLastMuseProbe(result);
        setMuseConnected(result.ok);
        if (result.ok) {
          setDriverPillState(
            result.provider === 'meta-muse' ? 'MUSE_CONNECTED' : 'STANDBY_CONNECTED'
          );
          setLastMuseError(result.metaMuseError ?? null);
        } else {
          setDriverPillState(
            simStatusRef.current === 'RUNNING' ? 'FALLBACK_ACTIVE' : 'DEMO_UNCONNECTED'
          );
          setLastMuseError(result.error ?? 'Probe failed');
        }
        await refreshMuseStatus();
        return result;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Muse probe request failed';
        const failResult: MuseProbeResult = {
          ok: false,
          provider: 'edge-supervisor',
          modelUsed: 'edge-supervisor-v1',
          latencyMs: 0,
          error: msg,
        };
        setLastMuseProbe(failResult);
        setMuseConnected(false);
        setDriverPillState(
          simStatusRef.current === 'RUNNING' ? 'FALLBACK_ACTIVE' : 'DEMO_UNCONNECTED'
        );
        setLastMuseError(msg);
        return failResult;
      } finally {
        museProbeInFlightRef.current = false;
        setMuseProbing(false);
      }
    },
    [adapterMode, refreshMuseStatus]
  );

  // Automatic Muse gateway handshake on initial load + clean engine lifecycle
  useEffect(() => {
    if (!bootProbedRef.current) {
      bootProbedRef.current = true;
      void refreshMuseStatus();
      if (!offlineModeRef.current) {
        void probeMuseApi();
      }
    }
  }, [probeMuseApi, refreshMuseStatus]);

  useEffect(() => {
    ensureEngine();
    return () => {
      engineRef.current?.dispose();
    };
  }, [ensureEngine]);

  useEffect(() => {
    if (simStatus !== 'RUNNING' || offlineMode) return;
    const intervalId = window.setInterval(() => {
      void requestManualMuseDecision('Periodic driving loop');
    }, 5000);
    return () => window.clearInterval(intervalId);
  }, [offlineMode, requestManualMuseDecision, simStatus]);

  const startSimulation = useCallback(() => {
    setSimStatus('RUNNING');
    setAutonomyState(museConnected && !offlineMode ? 'ENGAGED_MUSE' : 'FALLBACK_LOCAL');
    if (driverPillState === 'DEMO_UNCONNECTED') {
      setDriverPillState(offlineMode ? 'FALLBACK_ACTIVE' : 'CONNECTING');
    }
    const zone = getCorridorZoneAt('san-francisco', vehicleAdapterRef.current.state.distanceTraveledMeters);
    const snap = buildCompactSceneSnapshot({
      vehicle: vehicleAdapterRef.current.state,
      perception: latestPerceptionRef.current,
      speedLimitMph: zone.speedLimitMph,
      conflictActive,
    });
    const det = computeDeterministicDecision(snap);
    const val = safetyRef.current.validate({
      decision: det,
      perception: latestPerceptionRef.current,
      speedLimitMph: zone.speedLimitMph,
      roadMemoryVerified: roadMemoryRecord.verified,
      conflictActive,
    });
    setLastDecision(val.approvedDecision);
    setLastSafetyValidation(val);
    telemetryRef.current.recordEvent('AUTONOMY', 'Drive simulation started.');
    syncTelemetryState();
    if (!offlineMode) {
      void requestManualMuseDecision('Drive started');
    }
  }, [
    conflictActive,
    driverPillState,
    museConnected,
    offlineMode,
    requestManualMuseDecision,
    roadMemoryRecord.verified,
    syncTelemetryState,
  ]);

  const pauseSimulation = useCallback(() => {
    setSimStatus('PAUSED');
    telemetryRef.current.recordEvent('AUTONOMY', 'Drive simulation paused.');
    syncTelemetryState();
  }, [syncTelemetryState]);

  const resumeSimulation = useCallback(() => {
    setSimStatus('RUNNING');
    telemetryRef.current.recordEvent('AUTONOMY', 'Drive simulation resumed.');
    syncTelemetryState();
    if (!offlineMode) {
      void requestManualMuseDecision('Drive resumed');
    }
  }, [offlineMode, requestManualMuseDecision, syncTelemetryState]);

  const disengageAutonomy = useCallback(() => {
    setAutonomyState('DISENGAGED');
    setSimStatus('PAUSED');
  }, []);

  const engageMuseAutonomy = useCallback(() => {
    setAutonomyState(museConnected && !offlineMode ? 'ENGAGED_MUSE' : 'FALLBACK_LOCAL');
    setSimStatus('RUNNING');
    if (!offlineMode) {
      void requestManualMuseDecision('Autonomy engaged');
    }
  }, [museConnected, offlineMode, requestManualMuseDecision]);

  const stopSimulation = useCallback(() => {
    setSimStatus('READY');
    setAutonomyState('DISENGAGED');
    setConflictActive(false);
    clearedStopIdsRef.current.clear();
    activeStopHoldRef.current = null;
    vehicleAdapterRef.current.reset();
    setVehicleState({ ...vehicleAdapterRef.current.state });
    setLastDecision(INITIAL_DECISION);
    setLastSafetyValidation(INITIAL_SAFETY);
  }, []);

  const finishSimulation = useCallback(() => {
    setSimStatus('FINISHED');
    setAutonomyState('DISENGAGED');
  }, []);

  const jumpToStage = useCallback(
    (stageCode: string) => {
      const stage = SF_CORRIDOR_STAGES.find((s) => s.code === stageCode);
      if (!stage) return;

      const route = activeRouteRef.current;
      if (!route) return;

      const projectedMeters = projectLatLngToRouteDistance(route, stage.lat, stage.lng);
      const approachOffset =
        stage.code === 'UX-002' ||
        stage.code === 'UX-003' ||
        stage.code === 'UX-013' ||
        stage.code === 'UX-015' ||
        stage.code === 'UX-017'
          ? -15
          : stage.code === 'UX-012'
            ? -18
            : 0;
      const targetMeters = Math.min(
        route.totalDistanceMeters,
        Math.max(0, (stage.code === 'UX-001' ? 0 : stage.code === 'UX-019' ? route.totalDistanceMeters : projectedMeters + approachOffset))
      );

      // Clear prior stop signs so stopped state stays crisp for the chosen intersection
      clearedStopIdsRef.current.clear();
      for (const ctrl of route.controls) {
        if (ctrl.kind === 'STOP_SIGN' && ctrl.zMeters < targetMeters - 4) {
          clearedStopIdsRef.current.add(ctrl.id);
        }
      }
      activeStopHoldRef.current = null;

      const laneOffset = stage.code === 'UX-012' ? -3.6 : 0;
      vehicleAdapterRef.current.jumpToDistance(targetMeters, stage.targetSpeedMph, laneOffset);
      setVehicleState({ ...vehicleAdapterRef.current.state });

      if (stage.code === 'UX-001') {
        setSimStatus('READY');
        setAutonomyState('DISENGAGED');
        setConflictActive(false);
      } else if (stage.code === 'UX-019') {
        setSimStatus('FINISHED');
        setAutonomyState('DISENGAGED');
        setConflictActive(false);
      } else {
        setConflictActive(stage.code === 'UX-012');
        setSimStatus('RUNNING');
        setAutonomyState(museConnected && !offlineModeRef.current ? 'ENGAGED_MUSE' : 'FALLBACK_LOCAL');
      }

      telemetryRef.current.recordEvent('NAVIGATION', `Jumped to ${stage.code} · ${stage.title} (${stage.intersection}).`);
      syncTelemetryState();
    },
    [museConnected, syncTelemetryState]
  );

  const triggerConflictNow = useCallback(() => {
    setConflictActive(true);
    telemetryRef.current.recordEvent('HAZARD', 'Injected SF Market & Embarcadero lane work-zone hazard.');
    syncTelemetryState();
    if (simStatusRef.current === 'RUNNING' && !offlineModeRef.current) {
      void requestManualMuseDecision('Work-zone hazard injected');
    }
  }, [requestManualMuseDecision, syncTelemetryState]);

  const clearConflictNow = useCallback(() => {
    setConflictActive(false);
    telemetryRef.current.recordEvent('HAZARD', 'Cleared lane work-zone hazard.');
    syncTelemetryState();
  }, [syncTelemetryState]);

  const toggleCameraHealth = useCallback(
    (id: CameraId) => {
      setCameras((prev) =>
        prev.map((cam) => {
          if (cam.id !== id) return cam;
          const nextHealth: CameraHealth =
            cam.health === 'HEALTHY' ? 'DEGRADED' : cam.health === 'DEGRADED' ? 'OFFLINE' : 'HEALTHY';
          return { ...cam, health: nextHealth };
        })
      );
      telemetryRef.current.recordEvent('SAFETY', `Toggled camera health for ${id}`);
      syncTelemetryState();
    },
    [syncTelemetryState]
  );

  const restoreAllCameras = useCallback(() => {
    setCameras(cloneCameraSpecs());
    if (simStatus === 'SAFE_STOPPED') {
      setSimStatus('PAUSED');
      setAutonomyState('FALLBACK_LOCAL');
    }
    telemetryRef.current.recordEvent('SAFETY', 'Restored all 8 cameras to HEALTHY.');
    syncTelemetryState();
  }, [simStatus, syncTelemetryState]);

  const setDriveMode = useCallback((mode: DriveMode) => {
    vehicleAdapterRef.current.setDriveMode(mode);
    setVehicleState({ ...vehicleAdapterRef.current.state });
  }, []);

  const runMuseStressTest = useCallback(
    async (allowFailover = true): Promise<MuseStressTestResult> => {
      setStressTesting(true);
      try {
        const result = await museClientRef.current.stressTest(allowFailover);
        setLastStressTest(result);
        await refreshMuseStatus();
        return result;
      } finally {
        setStressTesting(false);
      }
    },
    [refreshMuseStatus]
  );

  const verifyRoadMemoryNow = useCallback(() => {
    const rec = roadMemoryRef.current.reverify();
    setRoadMemoryRecord(rec);
    setRoadLedger(roadMemoryRef.current.getLedger());
    telemetryRef.current.recordEvent('SAFETY', 'Private blockchain road-memory manifest re-verified.');
    syncTelemetryState();
  }, [syncTelemetryState]);

  const toggleDataPref = useCallback(
    (key: keyof DataSharingPreferences) => {
      setDataPrefs((prev) => {
        const nextVal = !prev[key];
        telemetryRef.current.recordAccess('Owner Preference', key, nextVal);
        return { ...prev, [key]: nextVal };
      });
      syncTelemetryState();
    },
    [syncTelemetryState]
  );

  const resetSessionBudget = useCallback(() => {
    telemetryRef.current.resetBudget();
    syncTelemetryState();
  }, [syncTelemetryState]);

  const attachViewport = useCallback(
    (el: HTMLElement | null, mode: ViewportCameraMode) => {
      attachedViewportRef.current = { el, mode };
      ensureEngine()?.attachViewport(el, mode);
    },
    [ensureEngine]
  );

  const updateViewportMode = useCallback(
    (mode: ViewportCameraMode) => {
      attachedViewportRef.current.mode = mode;
      ensureEngine()?.updateViewportMode(mode);
    },
    [ensureEngine]
  );

  const scenarioDef = engineRef.current?.getScenarioDefinition() ?? getCorridorZoneAt('san-francisco', 0) as never;
  const currentCorridorZone = getCorridorZoneAt(scenarioId, vehicleState.distanceTraveledMeters);
  const normalizedMeters =
    vehicleState.distanceTraveledMeters *
    (4990 / Math.max(1, activeRoute.totalDistanceMeters || 4990));
  const activeStage = getCorridorStageAt(normalizedMeters);
  const driverPillText =
    driverPillState === 'MUSE_CONNECTED'
      ? 'MUSE WONDER · CONNECTED'
      : driverPillState === 'STANDBY_CONNECTED'
        ? 'MUSE STANDBY · CONNECTED'
        : driverPillState === 'CONNECTING'
          ? 'CONNECTING TO MUSE…'
          : driverPillState === 'FALLBACK_ACTIVE'
            ? 'EDGE SUPERVISOR (FALLBACK)'
            : 'DEMO DRIVER — Muse not connected yet';

  const currentRouteSample = sampleRouteAtDistance(
    activeRoute,
    vehicleState.distanceTraveledMeters
  );

  const activeBlockchainMarker =
    blockchainMarkers.find((m) => vehicleState.distanceTraveledMeters < m.zMeters) ??
    blockchainMarkers[blockchainMarkers.length - 1] ??
    null;

  return (
    <SimulationContext.Provider
      value={{
        activeScreen,
        setActiveScreen,
        carUnlocked,
        unlockCarWithPin,
        lockCar,
        originAddress,
        destinationAddress,
        routeLocked,
        lockRouteAddresses,
        unlockRouteAddresses,
        scenarioId,
        scenarioDef: engineRef.current?.getScenarioDefinition() ?? scenarioDef,
        currentCorridorZone,
        activeStage,
        jumpToStage,
        simStatus,
        autonomyState,
        selectScenario: setScenarioId,
        startSimulation,
        pauseSimulation,
        resumeSimulation,
        disengageAutonomy,
        engageMuseAutonomy,
        stopSimulation,
        finishSimulation,
        conflictActive,
        triggerConflictNow,
        clearConflictNow,
        toggleCameraHealth,
        restoreAllCameras,
        vehicle: vehicleState,
        setDriveMode,
        cameras,
        selectedCameraId,
        setSelectedCameraId,
        perception,
        adapterMode,
        setAdapterMode,
        museConnected,
        driverPillState,
        driverPillText,
        liveRouteMeta,
        setLiveRouteMeta,
        activeRoute,
        setActiveRouteGeometry,
        currentRouteSample,
        totalRouteMeters: totalRouteMetersRef.current,
        museCalling,
        museProbing,
        stressTesting,
        museGatewayStatus,
        lastMuseProbe,
        lastStressTest,
        lastMuseError,
        lastDecisionLatencyMs,
        lastDecision,
        lastSafetyValidation,
        requestManualMuseDecision,
        refreshMuseStatus,
        probeMuseApi,
        runMuseStressTest,
        roadMemoryRecord,
        roadLedger,
        blockchainMarkers,
        activeBlockchainMarker,
        verifyRoadMemoryNow,
        offlineMode,
        setOfflineMode,
        dataPrefs,
        toggleDataPref,
        budget,
        traces,
        events,
        accessLogs,
        resetSessionBudget,
        cabin,
        setCabin,
        attachViewport,
        updateViewportMode,
        isSoftwareGl: engineRef.current?.isSoftwareGl ?? true,
      }}
    >
      {children}
    </SimulationContext.Provider>
  );
};

export function useSimulation(): SimulationContextValue {
  const ctx = useContext(SimulationContext);
  if (!ctx) {
    throw new Error('useSimulation must be used inside <SimulationProvider>');
  }
  return ctx;
}

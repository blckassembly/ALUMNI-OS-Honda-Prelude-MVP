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
  getCorridorZoneAt,
  SF_DEFAULT_DESTINATION_ADDRESS,
  SF_DEFAULT_ORIGIN_ADDRESS,
  type CorridorZoneDef,
  type ScenarioDefinition,
} from '../../scenarios/san-francisco';

export type SimulationStatus = 'READY' | 'RUNNING' | 'PAUSED' | 'FINISHED' | 'SAFE_STOPPED';
export type AutonomyState = 'DISENGAGED' | 'ENGAGED_MUSE' | 'FALLBACK_LOCAL' | 'SAFETY_OVERRIDE';
export type DriverPillState = 'DEMO_UNCONNECTED' | 'FALLBACK_ACTIVE' | 'MUSE_CONNECTED';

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
  if (!engineRef.current && typeof window !== 'undefined') {
    engineRef.current = new SimulatorEngine();
  }

  const vehicleAdapterRef = useRef<HondaPreludeVehicleAdapter>(new HondaPreludeVehicleAdapter());
  const roadMemoryRef = useRef<RoadMemoryClient>(new RoadMemoryClient());
  const safetyRef = useRef<SafetySupervisor>(new SafetySupervisor());
  const telemetryRef = useRef<TelemetryAndBudgetTracker>(new TelemetryAndBudgetTracker());
  const museClientRef = useRef<MuseDriverClient>(new MuseDriverClient());

  const [carUnlocked, setCarUnlocked] = useState<boolean>(false);
  const [originAddress, setOriginAddress] = useState<string>(SF_DEFAULT_ORIGIN_ADDRESS);
  const [destinationAddress, setDestinationAddress] = useState<string>(SF_DEFAULT_DESTINATION_ADDRESS);
  const [routeLocked, setRouteLocked] = useState<boolean>(false);

  const [scenarioId, setScenarioId] = useState<ScenarioId>('san-francisco');
  const [simStatus, setSimStatus] = useState<SimulationStatus>('READY');
  const [autonomyState, setAutonomyState] = useState<AutonomyState>('DISENGAGED');
  const [cameras, setCameras] = useState<VirtualCameraSpec[]>(() => cloneCameraSpecs());
  const [selectedCameraId, setSelectedCameraId] = useState<CameraId | 'SURROUNDINGS'>('CAM_01_FRONT_LONG');
  const [adapterMode, setAdapterMode] = useState<MuseAdapterMode>('muse-ember-api');
  const [offlineMode, setOfflineMode] = useState<boolean>(false);
  const [museConnected, setMuseConnected] = useState<boolean>(false);
  const [driverPillState, setDriverPillState] = useState<DriverPillState>('DEMO_UNCONNECTED');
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

  simStatusRef.current = simStatus;
  autonomyStateRef.current = autonomyState;
  camerasRef.current = cameras;
  offlineModeRef.current = offlineMode;
  conflictActiveRef.current = conflictActive;
  selectedCameraIdRef.current = selectedCameraId;
  lastSafetyRef.current = lastSafetyValidation;
  totalRouteMetersRef.current =
    liveRouteMeta?.distanceMeters && liveRouteMeta.distanceMeters > 0
      ? liveRouteMeta.distanceMeters
      : (engineRef.current?.getScenarioDefinition().totalLengthMeters ?? 4820);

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
      if (status.configured && !offlineModeRef.current) {
        setMuseConnected(true);
        setDriverPillState('MUSE_CONNECTED');
      } else {
        setMuseConnected(false);
        setDriverPillState(offlineModeRef.current ? 'FALLBACK_ACTIVE' : 'DEMO_UNCONNECTED');
      }
    } catch {
      setMuseConnected(false);
    }
  }, []);

  useEffect(() => {
    void refreshMuseStatus();
    return () => {
      engineRef.current?.dispose();
    };
  }, [refreshMuseStatus]);

  // 60fps simulation loop driving Three.js viewport + vehicle physics + safety supervisor
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let lastUiSync = 0;

    const frame = (now: number) => {
      const dtSec = Math.min(0.08, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const engine = engineRef.current;
      const adapter = vehicleAdapterRef.current;
      const isRunning = simStatusRef.current === 'RUNNING';
      const activeDecision = lastSafetyRef.current.approvedDecision;
      const zone = getCorridorZoneAt('san-francisco', adapter.state.distanceTraveledMeters);

      const targetSpeed = isRunning
        ? Math.min(zone.speedLimitMph, activeDecision.targetSpeedMph || zone.speedLimitMph)
        : 0;
      const targetLaneOffset =
        activeDecision.maneuver === 'CHANGE_LANE_LEFT'
          ? -3.6
          : activeDecision.maneuver === 'CHANGE_LANE_RIGHT'
            ? 0
            : 0;
      const turnSignal: TurnSignalState =
        activeDecision.maneuver === 'CHANGE_LANE_LEFT'
          ? 'LEFT'
          : activeDecision.maneuver === 'CHANGE_LANE_RIGHT' ||
              activeDecision.maneuver === 'TURN_WHEN_PERMITTED'
            ? 'RIGHT'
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
        telemetryRef.current.recordEvent('NAVIGATION', 'Arrived at 505 Beach St Ste 110.');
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
          timeMs: now,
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
            const det = computeDeterministicDecision(snap);
            const val = safetyRef.current.validate({
              decision: det,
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
  }, [syncTelemetryState]);

  const unlockCarWithPin = useCallback((pin: string): boolean => {
    if (pin.trim() === '369') {
      setCarUnlocked(true);
      telemetryRef.current.recordEvent('SYSTEM', 'Honda Prelude unlocked via 369 access keypad.');
      syncTelemetryState();
      return true;
    }
    return false;
  }, [syncTelemetryState]);

  const lockCar = useCallback(() => {
    setCarUnlocked(false);
    setSimStatus('READY');
    setAutonomyState('DISENGAGED');
    vehicleAdapterRef.current.reset();
    setVehicleState({ ...vehicleAdapterRef.current.state });
  }, []);

  const lockRouteAddresses = useCallback(
    (origin: string, destination: string) => {
      setOriginAddress(origin.trim() || SF_DEFAULT_ORIGIN_ADDRESS);
      setDestinationAddress(destination.trim() || SF_DEFAULT_DESTINATION_ADDRESS);
      setRouteLocked(true);
      telemetryRef.current.recordEvent('NAVIGATION', `Locked route: ${origin} -> ${destination}`);
      syncTelemetryState();
    },
    [syncTelemetryState]
  );

  const unlockRouteAddresses = useCallback(() => {
    setRouteLocked(false);
  }, []);

  const startSimulation = useCallback(() => {
    setSimStatus('RUNNING');
    setAutonomyState(museConnected && !offlineMode ? 'ENGAGED_MUSE' : 'FALLBACK_LOCAL');
    if (driverPillState === 'DEMO_UNCONNECTED') {
      setDriverPillState('FALLBACK_ACTIVE');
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
  }, [conflictActive, driverPillState, museConnected, offlineMode, roadMemoryRecord.verified, syncTelemetryState]);

  const pauseSimulation = useCallback(() => {
    setSimStatus('PAUSED');
    telemetryRef.current.recordEvent('AUTONOMY', 'Drive simulation paused.');
    syncTelemetryState();
  }, [syncTelemetryState]);

  const resumeSimulation = useCallback(() => {
    setSimStatus('RUNNING');
    telemetryRef.current.recordEvent('AUTONOMY', 'Drive simulation resumed.');
    syncTelemetryState();
  }, [syncTelemetryState]);

  const disengageAutonomy = useCallback(() => {
    setAutonomyState('DISENGAGED');
    setSimStatus('PAUSED');
  }, []);

  const engageMuseAutonomy = useCallback(() => {
    setAutonomyState(museConnected && !offlineMode ? 'ENGAGED_MUSE' : 'FALLBACK_LOCAL');
    setSimStatus('RUNNING');
  }, [museConnected, offlineMode]);

  const stopSimulation = useCallback(() => {
    setSimStatus('READY');
    setAutonomyState('DISENGAGED');
    setConflictActive(false);
    vehicleAdapterRef.current.reset();
    setVehicleState({ ...vehicleAdapterRef.current.state });
    setLastDecision(INITIAL_DECISION);
    setLastSafetyValidation(INITIAL_SAFETY);
  }, []);

  const finishSimulation = useCallback(() => {
    setSimStatus('FINISHED');
    setAutonomyState('DISENGAGED');
  }, []);

  const triggerConflictNow = useCallback(() => {
    setConflictActive(true);
    telemetryRef.current.recordEvent('HAZARD', 'Injected SF Market & Embarcadero lane work-zone hazard.');
    syncTelemetryState();
  }, [syncTelemetryState]);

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

  const requestManualMuseDecision = useCallback(
    async (reason?: string) => {
      setMuseCalling(true);
      const started = performance.now();
      const zone = getCorridorZoneAt('san-francisco', vehicleAdapterRef.current.state.distanceTraveledMeters);
      const snap = buildCompactSceneSnapshot({
        vehicle: vehicleAdapterRef.current.state,
        perception: latestPerceptionRef.current,
        speedLimitMph: zone.speedLimitMph,
        conflictActive,
        reason,
      });

      try {
        let decision: MuseDecision;
        let latencyMs = 0;
        if (offlineMode) {
          decision = computeDeterministicDecision(snap);
          latencyMs = 2;
        } else {
          const res = await museClientRef.current.decide(adapterMode, snap);
          decision = res.decision;
          latencyMs = res.latencyMs;
          setMuseConnected(!res.fallbackUsed);
          setDriverPillState(res.fallbackUsed ? 'FALLBACK_ACTIVE' : 'MUSE_CONNECTED');
        }

        const validated = safetyRef.current.validate({
          decision,
          perception: latestPerceptionRef.current,
          speedLimitMph: zone.speedLimitMph,
          roadMemoryVerified: roadMemoryRecord.verified,
          conflictActive,
        });
        setLastDecision(validated.approvedDecision);
        setLastSafetyValidation(validated);
        setLastDecisionLatencyMs(Math.round(latencyMs || performance.now() - started));
        setLastMuseError(null);
        telemetryRef.current.recordTrace({
          provider: decision.source,
          model: decision.modelUsed,
          latencyMs: Math.round(latencyMs),
          maneuver: validated.approvedDecision.maneuver,
          targetSpeedMph: validated.approvedDecision.targetSpeedMph,
          ok: true,
          estimatedCostUsd: 0.00018,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Muse decision request failed';
        setLastMuseError(msg);
        const fallback = computeDeterministicDecision(snap);
        setLastDecision(fallback);
        setDriverPillState('FALLBACK_ACTIVE');
      } finally {
        setMuseCalling(false);
        syncTelemetryState();
      }
    },
    [adapterMode, conflictActive, offlineMode, roadMemoryRecord.verified, syncTelemetryState]
  );

  const probeMuseApi = useCallback(
    async (overrideAdapter?: MuseAdapterMode): Promise<MuseProbeResult> => {
      setMuseProbing(true);
      try {
        const result = await museClientRef.current.probe(overrideAdapter ?? adapterMode);
        setLastMuseProbe(result);
        setMuseConnected(result.ok);
        setDriverPillState(result.ok ? 'MUSE_CONNECTED' : 'FALLBACK_ACTIVE');
        setLastMuseError(result.ok ? null : result.error ?? 'Probe failed');
        await refreshMuseStatus();
        return result;
      } finally {
        setMuseProbing(false);
      }
    },
    [adapterMode, refreshMuseStatus]
  );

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

  const attachViewport = useCallback((el: HTMLElement | null, mode: ViewportCameraMode) => {
    engineRef.current?.attachViewport(el, mode);
  }, []);

  const updateViewportMode = useCallback((mode: ViewportCameraMode) => {
    engineRef.current?.updateViewportMode(mode);
  }, []);

  const scenarioDef = engineRef.current?.getScenarioDefinition() ?? getCorridorZoneAt('san-francisco', 0) as never;
  const currentCorridorZone = getCorridorZoneAt(scenarioId, vehicleState.distanceTraveledMeters);
  const driverPillText =
    driverPillState === 'MUSE_CONNECTED'
      ? 'MUSE CONNECTED'
      : driverPillState === 'FALLBACK_ACTIVE'
        ? 'LOCAL SUPERVISOR'
        : 'PRELUDE READY';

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

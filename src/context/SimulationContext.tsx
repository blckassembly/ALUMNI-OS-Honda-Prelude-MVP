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
  type SafetySupervisorState,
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
import { getCorridorZoneAt, type CorridorZoneDef, type ScenarioDefinition } from '../../scenarios/san-francisco';

export type SimulationStatus = 'READY' | 'RUNNING' | 'PAUSED' | 'FINISHED' | 'SAFE_STOPPED';
export type AutonomyState = 'DISENGAGED' | 'ENGAGED_MUSE' | 'FALLBACK_LOCAL' | 'SAFETY_OVERRIDE';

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
  // Active screen (1-30; 01-05 are preserved destination shells)
  activeScreen: number;
  setActiveScreen: (screen: number) => void;

  // Scenario & Lifecycle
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

  // Scripted Conflict & Fault Injection
  conflictActive: boolean;
  triggerConflictNow: () => void;
  clearConflictNow: () => void;
  toggleCameraHealth: (id: CameraId) => void;
  restoreAllCameras: () => void;

  // Vehicle & Drive Mode
  vehicle: VehicleTelemetryState;
  setDriveMode: (mode: DriveMode) => void;

  // Cameras & Perception
  cameras: VirtualCameraSpec[];
  selectedCameraId: CameraId | 'SURROUNDINGS';
  setSelectedCameraId: (id: CameraId | 'SURROUNDINGS') => void;
  perception: PerceptionFrame;

  // Muse Ember & Safety Supervisor
  adapterMode: MuseAdapterMode;
  setAdapterMode: (mode: MuseAdapterMode) => void;
  museConnected: boolean;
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

  // Road Memory & Private Blockchain Map
  roadMemoryRecord: RoadMemoryRecord;
  roadLedger: RoadObservationEntry[];
  blockchainMarkers: BlockchainMapMarker[];
  activeBlockchainMarker: BlockchainMapMarker | null;
  verifyRoadMemoryNow: () => void;

  // Connectivity, Telemetry, Privacy & Budget
  offlineMode: boolean;
  setOfflineMode: (offline: boolean) => void;
  dataPrefs: DataSharingPreferences;
  toggleDataPref: (key: keyof DataSharingPreferences) => void;
  budget: BudgetSnapshot;
  traces: ModelCallTrace[];
  events: DrivingEventRecord[];
  accessLogs: DataAccessLogEntry[];
  resetSessionBudget: () => void;

  // Cabin Demo Values (Screen 20)
  cabin: CabinDemoState;
  setCabin: React.Dispatch<React.SetStateAction<CabinDemoState>>;

  // Three.js Viewport Attachment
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
  // Default to Screen 16 (Drive Ready) for immediate 3D viewport impact while allowing full 06-30 navigation
  const [activeScreen, setActiveScreen] = useState<number>(16);

  // Core singleton instances (never torn down across screen navigation)
  const engineRef = useRef<SimulatorEngine | null>(null);
  const vehicleAdapterRef = useRef<HondaPreludeVehicleAdapter>(new HondaPreludeVehicleAdapter());
  const roadMemoryRef = useRef<RoadMemoryClient>(new RoadMemoryClient());
  const safetyRef = useRef<SafetySupervisor>(new SafetySupervisor());
  const telemetryRef = useRef<TelemetryAndBudgetTracker>(new TelemetryAndBudgetTracker());
  const museClientRef = useRef<MuseDriverClient>(new MuseDriverClient());

  const [scenarioId, setScenarioId] = useState<ScenarioId>('san-francisco');
  const [simStatus, setSimStatus] = useState<SimulationStatus>('READY');
  const [autonomyState, setAutonomyState] = useState<AutonomyState>('DISENGAGED');
  const [cameras, setCameras] = useState<VirtualCameraSpec[]>(() => cloneCameraSpecs());
  const [selectedCameraId, setSelectedCameraId] = useState<CameraId | 'SURROUNDINGS'>('CAM_01_FRONT_LONG');
  const [adapterMode, setAdapterMode] = useState<MuseAdapterMode>('muse-ember-api');
  const [offlineMode, setOfflineMode] = useState<boolean>(false);
  const [museConnected, setMuseConnected] = useState<boolean>(false);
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
  const [blockchainMarkers, setBlockchainMarkers] = useState<BlockchainMapMarker[]>(() =>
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

  // Mutable refs for 60fps loop access without re-creating the Three.js loop
  const simStatusRef = useRef<SimulationStatus>(simStatus);
  const autonomyStateRef = useRef<AutonomyState>(autonomyState);
  const scenarioIdRef = useRef<ScenarioId>(scenarioId);
  const camerasRef = useRef<VirtualCameraSpec[]>(cameras);
  const adapterModeRef = useRef<MuseAdapterMode>(adapterMode);
  const offlineModeRef = useRef<boolean>(offlineMode);
  const dataPrefsRef = useRef<DataSharingPreferences>(dataPrefs);
  const lastDecisionRef = useRef<MuseDecision>(lastDecision);
  const latestPerceptionRef = useRef<PerceptionFrame>(INITIAL_PERCEPTION);
  const museCallInFlightRef = useRef<boolean>(false);
  const lastMuseCallAtRef = useRef<number>(0);
  const autoConflictFiredRef = useRef<boolean>(false);
  const lastZoneIdRef = useRef<string>('LOCAL_OAKLAND_MARATHON');

  simStatusRef.current = simStatus;
  autonomyStateRef.current = autonomyState;
  scenarioIdRef.current = scenarioId;
  camerasRef.current = cameras;
  adapterModeRef.current = adapterMode;
  offlineModeRef.current = offlineMode;
  dataPrefsRef.current = dataPrefs;

  const syncTelemetryState = useCallback(() => {
    setBudget(telemetryRef.current.getBudgetSnapshot());
    setTraces(telemetryRef.current.getTraces());
    setEvents(telemetryRef.current.getEvents());
    setAccessLogs(telemetryRef.current.getAccessLogs());
    setRoadLedger(roadMemoryRef.current.getLedger());
    setBlockchainMarkers(roadMemoryRef.current.getBlockchainMarkers());
  }, []);

  // Lazy-initialize SimulatorEngine once on client
  const getEngine = useCallback((): SimulatorEngine => {
    if (!engineRef.current) {
      engineRef.current = new SimulatorEngine();
      const def = engineRef.current.getScenarioDefinition();
      vehicleAdapterRef.current.configureLanes(def.laneCenters, def.startLaneIndex);
    }
    return engineRef.current;
  }, []);

  const refreshMuseStatus = useCallback(async () => {
    const status = await museClientRef.current.fetchGatewayStatus();
    setMuseGatewayStatus(status);
    if (!status || (adapterModeRef.current === 'muse-ember-api' && !status.externalMuseConfigured)) {
      setMuseConnected(false);
    }
  }, []);

  // Fetch server Muse API configuration status on mount and auto-probe when configured
  useEffect(() => {
    let mounted = true;
    museClientRef.current.fetchGatewayStatus().then((status) => {
      if (!mounted) return;
      setMuseGatewayStatus(status);
      if (status?.externalMuseConfigured) {
        void probeMuseApi('muse-ember-api');
      } else {
        setMuseConnected(false);
      }
    });
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const probeMuseApi = useCallback(
    async (overrideAdapter?: MuseAdapterMode): Promise<MuseProbeResult> => {
      const targetAdapter = overrideAdapter ?? adapterModeRef.current;
      setMuseProbing(true);
      const result = await museClientRef.current.probeGateway(targetAdapter);
      setLastMuseProbe(result);
      setLastDecisionLatencyMs(result.latencyMs);
      setLastMuseError(result.ok ? null : (result.error ?? 'Muse API probe failed.'));
      setMuseConnected(Boolean(result.ok && result.decision?.source === 'muse-ember-remote'));

      if (result.ok && result.decision) {
        telemetryRef.current.recordModelCall({
          scenarioId: scenarioIdRef.current,
          triggerReason: 'Muse API calibration probe (/api/muse/test)',
          model: result.decision.modelUsed,
          source: result.decision.source,
          maneuver: result.decision.maneuver,
          targetSpeedMph: result.decision.targetSpeedMph,
          confidence: result.decision.confidence,
          rationale: result.decision.rationale,
          safetyStatus: 'NOMINAL',
          overridden: false,
          latencyMs: result.latencyMs,
          promptTokens: result.promptTokens ?? 0,
          outputTokens: result.outputTokens ?? 0,
          estimatedCostUsd: result.estimatedCostUsd ?? 0,
        });
      }

      telemetryRef.current.recordEvent({
        scenarioId: scenarioIdRef.current,
        category: 'MUSE',
        title: result.ok
          ? `Muse API Probe OK (${result.provider ?? targetAdapter})`
          : `Muse API Probe Failed (${targetAdapter})`,
        detail: result.ok
          ? `${result.decision?.maneuver ?? 'LOCAL'} · ${result.latencyMs}ms round-trip.`
          : (result.error ?? 'Check server environment configuration.'),
        severity: result.ok ? 'INFO' : 'WARN',
      });

      const refreshed = await museClientRef.current.fetchGatewayStatus();
      setMuseGatewayStatus(refreshed);
      setMuseProbing(false);
      syncTelemetryState();
      return result;
    },
    [syncTelemetryState]
  );

  const runMuseStressTest = useCallback(
    async (allowFailover = true): Promise<MuseStressTestResult> => {
      setStressTesting(true);
      const res = await museClientRef.current.runStressTest({
        totalRequests: 6,
        concurrency: 3,
        allowFailover,
        adapterMode: adapterModeRef.current,
      });
      setLastStressTest(res);
      telemetryRef.current.recordEvent({
        scenarioId: scenarioIdRef.current,
        category: 'MUSE',
        title: `Muse API Stress Test (${res.succeeded}/${res.totalRequests} OK · ${res.failoverCount} failovers)`,
        detail:
          res.detectedProblems[0] ??
          `P50 ${res.latencyStatsMs.p50}ms · P95 ${res.latencyStatsMs.p95}ms · Max ${res.latencyStatsMs.max}ms`,
        severity: res.detectedProblems.length > 0 ? 'WARN' : 'INFO',
      });
      const refreshed = await museClientRef.current.fetchGatewayStatus();
      setMuseGatewayStatus(refreshed);
      setStressTesting(false);
      syncTelemetryState();
      return res;
    },
    [syncTelemetryState]
  );

  const executeMuseDecisionPoint = useCallback(
    async (triggerReason: string, forceRemoteAttempt = true) => {
      if (museCallInFlightRef.current) return;
      museCallInFlightRef.current = true;
      setMuseCalling(true);

      const sId = scenarioIdRef.current;
      const roadRec = roadMemoryRef.current.getRecord(sId);
      const veh = vehicleAdapterRef.current.state;
      const perc = latestPerceptionRef.current;
      const zone = getCorridorZoneAt(getEngine().getScenarioDefinition(), veh.distanceTraveledMeters);

      const snapshot = buildCompactSceneSnapshot({
        scenarioId: sId,
        roadRecord: roadRec,
        vehicle: veh,
        perception: perc,
        triggerReason,
        zoneSpeedLimitMph: zone.speedLimitMph,
        zoneLabel: zone.label,
      });

      // Record data access transparency log (Screen 14)
      telemetryRef.current.recordAccessLog({
        partyRole: 'MUSE_ADAPTER',
        dataCategory: 'Scene Snapshot (Compact)',
        consentScope: dataPrefsRef.current.drivingBehavior
          ? `Decision point: ${triggerReason}`
          : 'Anonymized safety-only fallback',
        decision: dataPrefsRef.current.drivingBehavior ? 'ALLOWED' : 'BLOCKED_BY_PREFERENCE',
      });

      const budgetCheck = telemetryRef.current.canCallRemoteMuse();
      const effectiveOffline = offlineModeRef.current || !dataPrefsRef.current.drivingBehavior;

      const outcome = await museClientRef.current.requestDecision({
        snapshot,
        adapterMode: forceRemoteAttempt ? adapterModeRef.current : 'local-deterministic',
        offlineMode: effectiveOffline,
        budgetAllowed: budgetCheck.allowed,
        budgetBlockReason: budgetCheck.reason,
      });

      // Independent Safety Supervisor validates the proposed maneuver against active zone speed limit
      const validation = safetyRef.current.validate({
        proposed: outcome.decision,
        perception: latestPerceptionRef.current,
        roadMemoryVerified: roadRec.verified,
        speedLimitMph: zone.speedLimitMph,
        currentSpeedMph: vehicleAdapterRef.current.state.speedMph,
        nowMs: Date.now(),
      });

      lastDecisionRef.current = validation.approvedDecision;
      vehicleAdapterRef.current.applyValidatedManeuver(validation.approvedDecision);

      setLastDecision(validation.approvedDecision);
      setLastSafetyValidation(validation);
      setLastDecisionLatencyMs(outcome.latencyMs);
      setLastMuseError(outcome.errorNote ?? null);
      setMuseConnected(
        Boolean(outcome.connected && outcome.decision.source === 'muse-ember-remote' && !effectiveOffline)
      );

      if (validation.supervisorState === 'SAFE_STOP_ENGAGED') {
        setAutonomyState('SAFETY_OVERRIDE');
        setSimStatus('SAFE_STOPPED');
      } else if (validation.overridden) {
        setAutonomyState('SAFETY_OVERRIDE');
      } else if (outcome.decision.source === 'muse-ember-remote') {
        setAutonomyState('ENGAGED_MUSE');
      } else if (autonomyStateRef.current !== 'DISENGAGED') {
        setAutonomyState('FALLBACK_LOCAL');
      }

      telemetryRef.current.recordModelCall({
        scenarioId: sId,
        triggerReason,
        model: validation.approvedDecision.modelUsed,
        source: validation.approvedDecision.source,
        maneuver: validation.approvedDecision.maneuver,
        targetSpeedMph: validation.approvedDecision.targetSpeedMph,
        confidence: validation.approvedDecision.confidence,
        rationale: validation.approvedDecision.rationale,
        safetyStatus: validation.supervisorState,
        overridden: validation.overridden,
        latencyMs: outcome.latencyMs,
        promptTokens: outcome.promptTokens,
        outputTokens: outcome.outputTokens,
        estimatedCostUsd: outcome.estimatedCostUsd,
        errorNote: outcome.errorNote,
      });

      telemetryRef.current.recordEvent({
        scenarioId: sId,
        category: validation.overridden ? 'SAFETY' : 'MUSE',
        title: validation.overridden
          ? `Safety Override → ${validation.approvedDecision.maneuver}`
          : `Muse Ember → ${validation.approvedDecision.maneuver}`,
        detail: `${validation.approvedDecision.rationale} (${outcome.latencyMs}ms)`,
        severity: validation.overridden ? 'WARN' : 'INFO',
      });

      lastMuseCallAtRef.current = performance.now();
      museCallInFlightRef.current = false;
      setMuseCalling(false);
      syncTelemetryState();
    },
    [syncTelemetryState]
  );

  // Main persistent Three.js + Physics + Safety Supervision loop (with Software WebGL afterDraw pacing)
  useEffect(() => {
    const engine = getEngine();
    let disposed = false;
    let frameId = 0;
    let lastTime = performance.now();
    let uiSyncAccumulator = 0;
    let localSupervisorAccumulator = 0;

    function afterDraw(cb: () => void) {
      const gl = engine.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      const isRunning = simStatusRef.current === 'RUNNING';
      const isFinished = simStatusRef.current === 'FINISHED' || simStatusRef.current === 'SAFE_STOPPED';
      const adapter = vehicleAdapterRef.current;
      const def = engine.getScenarioDefinition();

      // Step deterministic Honda Prelude physics
      adapter.stepPhysics(dt, isRunning, isFinished);

      // Render 3D scene & extract live perception frame
      const perc = engine.stepAndRender({
        dt,
        isRunning,
        ego: {
          lateralOffsetMeters: adapter.state.lateralOffsetMeters,
          distanceTraveledMeters: adapter.state.distanceTraveledMeters,
          headingRad: adapter.state.headingRad,
          speedMph: adapter.state.speedMph,
          wheelRotationRad: adapter.state.wheelRotationRad,
          steeringAngleDeg: adapter.state.steeringAngleDeg,
          braking: adapter.state.braking,
          turnSignal: adapter.state.turnSignal,
          laneIndex: adapter.state.targetLaneIndex,
          autonomyActive: autonomyStateRef.current !== 'DISENGAGED',
        },
        cameras: camerasRef.current,
      });

      latestPerceptionRef.current = perc;

      // Sync vehicle distance against private ALUMNI blockchain map markers
      if (isRunning) {
        const chainSync = roadMemoryRef.current.syncEgoPositionWithChain(
          adapter.state.distanceTraveledMeters,
          lastDecisionRef.current.maneuver,
          adapter.state.speedMph
        );
        if (chainSync.newlyVerified) {
          setBlockchainMarkers(chainSync.markers);
          setRoadLedger(roadMemoryRef.current.getLedger());
          telemetryRef.current.recordEvent({
            scenarioId: def.id,
            category: 'ROAD_MEMORY',
            title: `Blockchain Marker Verified · #${chainSync.newlyVerified.blockHeight} (${chainSync.newlyVerified.mileLabel})`,
            detail: `${chainSync.newlyVerified.locationLabel} · Prior car: ${chainSync.newlyVerified.priorCarAction}. GPS-free digital lock active.`,
            severity: 'INFO',
          });
        }
      }

      // Auto-trigger scripted road-conflict event at scenario milestone
      if (
        isRunning &&
        !autoConflictFiredRef.current &&
        adapter.state.distanceTraveledMeters >= def.conflictTriggerZ
      ) {
        autoConflictFiredRef.current = true;
        const egoZ = -adapter.state.distanceTraveledMeters;
        const evt = engine.triggerConflictEvent(egoZ);
        setConflictActive(true);
        roadMemoryRef.current.appendObservation(
          def.id,
          'HAZARD_OBSERVED',
          `Detected ${evt.label} ${evt.zAheadMeters}m ahead.`
        );
        telemetryRef.current.recordEvent({
          scenarioId: def.id,
          category: 'CONFLICT',
          title: `Scripted Conflict: ${evt.label}`,
          detail: `${def.conflictDescription}`,
          severity: 'CRITICAL',
        });
        void executeMuseDecisionPoint(`Scripted conflict detected: ${evt.label}`, true);
      }

      // Check scenario completion
      if (isRunning && adapter.state.distanceTraveledMeters >= def.totalLengthMeters) {
        setSimStatus('FINISHED');
        roadMemoryRef.current.appendObservation(
          def.id,
          'ROUTE_COMPLETED',
          `Completed ${def.name} (${def.totalLengthMeters}m) safely.`
        );
        telemetryRef.current.recordEvent({
          scenarioId: def.id,
          category: 'SCENARIO',
          title: 'Scenario Completed',
          detail: `Arrived at ${def.destinationLabel}. Review recorded event trace & Muse API spend.`,
          severity: 'INFO',
        });
        syncTelemetryState();
      }

      // Continuous local Safety Supervisor & Muse corridor orchestration loop (every 280ms when driving)
      localSupervisorAccumulator += dt;
      if (isRunning && localSupervisorAccumulator >= 0.28) {
        localSupervisorAccumulator = 0;
        const roadRec = roadMemoryRef.current.getRecord(def.id);
        const zone = getCorridorZoneAt(def, adapter.state.distanceTraveledMeters);
        const zoneChanged = zone.id !== lastZoneIdRef.current;
        if (zoneChanged) {
          lastZoneIdRef.current = zone.id;
          telemetryRef.current.recordEvent({
            scenarioId: def.id,
            category: 'SCENARIO',
            title: `Entered ${zone.label}`,
            detail: `Corridor speed limit updated to ${zone.speedLimitMph} MPH.`,
            severity: 'INFO',
          });
        }

        const engaged = autonomyStateRef.current !== 'DISENGAGED';

        if (engaged) {
          const activeRemoteMuse =
            autonomyStateRef.current === 'ENGAGED_MUSE' &&
            lastDecisionRef.current.source === 'muse-ember-remote';

          let proposalToValidate: MuseDecision;
          if (activeRemoteMuse) {
            // Preserve Muse API's active decision rather than overwriting with deterministic controller
            const alreadyCenteredAfterLaneChange =
              (lastDecisionRef.current.maneuver === 'CHANGE_LANE_LEFT' ||
                lastDecisionRef.current.maneuver === 'CHANGE_LANE_RIGHT') &&
              !adapter.isChangingLane();
            proposalToValidate = alreadyCenteredAfterLaneChange
              ? { ...lastDecisionRef.current, maneuver: 'CONTINUE_IN_LANE' }
              : lastDecisionRef.current;
          } else {
            const localSnap = buildCompactSceneSnapshot({
              scenarioId: def.id,
              roadRecord: roadRec,
              vehicle: adapter.state,
              perception: perc,
              triggerReason: 'Continuous local safety loop',
              zoneSpeedLimitMph: zone.speedLimitMph,
              zoneLabel: zone.label,
            });
            proposalToValidate = computeDeterministicDecision(localSnap, 'Tactical local controller');
          }

          const validation = safetyRef.current.validate({
            proposed: proposalToValidate,
            perception: perc,
            roadMemoryVerified: roadRec.verified,
            speedLimitMph: zone.speedLimitMph,
            currentSpeedMph: adapter.state.speedMph,
            nowMs: Date.now(),
          });

          if (!activeRemoteMuse || validation.overridden) {
            adapter.applyValidatedManeuver(validation.approvedDecision);
          }

          // Query Muse Ember API continuously (~3.2s cadence), immediately on zone change, or on critical hazards
          const timeSinceMuse = now - lastMuseCallAtRef.current;
          const criticalHazard = perc.visibleObjects.some((o) => o.threatLevel === 'CRITICAL');
          if (
            zoneChanged ||
            (criticalHazard && timeSinceMuse > 2000) ||
            timeSinceMuse > 3200
          ) {
            void executeMuseDecisionPoint(
              zoneChanged
                ? `Entered ${zone.label} (${zone.speedLimitMph} MPH)`
                : criticalHazard
                  ? 'Critical hazard response evaluation'
                  : 'Continuous Muse driving cadence',
              true
            );
          } else if (validation.supervisorState === 'SAFE_STOP_ENGAGED') {
            setLastSafetyValidation(validation);
            setLastDecision(validation.approvedDecision);
            setAutonomyState('SAFETY_OVERRIDE');
            setSimStatus('SAFE_STOPPED');
          }
        }
      }

      // Sync React HUD state at ~10Hz so UI stays crisp without starving WebGL
      uiSyncAccumulator += dt;
      if (uiSyncAccumulator >= 0.1) {
        uiSyncAccumulator = 0;
        setVehicleState({ ...adapter.state });
        setPerception(perc);
        setConflictActive(engine.hasActiveConflict());
      }

      if (engine.isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (engine.isSoftwareGl) {
      frameId = window.setTimeout(tick, 30);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      engine.dispose();
      engineRef.current = null;
    };
  }, [executeMuseDecisionPoint, getEngine, syncTelemetryState]);

  const selectScenario = useCallback(
    (_id: ScenarioId = 'san-francisco') => {
      const id: ScenarioId = 'san-francisco';
      const engine = getEngine();
      const def = engine.loadScenario(id);
      vehicleAdapterRef.current.configureLanes(def.laneCenters, def.startLaneIndex);
      vehicleAdapterRef.current.reset(def.startLaneIndex);
      autoConflictFiredRef.current = false;

      const freshMarkers = roadMemoryRef.current.resetEgoMarkerVerifications();
      const { record } = roadMemoryRef.current.verifyRecord(id);
      setScenarioId(id);
      setRoadMemoryRecord(record);
      setBlockchainMarkers(freshMarkers);
      setSimStatus('READY');
      setAutonomyState('DISENGAGED');
      setConflictActive(false);
      setVehicleState({ ...vehicleAdapterRef.current.state });

      telemetryRef.current.recordEvent({
        scenarioId: id,
        category: 'SCENARIO',
        title: `Loaded ${def.name}`,
        detail: `Private blockchain map ${record.recordId} verified (${record.contentHash.slice(0, 16)}…).`,
        severity: 'INFO',
      });
      syncTelemetryState();
    },
    [getEngine, syncTelemetryState]
  );

  const startSimulation = useCallback(() => {
    const engine = getEngine();
    const def = engine.getScenarioDefinition();
    if (simStatusRef.current === 'FINISHED' || simStatusRef.current === 'SAFE_STOPPED') {
      engine.loadScenario(def.id);
      vehicleAdapterRef.current.configureLanes(def.laneCenters, def.startLaneIndex);
      vehicleAdapterRef.current.reset(def.startLaneIndex);
      autoConflictFiredRef.current = false;
      setConflictActive(false);
      setBlockchainMarkers(roadMemoryRef.current.resetEgoMarkerVerifications());
    }
    setSimStatus('RUNNING');
    if (autonomyStateRef.current === 'DISENGAGED') {
      setAutonomyState(offlineModeRef.current ? 'FALLBACK_LOCAL' : 'ENGAGED_MUSE');
    }
    telemetryRef.current.recordEvent({
      scenarioId: def.id,
      category: 'SCENARIO',
      title: 'Simulation Started',
      detail: `Honda Prelude departing ${def.originLabel} under ALUMNI OS supervision.`,
      severity: 'INFO',
    });
    syncTelemetryState();
    void executeMuseDecisionPoint('Scenario departure clearance', true);
  }, [executeMuseDecisionPoint, getEngine, syncTelemetryState]);

  const pauseSimulation = useCallback(() => {
    setSimStatus('PAUSED');
    telemetryRef.current.recordEvent({
      scenarioId: scenarioIdRef.current,
      category: 'SCENARIO',
      title: 'Simulation Paused',
      detail: 'Operator paused active 3D driving loop; vehicle state preserved.',
      severity: 'INFO',
    });
    syncTelemetryState();
  }, [syncTelemetryState]);

  const resumeSimulation = useCallback(() => {
    if (simStatusRef.current === 'PAUSED' || simStatusRef.current === 'READY') {
      setSimStatus('RUNNING');
    }
  }, []);

  const disengageAutonomy = useCallback(() => {
    setAutonomyState('DISENGAGED');
    vehicleAdapterRef.current.applyValidatedManeuver({
      ...INITIAL_DECISION,
      maneuver: 'REDUCE_SPEED',
      targetSpeedMph: 0,
      rationale: 'Operator disengaged Muse autonomy; holding controlled deceleration.',
      timestampMs: Date.now(),
    });
    telemetryRef.current.recordEvent({
      scenarioId: scenarioIdRef.current,
      category: 'SAFETY',
      title: 'Autonomy Disengaged by Operator',
      detail: 'Simulated Muse Ember commands detached from virtual vehicle controller.',
      severity: 'WARN',
    });
    syncTelemetryState();
  }, [syncTelemetryState]);

  const engageMuseAutonomy = useCallback(() => {
    const healthyCount = camerasRef.current.filter((c) => c.health === 'HEALTHY').length;
    if (healthyCount < 6) {
      telemetryRef.current.recordEvent({
        scenarioId: scenarioIdRef.current,
        category: 'SAFETY',
        title: 'Engage Blocked by Safety Supervisor',
        detail: `Only ${healthyCount}/8 cameras healthy. Restore cameras before engaging Muse.`,
        severity: 'CRITICAL',
      });
      syncTelemetryState();
      return;
    }
    setAutonomyState(offlineModeRef.current ? 'FALLBACK_LOCAL' : 'ENGAGED_MUSE');
    if (simStatusRef.current === 'READY' || simStatusRef.current === 'PAUSED') {
      setSimStatus('RUNNING');
    }
    void executeMuseDecisionPoint('Operator engaged Muse Ember autonomy', true);
  }, [executeMuseDecisionPoint, syncTelemetryState]);

  const stopSimulation = useCallback(() => {
    const engine = getEngine();
    const def = engine.getScenarioDefinition();
    engine.loadScenario(def.id);
    vehicleAdapterRef.current.configureLanes(def.laneCenters, def.startLaneIndex);
    vehicleAdapterRef.current.reset(def.startLaneIndex);
    autoConflictFiredRef.current = false;
    setBlockchainMarkers(roadMemoryRef.current.resetEgoMarkerVerifications());
    setSimStatus('READY');
    setAutonomyState('DISENGAGED');
    setConflictActive(false);
    setVehicleState({ ...vehicleAdapterRef.current.state });
    setLastDecision(INITIAL_DECISION);
    setLastSafetyValidation(INITIAL_SAFETY);
    telemetryRef.current.recordEvent({
      scenarioId: def.id,
      category: 'SCENARIO',
      title: 'Simulation Stopped & Reset',
      detail: `Returned virtual Honda Prelude to ${def.originLabel}.`,
      severity: 'INFO',
    });
    syncTelemetryState();
  }, [getEngine, syncTelemetryState]);

  const finishSimulation = useCallback(() => {
    setSimStatus('FINISHED');
    setAutonomyState('DISENGAGED');
    telemetryRef.current.recordEvent({
      scenarioId: scenarioIdRef.current,
      category: 'SCENARIO',
      title: 'Scenario Finished by Operator',
      detail: 'Finalized driving trace and budget summary.',
      severity: 'INFO',
    });
    syncTelemetryState();
  }, [syncTelemetryState]);

  const triggerConflictNow = useCallback(() => {
    const engine = getEngine();
    const egoZ = -vehicleAdapterRef.current.state.distanceTraveledMeters;
    const evt = engine.triggerConflictEvent(egoZ);
    autoConflictFiredRef.current = true;
    setConflictActive(true);
    roadMemoryRef.current.appendObservation(
      scenarioIdRef.current,
      'HAZARD_OBSERVED',
      `Operator injected ${evt.label} ${evt.zAheadMeters}m ahead.`
    );
    telemetryRef.current.recordEvent({
      scenarioId: scenarioIdRef.current,
      category: 'CONFLICT',
      title: `Conflict Event Injected: ${evt.label}`,
      detail: engine.getScenarioDefinition().conflictDescription,
      severity: 'CRITICAL',
    });
    syncTelemetryState();
    void executeMuseDecisionPoint(`Operator triggered conflict: ${evt.label}`, true);
  }, [executeMuseDecisionPoint, getEngine, syncTelemetryState]);

  const clearConflictNow = useCallback(() => {
    getEngine().clearConflictEvent();
    setConflictActive(false);
    telemetryRef.current.recordEvent({
      scenarioId: scenarioIdRef.current,
      category: 'CONFLICT',
      title: 'Conflict Cleared',
      detail: 'Roadway returned to normal traffic flow.',
      severity: 'INFO',
    });
    syncTelemetryState();
  }, [getEngine, syncTelemetryState]);

  const toggleCameraHealth = useCallback(
    (id: CameraId) => {
      setCameras((prev) => {
        const next = prev.map((cam) => {
          if (cam.id !== id) return cam;
          const nextHealth: CameraHealth =
            cam.health === 'HEALTHY' ? 'DEGRADED' : cam.health === 'DEGRADED' ? 'OFFLINE' : 'HEALTHY';
          telemetryRef.current.recordEvent({
            scenarioId: scenarioIdRef.current,
            category: 'CAMERA',
            title: `${cam.label} (${cam.shortCode}) → ${nextHealth}`,
            detail:
              nextHealth === 'OFFLINE'
                ? 'Simulated sensor dropout injected to verify Safety Supervisor quorum.'
                : `Camera state set to ${nextHealth}.`,
            severity: nextHealth === 'OFFLINE' ? 'CRITICAL' : nextHealth === 'DEGRADED' ? 'WARN' : 'INFO',
          });
          return { ...cam, health: nextHealth };
        });
        camerasRef.current = next;
        const healthyCount = next.filter((c) => c.health === 'HEALTHY').length;
        if (healthyCount < 6 && simStatusRef.current === 'RUNNING') {
          void executeMuseDecisionPoint('Camera quorum degraded below 6/8', false);
        }
        syncTelemetryState();
        return next;
      });
    },
    [executeMuseDecisionPoint, syncTelemetryState]
  );

  const restoreAllCameras = useCallback(() => {
    const fresh = cloneCameraSpecs();
    camerasRef.current = fresh;
    setCameras(fresh);
    if (simStatusRef.current === 'SAFE_STOPPED') {
      setSimStatus('PAUSED');
      setAutonomyState('DISENGAGED');
    }
    telemetryRef.current.recordEvent({
      scenarioId: scenarioIdRef.current,
      category: 'CAMERA',
      title: 'All 8 Cameras Restored',
      detail: '8/8 virtual camera feeds nominal.',
      severity: 'INFO',
    });
    syncTelemetryState();
  }, [syncTelemetryState]);

  const setDriveMode = useCallback((mode: DriveMode) => {
    vehicleAdapterRef.current.setDriveMode(mode);
    setVehicleState({ ...vehicleAdapterRef.current.state });
  }, []);

  const verifyRoadMemoryNow = useCallback(() => {
    const { record } = roadMemoryRef.current.verifyRecord(scenarioIdRef.current);
    setRoadMemoryRecord(record);
    telemetryRef.current.recordEvent({
      scenarioId: scenarioIdRef.current,
      category: 'ROAD_MEMORY',
      title: `Road Memory Verified (${record.recordId})`,
      detail: `SHA-256 ${record.contentHash.slice(0, 22)}… signature valid.`,
      severity: 'INFO',
    });
    syncTelemetryState();
  }, [syncTelemetryState]);

  const toggleDataPref = useCallback(
    (key: keyof DataSharingPreferences) => {
      setDataPrefs((prev) => {
        const next = { ...prev, [key]: !prev[key] };
        telemetryRef.current.recordAccessLog({
          partyRole: 'OWNER_CONSOLE',
          dataCategory:
            key === 'location'
              ? 'Road Manifest Hash'
              : key === 'drivingBehavior'
                ? 'Scene Snapshot (Compact)'
                : key === 'diagnostics'
                  ? 'Diagnostic Summary'
                  : 'Vehicle Speed + Gear',
          consentScope: `${key} sharing ${next[key] ? 'ENABLED' : 'REVOKED'} by owner`,
          decision: next[key] ? 'ALLOWED' : 'BLOCKED_BY_PREFERENCE',
        });
        syncTelemetryState();
        return next;
      });
    },
    [syncTelemetryState]
  );

  const handleSetOfflineMode = useCallback(
    (offline: boolean) => {
      setOfflineMode(offline);
      vehicleAdapterRef.current.state.connectionStatus = offline ? 'OFFLINE_LOCAL' : 'CONNECTED_SIM';
      setVehicleState({ ...vehicleAdapterRef.current.state });
      if (offline) {
        setMuseConnected(false);
        if (autonomyStateRef.current === 'ENGAGED_MUSE') {
          setAutonomyState('FALLBACK_LOCAL');
        }
      }
      telemetryRef.current.recordEvent({
        scenarioId: scenarioIdRef.current,
        category: 'SCENARIO',
        title: offline ? 'Offline Simulation Mode Enabled' : 'Network Link Restored',
        detail: offline
          ? 'Remote Muse API suspended; local deterministic controller & cached road memory active.'
          : 'Muse Ember API gateway reachable within $10 budget envelope.',
        severity: offline ? 'WARN' : 'INFO',
      });
      syncTelemetryState();
    },
    [syncTelemetryState]
  );

  const attachViewport = useCallback(
    (el: HTMLElement | null, mode: ViewportCameraMode) => {
      getEngine().attachToContainer(el, mode);
    },
    [getEngine]
  );

  const updateViewportMode = useCallback(
    (mode: ViewportCameraMode) => {
      getEngine().setViewMode(mode);
    },
    [getEngine]
  );

  const resetSessionBudget = useCallback(() => {
    telemetryRef.current.resetSessionSpend();
    syncTelemetryState();
  }, [syncTelemetryState]);

  const scenarioDef = getEngine().getScenarioDefinition();
  const currentCorridorZone = getCorridorZoneAt(scenarioDef, vehicleState.distanceTraveledMeters);
  const activeBlockchainMarker =
    [...blockchainMarkers].reverse().find((m) => m.verifiedByEgo) ?? blockchainMarkers[0] ?? null;

  return (
    <SimulationContext.Provider
      value={{
        activeScreen,
        setActiveScreen,
        scenarioId,
        scenarioDef,
        currentCorridorZone,
        simStatus,
        autonomyState,
        selectScenario,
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
        requestManualMuseDecision: (reason = 'Operator requested Muse evaluation') =>
          executeMuseDecisionPoint(reason, true),
        refreshMuseStatus,
        probeMuseApi,
        runMuseStressTest,
        roadMemoryRecord,
        roadLedger,
        blockchainMarkers,
        activeBlockchainMarker,
        verifyRoadMemoryNow,
        offlineMode,
        setOfflineMode: handleSetOfflineMode,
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
        isSoftwareGl: getEngine().isSoftwareGl,
      }}
    >
      {children}
    </SimulationContext.Provider>
  );
};

export function useSimulation(): SimulationContextValue {
  const ctx = useContext(SimulationContext);
  if (!ctx) {
    throw new Error('useSimulation must be used inside SimulationProvider');
  }
  return ctx;
}

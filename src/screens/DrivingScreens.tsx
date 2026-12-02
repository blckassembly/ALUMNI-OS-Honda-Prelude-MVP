import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUp,
  BatteryCharging,
  CheckCircle2,
  Clock,
  CloudSun,
  Delete,
  Lock,
  Map as MapIcon,
  MapPin,
  Music,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  SkipBack,
  SkipForward,
  Unlock,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { useSimulation } from '../context/SimulationContext';
import { useCabinMusic } from '../context/MusicContext';
import { ThreeViewportHost } from '../components/ThreeViewportHost';
import { BirdEyeMapViewport } from '../components/BirdEyeMapViewport';
import { BlockchainMarkerDivider } from '../components/BlockchainMarkerDivider';
import { LiveVoiceWidget } from '../components/LiveVoiceWidget';
import { CabinMusicPill } from '../components/CabinMusicPill';
import { MapsGroundingPanel } from '../components/MapsGroundingPanel';
import type { CameraId } from '../../packages/cameras';
import type { ViewportCameraMode } from '../../packages/simulator/SimulatorEngine';
import {
  ActionButton,
  ALUMNI_COLORS,
  CalloutBox,
  getProximityHex,
  getThreatHex,
  MetricRow,
  Panel,
  PanelHeader,
  StatusLabel,
  SubCard,
} from '../design-system';

/* =========================================================================
   SCREEN 16 — DRIVE READY (Minimalist Two-Pane Split Screen + Blockchain Line)
   Left: 3D clay semantic driving + 20pt moving speed
   Center: Vertical Private Blockchain Mile-Marker Divider
   Right: Minimalist desaturated vector cartography Google Map
   ========================================================================= */
export const Screen16DriveReady: React.FC = () => {
  const {
    scenarioDef,
    currentCorridorZone,
    simStatus,
    autonomyState,
    museConnected,
    driverPillText,
    totalRouteMeters,
    liveRouteMeta,
    carUnlocked,
    unlockCarWithPin,
    lockCar,
    originAddress,
    destinationAddress,
    routeLocked,
    lockRouteAddresses,
    unlockRouteAddresses,
    startSimulation,
    pauseSimulation,
    resumeSimulation,
    stopSimulation,
    conflictActive,
    clearConflictNow,
    triggerConflictNow,
    vehicle,
    perception,
    roadMemoryRecord,
    lastSafetyValidation,
  } = useSimulation();

  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [originDraft, setOriginDraft] = useState(originAddress);
  const [destDraft, setDestDraft] = useState(destinationAddress);

  useEffect(() => {
    setOriginDraft(originAddress);
  }, [originAddress]);

  useEffect(() => {
    setDestDraft(destinationAddress);
  }, [destinationAddress]);

  const handleDigitPress = (digit: string) => {
    const next = (pinInput + digit).slice(0, 3);
    setPinError(null);
    if (next.length < 3) {
      setPinInput(next);
      return;
    }
    const unlocked = unlockCarWithPin(next);
    if (unlocked) {
      setPinInput('');
      setPinError(null);
    } else {
      setPinInput('');
      setPinError('INVALID KEY — ENTER 369');
    }
  };

  const handleBackspace = () => {
    setPinInput((prev) => prev.slice(0, -1));
    setPinError(null);
  };

  const handleClearPin = () => {
    setPinInput('');
    setPinError(null);
  };

  const isDriving = simStatus === 'RUNNING';
  const totalRouteMiles = totalRouteMeters / 1609.344;
  const drivenMiles = vehicle.distanceTraveledMiles;
  const progressFraction = Math.max(
    0,
    Math.min(1, vehicle.distanceTraveledMeters / Math.max(1, totalRouteMeters))
  );
  const remainingMeters = Math.max(0, totalRouteMeters - vehicle.distanceTraveledMeters);
  const remainingMiles = Math.max(0, totalRouteMiles - drivenMiles).toFixed(2);
  const remainingDurationMs =
    liveRouteMeta && liveRouteMeta.durationMillis > 0
      ? liveRouteMeta.durationMillis * (1 - progressFraction)
      : Math.max(60000, (remainingMeters / 1609.344 / Math.max(15, vehicle.speedMph || 22)) * 3600000);
  const remainingMins = Math.max(0, Math.round(remainingDurationMs / 60000));
  const etaLabel = new Date(Date.now() + remainingDurationMs).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });

  const nextWaypoint =
    roadMemoryRecord.waypoints.find((w) => vehicle.distanceTraveledMeters < w.zMeters) ??
    roadMemoryRecord.waypoints[roadMemoryRecord.waypoints.length - 1];
  const distToNextMi = Math.max(
    0,
    (nextWaypoint.zMeters - vehicle.distanceTraveledMeters) / 1609.344
  ).toFixed(2);

  return (
    <div
      className={`h-full w-full flex overflow-hidden bg-white ${
        isDriving ? '' : 'rounded-xl border border-neutral-300'
      }`}
    >
      {/* LEFT PANE: Minimalist 3D Semantic Driving + Speed + Unlock/Route Dock */}
      <div className="relative w-[42%] min-w-[280px] max-w-[540px] h-full bg-[#e6eaf0] overflow-hidden shrink-0">
        <ThreeViewportHost mode={{ kind: 'DRIVE_CHASE' }} />

        {/* Top-Left Clean Instrument Cluster */}
        <div className="absolute top-4 left-5 z-10 pointer-events-none select-none">
          <div className="flex items-center gap-2 font-display text-[11px] tracking-[0.14em]">
            <span
              aria-label="Left turn signal"
              className={`inline-flex items-center justify-center w-5 h-5 rounded font-bold text-xs transition-colors ${
                vehicle.turnSignal === 'LEFT'
                  ? 'bg-amber-500 text-white animate-pulse shadow-sm'
                  : 'text-neutral-300'
              }`}
            >
              ◄
            </span>

            {(['P', 'R', 'N', 'D'] as const).map((g) => {
              const active = vehicle.gear === g;
              return (
                <span
                  key={g}
                  className={active ? 'text-neutral-950 font-bold' : 'text-neutral-400 font-medium'}
                >
                  {g}
                </span>
              );
            })}

            <span
              aria-label="Right turn signal"
              className={`inline-flex items-center justify-center w-5 h-5 rounded font-bold text-xs transition-colors ${
                vehicle.turnSignal === 'RIGHT'
                  ? 'bg-amber-500 text-white animate-pulse shadow-sm'
                  : 'text-neutral-300'
              }`}
            >
              ►
            </span>

            {autonomyState !== 'DISENGAGED' && (
              <span
                className={`ml-0.5 inline-flex items-center justify-center w-4 h-4 rounded-full text-white text-[9px] font-bold ${
                  museConnected ? 'bg-alumni-cyan' : 'bg-neutral-700'
                }`}
                title={driverPillText}
              >
                M
              </span>
            )}
          </div>

          <div className="mt-1 flex items-baseline gap-2">
            <span
              className="font-mono-num font-light text-neutral-950 leading-none tracking-tight drop-shadow-[0_1px_0_rgba(255,255,255,0.9)]"
              style={{ fontSize: '60px' }}
            >
              {Math.round(vehicle.speedMph)}
            </span>
            <span className="text-xs font-mono-num font-bold tracking-[0.14em] text-neutral-700">
              MPH
            </span>
          </div>

          <div className="mt-1 font-mono-num text-[10px] font-semibold text-neutral-700">
            {drivenMiles.toFixed(2)} mi · {remainingMiles} mi left
          </div>
          <div
            className={`mt-1 inline-flex items-center px-2 py-0.5 rounded border font-mono-num text-[9px] font-bold tracking-wider shadow-2xs ${
              museConnected
                ? 'bg-white/95 border-alumni-cyan text-alumni-cyan'
                : 'bg-white/95 border-neutral-300 text-neutral-700'
            }`}
          >
            {driverPillText}
          </div>

          {vehicle.turnSignal !== 'OFF' && (
            <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500 text-white font-mono-num text-[10px] font-bold tracking-wider shadow-xs animate-pulse">
              {vehicle.turnSignal === 'LEFT' ? '◄ SIGNALING LEFT' : 'SIGNALING RIGHT ►'}
            </div>
          )}
        </div>

        {/* Top-Right Clean Speed Limit + Active Traffic Control Alert */}
        <div className="absolute top-4 right-4 z-10 pointer-events-none flex flex-col items-end gap-1.5">
          <div
            className="w-10 h-10 rounded-full bg-white border-[2.5px] border-neutral-800 flex flex-col items-center justify-center font-mono-num shadow-sm"
            title={currentCorridorZone.label}
          >
            <span className="text-[7px] font-bold leading-none text-neutral-500">LIMIT</span>
            <span className="text-[13px] font-bold leading-tight text-neutral-950">
              {currentCorridorZone.speedLimitMph}
            </span>
          </div>
          {perception.stopSignDistanceMeters !== null && perception.stopSignDistanceMeters < 75 && (
            <div className="px-2 py-0.5 rounded bg-red-600 text-white font-mono-num text-[9px] font-bold tracking-wider shadow-xs">
              STOP SIGN · {Math.max(0, Math.round(perception.stopSignDistanceMeters))}m
            </div>
          )}
          {perception.trafficSignalState !== 'NONE' &&
            perception.distanceToSignalMeters !== null &&
            perception.distanceToSignalMeters < 85 && (
              <div
                className={`px-2 py-0.5 rounded font-mono-num text-[9px] font-bold tracking-wider shadow-xs ${
                  perception.trafficSignalState === 'RED'
                    ? 'bg-red-600 text-white'
                    : perception.trafficSignalState === 'YELLOW'
                      ? 'bg-amber-500 text-white'
                      : 'bg-emerald-600 text-white'
                }`}
              >
                {perception.trafficSignalState} LIGHT · {Math.max(0, Math.round(perception.distanceToSignalMeters))}m
              </div>
            )}
        </div>

        {/* Conflict / Safe-Stop Alert (only appears if active) */}
        {(conflictActive || lastSafetyValidation.supervisorState === 'SAFE_STOP_ENGAGED') && (
          <div className="absolute top-28 left-4 right-4 z-20 bg-white border-2 border-orange-500 rounded-lg px-3 py-2 flex items-center justify-between gap-2 shadow-md">
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 text-orange-600 shrink-0" />
              <span className="text-[11px] font-mono-num font-semibold text-neutral-900 truncate">
                {lastSafetyValidation.supervisorState === 'SAFE_STOP_ENGAGED'
                  ? lastSafetyValidation.reason
                  : scenarioDef.conflictName}
              </span>
            </div>
            {conflictActive && (
              <button
                type="button"
                onClick={clearConflictNow}
                className="text-[10px] font-mono-num font-bold text-orange-600 hover:underline shrink-0 cursor-pointer"
              >
                CLEAR
              </button>
            )}
          </div>
        )}

        {/* Bottom Controls: Driving minimal pills OR 369 Keypad -> Address Lock -> Start Drive */}
        {isDriving ? (
          <>
            <div
              data-swipe-ignore="true"
              className="absolute bottom-3 left-3 z-20 flex items-center gap-1.5 opacity-30 hover:opacity-100 focus-within:opacity-100 transition-opacity duration-200"
            >
              <button
                type="button"
                onClick={pauseSimulation}
                className="px-2.5 py-1 rounded-full bg-white border border-neutral-300 text-[10px] font-mono-num font-semibold text-neutral-800 hover:border-neutral-500 flex items-center gap-1 shadow-xs cursor-pointer"
                title="Pause driving mode"
              >
                <Pause className="w-3 h-3" />
                PAUSE
              </button>
              <button
                type="button"
                onClick={triggerConflictNow}
                className="px-2.5 py-1 rounded-full bg-white border border-neutral-300 text-[10px] font-mono-num font-semibold text-neutral-700 hover:border-orange-500 hover:text-orange-600 flex items-center gap-1 shadow-xs cursor-pointer"
                title="Inject SF lane hazard"
              >
                <AlertTriangle className="w-3 h-3" />
                HAZARD
              </button>
            </div>
            <div className="absolute bottom-3 right-3 z-20 flex items-end gap-1.5">
              <CabinMusicPill zeroDistraction />
              <LiveVoiceWidget zeroDistraction />
            </div>
          </>
        ) : (
          <div
            data-swipe-ignore="true"
            className="absolute bottom-3.5 left-3.5 right-3.5 z-20 flex flex-col gap-2"
          >
            <div className="flex items-end justify-end gap-1.5">
              <CabinMusicPill />
              {carUnlocked && <LiveVoiceWidget />}
            </div>

            {!carUnlocked ? (
              <div className="bg-white/95 backdrop-blur-xs border border-neutral-300 rounded-2xl p-3.5 shadow-md flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-neutral-700" />
                    <span className="font-mono-num text-[11px] font-bold tracking-[0.12em] text-neutral-900">
                      ACCESS KEYPAD
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5" aria-label="PIN progress">
                    {[0, 1, 2].map((idx) => (
                      <span
                        key={idx}
                        className={`w-2.5 h-2.5 rounded-full border ${
                          idx < pinInput.length
                            ? 'bg-neutral-900 border-neutral-900'
                            : 'bg-neutral-100 border-neutral-300'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                {pinError && (
                  <div className="text-[10px] font-mono-num font-bold text-red-600 text-center">
                    {pinError}
                  </div>
                )}

                <div className="grid grid-cols-3 gap-1.5">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                    <button
                      key={digit}
                      type="button"
                      onClick={() => handleDigitPress(digit)}
                      aria-label={`Digit ${digit}`}
                      className="h-9 rounded-lg border border-neutral-300 bg-neutral-50 hover:bg-neutral-100 active:bg-neutral-200 font-mono-num text-sm font-semibold text-neutral-900 transition-colors cursor-pointer"
                    >
                      {digit}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={handleClearPin}
                    aria-label="Clear PIN"
                    className="h-9 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-100 font-mono-num text-[10px] font-bold tracking-wider text-neutral-500 transition-colors cursor-pointer"
                  >
                    CLR
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDigitPress('0')}
                    aria-label="Digit 0"
                    className="h-9 rounded-lg border border-neutral-300 bg-neutral-50 hover:bg-neutral-100 active:bg-neutral-200 font-mono-num text-sm font-semibold text-neutral-900 transition-colors cursor-pointer"
                  >
                    0
                  </button>
                  <button
                    type="button"
                    onClick={handleBackspace}
                    aria-label="Backspace PIN"
                    className="h-9 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-100 flex items-center justify-center text-neutral-600 transition-colors cursor-pointer"
                  >
                    <Delete className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : !routeLocked ? (
              <div className="bg-white/95 backdrop-blur-xs border border-neutral-300 rounded-2xl p-3.5 shadow-md flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Unlock className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="font-mono-num text-[10px] font-bold tracking-[0.12em] text-neutral-900">
                      LOCK ROUTE ADDRESSES
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={lockCar}
                    className="font-mono-num text-[9px] font-bold text-neutral-500 hover:text-neutral-900 cursor-pointer"
                  >
                    LOCK CAR
                  </button>
                </div>

                <label className="flex flex-col gap-0.5">
                  <span className="font-mono-num text-[9px] font-bold tracking-wider text-neutral-500">
                    BEGINNING ADDRESS
                  </span>
                  <input
                    type="text"
                    value={originDraft}
                    onChange={(e) => setOriginDraft(e.target.value)}
                    aria-label="Beginning address"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-300 bg-white font-mono-num text-[11px] text-neutral-900 focus:outline-none focus:border-neutral-700"
                  />
                </label>

                <label className="flex flex-col gap-0.5">
                  <span className="font-mono-num text-[9px] font-bold tracking-wider text-neutral-500">
                    DESTINATION ADDRESS
                  </span>
                  <input
                    type="text"
                    value={destDraft}
                    onChange={(e) => setDestDraft(e.target.value)}
                    aria-label="Destination address"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-300 bg-white font-mono-num text-[11px] text-neutral-900 focus:outline-none focus:border-neutral-700"
                  />
                </label>

                <ActionButton
                  size="sm"
                  variant="primary"
                  fullWidth
                  disabled={!originDraft.trim() || !destDraft.trim()}
                  onClick={() => lockRouteAddresses(originDraft, destDraft)}
                >
                  <Lock className="w-3.5 h-3.5" />
                  LOCK IN ADDRESSES
                </ActionButton>
              </div>
            ) : (
              <div className="bg-white/95 backdrop-blur-xs border border-neutral-300 rounded-xl px-3.5 py-2.5 shadow-sm flex flex-col gap-2">
                <div className="flex items-start justify-between gap-2 text-[10px] font-mono-num text-neutral-700">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold text-neutral-900">
                      FROM: {originAddress}
                    </div>
                    <div className="truncate text-neutral-600 mt-0.5">
                      TO: {destinationAddress}
                    </div>
                  </div>
                  {simStatus === 'READY' && (
                    <button
                      type="button"
                      onClick={unlockRouteAddresses}
                      className="shrink-0 font-bold text-neutral-500 hover:text-neutral-900 cursor-pointer"
                    >
                      EDIT
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  {simStatus === 'PAUSED' ? (
                    <ActionButton size="sm" variant="primary" fullWidth onClick={resumeSimulation}>
                      <Play className="w-3.5 h-3.5" />
                      RESUME DRIVE
                    </ActionButton>
                  ) : (
                    <ActionButton size="sm" variant="primary" fullWidth onClick={startSimulation}>
                      <Play className="w-3.5 h-3.5" />
                      START DRIVE
                    </ActionButton>
                  )}
                  {simStatus !== 'READY' ? (
                    <ActionButton size="sm" variant="ghost" onClick={stopSimulation}>
                      <RotateCcw className="w-3.5 h-3.5" />
                    </ActionButton>
                  ) : (
                    <ActionButton
                      size="sm"
                      variant="ghost"
                      onClick={lockCar}
                      title="Lock vehicle keypad"
                    >
                      <Lock className="w-3.5 h-3.5" />
                    </ActionButton>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* CENTER VERTICAL LINE: Private Blockchain Map Mile-Marker Divider */}
      <BlockchainMarkerDivider zeroDistraction={isDriving} />

      {/* RIGHT PANE: High-Contrast Minimalist Vector Cartography Google Map */}
      <div className="relative flex-1 min-w-0 h-full bg-[#dfe3ea] overflow-hidden">
        <BirdEyeMapViewport
          defaultView="BIRD_EYE"
          compactHud
          zeroDistraction={isDriving}
        />

        {!isDriving && (
          <>
            <div className="absolute top-3.5 left-3.5 z-10 w-60 bg-white/96 border border-neutral-200 rounded-xl px-3.5 py-2.5 shadow-sm pointer-events-none">
              <div className="flex items-start gap-2.5">
                <ArrowUp className="w-5 h-5 text-neutral-900 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="font-mono-num text-base font-semibold text-neutral-900 leading-tight">
                    {distToNextMi} mi
                  </div>
                  <div className="text-xs text-neutral-600 truncate mt-0.5">
                    {nextWaypoint.label}
                  </div>
                </div>
              </div>
              <div className="mt-2 pt-1.5 border-t border-neutral-100 flex items-center justify-between text-[10px] font-mono-num text-neutral-400">
                <span className="truncate">SF Rush · 25 MPH</span>
                <span className="shrink-0 ml-2">505 Beach</span>
              </div>
            </div>

            <div className="absolute bottom-3.5 left-3.5 z-10 w-60 bg-white/96 border border-neutral-200 rounded-xl px-3.5 py-2.5 shadow-sm pointer-events-none">
              <div className="flex items-baseline justify-between">
                <span className="font-mono-num text-sm font-semibold text-neutral-900">
                  {etaLabel}
                </span>
                <span className="font-mono-num text-[11px] text-neutral-500">
                  {remainingMins} min · {remainingMiles} mi
                </span>
              </div>
              <div className="text-[11px] text-neutral-500 truncate mt-0.5">
                {destinationAddress}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

/* =========================================================================
   SCREEN 17 — DRIVING VISUALIZATION (8-Camera Rig + Perception + Assist Status)
   ========================================================================= */
export const Screen17DrivingVisualization: React.FC = () => {
  const {
    cameras,
    selectedCameraId,
    setSelectedCameraId,
    toggleCameraHealth,
    restoreAllCameras,
    perception,
    museConnected,
    driverPillText,
    museCalling,
    autonomyState,
    lastDecision,
    lastSafetyValidation,
    lastDecisionLatencyMs,
    requestManualMuseDecision,
    triggerConflictNow,
    simStatus,
    startSimulation,
    vehicle,
  } = useSimulation();

  const [showOverlay, setShowOverlay] = useState(true);

  const viewportMode: ViewportCameraMode =
    selectedCameraId === 'SURROUNDINGS'
      ? { kind: 'SURROUNDINGS' }
      : { kind: 'VEHICLE_CAMERA', cameraId: selectedCameraId };

  const activeCameraSpec =
    selectedCameraId === 'SURROUNDINGS'
      ? null
      : cameras.find((c) => c.id === selectedCameraId) ?? cameras[0];

  const isSelectedOffline = activeCameraSpec?.health === 'OFFLINE';

  return (
    <div className="grid grid-cols-12 gap-4 h-full">
      {/* Main Panel: SURROUNDINGS VIEW + 8-CAMERA SELECTOR */}
      <Panel className="col-span-12 lg:col-span-8 flex flex-col min-h-0">
        <PanelHeader
          title="SURROUNDINGS VIEW"
          right={
            <>
              <ActionButton
                size="xs"
                variant={showOverlay ? 'secondary' : 'ghost'}
                onClick={() => setShowOverlay((v) => !v)}
              >
                PERCEPTION BOXES: {showOverlay ? 'ON' : 'OFF'}
              </ActionButton>
              <StatusLabel tone="caution" boxed>
                CAMERA-FIRST · NO LIDAR/RADAR
              </StatusLabel>
            </>
          }
        />

        {/* Active Camera / Surroundings 3D Viewport + Perception Bounding-Box HUD */}
        <div className="relative flex-1 min-h-0 rounded-lg overflow-hidden border border-alumni-cyan/30 bg-alumni-canvas">
          <ThreeViewportHost mode={viewportMode} />

          {isSelectedOffline && (
            <div className="absolute inset-0 bg-alumni-canvas/94 flex flex-col items-center justify-center text-center p-6 z-20">
              <ShieldAlert className="w-10 h-10 text-alumni-critical mb-2" />
              <div className="font-display text-lg font-bold text-alumni-critical">
                CAMERA FEED OFFLINE — {activeCameraSpec?.id}
              </div>
              <p className="text-xs text-alumni-text max-w-md mt-1">
                Simulated sensor dropout active on {activeCameraSpec?.label}. Safety Supervisor monitors 6/8 minimum camera quorum.
              </p>
              <ActionButton
                variant="primary"
                size="sm"
                className="mt-3"
                onClick={() => activeCameraSpec && toggleCameraHealth(activeCameraSpec.id)}
              >
                RESTORE CAMERA FEED
              </ActionButton>
            </div>
          )}

          {showOverlay && !isSelectedOffline && (
            <svg
              className="absolute inset-0 w-full h-full pointer-events-none z-10"
              viewBox="0 0 1000 562"
              preserveAspectRatio="none"
            >
              <line
                x1="360"
                y1="562"
                x2="455"
                y2="300"
                stroke={ALUMNI_COLORS.cyan}
                strokeOpacity="0.48"
                strokeWidth="2"
                strokeDasharray="8 6"
              />
              <line
                x1="640"
                y1="562"
                x2="545"
                y2="300"
                stroke={ALUMNI_COLORS.cyan}
                strokeOpacity="0.48"
                strokeWidth="2"
                strokeDasharray="8 6"
              />
              <path
                d={
                  lastDecision.maneuver === 'CHANGE_LANE_LEFT'
                    ? 'M 500 562 Q 490 420 410 315'
                    : lastDecision.maneuver === 'CHANGE_LANE_RIGHT'
                      ? 'M 500 562 Q 510 420 590 315'
                      : 'M 500 562 L 500 320'
                }
                fill="none"
                stroke={
                  lastDecision.maneuver === 'REQUEST_STOP'
                    ? ALUMNI_COLORS.critical
                    : ALUMNI_COLORS.cyan
                }
                strokeWidth="3.5"
                strokeOpacity="0.82"
              />

              {perception.visibleObjects.map((obj) => {
                if (!obj.screenBox || !obj.screenBox.visible) return null;
                const bx = (obj.screenBox.x - obj.screenBox.w / 2) * 1000;
                const by = (obj.screenBox.y - obj.screenBox.h / 2) * 562;
                const bw = obj.screenBox.w * 1000;
                const bh = obj.screenBox.h * 562;
                const stroke = getThreatHex(obj.threatLevel, obj.type);
                return (
                  <g key={obj.id}>
                    <rect
                      x={bx}
                      y={by}
                      width={bw}
                      height={bh}
                      fill={stroke}
                      fillOpacity="0.09"
                      stroke={stroke}
                      strokeWidth="2"
                    />
                    <rect
                      x={bx}
                      y={Math.max(4, by - 18)}
                      width={Math.max(118, bw)}
                      height="18"
                      fill={ALUMNI_COLORS.rail}
                      fillOpacity="0.88"
                    />
                    <text
                      x={bx + 4}
                      y={Math.max(16, by - 5)}
                      fill={stroke}
                      fontSize="11"
                      fontFamily="JetBrains Mono, monospace"
                      fontWeight="600"
                    >
                      {obj.type} · {Math.round(obj.distanceMeters)}m · {Math.round(obj.confidence * 100)}%
                    </text>
                  </g>
                );
              })}
            </svg>
          )}

          {/* Active Camera Metadata Overlay (Top-Left) */}
          <div className="absolute top-2.5 left-2.5 bg-alumni-rail/92 border border-alumni-cyan/35 rounded-lg px-2.5 py-1.5 z-10 pointer-events-none">
            <div className="font-mono-num text-[11px] font-semibold text-alumni-cyan">
              {activeCameraSpec
                ? `${activeCameraSpec.id} · ${activeCameraSpec.label.toUpperCase()}`
                : 'TACTICAL VEHICLE SURROUNDINGS VIEW'}
            </div>
            <div className="font-mono-num text-[10px] text-alumni-text-secondary">
              {activeCameraSpec
                ? `FOV ${activeCameraSpec.fovDeg}° · ${activeCameraSpec.resolution} @ ${activeCameraSpec.fps}FPS · POSE [${activeCameraSpec.position.join(', ')}]`
                : `OBJECTS: ${perception.visibleObjects.length} · LANE CONF ${Math.round(perception.laneConfidence * 100)}% · ${perception.roadCondition}`}
            </div>
          </div>

          {/* Current Maneuver & Hazards Banner (Top-Right) */}
          <div className="absolute top-2.5 right-2.5 bg-alumni-rail/92 border border-alumni-cyan/35 rounded-lg px-2.5 py-1.5 text-right z-10 pointer-events-none">
            <div className="font-display text-xs font-bold text-alumni-cyan">
              {lastDecision.maneuver.replaceAll('_', ' ')} ({Math.round(vehicle.speedMph)} MPH)
            </div>
            <div className="font-mono-num text-[10px] text-alumni-text">
              LEFT LANE: {perception.leftLaneClear ? 'CLEAR' : 'OCCUPIED'} · RIGHT:{' '}
              {perception.rightLaneClear ? 'CLEAR' : 'OCCUPIED'}
            </div>
            {perception.trafficSignalState !== 'NONE' && (
              <div className="font-mono-num text-[10px] text-alumni-caution-soft">
                SIGNAL: {perception.trafficSignalState} ({Math.round(perception.distanceToSignalMeters ?? 0)}m)
              </div>
            )}
          </div>

          {perception.hazards.length > 0 && (
            <div className="absolute bottom-2.5 left-2.5 right-2.5 bg-alumni-caution-bg/95 border border-alumni-caution rounded px-3 py-1.5 text-[11px] font-mono-num text-alumni-caution-soft z-10">
              DETECTED HAZARDS: {perception.hazards.join('  |  ')}
            </div>
          )}
        </div>

        {/* Eight-Camera Consumer Vehicle Selector Strip */}
        <div className="mt-2.5 shrink-0">
          <div className="flex items-center justify-between text-[10px] font-mono-num text-alumni-text-muted mb-1.5">
            <span>EIGHT-CAMERA SELECTOR (CLICK TO INSPECT · FAULT TO INJECT DROPOUT)</span>
            <button
              type="button"
              onClick={restoreAllCameras}
              className="text-alumni-cyan hover:underline cursor-pointer"
            >
              RESTORE ALL 8
            </button>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedCameraId('SURROUNDINGS')}
              className={`px-2 py-1.5 rounded border text-left transition-colors cursor-pointer ${
                selectedCameraId === 'SURROUNDINGS'
                  ? 'bg-alumni-cyan text-alumni-cyan-ink border-alumni-cyan'
                  : 'bg-alumni-surface-elevated text-alumni-text border-alumni-cyan/25 hover:border-alumni-cyan'
              }`}
            >
              <div className="font-display text-[10px] font-bold leading-tight">3D SURR</div>
              <div
                className={`font-mono-num text-[9px] ${
                  selectedCameraId === 'SURROUNDINGS'
                    ? 'text-alumni-cyan-ink'
                    : 'text-alumni-text-muted'
                }`}
              >
                TACTICAL
              </div>
            </button>

            {cameras.map((cam) => {
              const active = selectedCameraId === cam.id;
              const healthColor =
                cam.health === 'HEALTHY'
                  ? active
                    ? 'text-alumni-cyan-ink'
                    : 'text-alumni-nominal'
                  : cam.health === 'DEGRADED'
                    ? 'text-alumni-caution'
                    : 'text-alumni-critical';
              return (
                <div
                  key={cam.id}
                  className={`rounded border flex flex-col justify-between p-1.5 transition-colors ${
                    active
                      ? 'bg-alumni-cyan text-alumni-cyan-ink border-alumni-cyan'
                      : 'bg-alumni-surface-elevated text-alumni-text border-alumni-cyan/25 hover:border-alumni-cyan/70'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedCameraId(cam.id)}
                    className="text-left w-full cursor-pointer"
                    title={`${cam.id}: ${cam.label} (${cam.fovDeg}° FOV)`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-display text-[10px] font-bold leading-none">
                        {cam.index}·{cam.shortCode}
                      </span>
                      <span className={`font-mono-num text-[8px] font-bold ${healthColor}`}>
                        {cam.health === 'HEALTHY' ? 'OK' : cam.health === 'DEGRADED' ? 'DEG' : 'OFF'}
                      </span>
                    </div>
                    <div
                      className={`text-[9px] truncate mt-0.5 ${
                        active ? 'text-alumni-cyan-ink/85' : 'text-alumni-text-muted'
                      }`}
                    >
                      {cam.fovDeg}°
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleCameraHealth(cam.id)}
                    className={`mt-1 text-[8px] font-mono-num text-center rounded py-0.5 border cursor-pointer ${
                      active
                        ? 'border-alumni-cyan-ink/30 text-alumni-cyan-ink hover:bg-alumni-cyan-ink/10'
                        : 'border-alumni-cyan/20 text-alumni-text-muted hover:text-alumni-caution'
                    }`}
                    title="Cycle camera health (HEALTHY → DEGRADED → OFFLINE)"
                  >
                    FAULT
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </Panel>

      {/* Right Panel: ASSIST STATUS */}
      <Panel
        as="aside"
        className="col-span-12 lg:col-span-4 flex flex-col justify-between min-h-0 overflow-y-auto alumni-scroll"
      >
        <div>
          <PanelHeader
            title="ASSIST STATUS"
            right={<StatusLabel tone="caution">SIMULATION ONLY</StatusLabel>}
          />

          <MetricRow
            compact
            label="Muse Ember"
            value={driverPillText}
            tone={museConnected ? 'nominal' : 'caution'}
          />
          <MetricRow
            compact
            label="Simulated Autonomy"
            value={autonomyState === 'DISENGAGED' ? 'INACTIVE' : `ACTIVE (${autonomyState})`}
            tone={autonomyState === 'DISENGAGED' ? 'muted' : 'cyan'}
          />
          <MetricRow
            compact
            label="Current Driving Action"
            value={lastDecision.maneuver.replaceAll('_', ' ')}
            tone="cyan"
          />
          <MetricRow
            compact
            label="Safety Supervisor State"
            value={lastSafetyValidation.supervisorState.replaceAll('_', ' ')}
            tone={
              lastSafetyValidation.supervisorState === 'NOMINAL'
                ? 'nominal'
                : lastSafetyValidation.supervisorState === 'SAFE_STOP_ENGAGED'
                  ? 'critical'
                  : 'caution'
            }
          />
          <MetricRow
            compact
            label="Camera Health"
            value={`${perception.healthyCameraCount} / ${perception.totalCameraCount} HEALTHY`}
            tone={perception.healthyCameraCount >= 6 ? 'nominal' : 'critical'}
          />
          <MetricRow
            compact
            label="Decision Latency"
            value={museCalling ? 'QUERYING MUSE…' : `${lastDecisionLatencyMs} ms`}
          />

          {/* Safety Supervisor Invariants */}
          <div className="mt-3 pt-2.5 border-t border-alumni-cyan/18">
            <div className="text-[10px] font-mono-num tracking-wider text-alumni-text-muted mb-1.5">
              SAFETY SUPERVISOR CHECKS
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono-num">
              {[
                ['FRESHNESS', lastSafetyValidation.checks.freshnessOk],
                ['CAM QUORUM', lastSafetyValidation.checks.cameraQuorumOk],
                ['ROAD MEMORY', lastSafetyValidation.checks.roadMemoryVerified],
                ['TTC GUARD', lastSafetyValidation.checks.ttcSafe],
                ['LANE CLEAR', lastSafetyValidation.checks.laneClearanceOk],
                ['SPEED BOUND', lastSafetyValidation.checks.speedWithinLimit],
              ].map(([name, ok]) => (
                <div
                  key={String(name)}
                  className={`flex items-center justify-between px-2 py-1 rounded border ${
                    ok
                      ? 'border-alumni-nominal/30 bg-alumni-nominal-bg text-alumni-nominal-soft'
                      : 'border-alumni-critical/50 bg-alumni-critical-bg text-alumni-critical-soft'
                  }`}
                >
                  <span>{String(name)}</span>
                  <span>{ok ? 'PASS' : 'FAIL'}</span>
                </div>
              ))}
            </div>
          </div>

          <CalloutBox
            title={`MUSE RATIONALE (${lastDecision.source.toUpperCase()})`}
            className="mt-3 text-alumni-text-strong"
          >
            {lastDecision.rationale}
          </CalloutBox>
        </div>

        {/* Operator Actions */}
        <div className="mt-3 flex flex-col gap-1.5">
          {simStatus !== 'RUNNING' && (
            <ActionButton variant="primary" size="md" fullWidth onClick={startSimulation}>
              START / RESUME SIMULATION
            </ActionButton>
          )}
          <div className="grid grid-cols-2 gap-1.5">
            <ActionButton
              variant="secondary"
              size="md"
              disabled={museCalling}
              onClick={() => void requestManualMuseDecision('Operator visual inspection query')}
            >
              <Zap className="w-3.5 h-3.5" />
              QUERY MUSE
            </ActionButton>
            <ActionButton variant="caution" size="md" onClick={triggerConflictNow}>
              <AlertTriangle className="w-3.5 h-3.5" />
              LANE HAZARD
            </ActionButton>
          </div>
        </div>
      </Panel>
    </div>
  );
};

/* =========================================================================
   SCREEN 18 — ROUTE / NAVIGATION
   ========================================================================= */
export const Screen18Navigation: React.FC = () => {
  const {
    originAddress,
    destinationAddress,
    scenarioDef,
    currentCorridorZone,
    simStatus,
    startSimulation,
    pauseSimulation,
    resumeSimulation,
    finishSimulation,
    stopSimulation,
    vehicle,
    totalRouteMeters,
    liveRouteMeta,
    perception,
    conflictActive,
    roadMemoryRecord,
    roadLedger,
    verifyRoadMemoryNow,
    lastDecision,
    requestManualMuseDecision,
    setActiveScreen,
  } = useSimulation();

  const [routeViewMode, setRouteViewMode] = useState<'BIRD_EYE_MAP' | 'THREE_SIM'>('BIRD_EYE_MAP');

  const progressFraction = Math.max(0, Math.min(1, vehicle.distanceTraveledMeters / Math.max(1, totalRouteMeters)));
  const progressPct = Math.round(progressFraction * 100);
  const remainingMiles = Math.max(0, totalRouteMeters / 1609.344 - vehicle.distanceTraveledMiles).toFixed(2);
  const remainingDurationMs =
    liveRouteMeta && liveRouteMeta.durationMillis > 0
      ? liveRouteMeta.durationMillis * (1 - progressFraction)
      : 0;
  const routeDurationMins =
    liveRouteMeta && liveRouteMeta.durationMillis > 0
      ? Math.max(0, Math.round(remainingDurationMs / 60000))
      : null;

  // Trip Summary calculations derived once Google Maps Routes API computes the route
  const etaFormatted = liveRouteMeta
    ? new Date(Date.now() + remainingDurationMs).toLocaleTimeString([], {
        hour: 'numeric',
        minute: '2-digit',
      })
    : null;

  const driveModeKwhPerMi =
    vehicle.driveMode === 'ECO' ? 0.25 : vehicle.driveMode === 'SPORT' ? 0.34 : 0.29;
  const totalMilesNum = totalRouteMeters / 1609.344;
  const estBatteryKwh = totalMilesNum * driveModeKwhPerMi;
  const estBatteryPct = Math.max(0.1, (estBatteryKwh / 68) * 100); // 68 kWh virtual Prelude pack
  const projectedRangeAfterMi = Math.max(0, Math.round(vehicle.rangeMiles - Number(remainingMiles)));
  const projectedBatteryAfterPct = Math.max(1, Math.round(vehicle.batteryPct - estBatteryPct));
  const formattedRoadCondition = perception.roadCondition.replaceAll('_', ' ');
  const roadHazardSummary = conflictActive
    ? scenarioDef.conflictName
    : perception.hazards.length > 0
      ? perception.hazards[0]
      : `Clear · ${currentCorridorZone.speedLimitMph} MPH zone`;

  return (
    <div className="grid grid-cols-12 gap-4 h-full">
      {/* Left 7 Cols: 3D ROUTE VIEW + Post-Calculation TRIP SUMMARY + Google Maps Grounding */}
      <div className="col-span-12 lg:col-span-7 flex flex-col gap-3.5 min-h-0 overflow-y-auto alumni-scroll pr-0.5">
        <Panel className="flex-1 min-h-[290px] flex flex-col">
          <PanelHeader
            title="3D ROUTE VIEW"
            right={
              <>
                <ActionButton
                  size="xs"
                  active={routeViewMode === 'BIRD_EYE_MAP'}
                  onClick={() => setRouteViewMode('BIRD_EYE_MAP')}
                >
                  <MapIcon className="w-3 h-3" />
                  BIRD&apos;S EYE MAP
                </ActionButton>
                <ActionButton
                  size="xs"
                  active={routeViewMode === 'THREE_SIM'}
                  onClick={() => setRouteViewMode('THREE_SIM')}
                >
                  3D SIM
                </ActionButton>
              </>
            }
          />

          <div className="relative flex-1 min-h-0 rounded-lg overflow-hidden border border-alumni-cyan/30 bg-alumni-rail">
            {routeViewMode === 'BIRD_EYE_MAP' ? (
              <BirdEyeMapViewport
                defaultView="ROUTE_OVERVIEW"
              />
            ) : (
              <ThreeViewportHost mode={{ kind: 'ROUTE_OVERVIEW' }} />
            )}

            <div className="absolute top-3 left-3 z-10 bg-alumni-rail/92 border border-alumni-cyan/35 rounded-lg px-3 py-2 pointer-events-none">
              <div className="text-[10px] font-mono-num text-alumni-text-muted">DESTINATION</div>
              <div className="font-display text-sm font-bold text-alumni-cyan">
                {destinationAddress}
              </div>
              <div className="text-[11px] font-mono-num text-alumni-text">
                {remainingMiles} MI REMAINING · {progressPct}% COMPLETE
                {routeDurationMins ? ` · ~${routeDurationMins} MIN` : ''}
              </div>
            </div>

            <div className="absolute bottom-3 left-3 right-3 z-10 bg-alumni-rail/94 border border-alumni-cyan/30 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {simStatus === 'READY' || simStatus === 'FINISHED' || simStatus === 'SAFE_STOPPED' ? (
                  <ActionButton variant="primary" size="sm" onClick={startSimulation}>
                    <Play className="w-3.5 h-3.5" />
                    START
                  </ActionButton>
                ) : simStatus === 'RUNNING' ? (
                  <ActionButton variant="secondary" size="sm" onClick={pauseSimulation}>
                    <Pause className="w-3.5 h-3.5" />
                    PAUSE
                  </ActionButton>
                ) : (
                  <ActionButton variant="primary" size="sm" onClick={resumeSimulation}>
                    <Play className="w-3.5 h-3.5" />
                    RESUME
                  </ActionButton>
                )}

                <ActionButton variant="ghost" size="sm" onClick={finishSimulation}>
                  FINISH
                </ActionButton>
                <ActionButton variant="ghost" size="sm" onClick={stopSimulation}>
                  <RotateCcw className="w-3 h-3" />
                  RESET
                </ActionButton>
              </div>

              <ActionButton
                variant="secondary"
                size="xs"
                onClick={() => void requestManualMuseDecision('Navigation route-goal context sync')}
              >
                SYNC ROUTE TO MUSE
              </ActionButton>
            </div>
          </div>
        </Panel>

        {/* TRIP SUMMARY Panel — populates once Google Maps route calculation completes */}
        {liveRouteMeta && (
          <Panel className="shrink-0">
            <PanelHeader
              title="TRIP SUMMARY"
              right={
                <StatusLabel tone={conflictActive ? 'caution' : 'nominal'}>
                  {conflictActive ? 'ADVISORY ACTIVE' : 'ROUTE CALCULATED'}
                </StatusLabel>
              }
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <SubCard className="p-2.5">
                <div className="flex items-center gap-1.5 text-[10px] font-mono-num text-alumni-text-muted">
                  <Clock className="w-3.5 h-3.5 text-alumni-cyan shrink-0" />
                  <span>ESTIMATED ARRIVAL</span>
                </div>
                <div className="font-display text-lg font-bold text-alumni-cyan font-mono-num mt-1 leading-tight">
                  {etaFormatted}
                </div>
                <div className="text-[10px] font-mono-num text-alumni-text-secondary mt-0.5 truncate">
                  {routeDurationMins ?? 1} MIN · {remainingMiles} MI LEFT
                  {liveRouteMeta.staticDurationMillis &&
                  liveRouteMeta.durationMillis > liveRouteMeta.staticDurationMillis + 60_000
                    ? ` (+${Math.round((liveRouteMeta.durationMillis - liveRouteMeta.staticDurationMillis) / 60000)}m traffic)`
                    : ' · Live traffic'}
                </div>
              </SubCard>

              <SubCard className="p-2.5">
                <div className="flex items-center gap-1.5 text-[10px] font-mono-num text-alumni-text-muted">
                  <BatteryCharging className="w-3.5 h-3.5 text-alumni-nominal shrink-0" />
                  <span>BATTERY CONSUMPTION</span>
                </div>
                <div className="font-display text-lg font-bold text-alumni-nominal font-mono-num mt-1 leading-tight">
                  {estBatteryKwh.toFixed(2)} kWh
                </div>
                <div className="text-[10px] font-mono-num text-alumni-text-secondary mt-0.5 truncate">
                  ~{estBatteryPct.toFixed(1)}% USE · {projectedBatteryAfterPct}% ({projectedRangeAfterMi} MI) LEFT
                </div>
              </SubCard>

              <SubCard className="p-2.5">
                <div className="flex items-center gap-1.5 text-[10px] font-mono-num text-alumni-text-muted">
                  <CloudSun
                    className={`w-3.5 h-3.5 shrink-0 ${
                      conflictActive ? 'text-alumni-caution' : 'text-alumni-cyan'
                    }`}
                  />
                  <span>ROAD CONDITIONS</span>
                </div>
                <div
                  className={`font-display text-sm font-bold mt-1 leading-tight truncate ${
                    conflictActive ? 'text-alumni-caution' : 'text-alumni-text-strong'
                  }`}
                >
                  {formattedRoadCondition}
                </div>
                <div className="text-[10px] font-mono-num text-alumni-text-secondary mt-1 truncate">
                  {roadHazardSummary}
                </div>
              </SubCard>
            </div>
          </Panel>
        )}

        {/* LIVE PLACES & CORRIDOR INTEL — Gemini 4 Hydrogen + Google Maps Grounding */}
        <MapsGroundingPanel />
      </div>

      {/* Right 5 Cols: Stacked ROUTE + GUIDANCE Panels */}
      <div className="col-span-12 lg:col-span-5 flex flex-col gap-3.5 min-h-0">
        <Panel className="flex flex-col shrink-0">
          <PanelHeader
            title="ROUTE"
            right={
              <StatusLabel tone={roadMemoryRecord.verified ? 'nominal' : 'critical'}>
                {roadMemoryRecord.verified ? 'MANIFEST VERIFIED' : 'CHECK FAILED'}
              </StatusLabel>
            }
          />

          <div className="mb-2.5 p-2.5 rounded-lg border border-alumni-cyan/40 bg-alumni-cyan/8 text-left">
            <div className="font-display text-xs font-bold text-alumni-cyan">
              1455 MARKET ST → 505 BEACH ST STE 110, SAN FRANCISCO
            </div>
            <div className="text-[10px] text-alumni-text-secondary mt-0.5">
              SF Rush Hour · 25 MPH · Private Blockchain Map Verified Corridor
            </div>
          </div>

          <MetricRow compact label="Origin" value={originAddress} />
          <MetricRow compact label="Destination" value={destinationAddress} tone="cyan" />
          <MetricRow
            compact
            label="Distance & Progress"
            value={`${Math.round(vehicle.distanceTraveledMeters)}m / ${Math.round(totalRouteMeters)}m (${progressPct}%)`}
          />
          {liveRouteMeta && (
            <MetricRow
              compact
              label="Google Routes API"
              value={`${(liveRouteMeta.distanceMeters / 1609.34).toFixed(2)} mi · ${routeDurationMins ?? 1} min (${liveRouteMeta.pointCount} pts)`}
              tone="nominal"
            />
          )}
          <MetricRow
            compact
            label="Road-Memory Hash"
            value={`${roadMemoryRecord.contentHash.slice(0, 22)}…`}
            tone="nominal"
          />

          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="text-[10px] font-mono-num text-alumni-text-muted">
              LOCAL LEDGER: {roadLedger.length} VERIFIED ENTRIES
            </span>
            <div className="flex items-center gap-1.5">
              <ActionButton size="xs" variant="secondary" onClick={verifyRoadMemoryNow}>
                <ShieldCheck className="w-3 h-3" />
                RE-VERIFY
              </ActionButton>
              <ActionButton size="xs" variant="ghost" onClick={() => setActiveScreen(14)}>
                INSPECT TRACE
              </ActionButton>
            </div>
          </div>
        </Panel>

        <Panel className="flex-1 flex flex-col min-h-0">
          <PanelHeader
            title="GUIDANCE"
            right={
              <StatusLabel tone="cyan">
                ACTIVE: {lastDecision.maneuver.replaceAll('_', ' ')}
              </StatusLabel>
            }
          />
          <div className="flex-1 overflow-y-auto alumni-scroll space-y-1.5 pr-1">
            {roadMemoryRecord.waypoints.map((wp) => {
              const passed = vehicle.distanceTraveledMeters >= wp.zMeters;
              const distAhead = Math.max(0, Math.round(wp.zMeters - vehicle.distanceTraveledMeters));
              const isNext =
                !passed &&
                roadMemoryRecord.waypoints.find((w) => vehicle.distanceTraveledMeters < w.zMeters)?.id === wp.id;

              return (
                <div
                  key={wp.id}
                  className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-xs ${
                    isNext
                      ? 'bg-alumni-cyan/12 border-alumni-cyan/65 text-alumni-text-strong'
                      : passed
                        ? 'bg-alumni-surface border-alumni-cyan/14 text-alumni-text-dim'
                        : 'bg-alumni-surface-elevated border-alumni-cyan/22 text-alumni-text'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {passed ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-alumni-nominal shrink-0" />
                    ) : (
                      <MapPin
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isNext ? 'text-alumni-cyan' : 'text-alumni-text-muted'
                        }`}
                      />
                    )}
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{wp.label}</div>
                      <div className="font-mono-num text-[10px] opacity-80">
                        {wp.expectedManeuver.replaceAll('_', ' ')}
                      </div>
                    </div>
                  </div>
                  <div className="font-mono-num text-[11px] shrink-0">
                    {passed ? 'DONE' : `${distAhead}m`}
                  </div>
                </div>
              );
            })}
          </div>
        </Panel>
      </div>
    </div>
  );
};

/* =========================================================================
   SCREEN 19 — PARKING (Surround View + Directional Cameras + Proximity)
   ========================================================================= */
export const Screen19Parking: React.FC<{
  parkingView: '360' | 'FRONT' | 'REAR' | 'LEFT' | 'RIGHT';
  setParkingView: (v: '360' | 'FRONT' | 'REAR' | 'LEFT' | 'RIGHT') => void;
}> = ({ parkingView, setParkingView }) => {
  const { perception, cameras, vehicle, lastSafetyValidation } = useSimulation();

  const camMap: Record<'FRONT' | 'REAR' | 'LEFT' | 'RIGHT', CameraId> = {
    FRONT: 'CAM_01_FRONT_LONG',
    REAR: 'CAM_08_REAR_CENTER',
    LEFT: 'CAM_04_LEFT_SIDE',
    RIGHT: 'CAM_05_RIGHT_SIDE',
  };

  const mode: ViewportCameraMode =
    parkingView === '360'
      ? { kind: 'PARKING_360' }
      : { kind: 'PARKING_CAMERA', cameraId: camMap[parkingView] };

  const activeCam = parkingView === '360' ? null : cameras.find((c) => c.id === camMap[parkingView]);
  const prox = perception.proximity;

  return (
    <div className="grid grid-cols-12 gap-4 h-full">
      <Panel className="col-span-12 lg:col-span-8 flex flex-col min-h-0">
        <PanelHeader
          title="SURROUND VIEW"
          right={
            <>
              {(['360', 'FRONT', 'REAR', 'LEFT', 'RIGHT'] as const).map((v) => (
                <ActionButton
                  key={v}
                  size="xs"
                  active={parkingView === v}
                  onClick={() => setParkingView(v)}
                >
                  {v === '360' ? '360° TOP' : v}
                </ActionButton>
              ))}
            </>
          }
        />

        <div className="relative flex-1 min-h-0 rounded-lg overflow-hidden border border-alumni-cyan/30 bg-alumni-rail">
          <ThreeViewportHost mode={mode} />

          {parkingView === '360' && (
            <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 800 450">
              <ellipse
                cx="400"
                cy="225"
                rx="92"
                ry="145"
                fill="none"
                stroke={ALUMNI_COLORS.cyan}
                strokeOpacity="0.28"
                strokeDasharray="6 6"
              />
              <ellipse
                cx="400"
                cy="225"
                rx="145"
                ry="200"
                fill="none"
                stroke={ALUMNI_COLORS.cyan}
                strokeOpacity="0.16"
              />
              <path d="M 340 85 Q 400 58 460 85" fill="none" stroke={getProximityHex(prox.frontFt)} strokeWidth="4" />
              <path d="M 340 365 Q 400 392 460 365" fill="none" stroke={getProximityHex(prox.rearFt)} strokeWidth="4" />
              <path d="M 305 160 Q 275 225 305 290" fill="none" stroke={getProximityHex(prox.leftFt)} strokeWidth="4" />
              <path d="M 495 160 Q 525 225 495 290" fill="none" stroke={getProximityHex(prox.rightFt)} strokeWidth="4" />

              <text x="400" y="50" textAnchor="middle" fill={getProximityHex(prox.frontFt)} fontSize="13" fontFamily="JetBrains Mono" fontWeight="700">
                FRONT {prox.frontFt} FT
              </text>
              <text x="400" y="412" textAnchor="middle" fill={getProximityHex(prox.rearFt)} fontSize="13" fontFamily="JetBrains Mono" fontWeight="700">
                REAR {prox.rearFt} FT
              </text>
              <text x="230" y="229" textAnchor="end" fill={getProximityHex(prox.leftFt)} fontSize="13" fontFamily="JetBrains Mono" fontWeight="700">
                L {prox.leftFt} FT
              </text>
              <text x="570" y="229" textAnchor="start" fill={getProximityHex(prox.rightFt)} fontSize="13" fontFamily="JetBrains Mono" fontWeight="700">
                R {prox.rightFt} FT
              </text>
            </svg>
          )}

          <div className="absolute top-3 left-3 bg-alumni-rail/92 border border-alumni-cyan/35 rounded-lg px-3 py-1.5 pointer-events-none">
            <div className="font-mono-num text-[11px] font-semibold text-alumni-cyan">
              {activeCam ? `${activeCam.id} · ${activeCam.label.toUpperCase()}` : 'SYNTHESIZED 360° SURROUND VIEW'}
            </div>
            <div className="font-mono-num text-[10px] text-alumni-text-secondary">
              {activeCam
                ? `FOV ${activeCam.fovDeg}° · ${activeCam.resolution} · HEALTH ${activeCam.health}`
                : 'STITCHED FROM FRONT, REAR, LEFT & RIGHT VIRTUAL CAMERAS'}
            </div>
          </div>
        </div>
      </Panel>

      <Panel
        as="aside"
        className="col-span-12 lg:col-span-4 flex flex-col justify-between min-h-0 overflow-y-auto alumni-scroll"
      >
        <div>
          <PanelHeader title="PARKING ASSIST" />

          <MetricRow
            compact
            label="Parking Assist Status"
            value={vehicle.speedMph < 8 ? 'READY / ACTIVE MONITORING' : 'STANDBY (> 8 MPH)'}
            tone={vehicle.speedMph < 8 ? 'nominal' : 'cyan'}
          />
          <MetricRow
            compact
            label="Selected View"
            value={parkingView === '360' ? '360° Surround' : `${parkingView} Camera`}
            tone="cyan"
          />
          <MetricRow
            compact
            label="Nearest Obstacle Zone"
            value={prox.nearestZone}
            tone={prox.nearestZone === 'CLEAR' ? 'nominal' : 'caution'}
          />
          <MetricRow
            compact
            label="Safety Supervisor"
            value={lastSafetyValidation.supervisorState.replaceAll('_', ' ')}
          />

          <div className="mt-3 pt-2.5 border-t border-alumni-cyan/18">
            <div className="text-[10px] font-mono-num tracking-wider text-alumni-text-muted mb-2">
              VIRTUAL PROXIMITY SENSORS (CAMERA-DERIVED)
            </div>
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: 'FRONT', ft: prox.frontFt },
                { label: 'REAR', ft: prox.rearFt },
                { label: 'LEFT SIDE', ft: prox.leftFt },
                { label: 'RIGHT SIDE', ft: prox.rightFt },
              ].map((item) => (
                <SubCard key={item.label} className="p-2.5">
                  <div className="text-[10px] font-mono-num text-alumni-text-muted">{item.label}</div>
                  <div
                    className="font-display text-xl font-bold font-mono-num mt-0.5"
                    style={{ color: getProximityHex(item.ft) }}
                  >
                    {item.ft.toFixed(1)} <span className="text-xs">FT</span>
                  </div>
                </SubCard>
              ))}
            </div>
          </div>
        </div>

        <CalloutBox title="MVP SCOPE NOTE" className="mt-3">
          Demonstrates live multi-camera surround selection and virtual proximity visualization. Automated parking actuation is deferred post-December 2 milestone.
        </CalloutBox>
      </Panel>
    </div>
  );
};

/* =========================================================================
   SCREEN 20 — CABIN (Demonstrative Interactive Honda Prelude Cabin Controls)
   ========================================================================= */
export const Screen20Cabin: React.FC = () => {
  const { cabin, setCabin } = useSimulation();
  const {
    isPlaying,
    stationId,
    activeStation,
    stations,
    volume,
    togglePlay,
    pause,
    selectStation,
    nextStation,
    prevStation,
    setVolume,
  } = useCabinMusic();

  return (
    <div className="grid grid-cols-12 gap-4 h-full">
      <Panel padding="lg" className="col-span-12 md:col-span-6 flex flex-col justify-between">
        <div>
          <PanelHeader
            title="CLIMATE & SEATS"
            right={<StatusLabel tone="muted">DEMO VALUES</StatusLabel>}
          />
          <div className="grid grid-cols-2 gap-3 mt-2">
            <SubCard>
              <div className="text-[10px] font-mono-num text-alumni-text-muted">DRIVER ZONE</div>
              <div className="font-display text-3xl font-bold text-alumni-cyan font-mono-num my-1">
                {cabin.driverTempF}°F
              </div>
              <div className="grid grid-cols-2 gap-2">
                <ActionButton
                  size="xs"
                  onClick={() => setCabin((c) => ({ ...c, driverTempF: Math.max(60, c.driverTempF - 1) }))}
                >
                  −
                </ActionButton>
                <ActionButton
                  size="xs"
                  onClick={() => setCabin((c) => ({ ...c, driverTempF: Math.min(82, c.driverTempF + 1) }))}
                >
                  +
                </ActionButton>
              </div>
            </SubCard>

            <SubCard>
              <div className="text-[10px] font-mono-num text-alumni-text-muted">PASSENGER ZONE</div>
              <div className="font-display text-3xl font-bold text-alumni-cyan font-mono-num my-1">
                {cabin.passengerTempF}°F
              </div>
              <div className="grid grid-cols-2 gap-2">
                <ActionButton
                  size="xs"
                  onClick={() => setCabin((c) => ({ ...c, passengerTempF: Math.max(60, c.passengerTempF - 1) }))}
                >
                  −
                </ActionButton>
                <ActionButton
                  size="xs"
                  onClick={() => setCabin((c) => ({ ...c, passengerTempF: Math.min(82, c.passengerTempF + 1) }))}
                >
                  +
                </ActionButton>
              </div>
            </SubCard>
          </div>

          <div className="mt-4">
            <div className="text-[10px] font-mono-num text-alumni-text-muted mb-1.5">
              SEAT MEMORY PROFILE
            </div>
            <div className="grid grid-cols-1 gap-1.5">
              {(['Owner — Prelude Sport', 'Comfort Touring', 'Guest'] as const).map((prof) => (
                <button
                  key={prof}
                  type="button"
                  onClick={() => setCabin((c) => ({ ...c, seatProfile: prof }))}
                  className={`px-3 py-2 rounded-lg border text-left text-xs font-medium cursor-pointer transition-colors ${
                    cabin.seatProfile === prof
                      ? 'bg-alumni-cyan/15 border-alumni-cyan text-alumni-text-strong'
                      : 'bg-alumni-surface-elevated border-alumni-cyan/20 text-alumni-text-secondary hover:border-alumni-cyan/50'
                  }`}
                >
                  {prof}
                </button>
              ))}
            </div>
          </div>
        </div>
      </Panel>

      <Panel padding="lg" className="col-span-12 md:col-span-6 flex flex-col justify-between overflow-y-auto alumni-scroll">
        <div>
          <PanelHeader
            title="AUDIO & AMBIENT CABIN"
            right={
              <StatusLabel tone={isPlaying ? 'nominal' : 'muted'}>
                {isPlaying ? 'PLAYING' : 'PAUSED'}
              </StatusLabel>
            }
          />

          {/* Interactive Cabin Music Deck */}
          <SubCard className="p-3.5 mb-4 border-alumni-cyan/30">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 font-mono-num text-[10px] font-bold tracking-wider text-alumni-cyan">
                  <Music className="w-3.5 h-3.5 shrink-0" />
                  <span>ALUMNI SPATIAL AUDIO</span>
                </div>
                <div className="text-sm font-semibold text-alumni-text-strong truncate mt-0.5">
                  {activeStation.name}
                </div>
                <div className="text-[11px] text-alumni-text-secondary truncate">
                  {activeStation.subtitle} · {activeStation.bpm} BPM
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={prevStation}
                  aria-label="Previous station"
                  className="w-8 h-8 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-100 flex items-center justify-center text-neutral-700 cursor-pointer"
                >
                  <SkipBack className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={isPlaying ? 'Pause music' : 'Play music'}
                  className={`h-8 px-3 rounded-lg font-mono-num text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                    isPlaying
                      ? 'bg-neutral-900 text-white hover:bg-neutral-800'
                      : 'bg-alumni-cyan text-white hover:opacity-90'
                  }`}
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {isPlaying ? 'PAUSE' : 'PLAY'}
                </button>
                <button
                  type="button"
                  onClick={nextStation}
                  aria-label="Next station"
                  className="w-8 h-8 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-100 flex items-center justify-center text-neutral-700 cursor-pointer"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Volume slider */}
            <div className="mt-3 pt-2.5 border-t border-neutral-200/80 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setVolume(volume > 0 ? 0 : 0.55)}
                aria-label={volume === 0 ? 'Unmute volume' : 'Mute volume'}
                className="text-neutral-600 hover:text-neutral-900 cursor-pointer"
              >
                {volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(volume * 100)}
                onChange={(e) => setVolume(Number(e.target.value) / 100)}
                aria-label="Cabin music volume"
                className="flex-1 accent-neutral-900 cursor-pointer"
              />
              <span className="font-mono-num text-[10px] font-semibold text-neutral-600 w-9 text-right">
                {Math.round(volume * 100)}%
              </span>
            </div>
          </SubCard>

          <div className="mb-4">
            <div className="text-[10px] font-mono-num text-alumni-text-muted mb-1.5">
              SAN FRANCISCO CRUISING STATIONS
            </div>
            <div className="grid grid-cols-1 gap-1.5">
              {stations.map((st) => {
                const selected = stationId === st.id && cabin.audioSource !== 'Muted';
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => selectStation(st.id, true)}
                    className={`px-3 py-2 rounded-lg border text-left text-xs font-medium cursor-pointer transition-colors flex items-center justify-between gap-2 ${
                      selected
                        ? 'bg-alumni-cyan/15 border-alumni-cyan text-alumni-text-strong'
                        : 'bg-alumni-surface-elevated border-alumni-cyan/20 text-alumni-text-secondary hover:border-alumni-cyan/50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{st.name}</div>
                      <div className="text-[10px] opacity-75 truncate">{st.subtitle}</div>
                    </div>
                    <span className="font-mono-num text-[10px] shrink-0">
                      {selected && isPlaying ? 'LIVE' : `${st.bpm} BPM`}
                    </span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  pause();
                  setCabin((c) => ({ ...c, audioSource: 'Muted' }));
                }}
                className={`px-3 py-2 rounded-lg border text-left text-xs font-medium cursor-pointer transition-colors ${
                  cabin.audioSource === 'Muted'
                    ? 'bg-alumni-cyan/15 border-alumni-cyan text-alumni-text-strong'
                    : 'bg-alumni-surface-elevated border-alumni-cyan/20 text-alumni-text-secondary hover:border-alumni-cyan/50'
                }`}
              >
                Muted
              </button>
            </div>
          </div>

          <div>
            <div className="text-[10px] font-mono-num text-alumni-text-muted mb-1.5">
              CABIN ILLUMINATION
            </div>
            <div className="grid grid-cols-1 gap-1.5">
              {(['Cyan Pulse (Static)', 'Midnight Stealth', 'Amber Horizon'] as const).map((theme) => (
                <button
                  key={theme}
                  type="button"
                  onClick={() => setCabin((c) => ({ ...c, ambientTheme: theme }))}
                  className={`px-3 py-2 rounded-lg border text-left text-xs font-medium cursor-pointer transition-colors ${
                    cabin.ambientTheme === theme
                      ? 'bg-alumni-cyan/15 border-alumni-cyan text-alumni-text-strong'
                      : 'bg-alumni-surface-elevated border-alumni-cyan/20 text-alumni-text-secondary hover:border-alumni-cyan/50'
                  }`}
                >
                  {theme}
                </button>
              ))}
            </div>
          </div>
        </div>

        <CalloutBox className="mt-3">
          Built-in Web Audio spatial cabin synthesizer keeps playing continuously across Drive, Visualizer, Route, and Cabin screens.
        </CalloutBox>
      </Panel>
    </div>
  );
};

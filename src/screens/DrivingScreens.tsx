import React, { useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Cpu,
  MapPin,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Square,
  Zap,
} from 'lucide-react';
import { useSimulation } from '../context/SimulationContext';
import { ThreeViewportHost } from '../components/ThreeViewportHost';
import type { CameraId } from '../../packages/cameras';
import type { DriveMode } from '../../packages/vehicle-adapter';
import type { ViewportCameraMode } from '../../packages/simulator/SimulatorEngine';

function PanelTitle({ title, right }: { title: string; right?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 pb-2 mb-2.5 border-b border-[#00F0FF]/20 shrink-0">
      <div>
        <h2 className="font-display text-xs font-bold tracking-[0.14em] text-[#00F0FF] uppercase">
          {title}
        </h2>
        <div className="w-8 h-[2px] bg-[#00F0FF] mt-1" />
      </div>
      {right}
    </div>
  );
}

function StatusRow({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: 'cyan' | 'amber' | 'red' | 'green' | 'muted';
}) {
  const colorClass =
    accent === 'cyan'
      ? 'text-[#00F0FF]'
      : accent === 'amber'
        ? 'text-[#F59E0B]'
        : accent === 'red'
          ? 'text-[#F87171]'
          : accent === 'green'
            ? 'text-[#34D399]'
            : accent === 'muted'
              ? 'text-[#5BAAB5]'
              : 'text-[#D2F8FC]';

  return (
    <div className="flex items-center justify-between gap-2 py-1.5 border-b border-[#00F0FF]/12 text-xs">
      <span className="text-[#59B0BC] font-medium truncate">{label}</span>
      <span className={`font-mono-num font-semibold text-right truncate ${colorClass}`}>{value}</span>
    </div>
  );
}

/* =========================================================================
   SCREEN 16 — DRIVE READY
   ========================================================================= */
export const Screen16DriveReady: React.FC = () => {
  const {
    scenarioId,
    scenarioDef,
    selectScenario,
    simStatus,
    autonomyState,
    startSimulation,
    pauseSimulation,
    resumeSimulation,
    engageMuseAutonomy,
    disengageAutonomy,
    stopSimulation,
    conflictActive,
    triggerConflictNow,
    clearConflictNow,
    vehicle,
    setDriveMode,
    adapterMode,
    lastDecision,
    lastSafetyValidation,
    perception,
    roadMemoryRecord,
    setActiveScreen,
  } = useSimulation();

  const progressPct = Math.min(
    100,
    Math.round((vehicle.distanceTraveledMeters / Math.max(1, scenarioDef.totalLengthMeters)) * 100)
  );

  const modelLabel =
    adapterMode === 'muse-ember-hydrogen'
      ? 'Muse Ember (Hydrogen API)'
      : adapterMode === 'muse-ember-lite'
        ? 'Muse Ember (Lite API)'
        : 'Muse Ember (Local Fallback)';

  return (
    <div className="grid grid-cols-12 gap-4 h-full">
      {/* Main Left Panel: REAL-TIME 3D DRIVING SCENE */}
      <section className="col-span-12 lg:col-span-8 alumni-panel p-3.5 flex flex-col min-h-0">
        <PanelTitle
          title="REAL-TIME 3D DRIVING SCENE"
          right={
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => selectScenario('san-francisco')}
                className={`px-2.5 py-1 rounded text-[11px] font-display font-semibold tracking-wider border transition-colors cursor-pointer ${
                  scenarioId === 'san-francisco'
                    ? 'bg-[#00F0FF] text-[#031015] border-[#00F0FF]'
                    : 'border-[#00F0FF]/30 text-[#7ADCE6] hover:border-[#00F0FF]'
                }`}
              >
                01 · SAN FRANCISCO BRIDGE
              </button>
              <button
                onClick={() => selectScenario('new-york')}
                className={`px-2.5 py-1 rounded text-[11px] font-display font-semibold tracking-wider border transition-colors cursor-pointer ${
                  scenarioId === 'new-york'
                    ? 'bg-[#00F0FF] text-[#031015] border-[#00F0FF]'
                    : 'border-[#00F0FF]/30 text-[#7ADCE6] hover:border-[#00F0FF]'
                }`}
              >
                02 · NEW YORK CITY
              </button>
            </div>
          }
        />

        {/* Active Three.js 3D Scene Container */}
        <div className="relative flex-1 min-h-0 rounded-lg overflow-hidden border border-[#00F0FF]/30 bg-[#040D12]">
          <ThreeViewportHost mode={{ kind: 'DRIVE_CHASE' }} />

          {/* Clean top-left scenario & maneuver readout (solid rgba, zero backdrop-blur over WebGL) */}
          <div className="absolute top-3 left-3 bg-[#040D12]/90 border border-[#00F0FF]/35 rounded-lg px-3 py-2 max-w-[66%] pointer-events-none">
            <div className="flex items-center gap-2 text-[10px] font-mono-num text-[#68C8D4]">
              <span>{scenarioDef.name}</span>
              <span>·</span>
              <span>{roadMemoryRecord.verified ? 'ROAD MEMORY VERIFIED' : 'UNVERIFIED'}</span>
            </div>
            <div className="font-display text-sm font-bold text-[#00F0FF] mt-0.5 tracking-wide">
              MANEUVER: {lastDecision.maneuver.replaceAll('_', ' ')}
            </div>
            <div className="text-[11px] text-[#BCEFF5] truncate">{lastDecision.rationale}</div>
          </div>

          {/* Top-right speed & signal compact telemetry */}
          <div className="absolute top-3 right-3 bg-[#040D12]/90 border border-[#00F0FF]/35 rounded-lg px-3 py-2 text-right pointer-events-none">
            <div className="font-display text-3xl font-bold leading-none text-[#00F0FF] font-mono-num">
              {Math.round(vehicle.speedMph)}
              <span className="text-xs font-medium text-[#68C8D4] ml-1">MPH</span>
            </div>
            <div className="text-[10px] font-mono-num text-[#7CDCE6] mt-1">
              GEAR {vehicle.gear} · LIMIT {scenarioDef.speedLimitMph} MPH · {progressPct}%
            </div>
          </div>

          {/* Conflict / Safe-Stop Alert Overlay when active */}
          {(conflictActive || lastSafetyValidation.supervisorState === 'SAFE_STOP_ENGAGED') && (
            <div className="absolute bottom-14 left-3 right-3 bg-[#1A0D07]/95 border border-[#F59E0B] rounded-lg px-3 py-2 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0" />
                <div className="text-xs text-[#FDE68A] truncate">
                  <span className="font-bold mr-1.5">
                    {lastSafetyValidation.supervisorState === 'SAFE_STOP_ENGAGED'
                      ? 'SAFETY SUPERVISOR SAFE STOP:'
                      : 'ACTIVE ROAD CONFLICT:'}
                  </span>
                  {lastSafetyValidation.supervisorState === 'SAFE_STOP_ENGAGED'
                    ? lastSafetyValidation.reason
                    : scenarioDef.conflictName}
                </div>
              </div>
              {conflictActive && (
                <button
                  onClick={clearConflictNow}
                  className="px-2.5 py-1 rounded text-[10px] font-mono-num font-semibold bg-[#F59E0B] text-[#050B0E] hover:bg-[#FBBF24] shrink-0 cursor-pointer"
                >
                  CLEAR HAZARD
                </button>
              )}
            </div>
          )}

          {/* Compact Bottom Action Bar inside Viewport */}
          <div className="absolute bottom-2.5 left-3 right-3 bg-[#040D12]/92 border border-[#00F0FF]/30 rounded-lg px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {simStatus === 'RUNNING' ? (
                <button
                  onClick={pauseSimulation}
                  className="flex items-center gap-1.5 px-3 py-1 rounded bg-[#08222D] hover:bg-[#0D3445] border border-[#00F0FF]/50 text-[#00F0FF] text-xs font-display font-semibold cursor-pointer"
                >
                  <Pause className="w-3.5 h-3.5" />
                  PAUSE
                </button>
              ) : simStatus === 'PAUSED' ? (
                <button
                  onClick={resumeSimulation}
                  className="flex items-center gap-1.5 px-3 py-1 rounded bg-[#00F0FF] hover:bg-[#5CF6FF] text-[#031015] text-xs font-display font-bold cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  RESUME
                </button>
              ) : (
                <button
                  onClick={startSimulation}
                  className="flex items-center gap-1.5 px-3 py-1 rounded bg-[#00F0FF] hover:bg-[#5CF6FF] text-[#031015] text-xs font-display font-bold cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  START SIMULATION
                </button>
              )}

              {autonomyState === 'DISENGAGED' ? (
                <button
                  onClick={engageMuseAutonomy}
                  className="flex items-center gap-1.5 px-3 py-1 rounded bg-[#062730] hover:bg-[#0B3B48] border border-[#00F0FF]/60 text-[#9CF8FF] text-xs font-display font-semibold cursor-pointer"
                >
                  <Cpu className="w-3.5 h-3.5" />
                  ENGAGE MUSE
                </button>
              ) : (
                <button
                  onClick={disengageAutonomy}
                  className="flex items-center gap-1.5 px-3 py-1 rounded bg-[#291709] hover:bg-[#3D220D] border border-[#F59E0B]/70 text-[#FCD34D] text-xs font-display font-semibold cursor-pointer"
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  DISENGAGE
                </button>
              )}

              <button
                onClick={stopSimulation}
                className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#071720] hover:bg-[#0D2532] border border-[#00F0FF]/30 text-[#86DCE6] text-xs font-display font-semibold cursor-pointer"
              >
                <Square className="w-3 h-3" />
                STOP
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={triggerConflictNow}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#291307] hover:bg-[#3F1D0A] border border-[#F59E0B]/65 text-[#FBBF24] text-[11px] font-display font-semibold cursor-pointer"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                {scenarioId === 'san-francisco' ? 'TRIGGER BRIDGE CONFLICT' : 'TRIGGER URBAN EMERGENCY'}
              </button>
              <button
                onClick={() => setActiveScreen(17)}
                className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#071B24] hover:bg-[#0D2E3D] border border-[#00F0FF]/40 text-[#00F0FF] text-[11px] font-display font-semibold cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                8 CAMERAS
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Contextual Right Panel: STATUS */}
      <aside className="col-span-12 lg:col-span-4 alumni-panel p-3.5 flex flex-col justify-between min-h-0 overflow-y-auto alumni-scroll">
        <div>
          <PanelTitle
            title="STATUS"
            right={
              <span className="font-mono-num text-[10px] text-[#00F0FF]">
                {perception.healthyCameraCount}/8 CAMS OK
              </span>
            }
          />

          <StatusRow label="Simulated Speed" value={`${vehicle.speedMph.toFixed(1)} MPH`} accent="cyan" />
          <StatusRow label="Gear" value={`${vehicle.gear} (${vehicle.driveMode})`} />
          <StatusRow
            label="Virtual Vehicle Range"
            value={`${Math.round(vehicle.rangeMiles)} MI · ${vehicle.batteryPct}%`}
          />
          <StatusRow
            label="Autonomy State"
            value={autonomyState.replaceAll('_', ' ')}
            accent={
              autonomyState === 'ENGAGED_MUSE'
                ? 'green'
                : autonomyState === 'SAFETY_OVERRIDE'
                  ? 'amber'
                  : 'muted'
            }
          />
          <StatusRow label="Selected Muse Model" value={modelLabel} accent="cyan" />
          <StatusRow label="Active Scenario" value={scenarioDef.code + ' · ' + (scenarioId === 'san-francisco' ? 'SF Bridge' : 'NYC')} />
          <StatusRow
            label="Safety State"
            value={lastSafetyValidation.supervisorState.replaceAll('_', ' ')}
            accent={
              lastSafetyValidation.supervisorState === 'NOMINAL'
                ? 'green'
                : lastSafetyValidation.supervisorState === 'SAFE_STOP_ENGAGED'
                  ? 'red'
                  : 'amber'
            }
          />
          <StatusRow
            label="Known-Road Manifest"
            value={`${roadMemoryRecord.recordId} (${roadMemoryRecord.verified ? 'VALID' : 'FAIL'})`}
            accent={roadMemoryRecord.verified ? 'green' : 'red'}
          />

          {/* Drive Mode Selector */}
          <div className="mt-3 pt-2.5 border-t border-[#00F0FF]/18">
            <div className="text-[10px] font-mono-num tracking-wider text-[#55AAB6] mb-1.5">
              PRELUDE DRIVE PROFILE
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(['ECO', 'COMFORT', 'SPORT'] as DriveMode[]).map((m) => (
                <button
                  key={m}
                  onClick={() => setDriveMode(m)}
                  className={`py-1.5 rounded text-[11px] font-display font-semibold tracking-wider border transition-colors cursor-pointer ${
                    vehicle.driveMode === m
                      ? 'bg-[#00F0FF] text-[#031015] border-[#00F0FF]'
                      : 'bg-[#06131A] text-[#7BD9E3] border-[#00F0FF]/25 hover:border-[#00F0FF]/60'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          {/* Route Progress Meter */}
          <div className="mt-3 pt-2.5 border-t border-[#00F0FF]/18">
            <div className="flex items-center justify-between text-[10px] font-mono-num text-[#60B6C2] mb-1">
              <span>CORRIDOR PROGRESS</span>
              <span>
                {Math.round(vehicle.distanceTraveledMeters)}m / {scenarioDef.totalLengthMeters}m
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-[#091E28] overflow-hidden border border-[#00F0FF]/20">
              <div
                className="h-full bg-[#00F0FF] transition-all duration-150"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Safety Boundary Callout */}
        <div className="mt-3 p-2.5 rounded-lg bg-[#06161F] border border-[#00F0FF]/22 text-[11px] text-[#78CDD8] leading-snug">
          <div className="font-display font-semibold text-[#00F0FF] text-[11px] mb-0.5">
            SIMULATED ACTUATOR ISOLATION
          </div>
          Muse Ember emits constrained maneuvers only. The independent Safety Supervisor validates every command before the virtual Honda Prelude controller acts.
        </div>
      </aside>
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
    museCalling,
    autonomyState,
    lastDecision,
    lastSafetyValidation,
    lastDecisionLatencyMs,
    requestManualMuseDecision,
    triggerConflictNow,
    simStatus,
    startSimulation,
    scenarioId,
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
      <section className="col-span-12 lg:col-span-8 alumni-panel p-3.5 flex flex-col min-h-0">
        <PanelTitle
          title="SURROUNDINGS VIEW"
          right={
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowOverlay((v) => !v)}
                className={`px-2.5 py-0.5 rounded text-[10px] font-mono-num border cursor-pointer ${
                  showOverlay
                    ? 'bg-[#00F0FF]/15 text-[#00F0FF] border-[#00F0FF]/60'
                    : 'text-[#62BAC6] border-[#00F0FF]/25'
                }`}
              >
                PERCEPTION BOXES: {showOverlay ? 'ON' : 'OFF'}
              </button>
              <span className="font-mono-num text-[10px] text-[#F59E0B] border border-[#F59E0B]/40 px-2 py-0.5 rounded bg-[#F59E0B]/10">
                CAMERA-FIRST · NO LIDAR/RADAR
              </span>
            </div>
          }
        />

        {/* Active Camera / Surroundings 3D Viewport + Perception Bounding-Box HUD */}
        <div className="relative flex-1 min-h-0 rounded-lg overflow-hidden border border-[#00F0FF]/30 bg-[#030A0E]">
          <ThreeViewportHost mode={viewportMode} />

          {/* Simulated Camera Offline Veil if operator injected camera fault on selected feed */}
          {isSelectedOffline && (
            <div className="absolute inset-0 bg-[#070B0E]/92 flex flex-col items-center justify-center text-center p-6 z-20">
              <ShieldAlert className="w-10 h-10 text-[#F87171] mb-2" />
              <div className="font-display text-lg font-bold text-[#F87171]">
                CAMERA FEED OFFLINE — {activeCameraSpec?.id}
              </div>
              <p className="text-xs text-[#9BE8F0] max-w-md mt-1">
                Simulated sensor dropout active on {activeCameraSpec?.label}. Safety Supervisor monitors 6/8 minimum camera quorum.
              </p>
              <button
                onClick={() => activeCameraSpec && toggleCameraHealth(activeCameraSpec.id)}
                className="mt-3 px-4 py-1.5 rounded bg-[#00F0FF] text-[#031015] font-display text-xs font-bold cursor-pointer"
              >
                RESTORE CAMERA FEED
              </button>
            </div>
          )}

          {/* Synchronized 2D Perception Bounding Boxes & Lane Geometry HUD */}
          {showOverlay && !isSelectedOffline && (
            <svg
              className="absolute inset-0 w-full h-full pointer-events-none z-10"
              viewBox="0 0 1000 562"
              preserveAspectRatio="none"
            >
              {/* Subtle ego lane corridor guides */}
              <line x1="360" y1="562" x2="455" y2="300" stroke="#00F0FF" strokeOpacity="0.48" strokeWidth="2" strokeDasharray="8 6" />
              <line x1="640" y1="562" x2="545" y2="300" stroke="#00F0FF" strokeOpacity="0.48" strokeWidth="2" strokeDasharray="8 6" />
              {/* Planned trajectory spline */}
              <path
                d={
                  lastDecision.maneuver === 'CHANGE_LANE_LEFT'
                    ? 'M 500 562 Q 490 420 410 315'
                    : lastDecision.maneuver === 'CHANGE_LANE_RIGHT'
                      ? 'M 500 562 Q 510 420 590 315'
                      : 'M 500 562 L 500 320'
                }
                fill="none"
                stroke={lastDecision.maneuver === 'REQUEST_STOP' ? '#F87171' : '#00F0FF'}
                strokeWidth="3.5"
                strokeOpacity="0.82"
              />

              {/* Projected 3D-to-2D Detected Object Bounding Boxes */}
              {perception.visibleObjects.map((obj) => {
                if (!obj.screenBox || !obj.screenBox.visible) return null;
                const bx = (obj.screenBox.x - obj.screenBox.w / 2) * 1000;
                const by = (obj.screenBox.y - obj.screenBox.h / 2) * 562;
                const bw = obj.screenBox.w * 1000;
                const bh = obj.screenBox.h * 562;
                const stroke =
                  obj.threatLevel === 'CRITICAL'
                    ? '#F87171'
                    : obj.threatLevel === 'CAUTION'
                      ? '#F59E0B'
                      : obj.type === 'PEDESTRIAN'
                        ? '#34D399'
                        : '#00F0FF';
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
                    <rect x={bx} y={Math.max(4, by - 18)} width={Math.max(118, bw)} height="18" fill="#040D12" fillOpacity="0.88" />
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
          <div className="absolute top-2.5 left-2.5 bg-[#040D12]/90 border border-[#00F0FF]/35 rounded-lg px-2.5 py-1.5 z-10 pointer-events-none">
            <div className="font-mono-num text-[11px] font-semibold text-[#00F0FF]">
              {activeCameraSpec
                ? `${activeCameraSpec.id} · ${activeCameraSpec.label.toUpperCase()}`
                : 'TACTICAL VEHICLE SURROUNDINGS VIEW'}
            </div>
            <div className="font-mono-num text-[10px] text-[#7BD8E3]">
              {activeCameraSpec
                ? `FOV ${activeCameraSpec.fovDeg}° · ${activeCameraSpec.resolution} @ ${activeCameraSpec.fps}FPS · POSE [${activeCameraSpec.position.join(', ')}]`
                : `OBJECTS: ${perception.visibleObjects.length} · LANE CONF ${Math.round(perception.laneConfidence * 100)}% · ${perception.roadCondition}`}
            </div>
          </div>

          {/* Current Maneuver & Hazards Banner (Top-Right) */}
          <div className="absolute top-2.5 right-2.5 bg-[#040D12]/90 border border-[#00F0FF]/35 rounded-lg px-2.5 py-1.5 text-right z-10 pointer-events-none">
            <div className="font-display text-xs font-bold text-[#00F0FF]">
              {lastDecision.maneuver.replaceAll('_', ' ')} ({Math.round(vehicle.speedMph)} MPH)
            </div>
            <div className="font-mono-num text-[10px] text-[#8DE6F0]">
              LEFT LANE: {perception.leftLaneClear ? 'CLEAR' : 'OCCUPIED'} · RIGHT:{' '}
              {perception.rightLaneClear ? 'CLEAR' : 'OCCUPIED'}
            </div>
            {perception.trafficSignalState !== 'NONE' && (
              <div className="font-mono-num text-[10px] text-[#FCD34D]">
                SIGNAL: {perception.trafficSignalState} ({Math.round(perception.distanceToSignalMeters ?? 0)}m)
              </div>
            )}
          </div>

          {perception.hazards.length > 0 && (
            <div className="absolute bottom-2.5 left-2.5 right-2.5 bg-[#1D0F07]/94 border border-[#F59E0B] rounded px-3 py-1.5 text-[11px] font-mono-num text-[#FDE68A] z-10">
              DETECTED HAZARDS: {perception.hazards.join('  |  ')}
            </div>
          )}
        </div>

        {/* Eight-Camera Consumer Vehicle Selector Strip */}
        <div className="mt-2.5 shrink-0">
          <div className="flex items-center justify-between text-[10px] font-mono-num text-[#58B0BC] mb-1.5">
            <span>EIGHT-CAMERA SELECTOR (CLICK TO INSPECT · SHIFT-CLICK OR ICON TO INJECT FAULT)</span>
            <button
              onClick={restoreAllCameras}
              className="text-[#00F0FF] hover:underline cursor-pointer"
            >
              RESTORE ALL 8
            </button>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-1.5">
            <button
              onClick={() => setSelectedCameraId('SURROUNDINGS')}
              className={`px-2 py-1.5 rounded border text-left transition-colors cursor-pointer ${
                selectedCameraId === 'SURROUNDINGS'
                  ? 'bg-[#00F0FF] text-[#031015] border-[#00F0FF]'
                  : 'bg-[#06131A] text-[#8CE6F0] border-[#00F0FF]/25 hover:border-[#00F0FF]'
              }`}
            >
              <div className="font-display text-[10px] font-bold leading-tight">3D SURR</div>
              <div
                className={`font-mono-num text-[9px] ${
                  selectedCameraId === 'SURROUNDINGS' ? 'text-[#031015]' : 'text-[#55A9B5]'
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
                    ? 'text-[#031015]'
                    : 'text-[#34D399]'
                  : cam.health === 'DEGRADED'
                    ? 'text-[#F59E0B]'
                    : 'text-[#F87171]';
              return (
                <div
                  key={cam.id}
                  className={`rounded border flex flex-col justify-between p-1.5 transition-colors ${
                    active
                      ? 'bg-[#00F0FF] text-[#031015] border-[#00F0FF]'
                      : 'bg-[#06131A] text-[#8CE6F0] border-[#00F0FF]/25 hover:border-[#00F0FF]/70'
                  }`}
                >
                  <button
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
                        active ? 'text-[#031015]/85' : 'text-[#58B0BC]'
                      }`}
                    >
                      {cam.fovDeg}°
                    </div>
                  </button>
                  <button
                    onClick={() => toggleCameraHealth(cam.id)}
                    className={`mt-1 text-[8px] font-mono-num text-center rounded py-0.5 border cursor-pointer ${
                      active
                        ? 'border-[#031015]/30 text-[#031015] hover:bg-[#031015]/10'
                        : 'border-[#00F0FF]/20 text-[#58B0BC] hover:text-[#F59E0B]'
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
      </section>

      {/* Right Panel: ASSIST STATUS */}
      <aside className="col-span-12 lg:col-span-4 alumni-panel p-3.5 flex flex-col justify-between min-h-0 overflow-y-auto alumni-scroll">
        <div>
          <PanelTitle
            title="ASSIST STATUS"
            right={
              <span className="font-mono-num text-[10px] text-[#F59E0B] font-semibold">
                SIMULATION ONLY
              </span>
            }
          />

          <StatusRow
            label="Muse Ember"
            value={museConnected ? 'CONNECTED' : 'DISCONNECTED / FALLBACK'}
            accent={museConnected ? 'green' : 'amber'}
          />
          <StatusRow
            label="Simulated Autonomy"
            value={autonomyState === 'DISENGAGED' ? 'INACTIVE' : `ACTIVE (${autonomyState})`}
            accent={autonomyState === 'DISENGAGED' ? 'muted' : 'cyan'}
          />
          <StatusRow
            label="Current Driving Action"
            value={lastDecision.maneuver.replaceAll('_', ' ')}
            accent="cyan"
          />
          <StatusRow
            label="Safety Supervisor State"
            value={lastSafetyValidation.supervisorState.replaceAll('_', ' ')}
            accent={
              lastSafetyValidation.supervisorState === 'NOMINAL'
                ? 'green'
                : lastSafetyValidation.supervisorState === 'SAFE_STOP_ENGAGED'
                  ? 'red'
                  : 'amber'
            }
          />
          <StatusRow
            label="Camera Health"
            value={`${perception.healthyCameraCount} / ${perception.totalCameraCount} HEALTHY`}
            accent={perception.healthyCameraCount >= 6 ? 'green' : 'red'}
          />
          <StatusRow
            label="Decision Latency"
            value={museCalling ? 'QUERYING MUSE…' : `${lastDecisionLatencyMs} ms`}
          />

          {/* Safety Supervisor Invariants */}
          <div className="mt-3 pt-2.5 border-t border-[#00F0FF]/18">
            <div className="text-[10px] font-mono-num tracking-wider text-[#58B0BC] mb-1.5">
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
                      ? 'border-[#34D399]/30 bg-[#051B18] text-[#6EE7B7]'
                      : 'border-[#F87171]/50 bg-[#230B0D] text-[#FCA5A5]'
                  }`}
                >
                  <span>{String(name)}</span>
                  <span>{ok ? 'PASS' : 'FAIL'}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Muse Decision Rationale */}
          <div className="mt-3 p-2.5 rounded-lg bg-[#06161F] border border-[#00F0FF]/24">
            <div className="text-[10px] font-mono-num text-[#00F0FF] mb-1">
              MUSE RATIONALE ({lastDecision.source.toUpperCase()})
            </div>
            <p className="text-xs text-[#C6F4FA] leading-relaxed">{lastDecision.rationale}</p>
          </div>
        </div>

        {/* Operator Actions */}
        <div className="mt-3 flex flex-col gap-1.5">
          {simStatus !== 'RUNNING' && (
            <button
              onClick={startSimulation}
              className="w-full py-2 rounded-lg bg-[#00F0FF] hover:bg-[#5CF6FF] text-[#031015] font-display text-xs font-bold tracking-wider cursor-pointer"
            >
              START / RESUME SIMULATION
            </button>
          )}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={() => void requestManualMuseDecision('Operator visual inspection query')}
              disabled={museCalling}
              className="flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#08222D] hover:bg-[#0D3445] border border-[#00F0FF]/50 text-[#00F0FF] font-display text-[11px] font-bold tracking-wider cursor-pointer disabled:opacity-50"
            >
              <Zap className="w-3.5 h-3.5" />
              QUERY MUSE
            </button>
            <button
              onClick={triggerConflictNow}
              className="flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#291307] hover:bg-[#3F1D0A] border border-[#F59E0B]/60 text-[#FBBF24] font-display text-[11px] font-bold tracking-wider cursor-pointer"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              {scenarioId === 'san-francisco' ? 'CONFLICT' : 'EMERGENCY'}
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
};

/* =========================================================================
   SCREEN 18 — ROUTE / NAVIGATION
   ========================================================================= */
export const Screen18Navigation: React.FC = () => {
  const {
    scenarioId,
    scenarioDef,
    selectScenario,
    simStatus,
    startSimulation,
    pauseSimulation,
    resumeSimulation,
    finishSimulation,
    stopSimulation,
    vehicle,
    roadMemoryRecord,
    roadLedger,
    verifyRoadMemoryNow,
    lastDecision,
    requestManualMuseDecision,
    setActiveScreen,
  } = useSimulation();

  const progressPct = Math.min(
    100,
    Math.round((vehicle.distanceTraveledMeters / Math.max(1, scenarioDef.totalLengthMeters)) * 100)
  );
  const remainingMeters = Math.max(0, scenarioDef.totalLengthMeters - vehicle.distanceTraveledMeters);
  const remainingMiles = (remainingMeters / 1609.34).toFixed(2);

  return (
    <div className="grid grid-cols-12 gap-4 h-full">
      {/* Left 7 Cols: 3D ROUTE VIEW */}
      <section className="col-span-12 lg:col-span-7 alumni-panel p-3.5 flex flex-col min-h-0">
        <PanelTitle
          title="3D ROUTE VIEW"
          right={
            <span className="font-mono-num text-[10px] text-[#00F0FF]">
              {roadMemoryRecord.corridorName}
            </span>
          }
        />

        <div className="relative flex-1 min-h-0 rounded-lg overflow-hidden border border-[#00F0FF]/30 bg-[#040D12]">
          <ThreeViewportHost mode={{ kind: 'ROUTE_OVERVIEW' }} />

          <div className="absolute top-3 left-3 bg-[#040D12]/90 border border-[#00F0FF]/35 rounded-lg px-3 py-2 pointer-events-none">
            <div className="text-[10px] font-mono-num text-[#68C8D4]">DESTINATION</div>
            <div className="font-display text-sm font-bold text-[#00F0FF]">
              {scenarioDef.destinationLabel}
            </div>
            <div className="text-[11px] font-mono-num text-[#9BE8F0]">
              {remainingMiles} MI REMAINING · {progressPct}% COMPLETE
            </div>
          </div>

          <div className="absolute bottom-3 left-3 right-3 bg-[#040D12]/92 border border-[#00F0FF]/30 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {simStatus === 'READY' || simStatus === 'FINISHED' || simStatus === 'SAFE_STOPPED' ? (
                <button
                  onClick={startSimulation}
                  className="flex items-center gap-1.5 px-3 py-1 rounded bg-[#00F0FF] hover:bg-[#5CF6FF] text-[#031015] font-display text-xs font-bold cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  START
                </button>
              ) : simStatus === 'RUNNING' ? (
                <button
                  onClick={pauseSimulation}
                  className="flex items-center gap-1.5 px-3 py-1 rounded bg-[#08222D] border border-[#00F0FF]/50 text-[#00F0FF] font-display text-xs font-bold cursor-pointer"
                >
                  <Pause className="w-3.5 h-3.5" />
                  PAUSE
                </button>
              ) : (
                <button
                  onClick={resumeSimulation}
                  className="flex items-center gap-1.5 px-3 py-1 rounded bg-[#00F0FF] text-[#031015] font-display text-xs font-bold cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  RESUME
                </button>
              )}

              <button
                onClick={finishSimulation}
                className="px-3 py-1 rounded bg-[#071C26] hover:bg-[#0D2E3D] border border-[#00F0FF]/35 text-[#9BE8F0] font-display text-xs font-semibold cursor-pointer"
              >
                FINISH
              </button>
              <button
                onClick={stopSimulation}
                className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#071720] border border-[#00F0FF]/25 text-[#7BD5E0] font-display text-xs cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                RESET
              </button>
            </div>

            <button
              onClick={() => void requestManualMuseDecision('Navigation route-goal context sync')}
              className="px-2.5 py-1 rounded bg-[#07212B] hover:bg-[#0E3645] border border-[#00F0FF]/50 text-[#00F0FF] font-mono-num text-[11px] cursor-pointer"
            >
              SYNC ROUTE TO MUSE
            </button>
          </div>
        </div>
      </section>

      {/* Right 5 Cols: Stacked ROUTE + GUIDANCE Panels (preserving PDF hierarchy) */}
      <div className="col-span-12 lg:col-span-5 flex flex-col gap-3.5 min-h-0">
        {/* ROUTE Panel */}
        <section className="alumni-panel p-3.5 flex flex-col shrink-0">
          <PanelTitle
            title="ROUTE"
            right={
              <span className="font-mono-num text-[10px] text-[#34D399]">
                {roadMemoryRecord.verified ? 'MANIFEST VERIFIED' : 'CHECK FAILED'}
              </span>
            }
          />

          {/* Scenario Selection */}
          <div className="grid grid-cols-2 gap-2 mb-2.5">
            <button
              onClick={() => selectScenario('san-francisco')}
              className={`p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                scenarioId === 'san-francisco'
                  ? 'bg-[#00F0FF]/14 border-[#00F0FF] text-[#E6FEFF]'
                  : 'bg-[#06131A] border-[#00F0FF]/22 text-[#7ACDD8] hover:border-[#00F0FF]/60'
              }`}
            >
              <div className="font-display text-xs font-bold text-[#00F0FF]">01 · SAN FRANCISCO</div>
              <div className="text-[10px] text-[#8CDCE6] mt-0.5">Golden Gate Bridge · 45 MPH</div>
            </button>
            <button
              onClick={() => selectScenario('new-york')}
              className={`p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                scenarioId === 'new-york'
                  ? 'bg-[#00F0FF]/14 border-[#00F0FF] text-[#E6FEFF]'
                  : 'bg-[#06131A] border-[#00F0FF]/22 text-[#7ACDD8] hover:border-[#00F0FF]/60'
              }`}
            >
              <div className="font-display text-xs font-bold text-[#00F0FF]">02 · NEW YORK CITY</div>
              <div className="text-[10px] text-[#8CDCE6] mt-0.5">Midtown Manhattan · 25 MPH</div>
            </button>
          </div>

          <StatusRow label="Origin" value={scenarioDef.originLabel} />
          <StatusRow label="Destination" value={scenarioDef.destinationLabel} accent="cyan" />
          <StatusRow
            label="Distance & Progress"
            value={`${Math.round(vehicle.distanceTraveledMeters)}m / ${scenarioDef.totalLengthMeters}m (${progressPct}%)`}
          />
          <StatusRow
            label="Road-Memory Hash"
            value={roadMemoryRecord.contentHash.slice(0, 22) + '…'}
            accent="green"
          />

          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="text-[10px] font-mono-num text-[#58B0BC]">
              LOCAL LEDGER: {roadLedger.length} VERIFIED ENTRIES
            </span>
            <div className="flex items-center gap-1.5">
              <button
                onClick={verifyRoadMemoryNow}
                className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#07202A] hover:bg-[#0D3240] border border-[#00F0FF]/45 text-[#00F0FF] text-[10px] font-mono-num cursor-pointer"
              >
                <ShieldCheck className="w-3 h-3" />
                RE-VERIFY
              </button>
              <button
                onClick={() => setActiveScreen(14)}
                className="px-2.5 py-1 rounded bg-[#06141C] border border-[#00F0FF]/25 text-[#87DCE5] text-[10px] font-mono-num cursor-pointer"
              >
                INSPECT TRACE
              </button>
            </div>
          </div>
        </section>

        {/* GUIDANCE Panel */}
        <section className="alumni-panel p-3.5 flex-1 flex flex-col min-h-0">
          <PanelTitle
            title="GUIDANCE"
            right={
              <span className="font-mono-num text-[10px] text-[#00F0FF]">
                ACTIVE: {lastDecision.maneuver.replaceAll('_', ' ')}
              </span>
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
                      ? 'bg-[#00F0FF]/12 border-[#00F0FF]/65 text-[#E8FEFF]'
                      : passed
                        ? 'bg-[#051218] border-[#00F0FF]/14 text-[#4B8D98]'
                        : 'bg-[#06141C] border-[#00F0FF]/22 text-[#8CE6F0]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {passed ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#34D399] shrink-0" />
                    ) : (
                      <MapPin className={`w-3.5 h-3.5 shrink-0 ${isNext ? 'text-[#00F0FF]' : 'text-[#55A8B5]'}`} />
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
        </section>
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

  const zoneColor = (ft: number) =>
    ft < 6 ? '#F87171' : ft < 14 ? '#F59E0B' : '#00F0FF';

  return (
    <div className="grid grid-cols-12 gap-4 h-full">
      {/* Main SURROUND VIEW Panel */}
      <section className="col-span-12 lg:col-span-8 alumni-panel p-3.5 flex flex-col min-h-0">
        <PanelTitle
          title="SURROUND VIEW"
          right={
            <div className="flex items-center gap-1.5">
              {(['360', 'FRONT', 'REAR', 'LEFT', 'RIGHT'] as const).map((v) => (
                <button
                  key={v}
                  onClick={() => setParkingView(v)}
                  className={`px-2.5 py-0.5 rounded text-[10px] font-display font-bold tracking-wider border cursor-pointer ${
                    parkingView === v
                      ? 'bg-[#00F0FF] text-[#031015] border-[#00F0FF]'
                      : 'border-[#00F0FF]/30 text-[#7ADBE5] hover:border-[#00F0FF]'
                  }`}
                >
                  {v === '360' ? '360° TOP' : v}
                </button>
              ))}
            </div>
          }
        />

        <div className="relative flex-1 min-h-0 rounded-lg overflow-hidden border border-[#00F0FF]/30 bg-[#040D12]">
          <ThreeViewportHost mode={mode} />

          {/* Proximity Arc Overlay when in 360° Surround View */}
          {parkingView === '360' && (
            <svg
              className="absolute inset-0 w-full h-full pointer-events-none"
              viewBox="0 0 800 450"
            >
              {/* Concentric virtual proximity rings around center Prelude */}
              <ellipse cx="400" cy="225" rx="92" ry="145" fill="none" stroke="#00F0FF" strokeOpacity="0.28" strokeDasharray="6 6" />
              <ellipse cx="400" cy="225" rx="145" ry="200" fill="none" stroke="#00F0FF" strokeOpacity="0.16" />
              {/* Directional proximity arcs */}
              <path d="M 340 85 Q 400 58 460 85" fill="none" stroke={zoneColor(prox.frontFt)} strokeWidth="4" />
              <path d="M 340 365 Q 400 392 460 365" fill="none" stroke={zoneColor(prox.rearFt)} strokeWidth="4" />
              <path d="M 305 160 Q 275 225 305 290" fill="none" stroke={zoneColor(prox.leftFt)} strokeWidth="4" />
              <path d="M 495 160 Q 525 225 495 290" fill="none" stroke={zoneColor(prox.rightFt)} strokeWidth="4" />

              <text x="400" y="50" textAnchor="middle" fill={zoneColor(prox.frontFt)} fontSize="13" fontFamily="JetBrains Mono" fontWeight="700">
                FRONT {prox.frontFt} FT
              </text>
              <text x="400" y="412" textAnchor="middle" fill={zoneColor(prox.rearFt)} fontSize="13" fontFamily="JetBrains Mono" fontWeight="700">
                REAR {prox.rearFt} FT
              </text>
              <text x="230" y="229" textAnchor="end" fill={zoneColor(prox.leftFt)} fontSize="13" fontFamily="JetBrains Mono" fontWeight="700">
                L {prox.leftFt} FT
              </text>
              <text x="570" y="229" textAnchor="start" fill={zoneColor(prox.rightFt)} fontSize="13" fontFamily="JetBrains Mono" fontWeight="700">
                R {prox.rightFt} FT
              </text>
            </svg>
          )}

          <div className="absolute top-3 left-3 bg-[#040D12]/90 border border-[#00F0FF]/35 rounded-lg px-3 py-1.5 pointer-events-none">
            <div className="font-mono-num text-[11px] font-semibold text-[#00F0FF]">
              {activeCam ? `${activeCam.id} · ${activeCam.label.toUpperCase()}` : 'SYNTHESIZED 360° SURROUND VIEW'}
            </div>
            <div className="font-mono-num text-[10px] text-[#7BD9E3]">
              {activeCam
                ? `FOV ${activeCam.fovDeg}° · ${activeCam.resolution} · HEALTH ${activeCam.health}`
                : 'STITCHED FROM FRONT, REAR, LEFT & RIGHT VIRTUAL CAMERAS'}
            </div>
          </div>
        </div>
      </section>

      {/* Right Panel: ASSIST & PROXIMITY TELEMETRY */}
      <aside className="col-span-12 lg:col-span-4 alumni-panel p-3.5 flex flex-col justify-between min-h-0 overflow-y-auto alumni-scroll">
        <div>
          <PanelTitle title="PARKING ASSIST" />

          <StatusRow
            label="Parking Assist Status"
            value={vehicle.speedMph < 8 ? 'READY / ACTIVE MONITORING' : 'STANDBY (> 8 MPH)'}
            accent={vehicle.speedMph < 8 ? 'green' : 'cyan'}
          />
          <StatusRow label="Selected View" value={parkingView === '360' ? '360° Surround' : `${parkingView} Camera`} accent="cyan" />
          <StatusRow label="Nearest Obstacle Zone" value={prox.nearestZone} accent={prox.nearestZone === 'CLEAR' ? 'green' : 'amber'} />
          <StatusRow label="Safety Supervisor" value={lastSafetyValidation.supervisorState.replaceAll('_', ' ')} />

          <div className="mt-3 pt-2.5 border-t border-[#00F0FF]/18">
            <div className="text-[10px] font-mono-num tracking-wider text-[#58B0BC] mb-2">
              VIRTUAL PROXIMITY SENSORS (CAMERA-DERIVED)
            </div>
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: 'FRONT', ft: prox.frontFt },
                { label: 'REAR', ft: prox.rearFt },
                { label: 'LEFT SIDE', ft: prox.leftFt },
                { label: 'RIGHT SIDE', ft: prox.rightFt },
              ].map((item) => (
                <div
                  key={item.label}
                  className="p-2.5 rounded-lg bg-[#06141C] border border-[#00F0FF]/24"
                >
                  <div className="text-[10px] font-mono-num text-[#5CB2BE]">{item.label}</div>
                  <div
                    className="font-display text-xl font-bold font-mono-num mt-0.5"
                    style={{ color: zoneColor(item.ft) }}
                  >
                    {item.ft.toFixed(1)} <span className="text-xs">FT</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-3 p-2.5 rounded-lg bg-[#06161F] border border-[#00F0FF]/22 text-[11px] text-[#78CDD8]">
          <div className="font-display font-semibold text-[#00F0FF] text-[11px] mb-0.5">
            MVP SCOPE NOTE
          </div>
          Demonstrates live multi-camera surround selection and virtual proximity visualization. Automated parking actuation is deferred post-December 2 milestone.
        </div>
      </aside>
    </div>
  );
};

/* =========================================================================
   SCREEN 20 — CABIN (Demonstrative Interactive Honda Prelude Cabin Controls)
   ========================================================================= */
export const Screen20Cabin: React.FC = () => {
  const { cabin, setCabin } = useSimulation();

  return (
    <div className="grid grid-cols-12 gap-4 h-full">
      <section className="col-span-12 md:col-span-6 alumni-panel p-4 flex flex-col justify-between">
        <div>
          <PanelTitle title="CLIMATE & SEATS" right={<span className="font-mono-num text-[10px] text-[#58B0BC]">DEMO VALUES</span>} />
          <div className="grid grid-cols-2 gap-3 mt-2">
            <div className="p-3 rounded-lg bg-[#06141C] border border-[#00F0FF]/22">
              <div className="text-[10px] font-mono-num text-[#5CB2BE]">DRIVER ZONE</div>
              <div className="font-display text-3xl font-bold text-[#00F0FF] font-mono-num my-1">
                {cabin.driverTempF}°F
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setCabin((c) => ({ ...c, driverTempF: Math.max(60, c.driverTempF - 1) }))}
                  className="flex-1 py-1 rounded border border-[#00F0FF]/35 text-xs font-mono-num hover:bg-[#00F0FF]/15 cursor-pointer"
                >
                  −
                </button>
                <button
                  onClick={() => setCabin((c) => ({ ...c, driverTempF: Math.min(82, c.driverTempF + 1) }))}
                  className="flex-1 py-1 rounded border border-[#00F0FF]/35 text-xs font-mono-num hover:bg-[#00F0FF]/15 cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-[#06141C] border border-[#00F0FF]/22">
              <div className="text-[10px] font-mono-num text-[#5CB2BE]">PASSENGER ZONE</div>
              <div className="font-display text-3xl font-bold text-[#00F0FF] font-mono-num my-1">
                {cabin.passengerTempF}°F
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setCabin((c) => ({ ...c, passengerTempF: Math.max(60, c.passengerTempF - 1) }))}
                  className="flex-1 py-1 rounded border border-[#00F0FF]/35 text-xs font-mono-num hover:bg-[#00F0FF]/15 cursor-pointer"
                >
                  −
                </button>
                <button
                  onClick={() => setCabin((c) => ({ ...c, passengerTempF: Math.min(82, c.passengerTempF + 1) }))}
                  className="flex-1 py-1 rounded border border-[#00F0FF]/35 text-xs font-mono-num hover:bg-[#00F0FF]/15 cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>
          </div>

          <div className="mt-4">
            <div className="text-[10px] font-mono-num text-[#58B0BC] mb-1.5">SEAT MEMORY PROFILE</div>
            <div className="grid grid-cols-1 gap-1.5">
              {(['Owner — Prelude Sport', 'Comfort Touring', 'Guest'] as const).map((prof) => (
                <button
                  key={prof}
                  onClick={() => setCabin((c) => ({ ...c, seatProfile: prof }))}
                  className={`px-3 py-2 rounded-lg border text-left text-xs font-medium cursor-pointer ${
                    cabin.seatProfile === prof
                      ? 'bg-[#00F0FF]/15 border-[#00F0FF] text-[#E6FEFF]'
                      : 'bg-[#06131A] border-[#00F0FF]/20 text-[#7AD2DC]'
                  }`}
                >
                  {prof}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="col-span-12 md:col-span-6 alumni-panel p-4 flex flex-col justify-between">
        <div>
          <PanelTitle title="AUDIO & AMBIENT CABIN" right={<span className="font-mono-num text-[10px] text-[#58B0BC]">HONDA PRELUDE</span>} />
          <div className="mb-4">
            <div className="text-[10px] font-mono-num text-[#58B0BC] mb-1.5">MEDIA SOURCE</div>
            <div className="grid grid-cols-1 gap-1.5">
              {(['ALUMNI Spatial Audio', 'Bluetooth Media', 'Muted'] as const).map((src) => (
                <button
                  key={src}
                  onClick={() => setCabin((c) => ({ ...c, audioSource: src }))}
                  className={`px-3 py-2 rounded-lg border text-left text-xs font-medium cursor-pointer ${
                    cabin.audioSource === src
                      ? 'bg-[#00F0FF]/15 border-[#00F0FF] text-[#E6FEFF]'
                      : 'bg-[#06131A] border-[#00F0FF]/20 text-[#7AD2DC]'
                  }`}
                >
                  {src}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-[10px] font-mono-num text-[#58B0BC] mb-1.5">CABIN ILLUMINATION</div>
            <div className="grid grid-cols-1 gap-1.5">
              {(['Cyan Pulse (Static)', 'Midnight Stealth', 'Amber Horizon'] as const).map((theme) => (
                <button
                  key={theme}
                  onClick={() => setCabin((c) => ({ ...c, ambientTheme: theme }))}
                  className={`px-3 py-2 rounded-lg border text-left text-xs font-medium cursor-pointer ${
                    cabin.ambientTheme === theme
                      ? 'bg-[#00F0FF]/15 border-[#00F0FF] text-[#E6FEFF]'
                      : 'bg-[#06131A] border-[#00F0FF]/20 text-[#7AD2DC]'
                  }`}
                >
                  {theme}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="p-2.5 rounded-lg bg-[#06161F] border border-[#00F0FF]/20 text-[11px] text-[#78CDD8]">
          Cabin telemetry reflects demonstrative Honda Prelude interior presets while background 3D simulation continues uninterrupted.
        </div>
      </section>
    </div>
  );
};

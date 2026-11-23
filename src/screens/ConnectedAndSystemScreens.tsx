import React, { useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Database,
  Lock,
  Network,
  Radio,
  RefreshCw,
  ShieldCheck,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useSimulation } from '../context/SimulationContext';
import type { MuseAdapterMode } from '../../packages/muse-driver';

function PanelHeader({ title, right }: { title: string; right?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 pb-2 mb-3 border-b border-[#00F0FF]/20 shrink-0">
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

function MetricRow({ label, value, tone }: { label: string; value: string; tone?: 'cyan' | 'green' | 'amber' | 'red' }) {
  const cls =
    tone === 'cyan'
      ? 'text-[#00F0FF]'
      : tone === 'green'
        ? 'text-[#34D399]'
        : tone === 'amber'
          ? 'text-[#F59E0B]'
          : tone === 'red'
            ? 'text-[#F87171]'
            : 'text-[#D6F9FD]';
  return (
    <div className="flex items-center justify-between gap-3 py-2 border-b border-[#00F0FF]/12 text-xs">
      <span className="text-[#5CB1BD]">{label}</span>
      <span className={`font-mono-num font-semibold text-right ${cls}`}>{value}</span>
    </div>
  );
}

/* =========================================================================
   SCREEN 11 — CONNECTED VEHICLE
   ========================================================================= */
export const Screen11ConnectedVehicle: React.FC = () => {
  const { vehicle, perception, offlineMode, simStatus, autonomyState, roadMemoryRecord, setActiveScreen } =
    useSimulation();

  return (
    <div className="grid grid-cols-12 gap-4 h-full">
      <section className="col-span-12 lg:col-span-7 alumni-panel p-4 flex flex-col justify-between">
        <div>
          <PanelHeader
            title="SIMULATED VEHICLE-TO-ALUMNI LINK"
            right={
              <span className="font-mono-num text-[11px] text-[#34D399]">
                {offlineMode ? 'LOCAL VIRTUAL BUS' : 'CONNECTED (SIMULATED)'}
              </span>
            }
          />
          <div className="grid grid-cols-3 gap-3 mb-4">
            <div className="p-3 rounded-lg bg-[#06141C] border border-[#00F0FF]/25">
              <div className="text-[10px] font-mono-num text-[#5CB1BD]">VEHICLE ADAPTER</div>
              <div className="font-display text-sm font-bold text-[#00F0FF] mt-1">HONDA PRELUDE</div>
              <div className="font-mono-num text-[10px] text-[#8DE6F0] mt-0.5">{vehicle.vehicleId}</div>
            </div>
            <div className="p-3 rounded-lg bg-[#06141C] border border-[#00F0FF]/25">
              <div className="text-[10px] font-mono-num text-[#5CB1BD]">CAMERA BUS</div>
              <div className="font-display text-sm font-bold text-[#34D399] mt-1">
                {perception.healthyCameraCount} / {perception.totalCameraCount} ONLINE
              </div>
              <div className="font-mono-num text-[10px] text-[#8DE6F0] mt-0.5">CAMERA-FIRST RIG</div>
            </div>
            <div className="p-3 rounded-lg bg-[#06141C] border border-[#00F0FF]/25">
              <div className="text-[10px] font-mono-num text-[#5CB1BD]">SIMULATION LOOP</div>
              <div className="font-display text-sm font-bold text-[#00F0FF] mt-1">{simStatus}</div>
              <div className="font-mono-num text-[10px] text-[#8DE6F0] mt-0.5">{autonomyState}</div>
            </div>
          </div>

          <MetricRow label="Simulated OEM Interface" value={vehicle.adapterMode} tone="cyan" />
          <MetricRow label="Physical ECU Hardware Link" value="ISOLATED — NOT CONNECTED (MVP)" tone="amber" />
          <MetricRow label="Current Simulated Speed" value={`${vehicle.speedMph.toFixed(1)} MPH · GEAR ${vehicle.gear}`} />
          <MetricRow label="Virtual Energy Range" value={`${Math.round(vehicle.rangeMiles)} MI (${vehicle.batteryPct}%)`} />
          <MetricRow label="Active Road-Memory Dataset" value={`${roadMemoryRecord.recordId} v${roadMemoryRecord.version}`} tone="green" />
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-[#00F0FF]/18">
          <span className="text-xs text-[#69C0CC]">
            Vehicle telemetry persists seamlessly across all ALUMNI OS screens.
          </span>
          <button
            onClick={() => setActiveScreen(16)}
            className="px-4 py-1.5 rounded-full bg-[#00F0FF] text-[#031015] font-display text-xs font-bold cursor-pointer"
          >
            OPEN DRIVE READY › 16
          </button>
        </div>
      </section>

      <aside className="col-span-12 lg:col-span-5 alumni-panel p-4 flex flex-col justify-between">
        <div>
          <PanelHeader title="VEHICLE-TO-ALUMNI ARCHITECTURE" />
          <div className="space-y-2.5 text-xs">
            {[
              {
                title: '1. Eight-Camera Virtual Rig',
                desc: 'Captures front, side, and rear viewports + perception metadata directly from the Three.js scene.',
              },
              {
                title: '2. Muse Ember AI Driver Gateway',
                desc: 'Receives compact structured scene snapshots at selected decision points and returns constrained maneuvers.',
              },
              {
                title: '3. Independent Safety Supervisor',
                desc: 'Validates command freshness, camera quorum (≥6/8), road-memory hash, TTC, and lane clearance.',
              },
              {
                title: '4. Virtual Honda Prelude Controller',
                desc: 'Translates accepted maneuvers into deterministic 60fps steering, throttle, and braking inside the simulator.',
              },
            ].map((item) => (
              <div key={item.title} className="p-2.5 rounded-lg bg-[#06141C] border border-[#00F0FF]/20">
                <div className="font-display font-bold text-[#00F0FF]">{item.title}</div>
                <p className="text-[#8ADCE6] mt-0.5 leading-snug">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
};

/* =========================================================================
   SCREEN 12 — CONNECTIVITY
   ========================================================================= */
export const Screen12Connectivity: React.FC = () => {
  const {
    offlineMode,
    setOfflineMode,
    museConnected,
    lastDecisionLatencyMs,
    roadMemoryRecord,
    budget,
    requestManualMuseDecision,
  } = useSimulation();

  return (
    <div className="grid grid-cols-12 gap-4 h-full">
      <section className="col-span-12 lg:col-span-7 alumni-panel p-4 flex flex-col justify-between">
        <div>
          <PanelHeader
            title="NETWORK & OFFLINE SIMULATION BEHAVIOR"
            right={
              <span className={`font-mono-num text-xs font-bold ${offlineMode ? 'text-[#F59E0B]' : 'text-[#34D399]'}`}>
                {offlineMode ? 'OFFLINE LOCAL MODE' : 'ONLINE GATEWAY ACTIVE'}
              </span>
            }
          />

          <div className="p-4 rounded-xl bg-[#06151E] border border-[#00F0FF]/28 mb-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              {offlineMode ? (
                <WifiOff className="w-7 h-7 text-[#F59E0B] shrink-0" />
              ) : (
                <Wifi className="w-7 h-7 text-[#00F0FF] shrink-0" />
              )}
              <div>
                <div className="font-display text-sm font-bold text-[#E6FEFF]">
                  {offlineMode ? 'Offline Deterministic Simulation Active' : 'Muse Ember Gateway Reachable'}
                </div>
                <div className="text-xs text-[#79D0DC] mt-0.5">
                  {offlineMode
                    ? 'Remote API calls disabled ($0.00 spend). Vehicle relies on cached known-road records and local fallback controller.'
                    : 'Compact scene snapshots dispatched to server-side Muse gateway at selected decision points only.'}
                </div>
              </div>
            </div>
            <button
              onClick={() => setOfflineMode(!offlineMode)}
              className={`px-4 py-2 rounded-lg font-display text-xs font-bold tracking-wider shrink-0 cursor-pointer transition-colors ${
                offlineMode
                  ? 'bg-[#00F0FF] text-[#031015]'
                  : 'bg-[#291709] border border-[#F59E0B] text-[#FCD34D]'
              }`}
            >
              {offlineMode ? 'RECONNECT NETWORK' : 'SIMULATE OFFLINE'}
            </button>
          </div>

          <MetricRow label="Muse Ember Gateway Link" value={museConnected && !offlineMode ? 'CONNECTED' : 'DISCONNECTED / FALLBACK'} tone={museConnected && !offlineMode ? 'green' : 'amber'} />
          <MetricRow label="Last Decision Latency" value={`${lastDecisionLatencyMs} ms`} />
          <MetricRow label="Cached Known-Road Cache" value={`${roadMemoryRecord.recordId} (LOCAL CACHE READY)`} tone="cyan" />
          <MetricRow label="Offline Continuity Policy" value="Deterministic Local Controller + Safety Supervisor" tone="green" />
          <MetricRow label="Remote Calls / Fallback Calls" value={`${budget.remoteCalls} remote · ${budget.fallbackCalls} local`} />
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#00F0FF]/18">
          <button
            onClick={() => void requestManualMuseDecision('Connectivity gateway probe')}
            className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#07212C] hover:bg-[#0D3546] border border-[#00F0FF]/50 text-[#00F0FF] font-display text-xs font-bold cursor-pointer"
          >
            <Radio className="w-3.5 h-3.5" />
            TEST DECISION ROUNDTRIP
          </button>
        </div>
      </section>

      <aside className="col-span-12 lg:col-span-5 alumni-panel p-4 flex flex-col justify-between">
        <div>
          <PanelHeader title="FAIL-SAFE DISCONNECTION RULES" />
          <div className="space-y-3 text-xs text-[#8ADCE6]">
            <div className="p-3 rounded-lg bg-[#06141C] border border-[#00F0FF]/20">
              <div className="font-display font-bold text-[#00F0FF] mb-1">1. Zero Dependence on Continuous Cloud Stream</div>
              Local deterministic physics execute at 60Hz inside the browser. Remote AI calls occur only at sparse decision points.
            </div>
            <div className="p-3 rounded-lg bg-[#06141C] border border-[#00F0FF]/20">
              <div className="font-display font-bold text-[#00F0FF] mb-1">2. Instant Offline Fallback</div>
              If network drops, latency exceeds timeout, or the $10 budget reserve threshold is reached, ALUMNI OS transitions to the local deterministic controller without halting the 3D simulation.
            </div>
            <div className="p-3 rounded-lg bg-[#06141C] border border-[#00F0FF]/20">
              <div className="font-display font-bold text-[#00F0FF] mb-1">3. Local Known-Road Manifests</div>
              San Francisco Bridge and New York City road records are cached locally and verified by hash with zero external chain dependency.
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
};

/* =========================================================================
   SCREEN 13 — YOUR VEHICLE. YOUR DATA. (+ $10 Muse Ember Budget Console)
   ========================================================================= */
export const Screen13PrivacyAndBudget: React.FC = () => {
  const { dataPrefs, toggleDataPref, budget, resetSessionBudget, setActiveScreen } = useSimulation();

  const spendPct = Math.min(100, (budget.projectSpendUsd / budget.projectCeilingUsd) * 100);
  const warningPct = (budget.warningThresholdUsd / budget.projectCeilingUsd) * 100;
  const softCapPct = (budget.softCapUsd / budget.projectCeilingUsd) * 100;

  return (
    <div className="grid grid-cols-12 gap-4 h-full">
      {/* Left: Owner Data-Sharing Preferences */}
      <section className="col-span-12 lg:col-span-6 alumni-panel p-4 flex flex-col justify-between overflow-y-auto alumni-scroll">
        <div>
          <PanelHeader
            title="DATA-SHARING PREFERENCES"
            right={<span className="font-mono-num text-[10px] text-[#00F0FF]">OWNER CONTROLLED</span>}
          />
          <p className="text-xs text-[#7CD0DC] mb-3">
            Toggle simulation telemetry sharing. Disabling Driving Behavior keeps Muse Ember strictly in local deterministic fallback mode. Raw camera video and vehicle location histories are never written to any public ledger.
          </p>

          <div className="space-y-2.5">
            {(
              [
                {
                  key: 'location',
                  label: 'Location & Corridor Coordinates',
                  desc: 'Restricts raw GPS/route history to local device memory only.',
                },
                {
                  key: 'drivingBehavior',
                  label: 'Driving Scene Snapshots → Muse Ember',
                  desc: 'Allows compact structured scene JSON to be sent to the Muse API gateway.',
                },
                {
                  key: 'diagnostics',
                  label: 'Vehicle & Camera Health Telemetry',
                  desc: 'Shares virtual Honda Prelude diagnostics & 8-camera health counts with ALUMNI logs.',
                },
                {
                  key: 'cabinMedia',
                  label: 'Cabin & Media Preferences',
                  desc: 'Syncs demonstrative cabin climate & seat profiles.',
                },
              ] as const
            ).map((item) => {
              const enabled = dataPrefs[item.key];
              return (
                <div
                  key={item.key}
                  className="p-3 rounded-lg bg-[#06141C] border border-[#00F0FF]/22 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-display text-xs font-bold text-[#E6FEFF]">{item.label}</div>
                    <div className="text-[11px] text-[#6DBEC9] mt-0.5">{item.desc}</div>
                  </div>
                  <button
                    onClick={() => toggleDataPref(item.key)}
                    className={`px-3 py-1.5 rounded-full font-mono-num text-[11px] font-bold shrink-0 cursor-pointer border transition-colors ${
                      enabled
                        ? 'bg-[#00F0FF] text-[#031015] border-[#00F0FF]'
                        : 'bg-[#07161E] text-[#6CBEC9] border-[#00F0FF]/30'
                    }`}
                  >
                    {enabled ? 'ALLOWED' : 'BLOCKED'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Right: Muse Ember $10 API Budget Tracker */}
      <section className="col-span-12 lg:col-span-6 alumni-panel p-4 flex flex-col justify-between overflow-y-auto alumni-scroll">
        <div>
          <PanelHeader
            title="MUSE EMBER API BUDGET ($10 CEILING)"
            right={
              <span
                className={`font-mono-num text-[11px] font-bold ${
                  budget.status === 'HEALTHY'
                    ? 'text-[#34D399]'
                    : budget.status === 'WARNING'
                      ? 'text-[#F59E0B]'
                      : 'text-[#F87171]'
                }`}
              >
                {budget.status}
              </span>
            }
          />

          {/* Budget Progress Gauge with Warning ($7.50) & Final-Testing Reserve ($8.50) markers */}
          <div className="p-3.5 rounded-xl bg-[#06151E] border border-[#00F0FF]/28 mb-3">
            <div className="flex items-baseline justify-between">
              <div>
                <div className="text-[10px] font-mono-num text-[#5CB1BD]">ESTIMATED PROJECT SPEND</div>
                <div className="font-display text-2xl font-bold text-[#00F0FF] font-mono-num">
                  ${budget.projectSpendUsd.toFixed(5)}
                  <span className="text-xs text-[#69C0CC] ml-1.5">/ ${budget.projectCeilingUsd.toFixed(2)}</span>
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] font-mono-num text-[#5CB1BD]">THIS SESSION</div>
                <div className="font-mono-num text-sm font-bold text-[#D5F9FD]">
                  ${budget.sessionSpendUsd.toFixed(5)}
                </div>
              </div>
            </div>

            <div className="relative w-full h-3 rounded-full bg-[#09202B] border border-[#00F0FF]/25 mt-3 overflow-hidden">
              <div
                className="h-full bg-[#00F0FF]"
                style={{ width: `${Math.max(1.5, spendPct)}%` }}
              />
              <div
                className="absolute top-0 bottom-0 w-[2px] bg-[#F59E0B]"
                style={{ left: `${warningPct}%` }}
                title="Warning threshold ($7.50)"
              />
              <div
                className="absolute top-0 bottom-0 w-[2px] bg-[#F87171]"
                style={{ left: `${softCapPct}%` }}
                title="Final testing reserve ($8.50 soft cap)"
              />
            </div>

            <div className="flex items-center justify-between text-[10px] font-mono-num text-[#5DB3BF] mt-1.5">
              <span>$0.00</span>
              <span className="text-[#F59E0B]">WARN $7.50</span>
              <span className="text-[#F87171]">RESERVE $8.50</span>
              <span>CEILING $10.00</span>
            </div>
          </div>

          <MetricRow label="Project Spending Ceiling" value={`$${budget.projectCeilingUsd.toFixed(2)} USD`} tone="cyan" />
          <MetricRow label="Final-Testing Reserve" value={`$${budget.finalTestingReserveUsd.toFixed(2)} USD (locks remote at $8.50)`} />
          <MetricRow label="Total Token Usage" value={`${budget.totalPromptTokens.toLocaleString()} in · ${budget.totalOutputTokens.toLocaleString()} out`} />
          <MetricRow label="Model Calls (Remote / Fallback)" value={`${budget.remoteCalls} remote · ${budget.fallbackCalls} deterministic`} />
          <MetricRow label="Reconciliation Delay Buffer" value={`+${budget.reconciliationBufferPct}% conservative estimate`} tone="amber" />
        </div>

        <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#00F0FF]/18">
          <button
            onClick={resetSessionBudget}
            className="px-3 py-1.5 rounded-lg border border-[#00F0FF]/35 text-[#85DCE6] hover:text-[#00F0FF] font-mono-num text-[11px] cursor-pointer"
          >
            RESET SESSION COUNTER
          </button>
          <button
            onClick={() => setActiveScreen(14)}
            className="px-4 py-1.5 rounded-full bg-[#00F0FF] text-[#031015] font-display text-xs font-bold cursor-pointer"
          >
            INSPECT MODEL CALL LOG › 14
          </button>
        </div>
      </section>
    </div>
  );
};

/* =========================================================================
   SCREEN 14 — DATA ACCESS LOG (+ Model Call Trace + Driving Event Trace)
   ========================================================================= */
export const Screen14DataAccessLog: React.FC = () => {
  const { accessLogs, traces, events, budget } = useSimulation();
  const [tab, setTab] = useState<'ACCESS' | 'MODEL' | 'EVENTS'>('MODEL');

  return (
    <div className="alumni-panel p-4 h-full flex flex-col min-h-0">
      <PanelHeader
        title="DATA ACCESS LOG · MODEL CALL TRACE · DRIVING EVENTS"
        right={
          <div className="flex items-center gap-1.5">
            {(
              [
                ['MODEL', `MODEL TRACE (${traces.length})`],
                ['EVENTS', `DRIVING EVENTS (${events.length})`],
                ['ACCESS', `DATA ACCESS (${accessLogs.length})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`px-3 py-1 rounded text-[11px] font-display font-bold tracking-wider border cursor-pointer ${
                  tab === id
                    ? 'bg-[#00F0FF] text-[#031015] border-[#00F0FF]'
                    : 'bg-[#06141C] text-[#84DBE5] border-[#00F0FF]/25 hover:border-[#00F0FF]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        }
      />

      <div className="flex items-center justify-between text-[11px] font-mono-num text-[#68C4D0] pb-2 mb-2 border-b border-[#00F0FF]/15 shrink-0">
        <span>
          COMBINED MODEL USAGE: {budget.totalCalls} CALLS · {(budget.totalPromptTokens + budget.totalOutputTokens).toLocaleString()} TOKENS
        </span>
        <span className="text-[#00F0FF]">
          ESTIMATED PROJECT SPEND: ${budget.projectSpendUsd.toFixed(5)} / ${budget.projectCeilingUsd.toFixed(2)}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto alumni-scroll">
        {tab === 'MODEL' && (
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-[#050E13] text-[10px] font-mono-num text-[#58B0BC] border-b border-[#00F0FF]/25">
              <tr>
                <th className="py-2 px-2">ID / TIME</th>
                <th className="py-2 px-2">SCENARIO</th>
                <th className="py-2 px-2">SOURCE / MODEL</th>
                <th className="py-2 px-2">MANEUVER</th>
                <th className="py-2 px-2">SAFETY</th>
                <th className="py-2 px-2 text-right">TOKENS</th>
                <th className="py-2 px-2 text-right">LATENCY</th>
                <th className="py-2 px-2 text-right">EST COST</th>
              </tr>
            </thead>
            <tbody className="font-mono-num divide-y divide-[#00F0FF]/10">
              {traces.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-[#58B0BC]">
                    No Muse Ember model calls recorded yet. Start a simulation on Screen 16 or click Query Muse on Screen 17.
                  </td>
                </tr>
              ) : (
                traces.map((t) => (
                  <tr key={t.id} className="hover:bg-[#081A24]">
                    <td className="py-2 px-2 whitespace-nowrap">
                      <div className="text-[#00F0FF]">{t.id}</div>
                      <div className="text-[10px] text-[#55A7B3]">{t.timestampIso.slice(11, 19)}</div>
                    </td>
                    <td className="py-2 px-2 uppercase text-[11px]">{t.scenarioId}</td>
                    <td className="py-2 px-2">
                      <div className="text-[#D4F8FC]">{t.model}</div>
                      <div className="text-[10px] text-[#66BECA]">{t.source}</div>
                    </td>
                    <td className="py-2 px-2">
                      <div className="text-[#00F0FF] font-semibold">{t.maneuver}</div>
                      <div className="text-[10px] text-[#8CDCE6] max-w-xs truncate">{t.rationale}</div>
                    </td>
                    <td className="py-2 px-2">
                      <span className={t.overridden ? 'text-[#F59E0B]' : 'text-[#34D399]'}>
                        {t.safetyStatus}
                      </span>
                    </td>
                    <td className="py-2 px-2 text-right">{t.promptTokens + t.outputTokens}</td>
                    <td className="py-2 px-2 text-right">{t.latencyMs}ms</td>
                    <td className="py-2 px-2 text-right text-[#00F0FF]">${t.estimatedCostUsd.toFixed(6)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}

        {tab === 'EVENTS' && (
          <div className="space-y-2 pr-1">
            {events.length === 0 ? (
              <div className="py-8 text-center text-xs font-mono-num text-[#58B0BC]">
                No driving events recorded yet. Load or start a scenario to populate the trace.
              </div>
            ) : (
              events.map((ev) => (
                <div
                  key={ev.id}
                  className="p-2.5 rounded-lg bg-[#06141C] border border-[#00F0FF]/20 flex items-start justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2 font-mono-num text-[10px]">
                      <span className="text-[#00F0FF]">{ev.id}</span>
                      <span className="text-[#58B0BC]">{ev.category}</span>
                      <span
                        className={
                          ev.severity === 'CRITICAL'
                            ? 'text-[#F87171]'
                            : ev.severity === 'WARN'
                              ? 'text-[#F59E0B]'
                              : 'text-[#34D399]'
                        }
                      >
                        {ev.severity}
                      </span>
                    </div>
                    <div className="font-semibold text-[#E2FDFF] mt-0.5">{ev.title}</div>
                    <div className="text-[#82D6E0] text-[11px]">{ev.detail}</div>
                  </div>
                  <div className="font-mono-num text-[10px] text-[#58B0BC] shrink-0">
                    {ev.timestampIso.slice(11, 19)}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'ACCESS' && (
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-[#050E13] text-[10px] font-mono-num text-[#58B0BC] border-b border-[#00F0FF]/25">
              <tr>
                <th className="py-2 px-2">LOG ID</th>
                <th className="py-2 px-2">TIMESTAMP</th>
                <th className="py-2 px-2">PARTY / MODULE</th>
                <th className="py-2 px-2">DATA CATEGORY</th>
                <th className="py-2 px-2">SCOPE</th>
                <th className="py-2 px-2 text-right">DECISION</th>
              </tr>
            </thead>
            <tbody className="font-mono-num divide-y divide-[#00F0FF]/10">
              {accessLogs.map((log) => (
                <tr key={log.id} className="hover:bg-[#081A24]">
                  <td className="py-2 px-2 text-[#00F0FF]">{log.id}</td>
                  <td className="py-2 px-2 text-[#64BCC8]">{log.timestampIso.slice(11, 19)}</td>
                  <td className="py-2 px-2">{log.partyRole}</td>
                  <td className="py-2 px-2 text-[#D5F9FD]">{log.dataCategory}</td>
                  <td className="py-2 px-2 text-[#85DCE6]">{log.consentScope}</td>
                  <td className="py-2 px-2 text-right">
                    <span className={log.decision === 'ALLOWED' ? 'text-[#34D399]' : 'text-[#F59E0B]'}>
                      {log.decision}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

/* =========================================================================
   SCREEN 15 — SECURITY + SOFTWARE (Integrity Checks + Model Adapter + Road Ledger)
   ========================================================================= */
export const Screen15SecuritySoftware: React.FC = () => {
  const {
    adapterMode,
    setAdapterMode,
    roadMemoryRecord,
    roadLedger,
    verifyRoadMemoryNow,
    lastSafetyValidation,
  } = useSimulation();

  const adapterOptions: Array<{ id: MuseAdapterMode; name: string; detail: string }> = [
    {
      id: 'muse-ember-lite',
      name: 'Muse Ember · Low-Latency Flash Lite API',
      detail: 'Server-side structured JSON maneuver adapter optimized for minimal latency and lowest token cost within $10 budget.',
    },
    {
      id: 'muse-ember-hydrogen',
      name: 'Muse Ember · Hydrogen Reasoning API',
      detail: 'Server-side Gemini 4 Hydrogen adapter with low-latency thinking level for multi-hazard urban conflicts.',
    },
    {
      id: 'local-deterministic',
      name: 'Muse Ember · Local Deterministic Controller',
      detail: 'Zero-spend offline fallback controller executing deterministic lane, signal, and hazard avoidance locally.',
    },
  ];

  return (
    <div className="grid grid-cols-12 gap-4 h-full">
      {/* Left: Software Integrity & Model Adapter Config */}
      <section className="col-span-12 lg:col-span-6 alumni-panel p-4 flex flex-col justify-between overflow-y-auto alumni-scroll">
        <div>
          <PanelHeader
            title="MODEL ADAPTER & SOFTWARE STATE"
            right={<span className="font-mono-num text-[10px] text-[#34D399]">ALUMNI OS MVP v0.4</span>}
          />
          <MetricRow label="OS Build" value="ALUMNI OS 0.4.0-mvp (Honda Prelude UX)" tone="cyan" />
          <MetricRow label="Safety Supervisor Status" value={lastSafetyValidation.supervisorState} tone="green" />
          <MetricRow label="Server API Key Isolation" value="SERVER-SIDE PROXY ONLY (/api/muse/decide)" tone="green" />
          <MetricRow label="Raw Video / GPS on Public Chain" value="PROHIBITED (LOCAL HASHED LEDGER ONLY)" tone="cyan" />

          <div className="mt-4">
            <div className="text-[10px] font-mono-num tracking-wider text-[#58B0BC] mb-2">
              SELECT MUSE EMBER MODEL ADAPTER
            </div>
            <div className="space-y-2">
              {adapterOptions.map((opt) => {
                const active = adapterMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    onClick={() => setAdapterMode(opt.id)}
                    className={`w-full text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#00F0FF]/14 border-[#00F0FF] text-[#E8FEFF]'
                        : 'bg-[#06141C] border-[#00F0FF]/22 text-[#80D6E0] hover:border-[#00F0FF]/60'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display text-xs font-bold text-[#00F0FF]">{opt.name}</span>
                      {active && <CheckCircle2 className="w-4 h-4 text-[#00F0FF]" />}
                    </div>
                    <div className="text-[11px] text-[#8CDCE6] mt-1">{opt.detail}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Right: Known-Road Infrastructure Verification & Append-Only Local Ledger */}
      <section className="col-span-12 lg:col-span-6 alumni-panel p-4 flex flex-col min-h-0">
        <PanelHeader
          title="KNOWN-ROAD INTEGRITY & LOCAL LEDGER"
          right={
            <button
              onClick={verifyRoadMemoryNow}
              className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#07212C] hover:bg-[#0D3546] border border-[#00F0FF]/50 text-[#00F0FF] font-mono-num text-[10px] cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              VERIFY MANIFEST
            </button>
          }
        />

        <div className="p-3 rounded-lg bg-[#06151E] border border-[#00F0FF]/28 mb-3 shrink-0 font-mono-num text-[11px] space-y-1">
          <div className="flex justify-between">
            <span className="text-[#5CB1BD]">ACTIVE RECORD</span>
            <span className="text-[#00F0FF]">{roadMemoryRecord.recordId} (v{roadMemoryRecord.version})</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#5CB1BD]">CONTENT HASH</span>
            <span className="text-[#34D399] truncate ml-3">{roadMemoryRecord.contentHash}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#5CB1BD]">SIGNED MANIFEST</span>
            <span className="text-[#9BE8F0] truncate ml-3">{roadMemoryRecord.manifestSignature}</span>
          </div>
        </div>

        <div className="text-[10px] font-mono-num text-[#58B0BC] mb-1.5 shrink-0">
          APPEND-ONLY LOCAL OBSERVATION LEDGER ({roadLedger.length} HASH-CHAINED RECORDS)
        </div>
        <div className="flex-1 overflow-y-auto alumni-scroll space-y-1.5 pr-1">
          {roadLedger
            .slice()
            .reverse()
            .map((entry) => (
              <div
                key={entry.seq}
                className="p-2.5 rounded-lg bg-[#06141C] border border-[#00F0FF]/18 text-[11px]"
              >
                <div className="flex items-center justify-between font-mono-num text-[10px]">
                  <span className="text-[#00F0FF]">
                    #{entry.seq} · {entry.eventType}
                  </span>
                  <span className="text-[#59B0BC]">{entry.timestampIso.slice(11, 19)}</span>
                </div>
                <div className="text-[#C8F5FA] mt-0.5">{entry.summary}</div>
                <div className="font-mono-num text-[9px] text-[#4E9EA9] mt-0.5 truncate">
                  HASH {entry.entryHash} ← PREV {entry.previousHash.slice(0, 20)}…
                </div>
              </div>
            ))}
        </div>
      </section>
    </div>
  );
};

/* =========================================================================
   SCREEN 30 — CONNECTED ECOSYSTEM (OEM Federation + Simulation Architecture)
   ========================================================================= */
export const Screen30ConnectedEcosystem: React.FC = () => {
  const { museConnected, roadMemoryRecord, vehicle, lastSafetyValidation, setActiveScreen } = useSimulation();
  const [view, setView] = useState<'COMBINED' | 'SIMULATION'>('COMBINED');

  return (
    <div className="alumni-panel p-4 h-full flex flex-col min-h-0">
      <PanelHeader
        title="CONNECTED ECOSYSTEM — FEDERATED OEM & SIMULATION ARCHITECTURE"
        right={
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setView('COMBINED')}
              className={`px-3 py-1 rounded text-[10px] font-display font-bold border cursor-pointer ${
                view === 'COMBINED'
                  ? 'bg-[#00F0FF] text-[#031015] border-[#00F0FF]'
                  : 'border-[#00F0FF]/30 text-[#85DCE6]'
              }`}
            >
              OEM + SIMULATION VIEW
            </button>
            <button
              onClick={() => setView('SIMULATION')}
              className={`px-3 py-1 rounded text-[10px] font-display font-bold border cursor-pointer ${
                view === 'SIMULATION'
                  ? 'bg-[#00F0FF] text-[#031015] border-[#00F0FF]'
                  : 'border-[#00F0FF]/30 text-[#85DCE6]'
              }`}
            >
              SIMULATION PIPELINE FOCUS
            </button>
          </div>
        }
      />

      <div className="flex-1 grid grid-cols-12 gap-4 min-h-0 overflow-y-auto alumni-scroll">
        {/* Left/Top: OEM Service Relationships (Preserved Federation Diagram) */}
        {view === 'COMBINED' && (
          <div className="col-span-12 lg:col-span-6 p-3.5 rounded-xl bg-[#051218] border border-[#00F0FF]/24 flex flex-col justify-between">
            <div>
              <div className="font-display text-xs font-bold text-[#00F0FF] tracking-wider mb-3">
                OEM FEDERATION LAYER (PRESERVED RELATIONSHIPS)
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { title: 'Honda OEM Services', sub: 'Vehicle Identity · Warranty · Dealer API', status: 'FEDERATED' },
                  { title: 'Owner Consent Vault', sub: 'Zero-Trust Access · Data Preferences', status: 'ACTIVE' },
                  { title: 'Service & Dealer Network', sub: 'Screens 06–10 · Diagnostics & Booking', status: 'PLACEHOLDER' },
                  { title: 'Mobility, Sharing & Fleet', sub: 'Screens 21–29 · Digital Key & Fleet Ops', status: 'CONCEPT' },
                ].map((node) => (
                  <div
                    key={node.title}
                    className="p-3 rounded-lg bg-[#061822] border border-[#00F0FF]/28"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <Network className="w-3.5 h-3.5 text-[#00F0FF]" />
                      <span className="font-mono-num text-[9px] text-[#5EB8C4]">{node.status}</span>
                    </div>
                    <div className="font-display text-xs font-bold text-[#E6FEFF] mt-1.5">{node.title}</div>
                    <div className="text-[11px] text-[#75CBD6] mt-0.5">{node.sub}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-3 p-3 rounded-lg bg-[#041016] border border-[#00F0FF]/35 text-center">
              <div className="font-display text-xs font-bold text-[#00F0FF]">
                ALUMNI OS AGNOSTIC CORE BUS
              </div>
              <div className="text-[11px] text-[#8DE6F0] mt-0.5">
                Mediates OEM services, owner privacy policy, and interchangeable AI driver adapters without vendor lock-in.
              </div>
            </div>
          </div>
        )}

        {/* Right: Simulation-Specific Gateway, Road-Memory, Safety & Vehicle Adapter Diagram */}
        <div
          className={`${
            view === 'COMBINED' ? 'col-span-12 lg:col-span-6' : 'col-span-12'
          } p-3.5 rounded-xl bg-[#051218] border border-[#00F0FF]/35 flex flex-col justify-between`}
        >
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="font-display text-xs font-bold text-[#00F0FF] tracking-wider">
                MVP SIMULATION PIPELINE (SIMULATION ONLY)
              </div>
              <span className="font-mono-num text-[10px] text-[#F59E0B]">NO PHYSICAL ECU</span>
            </div>

            <div className="space-y-2.5">
              <div className="p-3 rounded-lg bg-[#071B26] border border-[#00F0FF]/40 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Cpu className="w-5 h-5 text-[#00F0FF] shrink-0" />
                  <div>
                    <div className="font-display text-xs font-bold text-[#E6FEFF]">
                      AI Provider Gateway — Muse Ember
                    </div>
                    <div className="text-[11px] text-[#83D9E3]">
                      Server-side `/api/muse/decide` · Constrained maneuver JSON · $10 budget limiter
                    </div>
                  </div>
                </div>
                <span className={`font-mono-num text-[10px] font-bold ${museConnected ? 'text-[#34D399]' : 'text-[#F59E0B]'}`}>
                  {museConnected ? 'ONLINE' : 'FALLBACK'}
                </span>
              </div>

              <div className="p-3 rounded-lg bg-[#071B26] border border-[#00F0FF]/35 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Database className="w-5 h-5 text-[#00F0FF] shrink-0" />
                  <div>
                    <div className="font-display text-xs font-bold text-[#E6FEFF]">
                      Known-Road Memory Client
                    </div>
                    <div className="text-[11px] text-[#83D9E3]">
                      {roadMemoryRecord.recordId} · Local SHA-256 hash & signed manifest + append-only ledger
                    </div>
                  </div>
                </div>
                <span className="font-mono-num text-[10px] font-bold text-[#34D399]">
                  {roadMemoryRecord.verified ? 'VERIFIED' : 'FAIL'}
                </span>
              </div>

              <div className="p-3 rounded-lg bg-[#071B26] border border-[#00F0FF]/35 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="w-5 h-5 text-[#34D399] shrink-0" />
                  <div>
                    <div className="font-display text-xs font-bold text-[#E6FEFF]">
                      Independent Safety Supervisor
                    </div>
                    <div className="text-[11px] text-[#83D9E3]">
                      Rejects stale/unsafe commands · Enforces 6/8 camera quorum, TTC, lane clearance & safe stop
                    </div>
                  </div>
                </div>
                <span className="font-mono-num text-[10px] font-bold text-[#00F0FF]">
                  {lastSafetyValidation.supervisorState}
                </span>
              </div>

              <div className="p-3 rounded-lg bg-[#071B26] border border-[#00F0FF]/35 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Lock className="w-5 h-5 text-[#F59E0B] shrink-0" />
                  <div>
                    <div className="font-display text-xs font-bold text-[#E6FEFF]">
                      Simulated Vehicle Adapter ({vehicle.vehicleModel})
                    </div>
                    <div className="text-[11px] text-[#83D9E3]">
                      Virtual 60fps Three.js controller · 8 virtual cameras · Strict isolation from physical Honda hardware
                    </div>
                  </div>
                </div>
                <span className="font-mono-num text-[10px] font-bold text-[#00F0FF]">
                  {vehicle.vehicleId}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-end gap-2">
            <button
              onClick={() => setActiveScreen(16)}
              className="px-4 py-1.5 rounded-full bg-[#00F0FF] text-[#031015] font-display text-xs font-bold cursor-pointer"
            >
              RETURN TO DRIVE READY › 16
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

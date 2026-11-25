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
import {
  ActionButton,
  MetricRow,
  Panel,
  PanelHeader,
  ProgressBar,
  StatusLabel,
  SubCard,
} from '../design-system';

/* =========================================================================
   SCREEN 11 — CONNECTED VEHICLE
   ========================================================================= */
export const Screen11ConnectedVehicle: React.FC = () => {
  const { vehicle, perception, offlineMode, simStatus, autonomyState, roadMemoryRecord, setActiveScreen } =
    useSimulation();

  return (
    <div className="grid grid-cols-12 gap-4 h-full">
      <Panel padding="lg" className="col-span-12 lg:col-span-7 flex flex-col justify-between">
        <div>
          <PanelHeader
            title="SIMULATED VEHICLE-TO-ALUMNI LINK"
            right={
              <StatusLabel tone={offlineMode ? 'caution' : 'nominal'}>
                {offlineMode ? 'LOCAL VIRTUAL BUS' : 'CONNECTED (SIMULATED)'}
              </StatusLabel>
            }
          />
          <div className="grid grid-cols-3 gap-3 mb-4">
            <SubCard>
              <div className="text-[10px] font-mono-num text-alumni-text-muted">VEHICLE ADAPTER</div>
              <div className="font-display text-sm font-bold text-alumni-cyan mt-1">HONDA PRELUDE</div>
              <div className="font-mono-num text-[10px] text-alumni-text mt-0.5">{vehicle.vehicleId}</div>
            </SubCard>
            <SubCard>
              <div className="text-[10px] font-mono-num text-alumni-text-muted">CAMERA BUS</div>
              <div className="font-display text-sm font-bold text-alumni-nominal mt-1">
                {perception.healthyCameraCount} / {perception.totalCameraCount} ONLINE
              </div>
              <div className="font-mono-num text-[10px] text-alumni-text mt-0.5">CAMERA-FIRST RIG</div>
            </SubCard>
            <SubCard>
              <div className="text-[10px] font-mono-num text-alumni-text-muted">SIMULATION LOOP</div>
              <div className="font-display text-sm font-bold text-alumni-cyan mt-1">{simStatus}</div>
              <div className="font-mono-num text-[10px] text-alumni-text mt-0.5">{autonomyState}</div>
            </SubCard>
          </div>

          <MetricRow label="Simulated OEM Interface" value={vehicle.adapterMode} tone="cyan" />
          <MetricRow label="Physical ECU Hardware Link" value="ISOLATED — NOT CONNECTED (MVP)" tone="caution" />
          <MetricRow label="Current Simulated Speed" value={`${vehicle.speedMph.toFixed(1)} MPH · GEAR ${vehicle.gear}`} />
          <MetricRow label="Virtual Energy Range" value={`${Math.round(vehicle.rangeMiles)} MI (${vehicle.batteryPct}%)`} />
          <MetricRow label="Active Road-Memory Dataset" value={`${roadMemoryRecord.recordId} v${roadMemoryRecord.version}`} tone="nominal" />
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-alumni-cyan/18">
          <span className="text-xs text-alumni-text-muted">
            Vehicle telemetry persists seamlessly across all ALUMNI OS screens.
          </span>
          <ActionButton variant="primary" size="sm" pill onClick={() => setActiveScreen(16)}>
            OPEN DRIVE READY › 16
          </ActionButton>
        </div>
      </Panel>

      <Panel as="aside" padding="lg" className="col-span-12 lg:col-span-5 flex flex-col justify-between">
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
              <SubCard key={item.title} className="p-2.5">
                <div className="font-display font-bold text-alumni-cyan">{item.title}</div>
                <p className="text-alumni-text-secondary mt-0.5 leading-snug">{item.desc}</p>
              </SubCard>
            ))}
          </div>
        </div>
      </Panel>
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
    museProbing,
    stressTesting,
    museGatewayStatus,
    lastMuseProbe,
    lastStressTest,
    lastMuseError,
    lastDecisionLatencyMs,
    roadMemoryRecord,
    budget,
    probeMuseApi,
    runMuseStressTest,
  } = useSimulation();

  const providerLabel =
    museGatewayStatus?.activeProvider === 'muse-external-api'
      ? `EXTERNAL MUSE API (${museGatewayStatus.externalMuseHost ?? 'CONFIGURED'})`
      : museGatewayStatus?.activeProvider === 'gemini-muse-gateway'
        ? 'BUILT-IN MUSE EMBER GATEWAY'
        : 'UNCONFIGURED — LOCAL FALLBACK';

  return (
    <div className="grid grid-cols-12 gap-4 h-full">
      <Panel padding="lg" className="col-span-12 lg:col-span-7 flex flex-col justify-between overflow-y-auto alumni-scroll">
        <div>
          <PanelHeader
            title="NETWORK & MUSE API GATEWAY"
            right={
              <StatusLabel tone={offlineMode ? 'caution' : museConnected ? 'nominal' : 'caution'}>
                {offlineMode
                  ? 'OFFLINE LOCAL MODE'
                  : museConnected
                    ? 'MUSE — CONNECTED'
                    : 'DEMO DRIVER — Muse not connected yet'}
              </StatusLabel>
            }
          />

          <SubCard className="p-4 mb-4 flex items-center justify-between gap-4 border-alumni-cyan/28">
            <div className="flex items-center gap-3">
              {offlineMode ? (
                <WifiOff className="w-7 h-7 text-alumni-caution shrink-0" />
              ) : (
                <Wifi className="w-7 h-7 text-alumni-cyan shrink-0" />
              )}
              <div>
                <div className="font-display text-sm font-bold text-alumni-text-strong">
                  {offlineMode
                    ? 'Offline Deterministic Simulation Active'
                    : museConnected
                      ? 'MUSE — CONNECTED (muse-ember-1.0)'
                      : 'DEMO DRIVER — Waiting for first live Muse decision'}
                </div>
                <div className="text-xs text-alumni-text-secondary mt-0.5">
                  {offlineMode
                    ? 'Remote API calls disabled ($0.00 spend). Vehicle relies on cached known-road records and local fallback controller.'
                    : 'Server endpoint /api/muse/decide reads MODEL_API_KEY strictly from environment secrets (never in client code) and calls https://api.meta.ai/v1 with model muse-ember-1.0.'}
                </div>
              </div>
            </div>
            <ActionButton
              variant={offlineMode ? 'primary' : 'caution'}
              size="md"
              onClick={() => setOfflineMode(!offlineMode)}
            >
              {offlineMode ? 'RECONNECT NETWORK' : 'SIMULATE OFFLINE'}
            </ActionButton>
          </SubCard>

          <MetricRow
            label="Active Muse API Provider"
            value={providerLabel}
            tone={museConnected && !offlineMode ? 'nominal' : 'caution'}
          />
          <MetricRow
            label="Muse Ember 1.0 Endpoint"
            value={
              museGatewayStatus?.externalMuseConfigured
                ? `${museGatewayStatus.externalMuseHost}/v1 (${museGatewayStatus.externalMuseModel})`
                : `${museGatewayStatus?.externalMuseHost ?? 'api.meta.ai'}/v1 (${museGatewayStatus?.externalMuseModel ?? 'muse-ember-1.0'}) — set MODEL_API_KEY in Secrets`
            }
            tone={museGatewayStatus?.externalMuseConfigured ? 'cyan' : 'muted'}
          />
          <MetricRow label="Last Decision Latency" value={`${lastDecisionLatencyMs} ms`} />
          <MetricRow label="Cached Known-Road Cache" value={`${roadMemoryRecord.recordId} (LOCAL CACHE READY)`} tone="cyan" />
          <MetricRow label="Remote Calls / Fallback Calls" value={`${budget.remoteCalls} remote · ${budget.fallbackCalls} local`} />

          {museGatewayStatus?.externalMuseConfigWarning && (
            <SubCard className="mt-3 p-2.5 text-xs border-alumni-caution/50 bg-alumni-caution-bg/50">
              <div className="font-mono-num text-[10px] font-bold text-alumni-caution">
                ENV CONFIG AUTO-CORRECTED
              </div>
              <div className="text-alumni-text-strong mt-0.5">
                {museGatewayStatus.externalMuseConfigWarning}
              </div>
            </SubCard>
          )}

          {lastMuseProbe && (
            <SubCard className="mt-3 p-2.5 text-xs border-alumni-cyan/28">
              <div className="flex items-center justify-between font-mono-num text-[10px]">
                <span className="text-alumni-text-muted">LAST LIVE MUSE API PROBE</span>
                <span className={lastMuseProbe.ok ? 'text-alumni-nominal' : 'text-alumni-caution'}>
                  {lastMuseProbe.ok ? `OK · ${lastMuseProbe.latencyMs}ms` : 'UPSTREAM ERROR'}
                </span>
              </div>
              <div className="text-alumni-text-strong mt-1">
                {lastMuseProbe.ok
                  ? `${lastMuseProbe.decision?.maneuver ?? 'LOCAL'} (${lastMuseProbe.decision?.targetSpeedMph ?? 0} MPH) — ${lastMuseProbe.decision?.rationale ?? 'Verified'}`
                  : lastMuseProbe.error}
              </div>
            </SubCard>
          )}

          {lastStressTest && (
            <SubCard className="mt-3 p-2.5 text-xs border-alumni-cyan/35">
              <div className="flex items-center justify-between font-mono-num text-[10px]">
                <span className="text-alumni-text-muted">
                  STRESS TEST ({lastStressTest.totalRequests} REQS · {lastStressTest.concurrency}x CONCURRENCY)
                </span>
                <span className={lastStressTest.ok ? 'text-alumni-nominal' : 'text-alumni-caution'}>
                  {lastStressTest.succeeded}/{lastStressTest.totalRequests} OK · {lastStressTest.failoverCount} FAILOVERS
                </span>
              </div>
              <div className="mt-1 font-mono-num text-[11px] text-alumni-cyan">
                LATENCY: MIN {lastStressTest.latencyStatsMs.min}ms · P50 {lastStressTest.latencyStatsMs.p50}ms · P95{' '}
                {lastStressTest.latencyStatsMs.p95}ms · MAX {lastStressTest.latencyStatsMs.max}ms
              </div>
              {lastStressTest.detectedProblems.length > 0 && (
                <div className="mt-1.5 space-y-1 text-[11px] text-alumni-caution">
                  {lastStressTest.detectedProblems.map((prob, idx) => (
                    <div key={idx}>• {prob}</div>
                  ))}
                </div>
              )}
            </SubCard>
          )}

          {lastMuseError && !lastMuseProbe?.error && (
            <div className="mt-2 text-[11px] font-mono-num text-alumni-caution">
              LAST GATEWAY NOTE: {lastMuseError}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-alumni-cyan/18">
          <ActionButton
            variant="caution"
            size="sm"
            disabled={stressTesting || offlineMode}
            onClick={() => void runMuseStressTest(true)}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${stressTesting ? 'animate-spin' : ''}`} />
            {stressTesting ? 'STRESS TESTING…' : 'STRESS TEST API'}
          </ActionButton>
          <ActionButton
            variant="secondary"
            size="sm"
            disabled={museProbing || offlineMode}
            onClick={() => void probeMuseApi()}
          >
            <Radio className="w-3.5 h-3.5" />
            {museProbing ? 'PROBING MUSE API…' : 'TEST MUSE API'}
          </ActionButton>
        </div>
      </Panel>

      <Panel as="aside" padding="lg" className="col-span-12 lg:col-span-5 flex flex-col justify-between overflow-y-auto alumni-scroll">
        <div>
          <PanelHeader
            title="REDUNDANT COMPUTING ARCHITECTURE"
            right={
              <StatusLabel tone="cyan">
                FAILOVERS: {museGatewayStatus?.redundantArchitecture?.totalFailovers ?? 0}
              </StatusLabel>
            }
          />
          <div className="space-y-2.5 text-xs text-alumni-text-secondary">
            {(museGatewayStatus?.redundantArchitecture?.nodes ?? []).map((node) => (
              <SubCard key={node.id}>
                <div className="flex items-center justify-between gap-2">
                  <div className="font-display font-bold text-alumni-cyan">
                    {node.role.replace('_', ' ')} · {node.label}
                  </div>
                  <StatusLabel
                    tone={
                      node.status === 'ONLINE'
                        ? 'nominal'
                        : node.status === 'STANDBY'
                          ? 'cyan'
                          : 'caution'
                    }
                  >
                    {node.status}
                  </StatusLabel>
                </div>
                <div className="mt-1 font-mono-num text-[10px] text-alumni-text-muted">
                  OK: {node.successCount} · ERR: {node.errorCount}
                  {node.lastLatencyMs !== null ? ` · LAST ${node.lastLatencyMs}ms` : ''}
                </div>
                {node.lastError && (
                  <div className="mt-1 text-[11px] text-alumni-caution break-words">
                    {node.lastError}
                  </div>
                )}
              </SubCard>
            ))}

            <SubCard>
              <div className="font-display font-bold text-alumni-cyan mb-1">
                Private Blockchain Map (Zero-Hallucination Edge Lock)
              </div>
              Oakland Marathon to San Francisco Wharf spatial blocks remain verified locally so Muse and Node C maintain exact lane/speed control even if external APIs rate-limit or fail.
            </SubCard>
          </div>
        </div>
      </Panel>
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
      <Panel padding="lg" className="col-span-12 lg:col-span-6 flex flex-col justify-between overflow-y-auto alumni-scroll">
        <div>
          <PanelHeader
            title="DATA-SHARING PREFERENCES"
            right={<StatusLabel tone="cyan">OWNER CONTROLLED</StatusLabel>}
          />
          <p className="text-xs text-alumni-text-secondary mb-3">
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
                <SubCard key={item.key} className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-display text-xs font-bold text-alumni-text-strong">{item.label}</div>
                    <div className="text-[11px] text-alumni-text-muted mt-0.5">{item.desc}</div>
                  </div>
                  <ActionButton
                    size="xs"
                    pill
                    active={enabled}
                    onClick={() => toggleDataPref(item.key)}
                  >
                    {enabled ? 'ALLOWED' : 'BLOCKED'}
                  </ActionButton>
                </SubCard>
              );
            })}
          </div>
        </div>
      </Panel>

      <Panel padding="lg" className="col-span-12 lg:col-span-6 flex flex-col justify-between overflow-y-auto alumni-scroll">
        <div>
          <PanelHeader
            title="MUSE EMBER API BUDGET ($10 CEILING)"
            right={
              <StatusLabel
                tone={
                  budget.status === 'HEALTHY'
                    ? 'nominal'
                    : budget.status === 'WARNING'
                      ? 'caution'
                      : 'critical'
                }
              >
                {budget.status}
              </StatusLabel>
            }
          />

          <SubCard className="p-3.5 mb-3 border-alumni-cyan/28">
            <div className="flex items-baseline justify-between">
              <div>
                <div className="text-[10px] font-mono-num text-alumni-text-muted">ESTIMATED PROJECT SPEND</div>
                <div className="font-display text-2xl font-bold text-alumni-cyan font-mono-num">
                  ${budget.projectSpendUsd.toFixed(5)}
                  <span className="text-xs text-alumni-text-muted ml-1.5">
                    / ${budget.projectCeilingUsd.toFixed(2)}
                  </span>
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] font-mono-num text-alumni-text-muted">THIS SESSION</div>
                <div className="font-mono-num text-sm font-bold text-alumni-text-strong">
                  ${budget.sessionSpendUsd.toFixed(5)}
                </div>
              </div>
            </div>

            <div className="mt-3">
              <ProgressBar
                percent={Math.max(1.5, spendPct)}
                heightClass="h-3"
                markers={[
                  { percent: warningPct, colorClass: 'bg-alumni-caution', title: 'Warning threshold ($7.50)' },
                  { percent: softCapPct, colorClass: 'bg-alumni-critical', title: 'Final testing reserve ($8.50 soft cap)' },
                ]}
              />
            </div>

            <div className="flex items-center justify-between text-[10px] font-mono-num text-alumni-text-muted mt-1.5">
              <span>$0.00</span>
              <span className="text-alumni-caution">WARN $7.50</span>
              <span className="text-alumni-critical">RESERVE $8.50</span>
              <span>CEILING $10.00</span>
            </div>
          </SubCard>

          <MetricRow label="Project Spending Ceiling" value={`$${budget.projectCeilingUsd.toFixed(2)} USD`} tone="cyan" />
          <MetricRow label="Final-Testing Reserve" value={`$${budget.finalTestingReserveUsd.toFixed(2)} USD (locks remote at $8.50)`} />
          <MetricRow label="Total Token Usage" value={`${budget.totalPromptTokens.toLocaleString()} in · ${budget.totalOutputTokens.toLocaleString()} out`} />
          <MetricRow label="Model Calls (Remote / Fallback)" value={`${budget.remoteCalls} remote · ${budget.fallbackCalls} deterministic`} />
          <MetricRow label="Reconciliation Delay Buffer" value={`+${budget.reconciliationBufferPct}% conservative estimate`} tone="caution" />
        </div>

        <div className="flex items-center justify-between gap-2 pt-3 border-t border-alumni-cyan/18">
          <ActionButton size="xs" variant="ghost" onClick={resetSessionBudget}>
            RESET SESSION COUNTER
          </ActionButton>
          <ActionButton variant="primary" size="sm" pill onClick={() => setActiveScreen(14)}>
            INSPECT MODEL CALL LOG › 14
          </ActionButton>
        </div>
      </Panel>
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
    <Panel padding="lg" className="h-full flex flex-col min-h-0">
      <PanelHeader
        title="DATA ACCESS LOG · MODEL CALL TRACE · DRIVING EVENTS"
        right={
          <>
            {(
              [
                ['MODEL', `MODEL TRACE (${traces.length})`],
                ['EVENTS', `DRIVING EVENTS (${events.length})`],
                ['ACCESS', `DATA ACCESS (${accessLogs.length})`],
              ] as const
            ).map(([id, label]) => (
              <ActionButton key={id} size="xs" active={tab === id} onClick={() => setTab(id)}>
                {label}
              </ActionButton>
            ))}
          </>
        }
      />

      <div className="flex items-center justify-between text-[11px] font-mono-num text-alumni-text-muted pb-2 mb-2 border-b border-alumni-cyan/15 shrink-0">
        <span>
          COMBINED MODEL USAGE: {budget.totalCalls} CALLS ·{' '}
          {(budget.totalPromptTokens + budget.totalOutputTokens).toLocaleString()} TOKENS
        </span>
        <span className="text-alumni-cyan">
          ESTIMATED PROJECT SPEND: ${budget.projectSpendUsd.toFixed(5)} / ${budget.projectCeilingUsd.toFixed(2)}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto alumni-scroll">
        {tab === 'MODEL' && (
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-alumni-surface text-[10px] font-mono-num text-alumni-text-muted border-b border-alumni-cyan/25">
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
            <tbody className="font-mono-num divide-y divide-alumni-cyan/10">
              {traces.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-alumni-text-muted">
                    No Muse Ember model calls recorded yet. Start a simulation on Screen 16 or click Query Muse on Screen 17.
                  </td>
                </tr>
              ) : (
                traces.map((t) => (
                  <tr key={t.id} className="hover:bg-alumni-surface-hover">
                    <td className="py-2 px-2 whitespace-nowrap">
                      <div className="text-alumni-cyan">{t.id}</div>
                      <div className="text-[10px] text-alumni-text-muted">{t.timestampIso.slice(11, 19)}</div>
                    </td>
                    <td className="py-2 px-2 uppercase text-[11px]">{t.scenarioId}</td>
                    <td className="py-2 px-2">
                      <div className="text-alumni-text-strong">{t.model}</div>
                      <div className="text-[10px] text-alumni-text-muted">{t.source}</div>
                    </td>
                    <td className="py-2 px-2">
                      <div className="text-alumni-cyan font-semibold">{t.maneuver}</div>
                      <div className="text-[10px] text-alumni-text max-w-xs truncate">{t.rationale}</div>
                    </td>
                    <td className="py-2 px-2">
                      <span className={t.overridden ? 'text-alumni-caution' : 'text-alumni-nominal'}>
                        {t.safetyStatus}
                      </span>
                    </td>
                    <td className="py-2 px-2 text-right">{t.promptTokens + t.outputTokens}</td>
                    <td className="py-2 px-2 text-right">{t.latencyMs}ms</td>
                    <td className="py-2 px-2 text-right text-alumni-cyan">${t.estimatedCostUsd.toFixed(6)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}

        {tab === 'EVENTS' && (
          <div className="space-y-2 pr-1">
            {events.length === 0 ? (
              <div className="py-8 text-center text-xs font-mono-num text-alumni-text-muted">
                No driving events recorded yet. Load or start a scenario to populate the trace.
              </div>
            ) : (
              events.map((ev) => (
                <SubCard key={ev.id} className="p-2.5 flex items-start justify-between gap-3 text-xs">
                  <div>
                    <div className="flex items-center gap-2 font-mono-num text-[10px]">
                      <span className="text-alumni-cyan">{ev.id}</span>
                      <span className="text-alumni-text-muted">{ev.category}</span>
                      <span
                        className={
                          ev.severity === 'CRITICAL'
                            ? 'text-alumni-critical'
                            : ev.severity === 'WARN'
                              ? 'text-alumni-caution'
                              : 'text-alumni-nominal'
                        }
                      >
                        {ev.severity}
                      </span>
                    </div>
                    <div className="font-semibold text-alumni-text-strong mt-0.5">{ev.title}</div>
                    <div className="text-alumni-text-secondary text-[11px]">{ev.detail}</div>
                  </div>
                  <div className="font-mono-num text-[10px] text-alumni-text-muted shrink-0">
                    {ev.timestampIso.slice(11, 19)}
                  </div>
                </SubCard>
              ))
            )}
          </div>
        )}

        {tab === 'ACCESS' && (
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-alumni-surface text-[10px] font-mono-num text-alumni-text-muted border-b border-alumni-cyan/25">
              <tr>
                <th className="py-2 px-2">LOG ID</th>
                <th className="py-2 px-2">TIMESTAMP</th>
                <th className="py-2 px-2">PARTY / MODULE</th>
                <th className="py-2 px-2">DATA CATEGORY</th>
                <th className="py-2 px-2">SCOPE</th>
                <th className="py-2 px-2 text-right">DECISION</th>
              </tr>
            </thead>
            <tbody className="font-mono-num divide-y divide-alumni-cyan/10">
              {accessLogs.map((log) => (
                <tr key={log.id} className="hover:bg-alumni-surface-hover">
                  <td className="py-2 px-2 text-alumni-cyan">{log.id}</td>
                  <td className="py-2 px-2 text-alumni-text-muted">{log.timestampIso.slice(11, 19)}</td>
                  <td className="py-2 px-2">{log.partyRole}</td>
                  <td className="py-2 px-2 text-alumni-text-strong">{log.dataCategory}</td>
                  <td className="py-2 px-2 text-alumni-text-secondary">{log.consentScope}</td>
                  <td className="py-2 px-2 text-right">
                    <span className={log.decision === 'ALLOWED' ? 'text-alumni-nominal' : 'text-alumni-caution'}>
                      {log.decision}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Panel>
  );
};

/* =========================================================================
   SCREEN 15 — SECURITY + SOFTWARE (Integrity Checks + Model Adapter + Road Ledger)
   ========================================================================= */
export const Screen15SecuritySoftware: React.FC = () => {
  const {
    adapterMode,
    setAdapterMode,
    museGatewayStatus,
    museProbing,
    lastMuseProbe,
    probeMuseApi,
    roadMemoryRecord,
    roadLedger,
    blockchainMarkers,
    verifyRoadMemoryNow,
    lastSafetyValidation,
  } = useSimulation();

  const extConfigured = Boolean(museGatewayStatus?.externalMuseConfigured);

  const adapterOptions: Array<{
    id: MuseAdapterMode;
    name: string;
    badge?: string;
    detail: string;
  }> = [
    {
      id: 'muse-ember-api',
      name: `Muse Ember · ${museGatewayStatus?.externalMuseModel ?? 'muse-ember-1.0'} (${museGatewayStatus?.externalMuseHost ?? 'api.meta.ai'})`,
      badge: extConfigured ? `READY · ${museGatewayStatus?.externalMuseHost}` : 'SET MODEL_API_KEY',
      detail:
        'Connects server-side to https://api.meta.ai/v1/chat/completions using model muse-ember-1.0 (or custom MODEL_BASE_URL / MODEL_ID) with MODEL_API_KEY in Settings > Secrets.',
    },
    {
      id: 'muse-ember-lite',
      name: 'Muse Ember · Low-Latency Flash Lite Gateway',
      badge: museGatewayStatus?.geminiConfigured ? 'READY' : 'UNCONFIGURED',
      detail:
        'Built-in server-side structured JSON maneuver adapter optimized for minimal latency and lowest token cost within the $10 budget.',
    },
    {
      id: 'muse-ember-hydrogen',
      name: 'Muse Ember · Hydrogen Reasoning Gateway',
      badge: museGatewayStatus?.geminiConfigured ? 'READY' : 'UNCONFIGURED',
      detail:
        'Built-in server-side reasoning adapter with low-latency thinking level for multi-hazard urban conflicts.',
    },
    {
      id: 'local-deterministic',
      name: 'Muse Ember · Local Deterministic Controller',
      badge: 'OFFLINE $0',
      detail:
        'Zero-spend offline fallback controller executing deterministic lane, signal, and hazard avoidance locally.',
    },
  ];

  return (
    <div className="grid grid-cols-12 gap-4 h-full">
      <Panel padding="lg" className="col-span-12 lg:col-span-6 flex flex-col justify-between overflow-y-auto alumni-scroll">
        <div>
          <PanelHeader
            title="MUSE API ADAPTER & SOFTWARE STATE"
            right={
              <ActionButton
                size="xs"
                variant="secondary"
                disabled={museProbing}
                onClick={() => void probeMuseApi()}
              >
                <Radio className="w-3 h-3" />
                {museProbing ? 'PROBING…' : 'PROBE MUSE API'}
              </ActionButton>
            }
          />
          <MetricRow label="OS Build" value="ALUMNI OS 0.4.0-mvp (Honda Prelude UX)" tone="cyan" />
          <MetricRow label="Safety Supervisor Status" value={lastSafetyValidation.supervisorState} tone="nominal" />
          <MetricRow
            label="Muse API Endpoints"
            value="/api/muse/status · /api/muse/test · /api/muse/decide"
            tone="nominal"
          />
          <MetricRow
            label="Credential Boundary"
            value="SERVER SECRETS ONLY (MODEL_API_KEY / GEMINI_API_KEY)"
            tone="cyan"
          />

          {lastMuseProbe && (
            <SubCard className="mt-3 p-2.5 text-[11px] font-mono-num border-alumni-cyan/30">
              <div className="flex items-center justify-between">
                <span className="text-alumni-text-muted">LIVE PROBE RESULT</span>
                <span className={lastMuseProbe.ok ? 'text-alumni-nominal' : 'text-alumni-caution'}>
                  {lastMuseProbe.ok
                    ? `PASS · ${lastMuseProbe.latencyMs}ms · ${lastMuseProbe.provider}`
                    : `FAILED · ${lastMuseProbe.latencyMs}ms`}
                </span>
              </div>
              <div className="text-alumni-text-strong mt-1">
                {lastMuseProbe.ok
                  ? `${lastMuseProbe.decision?.maneuver ?? 'LOCAL'} @ ${lastMuseProbe.decision?.targetSpeedMph ?? 0} MPH — ${lastMuseProbe.decision?.rationale ?? 'Adapter ready'}`
                  : lastMuseProbe.error}
              </div>
            </SubCard>
          )}

          <div className="mt-4">
            <div className="text-[10px] font-mono-num tracking-wider text-alumni-text-muted mb-2">
              SELECT MUSE EMBER MODEL ADAPTER
            </div>
            <div className="space-y-2">
              {adapterOptions.map((opt) => {
                const active = adapterMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAdapterMode(opt.id)}
                    className={`w-full text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                      active
                        ? 'bg-alumni-cyan/14 border-alumni-cyan text-alumni-text-strong'
                        : 'bg-alumni-surface-elevated border-alumni-cyan/22 text-alumni-text-secondary hover:border-alumni-cyan/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-xs font-bold text-alumni-cyan">{opt.name}</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {opt.badge && (
                          <span className="text-[9px] font-mono-num px-1.5 py-0.5 rounded bg-alumni-rail border border-alumni-cyan/25 text-alumni-text-secondary">
                            {opt.badge}
                          </span>
                        )}
                        {active && <CheckCircle2 className="w-4 h-4 text-alumni-cyan" />}
                      </div>
                    </div>
                    <div className="text-[11px] text-alumni-text mt-1">{opt.detail}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </Panel>

      <Panel padding="lg" className="col-span-12 lg:col-span-6 flex flex-col min-h-0">
        <PanelHeader
          title="KNOWN-ROAD INTEGRITY & LOCAL LEDGER"
          right={
            <ActionButton size="xs" variant="secondary" onClick={verifyRoadMemoryNow}>
              <RefreshCw className="w-3 h-3" />
              VERIFY MANIFEST
            </ActionButton>
          }
        />

        <SubCard className="mb-3 shrink-0 font-mono-num text-[11px] space-y-1 border-alumni-cyan/28">
          <div className="flex justify-between">
            <span className="text-alumni-text-muted">ACTIVE RECORD</span>
            <span className="text-alumni-cyan">{roadMemoryRecord.recordId} (v{roadMemoryRecord.version})</span>
          </div>
          <div className="flex justify-between">
            <span className="text-alumni-text-muted">CONTENT HASH</span>
            <span className="text-alumni-nominal truncate ml-3">{roadMemoryRecord.contentHash}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-alumni-text-muted">SIGNED MANIFEST</span>
            <span className="text-alumni-text truncate ml-3">{roadMemoryRecord.manifestSignature}</span>
          </div>
        </SubCard>

        <div className="text-[10px] font-mono-num text-alumni-text-muted mb-1.5 shrink-0">
          PRIVATE BLOCKCHAIN MAP ({blockchainMarkers.filter((m) => m.verifiedByEgo).length}/{blockchainMarkers.length} SPATIAL BLOCKS VERIFIED · {roadLedger.length} LEDGER ENTRIES)
        </div>
        <div className="mb-2.5 grid grid-cols-2 gap-1.5 shrink-0 max-h-36 overflow-y-auto alumni-scroll pr-1">
          {blockchainMarkers.map((m) => (
            <div
              key={m.blockHeight}
              className={`px-2 py-1.5 rounded-md border text-[10px] font-mono-num ${
                m.verifiedByEgo
                  ? 'border-alumni-cyan/40 bg-alumni-cyan/8 text-alumni-text-strong'
                  : 'border-neutral-200 bg-neutral-50 text-neutral-500'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold">
                  #{m.blockHeight} · {m.mileLabel}
                </span>
                <span className={m.verifiedByEgo ? 'text-alumni-cyan font-bold' : 'text-neutral-400'}>
                  {m.verifiedByEgo ? 'VERIFIED' : 'AHEAD'}
                </span>
              </div>
              <div className="truncate text-[9px] mt-0.5">{m.locationLabel}</div>
              <div className="truncate text-[9px] text-neutral-500">PRIOR: {m.priorCarAction}</div>
            </div>
          ))}
        </div>
        <div className="flex-1 overflow-y-auto alumni-scroll space-y-1.5 pr-1">
          {roadLedger
            .slice()
            .reverse()
            .map((entry) => (
              <SubCard key={entry.seq} className="p-2.5 text-[11px]">
                <div className="flex items-center justify-between font-mono-num text-[10px]">
                  <span className="text-alumni-cyan">
                    #{entry.seq} · {entry.eventType}
                  </span>
                  <span className="text-alumni-text-muted">{entry.timestampIso.slice(11, 19)}</span>
                </div>
                <div className="text-alumni-text-strong mt-0.5">{entry.summary}</div>
                <div className="font-mono-num text-[9px] text-alumni-text-dim mt-0.5 truncate">
                  HASH {entry.entryHash} ← PREV {entry.previousHash.slice(0, 20)}…
                </div>
              </SubCard>
            ))}
        </div>
      </Panel>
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
    <Panel padding="lg" className="h-full flex flex-col min-h-0">
      <PanelHeader
        title="CONNECTED ECOSYSTEM — FEDERATED OEM & SIMULATION ARCHITECTURE"
        right={
          <>
            <ActionButton size="xs" active={view === 'COMBINED'} onClick={() => setView('COMBINED')}>
              OEM + SIMULATION VIEW
            </ActionButton>
            <ActionButton size="xs" active={view === 'SIMULATION'} onClick={() => setView('SIMULATION')}>
              SIMULATION PIPELINE FOCUS
            </ActionButton>
          </>
        }
      />

      <div className="flex-1 grid grid-cols-12 gap-4 min-h-0 overflow-y-auto alumni-scroll">
        {view === 'COMBINED' && (
          <Panel
            as="div"
            variant="subtle"
            padding="md"
            className="col-span-12 lg:col-span-6 flex flex-col justify-between"
          >
            <div>
              <div className="font-display text-xs font-bold text-alumni-cyan tracking-wider mb-3">
                OEM FEDERATION LAYER (PRESERVED RELATIONSHIPS)
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { title: 'Honda OEM Services', sub: 'Vehicle Identity · Warranty · Dealer API', status: 'FEDERATED' },
                  { title: 'Owner Consent Vault', sub: 'Zero-Trust Access · Data Preferences', status: 'ACTIVE' },
                  { title: 'Service & Dealer Network', sub: 'Screens 06–10 · Diagnostics & Booking', status: 'PLACEHOLDER' },
                  { title: 'Mobility, Sharing & Fleet', sub: 'Screens 21–29 · Digital Key & Fleet Ops', status: 'CONCEPT' },
                ].map((node) => (
                  <SubCard key={node.title}>
                    <div className="flex items-center justify-between gap-1">
                      <Network className="w-3.5 h-3.5 text-alumni-cyan" />
                      <StatusLabel tone="muted">{node.status}</StatusLabel>
                    </div>
                    <div className="font-display text-xs font-bold text-alumni-text-strong mt-1.5">
                      {node.title}
                    </div>
                    <div className="text-[11px] text-alumni-text-secondary mt-0.5">{node.sub}</div>
                  </SubCard>
                ))}
              </div>
            </div>

            <SubCard className="mt-3 border-alumni-cyan/35 text-center bg-alumni-rail">
              <div className="font-display text-xs font-bold text-alumni-cyan">
                ALUMNI OS AGNOSTIC CORE BUS
              </div>
              <div className="text-[11px] text-alumni-text mt-0.5">
                Mediates OEM services, owner privacy policy, and interchangeable AI driver adapters without vendor lock-in.
              </div>
            </SubCard>
          </Panel>
        )}

        <Panel
          as="div"
          variant="subtle"
          padding="md"
          className={`${
            view === 'COMBINED' ? 'col-span-12 lg:col-span-6' : 'col-span-12'
          } border-alumni-cyan/35 flex flex-col justify-between`}
        >
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="font-display text-xs font-bold text-alumni-cyan tracking-wider">
                MVP SIMULATION PIPELINE (SIMULATION ONLY)
              </div>
              <StatusLabel tone="caution">NO PHYSICAL ECU</StatusLabel>
            </div>

            <div className="space-y-2.5">
              <SubCard className="flex items-center justify-between gap-3 border-alumni-cyan/38">
                <div className="flex items-center gap-2.5">
                  <Cpu className="w-5 h-5 text-alumni-cyan shrink-0" />
                  <div>
                    <div className="font-display text-xs font-bold text-alumni-text-strong">
                      AI Provider Gateway — Muse Ember
                    </div>
                    <div className="text-[11px] text-alumni-text-secondary">
                      Server-side `/api/muse/decide` · Constrained maneuver JSON · $10 budget limiter
                    </div>
                  </div>
                </div>
                <StatusLabel tone={museConnected ? 'nominal' : 'caution'}>
                  {museConnected ? 'ONLINE' : 'FALLBACK'}
                </StatusLabel>
              </SubCard>

              <SubCard className="flex items-center justify-between gap-3 border-alumni-cyan/34">
                <div className="flex items-center gap-2.5">
                  <Database className="w-5 h-5 text-alumni-cyan shrink-0" />
                  <div>
                    <div className="font-display text-xs font-bold text-alumni-text-strong">
                      Known-Road Memory Client
                    </div>
                    <div className="text-[11px] text-alumni-text-secondary">
                      {roadMemoryRecord.recordId} · Local SHA-256 hash & signed manifest + append-only ledger
                    </div>
                  </div>
                </div>
                <StatusLabel tone={roadMemoryRecord.verified ? 'nominal' : 'critical'}>
                  {roadMemoryRecord.verified ? 'VERIFIED' : 'FAIL'}
                </StatusLabel>
              </SubCard>

              <SubCard className="flex items-center justify-between gap-3 border-alumni-cyan/34">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="w-5 h-5 text-alumni-nominal shrink-0" />
                  <div>
                    <div className="font-display text-xs font-bold text-alumni-text-strong">
                      Independent Safety Supervisor
                    </div>
                    <div className="text-[11px] text-alumni-text-secondary">
                      Rejects stale/unsafe commands · Enforces 6/8 camera quorum, TTC, lane clearance & safe stop
                    </div>
                  </div>
                </div>
                <StatusLabel tone="cyan">{lastSafetyValidation.supervisorState}</StatusLabel>
              </SubCard>

              <SubCard className="flex items-center justify-between gap-3 border-alumni-cyan/34">
                <div className="flex items-center gap-2.5">
                  <Lock className="w-5 h-5 text-alumni-caution shrink-0" />
                  <div>
                    <div className="font-display text-xs font-bold text-alumni-text-strong">
                      Simulated Vehicle Adapter ({vehicle.vehicleModel})
                    </div>
                    <div className="text-[11px] text-alumni-text-secondary">
                      Virtual 60fps Three.js controller · 8 virtual cameras · Strict isolation from physical Honda hardware
                    </div>
                  </div>
                </div>
                <StatusLabel tone="cyan">{vehicle.vehicleId}</StatusLabel>
              </SubCard>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-end gap-2">
            <ActionButton variant="primary" size="sm" pill onClick={() => setActiveScreen(16)}>
              RETURN TO DRIVE READY › 16
            </ActionButton>
          </div>
        </Panel>
      </div>
    </Panel>
  );
};

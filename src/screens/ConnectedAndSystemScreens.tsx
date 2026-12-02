import React from 'react';
import { Activity, Cpu, Lock, RefreshCw, ShieldCheck, Wifi, WifiOff } from 'lucide-react';
import { useSimulation } from '../context/SimulationContext';
import {
  ActionButton,
  CalloutBox,
  MetricRow,
  Panel,
  PanelHeader,
  ProgressBar,
  StatusLabel,
  SubCard,
} from '../design-system';

function formatGatewayNotice(raw: string): string {
  if (raw.includes('billing_not_configured')) {
    return 'Meta Muse API rejected your MODEL_API_KEY with HTTP 402 (billing_not_configured) — billing must be enabled on your Meta AI account/team. Hot standby or Edge Supervisor is handling driving decisions.';
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return 'Cloud AI quota limit reached (HTTP 429 RESOURCE_EXHAUSTED). Edge Supervisor is active until quota resets or billing is updated.';
  }
  if (raw.includes('503') || raw.includes('UNAVAILABLE')) {
    return 'Cloud AI standby is temporarily overloaded (HTTP 503 UNAVAILABLE). Edge Supervisor is active and will retry automatically.';
  }
  return raw;
}

export const Screen12Connectivity: React.FC = () => {
  const {
    adapterMode,
    setAdapterMode,
    museConnected,
    museGatewayStatus,
    lastMuseProbe,
    lastStressTest,
    lastMuseError,
    museProbing,
    stressTesting,
    offlineMode,
    setOfflineMode,
    probeMuseApi,
    runMuseStressTest,
    refreshMuseStatus,
  } = useSimulation();

  return (
    <div className="grid grid-cols-12 gap-4 h-full">
      <Panel padding="lg" className="col-span-12 lg:col-span-7 flex flex-col justify-between overflow-y-auto alumni-scroll">
        <div>
          <PanelHeader
            title="12 · META MUSE GATEWAY & CONNECTIVITY"
            right={
              <StatusLabel tone={offlineMode ? 'caution' : museConnected ? 'nominal' : 'caution'} boxed>
                {offlineMode ? 'OFFLINE EDGE' : museConnected ? 'GATEWAY ONLINE' : 'EDGE FALLBACK'}
              </StatusLabel>
            }
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mb-4">
            {(
              [
                ['muse-ember-api', 'Muse Wonder 1.0 API', 'Primary external inference'],
                ['muse-ember-lite', 'Muse Lite Profile', 'Low-latency urban profile'],
                ['muse-ember-hydrogen', 'Gemini Standby', 'Gemini 4 Hydrogen node'],
              ] as const
            ).map(([mode, title, sub]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setAdapterMode(mode)}
                className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                  adapterMode === mode
                    ? 'bg-cyan-50 border-cyan-600 text-neutral-950'
                    : 'bg-slate-50 border-neutral-200 text-neutral-700 hover:border-neutral-400'
                }`}
              >
                <div className="font-display text-xs font-bold">{title}</div>
                <div className="text-[10px] text-neutral-500 mt-0.5">{sub}</div>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 mb-4">
            <ActionButton
              variant="primary"
              size="sm"
              disabled={museProbing}
              onClick={() => void probeMuseApi()}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${museProbing ? 'animate-spin' : ''}`} />
              {museProbing ? 'PROBING…' : 'PROBE MUSE GATEWAY'}
            </ActionButton>
            <ActionButton
              variant="secondary"
              size="sm"
              disabled={stressTesting}
              onClick={() => void runMuseStressTest(true)}
            >
              <Activity className="w-3.5 h-3.5" />
              {stressTesting ? 'TESTING…' : 'RUN FAILOVER TEST'}
            </ActionButton>
            <ActionButton
              variant={offlineMode ? 'caution' : 'ghost'}
              size="sm"
              onClick={() => setOfflineMode(!offlineMode)}
            >
              {offlineMode ? <WifiOff className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5" />}
              {offlineMode ? 'OFFLINE MODE: ON' : 'OFFLINE MODE: OFF'}
            </ActionButton>
            <ActionButton variant="ghost" size="sm" onClick={() => void refreshMuseStatus()}>
              REFRESH
            </ActionButton>
          </div>

          {museGatewayStatus?.configWarning && (
            <CalloutBox title="CONFIG NORMALIZED" className="mb-3">
              {museGatewayStatus.configWarning}
            </CalloutBox>
          )}

          {lastMuseError && (
            <CalloutBox title="LAST GATEWAY NOTICE" className="mb-3">
              <div>{formatGatewayNotice(lastMuseError)}</div>
              <div className="mt-1 font-mono-num text-[10px] text-neutral-500 break-all">
                {lastMuseError}
              </div>
            </CalloutBox>
          )}

          {lastMuseProbe && (
            <SubCard className="mb-3">
              <div className="text-[10px] font-mono-num text-neutral-500 mb-1">LATEST PROBE</div>
              <MetricRow compact label="Provider" value={lastMuseProbe.provider} />
              <MetricRow compact label="Model" value={lastMuseProbe.modelUsed} />
              <MetricRow compact label="Latency" value={`${lastMuseProbe.latencyMs} ms`} tone="cyan" />
              <MetricRow
                compact
                label="Result"
                value={
                  lastMuseProbe.ok
                    ? 'VERIFIED'
                    : formatGatewayNotice(lastMuseProbe.error ?? 'FALLBACK')
                }
                tone={lastMuseProbe.ok ? 'nominal' : 'caution'}
              />
            </SubCard>
          )}

          {lastStressTest && (
            <SubCard>
              <div className="text-[10px] font-mono-num text-neutral-500 mb-1">FAILOVER STRESS TEST</div>
              <div className="text-xs text-neutral-800">{lastStressTest.summary}</div>
            </SubCard>
          )}
        </div>
      </Panel>

      <Panel padding="lg" className="col-span-12 lg:col-span-5 flex flex-col justify-between overflow-y-auto alumni-scroll">
        <div>
          <PanelHeader title="REDUNDANT COMPUTE NODES" />
          <div className="space-y-2.5">
            {(museGatewayStatus?.nodes ?? []).map((node) => (
              <SubCard key={node.id}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-xs font-bold text-neutral-900">{node.label}</span>
                  <StatusLabel
                    tone={
                      node.status === 'ONLINE'
                        ? 'nominal'
                        : node.status === 'DEGRADED'
                          ? 'caution'
                          : 'muted'
                    }
                    boxed
                  >
                    {node.status}
                  </StatusLabel>
                </div>
                <div className="mt-1 font-mono-num text-[10px] text-neutral-500">
                  ROLE: {node.role} · OK {node.successCount} / ERR {node.errorCount}
                  {node.lastLatencyMs !== null ? ` · ${node.lastLatencyMs}ms` : ''}
                </div>
                {node.lastError && (
                  <div className="mt-1.5 font-mono-num text-[10px] text-amber-700 break-words">
                    {formatGatewayNotice(node.lastError)}
                  </div>
                )}
              </SubCard>
            ))}
          </div>
        </div>
        <CalloutBox className="mt-3">
          Server-side Muse proxy automatically fails over from Meta Muse API to Gemini Standby and deterministic local Edge Supervisor.
        </CalloutBox>
      </Panel>
    </div>
  );
};

export const Screen13PrivacyAndBudget: React.FC = () => {
  const { dataPrefs, toggleDataPref, budget, resetSessionBudget } = useSimulation();

  return (
    <div className="grid grid-cols-12 gap-4 h-full">
      <Panel padding="lg" className="col-span-12 md:col-span-6 flex flex-col justify-between">
        <div>
          <PanelHeader title="13 · YOUR VEHICLE. YOUR DATA." />
          <div className="space-y-2">
            {(
              [
                ['location', 'Precise Corridor Telemetry', 'Share live SF GPS coordinates with fleet'],
                ['drivingBehavior', 'Safety Supervisor Diagnostics', 'Retain maneuver & braking envelopes'],
                ['diagnostics', 'Battery & Thermal Health', 'Pre-emptive Prelude drivetrain diagnostics'],
                ['cabinMedia', 'Cabin Media Preferences', 'Sync station & volume profiles'],
              ] as const
            ).map(([key, label, desc]) => (
              <button
                key={key}
                type="button"
                onClick={() => toggleDataPref(key)}
                className="w-full p-3 rounded-lg border border-neutral-200 bg-slate-50 hover:border-cyan-600 flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <div>
                  <div className="text-xs font-semibold text-neutral-900">{label}</div>
                  <div className="text-[11px] text-neutral-500">{desc}</div>
                </div>
                <StatusLabel tone={dataPrefs[key] ? 'nominal' : 'muted'} boxed>
                  {dataPrefs[key] ? 'SHARED' : 'PRIVATE'}
                </StatusLabel>
              </button>
            ))}
          </div>
        </div>
        <CalloutBox>
          API credentials and personal access tokens remain isolated on the backend server.
        </CalloutBox>
      </Panel>

      <Panel padding="lg" className="col-span-12 md:col-span-6 flex flex-col justify-between">
        <div>
          <PanelHeader
            title="SESSION COMPUTE BUDGET"
            right={
              <ActionButton size="xs" onClick={resetSessionBudget}>
                RESET
              </ActionButton>
            }
          />
          <SubCard className="mb-4">
            <div className="flex items-baseline justify-between mb-2">
              <span className="font-mono-num text-2xl font-bold text-neutral-950">
                ${budget.spentUsd.toFixed(4)}
              </span>
              <span className="font-mono-num text-xs text-neutral-500">
                of ${budget.limitUsd.toFixed(2)} cap
              </span>
            </div>
            <ProgressBar
              value={budget.spentUsd}
              max={budget.limitUsd}
              tone={budget.softCapReached ? 'caution' : 'cyan'}
            />
          </SubCard>
          <MetricRow label="Model Calls This Session" value={budget.callCount} />
          <MetricRow label="Soft Reserve Threshold" value={`$${budget.softCapUsd.toFixed(2)}`} />
          <MetricRow label="Remaining Headroom" value={`$${budget.remainingUsd.toFixed(4)}`} tone="nominal" />
        </div>
      </Panel>
    </div>
  );
};

export const Screen14DataAccessLog: React.FC = () => {
  const { traces, events, accessLogs } = useSimulation();

  return (
    <div className="grid grid-cols-12 gap-4 h-full">
      <Panel padding="lg" className="col-span-12 lg:col-span-6 flex flex-col min-h-0">
        <PanelHeader title="14 · MODEL TRACE & EVENTS" />
        <div className="flex-1 overflow-y-auto alumni-scroll space-y-2">
          {traces.length === 0 ? (
            <div className="text-xs text-neutral-500 py-4">
              No remote model traces recorded yet. Start driving or query Muse from Visualizer.
            </div>
          ) : (
            traces.map((t) => (
              <SubCard key={t.id} className="p-2.5">
                <div className="flex items-center justify-between text-[11px] font-mono-num">
                  <span className="font-bold text-neutral-900">{t.maneuver}</span>
                  <span className="text-cyan-700">{t.latencyMs} ms</span>
                </div>
                <div className="text-[10px] font-mono-num text-neutral-500 mt-0.5">
                  {t.provider} · {t.model} · {t.targetSpeedMph} MPH
                </div>
              </SubCard>
            ))
          )}
          {events.map((ev) => (
            <div key={ev.id} className="px-2.5 py-2 rounded border border-neutral-200 text-xs">
              <span className="font-mono-num text-[10px] font-bold text-cyan-700 mr-2">
                {ev.category}
              </span>
              <span className="text-neutral-800">{ev.message}</span>
            </div>
          ))}
        </div>
      </Panel>

      <Panel padding="lg" className="col-span-12 lg:col-span-6 flex flex-col min-h-0">
        <PanelHeader title="DATA ACCESS AUDIT LOG" />
        <div className="flex-1 overflow-y-auto alumni-scroll space-y-2">
          {accessLogs.map((log) => (
            <SubCard key={log.id} className="p-2.5 flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-neutral-900">{log.consumer}</div>
                <div className="text-[11px] text-neutral-500">{log.scope}</div>
              </div>
              <StatusLabel tone={log.allowed ? 'nominal' : 'muted'} boxed>
                {log.allowed ? 'ALLOWED' : 'BLOCKED'}
              </StatusLabel>
            </SubCard>
          ))}
        </div>
      </Panel>
    </div>
  );
};

export const Screen15SecuritySoftware: React.FC = () => {
  const { roadMemoryRecord, verifyRoadMemoryNow, cameras, restoreAllCameras } = useSimulation();
  const healthyCount = cameras.filter((c) => c.health === 'HEALTHY').length;

  return (
    <div className="grid grid-cols-12 gap-4 h-full">
      <Panel padding="lg" className="col-span-12 md:col-span-6 flex flex-col justify-between">
        <div>
          <PanelHeader
            title="15 · SECURITY + SOFTWARE MANIFEST"
            right={<StatusLabel tone="nominal" boxed>SIGNED</StatusLabel>}
          />
          <MetricRow label="OS Kernel" value="ALUMNI OS v0.9-prelude" />
          <MetricRow label="Safety Supervisor" value="Deterministic Hard-Gate v1.2" tone="nominal" />
          <MetricRow label="Road-Memory Block" value={`#${roadMemoryRecord.blockHeight}`} tone="cyan" />
          <MetricRow label="Manifest Hash" value={`${roadMemoryRecord.contentHash.slice(0, 22)}…`} />
          <MetricRow label="Camera Quorum" value={`${healthyCount} / ${cameras.length} HEALTHY`} />
          <div className="mt-4 flex flex-wrap gap-2">
            <ActionButton variant="primary" size="sm" onClick={verifyRoadMemoryNow}>
              <ShieldCheck className="w-3.5 h-3.5" />
              VERIFY MANIFEST
            </ActionButton>
            <ActionButton variant="secondary" size="sm" onClick={restoreAllCameras}>
              <Cpu className="w-3.5 h-3.5" />
              RESTORE ALL 8 CAMERAS
            </ActionButton>
          </div>
        </div>
      </Panel>

      <Panel padding="lg" className="col-span-12 md:col-span-6 flex flex-col justify-between">
        <div>
          <PanelHeader title="ACTUATOR BOUNDARY ISOLATION" />
          <SubCard className="mb-3 flex items-start gap-2.5">
            <Lock className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <div className="text-xs text-neutral-700 leading-relaxed">
              Muse Ember inference is strictly advisory and runs in simulation-only mode. Physical steering, braking, and propulsion are gated behind deterministic Safety Supervisor invariants.
            </div>
          </SubCard>
        </div>
      </Panel>
    </div>
  );
};

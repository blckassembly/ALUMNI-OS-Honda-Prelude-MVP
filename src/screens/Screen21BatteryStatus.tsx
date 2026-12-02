import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BatteryCharging,
  Gauge,
  Navigation,
  PlugZap,
  ShieldCheck,
  X,
  Zap,
} from 'lucide-react';
import { useSimulation } from '../context/SimulationContext';
import type { DriveMode } from '../../packages/vehicle-adapter';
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

const PACK_CAPACITY_KWH = 68.0;
const BASE_EFFICIENCY_MI_PER_KWH = 3.2;
const CRITICAL_BATTERY_THRESHOLD_PCT = 15;

const MODE_RANGE_MULTIPLIER: Record<DriveMode, number> = {
  ECO: 1.08,
  COMFORT: 1.0,
  SPORT: 0.91,
};

type ChargerType = 'AC_L2' | 'DC_FAST';

export const Screen21BatteryStatus: React.FC = () => {
  const {
    vehicle,
    simStatus,
    setDriveMode,
    totalRouteMeters,
    originAddress,
    destinationAddress,
    setActiveScreen,
  } = useSimulation();

  const [chargeLimitPct, setChargeLimitPct] = useState<80 | 90 | 100>(90);
  const [chargerType, setChargerType] = useState<ChargerType>('DC_FAST');
  const [isPluggedIn, setIsPluggedIn] = useState(false);
  const [chargedBonusPct, setChargedBonusPct] = useState(0);
  const [lowReserveSimActive, setLowReserveSimActive] = useState(false);
  const [lowBatteryDismissed, setLowBatteryDismissed] = useState(false);

  const isParked = simStatus !== 'RUNNING' && vehicle.speedMph < 0.5;
  const baseBatteryPct = lowReserveSimActive ? 12 : vehicle.batteryPct;
  const effectiveBatteryPct = Math.min(100, Math.round(baseBatteryPct + chargedBonusPct));
  const activelyCharging = isParked && isPluggedIn && effectiveBatteryPct < chargeLimitPct;
  const isCriticalLowBattery = effectiveBatteryPct < CRITICAL_BATTERY_THRESHOLD_PCT;

  // Automatically unplug if user starts driving
  useEffect(() => {
    if (!isParked && isPluggedIn) {
      setIsPluggedIn(false);
    }
  }, [isParked, isPluggedIn]);

  // Reset alert dismissal once charge recovers to 15% or higher
  useEffect(() => {
    if (!isCriticalLowBattery && lowBatteryDismissed) {
      setLowBatteryDismissed(false);
    }
  }, [isCriticalLowBattery, lowBatteryDismissed]);

  // Simulate steady charge progression while plugged in and below target limit
  useEffect(() => {
    if (!activelyCharging) return;
    const stepMs = chargerType === 'DC_FAST' ? 1400 : 3500;
    const timer = window.setInterval(() => {
      setChargedBonusPct((prev) => {
        const nextPct = baseBatteryPct + prev + 1;
        return nextPct <= chargeLimitPct ? prev + 1 : prev;
      });
    }, stepMs);
    return () => window.clearInterval(timer);
  }, [activelyCharging, chargerType, chargeLimitPct, baseBatteryPct]);

  const baseRangeMiles = Math.max(
    12,
    vehicle.rangeMiles * (effectiveBatteryPct / Math.max(1, vehicle.batteryPct))
  );
  const activeModeMultiplier = MODE_RANGE_MULTIPLIER[vehicle.driveMode];
  const estimatedRangeMiles = Math.round(baseRangeMiles * activeModeMultiplier);
  const storedEnergyKwh = ((effectiveBatteryPct / 100) * PACK_CAPACITY_KWH).toFixed(1);

  const remainingMeters = Math.max(0, totalRouteMeters - vehicle.distanceTraveledMeters);
  const remainingMiles = remainingMeters / 1609.344;
  const estimatedTripKwh = remainingMiles / (BASE_EFFICIENCY_MI_PER_KWH * activeModeMultiplier);
  const tripPctRequired = (estimatedTripKwh / PACK_CAPACITY_KWH) * 100;
  const projectedArrivalPct = Math.max(0, Math.round(effectiveBatteryPct - tripPctRequired));
  const projectedArrivalMiles = Math.max(0, Math.round(estimatedRangeMiles - remainingMiles));

  const chargerPowerKw = chargerType === 'DC_FAST' ? 148.5 : 11.2;
  const kwhNeededToLimit = Math.max(
    0,
    ((chargeLimitPct - effectiveBatteryPct) / 100) * PACK_CAPACITY_KWH
  );
  const minsToChargeLimit =
    kwhNeededToLimit <= 0
      ? 0
      : Math.max(1, Math.round((kwhNeededToLimit / chargerPowerKw) * 60));

  const instantPowerKw = activelyCharging
    ? `+${chargerPowerKw.toFixed(1)} kW`
    : simStatus === 'RUNNING' && vehicle.braking && vehicle.speedMph > 1
      ? `+${Math.min(42, Math.round(vehicle.speedMph * 1.4)).toFixed(1)} kW Regen`
      : simStatus === 'RUNNING' && vehicle.speedMph > 0.5
        ? `-${(vehicle.speedMph * 0.34 + 1.2).toFixed(1)} kW Draw`
        : '0.0 kW Idle';

  const chargingStatusLabel = !isParked
    ? vehicle.braking && vehicle.speedMph > 1
      ? 'Regenerative Braking'
      : isCriticalLowBattery
        ? 'Critical Low · Seek Charger'
        : 'Discharging · In Drive'
    : activelyCharging
      ? chargerType === 'DC_FAST'
        ? 'Charging · DC Fast'
        : 'Charging · Level 2 AC'
      : isPluggedIn && effectiveBatteryPct >= chargeLimitPct
        ? `Charge Complete · ${chargeLimitPct}% Limit`
        : isCriticalLowBattery
          ? 'Critical Low Battery'
          : 'Standby · Unplugged';

  const chargingTone = activelyCharging
    ? 'cyan'
    : !isParked && vehicle.braking && vehicle.speedMph > 1
      ? 'nominal'
      : isCriticalLowBattery
        ? 'critical'
        : effectiveBatteryPct <= 20
          ? 'caution'
          : 'muted';

  const showLowBatteryOverlay = isCriticalLowBattery && !lowBatteryDismissed;

  const handleToggleLowReserveSim = () => {
    setIsPluggedIn(false);
    setChargedBonusPct(0);
    setLowBatteryDismissed(false);
    setLowReserveSimActive((prev) => !prev);
  };

  const handleStartEmergencyDcCharge = () => {
    setChargerType('DC_FAST');
    setIsPluggedIn(true);
    setLowBatteryDismissed(true);
  };

  return (
    <div className="relative h-full min-h-0">
      <div className="grid grid-cols-12 gap-4 h-full min-h-0">
        {/* Left 7 Columns: Battery Charge Level & Charging Status */}
        <Panel
          padding="lg"
          className="col-span-12 lg:col-span-7 flex flex-col justify-between min-h-0 overflow-y-auto alumni-scroll"
        >
          <div>
            <PanelHeader
              title="Battery Charge & Charging Status"
              right={
                <div className="flex items-center gap-2">
                  <ActionButton
                    size="xs"
                    variant={lowReserveSimActive ? 'danger' : 'ghost'}
                    onClick={handleToggleLowReserveSim}
                  >
                    {lowReserveSimActive ? 'Restore Pack Level' : 'Simulate <15%'}
                  </ActionButton>
                  <StatusLabel tone={chargingTone} boxed>
                    {chargingStatusLabel}
                  </StatusLabel>
                </div>
              }
            />

            {/* Inline critical reminder if overlay was acknowledged while SOC stays < 15% */}
            {isCriticalLowBattery && lowBatteryDismissed && (
              <div
                role="status"
                className="mb-3 px-3 py-2 rounded-lg border border-alumni-critical/35 bg-alumni-critical-bg flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <AlertTriangle className="w-4 h-4 text-alumni-critical shrink-0" />
                  <span className="text-xs font-medium text-alumni-critical-soft truncate">
                    Critical battery reserve ({effectiveBatteryPct}% · {estimatedRangeMiles} mi remaining)
                  </span>
                </div>
                <ActionButton
                  size="xs"
                  variant="danger"
                  onClick={() => setLowBatteryDismissed(false)}
                >
                  Open Alert
                </ActionButton>
              </div>
            )}

            {/* Primary Charge Readout */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
              <SubCard className="sm:col-span-2 flex flex-col justify-between">
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-medium text-alumni-text-muted">
                      State of Charge
                    </div>
                    <div className="flex items-baseline gap-2 mt-1">
                      <span
                        className={`font-mono-num text-4xl font-bold tracking-tight ${
                          isCriticalLowBattery ? 'text-alumni-critical' : 'text-alumni-text-strong'
                        }`}
                      >
                        {effectiveBatteryPct}%
                      </span>
                      <span className="font-mono-num text-xs text-alumni-text-secondary">
                        {storedEnergyKwh} / {PACK_CAPACITY_KWH.toFixed(0)} kWh
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] font-medium text-alumni-text-muted">
                      Net Flow
                    </div>
                    <div className="font-mono-num text-sm font-semibold text-alumni-cyan mt-1">
                      {instantPowerKw}
                    </div>
                  </div>
                </div>

                <div className="mt-4">
                  <ProgressBar
                    percent={effectiveBatteryPct}
                    heightClass="h-3"
                    markers={[
                      {
                        percent: CRITICAL_BATTERY_THRESHOLD_PCT,
                        colorClass: 'bg-red-600',
                        title: 'Critical reserve 15%',
                      },
                      {
                        percent: chargeLimitPct,
                        colorClass: 'bg-neutral-900',
                        title: `Charge limit ${chargeLimitPct}%`,
                      },
                    ]}
                  />
                  <div className="flex items-center justify-between text-[11px] font-mono-num text-alumni-text-muted mt-1.5">
                    <span>0% · 15% Reserve</span>
                    <span>Target Limit: {chargeLimitPct}%</span>
                    <span>100%</span>
                  </div>
                </div>
              </SubCard>

              <SubCard className="flex flex-col justify-between">
                <div className="text-[11px] font-medium text-alumni-text-muted">
                  Estimated Range
                </div>
                <div className="my-1.5">
                  <span
                    className={`font-mono-num text-3xl font-bold ${
                      isCriticalLowBattery ? 'text-alumni-critical' : 'text-alumni-text-strong'
                    }`}
                  >
                    {estimatedRangeMiles}
                  </span>
                  <span className="font-mono-num text-xs text-alumni-text-secondary ml-1.5">
                    MI
                  </span>
                </div>
                <div className="text-[11px] text-alumni-text-secondary">
                  {vehicle.driveMode} mode · 3.2 mi/kWh
                </div>
              </SubCard>
            </div>

            {/* Interactive Charging Controls */}
            <SubCard className="mb-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-3 border-b border-neutral-200">
                <div className="flex items-center gap-2">
                  <PlugZap className="w-4 h-4 text-alumni-cyan shrink-0" />
                  <span className="font-display text-xs font-semibold text-alumni-text-strong">
                    Charging Controls
                  </span>
                </div>
                <span className="text-[11px] font-mono-num text-alumni-text-muted">
                  {!isParked
                    ? 'Park vehicle to connect charger'
                    : activelyCharging
                      ? `${minsToChargeLimit} min remaining to ${chargeLimitPct}%`
                      : isPluggedIn
                        ? `Maintaining ${chargeLimitPct}% target`
                        : 'Ready to plug in'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="text-[11px] font-medium text-alumni-text-muted mb-1.5">
                    Charger Profile
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <ActionButton
                      size="xs"
                      active={chargerType === 'AC_L2'}
                      onClick={() => setChargerType('AC_L2')}
                    >
                      Level 2 · 11.2 kW
                    </ActionButton>
                    <ActionButton
                      size="xs"
                      active={chargerType === 'DC_FAST'}
                      onClick={() => setChargerType('DC_FAST')}
                    >
                      DC Fast · 149 kW
                    </ActionButton>
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-medium text-alumni-text-muted mb-1.5">
                    Charge Limit Target
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {([80, 90, 100] as const).map((limit) => (
                      <ActionButton
                        key={limit}
                        size="xs"
                        active={chargeLimitPct === limit}
                        onClick={() => setChargeLimitPct(limit)}
                      >
                        {limit}%
                      </ActionButton>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-3 pt-3 border-t border-neutral-200 flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-alumni-text-secondary">
                  {activelyCharging
                    ? `Delivering ${chargerPowerKw.toFixed(1)} kW to Prelude pack`
                    : isPluggedIn
                      ? 'Connected · Target reached'
                      : 'Cable disconnected'}
                </div>
                <div className="flex items-center gap-2">
                  {chargedBonusPct > 0 && isParked && (
                    <ActionButton
                      size="xs"
                      variant="ghost"
                      onClick={() => {
                        setIsPluggedIn(false);
                        setChargedBonusPct(0);
                      }}
                    >
                      Reset Session
                    </ActionButton>
                  )}
                  <ActionButton
                    size="sm"
                    variant={isPluggedIn ? 'caution' : 'primary'}
                    disabled={!isParked}
                    onClick={() => setIsPluggedIn((v) => !v)}
                  >
                    <BatteryCharging className="w-3.5 h-3.5" />
                    {isPluggedIn ? 'Stop Charging' : 'Start Charging'}
                  </ActionButton>
                </div>
              </div>
            </SubCard>

            {/* Pack Electrical & Thermal Telemetry */}
            <div>
              <div className="text-[11px] font-semibold text-alumni-text-muted mb-1.5">
                High-Voltage Pack Telemetry
              </div>
              <MetricRow label="Architecture & Voltage" value="400V Class · 396 V Nominal" />
              <MetricRow
                label="Thermal Conditioning"
                value={
                  activelyCharging && chargerType === 'DC_FAST'
                    ? '34°C · Active Liquid Cooling'
                    : '28°C · Optimal'
                }
                tone="nominal"
              />
              <MetricRow label="Cell Imbalance Delta" value="0.008 V · Balanced" tone="nominal" />
              <MetricRow
                label="Regenerative Braking"
                value={
                  vehicle.braking && vehicle.speedMph > 1
                    ? 'Recovering Kinetic Energy'
                    : 'Standby · One-Pedal Ready'
                }
                tone={vehicle.braking && vehicle.speedMph > 1 ? 'cyan' : 'default'}
              />
            </div>
          </div>
        </Panel>

        {/* Right 5 Columns: Range Estimates & Route Reserve */}
        <Panel
          as="aside"
          padding="lg"
          className="col-span-12 lg:col-span-5 flex flex-col justify-between min-h-0 overflow-y-auto alumni-scroll"
        >
          <div>
            <PanelHeader
              title="Range Estimates & Route Reserve"
              right={<StatusLabel tone="cyan">{vehicle.driveMode} MODE</StatusLabel>}
            />

            {/* Drive Mode Impact on Range */}
            <div className="mb-4">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-alumni-text-muted mb-2">
                <Gauge className="w-3.5 h-3.5 text-alumni-cyan" />
                <span>Projected Range by Drive Mode</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(['ECO', 'COMFORT', 'SPORT'] as const).map((mode) => {
                  const modeMiles = Math.round(baseRangeMiles * MODE_RANGE_MULTIPLIER[mode]);
                  const selected = vehicle.driveMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setDriveMode(mode)}
                      className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                        selected
                          ? 'bg-alumni-cyan/10 border-alumni-cyan text-alumni-text-strong'
                          : 'bg-neutral-50 border-neutral-200 text-alumni-text hover:border-neutral-300'
                      }`}
                    >
                      <div className="font-mono-num text-[10px] font-semibold text-alumni-text-muted">
                        {mode}
                      </div>
                      <div className="font-mono-num text-lg font-bold text-alumni-text-strong mt-0.5">
                        {modeMiles} <span className="text-[10px] font-normal">mi</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Corridor Energy Projection */}
            <SubCard className="mb-4">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-alumni-text-strong mb-2">
                <Navigation className="w-3.5 h-3.5 text-alumni-cyan" />
                <span>Active San Francisco Corridor Reserve</span>
              </div>
              <MetricRow compact label="Origin" value={originAddress} />
              <MetricRow compact label="Destination" value={destinationAddress} />
              <MetricRow
                compact
                label="Remaining Route Distance"
                value={`${remainingMiles.toFixed(2)} mi`}
              />
              <MetricRow
                compact
                label="Estimated Trip Energy"
                value={`${estimatedTripKwh.toFixed(2)} kWh`}
                tone="cyan"
              />
              <MetricRow
                compact
                label="Projected Arrival Charge"
                value={`${projectedArrivalPct}% (${projectedArrivalMiles} mi)`}
                tone={
                  projectedArrivalPct < CRITICAL_BATTERY_THRESHOLD_PCT
                    ? 'critical'
                    : projectedArrivalPct >= 20
                      ? 'nominal'
                      : 'caution'
                }
              />
            </SubCard>

            <CalloutBox title="Single-Clock Range Sync">
              Range and battery depletion update directly from the Prelude&apos;s integrated distance clock ({vehicle.distanceTraveledMiles.toFixed(2)} mi driven).
            </CalloutBox>
          </div>

          <div className="mt-4 pt-3 border-t border-neutral-200 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] text-alumni-text-muted">
              <ShieldCheck className="w-3.5 h-3.5 text-alumni-nominal shrink-0" />
              <span>Pack warranty & health verified</span>
            </div>
            <div className="flex items-center gap-2">
              <ActionButton size="xs" variant="ghost" onClick={() => setActiveScreen(18)}>
                <Zap className="w-3 h-3" />
                Route
              </ActionButton>
              <ActionButton size="xs" variant="primary" onClick={() => setActiveScreen(16)}>
                Drive Cockpit
              </ActionButton>
            </div>
          </div>
        </Panel>
      </div>

      {/* Critical Low-Battery Notification Overlay (< 15% SOC) */}
      {showLowBatteryOverlay && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="low-battery-alert-title"
          className="absolute inset-0 z-30 flex items-center justify-center bg-neutral-950/35 backdrop-blur-[2px] p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-alumni-critical/40 bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-alumni-critical-bg border border-alumni-critical/25 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5 text-alumni-critical" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3
                      id="low-battery-alert-title"
                      className="font-display text-sm font-bold text-alumni-text-strong"
                    >
                      Critical Low Battery
                    </h3>
                    <StatusLabel tone="critical" boxed>
                      {effectiveBatteryPct}% SOC
                    </StatusLabel>
                  </div>
                  <p className="text-xs text-alumni-text-muted mt-0.5">
                    Charge level dropped below 15% reserve threshold
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLowBatteryDismissed(true)}
                aria-label="Dismiss low battery alert"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 rounded-lg border border-neutral-200 bg-neutral-50 p-3">
              <MetricRow
                compact
                label="Remaining Range"
                value={`${estimatedRangeMiles} mi (${storedEnergyKwh} kWh)`}
                tone="critical"
              />
              <MetricRow
                compact
                label="Route Remaining"
                value={`${remainingMiles.toFixed(2)} mi to destination`}
              />
              <MetricRow
                compact
                label="Recommended Action"
                value={isParked ? 'Connect DC Fast Charger (149 kW)' : 'Reroute to nearest DC Fast charger'}
                tone="cyan"
              />
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
              {vehicle.driveMode !== 'ECO' && (
                <ActionButton
                  size="sm"
                  variant="ghost"
                  onClick={() => setDriveMode('ECO')}
                >
                  Enable Eco Mode
                </ActionButton>
              )}
              <ActionButton
                size="sm"
                variant="ghost"
                onClick={() => setLowBatteryDismissed(true)}
              >
                Acknowledge
              </ActionButton>
              {isParked ? (
                <ActionButton
                  size="sm"
                  variant="danger"
                  onClick={handleStartEmergencyDcCharge}
                >
                  <BatteryCharging className="w-3.5 h-3.5" />
                  Start DC Fast Charge
                </ActionButton>
              ) : (
                <ActionButton
                  size="sm"
                  variant="danger"
                  onClick={() => {
                    setLowBatteryDismissed(true);
                    setActiveScreen(18);
                  }}
                >
                  <Navigation className="w-3.5 h-3.5" />
                  Find Charger on Route
                </ActionButton>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};


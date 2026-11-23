import React, { useState } from 'react';
import {
  Activity,
  Building2,
  Car,
  ChevronRight,
  Fingerprint,
  KeyRound,
  LayoutGrid,
  LifeBuoy,
  Network,
  Radio,
  ShieldCheck,
  Users,
  Wrench,
  Eye,
} from 'lucide-react';
import { useSimulation } from '../context/SimulationContext';
import { getScreenMeta, NAV_RAIL_ITEMS, SCREENS_META, type NavRailId } from '../data/screensMeta';

const NAV_ICONS: Record<NavRailId, React.ReactNode> = {
  OVERVIEW: <LayoutGrid className="w-4 h-4" />,
  SERVICE: <Wrench className="w-4 h-4" />,
  DEALER: <Building2 className="w-4 h-4" />,
  CONNECTED: <Radio className="w-4 h-4" />,
  PRIVACY: <Eye className="w-4 h-4" />,
  SECURITY: <ShieldCheck className="w-4 h-4" />,
  DRIVE: <Car className="w-4 h-4" />,
  IDENTITY: <Fingerprint className="w-4 h-4" />,
  ACCESS: <KeyRound className="w-4 h-4" />,
  RECOVERY: <LifeBuoy className="w-4 h-4" />,
  SHARING: <Users className="w-4 h-4" />,
  FLEET: <Activity className="w-4 h-4" />,
  OEM: <Network className="w-4 h-4" />,
};

interface AlumniShellProps {
  children: React.ReactNode;
  onHeaderAction?: (action: string) => void;
  activeHeaderAction?: string;
}

export const AlumniShell: React.FC<AlumniShellProps> = ({
  children,
  onHeaderAction,
  activeHeaderAction,
}) => {
  const {
    activeScreen,
    setActiveScreen,
    vehicle,
    simStatus,
    autonomyState,
    budget,
    scenarioDef,
  } = useSimulation();
  const [jumperOpen, setJumperOpen] = useState(false);

  const meta = getScreenMeta(activeScreen);

  const handleHeaderButton = (action: string) => {
    if (onHeaderAction) {
      onHeaderAction(action);
      return;
    }
    // Contextual navigation shortcuts for upper application header buttons
    if (action === 'DRIVE READY') setActiveScreen(16);
    else if (action === 'CLIMATE' || action === 'MEDIA') setActiveScreen(20);
    else if (action === 'ASSIST SETTINGS') setActiveScreen(15);
    else if (action === 'VIEW') setActiveScreen(17);
    else if (action === 'MUSE BUDGET' || action === 'CONSENT') setActiveScreen(13);
    else if (action === 'ACCESS LOG' || action === 'MODEL TRACE' || action === 'EVENTS') setActiveScreen(14);
    else if (action === 'VERIFY MANIFEST' || action === 'MUSE ADAPTER') setActiveScreen(15);
    else if (action === 'DIAGNOSTICS') setActiveScreen(7);
    else if (action === 'DEALER' || action === 'DEALERS') setActiveScreen(9);
    else if (action === 'HISTORY') setActiveScreen(8);
    else if (action === 'SCHEDULE') setActiveScreen(10);
    else if (action === 'AUDIT') setActiveScreen(14);
    else if (action === 'OFFLINE MODE' || action === 'GATEWAY') setActiveScreen(12);
  };

  return (
    <div className="w-screen h-screen bg-[#040B0F] text-[#9BE8F0] flex overflow-hidden select-none">
      {/* Main Content Column (Left of Persistent Right Navigation Rail) */}
      <div className="flex-1 min-w-0 flex flex-col h-full px-6 pt-3.5 pb-3">
        {/* Upper Application Header */}
        <header className="flex items-center justify-between gap-4 pb-2.5 border-b border-[#00F0FF]/22 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setActiveScreen(16)}
              className="font-display text-lg font-bold tracking-wider text-[#00F0FF] hover:text-[#7CF9FF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              ALUMNI OS
            </button>
            <span className="text-[#2A6F7B] text-sm" aria-hidden="true">
              ×
            </span>
            <span className="font-display text-sm font-semibold tracking-wider text-[#62BAC6] whitespace-nowrap shrink-0">
              HONDA PRELUDE
            </span>
            <span className="text-[#1D5560] text-xs hidden sm:inline" aria-hidden="true">
              |
            </span>
            <span className="font-mono-num text-[11px] font-semibold tracking-wider text-[#F59E0B] border border-[#F59E0B]/45 bg-[#F59E0B]/10 px-2 py-0.5 rounded whitespace-nowrap shrink-0">
              SIMULATION ONLY
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {meta.headerActions.map((act) => {
              const isActive = activeHeaderAction === act;
              return (
                <button
                  key={act}
                  onClick={() => handleHeaderButton(act)}
                  className={`px-3 py-1 rounded-full text-[11px] font-display font-semibold tracking-wider border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-[#00F0FF] text-[#031015] border-[#00F0FF]'
                      : 'border-[#00F0FF]/35 text-[#8AE5EE] hover:border-[#00F0FF] hover:text-[#E5FDFF] bg-[#06131A]'
                  }`}
                >
                  {act}
                </button>
              );
            })}
          </div>
        </header>

        {/* Subheader: Breadcrumb + Numbered Screen Title + Vehicle ID & Screen Counter */}
        <div className="flex items-end justify-between gap-4 pt-2.5 pb-2.5 shrink-0">
          <div className="min-w-0">
            <div className="text-[10px] font-mono-num tracking-[0.14em] text-[#3F97A4] truncate">
              {meta.breadcrumb}
            </div>
            <div className="flex items-baseline gap-3 mt-0.5">
              <span className="font-display text-3xl font-bold leading-none text-[#114A56] font-mono-num">
                {meta.code}
              </span>
              <h1 className="font-display text-2xl font-bold tracking-wide text-[#00F0FF] leading-none truncate">
                {meta.title}
              </h1>
            </div>
          </div>

          <div className="flex items-end gap-5 shrink-0 text-right">
            <div className="hidden lg:block text-right">
              <div className="text-[10px] font-mono-num text-[#4EA4B0] tracking-wider">
                ACTIVE SCENARIO · BUDGET
              </div>
              <div className="text-xs font-mono-num text-[#9BE8F0]">
                {scenarioDef.code} · ${budget.projectSpendUsd.toFixed(4)} / ${budget.projectCeilingUsd.toFixed(2)}
              </div>
            </div>
            <div className="relative">
              <div className="font-display text-xs font-bold tracking-wider text-[#00F0FF]">
                {vehicle.vehicleModel}
              </div>
              <div className="text-[10px] font-mono-num text-[#4FA3B0]">
                VEHICLE ID: [ {meta.isPlaceholderScreen ? 'PLACEHOLDER' : vehicle.vehicleId} ]
              </div>
              <button
                onClick={() => setJumperOpen((v) => !v)}
                className="text-[10px] font-mono-num text-[#74D5E0] hover:text-[#00F0FF] underline decoration-[#00F0FF]/40 underline-offset-2 cursor-pointer"
                title="Jump to any numbered ALUMNI OS screen (01-30)"
              >
                SCREEN {meta.code} / 30 ▾
              </button>

              {jumperOpen && (
                <div className="absolute right-0 top-full mt-1.5 w-72 max-h-80 overflow-y-auto alumni-scroll bg-[#051117] border border-[#00F0FF]/45 rounded-xl p-2 z-50 shadow-2xl text-left">
                  <div className="flex items-center justify-between px-2 pb-1.5 mb-1 border-b border-[#00F0FF]/20">
                    <span className="font-display text-[11px] font-bold text-[#00F0FF] tracking-wider">
                      ALL SCREENS (01–30)
                    </span>
                    <button
                      onClick={() => setJumperOpen(false)}
                      className="text-[10px] text-[#59B5C2] hover:text-white cursor-pointer"
                    >
                      CLOSE
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-0.5">
                    {[1, ...Array.from({ length: 25 }, (_, i) => i + 6)].map((num) => {
                      const m = SCREENS_META[num];
                      if (!m) return null;
                      const current = activeScreen === num;
                      return (
                        <button
                          key={num}
                          onClick={() => {
                            setActiveScreen(num);
                            setJumperOpen(false);
                          }}
                          className={`flex items-center justify-between px-2 py-1 rounded text-[11px] font-mono-num transition-colors cursor-pointer ${
                            current
                              ? 'bg-[#00F0FF] text-[#031015] font-semibold'
                              : 'text-[#87DCE5] hover:bg-[#0B232D]'
                          }`}
                        >
                          <span className="truncate">
                            {m.code} · {m.title}
                          </span>
                          {m.isSimulationScreen && (
                            <span
                              className={`text-[9px] ml-2 shrink-0 ${
                                current ? 'text-[#031015]' : 'text-[#00F0FF]'
                              }`}
                            >
                              LIVE
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Main Screen Visualization & Contextual Status Grid */}
        <main className="flex-1 min-h-0 overflow-hidden">{children}</main>

        {/* Bottom Persistent Footer with NEXT Screen Flow CTA */}
        <footer className="flex items-center justify-between gap-4 pt-2.5 mt-2 border-t border-[#00F0FF]/18 shrink-0">
          <div className="flex items-center gap-3 text-[11px] font-mono-num text-[#4FA5B2] min-w-0 truncate">
            <span>
              {meta.isPlaceholderScreen
                ? 'DEMO PLACEHOLDER SCREEN · NAVIGATION PRESERVED'
                : 'SIMULATION ONLY · NO PHYSICAL VEHICLE ECU LINK'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-[#8CE6F0]">
              SIM: {simStatus} / {autonomyState}
            </span>
            <span className="hidden md:inline" aria-hidden="true">
              ·
            </span>
            <span className="hidden md:inline text-[#8CE6F0]">
              {Math.round(vehicle.speedMph)} MPH · GEAR {vehicle.gear}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="text-[10px] font-mono-num tracking-[0.16em] text-[#4FA5B2]">NEXT</span>
            <button
              onClick={() => setActiveScreen(meta.nextScreen)}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#00F0FF] hover:bg-[#5CF6FF] text-[#031015] font-display text-xs font-bold tracking-wider transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{meta.nextLabel}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </footer>
      </div>

      {/* Persistent Right-Side Navigation Rail (Exact 13 ALUMNI OS Destinations from PDF) */}
      <aside
        aria-label="ALUMNI OS Primary Navigation"
        className="w-[82px] shrink-0 h-full bg-[#040D12] border-l border-[#00F0FF]/22 flex flex-col justify-between py-2 overflow-y-auto alumni-scroll"
      >
        {NAV_RAIL_ITEMS.map((item) => {
          const isActive = item.screens.includes(activeScreen);
          return (
            <button
              key={item.id}
              onClick={() => setActiveScreen(item.targetScreen)}
              className={`relative w-full flex flex-col items-center justify-center py-1.5 px-1 transition-colors cursor-pointer group ${
                isActive ? 'text-[#00F0FF]' : 'text-[#448F9B] hover:text-[#8BE8F2]'
              }`}
              title={`Open ${item.label} (Screen ${String(item.targetScreen).padStart(2, '0')})`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1.5 bottom-1.5 w-[3px] bg-[#00F0FF] rounded-r"
                />
              )}
              <div
                className={`w-8 h-8 rounded-lg flex items-center justify-center border transition-colors ${
                  isActive
                    ? 'border-[#00F0FF] bg-[#00F0FF]/12 text-[#00F0FF]'
                    : 'border-[#00F0FF]/24 bg-[#06131A] text-[#55A9B5] group-hover:border-[#00F0FF]/55'
                }`}
              >
                {NAV_ICONS[item.id]}
              </div>
              <span className="mt-1 font-display text-[9px] font-semibold tracking-wider leading-none whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </aside>
    </div>
  );
};

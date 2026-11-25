import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  Activity,
  Building2,
  Car,
  ChevronLeft,
  ChevronRight,
  Eye,
  Fingerprint,
  KeyRound,
  LayoutGrid,
  LifeBuoy,
  Network,
  Radio,
  ShieldCheck,
  Users,
  Wrench,
} from 'lucide-react';
import { useSimulation } from '../context/SimulationContext';
import { getScreenMeta, NAV_RAIL_ITEMS, SCREENS_META, type NavRailId } from '../data/screensMeta';
import { useDrivingSwipeNavigation } from '../hooks/useDrivingSwipeNavigation';
import { ActionButton, StatusLabel } from '../design-system';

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
    simStatus,
    vehicle,
    museConnected,
    offlineMode,
  } = useSimulation();
  const [jumperOpen, setJumperOpen] = useState(false);

  // Zero-Distraction Drive Mode: once in driving mode on Screen 16, collapse all chrome
  // so ONLY the split screen (3D driving | Blockchain Marker Line | Map) and far-right rail remain.
  const isZeroDistractionDrive = activeScreen === 16 && simStatus === 'RUNNING';

  const meta = getScreenMeta(activeScreen);
  const swipe = useDrivingSwipeNavigation({
    activeScreen,
    setActiveScreen,
    enabled: !jumperOpen,
  });

  const prevMeta = swipe.prevScreen !== null ? getScreenMeta(swipe.prevScreen) : null;
  const nextMeta = swipe.nextScreen !== null ? getScreenMeta(swipe.nextScreen) : null;

  const handleHeaderButton = (action: string) => {
    if (onHeaderAction) {
      onHeaderAction(action);
      return;
    }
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
    <div className="w-screen h-screen bg-alumni-canvas text-alumni-text flex overflow-hidden select-none">
      {/* Main Content Column (Left of Persistent Far-Right Navigation Rail) */}
      <div
        className={`flex-1 min-w-0 flex flex-col h-full ${
          isZeroDistractionDrive ? 'p-0' : 'px-5 pt-3 pb-2.5'
        }`}
      >
        {/* Upper Application Header (Collapsed in Zero-Distraction Drive Mode) */}
        {!isZeroDistractionDrive && (
          <header className="flex items-center justify-between gap-4 pb-2 border-b border-neutral-200 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setActiveScreen(16)}
                className="font-display text-base font-bold tracking-wider text-neutral-900 hover:text-alumni-cyan transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                ALUMNI OS
              </button>
              <span className="text-neutral-300 text-sm" aria-hidden="true">
                /
              </span>
              <span className="font-display text-xs font-semibold tracking-wider text-neutral-500 whitespace-nowrap shrink-0">
                HONDA PRELUDE
              </span>
              <span className="text-neutral-200 text-xs hidden sm:inline" aria-hidden="true">
                |
              </span>
              <button
                type="button"
                onClick={() => setActiveScreen(12)}
                className="hidden md:inline-flex cursor-pointer"
                title="Open Connectivity & Muse API Gateway (Screen 12)"
              >
                <StatusLabel tone={museConnected && !offlineMode ? 'nominal' : 'muted'} boxed>
                  {museConnected && !offlineMode
                    ? 'MUSE — CONNECTED'
                    : 'DEMO DRIVER — Muse not connected yet'}
                </StatusLabel>
              </button>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {meta.headerActions.map((act) => (
                <ActionButton
                  key={act}
                  size="xs"
                  pill
                  active={activeHeaderAction === act}
                  onClick={() => handleHeaderButton(act)}
                >
                  {act}
                </ActionButton>
              ))}
            </div>
          </header>
        )}

        {/* Subheader (Collapsed in Zero-Distraction Drive Mode) */}
        {!isZeroDistractionDrive && (
          <div className="flex items-end justify-between gap-4 pt-2 pb-2 shrink-0">
            <div className="min-w-0">
              <div className="text-[10px] font-mono-num tracking-[0.12em] text-neutral-400 truncate">
                {meta.breadcrumb}
              </div>
              <div className="flex items-baseline gap-2.5 mt-0.5">
                <span className="font-display text-2xl font-bold leading-none text-neutral-300 font-mono-num">
                  {meta.code}
                </span>
                <h1 className="font-display text-xl font-bold tracking-tight text-neutral-900 leading-none truncate">
                  {meta.title}
                </h1>
              </div>
            </div>

            <div className="flex items-end gap-4 shrink-0 text-right">
              <div className="relative">
                <div className="font-display text-[11px] font-semibold tracking-wider text-neutral-700">
                  {vehicle.vehicleModel}
                </div>
                <button
                  type="button"
                  onClick={() => setJumperOpen((v) => !v)}
                  className="text-[10px] font-mono-num text-neutral-500 hover:text-alumni-cyan underline decoration-neutral-300 underline-offset-2 cursor-pointer"
                  title="Jump to any numbered ALUMNI OS screen (01-30)"
                >
                  SCREEN {meta.code} / 30 ▾
                </button>

                {jumperOpen && (
                  <div className="absolute right-0 top-full mt-1.5 w-72 max-h-80 overflow-y-auto alumni-scroll bg-white border border-neutral-200 rounded-xl p-2 z-50 shadow-xl text-left">
                    <div className="flex items-center justify-between px-2 pb-1.5 mb-1 border-b border-neutral-100">
                      <span className="font-display text-[11px] font-bold text-neutral-900 tracking-wider">
                        ALL SCREENS (01–30)
                      </span>
                      <button
                        type="button"
                        onClick={() => setJumperOpen(false)}
                        className="text-[10px] text-neutral-400 hover:text-neutral-900 cursor-pointer"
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
                            type="button"
                            onClick={() => {
                              setActiveScreen(num);
                              setJumperOpen(false);
                            }}
                            className={`flex items-center justify-between px-2 py-1 rounded text-[11px] font-mono-num transition-colors cursor-pointer ${
                              current
                                ? 'bg-alumni-cyan text-white font-semibold'
                                : 'text-neutral-600 hover:bg-neutral-100'
                            }`}
                          >
                            <span className="truncate">
                              {m.code} · {m.title}
                            </span>
                            {m.isSimulationScreen && (
                              <span
                                className={`text-[9px] ml-2 shrink-0 ${
                                  current ? 'text-white/90' : 'text-alumni-cyan'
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
        )}

        {/* Main Screen Visualization (Swipeable across Driving Screens 16–20) */}
        <main
          {...(swipe.isDrivingScreen ? swipe.pointerHandlers : {})}
          className={`relative flex-1 min-h-0 overflow-hidden ${
            swipe.isDrivingScreen ? 'touch-pan-y' : ''
          }`}
        >
          <motion.div
            key={swipe.isDrivingScreen ? `drive-${activeScreen}` : `screen-${activeScreen}`}
            initial={
              swipe.lastTransitionDirection
                ? {
                    x: swipe.lastTransitionDirection === 'left' ? 32 : -32,
                    opacity: 0.72,
                  }
                : false
            }
            animate={{ x: swipe.dragOffsetPx, opacity: 1 }}
            transition={
              swipe.isSwiping
                ? { type: 'tween', duration: 0 }
                : { type: 'spring', stiffness: 420, damping: 36, mass: 0.8 }
            }
            className="h-full w-full"
          >
            {children}
          </motion.div>

          {/* Left-edge swipe target cue (previous driving screen) */}
          {swipe.isSwiping && swipe.swipeDirection === 'right' && prevMeta && (
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 z-30 flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono-num text-[11px] shadow-md transition-colors ${
                swipe.willCommit
                  ? 'border-alumni-cyan bg-alumni-cyan text-white'
                  : 'border-neutral-200 bg-white/95 text-neutral-700'
              }`}
            >
              <ChevronLeft className="w-3.5 h-3.5 shrink-0" />
              <span>
                {prevMeta.code} · {prevMeta.title}
              </span>
            </div>
          )}

          {/* Right-edge swipe target cue (next driving screen) */}
          {swipe.isSwiping && swipe.swipeDirection === 'left' && nextMeta && (
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 z-30 flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono-num text-[11px] shadow-md transition-colors ${
                swipe.willCommit
                  ? 'border-alumni-cyan bg-alumni-cyan text-white'
                  : 'border-neutral-200 bg-white/95 text-neutral-700'
              }`}
            >
              <span>
                {nextMeta.code} · {nextMeta.title}
              </span>
              <ChevronRight className="w-3.5 h-3.5 shrink-0" />
            </div>
          )}
        </main>

        {/* Bottom Persistent Footer (Collapsed in Zero-Distraction Drive Mode) */}
        {!isZeroDistractionDrive && (
          <footer className="flex items-center justify-between gap-4 pt-2 mt-2 border-t border-neutral-200 shrink-0">
            <div className="text-[11px] font-mono-num text-neutral-400 truncate">
              {meta.isPlaceholderScreen
                ? 'DEMO PLACEHOLDER · NAVIGATION PRESERVED'
                : 'OAKLAND MARATHON → BAY BRIDGE → SF WHARF'}
            </div>

            {swipe.isDrivingScreen && (
              <div
                className="hidden sm:flex items-center gap-2 shrink-0"
                aria-label="Driving screens swipe navigation (16 to 20)"
              >
                <span className="text-[10px] font-mono-num tracking-[0.14em] text-neutral-400">
                  SWIPE 16–20
                </span>
                <div className="flex items-center gap-1.5">
                  {swipe.screens.map((screenNum) => {
                    const isCurrent = screenNum === activeScreen;
                    const sMeta = getScreenMeta(screenNum);
                    return (
                      <button
                        key={screenNum}
                        type="button"
                        onClick={() => setActiveScreen(screenNum)}
                        title={`${sMeta.code} · ${sMeta.title}`}
                        aria-label={`Go to screen ${sMeta.code} ${sMeta.title}`}
                        aria-current={isCurrent ? 'page' : undefined}
                        className={`h-1.5 rounded-full transition-all cursor-pointer ${
                          isCurrent
                            ? 'w-6 bg-alumni-cyan'
                            : 'w-2 bg-neutral-300 hover:bg-neutral-500'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex items-center gap-3 shrink-0">
              <span className="text-[10px] font-mono-num tracking-[0.16em] text-neutral-400">
                NEXT
              </span>
              <ActionButton
                variant="primary"
                size="sm"
                pill
                onClick={() => setActiveScreen(meta.nextScreen)}
              >
                <span>{meta.nextLabel}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </ActionButton>
            </div>
          </footer>
        )}
      </div>

      {/* Persistent Far-Right Navigation Rail (ALWAYS remains in Drive Mode) */}
      <aside
        aria-label="ALUMNI OS Primary Navigation"
        className="w-[78px] shrink-0 h-full bg-white border-l border-neutral-200 flex flex-col justify-between py-2 overflow-y-auto alumni-scroll"
      >
        {NAV_RAIL_ITEMS.map((item) => {
          const isActive = item.screens.includes(activeScreen);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveScreen(item.targetScreen)}
              className={`relative w-full flex flex-col items-center justify-center py-1.5 px-1 transition-colors cursor-pointer group ${
                isActive ? 'text-neutral-900' : 'text-neutral-400 hover:text-neutral-700'
              }`}
              title={`Open ${item.label} (Screen ${String(item.targetScreen).padStart(2, '0')})`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] bg-alumni-cyan rounded-r"
                />
              )}
              <div
                className={`w-8 h-8 rounded-lg flex items-center justify-center border transition-colors ${
                  isActive
                    ? 'border-alumni-cyan/40 bg-alumni-cyan/10 text-alumni-cyan'
                    : 'border-neutral-200 bg-neutral-50 text-neutral-500 group-hover:border-neutral-300 group-hover:text-neutral-700'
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

import React from 'react';
import { motion } from 'motion/react';
import {
  Activity,
  Car,
  ChevronLeft,
  ChevronRight,
  Eye,
  Fingerprint,
  KeyRound,
  LayoutGrid,
  LifeBuoy,
  Settings,
  ShieldCheck,
  Users,
  Wrench,
} from 'lucide-react';
import { useSimulation } from '../context/SimulationContext';
import { getScreenMeta, NAV_RAIL_ITEMS, type NavRailId } from '../data/screensMeta';
import { useDrivingSwipeNavigation } from '../hooks/useDrivingSwipeNavigation';
import { ActionButton, StatusLabel } from '../design-system';

const NAV_ICONS: Record<NavRailId, React.ReactNode> = {
  OVERVIEW: <LayoutGrid className="w-4 h-4" />,
  SERVICE: <Wrench className="w-4 h-4" />,
  PRIVACY: <Eye className="w-4 h-4" />,
  SECURITY: <ShieldCheck className="w-4 h-4" />,
  DRIVE: <Car className="w-4 h-4" />,
  SETTINGS: <Settings className="w-4 h-4" />,
  IDENTITY: <Fingerprint className="w-4 h-4" />,
  ACCESS: <KeyRound className="w-4 h-4" />,
  RECOVERY: <LifeBuoy className="w-4 h-4" />,
  SHARING: <Users className="w-4 h-4" />,
  FLEET: <Activity className="w-4 h-4" />,
};

interface AlumniShellProps {
  children: React.ReactNode;
  onHeaderAction?: (action: string) => void;
  activeHeaderAction?: string;
}

export const AlumniShell: React.FC<AlumniShellProps> = ({ children }) => {
  const {
    activeScreen,
    setActiveScreen,
    simStatus,
    museConnected,
    driverPillText,
    offlineMode,
  } = useSimulation();

  // Zero-Distraction Drive Mode: once in driving mode on Screen 16, collapse top bar
  // so ONLY the split screen (3D driving | Blockchain Marker Line | Map) and far-right rail remain.
  const isZeroDistractionDrive = activeScreen === 16 && simStatus === 'RUNNING';
  const isDriveGroup = activeScreen >= 16 && activeScreen <= 21;

  const swipe = useDrivingSwipeNavigation({
    activeScreen,
    setActiveScreen,
    enabled: true,
  });

  const prevMeta = swipe.prevScreen !== null ? getScreenMeta(swipe.prevScreen) : null;
  const nextMeta = swipe.nextScreen !== null ? getScreenMeta(swipe.nextScreen) : null;

  return (
    <div className="w-screen h-screen bg-alumni-canvas text-alumni-text flex overflow-hidden select-none">
      {/* Main Content Column (Left of Persistent Far-Right Navigation Rail) */}
      <div
        className={`flex-1 min-w-0 flex flex-col h-full ${
          isZeroDistractionDrive ? 'p-0' : 'px-4 pt-2.5 pb-2.5'
        }`}
      >
        {/* Minimal Single-Row Header (Collapsed in Zero-Distraction Drive Mode) */}
        {!isZeroDistractionDrive && (
          <header className="flex items-center justify-between gap-3 pb-2 mb-2 border-b border-neutral-200 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setActiveScreen(16)}
                className="font-display text-sm font-bold tracking-wider text-neutral-900 hover:text-alumni-cyan transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                ALUMNI OS
              </button>
              <span className="text-neutral-300 text-xs" aria-hidden="true">
                ·
              </span>
              <span className="font-display text-[11px] font-semibold tracking-wider text-neutral-500 whitespace-nowrap shrink-0 hidden sm:inline">
                HONDA PRELUDE
              </span>
              <button
                type="button"
                onClick={() => setActiveScreen(12)}
                className="cursor-pointer ml-1"
                title="Open Settings & Muse API Connection"
              >
                <StatusLabel tone={museConnected && !offlineMode ? 'nominal' : 'muted'} boxed>
                  {driverPillText}
                </StatusLabel>
              </button>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {isDriveGroup ? (
                <>
                  {(
                    [
                      [16, 'DRIVE'],
                      [17, 'VISUALIZER'],
                      [18, 'ROUTE'],
                      [20, 'CABIN'],
                      [21, 'BATTERY'],
                    ] as const
                  ).map(([screenNum, label]) => (
                    <ActionButton
                      key={screenNum}
                      size="xs"
                      pill
                      active={activeScreen === screenNum}
                      onClick={() => setActiveScreen(screenNum)}
                    >
                      {label}
                    </ActionButton>
                  ))}
                </>
              ) : (
                <ActionButton
                  size="xs"
                  pill
                  variant="primary"
                  onClick={() => setActiveScreen(16)}
                >
                  BACK TO DRIVE
                </ActionButton>
              )}
            </div>
          </header>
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
      </div>

      {/* Minimal Persistent Far-Right Navigation Rail (DRIVE + SETTINGS only) */}
      <aside
        aria-label="ALUMNI OS Primary Navigation"
        className="w-[74px] shrink-0 h-full bg-white border-l border-neutral-200 flex flex-col justify-between py-4 px-1"
      >
        <div className="flex flex-col gap-3">
          {NAV_RAIL_ITEMS.map((item) => {
            const isActive = item.screens.includes(activeScreen);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveScreen(item.targetScreen)}
                className={`relative w-full flex flex-col items-center justify-center py-2 px-1 rounded-lg transition-colors cursor-pointer group ${
                  isActive ? 'text-neutral-900' : 'text-neutral-400 hover:text-neutral-700'
                }`}
                title={item.id === 'DRIVE' ? 'Drive (Honda Prelude)' : 'Settings & Muse API'}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-2 bottom-2 w-[2.5px] bg-alumni-cyan rounded-r"
                  />
                )}
                <div
                  className={`w-9 h-9 rounded-lg flex items-center justify-center border transition-colors ${
                    isActive
                      ? 'border-alumni-cyan/45 bg-alumni-cyan/10 text-alumni-cyan'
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
        </div>

        <div className="text-center font-mono-num text-[8px] text-neutral-400 tracking-wider leading-tight">
          MVP
        </div>
      </aside>
    </div>
  );
};

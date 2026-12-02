import { useCallback, useEffect, useRef, useState } from 'react';
import type React from 'react';

export const DRIVING_SCREEN_SEQUENCE = [16, 17, 18, 19, 20, 21] as const;

export interface UseDrivingSwipeNavigationOptions {
  activeScreen: number;
  setActiveScreen: (screen: number) => void;
  /** Ordered screen IDs participating in swipe navigation. Defaults to driving screens 16–20. */
  screens?: readonly number[];
  /** Disable swipe recognition when false. Defaults to true. */
  enabled?: boolean;
  /** Minimum horizontal drag distance (px) to commit a screen switch. Defaults to 64. */
  thresholdPx?: number;
  /** Minimum horizontal flick velocity (px/ms) to commit a quick swipe. Defaults to 0.42. */
  velocityThresholdPxPerMs?: number;
  /** Distance from left/right container edges (px) that can initiate a swipe even over map/pan zones. */
  edgeOverridePx?: number;
  /** Maximum visual drag offset (px) while pulling before release. Defaults to 96. */
  maxDragOffsetPx?: number;
}

export interface DrivingSwipePointerHandlers {
  onPointerDown: React.PointerEventHandler<HTMLElement>;
  onPointerMove: React.PointerEventHandler<HTMLElement>;
  onPointerUp: React.PointerEventHandler<HTMLElement>;
  onPointerCancel: React.PointerEventHandler<HTMLElement>;
  onLostPointerCapture: React.PointerEventHandler<HTMLElement>;
}

export interface DrivingSwipeNavigationState {
  isDrivingScreen: boolean;
  currentIndex: number;
  screens: readonly number[];
  canSwipePrev: boolean;
  canSwipeNext: boolean;
  prevScreen: number | null;
  nextScreen: number | null;
  isSwiping: boolean;
  dragOffsetPx: number;
  swipeDirection: 'left' | 'right' | null;
  /** Normalized 0..1 progress toward committing the adjacent screen switch. */
  progress: number;
  /** True when releasing now will navigate to the adjacent driving screen. */
  willCommit: boolean;
  /** Direction of the most recent committed swipe, cleared automatically after settling. */
  lastTransitionDirection: 'left' | 'right' | null;
  goPrev: () => boolean;
  goNext: () => boolean;
  pointerHandlers: DrivingSwipePointerHandlers;
}

interface GestureTrackingRef {
  pointerId: number | null;
  pointerType: string;
  startX: number;
  startY: number;
  lastX: number;
  lastTime: number;
  velocityX: number;
  axis: 'pending' | 'horizontal' | 'vertical';
  containerWidth: number;
}

const INTERACTIVE_SELECTOR =
  'button, a, input, textarea, select, option, [role="button"], [role="slider"], [contenteditable="true"]';
const SWIPE_IGNORE_SELECTOR = '[data-swipe-ignore="true"]';
const AXIS_LOCK_DEADZONE_PX = 12;
const HORIZONTAL_DOMINANCE_RATIO = 1.25;
const MIN_FLICK_DISTANCE_PX = 28;
const BOUNDARY_MAX_OFFSET_PX = 28;

function shouldIgnorePointerStart(
  target: EventTarget | null,
  clientX: number,
  containerRect: DOMRect,
  edgeOverridePx: number
): boolean {
  if (!(target instanceof Element)) return false;

  // Never hijack clicks or drags originating on interactive controls
  if (target.closest(INTERACTIVE_SELECTOR)) {
    return true;
  }

  // Respect explicit pan/drag zones (e.g. Google Maps) unless starting from the outer bezel edge
  if (target.closest(SWIPE_IGNORE_SELECTOR)) {
    const distFromLeft = clientX - containerRect.left;
    const distFromRight = containerRect.right - clientX;
    const startedOnBezelEdge = distFromLeft <= edgeOverridePx || distFromRight <= edgeOverridePx;
    return !startedOnBezelEdge;
  }

  return false;
}

function clampWithRubberBand(
  dx: number,
  canGoRight: boolean,
  canGoLeft: boolean,
  maxOffsetPx: number
): number {
  const movingTowardBoundary = (dx > 0 && !canGoRight) || (dx < 0 && !canGoLeft);
  if (movingTowardBoundary) {
    // Tactile resistance at driving sequence boundaries (16 and 20)
    const damped = Math.abs(dx) * 0.22;
    return Math.sign(dx) * Math.min(BOUNDARY_MAX_OFFSET_PX, damped);
  }
  const abs = Math.abs(dx);
  if (abs <= maxOffsetPx) return dx;
  const excess = abs - maxOffsetPx;
  return Math.sign(dx) * (maxOffsetPx + excess * 0.18);
}

/**
 * Pointer-event swipe navigation hook for ALUMNI OS driving screens (16–20).
 *
 * Supports touch, stylus, and mouse drag gestures with:
 * - Horizontal vs. vertical scroll axis locking (preserves vertical panel scrolling)
 * - Multi-touch cancellation (preserves pinch-zoom gestures)
 * - Interactive control & map pan exclusion (with outer bezel edge-swipe override)
 * - Velocity-aware flick recognition and rubber-band resistance at boundary screens
 */
export function useDrivingSwipeNavigation({
  activeScreen,
  setActiveScreen,
  screens = DRIVING_SCREEN_SEQUENCE,
  enabled = true,
  thresholdPx = 64,
  velocityThresholdPxPerMs = 0.42,
  edgeOverridePx = 24,
  maxDragOffsetPx = 96,
}: UseDrivingSwipeNavigationOptions): DrivingSwipeNavigationState {
  const currentIndex = screens.indexOf(activeScreen);
  const isDrivingScreen = enabled && currentIndex !== -1;

  const prevScreen = isDrivingScreen && currentIndex > 0 ? screens[currentIndex - 1] : null;
  const nextScreen =
    isDrivingScreen && currentIndex < screens.length - 1 ? screens[currentIndex + 1] : null;
  const canSwipePrev = prevScreen !== null;
  const canSwipeNext = nextScreen !== null;

  const [isSwiping, setIsSwiping] = useState(false);
  const [dragOffsetPx, setDragOffsetPx] = useState(0);
  const [swipeDirection, setSwipeDirection] = useState<'left' | 'right' | null>(null);
  const [willCommit, setWillCommit] = useState(false);
  const [lastTransitionDirection, setLastTransitionDirection] = useState<'left' | 'right' | null>(
    null
  );

  const activePointersRef = useRef<Set<number>>(new Set());
  const transitionTimerRef = useRef<number | null>(null);
  const gestureRef = useRef<GestureTrackingRef>({
    pointerId: null,
    pointerType: '',
    startX: 0,
    startY: 0,
    lastX: 0,
    lastTime: 0,
    velocityX: 0,
    axis: 'pending',
    containerWidth: 0,
  });

  const resetGesture = useCallback(() => {
    gestureRef.current.pointerId = null;
    gestureRef.current.axis = 'pending';
    gestureRef.current.velocityX = 0;
    setIsSwiping(false);
    setDragOffsetPx(0);
    setSwipeDirection(null);
    setWillCommit(false);
  }, []);

  const markTransition = useCallback((direction: 'left' | 'right') => {
    setLastTransitionDirection(direction);
    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current);
    }
    transitionTimerRef.current = window.setTimeout(() => {
      setLastTransitionDirection(null);
      transitionTimerRef.current = null;
    }, 260);
  }, []);

  // Reset active gesture whenever screen changes externally or hook disables
  useEffect(() => {
    activePointersRef.current.clear();
    resetGesture();
  }, [activeScreen, isDrivingScreen, resetGesture]);

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
      }
    };
  }, []);

  const goPrev = useCallback((): boolean => {
    if (prevScreen === null) return false;
    markTransition('right');
    setActiveScreen(prevScreen);
    return true;
  }, [prevScreen, markTransition, setActiveScreen]);

  const goNext = useCallback((): boolean => {
    if (nextScreen === null) return false;
    markTransition('left');
    setActiveScreen(nextScreen);
    return true;
  }, [nextScreen, markTransition, setActiveScreen]);

  const onPointerDown = useCallback<React.PointerEventHandler<HTMLElement>>(
    (e) => {
      if (!isDrivingScreen) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      activePointersRef.current.add(e.pointerId);

      // Cancel swipe immediately on multi-touch (e.g. pinch-to-zoom)
      if (activePointersRef.current.size > 1) {
        resetGesture();
        return;
      }

      const containerRect = e.currentTarget.getBoundingClientRect();
      if (shouldIgnorePointerStart(e.target, e.clientX, containerRect, edgeOverridePx)) {
        return;
      }

      gestureRef.current = {
        pointerId: e.pointerId,
        pointerType: e.pointerType,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastTime: performance.now(),
        velocityX: 0,
        axis: 'pending',
        containerWidth: containerRect.width || window.innerWidth,
      };
    },
    [isDrivingScreen, edgeOverridePx, resetGesture]
  );

  const onPointerMove = useCallback<React.PointerEventHandler<HTMLElement>>(
    (e) => {
      const g = gestureRef.current;
      if (!isDrivingScreen || g.pointerId !== e.pointerId) return;

      if (activePointersRef.current.size > 1) {
        resetGesture();
        return;
      }

      const dx = e.clientX - g.startX;
      const dy = e.clientY - g.startY;
      const absDx = Math.abs(dx);
      const absDy = Math.abs(dy);

      if (g.axis === 'vertical') return;

      if (g.axis === 'pending') {
        if (absDx < AXIS_LOCK_DEADZONE_PX && absDy < AXIS_LOCK_DEADZONE_PX) {
          return;
        }
        if (absDx >= absDy * HORIZONTAL_DOMINANCE_RATIO) {
          g.axis = 'horizontal';
          setIsSwiping(true);
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Ignore if browser does not allow pointer capture on synthetic events
          }
        } else {
          g.axis = 'vertical';
          return;
        }
      }

      const now = performance.now();
      const dt = now - g.lastTime;
      if (dt > 0) {
        const instantVelocity = (e.clientX - g.lastX) / dt;
        // Exponential smoothing prevents noisy single-frame spikes
        g.velocityX = g.velocityX * 0.45 + instantVelocity * 0.55;
        g.lastX = e.clientX;
        g.lastTime = now;
      }

      const dir: 'left' | 'right' = dx < 0 ? 'left' : 'right';
      const canNavigateDir = dir === 'left' ? canSwipeNext : canSwipePrev;
      const effectiveThreshold = Math.min(thresholdPx, Math.max(44, g.containerWidth * 0.14));
      const fastFlick =
        absDx >= MIN_FLICK_DISTANCE_PX && Math.abs(g.velocityX) >= velocityThresholdPxPerMs;

      setSwipeDirection(dir);
      setDragOffsetPx(clampWithRubberBand(dx, canSwipePrev, canSwipeNext, maxDragOffsetPx));
      setWillCommit(canNavigateDir && (absDx >= effectiveThreshold || fastFlick));
    },
    [
      isDrivingScreen,
      canSwipePrev,
      canSwipeNext,
      thresholdPx,
      velocityThresholdPxPerMs,
      maxDragOffsetPx,
      resetGesture,
    ]
  );

  const finishPointer = useCallback(
    (e: React.PointerEvent<HTMLElement>, cancelled: boolean) => {
      activePointersRef.current.delete(e.pointerId);

      const g = gestureRef.current;
      if (g.pointerId !== e.pointerId) return;

      const wasHorizontal = g.axis === 'horizontal';
      const dx = e.clientX - g.startX;
      const absDx = Math.abs(dx);
      const velocityX = g.velocityX;
      const containerWidth = g.containerWidth;

      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Safe cleanup
      }

      resetGesture();

      if (cancelled || !wasHorizontal || !isDrivingScreen) return;

      const effectiveThreshold = Math.min(thresholdPx, Math.max(44, containerWidth * 0.14));
      const fastFlick =
        absDx >= MIN_FLICK_DISTANCE_PX &&
        Math.abs(velocityX) >= velocityThresholdPxPerMs &&
        Math.sign(velocityX) === Math.sign(dx);

      if (absDx >= effectiveThreshold || fastFlick) {
        if (dx < 0 && nextScreen !== null) {
          markTransition('left');
          setActiveScreen(nextScreen);
        } else if (dx > 0 && prevScreen !== null) {
          markTransition('right');
          setActiveScreen(prevScreen);
        }
      }
    },
    [
      isDrivingScreen,
      thresholdPx,
      velocityThresholdPxPerMs,
      nextScreen,
      prevScreen,
      markTransition,
      setActiveScreen,
      resetGesture,
    ]
  );

  const onPointerUp = useCallback<React.PointerEventHandler<HTMLElement>>(
    (e) => finishPointer(e, false),
    [finishPointer]
  );

  const onPointerCancel = useCallback<React.PointerEventHandler<HTMLElement>>(
    (e) => finishPointer(e, true),
    [finishPointer]
  );

  const onLostPointerCapture = useCallback<React.PointerEventHandler<HTMLElement>>(
    (e) => {
      if (gestureRef.current.pointerId === e.pointerId) {
        activePointersRef.current.delete(e.pointerId);
        resetGesture();
      }
    },
    [resetGesture]
  );

  const progress = Math.min(1, Math.abs(dragOffsetPx) / Math.max(1, thresholdPx));

  return {
    isDrivingScreen,
    currentIndex,
    screens,
    canSwipePrev,
    canSwipeNext,
    prevScreen,
    nextScreen,
    isSwiping,
    dragOffsetPx,
    swipeDirection,
    progress,
    willCommit,
    lastTransitionDirection,
    goPrev,
    goNext,
    pointerHandlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
      onLostPointerCapture,
    },
  };
}

import React, { useEffect, useRef } from 'react';
import { useSimulation } from '../context/SimulationContext';
import type { ViewportCameraMode } from '../../packages/simulator/SimulatorEngine';

interface ThreeViewportHostProps {
  mode: ViewportCameraMode;
  className?: string;
}

/**
 * Isolated WebGL canvas host that re-parents the single persistent SimulatorEngine
 * canvas cleanly across Screens 16, 17, 18, and 19 without tearing down WebGL state.
 */
export const ThreeViewportHost: React.FC<ThreeViewportHostProps> = ({ mode, className = '' }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { attachViewport, updateViewportMode } = useSimulation();
  const modeKey =
    mode.kind === 'VEHICLE_CAMERA' || mode.kind === 'PARKING_CAMERA'
      ? `${mode.kind}:${mode.cameraId}`
      : mode.kind;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    attachViewport(el, mode);
    return () => {
      // Do not destroy the WebGLRenderer; only detach resize observer when screen unmounts
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attachViewport]);

  useEffect(() => {
    updateViewportMode(mode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modeKey, updateViewportMode]);

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full overflow-hidden bg-alumni-rail ${className}`}
    />
  );
};

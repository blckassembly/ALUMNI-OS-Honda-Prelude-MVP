import React, { useEffect, useRef } from 'react';
import { useSimulation } from '../context/SimulationContext';
import type { ViewportCameraMode } from '../../packages/simulator/SimulatorEngine';

export const ThreeViewportHost: React.FC<{ mode: ViewportCameraMode }> = ({ mode }) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const { attachViewport, updateViewportMode } = useSimulation();

  useEffect(() => {
    const el = hostRef.current;
    attachViewport(el, mode);
    return () => {
      attachViewport(null, mode);
    };
    // Only re-attach on mount/unmount; mode updates go via updateViewportMode
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attachViewport]);

  const modeKey =
    mode.kind === 'VEHICLE_CAMERA' || mode.kind === 'PARKING_CAMERA'
      ? `${mode.kind}:${mode.cameraId}`
      : mode.kind;

  useEffect(() => {
    updateViewportMode(mode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modeKey, updateViewportMode]);

  return (
    <div
      ref={hostRef}
      className="w-full h-full relative overflow-hidden"
      aria-label="3D Autonomous Driving Viewport"
    />
  );
};

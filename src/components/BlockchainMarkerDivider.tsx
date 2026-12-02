import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { useSimulation } from '../context/SimulationContext';

/**
 * Center vertical private blockchain mile-marker divider separating
 * the left 3D driving viewport from the right vector cartography map.
 */
export const BlockchainMarkerDivider: React.FC<{ zeroDistraction?: boolean }> = ({
  zeroDistraction = false,
}) => {
  const { blockchainMarkers, vehicle, totalRouteMeters, roadMemoryRecord } = useSimulation();
  const progress = Math.max(0, Math.min(1, vehicle.distanceTraveledMeters / Math.max(1, totalRouteMeters)));

  return (
    <div
      aria-label="Private Blockchain Map Mile-Marker Divider"
      className={`relative h-full shrink-0 flex flex-col items-center justify-between bg-white border-x border-neutral-200 transition-all duration-200 ${
        zeroDistraction ? 'w-3' : 'w-6'
      }`}
    >
      {/* Top verification node */}
      <div
        className="mt-2.5 flex items-center justify-center"
        title={`Block #${roadMemoryRecord.blockHeight} · ${roadMemoryRecord.contentHash}`}
      >
        {zeroDistraction ? (
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
        ) : (
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
        )}
      </div>

      {/* Vertical track + blockchain waypoint nodes + live ego progress dot */}
      <div className="relative flex-1 w-full my-3 flex justify-center">
        <div className="w-px h-full bg-neutral-200 relative">
          {/* Completed segment */}
          <div
            className="absolute top-0 left-0 w-px bg-cyan-600 transition-all duration-150"
            style={{ height: `${progress * 100}%` }}
          />

          {/* Blockchain mile markers */}
          {blockchainMarkers.map((mk) => {
            const frac = Math.max(0, Math.min(1, mk.zMeters / Math.max(1, totalRouteMeters)));
            const passed = vehicle.distanceTraveledMeters >= mk.zMeters;
            return (
              <div
                key={mk.id}
                title={`${mk.id} · ${mk.label} (${mk.blockHash.slice(0, 10)}…)`}
                className={`absolute left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border transition-colors ${
                  zeroDistraction ? 'w-1.5 h-1.5' : 'w-2 h-2'
                } ${
                  passed
                    ? 'bg-cyan-600 border-cyan-600'
                    : 'bg-white border-neutral-400'
                }`}
                style={{ top: `${frac * 100}%` }}
              />
            );
          })}

          {/* Live Ego Vehicle cursor */}
          <div
            className={`absolute left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-neutral-950 ring-2 ring-cyan-500/40 transition-all duration-150 ${
              zeroDistraction ? 'w-2 h-2' : 'w-2.5 h-2.5'
            }`}
            style={{ top: `${progress * 100}%` }}
          />
        </div>
      </div>

      {/* Bottom block height micro label */}
      {!zeroDistraction && (
        <div className="mb-2 font-mono-num text-[7px] font-bold text-neutral-400 tracking-tighter">
          BLK
        </div>
      )}
    </div>
  );
};

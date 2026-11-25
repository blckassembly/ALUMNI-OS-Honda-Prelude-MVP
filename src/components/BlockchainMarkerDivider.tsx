import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useSimulation } from '../context/SimulationContext';

/**
 * Center Vertical Blockchain Marker Line
 * Separates the left 3D semantic driving visualization from the right minimalist vector map.
 * Works like a moving highway mile-marker spine: as the Honda Prelude advances from the
 * Oakland Marathon start across the Bay Bridge to Fisherman's Wharf, spatial blocks glide
 * downward past the central verification reticle and commit to the private ALUMNI OS
 * blockchain map — giving Muse verifiable digital location & prior-car action memory even
 * without GPS, satellite, or cellular connectivity.
 */
export const BlockchainMarkerDivider: React.FC<{ zeroDistraction?: boolean }> = ({
  zeroDistraction = false,
}) => {
  const {
    vehicle,
    scenarioDef,
    blockchainMarkers,
    activeBlockchainMarker,
    simStatus,
    offlineMode,
    setActiveScreen,
  } = useSimulation();
  const [inspectOpen, setInspectOpen] = useState(false);

  const egoMeters = vehicle.distanceTraveledMeters;
  const totalMeters = Math.max(1, scenarioDef.totalLengthMeters);
  const progressPct = Math.min(100, Math.max(0, (egoMeters / totalMeters) * 100));

  // Scale: 1 pixel per ~2.4 corridor meters so markers scroll smoothly like highway mileposts
  const pxPerMeter = 0.56;

  return (
    <div
      data-swipe-ignore="true"
      onMouseEnter={() => setInspectOpen(true)}
      onMouseLeave={() => setInspectOpen(false)}
      className="relative z-20 w-11 shrink-0 h-full bg-white border-x border-neutral-300 flex flex-col items-center justify-center select-none"
      aria-label="Private Blockchain Map Mile-Marker Divider"
    >
      {/* Continuous central highway spine line */}
      <div
        aria-hidden="true"
        className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-[2px] bg-neutral-300"
      />

      {/* Traveled / verified segment below the ego reticle (solid navigation blue) */}
      <div
        aria-hidden="true"
        className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[2.5px] bg-alumni-cyan transition-all duration-150"
        style={{ height: '50%' }}
      />

      {/* Scrolling Highway-Style Blockchain Mile Markers */}
      <div className="relative w-full h-full overflow-hidden pointer-events-none">
        {blockchainMarkers.map((marker) => {
          // Positive delta = marker is ahead (above center); negative = already passed (below center)
          const deltaMeters = marker.corridorMeters - egoMeters;
          const offsetPx = -deltaMeters * pxPerMeter;
          const isCurrent = activeBlockchainMarker?.blockHeight === marker.blockHeight;

          return (
            <div
              key={marker.blockHeight}
              style={{
                transform: `translateY(${offsetPx}px)`,
                top: '50%',
              }}
              className="absolute left-0 right-0 -translate-y-1/2 flex flex-col items-center transition-transform duration-100 ease-linear"
            >
              {/* Milepost horizontal tick + node */}
              <div className="flex items-center justify-center w-full">
                <span
                  className={`h-px flex-1 ${
                    marker.verifiedByEgo ? 'bg-alumni-cyan/60' : 'bg-neutral-300'
                  }`}
                />
                <span
                  className={`w-2.5 h-2.5 rounded-full border-2 transition-colors ${
                    isCurrent
                      ? 'bg-alumni-cyan border-alumni-cyan scale-125'
                      : marker.verifiedByEgo
                        ? 'bg-white border-alumni-cyan'
                        : 'bg-white border-neutral-400'
                  }`}
                />
                <span
                  className={`h-px flex-1 ${
                    marker.verifiedByEgo ? 'bg-alumni-cyan/60' : 'bg-neutral-300'
                  }`}
                />
              </div>

              {/* Compact mile marker numeral */}
              <span
                className={`mt-0.5 px-1 rounded bg-white/95 font-mono-num text-[9px] leading-tight tracking-tight ${
                  isCurrent
                    ? 'text-alumni-cyan font-bold'
                    : marker.verifiedByEgo
                      ? 'text-neutral-800 font-semibold'
                      : 'text-neutral-500'
                }`}
              >
                {marker.mileLabel.replace('MI ', '')}
              </span>
            </div>
          );
        })}
      </div>

      {/* Fixed Center Ego Verification Reticle (where the car currently writes/verifies the chain) */}
      <button
        type="button"
        onClick={() => setInspectOpen((v) => !v)}
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full bg-white border-2 border-alumni-cyan flex items-center justify-center shadow-md cursor-pointer hover:scale-105 transition-transform"
        title="Inspect active Private Blockchain Map marker"
        aria-label="Inspect active blockchain map marker"
      >
        <span
          className={`w-2.5 h-2.5 rounded-full bg-alumni-cyan ${
            simStatus === 'RUNNING' ? 'animate-pulse' : ''
          }`}
        />
      </button>

      {/* Top & bottom subtle rail labels (hidden in zero-distraction drive mode except tiny marker) */}
      {!zeroDistraction && (
        <>
          <div className="absolute top-2.5 left-1/2 -translate-x-1/2 px-1 py-0.5 bg-white font-mono-num text-[8px] font-bold text-neutral-600 tracking-wider">
            BLK
          </div>
          <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 px-1 py-0.5 bg-white font-mono-num text-[8px] font-semibold text-neutral-600">
            {Math.round(progressPct)}%
          </div>
        </>
      )}

      {/* Quiet Hover/Tap Popover: Verifiable Private Blockchain Map State (Zero-Hallucination Digital Lock) */}
      {inspectOpen && activeBlockchainMarker && (
        <div
          className="absolute left-full ml-2.5 top-1/2 -translate-y-1/2 w-64 bg-white border border-neutral-200 rounded-xl p-3 shadow-lg text-left z-40"
          role="dialog"
          aria-label="Private Blockchain Map Block Details"
        >
          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-neutral-100">
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-alumni-cyan shrink-0" />
              <span className="font-display text-[10px] font-bold tracking-wider text-neutral-900">
                PRIVATE BLOCKCHAIN MAP
              </span>
            </div>
            <span className="font-mono-num text-[9px] font-semibold text-alumni-cyan">
              #{activeBlockchainMarker.blockHeight}
            </span>
          </div>

          <div className="mt-2 space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between">
              <span className="text-neutral-500">Marker</span>
              <span className="font-mono-num font-semibold text-neutral-900">
                {activeBlockchainMarker.mileLabel} · {activeBlockchainMarker.locationLabel}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-neutral-500">Prior Car</span>
              <span className="font-mono-num font-semibold text-alumni-cyan">
                {activeBlockchainMarker.priorCarAction}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-neutral-500">Digital Lock</span>
              <span className="font-mono-num text-neutral-800">
                {offlineMode ? 'OFFLINE GPS-FREE VERIFIED' : 'VERIFIED · GPS-FREE READY'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-neutral-500">Fleet Proofs</span>
              <span className="font-mono-num text-neutral-700">
                {activeBlockchainMarker.fleetConfirmations} cars
              </span>
            </div>
            <div className="pt-1 border-t border-neutral-100 font-mono-num text-[9px] text-neutral-400 truncate">
              HASH {activeBlockchainMarker.blockHash}
            </div>
          </div>

          {!zeroDistraction && (
            <button
              type="button"
              onClick={() => setActiveScreen(15)}
              className="mt-2.5 w-full py-1 rounded-md border border-neutral-200 text-[10px] font-mono-num font-semibold text-neutral-700 hover:border-alumni-cyan hover:text-alumni-cyan transition-colors cursor-pointer"
            >
              OPEN CHAIN LEDGER › 15
            </button>
          )}
        </div>
      )}
    </div>
  );
};

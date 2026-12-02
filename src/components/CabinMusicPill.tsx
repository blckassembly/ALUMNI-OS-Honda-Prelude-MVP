import React from 'react';
import { Music, Pause, Play, SkipForward } from 'lucide-react';
import { useCabinMusic } from '../context/MusicContext';

/**
 * Compact two-color Cabin Audio pill for Screen 16.
 * Fades unobtrusively while driving so zero distraction is preserved.
 */
export const CabinMusicPill: React.FC<{ zeroDistraction?: boolean }> = ({
  zeroDistraction = false,
}) => {
  const { isPlaying, activeStation, togglePlay, nextStation } = useCabinMusic();

  return (
    <div
      data-swipe-ignore="true"
      className={`flex items-center gap-1 transition-opacity duration-200 ${
        zeroDistraction
          ? isPlaying
            ? 'opacity-45 hover:opacity-100 focus-within:opacity-100'
            : 'opacity-35 hover:opacity-100 focus-within:opacity-100'
          : 'opacity-100'
      }`}
    >
      <button
        type="button"
        onClick={togglePlay}
        aria-label={isPlaying ? `Pause ${activeStation.name}` : `Play ${activeStation.name}`}
        className={`h-8 px-2.5 rounded-full border text-[10px] font-mono-num font-semibold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer ${
          isPlaying
            ? 'bg-neutral-900 border-neutral-900 text-white hover:bg-neutral-800'
            : 'bg-white border-neutral-300 text-neutral-800 hover:border-neutral-500'
        }`}
        title={isPlaying ? `Pause ${activeStation.name}` : `Play ${activeStation.name}`}
      >
        {isPlaying ? <Pause className="w-3 h-3 shrink-0" /> : <Music className="w-3 h-3 shrink-0" />}
        <span className="max-w-[110px] truncate">
          {isPlaying ? activeStation.name : 'MUSIC'}
        </span>
      </button>

      {isPlaying && (
        <button
          type="button"
          onClick={nextStation}
          aria-label="Next music station"
          title="Next station"
          className="w-8 h-8 rounded-full bg-white border border-neutral-300 text-neutral-700 hover:border-neutral-500 hover:text-neutral-950 flex items-center justify-center shadow-xs transition-colors cursor-pointer"
        >
          <SkipForward className="w-3.5 h-3.5" />
        </button>
      )}
      {!isPlaying && !zeroDistraction && (
        <button
          type="button"
          onClick={togglePlay}
          aria-label="Start cabin music"
          title={`Start ${activeStation.name}`}
          className="w-8 h-8 rounded-full bg-white border border-neutral-300 text-neutral-700 hover:border-neutral-500 hover:text-neutral-950 flex items-center justify-center shadow-xs transition-colors cursor-pointer"
        >
          <Play className="w-3 h-3 ml-0.5" />
        </button>
      )}
    </div>
  );
};

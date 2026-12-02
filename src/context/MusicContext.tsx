import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  CabinMusicEngine,
  MUSIC_STATIONS,
  type MusicStation,
  type MusicStationId,
} from '../audio/CabinMusicEngine';
import { useSimulation } from './SimulationContext';

interface MusicContextValue {
  isPlaying: boolean;
  stationId: MusicStationId;
  activeStation: MusicStation;
  stations: MusicStation[];
  volume: number;
  togglePlay: () => void;
  play: () => void;
  pause: () => void;
  selectStation: (id: MusicStationId, autoPlay?: boolean) => void;
  nextStation: () => void;
  prevStation: () => void;
  setVolume: (vol: number) => void;
}

const MusicContext = createContext<MusicContextValue | null>(null);

export const MusicProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { cabin, setCabin } = useSimulation();
  const engineRef = useRef<CabinMusicEngine | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [stationId, setStationId] = useState<MusicStationId>('sf-lofi');
  const [volume, setVolumeState] = useState<number>(0.55);

  if (!engineRef.current && typeof window !== 'undefined') {
    engineRef.current = new CabinMusicEngine();
  }

  useEffect(() => {
    return () => {
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, []);

  // Keep engine in sync when Cabin audioSource is switched to Muted
  useEffect(() => {
    if (cabin.audioSource === 'Muted' && isPlaying) {
      engineRef.current?.pause();
      setIsPlaying(false);
    }
  }, [cabin.audioSource, isPlaying]);

  const play = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (cabin.audioSource === 'Muted') {
      setCabin((c) => ({ ...c, audioSource: 'ALUMNI Spatial Audio' }));
    }
    engine.setStation(stationId);
    engine.setVolume(volume);
    void engine.play();
    setIsPlaying(true);
  }, [cabin.audioSource, setCabin, stationId, volume]);

  const pause = useCallback(() => {
    engineRef.current?.pause();
    setIsPlaying(false);
  }, []);

  const togglePlay = useCallback(() => {
    if (isPlaying) {
      pause();
    } else {
      play();
    }
  }, [isPlaying, pause, play]);

  const selectStation = useCallback(
    (id: MusicStationId, autoPlay = true) => {
      setStationId(id);
      const engine = engineRef.current;
      if (!engine) return;
      engine.setStation(id);
      if (autoPlay) {
        if (cabin.audioSource === 'Muted') {
          setCabin((c) => ({ ...c, audioSource: 'ALUMNI Spatial Audio' }));
        }
        engine.setVolume(volume);
        void engine.play();
        setIsPlaying(true);
      }
    },
    [cabin.audioSource, setCabin, volume]
  );

  const nextStation = useCallback(() => {
    const idx = MUSIC_STATIONS.findIndex((s) => s.id === stationId);
    const next = MUSIC_STATIONS[(idx + 1) % MUSIC_STATIONS.length];
    selectStation(next.id, isPlaying);
  }, [isPlaying, selectStation, stationId]);

  const prevStation = useCallback(() => {
    const idx = MUSIC_STATIONS.findIndex((s) => s.id === stationId);
    const prev = MUSIC_STATIONS[(idx - 1 + MUSIC_STATIONS.length) % MUSIC_STATIONS.length];
    selectStation(prev.id, isPlaying);
  }, [isPlaying, selectStation, stationId]);

  const setVolume = useCallback((vol: number) => {
    const clamped = Math.max(0, Math.min(1, vol));
    setVolumeState(clamped);
    engineRef.current?.setVolume(clamped);
  }, []);

  const activeStation =
    MUSIC_STATIONS.find((s) => s.id === stationId) ?? MUSIC_STATIONS[0];

  return (
    <MusicContext.Provider
      value={{
        isPlaying,
        stationId,
        activeStation,
        stations: MUSIC_STATIONS,
        volume,
        togglePlay,
        play,
        pause,
        selectStation,
        nextStation,
        prevStation,
        setVolume,
      }}
    >
      {children}
    </MusicContext.Provider>
  );
};

export function useCabinMusic(): MusicContextValue {
  const ctx = useContext(MusicContext);
  if (!ctx) {
    throw new Error('useCabinMusic must be used inside <MusicProvider>');
  }
  return ctx;
}

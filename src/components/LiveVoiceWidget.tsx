import React, { useState } from 'react';
import { Mic, MicOff, PhoneOff, Volume2 } from 'lucide-react';
import { useSimulation } from '../context/SimulationContext';
import { useGeminiLiveVoice } from '../hooks/useGeminiLiveVoice';

/**
 * High-contrast two-color Voice Co-Pilot trigger + compact transcript card powered by Gemini Live (gemini-3.8-live).
 * Whisper-quiet while driving so zero distraction is preserved; tap Mic to start/end bidirectional voice conversation.
 */
export const LiveVoiceWidget: React.FC<{ zeroDistraction?: boolean }> = ({
  zeroDistraction = false,
}) => {
  const { vehicle, currentCorridorZone, lastDecision, museConnected, conflictActive } = useSimulation();
  const { status, errorMessage, transcripts, isMuted, setIsMuted, startVoice, stopVoice } =
    useGeminiLiveVoice();
  const [panelOpen, setPanelOpen] = useState(false);

  const isActive = status === 'connecting' || status === 'listening' || status === 'speaking';

  const handleToggleVoice = () => {
    if (isActive) {
      stopVoice();
      return;
    }
    setPanelOpen(true);
    const contextPrompt = `Vehicle telemetry update: Honda Prelude moving at ${Math.round(vehicle.speedMph)} MPH in ${currentCorridorZone.label} (speed limit ${currentCorridorZone.speedLimitMph} MPH). Muse status: ${museConnected ? 'connected' : 'standby'}, current action: ${lastDecision.maneuver.replaceAll('_', ' ')}${conflictActive ? ', bridge work-zone hazard active ahead' : ''}. Greet me briefly and confirm you are ready.`;
    void startVoice(contextPrompt);
  };

  return (
    <div
      data-swipe-ignore="true"
      className={`relative flex flex-col items-end gap-1.5 transition-opacity duration-200 ${
        zeroDistraction && !isActive && !panelOpen
          ? 'opacity-45 hover:opacity-100 focus-within:opacity-100'
          : 'opacity-100'
      }`}
    >
      {panelOpen && (
        <div className="w-64 bg-white border border-neutral-300 rounded-xl shadow-lg p-3 text-left z-30">
          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-neutral-200">
            <div className="flex items-center gap-1.5">
              <span
                className={`w-2 h-2 rounded-full ${
                  status === 'speaking'
                    ? 'bg-alumni-cyan animate-ping'
                    : status === 'listening'
                      ? 'bg-emerald-500 animate-pulse'
                      : status === 'connecting'
                        ? 'bg-amber-500 animate-pulse'
                        : status === 'error'
                          ? 'bg-red-500'
                          : 'bg-neutral-400'
                }`}
              />
              <span className="font-display text-[10px] font-bold tracking-wider text-neutral-900">
                VOICE CO-PILOT · GEMINI LIVE
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPanelOpen(false)}
              className="text-[10px] font-mono-num text-neutral-500 hover:text-neutral-900 cursor-pointer"
            >
              HIDE
            </button>
          </div>

          {errorMessage && (
            <div className="mt-2 px-2 py-1.5 rounded bg-red-50 border border-red-200 text-[10px] font-mono-num text-red-700">
              {errorMessage}
            </div>
          )}

          <div className="mt-2 max-h-28 overflow-y-auto space-y-1.5 text-[11px] leading-snug">
            {transcripts.length === 0 ? (
              <div className="text-neutral-500 font-mono-num text-[10px]">
                {status === 'connecting'
                  ? 'Opening live voice channel…'
                  : status === 'listening'
                    ? 'Listening… ask about speed, route, or hazards.'
                    : 'Tap the mic button to speak with your co-pilot.'}
              </div>
            ) : (
              transcripts.slice(-4).map((t) => (
                <div
                  key={t.id}
                  className={`px-2 py-1 rounded ${
                    t.role === 'user'
                      ? 'bg-neutral-100 text-neutral-800 ml-3'
                      : 'bg-blue-50 text-neutral-900 mr-3 border border-blue-100'
                  }`}
                >
                  <span className="font-mono-num text-[9px] font-bold uppercase text-neutral-500 mr-1">
                    {t.role === 'user' ? 'YOU' : 'COPILOT'}:
                  </span>
                  {t.text}
                </div>
              ))
            )}
          </div>

          {isActive && (
            <div className="mt-2 pt-1.5 border-t border-neutral-100 flex items-center justify-between gap-1.5">
              <button
                type="button"
                onClick={() => setIsMuted((m) => !m)}
                className="px-2 py-1 rounded-md border border-neutral-300 text-[10px] font-mono-num font-semibold text-neutral-800 hover:bg-neutral-100 flex items-center gap-1 cursor-pointer"
              >
                {isMuted ? <MicOff className="w-3 h-3 text-amber-600" /> : <Mic className="w-3 h-3" />}
                {isMuted ? 'UNMUTE' : 'MUTE'}
              </button>
              <button
                type="button"
                onClick={stopVoice}
                className="px-2 py-1 rounded-md bg-neutral-900 text-white text-[10px] font-mono-num font-semibold hover:bg-neutral-800 flex items-center gap-1 cursor-pointer"
              >
                <PhoneOff className="w-3 h-3" />
                END VOICE
              </button>
            </div>
          )}
        </div>
      )}

      <div className="flex items-center gap-1.5">
        {isActive && !panelOpen && (
          <button
            type="button"
            onClick={() => setPanelOpen(true)}
            className="px-2.5 py-1 rounded-full bg-white border border-neutral-300 text-[10px] font-mono-num font-semibold text-neutral-900 shadow-xs cursor-pointer"
          >
            {status === 'speaking' ? 'SPEAKING' : 'LISTENING'}
          </button>
        )}
        <button
          type="button"
          onClick={handleToggleVoice}
          className={`px-2.5 py-1.5 rounded-full border text-[10px] font-mono-num font-semibold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer ${
            isActive
              ? 'bg-alumni-cyan text-white border-alumni-cyan'
              : 'bg-white text-neutral-900 border-neutral-300 hover:border-neutral-500'
          }`}
          title={isActive ? 'Stop Gemini Live voice session' : 'Start Gemini Live voice conversation'}
        >
          {status === 'speaking' ? (
            <Volume2 className="w-3.5 h-3.5 animate-pulse" />
          ) : (
            <Mic className="w-3.5 h-3.5" />
          )}
          <span>{isActive ? 'VOICE ON' : 'VOICE'}</span>
        </button>
      </div>
    </div>
  );
};

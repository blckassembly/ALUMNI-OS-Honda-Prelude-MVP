import { useCallback, useEffect, useRef, useState } from 'react';

export type LiveVoiceStatus = 'idle' | 'connecting' | 'listening' | 'speaking' | 'error';

export interface VoiceTranscriptEntry {
  id: string;
  role: 'user' | 'model';
  text: string;
}

function base64ToInt16Array(b64: string): Int16Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Int16Array(bytes.buffer);
}

function int16ToBase64(pcm: Int16Array): string {
  const bytes = new Uint8Array(pcm.buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function useGeminiLiveVoice() {
  const [status, setStatus] = useState<LiveVoiceStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [transcripts, setTranscripts] = useState<VoiceTranscriptEntry[]>([]);
  const [isMuted, setIsMuted] = useState<boolean>(false);

  const wsRef = useRef<WebSocket | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const nextPlaybackTimeRef = useRef<number>(0);
  const isMutedRef = useRef<boolean>(isMuted);

  isMutedRef.current = isMuted;

  const stopVoice = useCallback(() => {
    try {
      wsRef.current?.close();
    } catch {
      // Ignore close error
    }
    wsRef.current = null;

    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }

    if (inputCtxRef.current) {
      void inputCtxRef.current.close();
      inputCtxRef.current = null;
    }

    if (outputCtxRef.current) {
      void outputCtxRef.current.close();
      outputCtxRef.current = null;
    }

    nextPlaybackTimeRef.current = 0;
    setStatus('idle');
  }, []);

  useEffect(() => {
    return () => {
      stopVoice();
    };
  }, [stopVoice]);

  const appendTranscript = useCallback((role: 'user' | 'model', chunkText: string) => {
    const clean = chunkText.trim();
    if (!clean) return;
    setTranscripts((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.role === role) {
        return [
          ...prev.slice(0, -1),
          { ...last, text: `${last.text} ${clean}`.trim() },
        ];
      }
      return [...prev, { id: `${Date.now()}-${Math.random()}`, role, text: clean }];
    });
  }, []);

  const playPcm24k = useCallback((b64: string) => {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!outputCtxRef.current) {
      outputCtxRef.current = new AudioCtx({ sampleRate: 24000 });
    }
    const ctx = outputCtxRef.current;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const pcm = base64ToInt16Array(b64);
    const buffer = ctx.createBuffer(1, pcm.length, 24000);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) {
      channel[i] = pcm[i] / 32768;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);

    const startAt = Math.max(ctx.currentTime, nextPlaybackTimeRef.current);
    src.start(startAt);
    nextPlaybackTimeRef.current = startAt + buffer.duration;
    setStatus('speaking');
    src.onended = () => {
      if (ctx.currentTime >= nextPlaybackTimeRef.current - 0.05) {
        setStatus((s) => (s === 'speaking' ? 'listening' : s));
      }
    };
  }, []);

  const startVoice = useCallback(
    async (initialPrompt?: string) => {
      stopVoice();
      setErrorMessage(null);
      setStatus('connecting');

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/api/live/ws`);
      wsRef.current = ws;

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(String(evt.data)) as {
            type?: string;
            text?: string;
            data?: string;
            message?: string;
          };
          if (msg.type === 'ready') {
            setStatus('listening');
            if (initialPrompt) {
              ws.send(JSON.stringify({ type: 'text', text: initialPrompt }));
            }
          } else if (msg.type === 'input_transcription' && msg.text) {
            appendTranscript('user', msg.text);
          } else if (msg.type === 'output_transcription' && msg.text) {
            appendTranscript('model', msg.text);
          } else if (msg.type === 'audio' && msg.data) {
            playPcm24k(msg.data);
          } else if (msg.type === 'interrupted') {
            nextPlaybackTimeRef.current = 0;
            setStatus('listening');
          } else if (msg.type === 'error') {
            setErrorMessage(msg.message ?? 'Gemini Live voice error.');
            setStatus('error');
          } else if (msg.type === 'closed') {
            setStatus((s) => (s === 'error' ? 'error' : 'idle'));
          }
        } catch {
          // Ignore malformed WS payloads
        }
      };

      ws.onerror = () => {
        setErrorMessage('Voice WebSocket connection failed.');
        setStatus('error');
      };

      ws.onclose = () => {
        setStatus((s) => (s === 'error' ? 'error' : 'idle'));
      };

      // Request microphone stream for 16kHz PCM streaming
      try {
        if (navigator.mediaDevices?.getUserMedia) {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          micStreamRef.current = stream;

          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
          if (AudioCtx) {
            const inputCtx = new AudioCtx({ sampleRate: 16000 });
            inputCtxRef.current = inputCtx;
            const source = inputCtx.createMediaStreamSource(stream);
            const processor = inputCtx.createScriptProcessor(4096, 1, 1);
            processor.onaudioprocess = (ev) => {
              if (isMutedRef.current || ws.readyState !== WebSocket.OPEN) return;
              const floatData = ev.inputBuffer.getChannelData(0);
              const pcm = new Int16Array(floatData.length);
              for (let i = 0; i < floatData.length; i++) {
                const s = Math.max(-1, Math.min(1, floatData[i]));
                pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
              }
              ws.send(JSON.stringify({ type: 'audio', data: int16ToBase64(pcm) }));
            };
            source.connect(processor);
            processor.connect(inputCtx.destination);
          }
        }
      } catch {
        // Microphone optional — text prompt + audio response still works
      }
    },
    [appendTranscript, playPcm24k, stopVoice]
  );

  return {
    status,
    errorMessage,
    transcripts,
    isMuted,
    setIsMuted,
    startVoice,
    stopVoice,
  };
}

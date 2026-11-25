import { useCallback, useEffect, useRef, useState } from 'react';

export type LiveVoiceStatus = 'idle' | 'connecting' | 'listening' | 'speaking' | 'error';

export interface VoiceTranscriptEntry {
  id: string;
  role: 'user' | 'model' | 'system';
  text: string;
}

function float32ToPcm16Base64(float32: Float32Array): string {
  const pcm16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(pcm16.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64Pcm24ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const pcm16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(pcm16.length);
  for (let i = 0; i < pcm16.length; i++) {
    float32[i] = pcm16[i] / 32768;
  }
  return float32;
}

export function useGeminiLiveVoice() {
  const [status, setStatus] = useState<LiveVoiceStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [transcripts, setTranscripts] = useState<VoiceTranscriptEntry[]>([]);
  const [isMuted, setIsMuted] = useState<boolean>(false);

  const wsRef = useRef<WebSocket | null>(null);
  const captureCtxRef = useRef<AudioContext | null>(null);
  const playbackCtxRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const activePlaybackNodesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextStartTimeRef = useRef<number>(0);
  const mutedRef = useRef<boolean>(false);
  const activeInputMsgIdRef = useRef<string | null>(null);
  const activeOutputMsgIdRef = useRef<string | null>(null);

  mutedRef.current = isMuted;

  const stopPlaybackQueue = useCallback(() => {
    for (const node of activePlaybackNodesRef.current) {
      try {
        node.stop();
        node.disconnect();
      } catch {
        // Ignore already stopped nodes
      }
    }
    activePlaybackNodesRef.current.clear();
    if (playbackCtxRef.current) {
      nextStartTimeRef.current = playbackCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
  }, []);

  const appendOrUpdateTranscript = useCallback(
    (role: 'user' | 'model', chunk: string, activeIdRef: React.MutableRefObject<string | null>) => {
      if (!chunk) return;
      setTranscripts((prev) => {
        if (activeIdRef.current) {
          return prev.map((entry) =>
            entry.id === activeIdRef.current ? { ...entry, text: `${entry.text}${chunk}` } : entry
          );
        }
        const id = `${role}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        activeIdRef.current = id;
        return [...prev.slice(-11), { id, role, text: chunk }];
      });
    },
    []
  );

  const enqueueAudioChunk = useCallback((base64Data: string) => {
    const ctx = playbackCtxRef.current;
    if (!ctx) return;

    const samples = base64Pcm24ToFloat32(base64Data);
    if (samples.length === 0) return;

    const buffer = ctx.createBuffer(1, samples.length, 24000);
    buffer.getChannelData(0).set(samples);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);

    const startTime = Math.max(ctx.currentTime + 0.02, nextStartTimeRef.current);
    nextStartTimeRef.current = startTime + buffer.duration;

    activePlaybackNodesRef.current.add(source);
    source.onended = () => {
      activePlaybackNodesRef.current.delete(source);
      if (activePlaybackNodesRef.current.size === 0 && wsRef.current?.readyState === WebSocket.OPEN) {
        setStatus('listening');
      }
    };

    setStatus('speaking');
    source.start(startTime);
  }, []);

  const stopVoice = useCallback(() => {
    stopPlaybackQueue();

    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (sourceNodeRef.current) {
      sourceNodeRef.current.disconnect();
      sourceNodeRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (captureCtxRef.current) {
      void captureCtxRef.current.close();
      captureCtxRef.current = null;
    }
    if (playbackCtxRef.current) {
      void playbackCtxRef.current.close();
      playbackCtxRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // Ignore close errors
      }
      wsRef.current = null;
    }
    activeInputMsgIdRef.current = null;
    activeOutputMsgIdRef.current = null;
    setStatus('idle');
  }, [stopPlaybackQueue]);

  const startVoice = useCallback(
    async (initialContextPrompt?: string) => {
      if (status === 'connecting' || status === 'listening' || status === 'speaking') return;

      setErrorMessage(null);
      setStatus('connecting');

      try {
        // Request microphone + prepare audio contexts synchronously inside user interaction flow
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            sampleRate: 16000,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        mediaStreamRef.current = stream;

        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const captureCtx = new AudioCtx({ sampleRate: 16000 });
        const playbackCtx = new AudioCtx({ sampleRate: 24000 });
        await captureCtx.resume();
        await playbackCtx.resume();
        captureCtxRef.current = captureCtx;
        playbackCtxRef.current = playbackCtx;
        nextStartTimeRef.current = playbackCtx.currentTime;

        const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const ws = new WebSocket(`${wsProto}//${window.location.host}/api/live/ws`);
        wsRef.current = ws;

        ws.onopen = () => {
          // Hook up mic streaming once WebSocket connects
          const source = captureCtx.createMediaStreamSource(stream);
          const processor = captureCtx.createScriptProcessor(2048, 1, 1);
          sourceNodeRef.current = source;
          processorRef.current = processor;

          processor.onaudioprocess = (ev) => {
            if (mutedRef.current || ws.readyState !== WebSocket.OPEN) return;
            const inputData = ev.inputBuffer.getChannelData(0);
            const encoded = float32ToPcm16Base64(inputData);
            ws.send(JSON.stringify({ type: 'audio', data: encoded }));
          };

          source.connect(processor);
          processor.connect(captureCtx.destination);
        };

        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(String(event.data)) as {
              type?: string;
              data?: string;
              text?: string;
              message?: string;
            };

            if (msg.type === 'ready') {
              setStatus('listening');
              if (initialContextPrompt && ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: 'text', text: initialContextPrompt }));
              }
            } else if (msg.type === 'audio' && msg.data) {
              enqueueAudioChunk(msg.data);
            } else if (msg.type === 'interrupted') {
              stopPlaybackQueue();
              activeOutputMsgIdRef.current = null;
              setStatus('listening');
            } else if (msg.type === 'input_transcription' && msg.text) {
              activeOutputMsgIdRef.current = null;
              appendOrUpdateTranscript('user', msg.text, activeInputMsgIdRef);
            } else if (msg.type === 'output_transcription' && msg.text) {
              activeInputMsgIdRef.current = null;
              appendOrUpdateTranscript('model', msg.text, activeOutputMsgIdRef);
            } else if (msg.type === 'turn_complete') {
              activeInputMsgIdRef.current = null;
              activeOutputMsgIdRef.current = null;
            } else if (msg.type === 'error') {
              setErrorMessage(msg.message ?? 'Gemini Live session error.');
              setStatus('error');
            } else if (msg.type === 'closed') {
              stopVoice();
            }
          } catch {
            // Ignore unparseable messages
          }
        };

        ws.onerror = () => {
          setErrorMessage('Voice WebSocket connection failed.');
          setStatus('error');
        };

        ws.onclose = () => {
          if (wsRef.current === ws) {
            stopVoice();
          }
        };
      } catch (err) {
        stopVoice();
        setErrorMessage(
          err instanceof Error ? err.message : 'Microphone access is required for Voice Co-Pilot.'
        );
        setStatus('error');
      }
    },
    [appendOrUpdateTranscript, enqueueAudioChunk, status, stopPlaybackQueue, stopVoice]
  );

  const sendContextNote = useCallback((text: string) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN && text.trim()) {
      ws.send(JSON.stringify({ type: 'text', text: text.trim() }));
    }
  }, []);

  useEffect(() => {
    return () => {
      stopVoice();
    };
  }, [stopVoice]);

  return {
    status,
    errorMessage,
    transcripts,
    isMuted,
    setIsMuted,
    startVoice,
    stopVoice,
    sendContextNote,
  };
}

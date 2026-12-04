"use client";

export type LiveSessionStatus =
  | "disconnected"
  | "connecting"
  | "connected"
  | "speaking"
  | "listening"
  | "error";

export type LiveAudioClientCallbacks = {
  onStatusChange?: (status: LiveSessionStatus) => void;
  onTranscription?: (text: string, isUser: boolean) => void;
  onError?: (error: string) => void;
  onAudioLevel?: (level: number) => void;
};

const LIVE_AUDIO_SPEECH_RMS_THRESHOLD = 0.01;
const LIVE_AUDIO_SILENCE_END_SECONDS = 0.7;

type LiveSessionConfig = {
  configured: boolean;
  error?: string;
  languageCode?: string;
  model: string;
  systemInstruction: string;
  voiceName?: string;
  wsUrl: string;
};

type Transcript = { text?: unknown } | null | undefined;

type GeminiLiveMessage = {
  error?: { message?: unknown };
  setupComplete?: unknown;
  serverContent?: {
    inputTranscription?: Transcript;
    interrupted?: boolean;
    modelTurn?: {
      parts?: Array<{
        inlineData?: { data?: string; mimeType?: string };
        text?: string;
      }>;
    };
    outputTranscription?: Transcript;
    turnComplete?: boolean;
  };
};

export class LiveAudioClient {
  private ws: WebSocket | null = null;
  private audioContext: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private microphoneSource: MediaStreamAudioSourceNode | null = null;
  private processor: ScriptProcessorNode | null = null;
  private microphoneOutputGain: GainNode | null = null;
  private readonly callbacks: LiveAudioClientCallbacks;
  private status: LiveSessionStatus = "disconnected";
  private isMuted = false;
  private connectionId = 0;
  private connectionAbortController: AbortController | null = null;
  private readonly activeAudioSources = new Set<AudioBufferSourceNode>();
  private nextPlaybackTime = 0;
  private turnCompletePending = false;
  private speechDetected = false;
  private lastSpeechAt = 0;

  constructor(callbacks: LiveAudioClientCallbacks = {}) {
    this.callbacks = callbacks;
  }

  private setStatus(status: LiveSessionStatus) {
    this.status = status;
    this.callbacks.onStatusChange?.(status);
  }

  async connect(
    language = navigator.language || "en",
    authHeaders: HeadersInit = {}
  ): Promise<void> {
    if (this.status !== "disconnected") {
      return;
    }
    const connectionId = ++this.connectionId;
    this.setStatus("connecting");

    try {
      const controller = new AbortController();
      this.connectionAbortController = controller;
      const query = new URLSearchParams({ lang: language });
      const res = await fetch(`/api/voice/session?${query}`, {
        cache: "no-store",
        credentials: "same-origin",
        headers: authHeaders,
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error("Impossible de créer la session vocale");
      }
      const config = (await res.json()) as LiveSessionConfig;
      if (connectionId !== this.connectionId) {
        return;
      }

      if (!config.configured) {
        throw new Error(config.error || "Idealy Live API non configurée");
      }

      const socket = new WebSocket(config.wsUrl);
      this.ws = socket;

      await new Promise<void>((resolve, reject) => {
        let setupReceived = false;
        const setupTimeout = window.setTimeout(() => {
          if (setupReceived) {
            return;
          }
          reject(new Error("Idealy Live n’a pas confirmé la configuration."));
          socket.close();
        }, 15_000);

        const clearSetupTimeout = () => window.clearTimeout(setupTimeout);

        socket.onopen = () => {
          if (connectionId !== this.connectionId) {
            socket.close();
            return;
          }

          const speechConfig: Record<string, unknown> = {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: config.voiceName || "Aoede",
              },
            },
          };
          if (config.languageCode) {
            speechConfig.languageCode = config.languageCode;
          }

          socket.send(
            JSON.stringify({
              setup: {
                generationConfig: {
                  responseModalities: ["AUDIO"],
                  speechConfig,
                },
                inputAudioTranscription: {},
                model: `models/${config.model}`,
                outputAudioTranscription: {},
                realtimeInputConfig: {
                  automaticActivityDetection: {
                    prefixPaddingMs: 200,
                    silenceDurationMs: 700,
                  },
                },
                systemInstruction: {
                  parts: [{ text: config.systemInstruction }],
                },
              },
            })
          );
        };

        socket.onmessage = async (event) => {
          if (connectionId !== this.connectionId) {
            return;
          }
          try {
            const raw =
              typeof event.data === "string"
                ? event.data
                : await (event.data as Blob).text();
            const response = JSON.parse(raw) as GeminiLiveMessage;

            if (response.error) {
              const detail =
                typeof response.error.message === "string"
                  ? response.error.message
                  : "Idealy Live a rejeté la configuration.";
              if (setupReceived) {
                this.fail(detail);
              } else {
                clearSetupTimeout();
                reject(new Error(detail));
              }
              return;
            }

            if (response.setupComplete && !setupReceived) {
              setupReceived = true;
              clearSetupTimeout();
              this.setStatus("connected");
              resolve();
              void this.startMicrophone(connectionId);
            }

            this.handleServerMessage(response);
          } catch {
            // Ignore malformed or non-JSON frames; the next valid event can still arrive.
          }
        };

        socket.onerror = () => {
          if (setupReceived) {
            this.fail("Erreur de connexion WebSocket Live API");
          } else {
            clearSetupTimeout();
            reject(new Error("Erreur de connexion WebSocket Live API"));
          }
        };

        socket.onclose = () => {
          clearSetupTimeout();
          if (connectionId !== this.connectionId) {
            return;
          }
          if (!setupReceived) {
            reject(
              new Error(
                "Gemini Live a fermé la connexion avant sa configuration."
              )
            );
            return;
          }
          if (this.status !== "error") {
            this.fail("La connexion vocale Gemini Live a été interrompue.");
          }
        };
      });
    } catch (err) {
      if (connectionId !== this.connectionId) {
        return;
      }
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      const msg = err instanceof Error ? err.message : "Erreur connexion Live";
      this.fail(msg);
    }
  }

  private handleServerMessage(response: GeminiLiveMessage) {
    const { serverContent } = response;
    if (!serverContent) {
      return;
    }

    const {
      inputTranscription,
      outputTranscription,
      interrupted,
      modelTurn,
      turnComplete,
    } = serverContent;
    if (inputTranscription) {
      const { text } = inputTranscription;
      if (typeof text === "string" && text.trim()) {
        this.callbacks.onTranscription?.(text, true);
      }
    }

    if (outputTranscription) {
      const { text } = outputTranscription;
      if (typeof text === "string" && text.trim()) {
        this.callbacks.onTranscription?.(text, false);
      }
    }

    if (interrupted) {
      this.stopPlayback();
      this.turnCompletePending = false;
      this.setStatus("listening");
    }

    const parts = modelTurn?.parts;
    if (Array.isArray(parts)) {
      for (const part of parts) {
        if (part.inlineData?.mimeType?.startsWith("audio/pcm")) {
          this.setStatus("speaking");
          this.playPcmChunk(part.inlineData.data ?? "");
        } else if (part.text && !outputTranscription) {
          this.callbacks.onTranscription?.(part.text, false);
        }
      }
    }

    if (turnComplete) {
      this.turnCompletePending = true;
      if (this.activeAudioSources.size === 0) {
        this.turnCompletePending = false;
        this.setStatus("listening");
      }
    }
  }

  private async startMicrophone(connectionId: number) {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      this.audioContext = new AudioCtx();
      await this.audioContext.resume();

      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          sampleRate: 16_000,
        },
      });
      if (connectionId !== this.connectionId) {
        this.stopAudioInput();
        return;
      }

      this.microphoneSource = this.audioContext.createMediaStreamSource(
        this.mediaStream
      );
      this.processor = this.audioContext.createScriptProcessor(4096, 1, 1);
      this.microphoneOutputGain = this.audioContext.createGain();
      this.microphoneOutputGain.gain.value = 0;

      this.processor.onaudioprocess = (event) => {
        if (this.isMuted || this.status === "disconnected") {
          return;
        }

        const inputData = event.inputBuffer.getChannelData(0);
        let sum = 0;
        for (const sample of inputData) {
          sum += sample * sample;
        }
        const rms = Math.sqrt(sum / inputData.length);
        const audioTime = this.audioContext?.currentTime ?? 0;
        if (rms >= LIVE_AUDIO_SPEECH_RMS_THRESHOLD) {
          this.speechDetected = true;
          this.lastSpeechAt = audioTime;
        }
        this.callbacks.onAudioLevel?.(Math.min(1, rms * 5));

        const sourceRate = this.audioContext?.sampleRate ?? 16_000;
        const outputLength = Math.max(
          1,
          Math.floor((inputData.length * 16_000) / sourceRate)
        );
        const pcm16 = new Int16Array(outputLength);
        for (let i = 0; i < outputLength; i++) {
          const sourceIndex = (i * sourceRate) / 16_000;
          const lowerIndex = Math.floor(sourceIndex);
          const upperIndex = Math.min(lowerIndex + 1, inputData.length - 1);
          const fraction = sourceIndex - lowerIndex;
          const interpolated =
            inputData[lowerIndex] * (1 - fraction) +
            inputData[upperIndex] * fraction;
          const sample = Math.max(-1, Math.min(1, interpolated));
          pcm16[i] = sample < 0 ? sample * 0x80_00 : sample * 0x7f_ff;
        }

        const binary = String.fromCharCode(...new Uint8Array(pcm16.buffer));
        const base64Audio = btoa(binary);
        const socket = this.ws;
        if (socket?.readyState === WebSocket.OPEN) {
          socket.send(
            JSON.stringify({
              realtimeInput: {
                audio: {
                  data: base64Audio,
                  mimeType: "audio/pcm;rate=16000",
                },
              },
            })
          );
          if (
            this.speechDetected &&
            audioTime - this.lastSpeechAt >= LIVE_AUDIO_SILENCE_END_SECONDS
          ) {
            socket.send(
              JSON.stringify({ realtimeInput: { audioStreamEnd: true } })
            );
            this.speechDetected = false;
          }
        }
      };

      this.microphoneSource.connect(this.processor);
      this.processor.connect(this.microphoneOutputGain);
      this.microphoneOutputGain.connect(this.audioContext.destination);
      this.setStatus("listening");
    } catch (micError) {
      if (connectionId !== this.connectionId) {
        return;
      }
      console.warn("[Live Audio Mic Error]", micError);
      this.fail(
        "Autorisez le microphone pour démarrer la conversation vocale."
      );
    }
  }

  private playPcmChunk(base64Data: string) {
    try {
      if (!this.audioContext || !base64Data) {
        return;
      }
      const bytes = Uint8Array.from(atob(base64Data), (char) =>
        char.charCodeAt(0)
      );
      const int16Data = new Int16Array(
        bytes.buffer,
        bytes.byteOffset,
        Math.floor(bytes.byteLength / Int16Array.BYTES_PER_ELEMENT)
      );
      const float32Data = new Float32Array(int16Data.length);
      for (let i = 0; i < int16Data.length; i++) {
        float32Data[i] = int16Data[i] / 32_768;
      }

      const buffer = this.audioContext.createBuffer(
        1,
        float32Data.length,
        24_000
      );
      buffer.copyToChannel(float32Data, 0);
      const source = this.audioContext.createBufferSource();
      source.buffer = buffer;
      source.connect(this.audioContext.destination);
      source.onended = () => {
        this.activeAudioSources.delete(source);
        if (this.turnCompletePending && this.activeAudioSources.size === 0) {
          this.turnCompletePending = false;
          this.setStatus("listening");
        }
      };

      const now = this.audioContext.currentTime;
      const startAt = Math.max(now + 0.02, this.nextPlaybackTime);
      this.activeAudioSources.add(source);
      source.start(startAt);
      this.nextPlaybackTime = startAt + buffer.duration;
    } catch {
      // Ignore a malformed audio chunk; later chunks can still be played.
    }
  }

  private stopPlayback() {
    for (const source of this.activeAudioSources) {
      try {
        source.stop();
      } catch {
        // The source may already have ended.
      }
    }
    this.activeAudioSources.clear();
    this.nextPlaybackTime = this.audioContext?.currentTime ?? 0;
  }

  private stopAudioInput() {
    if (this.processor) {
      this.processor.disconnect();
      this.processor.onaudioprocess = null;
      this.processor = null;
    }
    this.microphoneSource?.disconnect();
    this.microphoneSource = null;
    this.microphoneOutputGain?.disconnect();
    this.microphoneOutputGain = null;
    if (this.mediaStream) {
      for (const track of this.mediaStream.getTracks()) {
        track.stop();
      }
      this.mediaStream = null;
    }
    this.speechDetected = false;
    this.lastSpeechAt = 0;
  }

  private fail(message: string) {
    this.connectionId += 1;
    this.connectionAbortController?.abort();
    this.connectionAbortController = null;
    this.stopAudioInput();
    this.stopPlayback();
    if (this.audioContext) {
      void this.audioContext.close().catch(() => undefined);
      this.audioContext = null;
    }
    const socket = this.ws;
    this.ws = null;
    if (socket && socket.readyState < WebSocket.CLOSING) {
      socket.close();
    }
    this.callbacks.onError?.(message);
    this.setStatus("error");
  }

  setMute(muted: boolean) {
    if (this.isMuted === muted) {
      return;
    }
    this.isMuted = muted;
    if (muted && this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } }));
      this.speechDetected = false;
    }
  }

  disconnect() {
    this.connectionId += 1;
    this.connectionAbortController?.abort();
    this.connectionAbortController = null;
    this.stopAudioInput();
    this.stopPlayback();
    if (this.audioContext) {
      void this.audioContext.close().catch(() => undefined);
      this.audioContext = null;
    }
    const socket = this.ws;
    this.ws = null;
    if (socket && socket.readyState < WebSocket.CLOSING) {
      socket.close();
    }
    if (this.status !== "disconnected") {
      this.setStatus("disconnected");
    }
  }
}

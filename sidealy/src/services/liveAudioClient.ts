import { getBearerToken } from "./firebase";
import {
  getStoredVoicePreference,
  getStoredVoiceStyle,
  resolveEffectiveVoice,
  type GeminiLiveVoiceId,
} from "./liveVoices";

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
  onVoiceResolved?: (voiceName: string) => void;
};

export const WAY_VOICE_MAP: Record<string, string> = {
  hunter: "Fenrir",
  mage: "Kore",
  ninja: "Puck",
  professional: "Charon",
};

export function getVoiceForWay(way?: string | null): string {
  if (!way) return "Puck";
  const normalized = way.toLowerCase().trim();
  return WAY_VOICE_MAP[normalized] || "Puck";
}

export function getLiveVoiceSessionErrorMessage(input: {
  status: number;
  hasBearerToken: boolean;
  language: string;
  serverMessage?: string;
}): string {
  const language = input.language.toLowerCase();
  const isFr = language.startsWith("fr");
  const isEs = language.startsWith("es");

  if (input.status === 401 && !input.hasBearerToken) {
    return isFr
      ? "Connectez-vous à Idealy pour utiliser le mode vocal Live."
      : isEs
        ? "Inicia sesión en Idealy para usar el modo de voz en vivo."
        : "Sign in to Idealy to use Live voice mode.";
  }

  if (input.status === 401) {
    return isFr
      ? "Le serveur n’a pas pu vérifier le jeton Firebase de cette session. Votre connexion locale peut rester active ; vérifiez la configuration Firebase côté serveur si le problème persiste."
      : isEs
        ? "El servidor no pudo verificar el token Firebase de esta sesión. Tu sesión local puede seguir activa; revisa la configuración Firebase del servidor si el problema persiste."
        : "The server could not verify this session's Firebase token. Your local sign-in may still be active; check the server-side Firebase configuration if the problem persists.";
  }

  if (input.serverMessage?.trim()) return input.serverMessage.trim();

  return isFr
    ? "Impossible de préparer la session vocale Live. Vérifiez la configuration Gemini et réessayez."
    : isEs
      ? "No se pudo preparar la sesión de voz Live. Revisa la configuración de Gemini e inténtalo de nuevo."
      : "Unable to prepare the Live voice session. Check the Gemini configuration and try again.";
}

const PCM_CHUNK_SAMPLES = 2048;

export class LiveAudioClient {
  private ws: WebSocket | null = null;
  private audioContext: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private callbacks: LiveAudioClientCallbacks;
  private status: LiveSessionStatus = "disconnected";
  private isMuted = false;
  private microphoneStarted = false;
  private connectionFailed = false;
  private pendingPcm = new Int16Array(PCM_CHUNK_SAMPLES);
  private pendingPcmCount = 0;
  private nextPlayTime = 0;

  constructor(callbacks: LiveAudioClientCallbacks = {}) {
    this.callbacks = callbacks;
  }

  private setStatus(status: LiveSessionStatus) {
    this.status = status;
    this.callbacks.onStatusChange?.(status);
  }

  public async connect(voiceOverride?: GeminiLiveVoiceId): Promise<void> {
    if (this.status !== "disconnected" && this.status !== "error") {
      return;
    }
    this.connectionFailed = false;
    this.microphoneStarted = false;
    this.setStatus("connecting");

    try {
      // Proactively acquire microphone during user click gesture for immediate browser prompt
      if (
        typeof navigator !== "undefined" &&
        navigator.mediaDevices?.getUserMedia &&
        !this.mediaStream
      ) {
        try {
          this.mediaStream = await navigator.mediaDevices.getUserMedia({
            audio: {
              channelCount: 1,
              echoCancellation: true,
              noiseSuppression: true,
              sampleRate: 16_000,
            },
          });
        } catch (permError) {
          console.warn(
            "[LiveAudioClient] Media stream prompt deferred or denied:",
            permError
          );
        }
      }

      const bearer = await getBearerToken();
      const headers: Record<string, string> = {};
      if (bearer) {
        headers.Authorization = `Bearer ${bearer}`;
      }
      const way = localStorage.getItem("idealy_user_way") || "ninja";
      const lang = localStorage.getItem("idealy_language") || "en";
      const storedPref = voiceOverride ?? getStoredVoicePreference();
      const effectiveVoice = resolveEffectiveVoice(way, storedPref);
      const voiceStyle = getStoredVoiceStyle();
      headers["x-idealy-way"] = way;
      headers["x-idealy-lang"] = lang;
      headers["x-idealy-voice"] = effectiveVoice;

      const response = await fetch(
        `/api/voice/session?way=${encodeURIComponent(way)}&lang=${encodeURIComponent(lang)}&voice=${encodeURIComponent(effectiveVoice)}&style=${encodeURIComponent(voiceStyle)}`,
        {
          cache: "no-store",
          credentials: "same-origin",
          headers,
        }
      );
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as
          | { error?: unknown; message?: unknown }
          | null;
        const serverMessage =
          typeof payload?.error === "string"
            ? payload.error
            : typeof payload?.message === "string"
              ? payload.message
              : undefined;
        throw new Error(
          getLiveVoiceSessionErrorMessage({
            status: response.status,
            hasBearerToken: Boolean(bearer),
            language: lang,
            serverMessage,
          })
        );
      }
      const config = (await response.json()) as {
        configured?: boolean;
        error?: string;
        model?: string;
        systemInstruction?: string;
        voiceName?: string;
        wsUrl?: string;
      };

      if (!config.configured || !config.wsUrl || !config.model) {
        const isFr = lang.startsWith("fr");
        throw new Error(
          config.error ||
            (isFr
              ? "Gemini Live n’est pas configuré sur le serveur."
              : "Gemini Live is not configured on the server.")
        );
      }

      const resolvedVoice = config.voiceName || effectiveVoice || getVoiceForWay(way);
      this.callbacks.onVoiceResolved?.(resolvedVoice);

      this.ws = new WebSocket(config.wsUrl);
      this.ws.onopen = () => {
        if (this.ws?.readyState !== WebSocket.OPEN) {
          return;
        }
        this.ws.send(
          JSON.stringify({
            setup: {
              generationConfig: {
                responseModalities: ["AUDIO"],
                speechConfig: {
                  voiceConfig: {
                    prebuiltVoiceConfig: {
                      voiceName: resolvedVoice,
                    },
                  },
                },
              },
              ...(config.systemInstruction
                ? {
                    systemInstruction: {
                      parts: [{ text: config.systemInstruction }],
                    },
                  }
                : {}),
              inputAudioTranscription: {},
              model: `models/${config.model}`,
              outputAudioTranscription: {},
            },
          })
        );
      };

      this.ws.onmessage = async (event) => {
        try {
          const raw =
            event.data instanceof Blob
              ? await event.data.text()
              : String(event.data);
          this.handleServerMessage(JSON.parse(raw) as Record<string, unknown>);
        } catch (error) {
          console.warn("[LiveAudioClient] message parse error:", error);
        }
      };

      this.ws.onerror = () => {
        this.connectionFailed = true;
        this.callbacks.onError?.(
          "La connexion au service vocal Live a échoué. Vérifiez la configuration Gemini et réessayez."
        );
        this.setStatus("error");
      };

      this.ws.onclose = (event) => {
        const abnormal = event.code !== 1000 && event.code !== 1001;
        this.ws = null;
        this.cleanup(false);
        if (this.connectionFailed || abnormal) {
          const reason = event.reason?.trim();
          this.callbacks.onError?.(
            reason
              ? `La session vocale s’est interrompue (${event.code}) : ${reason.slice(0, 140)}`
              : `La session vocale s’est interrompue (code ${event.code}). Réessayez.`
          );
          this.setStatus("error");
        } else {
          this.setStatus("disconnected");
        }
      };
    } catch (error: unknown) {
      this.connectionFailed = true;
      const message =
        error instanceof Error ? error.message : "Erreur de connexion vocale.";
      this.callbacks.onError?.(message);
      this.cleanup();
      this.setStatus("error");
    }
  }

  private handleServerMessage(data: Record<string, unknown>) {
    // Do not stream PCM until Gemini confirms the initial session handshake.
    if (data.setupComplete !== undefined && !this.microphoneStarted) {
      this.setStatus("connected");
      void this.startMicrophoneCapture();
    }

    const serverContent = data.serverContent as
      | Record<string, unknown>
      | undefined;
    if (!serverContent) {
      return;
    }

    const inputTranscription = serverContent.inputTranscription as
      | { text?: unknown }
      | undefined;
    if (
      typeof inputTranscription?.text === "string" &&
      inputTranscription.text.trim()
    ) {
      this.callbacks.onTranscription?.(inputTranscription.text.trim(), true);
    }

    const outputTranscription = serverContent.outputTranscription as
      | { text?: unknown }
      | undefined;
    if (
      typeof outputTranscription?.text === "string" &&
      outputTranscription.text.trim()
    ) {
      this.callbacks.onTranscription?.(outputTranscription.text.trim(), false);
    }

    const modelTurn = serverContent.modelTurn as
      | { parts?: Array<Record<string, unknown>> }
      | undefined;
    for (const part of modelTurn?.parts ?? []) {
      if (
        typeof part.text === "string" &&
        part.text.trim() &&
        !outputTranscription?.text
      ) {
        this.callbacks.onTranscription?.(part.text.trim(), false);
      }
      if (part.inlineData && typeof part.inlineData === "object") {
        const inlineData = part.inlineData as {
          mimeType?: string;
          data?: string;
        };
        if (
          inlineData.mimeType?.startsWith("audio/") &&
          typeof inlineData.data === "string"
        ) {
          void this.playAudioChunk(inlineData.data);
        }
      }
    }

    if (serverContent.interrupted) {
      this.setStatus("listening");
    }
  }

  private async startMicrophoneCapture() {
    if (this.microphoneStarted) {
      return;
    }
    this.microphoneStarted = true;

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error(
          "Ce navigateur ne permet pas l’accès au microphone. Utilisez une page HTTPS et un navigateur récent."
        );
      }
      const stream =
        this.mediaStream ??
        (await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            echoCancellation: true,
            noiseSuppression: true,
            sampleRate: 16_000,
          },
        }));
      this.mediaStream = stream;

      const AudioCtx =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) {
        throw new Error(
          "L’audio temps réel n’est pas pris en charge par ce navigateur."
        );
      }
      this.audioContext = new AudioCtx({ sampleRate: 16_000 });
      await this.audioContext.resume();
      const source = this.audioContext.createMediaStreamSource(stream);
      this.processor = this.audioContext.createScriptProcessor(512, 1, 1);

      this.processor.onaudioprocess = (event) => {
        if (
          this.isMuted ||
          (this.status !== "connected" && this.status !== "listening")
        ) {
          return;
        }
        const inputData = event.inputBuffer.getChannelData(0);
        let sum = 0;
        for (let i = 0; i < inputData.length; i++) {
          sum += inputData[i] * inputData[i];
        }
        this.callbacks.onAudioLevel?.(
          Math.min(1, Math.sqrt(sum / inputData.length) * 5)
        );

        for (let i = 0; i < inputData.length; i++) {
          const sample = Math.max(-1, Math.min(1, inputData[i]));
          this.pendingPcm[this.pendingPcmCount++] =
            sample < 0 ? sample * 0x80_00 : sample * 0x7f_ff;
          if (this.pendingPcmCount === PCM_CHUNK_SAMPLES) {
            this.sendAudioChunk(this.pendingPcm);
            this.pendingPcm = new Int16Array(PCM_CHUNK_SAMPLES);
            this.pendingPcmCount = 0;
          }
        }
      };

      source.connect(this.processor);
      this.processor.connect(this.audioContext.destination);
      this.setStatus("listening");
    } catch (error: unknown) {
      this.connectionFailed = true;
      const name = error instanceof Error ? error.name : "";
      const message =
        name === "NotAllowedError" ||
        name === "PermissionDeniedError" ||
        name === "SecurityError"
          ? "L’accès au microphone a été refusé. Autorisez le microphone pour idealy-ai.vercel.app dans les paramètres du navigateur, puis relancez le mode Live."
          : error instanceof Error
            ? error.message
            : "Impossible d’accéder au microphone.";
      this.callbacks.onError?.(message);
      this.cleanup();
      this.setStatus("error");
    }
  }

  private sendAudioChunk(pcm16: Int16Array) {
    if (this.ws?.readyState !== WebSocket.OPEN) {
      return;
    }
    const bytes = new Uint8Array(
      pcm16.buffer,
      pcm16.byteOffset,
      pcm16.byteLength
    );
    let binary = "";
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    this.ws.send(
      JSON.stringify({
        realtimeInput: {
          mediaChunks: [
            { data: btoa(binary), mimeType: "audio/pcm;rate=16000" },
          ],
        },
      })
    );
  }

  private async playAudioChunk(base64Data: string) {
    try {
      const binary = atob(base64Data);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const pcm16 = new Int16Array(bytes.buffer);
      const float32 = new Float32Array(pcm16.length);
      for (let i = 0; i < pcm16.length; i++) {
        float32[i] = pcm16[i] / 32_768;
      }

      if (!this.audioContext) {
        const AudioCtx =
          window.AudioContext ||
          (window as Window & { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtx) {
          return;
        }
        this.audioContext = new AudioCtx({ sampleRate: 24_000 });
      }
      const audioBuffer = this.audioContext.createBuffer(
        1,
        float32.length,
        24_000
      );
      audioBuffer.getChannelData(0).set(float32);

      // Sequential playback scheduling to prevent overlapping audio chunks
      if (!this.nextPlayTime || this.nextPlayTime < this.audioContext.currentTime) {
        this.nextPlayTime = this.audioContext.currentTime;
      }

      const sourceNode = this.audioContext.createBufferSource();
      sourceNode.buffer = audioBuffer;
      sourceNode.connect(this.audioContext.destination);
      sourceNode.onended = () => {
        if (this.status === "speaking") {
          this.setStatus("listening");
        }
      };
      this.setStatus("speaking");
      sourceNode.start(this.nextPlayTime);
      this.nextPlayTime += audioBuffer.duration;
    } catch (error) {
      console.warn("[LiveAudioClient] audio playback error:", error);
    }
  }

  public setMute(muted: boolean) {
    this.isMuted = muted;
  }

  public disconnect() {
    this.cleanup();
    this.setStatus("disconnected");
  }

  private cleanup(closeSocket = true) {
    const socket = this.ws;
    this.ws = null;
    if (closeSocket && socket && socket.readyState < WebSocket.CLOSING) {
      try {
        socket.close();
      } catch {
        /* ignore close races */
      }
    }
    if (this.processor) {
      this.processor.disconnect();
      this.processor = null;
    }
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((track) => track.stop());
      this.mediaStream = null;
    }
    if (this.audioContext && this.audioContext.state !== "closed") {
      void this.audioContext.close().catch(() => undefined);
      this.audioContext = null;
    }
    this.pendingPcm = new Int16Array(PCM_CHUNK_SAMPLES);
    this.pendingPcmCount = 0;
    this.microphoneStarted = false;
  }
}

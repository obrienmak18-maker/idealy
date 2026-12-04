"use client";

import { Mic, MicOff, PhoneOff, Radio, Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  LiveAudioClient,
  type LiveSessionStatus,
} from "@/lib/ai/live-audio-client";
import { getFirebaseBearerHeaders } from "@/lib/firebase/client";
import { useTranslation } from "@/lib/i18n/provider";

type LiveVoiceDialogProps = {
  isOpen: boolean;
  onClose: () => void;
  wayName?: string;
};

export function LiveVoiceDialog({
  isOpen,
  onClose,
  onSaveTranscript,
  wayName = "Ninja",
}: LiveVoiceDialogProps & {
  onSaveTranscript?: (
    entries: Array<{ text: string; isUser: boolean }>
  ) => void;
}) {
  const { language } = useTranslation();
  const locale = language.startsWith("fr")
    ? "fr"
    : language.startsWith("es")
      ? "es"
      : "en";
  const copy = {
    en: {
      close: "End voice session",
      connecting: "Connecting to Idealy Live…",
      ended: "Voice session ended",
      listening: (name: string) => `${name} is listening`,
      mute: "Mute microphone",
      speaking: (name: string) => `${name} is speaking`,
      title: "Live voice",
      unmute: "Unmute microphone",
      you: "You",
    },
    es: {
      close: "Finalizar sesión de voz",
      connecting: "Conectando con Idealy Live…",
      ended: "Sesión de voz finalizada",
      listening: (name: string) => `${name} te escucha`,
      mute: "Silenciar micrófono",
      speaking: (name: string) => `${name} te responde`,
      title: "Voz en directo",
      unmute: "Activar micrófono",
      you: "Tú",
    },
    fr: {
      close: "Terminer la session vocale",
      connecting: "Connexion à Idealy Live…",
      ended: "Session vocale terminée",
      listening: (name: string) => `${name} vous écoute`,
      mute: "Couper le micro",
      speaking: (name: string) => `${name} vous répond`,
      title: "Voix en direct",
      unmute: "Activer le micro",
      you: "Vous",
    },
  }[locale];
  const [status, setStatus] = useState<LiveSessionStatus>("disconnected");
  const [isMuted, setIsMuted] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [transcripts, setTranscripts] = useState<
    Array<{ text: string; isUser: boolean }>
  >([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const clientRef = useRef<LiveAudioClient | null>(null);
  const transcriptsRef = useRef<Array<{ text: string; isUser: boolean }>>([]);
  const persistedCountRef = useRef(0);

  const persistTranscripts = () => {
    const entries = transcriptsRef.current;
    if (!onSaveTranscript || entries.length <= persistedCountRef.current) {
      return;
    }
    const unsaved = entries
      .slice(persistedCountRef.current)
      .filter((item) => item.text.trim());
    if (unsaved.length > 0) {
      persistedCountRef.current = entries.length;
      onSaveTranscript(unsaved);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setErrorMessage(null);
      setTranscripts([]);
      transcriptsRef.current = [];
      persistedCountRef.current = 0;
      setIsMuted(false);
      setAudioLevel(0);
      const client = new LiveAudioClient({
        onAudioLevel: (lvl) => setAudioLevel(lvl),
        onError: (err) => setErrorMessage(err),
        onStatusChange: (s) => setStatus(s),
        onTranscription: (text, isUser) => {
          setTranscripts((prev) => {
            const last = prev.at(-1);
            if (!last || last.isUser !== isUser) {
              const next = [...prev.slice(-10), { isUser, text }];
              transcriptsRef.current = next;
              return next;
            }

            const nextText = text.startsWith(last.text)
              ? text
              : `${last.text}${/^\s/.test(text) ? "" : " "}${text}`;
            const next = [...prev.slice(0, -1), { isUser, text: nextText }];
            transcriptsRef.current = next;
            return next;
          });
        },
      });
      clientRef.current = client;
      let active = true;
      void getFirebaseBearerHeaders()
        .catch(() => ({}))
        .then((headers) => {
          if (active) {
            return client.connect(language, headers);
          }
        });

      return () => {
        active = false;
        persistTranscripts();
        client.disconnect();
        clientRef.current = null;
      };
    }
    clientRef.current?.disconnect();
    clientRef.current = null;
  }, [isOpen, language]);

  const toggleMute = () => {
    if (clientRef.current) {
      const nextMuted = !isMuted;
      setIsMuted(nextMuted);
      clientRef.current.setMute(nextMuted);
    }
  };

  const handleHangup = () => {
    persistTranscripts();
    clientRef.current?.disconnect();
    onClose();
  };

  if (!isOpen) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-md p-4 animate-in fade-in duration-200">
      <div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-border/80 bg-card/90 p-6 shadow-2xl backdrop-blur-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border/40 pb-3">
          <div className="flex items-center gap-2">
            <Radio className="size-4 animate-pulse text-emerald-500" />
            <h3 className="text-sm font-semibold text-foreground">
              {copy.title}
            </h3>
          </div>
          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
            {wayName} Way
          </span>
        </div>

        {/* Animated Glowing Audio Orb */}
        <div className="relative my-8 flex flex-col items-center justify-center">
          <div
            className="relative grid size-28 place-items-center rounded-full bg-gradient-to-tr from-primary/30 to-emerald-500/20 shadow-lg transition-transform duration-100"
            style={{
              transform: `scale(${1 + audioLevel * 0.35})`,
            }}
          >
            <div className="size-20 rounded-full bg-gradient-to-tr from-primary to-emerald-500 opacity-80 blur-md transition-opacity duration-150" />
            <div className="relative z-10 grid size-16 place-items-center rounded-full bg-card shadow-inner">
              {status === "speaking" ? (
                <Volume2 className="size-7 text-emerald-400 animate-pulse" />
              ) : (
                <Mic className="size-7 text-primary" />
              )}
            </div>
          </div>

          <p className="mt-4 text-xs font-medium text-muted-foreground">
            {status === "connecting" && copy.connecting}
            {status === "connected" && copy.listening(wayName)}
            {status === "listening" && copy.listening(wayName)}
            {status === "speaking" && copy.speaking(wayName)}
            {status === "error" && (errorMessage || "Voice connection error")}
            {status === "disconnected" && copy.ended}
          </p>
        </div>

        {/* Live Transcripts */}
        {transcripts.length > 0 && (
          <div className="max-h-24 overflow-y-auto rounded-lg border border-border/40 bg-background/50 p-2.5 text-xs text-muted-foreground space-y-1">
            {transcripts.map((t, idx) => (
              <p
                className={t.isUser ? "text-primary" : "text-foreground"}
                key={idx}
              >
                <span className="font-semibold">
                  {t.isUser ? copy.you : wayName} :{" "}
                </span>
                {t.text}
              </p>
            ))}
          </div>
        )}

        {/* Actions Controls */}
        <div className="mt-6 flex items-center justify-center gap-4">
          <button
            className={`grid size-12 place-items-center rounded-full border transition-colors ${
              isMuted
                ? "border-amber-500/50 bg-amber-500/10 text-amber-500"
                : "border-border/60 bg-muted/60 text-foreground hover:bg-muted"
            }`}
            onClick={toggleMute}
            title={isMuted ? copy.unmute : copy.mute}
            type="button"
          >
            {isMuted ? (
              <MicOff className="size-5" />
            ) : (
              <Mic className="size-5" />
            )}
          </button>

          <button
            className="grid size-12 place-items-center rounded-full bg-red-600 text-white shadow-lg transition-transform hover:scale-105 active:scale-95"
            onClick={handleHangup}
            title={copy.close}
            type="button"
          >
            <PhoneOff className="size-5" />
          </button>
        </div>
      </div>
    </div>
  );
}

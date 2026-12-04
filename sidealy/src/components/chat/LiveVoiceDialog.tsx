import { Mic, MicOff, PhoneOff, Radio, Send, Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useApp } from "../../context/AppContext";
import { useTranslation } from "../../services/i18n";
import {
  LiveAudioClient,
  type LiveSessionStatus,
} from "../../services/liveAudioClient";
import {
  GEMINI_LIVE_VOICES,
  type GeminiLiveVoiceId,
  getStoredAutoInsertTranscript,
  getStoredVoicePreference,
  resolveEffectiveVoice,
  setStoredVoicePreference,
} from "../../services/liveVoices";

export type LiveVoiceDialogProps = {
  isOpen: boolean;
  onClose: () => void;
  onPersistTranscripts?: (
    entries: Array<{ text: string; isUser: boolean }>
  ) => void;
  wayName?: string | null;
  onSendTranscript?: (text: string) => void;
};

const wayThemes: Record<string, { badge: string; glow: string; text: string }> =
  {
    hunter: {
      badge: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
      glow: "from-emerald-500/40 to-cyan-500/30",
      text: "text-emerald-400",
    },
    mage: {
      badge: "bg-sky-500/10 text-sky-400 border-sky-500/20",
      glow: "from-sky-500/40 to-violet-500/30",
      text: "text-sky-400",
    },
    ninja: {
      badge: "bg-orange-500/10 text-orange-400 border-orange-500/20",
      glow: "from-orange-500/40 to-red-500/30",
      text: "text-orange-400",
    },
    professional: {
      badge: "bg-fuchsia-500/10 text-fuchsia-400 border-fuchsia-500/20",
      glow: "from-fuchsia-500/40 to-amber-500/30",
      text: "text-fuchsia-400",
    },
  };

function getWayDisplayLabel(way: string, lang: string): string {
  const isEn = lang === "en";
  const isEs = lang === "es";
  switch (way) {
    case "mage":
      return isEn ? "Mage Way" : isEs ? "Camino del Mago" : "Voie du Mage";
    case "hunter":
      return isEn
        ? "Hunter Way"
        : isEs
          ? "Camino del Cazador"
          : "Voie du Hunter";
    case "professional":
      return isEn ? "Pro Way" : isEs ? "Camino Profesional" : "Voie du Pro";
    case "ninja":
      return isEn ? "Ninja Way" : isEs ? "Camino del Ninja" : "Voie du Ninja";
    default:
      return isEn
        ? "Select a Way"
        : isEs
          ? "Elige una Vía"
          : "Choisissez une voie";
  }
}

export function LiveVoiceDialog({
  isOpen,
  onClose,
  onPersistTranscripts,
  wayName = null,
  onSendTranscript,
}: LiveVoiceDialogProps) {
  const { language } = useApp();
  const { t } = useTranslation();
  const normalizedWay = wayName?.toLowerCase() ?? "";
  const activeTheme = wayThemes[normalizedWay] ?? {
    badge: "bg-white/5 text-white/60 border-white/10",
    glow: "from-white/10 to-white/5",
    text: "text-white/70",
  };
  const wayLabel = getWayDisplayLabel(normalizedWay, language);
  const [status, setStatus] = useState<LiveSessionStatus>("disconnected");
  const [isMuted, setIsMuted] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [transcripts, setTranscripts] = useState<
    Array<{ text: string; isUser: boolean }>
  >([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [selectedVoicePref, setSelectedVoicePref] = useState<GeminiLiveVoiceId>(
    () => getStoredVoicePreference()
  );
  const [activeVoiceName, setActiveVoiceName] = useState<string | null>(() =>
    resolveEffectiveVoice(wayName, getStoredVoicePreference())
  );
  const clientRef = useRef<LiveAudioClient | null>(null);
  const transcriptsRef = useRef<Array<{ text: string; isUser: boolean }>>([]);
  const persistedCountRef = useRef(0);
  const persistTranscriptsRef = useRef<() => void>(() => {});
  persistTranscriptsRef.current = () => {
    const entries = transcriptsRef.current;
    if (!onPersistTranscripts || entries.length <= persistedCountRef.current) {
      return;
    }
    const unsaved = entries
      .slice(persistedCountRef.current)
      .filter((item) => item.text.trim().length > 0);
    if (unsaved.length > 0) {
      persistedCountRef.current = entries.length;
      onPersistTranscripts(unsaved);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setErrorMessage(null);
      setTranscripts([]);
      transcriptsRef.current = [];
      persistedCountRef.current = 0;
      if (!wayName) {
        setErrorMessage(
          language === "fr"
            ? "Choisissez une voie dans votre profil avant d’activer la voix Live."
            : language === "es"
              ? "Elige una vía en tu perfil antes de activar la voz en vivo."
              : "Choose a Way in your profile before starting Live voice."
        );
        setStatus("error");
        return;
      }
      const pref = getStoredVoicePreference();
      setSelectedVoicePref(pref);
      setActiveVoiceName(resolveEffectiveVoice(wayName, pref));
      const client = new LiveAudioClient({
        onAudioLevel: (lvl) => setAudioLevel(lvl),
        onError: (err) => setErrorMessage(err),
        onStatusChange: (s) => setStatus(s),
        onTranscription: (text, isUser) => {
          setTranscripts((prev) => {
            const next = [...prev.slice(-19), { isUser, text }];
            transcriptsRef.current = next;
            return next;
          });
        },
        onVoiceResolved: (voice) => setActiveVoiceName(voice),
      });
      clientRef.current = client;
      void client.connect(pref, wayName);

      return () => {
        persistTranscriptsRef.current();
        client.disconnect();
        clientRef.current = null;
      };
    }
    persistTranscriptsRef.current();
    clientRef.current?.disconnect();
    clientRef.current = null;
  }, [isOpen, language, selectedVoicePref, wayName]);

  const handleVoiceChange = (nextVoice: GeminiLiveVoiceId) => {
    setStoredVoicePreference(nextVoice);
    setSelectedVoicePref(nextVoice);
    setActiveVoiceName(resolveEffectiveVoice(wayName, nextVoice));
  };

  const handleSendToChat = () => {
    if (!transcripts.length || !onSendTranscript) {
      return;
    }
    const summary = transcripts
      .map((item) => `${item.isUser ? "User" : "Idealy"}: ${item.text}`)
      .join("\n");
    onSendTranscript(summary);
    clientRef.current?.disconnect();
    onClose();
  };

  const toggleMute = () => {
    if (clientRef.current) {
      const nextMuted = !isMuted;
      setIsMuted(nextMuted);
      clientRef.current.setMute(nextMuted);
    }
  };

  const handleHangup = () => {
    clientRef.current?.disconnect();
    onClose();
  };

  if (!isOpen) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-4 animate-in fade-in duration-200">
      <div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-white/10 bg-[#0d0f17]/95 p-6 shadow-2xl backdrop-blur-xl text-white">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2 min-w-0">
            <Radio className="size-4 shrink-0 animate-pulse text-emerald-400" />
            <h3 className="truncate text-sm font-semibold tracking-tight text-white">
              {t("voice.title")} — {wayLabel}
            </h3>
          </div>
          <label className="sr-only" htmlFor="live-voice-quick-select">
            {t("voice.selectVoice")}
          </label>
          <select
            className={`rounded-full px-2.5 py-1 text-[11px] font-medium border bg-[#121624] focus:outline-none focus:ring-2 focus:ring-emerald-400/50 ${activeTheme.badge}`}
            id="live-voice-quick-select"
            onChange={(event) =>
              handleVoiceChange(event.target.value as GeminiLiveVoiceId)
            }
            value={selectedVoicePref}
          >
            <option value="auto">
              Auto ({resolveEffectiveVoice(wayName, "auto") ?? "—"})
            </option>
            {GEMINI_LIVE_VOICES.map((v) => (
              <option key={v.id} value={v.id}>
                {v.id}
              </option>
            ))}
          </select>
        </div>
        <p className="mt-2 text-center text-[11px] text-zinc-400">
          {language === "fr"
            ? `Voix active : ${activeVoiceName ?? "—"}`
            : language === "es"
              ? `Voz activa: ${activeVoiceName ?? "—"}`
              : `Active voice: ${activeVoiceName ?? "—"}`}
        </p>

        {/* Animated Glowing Audio Orb */}
        <div className="relative my-8 flex flex-col items-center justify-center">
          <div
            className={`relative grid size-28 place-items-center rounded-full bg-gradient-to-tr ${activeTheme.glow} shadow-lg transition-transform duration-100`}
            style={{
              transform: `scale(${1 + audioLevel * 0.35})`,
            }}
          >
            <div
              className={`size-20 rounded-full bg-gradient-to-tr ${activeTheme.glow} opacity-80 blur-md transition-opacity duration-150`}
            />
            <div className="relative z-10 grid size-16 place-items-center rounded-full bg-[#121624] shadow-inner">
              {status === "speaking" ? (
                <Volume2 className="size-7 text-emerald-400 animate-pulse" />
              ) : (
                <Mic className={`size-7 ${activeTheme.text}`} />
              )}
            </div>
          </div>

          <p className="mt-4 text-xs font-medium text-zinc-400">
            {status === "connecting" &&
              (language === "fr"
                ? "Connexion au flux vocal temps réel…"
                : language === "es"
                  ? "Conectando al flujo de voz en tiempo real…"
                  : "Connecting to real-time voice stream…")}
            {status === "listening" &&
              (language === "fr"
                ? "Idealy vous écoute…"
                : language === "es"
                  ? "Idealy está escuchando…"
                  : "Idealy is listening…")}
            {status === "speaking" &&
              (language === "fr"
                ? "Idealy répond à la voix…"
                : language === "es"
                  ? "Idealy está respondiendo…"
                  : "Idealy is speaking…")}
            {status === "error" && (errorMessage || t("voice.statusError"))}
            {status === "disconnected" && t("voice.statusDisconnected")}
          </p>
        </div>

        {/* Live Transcripts */}
        {transcripts.length > 0 && (
          <div className="max-h-24 overflow-y-auto rounded-lg border border-white/10 bg-black/40 p-2.5 text-xs text-zinc-300 space-y-1">
            {transcripts.map((tItem, idx) => (
              <p
                className={tItem.isUser ? "text-cyan-400" : "text-zinc-200"}
                key={idx}
              >
                <span className="font-semibold">
                  {tItem.isUser
                    ? language === "fr"
                      ? "Vous"
                      : language === "es"
                        ? "Tú"
                        : "You"
                    : "Idealy"}{" "}
                  :{" "}
                </span>
                {tItem.text}
              </p>
            ))}
          </div>
        )}

        {/* Actions Controls */}
        <div className="mt-6 flex items-center justify-center gap-4">
          <button
            className={`grid size-12 place-items-center rounded-full border transition-colors ${
              isMuted
                ? "border-amber-500/50 bg-amber-500/10 text-amber-400"
                : "border-white/10 bg-white/5 text-zinc-200 hover:bg-white/10"
            }`}
            onClick={toggleMute}
            title={isMuted ? t("voice.unmute") : t("voice.mute")}
            type="button"
          >
            {isMuted ? (
              <MicOff className="size-5" />
            ) : (
              <Mic className="size-5" />
            )}
          </button>

          {onSendTranscript &&
            transcripts.length > 0 &&
            getStoredAutoInsertTranscript() && (
              <button
                className="inline-flex h-12 items-center gap-2 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-4 text-xs font-medium text-emerald-300 transition-colors hover:bg-emerald-500/25"
                onClick={handleSendToChat}
                title={t("voice.insertTranscript")}
                type="button"
              >
                <Send className="size-4" />
                <span>{t("voice.insertTranscript")}</span>
              </button>
            )}

          <button
            className="grid size-12 place-items-center rounded-full bg-red-600 text-white shadow-lg transition-transform hover:scale-105 active:scale-95"
            onClick={handleHangup}
            title={t("voice.endSession")}
            type="button"
          >
            <PhoneOff className="size-5" />
          </button>
        </div>
      </div>
    </div>
  );
}

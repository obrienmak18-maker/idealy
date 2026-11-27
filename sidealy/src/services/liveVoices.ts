export type GeminiLiveVoiceId =
  | "auto"
  | "Puck"
  | "Kore"
  | "Fenrir"
  | "Charon"
  | "Aoede"
  | "Leda"
  | "Orus"
  | "Zephyr";

export type LiveSpeakingStyle = "concise" | "coach" | "expressive";

export interface GeminiVoiceOption {
  id: Exclude<GeminiLiveVoiceId, "auto">;
  pairedWay: "ninja" | "mage" | "hunter" | "professional" | "all";
  toneTag: Record<"en" | "fr" | "es", string>;
  description: Record<"en" | "fr" | "es", string>;
  pitchHz: number;
  speechRate: number;
  speechPitch: number;
}

export const VOICE_PREF_STORAGE_KEY = "idealy_live_voice_v1";
export const VOICE_STYLE_STORAGE_KEY = "idealy_live_voice_style_v1";
export const VOICE_AUTO_INSERT_STORAGE_KEY = "idealy_live_auto_insert_v1";

export const GEMINI_LIVE_VOICES: readonly GeminiVoiceOption[] = [
  {
    id: "Puck",
    pairedWay: "ninja",
    toneTag: {
      en: "Energetic & Crisp",
      fr: "Vif & Percutant",
      es: "Ágil y Vivo",
    },
    description: {
      en: "Default signature of the Ninja Way — rapid brainstorming and sprint momentum.",
      fr: "Signature par défaut de la Voie du Ninja — rythme rapide et échanges directs.",
      es: "Firma de la Vía del Ninja — ritmo ágil y directo.",
    },
    pitchHz: 523.25,
    speechRate: 1.08,
    speechPitch: 1.06,
  },
  {
    id: "Kore",
    pairedWay: "mage",
    toneTag: {
      en: "Warm & Creative",
      fr: "Chaleureuse & Créative",
      es: "Cálida y Creativa",
    },
    description: {
      en: "Default signature of the Mage Way — expressive storytelling, UI craft, and nuance.",
      fr: "Signature de la Voie du Mage — narration fluide, design UI et nuance.",
      es: "Firma de la Vía del Mago — diseño expresivo y claridad creativa.",
    },
    pitchHz: 440,
    speechRate: 0.98,
    speechPitch: 1.12,
  },
  {
    id: "Fenrir",
    pairedWay: "hunter",
    toneTag: {
      en: "Deep & Tactical",
      fr: "Posée & Tactique",
      es: "Firme y Táctica",
    },
    description: {
      en: "Default signature of the Hunter Way — methodical debugging and architecture.",
      fr: "Signature de la Voie du Hunter — analyse rigoureuse et débogage ciblé.",
      es: "Firma de la Vía del Cazador — arquitectura y depuración metódica.",
    },
    pitchHz: 293.66,
    speechRate: 0.96,
    speechPitch: 0.88,
  },
  {
    id: "Charon",
    pairedWay: "professional",
    toneTag: {
      en: "Executive & Measured",
      fr: "Structurée & Executive",
      es: "Ejecutiva y Serena",
    },
    description: {
      en: "Default signature of the Pro Way — calm executive clarity for roadmap reviews.",
      fr: "Signature de la Voie Pro — posture calme et précise pour piloter vos produits.",
      es: "Firma de la Vía Pro — claridad ejecutiva para revisar productos.",
    },
    pitchHz: 329.63,
    speechRate: 0.94,
    speechPitch: 0.92,
  },
  {
    id: "Aoede",
    pairedWay: "all",
    toneTag: {
      en: "Melodic & Clear",
      fr: "Mélodieuse & Claire",
      es: "Melódica y Clara",
    },
    description: {
      en: "Balanced studio narrator ideal for design walkthroughs and user flows.",
      fr: "Voix studio équilibrée, idéale pour explorer les écrans et parcours.",
      es: "Voz de estudio equilibrada para explicar pantallas y flujos.",
    },
    pitchHz: 493.88,
    speechRate: 1.0,
    speechPitch: 1.08,
  },
  {
    id: "Zephyr",
    pairedWay: "all",
    toneTag: {
      en: "Bright & Modern",
      fr: "Lumineuse & Moderne",
      es: "Luminosa y Moderna",
    },
    description: {
      en: "Light conversational cadence built for fast daily iterations.",
      fr: "Cadence fluide et légère conçue pour les itérations quotidiennes.",
      es: "Cadencia ligera pensada para iterar rápido cada día.",
    },
    pitchHz: 587.33,
    speechRate: 1.03,
    speechPitch: 1.05,
  },
  {
    id: "Leda",
    pairedWay: "all",
    toneTag: {
      en: "Calm & Editorial",
      fr: "Posée & Éditoriale",
      es: "Serena y Editorial",
    },
    description: {
      en: "Refined documentary tone suited to specifications and product thinking.",
      fr: "Timbre raffiné adapté aux spécifications produit et bilans qualité.",
      es: "Tono editorial ideal para especificaciones y revisiones.",
    },
    pitchHz: 392.0,
    speechRate: 0.95,
    speechPitch: 1.0,
  },
  {
    id: "Orus",
    pairedWay: "all",
    toneTag: {
      en: "Authoritative & Crisp",
      fr: "Assurée & Précise",
      es: "Directa y Precisa",
    },
    description: {
      en: "Grounded studio baritone for technical trade-offs and security audits.",
      fr: "Baryton précis pour les arbitrages techniques et revues sécurité.",
      es: "Barítono técnico para decisiones de arquitectura y auditoría.",
    },
    pitchHz: 261.63,
    speechRate: 0.97,
    speechPitch: 0.86,
  },
];

export function getStoredVoicePreference(): GeminiLiveVoiceId {
  if (typeof window === "undefined") return "auto";
  const raw = window.localStorage.getItem(VOICE_PREF_STORAGE_KEY)?.trim();
  if (
    raw === "auto" ||
    GEMINI_LIVE_VOICES.some((voice) => voice.id === raw)
  ) {
    return raw as GeminiLiveVoiceId;
  }
  return "auto";
}

export function setStoredVoicePreference(voice: GeminiLiveVoiceId): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(VOICE_PREF_STORAGE_KEY, voice);
  document.cookie = `idealy_live_voice=${encodeURIComponent(voice)}; Path=/; Max-Age=31536000; SameSite=Lax`;
}

export function getStoredVoiceStyle(): LiveSpeakingStyle {
  if (typeof window === "undefined") return "concise";
  const raw = window.localStorage.getItem(VOICE_STYLE_STORAGE_KEY);
  if (raw === "concise" || raw === "coach" || raw === "expressive") {
    return raw;
  }
  return "concise";
}

export function setStoredVoiceStyle(style: LiveSpeakingStyle): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(VOICE_STYLE_STORAGE_KEY, style);
}

export function getStoredAutoInsertTranscript(): boolean {
  if (typeof window === "undefined") return true;
  const raw = window.localStorage.getItem(VOICE_AUTO_INSERT_STORAGE_KEY);
  return raw === null ? true : raw === "true";
}

export function setStoredAutoInsertTranscript(enabled: boolean): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(VOICE_AUTO_INSERT_STORAGE_KEY, String(enabled));
}

export function resolveEffectiveVoice(
  way: string | null | undefined,
  preferred: GeminiLiveVoiceId
): Exclude<GeminiLiveVoiceId, "auto"> {
  if (preferred !== "auto") return preferred;
  const normalized = (way || "ninja").toLowerCase().trim();
  if (normalized === "mage") return "Kore";
  if (normalized === "hunter") return "Fenrir";
  if (normalized === "professional") return "Charon";
  return "Puck";
}

export function previewVoiceSample(
  voiceId: Exclude<GeminiLiveVoiceId, "auto">,
  lang: "en" | "fr" | "es",
  wayLabel: string
): void {
  const voice =
    GEMINI_LIVE_VOICES.find((entry) => entry.id === voiceId) ??
    GEMINI_LIVE_VOICES[0];

  if (typeof window !== "undefined" && "AudioContext" in window) {
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const ctx = new Ctx();
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(voice.pitchHz, now);
      osc.frequency.exponentialRampToValueAtTime(voice.pitchHz * 1.25, now + 0.14);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.08, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.25);
      osc.onended = () => {
        void ctx.close().catch(() => undefined);
      };
    } catch {
      // Ignore AudioContext restriction if headless
    }
  }

  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel();
      const text =
        lang === "fr"
          ? `Voix ${voice.id}, active pour ${wayLabel}. Prêt pour le studio vocal Idealy.`
          : lang === "es"
            ? `Voz ${voice.id}, lista para ${wayLabel} en Idealy.`
            : `${voice.id} voice calibrated for ${wayLabel} in Idealy Live Studio.`;
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang =
        lang === "fr" ? "fr-FR" : lang === "es" ? "es-ES" : "en-US";
      utterance.rate = voice.speechRate;
      utterance.pitch = voice.speechPitch;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Speech synthesis is progressive enhancement only
    }
  }
}

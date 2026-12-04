"use client";

import {
  CheckIcon,
  Clock3Icon,
  CompassIcon,
  Globe2Icon,
  LoaderCircleIcon,
  MicIcon,
  RefreshCwIcon,
  UserRoundIcon,
  Volume2Icon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { SupportedLanguage } from "@/lib/i18n/language-store";
import { useTranslation } from "@/lib/i18n/provider";
import { type IdealyWay, isIdealyWay } from "@/lib/idealy/product-contract";
import { useGamificationStore } from "@/lib/stores/use-gamification-store";

const copy = {
  en: {
    accountFallback: "Connected account",
    accountName: "Account name",
    chooseWay: "Use this path",
    current: "Current",
    detectedTimezone: "Use this device's time zone",
    email: "Email address",
    languageDescription:
      "The interface uses this language and keeps it for your next visits.",
    languageLocal:
      "The language is saved on this device, but account synchronization failed.",
    languageSaved: "Language saved to your account.",
    languageTitle: "Interface language",
    loadingProfile: "Loading account preferences…",
    profileDescription:
      "This account is used to synchronize your preferences and projects.",
    profileTitle: "Idealy profile",
    profileUnavailable:
      "Account preferences could not be loaded. Local settings remain available.",
    saveTimezone: "Save time zone",
    saving: "Saving…",
    subtitle: "Personalize Idealy without changing your projects or history.",
    timezoneDescription:
      "Used to display and organize time-related information.",
    timezoneError: "The time zone could not be saved.",
    timezonePlaceholder: "E.g. Africa/Lubumbashi",
    timezoneSaved: "Time zone saved.",
    timezoneTitle: "Time zone",
    title: "General",
    wayDescription:
      "Choose the method your squad will use for future missions.",
    wayPreserve:
      "Changing your path does not alter existing missions, conversations, or files. It applies to new missions.",
    waySaved: "Your default work path has been updated.",
    waySaveError:
      "This work path could not be saved to your account. No change was applied.",
    wayTitle: "Default work path",
  },
  es: {
    accountFallback: "Cuenta conectada",
    accountName: "Nombre de la cuenta",
    chooseWay: "Usar esta vía",
    current: "Actual",
    detectedTimezone: "Usar la zona horaria de este dispositivo",
    email: "Correo electrónico",
    languageDescription:
      "La interfaz utilizará este idioma y lo conservará para tus próximas visitas.",
    languageLocal:
      "El idioma está guardado en este dispositivo, pero falló la sincronización con la cuenta.",
    languageSaved: "Idioma guardado en tu cuenta.",
    languageTitle: "Idioma de la interfaz",
    loadingProfile: "Cargando las preferencias de la cuenta…",
    profileDescription:
      "Esta cuenta se utiliza para sincronizar tus preferencias y proyectos.",
    profileTitle: "Perfil de Idealy",
    profileUnavailable:
      "No se pudieron cargar las preferencias de la cuenta. Los ajustes locales siguen disponibles.",
    saveTimezone: "Guardar zona horaria",
    saving: "Guardando…",
    subtitle: "Personaliza Idealy sin modificar tus proyectos ni tu historial.",
    timezoneDescription:
      "Se utiliza para mostrar y organizar la información relacionada con el tiempo.",
    timezoneError: "No se pudo guardar la zona horaria.",
    timezonePlaceholder: "Ej. Africa/Lubumbashi",
    timezoneSaved: "Zona horaria guardada.",
    timezoneTitle: "Zona horaria",
    title: "General",
    wayDescription:
      "Elige el método que usará el equipo para tus próximas misiones.",
    wayPreserve:
      "Cambiar de vía no modifica tus misiones, conversaciones ni archivos existentes. Se aplica a las nuevas misiones.",
    waySaved: "Se actualizó tu vía de trabajo predeterminada.",
    waySaveError:
      "No se pudo guardar la vía en tu cuenta. No se aplicó ningún cambio.",
    wayTitle: "Vía de trabajo predeterminada",
  },
  fr: {
    accountFallback: "Compte connecté",
    accountName: "Nom du compte",
    chooseWay: "Utiliser cette voie",
    current: "Actuelle",
    detectedTimezone: "Fuseau de cet appareil",
    email: "Adresse e-mail",
    languageDescription:
      "Cette langue est appliquée à l’interface et conservée pour vos prochaines visites.",
    languageLocal:
      "La langue est conservée sur cet appareil, mais sa synchronisation au compte a échoué.",
    languageSaved: "Langue enregistrée sur votre compte.",
    languageTitle: "Langue de l’interface",
    loadingProfile: "Chargement des préférences du compte…",
    profileDescription:
      "Ce compte est utilisé pour synchroniser vos préférences et vos projets.",
    profileTitle: "Profil Idealy",
    profileUnavailable:
      "Les préférences du compte n’ont pas pu être chargées. Les réglages locaux restent accessibles.",
    saveTimezone: "Enregistrer le fuseau",
    saving: "Enregistrement…",
    subtitle:
      "Personnalisez Idealy sans toucher à vos projets ni à votre historique.",
    timezoneDescription:
      "Utilisé pour afficher et organiser les informations liées au temps.",
    timezoneError: "Le fuseau horaire n’a pas pu être enregistré.",
    timezonePlaceholder: "Ex. Africa/Lubumbashi",
    timezoneSaved: "Fuseau horaire enregistré.",
    timezoneTitle: "Fuseau horaire",
    title: "Général",
    wayDescription:
      "Choisissez la méthode que l’escouade utilisera pour vos prochaines missions.",
    wayPreserve:
      "Modifier la voie ne modifie ni vos missions existantes, ni vos discussions, ni vos fichiers. Le choix s’applique aux nouvelles missions.",
    waySaved: "Votre voie par défaut a été mise à jour.",
    waySaveError:
      "Impossible d’enregistrer cette voie sur votre compte. Aucune modification n’a été appliquée.",
    wayTitle: "Voie de travail par défaut",
  },
} as const;

const wayCopy: Record<
  SupportedLanguage,
  Record<IdealyWay, { label: string; description: string; resource: string }>
> = {
  en: {
    hunter: {
      description: "Compare options, analyze, and choose rigorously.",
      label: "Hunter Path",
      resource: "Nen",
    },
    mage: {
      description: "Explore ideas and test original solutions.",
      label: "Mage Path",
      resource: "Mana",
    },
    ninja: {
      description: "Move quickly, precisely, with minimal friction.",
      label: "Ninja Path",
      resource: "Chakra",
    },
    professional: {
      description: "Favor robust, maintainable architecture.",
      label: "Pro Path",
      resource: "Energy",
    },
  },
  es: {
    hunter: {
      description: "Compara opciones, analiza y elige con rigor.",
      label: "Vía del Hunter",
      resource: "Nen",
    },
    mage: {
      description: "Explora ideas y prueba soluciones originales.",
      label: "Vía del Mago",
      resource: "Maná",
    },
    ninja: {
      description: "Avanza con rapidez y precisión, con la mínima fricción.",
      label: "Vía del Ninja",
      resource: "Chakra",
    },
    professional: {
      description: "Prioriza una arquitectura sólida y fácil de mantener.",
      label: "Vía Pro",
      resource: "Energía",
    },
  },
  fr: {
    hunter: {
      description: "Comparer les options, analyser et choisir avec rigueur.",
      label: "Voie du Hunter",
      resource: "Nen",
    },
    mage: {
      description: "Explorer des idées et tester des solutions originales.",
      label: "Voie du Mage",
      resource: "Mana",
    },
    ninja: {
      description: "Avancer vite, avec précision et un minimum de friction.",
      label: "Voie du Ninja",
      resource: "Chakra",
    },
    professional: {
      description: "Privilégier une architecture robuste et maintenable.",
      label: "Voie du Pro",
      resource: "Énergie",
    },
  },
};

const supportedLanguages: Array<{
  value: SupportedLanguage;
  label: string;
  nativeName: string;
}> = [
  { label: "FR", nativeName: "Français", value: "fr" },
  { label: "EN", nativeName: "English", value: "en" },
  { label: "ES", nativeName: "Español", value: "es" },
];

type ProfilePreferences = {
  way?: unknown;
  preferredLanguage?: unknown;
  timezone?: unknown;
  displayName?: unknown;
  accountEmail?: unknown;
  simulated?: boolean;
};

async function updatePreferences(updates: {
  way?: IdealyWay;
  preferredLanguage?: SupportedLanguage;
  timezone?: string;
}) {
  const response = await fetch("/api/idealy/profile/preferences", {
    body: JSON.stringify(updates),
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    method: "PATCH",
  });
  const payload = (await response.json().catch(() => null)) as {
    error?: string;
  } | null;
  if (!response.ok) {
    throw new Error(payload?.error ?? "Preferences could not be saved.");
  }
  return payload;
}

export default function SettingsIndex() {
  const { language, setLanguage } = useTranslation();
  const lang = language === "fr" || language === "es" ? language : "en";
  const text = copy[lang];
  const { currentWay, setWay } = useGamificationStore();

  const [selectedWay, setSelectedWay] = useState<IdealyWay | null>(currentWay);
  const [savingWay, setSavingWay] = useState<IdealyWay | null>(null);
  const [savingLanguage, setSavingLanguage] = useState(false);
  const [timezone, setTimezone] = useState("UTC");
  const [deviceTimezone, setDeviceTimezone] = useState("UTC");
  const [savingTimezone, setSavingTimezone] = useState(false);
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [accountEmail, setAccountEmail] = useState<string | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileUnavailable, setProfileUnavailable] = useState(false);
  const [liveVoice, setLiveVoice] = useState<string>("auto");

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }
    const saved = window.localStorage.getItem("idealy_live_voice_v1")?.trim();
    if (saved) {
      setLiveVoice(saved);
    }
  }, []);

  const liveVoiceOptions = [
    {
      id: "auto",
      label:
        lang === "fr"
          ? "Auto (Voie active)"
          : lang === "es"
            ? "Auto (Vía activa)"
            : "Auto (Active Way)",
      pitch: 440,
      way: "Auto",
    },
    { id: "Puck", label: "Puck — Ninja", pitch: 523.25, way: "Ninja" },
    { id: "Kore", label: "Kore — Mage", pitch: 440, way: "Mage" },
    { id: "Fenrir", label: "Fenrir — Hunter", pitch: 293.66, way: "Hunter" },
    { id: "Charon", label: "Charon — Pro", pitch: 329.63, way: "Pro" },
    { id: "Aoede", label: "Aoede — Studio", pitch: 493.88, way: "Studio" },
    { id: "Zephyr", label: "Zephyr — Studio", pitch: 587.33, way: "Studio" },
    { id: "Leda", label: "Leda — Studio", pitch: 392.0, way: "Studio" },
    { id: "Orus", label: "Orus — Studio", pitch: 261.63, way: "Studio" },
  ];

  function selectVoicePreference(nextVoice: string, pitchHz: number) {
    setLiveVoice(nextVoice);
    window.localStorage.setItem("idealy_live_voice_v1", nextVoice);
    document.cookie = `idealy_live_voice=${encodeURIComponent(nextVoice)}; Path=/; Max-Age=31536000; SameSite=Lax`;
    if ("AudioContext" in window) {
      try {
        const ctx = new AudioContext();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(pitchHz, ctx.currentTime);
        gain.gain.setValueAtTime(0.06, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.23);
      } catch {
        // Ignore headless audio restrictions
      }
    }
    toast.success(
      lang === "fr"
        ? `Voix Live définie sur ${nextVoice}.`
        : lang === "es"
          ? `Voz Live configurada en ${nextVoice}.`
          : `Live voice set to ${nextVoice}.`
    );
  }

  useEffect(() => {
    let active = true;
    const detected = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    setDeviceTimezone(detected);
    setTimezone(detected);

    fetch("/api/idealy/profile/preferences", { cache: "no-store" })
      .then(async (response) => {
        const payload = (await response.json().catch(() => null)) as
          | (ProfilePreferences & { error?: string })
          | null;
        if (!response.ok || !payload) {
          throw new Error(payload?.error ?? "Preferences unavailable.");
        }
        if (!active) {
          return;
        }
        if (isIdealyWay(payload.way)) {
          setSelectedWay(payload.way);
          setWay(payload.way);
        } else {
          setSelectedWay(null);
          setWay(null);
        }
        const hasSavedLocaleCookie = document.cookie
          .split(";")
          .some((part) => part.trim().startsWith("NEXT_LOCALE="));
        if (
          !hasSavedLocaleCookie &&
          (payload.preferredLanguage === "fr" ||
            payload.preferredLanguage === "en" ||
            payload.preferredLanguage === "es")
        ) {
          setLanguage(payload.preferredLanguage);
        }
        if (typeof payload.timezone === "string" && payload.timezone.trim()) {
          setTimezone(payload.timezone);
        }
        setDisplayName(
          typeof payload.displayName === "string" ? payload.displayName : null
        );
        setAccountEmail(
          typeof payload.accountEmail === "string" ? payload.accountEmail : null
        );
      })
      .catch(() => {
        if (active) {
          setProfileUnavailable(true);
        }
      })
      .finally(() => {
        if (active) {
          setProfileLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [setLanguage, setWay]);

  async function chooseWay(nextWay: IdealyWay) {
    if (nextWay === selectedWay || savingWay) {
      return;
    }
    const confirmed = window.confirm(
      lang === "en"
        ? "Change your default Way for future missions? Existing files, missions and Power points will remain unchanged."
        : lang === "es"
          ? "¿Cambiar la vía predeterminada para las próximas misiones? Los archivos, las misiones existentes y los puntos de Power no cambiarán."
          : "Changer votre voie par défaut pour les prochaines missions ? Les fichiers, missions existantes et points de Power resteront inchangés."
    );
    if (!confirmed) {
      return;
    }
    setSavingWay(nextWay);
    try {
      await updatePreferences({ way: nextWay });
      setSelectedWay(nextWay);
      setWay(nextWay);
      toast.success(text.waySaved);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : text.waySaveError);
    } finally {
      setSavingWay(null);
    }
  }

  async function chooseLanguage(nextLanguage: SupportedLanguage) {
    if (nextLanguage === language || savingLanguage) {
      return;
    }
    setSavingLanguage(true);
    setLanguage(nextLanguage);
    try {
      await updatePreferences({ preferredLanguage: nextLanguage });
      toast.success(copy[nextLanguage].languageSaved);
    } catch {
      // The language store also persists NEXT_LOCALE on this device.
      toast.info(copy[nextLanguage].languageLocal);
    } finally {
      setSavingLanguage(false);
    }
  }

  async function saveTimezone(nextTimezone = timezone) {
    const normalized = nextTimezone.trim();
    if (
      !normalized ||
      normalized.length > 64 ||
      !/^[A-Za-z0-9_+./-]+$/.test(normalized)
    ) {
      toast.error(text.timezoneError);
      return;
    }
    setSavingTimezone(true);
    try {
      await updatePreferences({ timezone: normalized });
      setTimezone(normalized);
      toast.success(text.timezoneSaved);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : text.timezoneError);
    } finally {
      setSavingTimezone(false);
    }
  }

  const wayDetails = wayCopy[lang];

  return (
    <div className="space-y-7">
      <header>
        <h2 className="text-base font-semibold tracking-tight">{text.title}</h2>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          {text.subtitle}
        </p>
      </header>

      {profileLoading ? (
        <p
          aria-live="polite"
          className="flex items-center gap-2 text-xs text-muted-foreground"
        >
          <LoaderCircleIcon className="size-3.5 animate-spin" />
          {text.loadingProfile}
        </p>
      ) : null}
      {profileUnavailable ? (
        <p className="rounded-xl border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-xs leading-5 text-muted-foreground">
          {text.profileUnavailable}
        </p>
      ) : null}

      <section className="rounded-2xl border border-outline-variant/70 bg-card/60 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <UserRoundIcon className="size-4.5" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold">{text.profileTitle}</h3>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              {text.profileDescription}
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="min-w-0 rounded-xl border border-border/60 bg-background/50 px-3 py-2.5">
                <p className="text-[11px] text-muted-foreground">
                  {text.accountName}
                </p>
                <p className="mt-1 truncate text-sm font-medium">
                  {displayName || text.accountFallback}
                </p>
              </div>
              <div className="min-w-0 rounded-xl border border-border/60 bg-background/50 px-3 py-2.5">
                <p className="text-[11px] text-muted-foreground">
                  {text.email}
                </p>
                <p className="mt-1 truncate text-sm font-medium">
                  {accountEmail || "—"}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-start gap-3">
          <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <CompassIcon className="size-4.5" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold">{text.wayTitle}</h3>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              {text.wayDescription}
            </p>
          </div>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          {(["ninja", "mage", "hunter", "professional"] as IdealyWay[]).map(
            (way) => {
              const active = selectedWay === way;
              const details = wayDetails[way];
              return (
                <button
                  aria-pressed={active}
                  className={`group flex min-h-[106px] w-full items-start gap-3 rounded-2xl border p-4 text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-wait disabled:opacity-70 ${
                    active
                      ? "border-primary/50 bg-primary/8 shadow-sm"
                      : "border-outline-variant/70 bg-surface-container-low hover:border-primary/35 hover:bg-surface-container-high"
                  }`}
                  disabled={savingWay !== null || profileLoading}
                  key={way}
                  onClick={() => void chooseWay(way)}
                  type="button"
                >
                  <span
                    className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border ${
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-outline-variant text-transparent"
                    }`}
                  >
                    {savingWay === way ? (
                      <LoaderCircleIcon className="size-3.5 animate-spin" />
                    ) : active ? (
                      <CheckIcon className="size-3.5" />
                    ) : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                      {details.label}
                      {active ? (
                        <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
                          {text.current}
                        </span>
                      ) : null}
                    </span>
                    <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                      {details.description}
                    </span>
                    <span className="mt-2 inline-flex rounded-md bg-background/60 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                      {details.resource}
                    </span>
                  </span>
                </button>
              );
            }
          )}
        </div>
        <p className="rounded-xl border border-border/60 bg-background/45 px-3 py-2.5 text-xs leading-5 text-muted-foreground">
          {text.wayPreserve}
        </p>
      </section>

      <section className="border-t border-border/60 pt-6">
        <div className="flex items-start gap-3">
          <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <Globe2Icon className="size-4.5" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold">{text.languageTitle}</h3>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              {text.languageDescription}
            </p>
            <div
              aria-label={text.languageTitle}
              className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3"
              role="group"
            >
              {supportedLanguages.map(({ value, label, nativeName }) => (
                <button
                  aria-pressed={language === value}
                  className={`flex items-center justify-between rounded-xl border px-3.5 py-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-60 ${
                    language === value
                      ? "border-primary/50 bg-primary/8 text-foreground"
                      : "border-outline-variant/70 bg-surface-container-low text-muted-foreground hover:bg-surface-container-high hover:text-foreground"
                  }`}
                  disabled={savingLanguage}
                  key={value}
                  onClick={() => void chooseLanguage(value)}
                  type="button"
                >
                  <span className="flex items-center gap-2">
                    <span className="text-[10px] font-mono text-muted-foreground">
                      {label}
                    </span>
                    <span>{nativeName}</span>
                  </span>
                  {savingLanguage && language === value ? (
                    <LoaderCircleIcon className="size-3.5 animate-spin" />
                  ) : language === value ? (
                    <CheckIcon className="size-3.5 text-primary" />
                  ) : null}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="border-t border-border/60 pt-6">
        <div className="flex items-start gap-3">
          <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <MicIcon className="size-4.5" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold">
              {lang === "fr"
                ? "Voix & Gemini Live"
                : lang === "es"
                  ? "Voz y Gemini Live"
                  : "Voice & Gemini Live"}
            </h3>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              {lang === "fr"
                ? "Choisissez la voix temps réel de Gemini Live ou synchronisez-la automatiquement avec votre Voie."
                : lang === "es"
                  ? "Elige la voz en tiempo real de Gemini Live o sincronízala con tu Vía."
                  : "Choose your Gemini Live real-time studio voice or sync it automatically with your active Way."}
            </p>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {liveVoiceOptions.map((item) => {
                const isSelected = liveVoice === item.id;
                return (
                  <button
                    aria-pressed={isSelected}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition-colors ${
                      isSelected
                        ? "border-primary/60 bg-primary/10 text-foreground"
                        : "border-outline-variant/70 bg-surface-container-low text-muted-foreground hover:bg-surface-container-high hover:text-foreground"
                    }`}
                    key={item.id}
                    onClick={() => selectVoicePreference(item.id, item.pitch)}
                    type="button"
                  >
                    <span className="truncate">{item.label}</span>
                    {isSelected ? (
                      <CheckIcon className="size-3.5 shrink-0 text-primary" />
                    ) : (
                      <Volume2Icon className="size-3.5 shrink-0 opacity-50" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <section className="border-t border-border/60 pt-6">
        <div className="flex items-start gap-3">
          <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <Clock3Icon className="size-4.5" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold">{text.timezoneTitle}</h3>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              {text.timezoneDescription}
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input
                aria-label={text.timezoneTitle}
                autoComplete="off"
                className="h-10 min-w-0 flex-1 rounded-xl border border-outline-variant/70 bg-background/60 px-3 text-sm outline-none transition-colors focus:border-ring/70 focus-visible:ring-2 focus-visible:ring-ring/30"
                maxLength={64}
                onChange={(event) => setTimezone(event.target.value)}
                placeholder={text.timezonePlaceholder}
                value={timezone}
              />
              <button
                className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-outline-variant/70 bg-surface-container px-3.5 text-xs font-medium text-foreground transition-colors hover:bg-surface-container-high disabled:cursor-wait disabled:opacity-60"
                disabled={savingTimezone || profileLoading}
                onClick={() => void saveTimezone()}
                type="button"
              >
                {savingTimezone ? (
                  <LoaderCircleIcon className="size-3.5 animate-spin" />
                ) : (
                  <CheckIcon className="size-3.5" />
                )}
                {text.saveTimezone}
              </button>
            </div>
            <button
              className="mt-2 inline-flex items-center gap-2 text-xs font-medium text-primary transition-colors hover:text-primary/80 disabled:cursor-default disabled:text-muted-foreground"
              disabled={savingTimezone || deviceTimezone === timezone}
              onClick={() => void saveTimezone(deviceTimezone)}
              type="button"
            >
              <RefreshCwIcon className="size-3.5" />
              {text.detectedTimezone}: {deviceTimezone}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

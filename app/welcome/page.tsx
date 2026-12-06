"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRightIcon,
  CheckIcon,
  Gauge,
  Globe,
  Layers,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";

import { CosmicHorizon } from "@/components/branding/cosmic-horizon";
import { IdealyLogo } from "@/components/branding/idealy-logo";
import { TypewriterHero } from "@/components/branding/typewriter-hero";
import {
  CanvaLogo,
  FigmaLogo,
  GitHubLogo,
  GoogleDriveLogo,
  NotionLogo,
  SlackLogo,
  SupabaseLogo,
  VercelLogo,
} from "@/components/connectors/brand-logos";
import { useTranslation } from "@/lib/i18n/provider";
import { welcomeTranslations } from "@/lib/i18n/welcome-translations";
import { powerPlanPolicy } from "@/lib/idealy/power-policy";
import type { IdealyWay } from "@/lib/idealy/product-contract";
import { voiesCatalog } from "@/lib/idealy/voies-catalog";

const WAY_PRICING_THEME: Record<
  IdealyWay,
  {
    accentGradient: string;
    borderGlow: string;
    pillClass: string;
    resourceName: Record<"fr" | "en" | "es", string>;
    tiers: Record<
      "fr" | "en" | "es",
      { free: string; pro: string; business: string; enterprise: string }
    >;
  }
> = {
  professional: {
    accentGradient: "from-emerald-400 via-teal-400 to-indigo-500",
    borderGlow:
      "border-emerald-400/50 shadow-emerald-500/15 from-emerald-500/15 via-white/[0.06] to-white/[0.02]",
    pillClass: "bg-emerald-500/15 text-emerald-300 border-emerald-400/30",
    resourceName: { fr: "Énergie", en: "Energy", es: "Energía" },
    tiers: {
      fr: {
        free: "Starter",
        pro: "Pro",
        business: "Équipe",
        enterprise: "Entreprise · Sur devis",
      },
      en: {
        free: "Starter",
        pro: "Pro",
        business: "Team",
        enterprise: "Enterprise · Custom",
      },
      es: {
        free: "Starter",
        pro: "Pro",
        business: "Equipo",
        enterprise: "Empresa · A medida",
      },
    },
  },
  ninja: {
    accentGradient: "from-orange-400 via-amber-500 to-rose-500",
    borderGlow:
      "border-orange-400/50 shadow-orange-500/15 from-orange-500/15 via-white/[0.06] to-white/[0.02]",
    pillClass: "bg-orange-500/15 text-orange-300 border-orange-400/30",
    resourceName: { fr: "Chakra", en: "Chakra", es: "Chakra" },
    tiers: {
      fr: {
        free: "Genin",
        pro: "Chunin",
        business: "Jonin",
        enterprise: "Kage · Sur devis",
      },
      en: {
        free: "Genin",
        pro: "Chunin",
        business: "Jonin",
        enterprise: "Kage · Custom",
      },
      es: {
        free: "Genin",
        pro: "Chunin",
        business: "Jonin",
        enterprise: "Kage · A medida",
      },
    },
  },
  mage: {
    accentGradient: "from-violet-400 via-fuchsia-500 to-sky-400",
    borderGlow:
      "border-violet-400/55 shadow-violet-500/20 from-violet-500/15 via-white/[0.06] to-white/[0.02]",
    pillClass: "bg-violet-500/15 text-violet-300 border-violet-400/30",
    resourceName: { fr: "Mana", en: "Mana", es: "Maná" },
    tiers: {
      fr: {
        free: "Apprenti",
        pro: "Mage",
        business: "Archimage",
        enterprise: "Grand Sorcier · Sur devis",
      },
      en: {
        free: "Apprentice",
        pro: "Mage",
        business: "Archmage",
        enterprise: "Grand Mage · Custom",
      },
      es: {
        free: "Aprendiz",
        pro: "Mago",
        business: "Archimago",
        enterprise: "Gran Mago · A medida",
      },
    },
  },
  hunter: {
    accentGradient: "from-sky-400 via-cyan-400 to-teal-400",
    borderGlow:
      "border-sky-400/50 shadow-sky-500/15 from-sky-500/15 via-white/[0.06] to-white/[0.02]",
    pillClass: "bg-sky-500/15 text-sky-300 border-sky-400/30",
    resourceName: { fr: "Nen", en: "Nen", es: "Nen" },
    tiers: {
      fr: {
        free: "Candidat",
        pro: "Hunter",
        business: "Double Star",
        enterprise: "Triple Star · Sur devis",
      },
      en: {
        free: "Applicant",
        pro: "Hunter",
        business: "Double Star",
        enterprise: "Triple Star · Custom",
      },
      es: {
        free: "Candidato",
        pro: "Hunter",
        business: "Doble Estrella",
        enterprise: "Triple Estrella · A medida",
      },
    },
  },
};

const WELCOME_CONNECTOR_SHOWCASE = [
  {
    id: "github",
    name: "GitHub",
    Logo: GitHubLogo,
    halo: "hover:border-white/40 hover:shadow-[0_0_24px_-6px_rgba(255,255,255,0.35)]",
  },
  {
    id: "vercel",
    name: "Vercel",
    Logo: VercelLogo,
    halo: "hover:border-sky-400/50 hover:shadow-[0_0_24px_-6px_rgba(56,189,248,0.45)]",
  },
  {
    id: "google-drive",
    name: "Google Drive",
    Logo: GoogleDriveLogo,
    halo: "hover:border-emerald-400/50 hover:shadow-[0_0_24px_-6px_rgba(52,211,153,0.45)]",
  },
  {
    id: "figma",
    name: "Figma",
    Logo: FigmaLogo,
    halo: "hover:border-pink-400/50 hover:shadow-[0_0_24px_-6px_rgba(244,114,182,0.45)]",
  },
  {
    id: "notion",
    name: "Notion",
    Logo: NotionLogo,
    halo: "hover:border-amber-300/45 hover:shadow-[0_0_24px_-6px_rgba(251,191,36,0.35)]",
  },
  {
    id: "canva",
    name: "Canva",
    Logo: CanvaLogo,
    halo: "hover:border-cyan-400/50 hover:shadow-[0_0_24px_-6px_rgba(34,211,238,0.45)]",
  },
  {
    id: "slack",
    name: "Slack",
    Logo: SlackLogo,
    halo: "hover:border-violet-400/50 hover:shadow-[0_0_24px_-6px_rgba(167,139,250,0.45)]",
  },
  {
    id: "supabase",
    name: "Supabase",
    Logo: SupabaseLogo,
    halo: "hover:border-emerald-400/55 hover:shadow-[0_0_24px_-6px_rgba(62,207,142,0.5)]",
  },
] as const;

const formatPoints = (value: number) =>
  String(value).replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f");

const wayWorkspaceCopy = {
  en: {
    active: "Active Way",
    choose: "Choose a Way above to see its priorities and specialists.",
    continue: "Continue with this Way",
    focus: "What this Way prioritizes",
    resource: "Resource",
    roles: [
      ["Architect", "Clarifies the goal and defines the main steps."],
      ["Builder", "Assembles the application interface and logic."],
      ["Reviewer", "Checks consistency and identifies issues."],
    ],
    specialists: "specialists",
  },
  es: {
    active: "Vía activa",
    choose: "Elige una Vía arriba para ver sus prioridades y especialistas.",
    continue: "Continuar con esta Vía",
    focus: "Lo que prioriza esta Vía",
    resource: "Recurso",
    roles: [
      ["Arquitecto", "Aclara el objetivo y define los pasos principales."],
      ["Constructor", "Ensambla la interfaz y la lógica de la aplicación."],
      ["Revisor", "Comprueba la coherencia e identifica problemas."],
    ],
    specialists: "especialistas",
  },
  fr: {
    active: "Voie active",
    choose:
      "Choisissez une Voie ci-dessus pour découvrir ses priorités et ses spécialistes.",
    continue: "Continuer avec cette Voie",
    focus: "Ce que cette Voie privilégie",
    resource: "Ressource",
    roles: [
      ["Architecte", "Clarifie le besoin et définit les principales étapes."],
      ["Constructeur", "Assemble l’interface et la logique de l’application."],
      ["Vérificateur", "Contrôle la cohérence et repère les problèmes."],
    ],
    specialists: "spécialistes",
  },
} as const;

const wayPriorityCopy = {
  en: {
    label: "Working priority",
    note: "A working preference, not a measured performance score.",
    values: {
      hunter: "Technical analysis and option comparison",
      mage: "Creative exploration and prototyping",
      ninja: "Fast execution and focused iterations",
      professional: "Robustness, security and maintainability",
    },
  },
  es: {
    label: "Prioridad de trabajo",
    note: "Una orientación de trabajo, no una puntuación de rendimiento medida.",
    values: {
      hunter: "Análisis técnico y comparación de opciones",
      mage: "Exploración creativa y creación de prototipos",
      ninja: "Ejecución rápida e iteraciones enfocadas",
      professional: "Robustez, seguridad y facilidad de mantenimiento",
    },
  },
  fr: {
    label: "Priorité de travail",
    note: "Une orientation de travail, pas une note de performance mesurée.",
    values: {
      hunter: "Analyse technique et comparaison des options",
      mage: "Exploration créative et prototypage",
      ninja: "Vitesse d’exécution et itérations ciblées",
      professional: "Robustesse, sécurité et maintenabilité",
    },
  },
} as const;

const betaPolicyCopy = {
  en: {
    betaNotice:
      "During the beta, no payment is required to explore Idealy. The listed plans describe the intended offers.",
    included: "Included without a credit card",
    pillars: [
      {
        description:
          "Explore the available tools, describe a goal and see how Idealy structures a mission before construction begins.",
        icon: Zap,
        title: "A workspace to get started",
      },
      {
        description:
          "Power Points represent the resources used by missions. Consumption depends on the scope and complexity of the requested work.",
        icon: Gauge,
        title: "Understand resource usage",
      },
      {
        description:
          "You can evaluate Idealy during this phase without a credit card. Subscription plans will be explained before they become available.",
        icon: ShieldCheck,
        title: "No payment during the beta",
      },
    ],
    subtitle:
      "This phase helps us improve mission quality, result reliability and the workspace experience. Subscription terms will be clarified before payments become available.",
    tag: "Beta · evaluation access",
    title: "Explore Idealy during the beta",
  },
  es: {
    betaNotice:
      "Durante la beta, no necesitas pagar para descubrir Idealy. Los planes mostrados presentan las ofertas previstas.",
    included: "Incluido sin tarjeta de crédito",
    pillars: [
      {
        description:
          "Explora las herramientas disponibles, describe una necesidad y descubre cómo Idealy estructura una misión antes de empezar a construir.",
        icon: Zap,
        title: "Un espacio para empezar",
      },
      {
        description:
          "Los Power Points representan los recursos que utilizan las misiones. El consumo depende del alcance y la complejidad del trabajo solicitado.",
        icon: Gauge,
        title: "Uso de recursos comprensible",
      },
      {
        description:
          "Puedes evaluar Idealy durante esta fase sin tarjeta bancaria. Los planes de suscripción se explicarán antes de que estén disponibles.",
        icon: ShieldCheck,
        title: "Sin pagos durante la beta",
      },
    ],
    subtitle:
      "Esta fase nos permite mejorar la calidad de las misiones, la fiabilidad de los resultados y la experiencia del espacio de trabajo. Las condiciones de suscripción se comunicarán antes de activar los pagos.",
    tag: "Beta · acceso de evaluación",
    title: "Descubre Idealy durante la beta",
  },
  fr: {
    betaNotice:
      "Pendant la bêta, aucun paiement n’est demandé pour découvrir Idealy. Les formules affichées présentent les offres envisagées.",
    included: "Inclus sans carte bancaire",
    pillars: [
      {
        description:
          "Explorez les outils disponibles, décrivez un besoin et découvrez comment Idealy structure une mission avant de commencer la construction.",
        icon: Zap,
        title: "Un espace pour commencer",
      },
      {
        description:
          "Les points Power représentent l’utilisation des ressources nécessaires aux missions. Leur consommation dépend notamment de la portée et de la complexité du travail demandé.",
        icon: Gauge,
        title: "Une consommation compréhensible",
      },
      {
        description:
          "Vous pouvez évaluer Idealy pendant cette phase sans carte bancaire. Les abonnements seront présentés clairement avant leur mise en service.",
        icon: ShieldCheck,
        title: "Pas de paiement pendant la bêta",
      },
    ],
    subtitle:
      "Cette phase nous permet d’améliorer la qualité des missions, la fiabilité des résultats et l’expérience du workspace. Les modalités des abonnements seront précisées avant l’ouverture des paiements.",
    tag: "Bêta · accès d’évaluation",
    title: "Découvrez Idealy pendant la bêta",
  },
} as const;

export default function WelcomePage() {
  const { language: lang, setLanguage: handleLangChange } = useTranslation();
  const [step, setStep] = useState(0);
  const [selectedWay, setSelectedWay] = useState<IdealyWay>("professional");
  const { theme, setTheme, resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem("idealy_preferred_way", selectedWay);
    } catch {
      // ignore storage unavailability
    }
  }, [selectedWay]);

  const activeLocale: "fr" | "en" | "es" =
    lang === "en" || lang === "es" ? lang : "fr";
  const wayTheme = WAY_PRICING_THEME[selectedWay];
  const wayTierNames = wayTheme.tiers[activeLocale];
  const wayResourceName = wayTheme.resourceName[activeLocale];

  const t = welcomeTranslations[lang] || welcomeTranslations.en;
  const wayCopy = wayWorkspaceCopy[lang];
  const priorityCopy = wayPriorityCopy[lang];
  const betaCopy =
    betaPolicyCopy[lang === "en" ? "en" : lang === "es" ? "es" : "fr"];

  return (
    <main
      className={`welcome-page relative min-h-dvh overflow-hidden bg-[#0A0D14] text-white selection:bg-violet-500 selection:text-white ${resolvedTheme === "light" ? "welcome-page--light" : "welcome-page--dark"}`}
    >
      <div
        aria-hidden="true"
        className="welcome-light-backdrop pointer-events-none absolute inset-0 z-0"
      />
      <div
        aria-hidden="true"
        className="welcome-dark-backdrop pointer-events-none absolute inset-0 z-0"
      >
        <CosmicHorizon />
      </div>

      {/* High-Energy Colliding Orbs bringing vibrant life to the screen */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="welcome-orb welcome-orb-sky" />
        <div className="welcome-orb welcome-orb-sunset" />
        <div className="welcome-orb welcome-orb-gold" />
        <div className="welcome-grid" />
      </div>

      {/* Navigation Bar */}
      <nav className="relative z-20 mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-4 sm:px-10 sm:py-5">
        <Link
          className="flex items-center gap-3 font-semibold tracking-tight transition-transform hover:scale-105"
          href="/welcome"
        >
          <IdealyLogo animated size={34} />
        </Link>

        {/* Center links */}
        <div className="hidden items-center gap-1 rounded-full border border-white/10 bg-white/5 px-4 py-1.5 backdrop-blur-xl lg:flex">
          <Link
            className="rounded-full px-3 py-1.5 text-xs text-white/70 transition hover:bg-white/10 hover:text-white"
            href="#product"
          >
            {t.nav.product}
          </Link>
          <Link
            className="rounded-full px-3 py-1.5 text-xs text-white/70 transition hover:bg-white/10 hover:text-white"
            href="#voices"
          >
            {t.nav.ways}
          </Link>
          <Link
            className="rounded-full px-3 py-1.5 text-xs text-white/70 transition hover:bg-white/10 hover:text-white"
            href="#squad"
          >
            {t.nav.squad}
          </Link>
          <Link
            className="rounded-full px-3 py-1.5 text-xs text-white/70 transition hover:bg-white/10 hover:text-white"
            href="#plans"
          >
            {t.nav.pricing}
          </Link>
          <Link
            className="rounded-full px-3 py-1.5 text-xs text-white/70 transition hover:bg-white/10 hover:text-white"
            href="/docs"
          >
            {t.nav.docs}
          </Link>
          <Link
            className="rounded-full px-3 py-1.5 text-xs text-white/70 transition hover:bg-white/10 hover:text-white"
            href="/faq"
          >
            {t.nav.faq}
          </Link>
        </div>

        {/* Right tools (Language, Theme, Auth) */}
        <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
          {/* Language Switcher */}
          <div
            aria-label={t.nav.language}
            className="flex shrink-0 items-center rounded-xl border border-white/10 bg-white/5 p-1 backdrop-blur"
            role="group"
          >
            <Globe className="ml-1.5 mr-1 size-3.5 text-white/50" />
            {(["fr", "en", "es"] as const).map((l) => (
              <button
                className={`rounded-lg px-1.5 py-0.5 text-[10px] font-medium uppercase transition sm:px-2 sm:text-xs ${
                  lang === l
                    ? "bg-white/20 text-white shadow-sm"
                    : "text-white/50 hover:text-white"
                }`}
                key={l}
                onClick={() => handleLangChange(l)}
                type="button"
              >
                {l}
              </button>
            ))}
          </div>

          {/* Theme Toggle */}
          {mounted ? (
            <button
              aria-label={
                resolvedTheme === "dark"
                  ? lang === "fr"
                    ? "Activer le thème clair"
                    : lang === "es"
                      ? "Activar tema claro"
                      : "Enable light theme"
                  : lang === "fr"
                    ? "Activer le thème sombre"
                    : lang === "es"
                      ? "Activar tema oscuro"
                      : "Enable dark theme"
              }
              className="hidden size-8 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white/70 backdrop-blur transition hover:bg-white/15 hover:text-white md:flex"
              onClick={() =>
                setTheme(resolvedTheme === "dark" ? "light" : "dark")
              }
              title={
                resolvedTheme === "dark"
                  ? lang === "fr"
                    ? "Thème clair"
                    : lang === "es"
                      ? "Tema claro"
                      : "Light theme"
                  : lang === "fr"
                    ? "Thème sombre"
                    : lang === "es"
                      ? "Tema oscuro"
                      : "Dark theme"
              }
              type="button"
            >
              {resolvedTheme === "dark" ? (
                <Sun className="size-4 text-amber-300" />
              ) : (
                <Moon className="size-4 text-sky-300" />
              )}
            </button>
          ) : (
            <span aria-hidden="true" className="hidden size-8 md:block" />
          )}

          {/* Auth Actions */}
          <Link
            className="hidden rounded-xl px-3 py-2 text-xs text-white/75 transition hover:bg-white/10 hover:text-white md:inline-flex"
            href="/login"
          >
            {t.nav.signIn}
          </Link>
          <Link
            className="shrink-0 rounded-xl bg-gradient-to-r from-sky-400 via-violet-500 to-orange-400 px-3 py-2 text-[11px] font-semibold text-white shadow-lg shadow-violet-500/25 transition hover:opacity-90 active:scale-95 sm:px-4 sm:text-xs"
            href="/register"
          >
            {t.nav.getStarted}
          </Link>
        </div>
      </nav>

      {/* Hero Section */}
      <section
        className="relative z-10 mx-auto max-w-5xl px-6 pb-20 pt-12 text-center sm:px-10 sm:pt-16"
        id="product"
      >
        <motion.div
          animate={{ opacity: 1, y: 0 }}
          className="mx-auto mb-5 inline-flex items-center gap-2 rounded-full border border-violet-400/30 bg-violet-500/10 px-4 py-1.5 text-xs text-violet-200 backdrop-blur-md"
          initial={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.5 }}
        >
          <Sparkles className="size-3.5 text-sky-300 animate-pulse" />
          <span>{t.hero.badge}</span>
        </motion.div>

        <motion.h1
          animate={{ opacity: 1, y: 0 }}
          className="mx-auto max-w-4xl text-balance text-3xl font-bold tracking-[-0.04em] sm:text-6xl lg:text-7xl"
          initial={{ opacity: 0, y: 15 }}
          transition={{ delay: 0.1, duration: 0.6 }}
        >
          <span className="welcome-gradient-text">{t.hero.title1}</span>
          <br />
          <span className="text-white/95">{t.hero.title2}</span>
        </motion.h1>

        {/* Animated Typewriter with Magic Pen Mascot */}
        <TypewriterHero lang={lang} />

        <motion.p
          animate={{ opacity: 1, y: 0 }}
          className="mx-auto mt-6 max-w-2xl text-pretty text-base leading-relaxed text-white/65 sm:text-lg"
          initial={{ opacity: 0, y: 15 }}
          transition={{ delay: 0.2, duration: 0.6 }}
        >
          {t.hero.subtitle}
        </motion.p>

        <motion.div
          animate={{ opacity: 1, y: 0 }}
          className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row sm:gap-4"
          initial={{ opacity: 0, y: 15 }}
          transition={{ delay: 0.3, duration: 0.6 }}
        >
          <Link
            className="group relative inline-flex w-full sm:w-auto items-center justify-center gap-2.5 rounded-2xl bg-white px-6 py-3.5 text-sm font-semibold text-black shadow-xl shadow-white/10 transition hover:bg-white/90 active:scale-95 cursor-pointer"
            href={`/register?way=${selectedWay}`}
          >
            <span className="inline-flex items-center rounded-full bg-violet-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-violet-700">
              {lang === "fr"
                ? "Commencer ici"
                : lang === "es"
                  ? "Empieza aquí"
                  : "Start here"}
            </span>
            <span>{t.hero.ctaPrimary}</span>
            <ArrowRightIcon className="size-4 transition-transform group-hover:translate-x-1" />
          </Link>
          <a
            className="w-full sm:w-auto rounded-2xl border border-white/15 bg-white/5 px-6 py-3.5 text-center text-sm font-medium text-white/85 backdrop-blur-md transition hover:bg-white/10"
            href="#plans"
          >
            {t.hero.ctaSecondary}
          </a>
        </motion.div>

        {/* 3 Step highlights */}
        <motion.div
          animate={{ opacity: 1, y: 0 }}
          className="mt-14 grid gap-4 text-left sm:grid-cols-3"
          initial={{ opacity: 0, y: 20 }}
          transition={{ delay: 0.4, duration: 0.6 }}
        >
          {t.hero.features.map((item, idx) => (
            <div
              className="group relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04] p-5 backdrop-blur-xl transition hover:border-white/20 hover:bg-white/[0.07]"
              key={item}
            >
              <div className="mb-3 flex size-8 items-center justify-center rounded-xl bg-gradient-to-br from-white/15 to-white/5 border border-white/10">
                <span className="text-xs font-bold text-sky-300">
                  0{idx + 1}
                </span>
              </div>
              <p className="text-sm font-medium leading-snug text-white/80">
                {item}
              </p>
            </div>
          ))}
        </motion.div>
      </section>

      {/* Voies (Ways) Section avec Avatars Réels & Stats */}
      <section
        className="relative z-10 mx-auto max-w-6xl px-6 py-20 sm:px-10"
        id="voices"
      >
        <div className="mb-10 text-center">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-orange-400/30 bg-orange-500/10 px-3 py-1 text-xs font-medium text-orange-300">
            <Layers className="size-3.5" />
            {t.waysSection.tag}
          </div>
          <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
            {t.waysSection.title}
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-white/60 sm:text-base">
            {t.waysSection.explanation}
          </p>
        </div>

        {/* 4 Ways Selector */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {(["ninja", "mage", "hunter", "professional"] as const).map(
            (wayKey) => {
              const wayItem = voiesCatalog[wayKey];
              const isSelected = selectedWay === wayKey;

              return (
                <button
                  className={`group relative flex flex-col justify-between rounded-3xl border p-5 text-left transition ${
                    isSelected
                      ? "border-white/45 bg-white/[0.12] shadow-2xl"
                      : "border-white/10 bg-white/[0.03] hover:border-white/20 hover:bg-white/[0.06]"
                  }`}
                  key={wayKey}
                  onClick={() => setSelectedWay(wayKey)}
                  type="button"
                >
                  <div>
                    <div
                      className={`h-1.5 w-14 rounded-full bg-gradient-to-r ${wayItem.accentClassName} mb-3`}
                    />
                    <div className="flex items-center justify-between">
                      <h3 className="text-base font-bold text-white">
                        {t.waysSection.ways[wayKey]?.name || wayItem.label}
                      </h3>
                      {isSelected ? (
                        <span className="flex size-5 items-center justify-center rounded-full bg-white text-black shadow-md">
                          <CheckIcon className="size-3" />
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-xs font-medium text-white/60">
                      {wayCopy.resource}:{" "}
                      <span className="font-bold text-white">
                        {t.waysSection.ways[wayKey]?.resource ||
                          wayItem.resourceLabel}
                      </span>
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-white/50">
                      {t.waysSection.ways[wayKey]?.desc || wayItem.philosophy}
                    </p>
                  </div>

                  {/* Micro Avatars Row */}
                  <div className="mt-5 flex items-center -space-x-2">
                    {wayItem.agents.slice(0, 5).map((ag) => (
                      <div
                        className="relative size-8 overflow-hidden rounded-full border-2 border-[#09090f] bg-white/10"
                        key={ag.name}
                        title={`${ag.name} (${ag.role})`}
                      >
                        <img
                          alt={ag.name}
                          className="size-full object-cover"
                          src={ag.avatarUrl}
                        />
                      </div>
                    ))}
                    <span className="pl-3 text-[11px] font-mono text-white/40">
                      5 {wayCopy.specialists}
                    </span>
                  </div>
                </button>
              );
            }
          )}
        </div>

        {/* The Way expresses a working style; product capabilities remain the same. */}
        {selectedWay ? (
          <AnimatePresence mode="wait">
            <motion.div
              animate={{ opacity: 1, y: 0 }}
              className="mt-8 border-y border-white/10 py-8 sm:px-2"
              exit={{ opacity: 0, y: -8 }}
              initial={{ opacity: 0, y: 8 }}
              key={selectedWay}
              transition={{ duration: 0.22 }}
            >
              <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
                <div>
                  <p className="text-xs font-medium uppercase tracking-[0.16em] text-sky-300">
                    {wayCopy.active}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                    <h3 className="text-3xl font-semibold tracking-tight text-white">
                      {t.waysSection.ways[selectedWay].name}
                    </h3>
                    <span className="border-l border-white/20 pl-4 text-sm text-white/60">
                      {wayCopy.resource} ·{" "}
                      <strong className="font-medium text-white">
                        {t.waysSection.ways[selectedWay].resource}
                      </strong>
                    </span>
                  </div>
                  <p className="mt-3 max-w-2xl text-base leading-relaxed text-white/65">
                    {t.waysSection.ways[selectedWay].desc}
                  </p>
                  <p className="mt-4 text-sm italic text-sky-300">
                    {t.waysSection.ways[selectedWay].tagline}
                  </p>
                </div>
                <div className="w-full max-w-xs rounded-2xl border border-white/10 bg-white/[0.04] px-5 py-4">
                  <p className="text-[11px] uppercase tracking-[0.12em] text-white/45">
                    {priorityCopy.label}
                  </p>
                  <p className="mt-2 text-sm font-semibold leading-relaxed text-white">
                    {priorityCopy.values[selectedWay]}
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-white/45">
                    {priorityCopy.note}
                  </p>
                </div>
              </div>

              <div className="mt-9" id="squad">
                <p className="text-xs font-medium uppercase tracking-[0.16em] text-white/45">
                  {wayCopy.focus}
                </p>
                <div className="mt-4 grid gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10 md:grid-cols-3">
                  {wayCopy.roles.map(([role, description], index) => (
                    <div className="bg-[#0b0b12] p-5" key={role}>
                      <span className="text-xs text-sky-300">0{index + 1}</span>
                      <h4 className="mt-4 text-base font-semibold text-white">
                        {role}
                      </h4>
                      <p className="mt-2 text-sm leading-relaxed text-white/60">
                        {description}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-8">
                <Link
                  className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-black transition hover:bg-white/90 active:scale-[0.98]"
                  href={`/register?way=${selectedWay}`}
                >
                  {wayCopy.continue}
                  <ArrowRightIcon className="size-4" />
                </Link>
              </div>
            </motion.div>
          </AnimatePresence>
        ) : (
          <p className="border-y border-white/10 py-8 text-center text-sm text-white/60">
            {wayCopy.choose}
          </p>
        )}
      </section>

      {/* Closed Beta & Google Labs Style Section */}
      <section className="relative z-10 mx-auto max-w-6xl px-6 py-16 sm:px-10">
        <div className="relative overflow-hidden rounded-[2rem] border border-white/[0.12] bg-[#111520]/85 shadow-[0_24px_80px_-28px_rgba(66,133,244,0.3)] backdrop-blur-2xl">
          {/* Google Labs / Gemini spectrum hairline accent */}
          <div
            aria-hidden="true"
            className="h-1 w-full bg-gradient-to-r from-[#4285F4] via-[#8B5CF6] to-[#34A853]"
          />
          <div className="p-6 sm:p-10">
            <div className="flex flex-col items-center text-center">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#4285F4]/35 bg-[#4285F4]/10 px-4 py-1.5 text-xs font-medium text-[#93C5FD]">
                <span className="flex items-center gap-1" aria-hidden="true">
                  <span className="size-1.5 rounded-full bg-[#4285F4]" />
                  <span className="size-1.5 rounded-full bg-[#8B5CF6]" />
                  <span className="size-1.5 rounded-full bg-[#34A853]" />
                </span>
                <span>{betaCopy.tag}</span>
              </div>
              <h2 className="mt-4 text-2xl font-bold tracking-tight text-white sm:text-4xl">
                {betaCopy.title}
              </h2>
              <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-white/70">
                {betaCopy.subtitle}
              </p>
            </div>

            <div className="mt-10 grid gap-4 md:grid-cols-3">
              {betaCopy.pillars.map((pillar, idx) => {
                const Icon = pillar.icon;
                const badgeTone = [
                  "bg-[#4285F4]/15 text-[#93C5FD] border-[#4285F4]/25",
                  "bg-[#8B5CF6]/15 text-[#C4B5FD] border-[#8B5CF6]/25",
                  "bg-[#34A853]/15 text-[#6EE7B7] border-[#34A853]/25",
                ][idx % 3];
                return (
                  <motion.div
                    className="group rounded-3xl border border-white/[0.08] bg-white/[0.03] p-6 backdrop-blur-xl flex flex-col justify-between transition-colors hover:border-white/20 hover:bg-white/[0.055]"
                    key={idx}
                    whileHover={{ transition: { duration: 0.2 }, y: -4 }}
                  >
                    <div>
                      <div
                        className={`size-10 rounded-2xl border flex items-center justify-center mb-4 ${badgeTone}`}
                      >
                        <Icon className="size-4.5" />
                      </div>
                      <h3 className="text-base font-semibold text-white">
                        {pillar.title}
                      </h3>
                      <p className="mt-2 text-xs leading-relaxed text-white/60">
                        {pillar.description}
                      </p>
                    </div>
                    <div className="mt-5 pt-3 border-t border-white/[0.06] flex items-center gap-1.5 text-[11px] text-emerald-400 font-medium">
                      <CheckIcon className="size-3.5" />
                      <span>{betaCopy.included}</span>
                    </div>
                  </motion.div>
                );
              })}
            </div>

            <div className="mt-8 rounded-2xl border border-emerald-400/25 bg-emerald-500/[0.08] px-5 py-3.5 text-center">
              <p className="text-xs font-medium text-emerald-300">
                {betaCopy.betaNotice}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Honest Ecosystem Connectors Showcase with real SVG Brand Logos & hover motion */}
      <section className="relative z-10 mx-auto max-w-6xl px-6 py-10 sm:px-10">
        <div className="rounded-[2rem] border border-white/10 bg-white/[0.03] p-6 sm:p-8 backdrop-blur-xl">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-md">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-sky-300">
                {lang === "fr"
                  ? "Connecteurs & écosystème"
                  : lang === "es"
                    ? "Conectores y ecosistema"
                    : "Connectors & Ecosystem"}
              </p>
              <h3 className="mt-1.5 text-lg font-semibold text-white">
                {lang === "fr"
                  ? "Vos outils favoris connectés sans promesse fictive."
                  : lang === "es"
                    ? "Tus herramientas conectadas con total transparencia."
                    : "Your real workflow apps, connected truthfully."}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-white/60">
                {lang === "fr"
                  ? "Branchez uniquement les comptes OAuth autorisés ou les outils serveur configurés (lecture seule dans le chat, écriture confirmée)."
                  : lang === "es"
                    ? "Conecta solo tus cuentas OAuth autorizadas o herramientas configuradas en el servidor (solo lectura en el chat y escritura confirmada)."
                    : "Connect only authorized OAuth accounts or configured server tools (read-only in chat, confirmed write operations)."}
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 flex-1 max-w-xl">
              {WELCOME_CONNECTOR_SHOWCASE.map(
                ({ id, name, Logo, halo }, idx) => (
                  <motion.div
                    animate={{ opacity: 1, y: 0 }}
                    className={`flex items-center gap-2.5 rounded-2xl border border-white/12 bg-[#0f131d]/90 px-3.5 py-2.5 text-xs font-medium text-white/90 transition-colors cursor-default ${halo}`}
                    initial={{ opacity: 0, y: 10 }}
                    key={id}
                    transition={{ delay: idx * 0.04, duration: 0.35 }}
                    whileHover={{ scale: 1.05, y: -4 }}
                  >
                    <span className="grid size-7 shrink-0 place-items-center rounded-xl bg-white/[0.06] border border-white/10">
                      <Logo className="size-4" size={16} />
                    </span>
                    <span className="truncate">{name}</span>
                  </motion.div>
                )
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Pricing presentation dynamically adapts tier names & Way colors to the selected Way */}
      <section
        className="relative z-10 mx-auto max-w-7xl px-6 py-20 sm:px-10"
        id="plans"
        suppressHydrationWarning
      >
        <div className="mb-14 text-center">
          <div
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${wayTheme.pillClass}`}
          >
            <Zap className="size-3.5" />
            {t.pricingSection.tag} · {t.waysSection.ways[selectedWay].name}
          </div>
          <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
            {t.pricingSection.title}
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm text-white/60 sm:text-base">
            {t.pricingSection.subtitle}
          </p>
          <div className="mt-4 inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2 text-xs font-medium text-white/80 backdrop-blur-md">
            <span>
              {activeLocale === "fr"
                ? `Voie active : ${t.waysSection.ways[selectedWay].name} (${wayResourceName}) · Tarifs en USD ($)`
                : activeLocale === "es"
                  ? `Vía activa: ${t.waysSection.ways[selectedWay].name} (${wayResourceName}) · Precios en USD ($)`
                  : `Active Way: ${t.waysSection.ways[selectedWay].name} (${wayResourceName}) · USD ($) pricing`}
            </span>
          </div>
        </div>

        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
          {/* Tier 1: Free / Starter / Genin / Apprenti / Candidat */}
          <div className="flex flex-col justify-between rounded-3xl border border-white/10 bg-white/[0.04] p-6 backdrop-blur-xl">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xl font-bold text-white">
                  {wayTierNames.free}
                </h3>
                <span className="rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-medium text-white/70">
                  {t.pricingSection.plans.free.badge}
                </span>
              </div>
              <div className="mt-5">
                <span className="text-4xl font-extrabold text-white">$0</span>
                <span className="ml-2 text-xs text-white/50">
                  {t.pricingSection.plans.free.period}
                </span>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-white/60">
                {t.pricingSection.plans.free.desc}
              </p>

              <div className="mt-6 border-t border-white/10 pt-5">
                <ul className="space-y-2.5 text-xs text-white/80">
                  <li className="flex items-start gap-2">
                    <CheckIcon className="size-4 shrink-0 text-emerald-400 mt-0.5" />
                    <span>
                      {formatPoints(powerPlanPolicy.free.monthlyAllocation)}{" "}
                      {wayResourceName}
                    </span>
                  </li>
                  {t.pricingSection.plans.free.features
                    .slice(1)
                    .map((feat, idx) => (
                      <li className="flex items-start gap-2" key={idx}>
                        <CheckIcon className="size-4 shrink-0 text-emerald-400 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                </ul>
              </div>
            </div>

            <Link
              className="mt-7 block w-full rounded-2xl border border-white/15 bg-white/5 py-3 text-center text-xs font-semibold text-white transition hover:bg-white/10 active:scale-95"
              href={`/register?way=${selectedWay}&plan=free`}
            >
              {t.pricingSection.plans.free.cta}
            </Link>
          </div>

          {/* Tier 2: Pro / Chunin / Mage / Hunter (Dynamic Way Accent) */}
          <div
            className={`relative flex flex-col justify-between rounded-3xl border-2 bg-gradient-to-b p-6 shadow-2xl backdrop-blur-2xl transition-all duration-300 ${wayTheme.borderGlow}`}
          >
            <div
              className={`absolute -top-3.5 left-1/2 -translate-x-1/2 rounded-full bg-gradient-to-r px-3.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white shadow-md ${wayTheme.accentGradient}`}
            >
              {t.pricingSection.plans.pro.badge}
            </div>
            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xl font-bold text-white">
                  {wayTierNames.pro}
                </h3>
              </div>

              <div className="mt-5">
                <span className="text-4xl font-extrabold text-white">$19</span>
                <span className="ml-2 text-xs text-white/50">
                  {t.pricingSection.plans.pro.period}
                </span>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-white/70">
                {t.pricingSection.plans.pro.desc}
              </p>

              <div className="mt-6 border-t border-white/10 pt-5">
                <ul className="space-y-2.5 text-xs text-white/90">
                  <li className="flex items-start gap-2">
                    <CheckIcon className="size-4 shrink-0 text-sky-300 mt-0.5" />
                    <span>
                      <strong>
                        {formatPoints(powerPlanPolicy.pro.monthlyAllocation)}{" "}
                        {wayResourceName}
                      </strong>{" "}
                      {lang === "en"
                        ? "/ month"
                        : lang === "es"
                          ? "/ mes"
                          : "/ mois"}
                    </span>
                  </li>
                  {t.pricingSection.plans.pro.features
                    .slice(1)
                    .map((feat, idx) => (
                      <li className="flex items-start gap-2" key={idx}>
                        <CheckIcon className="size-4 shrink-0 text-sky-300 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                </ul>
              </div>
            </div>

            <Link
              className={`mt-7 block w-full rounded-2xl bg-gradient-to-r py-3 text-center text-xs font-semibold text-white shadow-lg transition hover:opacity-95 active:scale-95 ${wayTheme.accentGradient}`}
              href={`/register?way=${selectedWay}&plan=pro`}
            >
              {wayTierNames.pro} · $19
            </Link>
          </div>

          {/* Tier 3: Team / Business / Jonin / Archimage / Double Star */}
          <div className="flex flex-col justify-between rounded-3xl border border-white/10 bg-white/[0.04] p-6 backdrop-blur-xl">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xl font-bold text-white">
                  {wayTierNames.business}
                </h3>
                <span className="rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-medium text-white/70">
                  {t.pricingSection.plans.business.badge}
                </span>
              </div>
              <div className="mt-5">
                <span className="text-4xl font-extrabold text-white">$49</span>
                <span className="ml-2 text-xs text-white/50">
                  {t.pricingSection.plans.business.period}
                </span>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-white/60">
                {t.pricingSection.plans.business.desc}
              </p>

              <div className="mt-6 border-t border-white/10 pt-5">
                <ul className="space-y-2.5 text-xs text-white/80">
                  <li className="flex items-start gap-2">
                    <CheckIcon className="size-4 shrink-0 text-emerald-400 mt-0.5" />
                    <span>
                      <strong>
                        {formatPoints(
                          powerPlanPolicy.business.monthlyAllocation
                        )}{" "}
                        {wayResourceName}
                      </strong>{" "}
                      {lang === "en"
                        ? "/ month"
                        : lang === "es"
                          ? "/ mes"
                          : "/ mois"}
                    </span>
                  </li>
                  {t.pricingSection.plans.business.features
                    .slice(1)
                    .map((feat, idx) => (
                      <li className="flex items-start gap-2" key={idx}>
                        <CheckIcon className="size-4 shrink-0 text-emerald-400 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                </ul>
              </div>
            </div>

            <Link
              className="mt-7 block w-full rounded-2xl border border-white/15 bg-white/5 py-3 text-center text-xs font-semibold text-white transition hover:bg-white/10 active:scale-95"
              href={`/register?way=${selectedWay}&plan=business`}
            >
              {wayTierNames.business} · $49
            </Link>
          </div>

          {/* Tier 4: Enterprise / Sur devis / Kage / Grand Sorcier */}
          <div className="flex flex-col justify-between rounded-3xl border border-amber-400/30 bg-gradient-to-b from-amber-500/[0.07] via-white/[0.03] to-transparent p-6 backdrop-blur-xl">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-lg font-bold text-white">
                  {wayTierNames.enterprise}
                </h3>
              </div>
              <div className="mt-5">
                <span className="text-3xl font-extrabold text-amber-300">
                  {activeLocale === "fr"
                    ? "Sur devis"
                    : activeLocale === "es"
                      ? "A medida"
                      : "Custom quote"}
                </span>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-white/65">
                {activeLocale === "fr"
                  ? "Capacité dédiée, gouvernance d’organisation, connecteurs privés et support ingénierie direct."
                  : activeLocale === "es"
                    ? "Capacidad dedicada, gobernanza organizacional, conectores privados y soporte de ingeniería."
                    : "Dedicated capacity, organization governance, private connectors, and direct engineering SLA."}
              </p>

              <div className="mt-6 border-t border-white/10 pt-5">
                <ul className="space-y-2.5 text-xs text-white/80">
                  <li className="flex items-start gap-2">
                    <CheckIcon className="size-4 shrink-0 text-amber-400 mt-0.5" />
                    <span>
                      {activeLocale === "fr"
                        ? "Quotas Power personnalisés"
                        : activeLocale === "es"
                          ? "Cuotas de Power personalizadas"
                          : "Tailored Power allocations"}
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckIcon className="size-4 shrink-0 text-amber-400 mt-0.5" />
                    <span>
                      {activeLocale === "fr"
                        ? "Déploiements & SLA sur mesure"
                        : activeLocale === "es"
                          ? "Despliegues y SLA dedicados"
                          : "Dedicated deployments & SLA"}
                    </span>
                  </li>
                </ul>
              </div>
            </div>

            <Link
              className="mt-7 block w-full rounded-2xl border border-amber-400/35 bg-amber-400/10 py-3 text-center text-xs font-semibold text-amber-200 transition hover:bg-amber-400/20 active:scale-95"
              href="/faq"
            >
              {activeLocale === "fr"
                ? "Demander un devis · FAQ"
                : activeLocale === "es"
                  ? "Solicitar presupuesto · FAQ"
                  : "Request quote · FAQ"}
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="relative z-10 border-t border-white/10 py-10 text-center text-xs text-white/50">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-6 sm:flex-row sm:px-10">
          <div className="flex items-center gap-2">
            <IdealyLogo animated={false} compact size={22} />
            <span>{t.footer.copyright}</span>
          </div>
          <div className="flex items-center gap-6 text-white/60">
            <Link className="hover:text-white transition" href="/privacy">
              {t.footer.privacy}
            </Link>
            <Link className="hover:text-white transition" href="/terms">
              {t.footer.terms}
            </Link>
            <Link className="hover:text-white transition" href="/docs">
              {t.footer.contact}
            </Link>
            <Link className="hover:text-white transition" href="/faq">
              {t.nav.faq}
            </Link>
          </div>
        </div>
      </footer>

      {/* Inline Interactive Onboarding Modal */}
      <AnimatePresence>
        {step > 0 ? (
          <motion.div
            animate={{ opacity: 1 }}
            aria-label="Onboarding"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-5 backdrop-blur-md"
            exit={{ opacity: 0 }}
            initial={{ opacity: 0 }}
          >
            <motion.div
              animate={{ opacity: 1, scale: 1 }}
              className="w-full max-w-md rounded-3xl border border-white/15 bg-[#14131d]/95 p-7 shadow-2xl"
              exit={{ opacity: 0, scale: 0.95 }}
              initial={{ opacity: 0, scale: 0.95 }}
            >
              <div className="mb-6 flex items-center justify-between">
                <span className="text-xs text-white/50">
                  {t.modal.stepOf.replace("{step}", String(step))}
                </span>
                <button
                  className="text-xs text-white/50 hover:text-white transition"
                  onClick={() => setStep(0)}
                  type="button"
                >
                  {t.modal.close}
                </button>
              </div>

              {step === 1 ? (
                <>
                  <h2 className="text-2xl font-bold text-white">
                    {t.modal.step1Title}
                  </h2>
                  <p className="mt-2 text-xs leading-relaxed text-white/60">
                    {t.modal.step1Subtitle}
                  </p>
                  <div className="mt-6 grid gap-2.5">
                    {t.modal.goals.map((item) => (
                      <button
                        className="rounded-2xl border border-white/10 bg-white/5 p-3.5 text-left text-xs font-medium text-white/85 transition hover:border-white/25 hover:bg-white/10"
                        key={item}
                        onClick={() => setStep(2)}
                        type="button"
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <>
                  <h2 className="text-2xl font-bold text-white">
                    {t.modal.step2Title}
                  </h2>
                  <p className="mt-2 text-xs leading-relaxed text-white/60">
                    {t.modal.step2Subtitle}
                  </p>
                  <div className="mt-6 grid gap-2.5">
                    <Link
                      className="rounded-2xl bg-gradient-to-r from-sky-400 via-violet-500 to-orange-400 px-4 py-3.5 text-center text-xs font-semibold text-white shadow-lg shadow-violet-500/20 hover:opacity-95 transition cursor-pointer"
                      href={
                        selectedWay
                          ? `/register?way=${selectedWay}`
                          : "/register"
                      }
                    >
                      {t.modal.createAccount}
                    </Link>
                    <Link
                      className="rounded-2xl border border-white/15 px-4 py-3.5 text-center text-xs font-medium text-white/80 hover:bg-white/5 transition cursor-pointer"
                      href="/login"
                    >
                      {t.modal.alreadyHaveAccount}
                    </Link>
                  </div>
                </>
              )}
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </main>
  );
}

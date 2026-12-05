import type React from "react";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { AuthActionPage } from "./components/auth/AuthActionPage";
import { AuthPage } from "./components/auth/AuthPage";
import { OnboardingPage } from "./components/auth/OnboardingPage";
import { IdealyLogo } from "./components/branding/IdealyLogo";
import { Composer } from "./components/chat/Composer";
import { LiveVoiceDialog } from "./components/chat/LiveVoiceDialog";
import { MessageList } from "./components/chat/MessageList";
import { CookieNotice } from "./components/cookies/CookieNotice";
import { CreditAlert } from "./components/credits/CreditAlert";
import { Header } from "./components/layout/Header";
import { MobileDrawer } from "./components/layout/MobileDrawer";
import { Sidebar } from "./components/layout/Sidebar";
import { CommandPalette } from "./components/modals/CommandPalette";
import { ConfirmModal } from "./components/modals/ConfirmModal";
import { SettingsModal } from "./components/modals/SettingsModal";
import { SpaceModal } from "./components/modals/SpaceModal";
import { ClarifyingQuestionsCard } from "./components/studio/clarifying-questions-card";
import { NotificationBanner } from "./components/studio/notification-banner";
import { AppProvider, useApp } from "./context/AppContext";
import { hasConversationWorkspace } from "./services/conversationWorkspace";
import {
  createBackendSession,
  ensureFirebaseConfigured,
  getBearerToken,
  getFirebaseAuth,
} from "./services/firebase";
import { useTranslation } from "./services/i18n";
import { isStudioPreviewAllowed } from "./services/studioPreview";

const ConnectorsPage = lazy(() =>
  import("./components/ConnectorsPage").then((module) => ({
    default: module.ConnectorsPage,
  }))
);
const AgentsPage = lazy(() =>
  import("./components/pages/AgentsPage").then((module) => ({
    default: module.AgentsPage,
  }))
);
const LibraryPage = lazy(() =>
  import("./components/pages/LibraryPage").then((module) => ({
    default: module.LibraryPage,
  }))
);
const NotificationCenterPage = lazy(() =>
  import("./components/pages/NotificationCenterPage").then((module) => ({
    default: module.NotificationCenterPage,
  }))
);
const SettingsPage = lazy(() =>
  import("./components/pages/SettingsPage").then((module) => ({
    default: module.SettingsPage,
  }))
);
const ProductInfoPage = lazy(() =>
  import("./components/pages/ProductInfoPage").then((module) => ({
    default: module.ProductInfoPage,
  }))
);
const LegalPage = lazy(() =>
  import("./components/pages/LegalPage").then((module) => ({
    default: module.LegalPage,
  }))
);
const PricingPage = lazy(() =>
  import("./components/pages/PricingPage").then((module) => ({
    default: module.PricingPage,
  }))
);
const StudioWorkspace = lazy(() =>
  import("./components/studio/studio-workspace").then((module) => ({
    default: module.StudioWorkspace,
  }))
);
const WelcomePage = lazy(() =>
  import("./components/pages/WelcomePage").then((module) => ({
    default: module.WelcomePage,
  }))
);

const LazyScreen: React.FC<React.PropsWithChildren> = ({ children }) => {
  const { t } = useTranslation();
  return (
    <Suspense
      fallback={
        <main
          aria-busy="true"
          aria-live="polite"
          className="flex min-h-0 flex-1 items-center justify-center bg-[#0b0d14] text-white"
          role="status"
        >
          <span className="sr-only">{t("common.loading")}</span>
          <IdealyLogo animated size={28} />
        </main>
      }
    >
      {children}
    </Suspense>
  );
};

const PROTECTED_PAGES = new Set([
  "chat",
  "connectors",
  "library",
  "notifications",
  "agents",
  "settings",
  "plugins",
  "onboarding",
]);

const StudioLayoutSkeleton: React.FC = () => (
  <div className="flex h-screen w-screen overflow-hidden bg-[#08070d] text-white">
    <div className="fixed inset-x-0 top-0 z-50 h-[2px] bg-gradient-to-r from-transparent via-[#858cf8] to-transparent animate-pulse" />
    <aside className="hidden md:flex h-full w-[260px] flex-col border-r border-white/5 bg-[#0d0f17] p-3 space-y-4">
      <div className="flex items-center gap-3 px-2 py-1">
        <div className="h-7 w-7 rounded-lg bg-white/10 animate-pulse" />
        <div className="h-4 w-24 rounded bg-white/10 animate-pulse" />
      </div>
      <div className="h-9 w-full rounded-xl bg-white/5 animate-pulse" />
      <div className="flex-1 space-y-2 pt-2">
        <div className="h-4 w-16 rounded bg-white/5 animate-pulse" />
        <div className="h-8 w-full rounded-lg bg-white/5 animate-pulse" />
        <div className="h-8 w-full rounded-lg bg-white/5 animate-pulse" />
        <div className="h-8 w-full rounded-lg bg-white/5 animate-pulse" />
      </div>
      <div className="h-10 w-full rounded-xl bg-white/5 animate-pulse" />
    </aside>
    <div className="flex flex-1 flex-col overflow-hidden">
      <header className="flex h-12 items-center justify-between border-b border-white/5 px-4">
        <div className="flex items-center gap-2">
          <div className="h-5 w-24 rounded bg-white/5 animate-pulse" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-7 w-20 rounded-full bg-white/5 animate-pulse" />
          <div className="h-7 w-7 rounded-full bg-white/5 animate-pulse" />
        </div>
      </header>
      <main className="flex flex-1 flex-col items-center justify-center p-6 text-center">
        <IdealyLogo animated size={44} />
        <div className="mt-4 h-1 w-32 overflow-hidden rounded-full bg-white/10">
          <div className="h-full w-1/2 animate-pulse rounded-full bg-[#858cf8]" />
        </div>
      </main>
      <footer className="mx-auto w-full max-w-3xl p-4">
        <div className="h-14 w-full rounded-2xl border border-white/5 bg-white/[0.02] animate-pulse" />
      </footer>
    </div>
  </div>
);

/**
 * Décor saisonnier autonome : n'intercepte aucun clic et ne modifie pas le layout.
 * Limité à l'écran d'accueil du Studio pendant les fêtes.
 */
const ChristmasOverlay: React.FC = () => {
  const now = new Date();
  const isChristmasSeason =
    now.getMonth() === 11 || (now.getMonth() === 0 && now.getDate() <= 5);

  if (!isChristmasSeason) return null;

  const snowflakes = Array.from({ length: 34 }, (_, index) => ({
    x: (index * 137 + 41) % 1600,
    y: (index * 83 + 19) % 920,
    radius: index % 5 === 0 ? 2.2 : 1.35,
    duration: 9 + (index % 8) * 1.7,
    delay: -((index * 1.9) % 18),
    opacity: 0.22 + (index % 5) * 0.1,
  }));

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
      <style>{'@keyframes idealy-holiday-snow{0%{transform:translate3d(0,-24px,0)}100%{transform:translate3d(24px,940px,0)}}@keyframes idealy-holiday-twinkle{0%,100%{opacity:.55;filter:brightness(.9)}50%{opacity:1;filter:brightness(1.35)}}.idealy-holiday-snowflake{animation:idealy-holiday-snow linear infinite;will-change:transform}.idealy-holiday-light{animation:idealy-holiday-twinkle 2.8s ease-in-out infinite}@media(prefers-reduced-motion:reduce){.idealy-holiday-snowflake,.idealy-holiday-light{animation:none!important}}'}</style>
      <svg className="h-full w-full" viewBox="0 0 1600 940" preserveAspectRatio="none" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="idealy-holiday-snow" x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="#FFFFFF" stopOpacity=".9" />
            <stop offset="1" stopColor="#B8D9F5" stopOpacity=".16" />
          </linearGradient>
          <linearGradient id="idealy-holiday-pine" x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#1C7658" />
            <stop offset="1" stopColor="#0B302B" />
          </linearGradient>
          <filter id="idealy-holiday-glow" x="-100%" y="-100%" width="300%" height="300%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>

        <g opacity=".94">
          <path d="M78 0 C145 36 190 66 248 142" stroke="#805A35" strokeWidth="5" strokeLinecap="round" />
          <path d="M83 5 L117 37 L105 8 M113 22 L151 51 L139 17 M145 39 L184 65 L173 31 M178 58 L217 85 L207 49 M207 82 L244 109 L237 74 M232 111 L266 132 L259 101" stroke="url(#idealy-holiday-pine)" strokeWidth="10" strokeLinecap="round" />
          <path d="M1522 0 C1460 42 1415 77 1362 151" stroke="#805A35" strokeWidth="5" strokeLinecap="round" />
          <path d="M1517 5 L1484 38 L1497 8 M1487 24 L1450 53 L1463 19 M1454 43 L1417 72 L1430 37 M1422 65 L1384 95 L1397 58 M1390 91 L1354 119 L1366 83 M1363 118 L1329 145 L1340 111" stroke="url(#idealy-holiday-pine)" strokeWidth="10" strokeLinecap="round" />
          <g className="idealy-holiday-light" filter="url(#idealy-holiday-glow)">
            <circle cx="123" cy="34" r="4" fill="#F7C96B" />
            <circle cx="183" cy="67" r="3.5" fill="#F7C96B" />
            <circle cx="226" cy="105" r="4" fill="#F7C96B" />
            <circle cx="1478" cy="37" r="4" fill="#F7C96B" />
            <circle cx="1422" cy="76" r="3.5" fill="#F7C96B" />
            <circle cx="1370" cy="119" r="4" fill="#F7C96B" />
          </g>
        </g>

        <g>
          <path d="M1460 0 V73 M1535 0 V112" stroke="#B99B6B" strokeWidth="1.5" />
          <circle cx="1460" cy="91" r="19" fill="#A51F2B" stroke="#E7B86D" strokeWidth="2" />
          <path d="M1452 70 H1468 L1465 76 H1455 Z" fill="#D9B46C" />
          <circle cx="1535" cy="134" r="15" fill="#C28A39" stroke="#F0D49A" strokeWidth="2" />
          <path d="M1529 117 H1541 L1539 122 H1531 Z" fill="#E6C47D" />
          <path d="M1498 0 V45" stroke="#B99B6B" strokeWidth="1.5" />
          <path d="M1498 46 L1505 59 L1520 61 L1509 71 L1512 86 L1498 79 L1484 86 L1487 71 L1476 61 L1491 59 Z" fill="#E8B95D" stroke="#FFE4A5" strokeWidth="1.5" />
        </g>

        <g transform="translate(1450 605)">
          <path d="M0 250 V278" stroke="#795235" strokeWidth="15" strokeLinecap="round" />
          <path d="M0 0 L-77 104 H-39 L-99 174 H-47 L-116 245 H116 L47 174 H99 L39 104 H77 Z" fill="#124B3A" stroke="#2C7659" strokeWidth="3" strokeLinejoin="round" />
          <path d="M-72 108 Q0 128 72 108 M-91 178 Q0 197 91 178 M-108 244 Q0 260 108 244" stroke="#E7F0F4" strokeOpacity=".82" strokeWidth="7" strokeLinecap="round" />
          <path d="M0 -19 L9 -1 L29 2 L14 15 L18 35 L0 25 L-18 35 L-14 15 L-29 2 L-9 -1 Z" fill="#F4C86A" stroke="#FFE7AC" strokeWidth="2" />
          <circle cx="-43" cy="122" r="8" fill="#C83E45" stroke="#F3B9A2" strokeWidth="2" />
          <circle cx="42" cy="155" r="8" fill="#E6B95F" stroke="#FFE5A8" strokeWidth="2" />
          <circle cx="-63" cy="205" r="7" fill="#D94A50" stroke="#F3B9A2" strokeWidth="2" />
          <circle cx="62" cy="220" r="8" fill="#E6B95F" stroke="#FFE5A8" strokeWidth="2" />
          <path d="M-28 78 Q0 92 28 78 M-48 146 Q0 160 48 146 M-65 218 Q0 232 65 218" stroke="#F4D38B" strokeWidth="2.5" strokeDasharray="2 8" strokeLinecap="round" />
        </g>

        <g transform="translate(135 760)">
          <ellipse cx="0" cy="112" rx="49" ry="48" fill="#E8F0F7" />
          <circle cx="0" cy="48" r="34" fill="#F4F7FA" />
          <path d="M-34 20 Q-26 -18 6 -20 Q37 -15 39 20 Z" fill="#252936" />
          <path d="M-31 8 Q0 17 35 7 L37 17 Q1 29 -33 18 Z" fill="#B52F3D" />
          <circle cx="-11" cy="45" r="3.5" fill="#242832" />
          <circle cx="12" cy="45" r="3.5" fill="#242832" />
          <path d="M0 53 L24 59 L0 65 Z" fill="#E98B42" />
          <path d="M-29 85 Q0 101 29 85 L25 101 Q0 117 -25 101 Z" fill="#B52F3D" />
          <path d="M-26 95 L-20 126 M-16 100 L-11 131 M-6 103 L-2 132 M5 103 L9 131 M17 99 L21 127" stroke="#F1D9D5" strokeWidth="4" strokeLinecap="round" />
          <path d="M-40 102 L-66 82 M40 102 L65 81" stroke="#805A35" strokeWidth="6" strokeLinecap="round" />
        </g>

        <g transform="translate(205 855)">
          <rect x="0" y="0" width="65" height="55" rx="4" fill="#A92331" />
          <path d="M30 0 V55 M0 18 H65" stroke="#EBC46E" strokeWidth="6" />
          <path d="M30 1 C4 -19 1 -3 14 5 C23 10 30 1 30 1 C45 -17 60 -4 45 5 C36 10 30 1 30 1 Z" fill="#EBC46E" />
          <rect x="78" y="15" width="48" height="40" rx="3" fill="#C17D35" />
          <path d="M102 15 V55 M78 30 H126" stroke="#F4D68F" strokeWidth="5" />
        </g>

        <path d="M0 918 Q160 875 330 915 T660 914 T990 916 T1300 908 T1600 914 V940 H0 Z" fill="url(#idealy-holiday-snow)" opacity=".78" />
        {snowflakes.map((flake, index) => (
          <circle
            key={index}
            className="idealy-holiday-snowflake"
            cx={flake.x}
            cy={flake.y}
            r={flake.radius}
            fill="#F4F8FF"
            opacity={flake.opacity}
            style={{
              animationDuration: flake.duration + "s",
              animationDelay: flake.delay + "s",
            }}
          />
        ))}
      </svg>
    </div>
  );
};

const AppContent: React.FC = () => {
  const { t } = useTranslation();
  const [isLiveVoiceOpen, setIsLiveVoiceOpen] = useState(false);
  const handleCloseLiveVoice = useCallback(() => setIsLiveVoiceOpen(false), []);

  useEffect(() => {
    const handleOpenLiveVoice = () => setIsLiveVoiceOpen(true);
    window.addEventListener("idealy:open-live-voice", handleOpenLiveVoice);
    return () =>
      window.removeEventListener("idealy:open-live-voice", handleOpenLiveVoice);
  }, []);

  const {
    activeConversation,
    activePage,
    activeMessages,
    appendVoiceTranscripts,
    artifacts,
    activeArtifact,
    setActivePage,
    sendMessage,
    userWay,
    language,
  } = useApp();
  const hasActiveWorkspace =
    hasConversationWorkspace(
      activeMessages,
      artifacts,
      activeConversation?.id
    ) || Boolean(activeArtifact);
  const isStudioPreview =
    typeof window !== "undefined" &&
    isStudioPreviewAllowed(window.location.search, import.meta.env.DEV);
  const requiresAuthentication =
    PROTECTED_PAGES.has(activePage) && !isStudioPreview;
  const [authGateState, setAuthGateState] = useState<
    "checking" | "ready" | "error"
  >("checking");
  const [authGateError, setAuthGateError] = useState<string | null>(null);
  const [authGateRetry, setAuthGateRetry] = useState(0);
  const verifiedUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    void authGateRetry;
    if (!requiresAuthentication) {
      setAuthGateState("ready");
      setAuthGateError(null);
      return;
    }

    // A completed verification remains valid while the same user navigates
    // between protected pages. Avoid a blocking security screen per click.
    let currentUserId: string | null = null;
    try {
      currentUserId = getFirebaseAuth().currentUser?.uid ?? null;
    } catch {
      currentUserId = null;
    }
    if (currentUserId && verifiedUserIdRef.current === currentUserId) {
      setAuthGateState("ready");
      setAuthGateError(null);
      return;
    }
    if (!currentUserId) {
      verifiedUserIdRef.current = null;
    }

    let active = true;
    setAuthGateState("checking");
    setAuthGateError(null);

    const checkAuth = async () => {
      const configured = await ensureFirebaseConfigured();
      if (!active) {
        return;
      }
      if (!configured) {
        setActivePage("login");
        return;
      }

      const firebaseAuth = getFirebaseAuth();
      await firebaseAuth.authStateReady();
      if (!active) {
        return;
      }

      const user = firebaseAuth.currentUser;
      if (!user) {
        setActivePage("login");
        return;
      }

      if (!user.emailVerified) {
        try {
          await user.reload();
        } catch {}
      }
      if (!user.emailVerified) {
        setActivePage("login");
        return;
      }

      const hasActiveSession =
        typeof window !== "undefined" &&
        localStorage.getItem("idealy_session") === "active" &&
        // Ensure the stored session belongs to the CURRENT Firebase user
        localStorage.getItem("idealy_user_id") === user.uid;

      if (!hasActiveSession) {
        await createBackendSession(user);
        // Store the UID so subsequent checks are identity-aware
        localStorage.setItem("idealy_user_id", user.uid);
      }

      const bearer = await getBearerToken();
      if (!bearer) {
        setActivePage("login");
        return;
      }

      const response = await fetch("/api/idealy/profile/onboarding", {
        cache: "no-store",
        credentials: "same-origin",
        headers: { Authorization: `Bearer ${bearer}` },
      });
      if (!active) {
        return;
      }
      if (response.status === 401) {
        setActivePage("login");
        return;
      }
      if (!response.ok) {
        throw new Error(
          language === "fr"
            ? "Le profil Idealy n’a pas pu être vérifié. Réessayez."
            : language === "es"
              ? "No se pudo verificar el perfil de Idealy. Reintentar."
              : "Unable to verify your Idealy workspace. Please retry."
        );
      }

      const profile = (await response.json()) as {
        onboardingCompleted?: boolean;
      };
      verifiedUserIdRef.current = user.uid;
      if (profile.onboardingCompleted !== true && activePage !== "onboarding") {
        setActivePage("onboarding");
        return;
      }
      if (profile.onboardingCompleted === true && activePage === "onboarding") {
        setActivePage("chat");
        return;
      }

      setAuthGateState("ready");
    };

    // Bounded timeout to prevent infinite hanging
    let timerId: ReturnType<typeof setTimeout> | null = null;
    const timeoutPromise = new Promise<never>((_, reject) => {
      timerId = setTimeout(() => {
        reject(
          new Error(
            language === "fr"
              ? "La vérification de session a expiré. Vérifiez votre connexion et réessayez."
              : language === "es"
                ? "La verificación de sesión ha expirado. Compruebe la conexión y reintente."
                : "Session verification timed out. Check your connection and retry."
          )
        );
      }, 7000);
    });

    Promise.race([checkAuth(), timeoutPromise])
      .finally(() => {
        if (timerId !== null) {
          clearTimeout(timerId);
          timerId = null;
        }
      })
      .catch((error: unknown) => {
        if (!active) {
          return;
        }
        setAuthGateError(
          error instanceof Error
            ? error.message
            : language === "fr"
              ? "La session Idealy n’a pas pu être vérifiée."
              : language === "es"
                ? "La sesión de Idealy no pudo verificarse."
                : "The Idealy session could not be verified."
        );
        setAuthGateState("error");
      });

    return () => {
      active = false;
      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
      }
    };
  }, [
    activePage,
    authGateRetry,
    language,
    requiresAuthentication,
    setActivePage,
  ]);

  if (requiresAuthentication && authGateState === "checking") {
    return <StudioLayoutSkeleton />;
  }

  if (requiresAuthentication && authGateState === "error") {
    return (
      <main className="flex min-h-screen w-full items-center justify-center bg-[#0b0d14] px-5 py-10 text-white">
        <section className="w-full max-w-lg rounded-[28px] border border-white/10 bg-[#191b22] p-8 shadow-2xl sm:p-10">
          <IdealyLogo animated={false} size={40} />
          <h1 className="mt-8 text-2xl font-semibold tracking-tight">
            {language === "fr"
              ? "Impossible de vérifier votre espace"
              : language === "es"
                ? "No se pudo verificar su espacio"
                : "Unable to verify your workspace"}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#9ca6b8]">
            {authGateError}
          </p>
          <button
            className="mt-7 h-12 w-full rounded-xl bg-[#777ff2] text-sm font-semibold text-white transition hover:bg-[#858cf8]"
            onClick={() => setAuthGateRetry((value) => value + 1)}
            type="button"
          >
            {language === "fr"
              ? "Réessayer"
              : language === "es"
                ? "Reintentar"
                : "Try again"}
          </button>
          <button
            className="mt-4 w-full text-sm font-medium text-[#aeb6c7] transition hover:text-white"
            onClick={() => setActivePage("login")}
            type="button"
          >
            {language === "fr"
              ? "Retour à la connexion"
              : language === "es"
                ? "Volver a inicio de sesión"
                : "Back to sign in"}
          </button>
        </section>
      </main>
    );
  }

  // Pages autonomes (hors layout de travail, sans sidebar rétractable) avec défilement garanti
  if (activePage === "welcome") {
    return (
      <div className="h-screen w-screen overflow-y-auto overflow-x-hidden bg-[#08070d]">
        <CookieNotice />
        <LazyScreen>
          <WelcomePage />
        </LazyScreen>
      </div>
    );
  }
  if (activePage === "pricing") {
    return (
      <div className="h-screen w-screen overflow-y-auto overflow-x-hidden bg-[#08070d]">
        <CookieNotice />
        <LazyScreen>
          <PricingPage />
        </LazyScreen>
      </div>
    );
  }
  if (activePage === "login") {
    return (
      <div className="h-screen w-screen overflow-y-auto overflow-x-hidden bg-bg-base">
        <CookieNotice />
        <AuthPage />
      </div>
    );
  }
  if (activePage === "register") {
    return (
      <div className="h-screen w-screen overflow-y-auto overflow-x-hidden bg-bg-base">
        <CookieNotice />
        <AuthPage initialView="signup" />
      </div>
    );
  }
  if (activePage === "onboarding") {
    return (
      <div className="h-screen w-screen overflow-y-auto overflow-x-hidden bg-bg-base">
        <CookieNotice />
        <OnboardingPage />
      </div>
    );
  }
  if (activePage === "authAction") {
    return (
      <div className="h-screen w-screen overflow-y-auto overflow-x-hidden bg-bg-base">
        <CookieNotice />
        <AuthActionPage />
      </div>
    );
  }
  if (
    activePage === "privacy" ||
    activePage === "terms" ||
    activePage === "eula"
  ) {
    return (
      <div className="h-screen w-screen overflow-y-auto overflow-x-hidden bg-bg-base">
        <CookieNotice />
        <LazyScreen>
          <LegalPage page={activePage} />
        </LazyScreen>
      </div>
    );
  }

  return (
    <div className="relative flex h-screen w-screen overflow-hidden bg-bg-base text-text-main font-sans selection:bg-brand-primary/20">
      {activePage === "chat" && !hasActiveWorkspace && <ChristmasOverlay />}
      <NotificationBanner />
      <a className="idealy-skip-link" href="#main-content">
        {t("common.skipToMain")}
      </a>
      {/* Desktop Sidebar Navigation */}
      <CreditAlert />
      <Sidebar />

      {/* Mobile Drawer (Accessible on mobile) */}
      <MobileDrawer />

      {/* Main Conversation & Working Area */}
      <div className="flex-1 flex flex-col h-full min-w-0 relative">
        <LazyScreen>
          {activePage === "connectors" || activePage === "plugins" ? (
            <ConnectorsPage />
          ) : activePage === "agents" ? (
            <AgentsPage />
          ) : activePage === "library" ? (
            <LibraryPage />
          ) : activePage === "notifications" ? (
            <NotificationCenterPage />
          ) : activePage === "settings" ? (
            <SettingsPage />
          ) : activePage === "about" ||
            activePage === "docs" ||
            activePage === "support" ? (
            <ProductInfoPage page={activePage} />
          ) : hasActiveWorkspace ? (
            <StudioWorkspace
              key={activeConversation?.id ?? "studio-workspace"}
            />
          ) : (
            <>
              <Header />
              <main
                className="flex-1 flex flex-col overflow-hidden relative"
                id="main-content"
              >
                <MessageList />
                <ClarifyingQuestionsCard />
                {activeMessages.length > 0 && <Composer />}
              </main>
            </>
          )}
        </LazyScreen>
      </div>

      {/* Modals & Dialogues */}
      <CookieNotice />
      <CommandPalette />
      <ConfirmModal />
      <SpaceModal />
      <SettingsModal />
      <LiveVoiceDialog
        isOpen={isLiveVoiceOpen}
        onClose={handleCloseLiveVoice}
        onPersistTranscripts={appendVoiceTranscripts}
        onSendTranscript={(transcript) => {
          void sendMessage(transcript);
        }}
        wayName={userWay}
      />
    </div>
  );
};

export const App: React.FC = () => (
  <AppProvider>
    <AppContent />
  </AppProvider>
);

export default App;

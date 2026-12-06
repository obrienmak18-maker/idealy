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
import { ChristmasOverlay } from "./components/noel/ChristmasOverlay";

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
      {activePage === "chat" && (
        <ChristmasOverlay
          language={language}
          variant={!hasActiveWorkspace && activeMessages.length === 0 ? "home" : "conversation"}
        />
      )}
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

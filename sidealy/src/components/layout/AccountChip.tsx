import {
  Bell,
  CreditCard,
  Keyboard,
  LogOut,
  Moon,
  Settings,
  Sun,
} from "lucide-react";
import type { User } from "firebase/auth";
import type React from "react";
import { useEffect, useRef, useState } from "react";
import { useApp } from "../../context/AppContext";
import {
  authenticatedFetch,
  ensureFirebaseConfigured,
  getFirebaseAuth,
  signOutFirebase,
} from "../../services/firebase";
import { useUnreadNotificationCount } from "../../services/notificationCenter";
import { StorageService } from "../../services/storage";

type AccountProfile = {
  accountEmail: string | null;
  displayName: string | null;
  plan?: string | null;
};

type AccountResult = {
  backendReady: boolean;
  profile: AccountProfile | null;
  sessionStatus: "checking" | "connected" | "signed-out" | "unavailable";
};

export function formatPlanName(
  plan: string | undefined | null,
  language: string
): string {
  if (!plan) {
    return language === "en"
      ? "Free Tier"
      : language === "es"
        ? "Plan Gratuito"
        : "Compte Gratuit";
  }
  const p = plan.toLowerCase();
  if (p === "pro") {
    return "Plan Pro";
  }
  if (p === "business") {
    return "Plan Business";
  }
  if (p === "enterprise") {
    return "Plan Enterprise";
  }
  return language === "en"
    ? "Free Tier"
    : language === "es"
      ? "Plan Gratuito"
      : "Compte Gratuit";
}

function firebaseFallbackProfile(user: User): AccountProfile {
  return {
    accountEmail: user.email,
    displayName: user.displayName?.trim() || user.email?.split("@")[0] || null,
  };
}

async function loadAccountProfile(user: User): Promise<AccountResult> {
  const fallback = firebaseFallbackProfile(user);
  try {
    const [prefResponse, powerResponse] = await Promise.all([
      authenticatedFetch("/api/idealy/profile/preferences", {
        cache: "no-store",
        credentials: "same-origin",
      }),
      authenticatedFetch("/api/idealy/power", {
        cache: "no-store",
        credentials: "same-origin",
      }).catch(() => null),
    ]);
    if (!prefResponse.ok) {
      return {
        backendReady: false,
        profile: fallback,
        sessionStatus: "connected",
      };
    }
    const payload = (await prefResponse.json().catch(() => null)) as
      | (AccountProfile & {
          accountName?: string | null;
        })
      | null;
    let plan: string | null = null;
    if (powerResponse?.ok) {
      const power = (await powerResponse.json().catch(() => null)) as {
        plan?: string;
      } | null;
      if (typeof power?.plan === "string") {
        plan = power.plan;
      }
    }
    return {
      backendReady: true,
      profile: {
        accountEmail: payload?.accountEmail ?? fallback.accountEmail,
        displayName:
          payload?.displayName ?? payload?.accountName ?? fallback.displayName,
        plan,
      },
      sessionStatus: "connected",
    };
  } catch {
    return {
      backendReady: false,
      profile: fallback,
      sessionStatus: "connected",
    };
  }
}

export const AccountChip: React.FC<{
  collapsed?: boolean;
  onOpenSettings: () => void;
}> = ({ collapsed = false, onOpenSettings }) => {
  const {
    artifacts = [],
    openConfirmModal,
    setActivePage,
    theme,
    setTheme,
    setIsCommandPaletteOpen,
    language,
    messages = [],
  } = useApp();
  const unreadNotifications = useUnreadNotificationCount(messages, artifacts);
  const [result, setResult] = useState<AccountResult>({
    backendReady: false,
    profile: null,
    sessionStatus: "checking",
  });
  const [loading, setLoading] = useState(true);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let cancelled = false;
    let unsubscribe: (() => void) | null = null;
    let requestVersion = 0;

    const initialise = async () => {
      const configured = await ensureFirebaseConfigured();
      if (cancelled) {
        return;
      }
      if (!configured) {
        setResult({
          backendReady: false,
          profile: null,
          sessionStatus: "unavailable",
        });
        setLoading(false);
        return;
      }
      const firebaseAuth = getFirebaseAuth();
      await firebaseAuth.authStateReady();
      if (cancelled) {
        return;
      }
      const applyUser = (user: User | null) => {
        const version = ++requestVersion;
        if (!user) {
          setResult({
            backendReady: false,
            profile: null,
            sessionStatus: "signed-out",
          });
          setLoading(false);
          return;
        }
        setResult({
          backendReady: false,
          profile: firebaseFallbackProfile(user),
          sessionStatus: "connected",
        });
        setLoading(false);
        void loadAccountProfile(user).then((nextResult) => {
          if (!cancelled && version === requestVersion) {
            setResult(nextResult);
          }
        });
      };
      unsubscribe = firebaseAuth.onAuthStateChanged(applyUser);
    };

    void initialise().catch(() => {
      if (!cancelled) {
        setResult({
          backendReady: false,
          profile: null,
          sessionStatus: "unavailable",
        });
        setLoading(false);
      }
    });

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, []);

  // Close outside
  useEffect(() => {
    if (!isMenuOpen) {
      return;
    }
    const handleClickOutside = (e: MouseEvent) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target as Node) &&
        triggerRef.current &&
        !triggerRef.current.contains(e.target as Node)
      ) {
        setIsMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsMenuOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isMenuOpen]);

  const name =
    result.profile?.displayName?.trim() ||
    (language === "fr"
      ? "Compte Idealy"
      : language === "es"
        ? "Cuenta Idealy"
        : "Idealy Account");
  const email =
    result.profile?.accountEmail?.trim() ||
    (language === "fr"
      ? "Compte Idealy"
      : language === "es"
        ? "Cuenta Idealy"
        : "Idealy account");
  const sessionLabel =
    result.sessionStatus === "connected"
      ? language === "fr"
        ? "Connecté"
        : language === "es"
          ? "Conectado"
          : "Connected"
      : result.sessionStatus === "signed-out"
        ? language === "fr"
          ? "Non connecté"
          : language === "es"
            ? "Desconectado"
            : "Signed out"
        : language === "fr"
          ? "Vérification de session"
          : language === "es"
            ? "Verificando sesión"
            : "Checking session";
  const initial = name.charAt(0).toUpperCase();

  return (
    <div className="relative">
      <button
        aria-expanded={isMenuOpen}
        aria-haspopup="menu"
        aria-label={
          language === "fr"
            ? "Menu du profil utilisateur"
            : language === "es"
              ? "Menú del perfil de usuario"
              : "User profile menu"
        }
        className={`group/account flex min-w-0 items-center rounded-xl text-left transition-colors duration-200 hover:bg-[var(--dsw-alias-interactive-bg-hover)] focus-ring ${
          collapsed ? "h-9 w-9 justify-center" : "h-10 flex-1 gap-2.5 px-2"
        }`}
        disabled={loading}
        onClick={() => {
          if (result.sessionStatus === "signed-out") {
            window.location.assign("/login");
          } else {
            setIsMenuOpen((prev) => !prev);
          }
        }}
        ref={triggerRef}
        title={`${name} (${email})`}
        type="button"
      >
        <span className="relative grid h-7 w-7 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[var(--idealy-teal-petrol)] to-[var(--idealy-indigo)] text-[11px] font-bold text-white shadow-xs">
          {initial}
          <span
            aria-label={sessionLabel}
            className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[var(--dsw-alias-bg-layer-2)] ${
              result.sessionStatus === "connected"
                ? "bg-emerald-500"
                : result.sessionStatus === "signed-out"
                  ? "bg-zinc-500"
                  : "bg-amber-500"
            }`}
            title={sessionLabel}
          />
        </span>
        {!collapsed && (
          <div className="flex min-w-0 flex-1 flex-col text-left">
            <span className="truncate text-xs font-semibold text-[var(--dsw-alias-label-primary)]">
              {name}
            </span>
            <span className="flex min-w-0 items-center gap-1 truncate text-[10px] text-[var(--dsw-alias-label-tertiary)]">
              {loading ? (
                language === "en" ? (
                  "Loading…"
                ) : language === "es" ? (
                  "Cargando…"
                ) : (
                  "Chargement…"
                )
              ) : result.sessionStatus === "connected" ? (
                <span className="truncate font-medium text-[var(--dsw-alias-label-secondary)]">
                  {formatPlanName(result.profile?.plan, language)}
                </span>
              ) : (
                sessionLabel
              )}
            </span>
          </div>
        )}
        {unreadNotifications > 0 && (
          <span
            aria-label={
              language === "fr"
                ? `${unreadNotifications} notification${unreadNotifications > 1 ? "s" : ""} non lue${unreadNotifications > 1 ? "s" : ""}`
                : `${unreadNotifications} unread notifications`
            }
            className="ml-auto flex shrink-0 items-end gap-0.5 pr-0.5"
            title="Notifications"
          >
            <span className="h-2 w-[3px] rounded-full bg-emerald-500 animate-pulse" />
            <span className="h-3.5 w-[3px] rounded-full bg-emerald-500" />
            <span className="h-2.5 w-[3px] rounded-full bg-emerald-400" />
          </span>
        )}
      </button>

      {/* Popover Menu utilisateur (ChatGPT / Claude Style) */}
      {isMenuOpen && (
        <div
          className="absolute bottom-12 left-0 z-50 w-64 rounded-2xl border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-2)] p-2 shadow-2xl animate-fade-in"
          ref={menuRef}
          role="menu"
        >
          {/* Header Popover */}
          <div className="px-3 py-2 border-b border-[var(--dsw-alias-border-l1)]">
            <div className="flex items-center gap-2.5">
              <span className="relative grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[var(--idealy-teal-petrol)] to-[var(--idealy-indigo)] text-xs font-bold text-white">
                {initial}
                <span
                  className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[var(--dsw-alias-bg-layer-2)] ${
                    result.sessionStatus === "connected"
                      ? "bg-emerald-500"
                      : "bg-zinc-500"
                  }`}
                />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-[var(--dsw-alias-label-primary)]">
                  {name}
                </p>
                <p className="truncate text-[11px] text-[var(--dsw-alias-label-tertiary)]">
                  {email}
                </p>
              </div>
            </div>
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--dsw-alias-border-l1)] bg-white/[0.05] px-2 py-0.5 text-[10px] font-semibold text-[var(--dsw-alias-label-secondary)]">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    result.sessionStatus === "connected"
                      ? "bg-emerald-500"
                      : "bg-zinc-500"
                  }`}
                />
                {formatPlanName(result.profile?.plan, language)}
              </span>
              {unreadNotifications > 0 && (
                <span className="text-[10px] font-semibold text-emerald-400">
                  {unreadNotifications}{" "}
                  {language === "fr"
                    ? unreadNotifications > 1
                      ? "alertes"
                      : "alerte"
                    : "unread"}
                </span>
              )}
            </div>
          </div>

          {/* Menu Items */}
          <div className="py-1 space-y-0.5 text-xs">
            <button
              className="flex w-full items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-[var(--dsw-alias-label-secondary)] hover:text-[var(--dsw-alias-label-primary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] transition-colors text-left"
              onClick={() => {
                setIsMenuOpen(false);
                setActivePage("notifications");
              }}
              type="button"
            >
              <span className="flex items-center gap-2.5">
                <Bell className="h-4 w-4 text-[var(--dsw-alias-label-tertiary)]" />
                <span>Notifications</span>
              </span>
              {unreadNotifications > 0 && (
                <span className="flex items-center gap-1 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-400 tabular-nums">
                  {unreadNotifications > 99 ? "99+" : unreadNotifications}
                </span>
              )}
            </button>

            <button
              className="flex w-full items-center gap-2.5 px-3 py-2 rounded-xl text-[var(--dsw-alias-label-secondary)] hover:text-[var(--dsw-alias-label-primary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] transition-colors text-left"
              onClick={() => {
                setIsMenuOpen(false);
                onOpenSettings();
              }}
              type="button"
            >
              <Settings className="h-4 w-4 text-[var(--dsw-alias-label-tertiary)]" />
              <span>
                {language === "fr"
                  ? "Paramètres généraux"
                  : language === "es"
                    ? "Configuración general"
                    : "General Settings"}
              </span>
            </button>

            <button
              className="flex w-full items-center gap-2.5 px-3 py-2 rounded-xl text-[var(--dsw-alias-label-secondary)] hover:text-[var(--dsw-alias-label-primary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] transition-colors text-left"
              onClick={() => {
                setIsMenuOpen(false);
                setIsCommandPaletteOpen(true);
              }}
              type="button"
            >
              <Keyboard className="h-4 w-4 text-[var(--dsw-alias-label-tertiary)]" />
              <span>
                {language === "fr"
                  ? "Palette de commandes"
                  : language === "es"
                    ? "Paleta de comandos"
                    : "Command Palette"}
              </span>
            </button>

            <button
              className="flex w-full items-center gap-2.5 px-3 py-2 rounded-xl text-[var(--dsw-alias-label-secondary)] hover:text-[var(--dsw-alias-label-primary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] transition-colors text-left"
              onClick={() => {
                setIsMenuOpen(false);
                setActivePage("pricing");
              }}
              type="button"
            >
              <CreditCard className="h-4 w-4 text-[var(--dsw-alias-label-tertiary)]" />
              <span>
                {language === "fr"
                  ? "Offres & Forfaits"
                  : language === "es"
                    ? "Planes y Precios"
                    : "Plans & Pricing"}
              </span>
            </button>

            <button
              className="flex w-full items-center justify-between px-3 py-2 rounded-xl text-[var(--dsw-alias-label-secondary)] hover:text-[var(--dsw-alias-label-primary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] transition-colors text-left"
              onClick={() => {
                setTheme(theme === "dark" ? "light" : "dark");
              }}
              type="button"
            >
              <span className="flex items-center gap-2.5">
                {theme === "dark" ? (
                  <Moon className="h-4 w-4 text-[var(--dsw-alias-label-tertiary)]" />
                ) : (
                  <Sun className="h-4 w-4 text-[var(--dsw-alias-label-tertiary)]" />
                )}
                <span>
                  {language === "fr"
                    ? "Thème d'affichage"
                    : language === "es"
                      ? "Tema de visualización"
                      : "Theme"}
                </span>
              </span>
              <span className="text-[10.5px] font-mono text-[var(--dsw-alias-label-tertiary)] uppercase">
                {theme}
              </span>
            </button>

            <div className="my-1 border-t border-[var(--dsw-alias-border-l1)]" />

            <button
              className="flex w-full items-center gap-2.5 px-3 py-2 rounded-xl text-rose-500 hover:bg-rose-500/10 transition-colors text-left"
              onClick={() => {
                setIsMenuOpen(false);
                openConfirmModal({
                  confirmLabel:
                    language === "fr"
                      ? "Se déconnecter"
                      : language === "es"
                        ? "Cerrar sesión"
                        : "Sign out",
                  isDestructive: true,
                  message:
                    language === "fr"
                      ? "Votre session sera fermée sur cet appareil. Vous pourrez ensuite choisir un autre compte."
                      : language === "es"
                        ? "Se cerrará la sesión en este dispositivo. Después podrás elegir otra cuenta."
                        : "You’ll be signed out on this device and can choose another account.",
                  onConfirm: () => {
                    void (async () => {
                      StorageService.clearActiveSessionState();
                      try {
                        await signOutFirebase();
                      } catch (error) {
                        console.error("[Idealy sign-out]", error);
                      } finally {
                        window.location.assign("/welcome");
                      }
                    })();
                  },
                  title:
                    language === "fr"
                      ? "Confirmer la déconnexion"
                      : language === "es"
                        ? "Confirmar cierre de sesión"
                        : "Confirm sign out",
                });
              }}
              type="button"
            >
              <LogOut className="h-4 w-4" />
              <span>
                {language === "fr"
                  ? "Se déconnecter"
                  : language === "es"
                    ? "Cerrar sesión"
                    : "Sign out"}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

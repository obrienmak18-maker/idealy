import { Bell, X } from "lucide-react";
import type React from "react";
import { useEffect, useRef, useState } from "react";
import { useApp } from "../../context/AppContext";
import { useTranslation } from "../../services/i18n";

export const NotificationBanner: React.FC<{ isBuilding: boolean }> = ({
  isBuilding,
}) => {
  const { t } = useTranslation();
  const { generationStatus } = useApp();
  const [isVisible, setIsVisible] = useState(false);
  const [isSupported, setIsSupported] = useState(false);
  const previousBuilding = useRef(false);

  useEffect(() => {
    const wasBuilding = previousBuilding.current;
    previousBuilding.current = isBuilding;
    if (typeof window === "undefined" || !("Notification" in window)) {
      return;
    }
    setIsSupported(true);

    if (isBuilding && !wasBuilding) {
      let resolved = false;
      try {
        resolved =
          localStorage.getItem("idealy_notification_prompt_resolved") ===
            "true" ||
          localStorage.getItem("idealy_notification_banner_dismissed") ===
            "true";
      } catch {
        resolved = true;
      }
      if (!resolved && Notification.permission === "default") {
        setIsVisible(true);
      }
    }

    if (!isBuilding) {
      setIsVisible(false);
    }
    if (
      wasBuilding &&
      !isBuilding &&
      generationStatus === "completed" &&
      Notification.permission === "granted"
    ) {
      try {
        new Notification("Idealy", {
          body: t("notification.buildComplete"),
          icon: "/favicon.ico",
        });
      } catch {
        // Some browsers only expose notifications to installed apps or service workers.
      }
    }
  }, [generationStatus, isBuilding, t]);

  const markPromptResolved = () => {
    try {
      localStorage.setItem("idealy_notification_prompt_resolved", "true");
      localStorage.setItem("idealy_notification_banner_dismissed", "true");
    } catch {
      // Keep the current UI usable when browser storage is disabled.
    }
  };

  const handleRequest = async () => {
    if (!isSupported) {
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      if (permission === "denied" || permission === "default") {
        markPromptResolved();
      }
    } catch {
      // Permission prompt failed or was dismissed
      markPromptResolved();
    }
    setIsVisible(false);
    markPromptResolved();
  };

  const handleDismiss = () => {
    setIsVisible(false);
    markPromptResolved();
  };

  if (!isVisible || !isSupported) {
    return null;
  }

  return (
    <section
      aria-label={t("notification.bannerTitle")}
      className="fixed bottom-4 left-1/2 z-[70] w-full max-w-3xl -translate-x-1/2 px-3 sm:px-4 animate-fade-in"
    >
      <div className="relative flex items-start gap-3 rounded-2xl border border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-layer-2)]/90 p-3.5 sm:p-4 shadow-sm backdrop-blur-md">
        <div className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[var(--idealy-indigo)]/10 text-[var(--idealy-indigo)]">
          <Bell aria-hidden="true" className="h-4 w-4" />
        </div>

        <div className="flex-1 min-w-0 pr-6">
          <h4 className="text-xs font-semibold text-[var(--dsw-alias-label-primary)]">
            {t("notification.bannerTitle")}
          </h4>
          <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--dsw-alias-label-secondary)]">
            {t("notification.bannerDesc")}
          </p>

          <div className="mt-2.5 flex items-center gap-2">
            <button
              className="inline-flex items-center justify-center rounded-lg bg-[var(--idealy-indigo)] px-3 py-1.5 text-xs font-medium text-white transition-all hover:opacity-90 active:scale-95 focus-ring"
              onClick={handleRequest}
              type="button"
            >
              {t("notification.bannerEnable")}
            </button>
            <button
              className="inline-flex items-center justify-center rounded-lg border border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-layer-1)] px-3 py-1.5 text-xs font-medium text-[var(--dsw-alias-label-secondary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] hover:text-[var(--dsw-alias-label-primary)] transition-colors focus-ring"
              onClick={handleDismiss}
              type="button"
            >
              {t("notification.bannerLater")}
            </button>
          </div>
        </div>

        <button
          aria-label={t("notification.bannerClose")}
          className="absolute right-2.5 top-2.5 grid h-6 w-6 place-items-center rounded-lg text-[var(--dsw-alias-label-tertiary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] hover:text-[var(--dsw-alias-label-primary)] transition-colors"
          onClick={handleDismiss}
          type="button"
        >
          <X aria-hidden="true" className="h-3.5 w-3.5" />
        </button>
      </div>
    </section>
  );
};

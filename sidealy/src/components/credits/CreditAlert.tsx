import { AlertCircle, X } from "lucide-react";
import type React from "react";
import { useEffect, useState } from "react";
import { useApp } from "../../context/AppContext";
import { useTranslation } from "../../services/i18n";
import { powerLevelEx, type PowerLevelEx } from "../../services/power";
import { usePower } from "./CreditsPill";

const AUTO_DISMISS_MS = 14_000;

function seenKey(plan: string, period: string, level: PowerLevelEx) {
  return `idealy.credit-alert.${plan}.${period}.${level}`;
}
function wasSeen(key: string) {
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}
function markSeen(key: string) {
  try {
    window.localStorage.setItem(key, "1");
  } catch {
    /* Storage may be unavailable. */
  }
}

/** Neutral, compact Power notice; each threshold is shown once per billing period. */
export const CreditAlert: React.FC = () => {
  const result = usePower();
  const { setActivePage } = useApp();
  const { t, ti, language } = useTranslation();
  const [shown, setShown] = useState<PowerLevelEx | null>(null);

  const power = result?.state === "ok" ? result.power : null;
  const level = power ? powerLevelEx(power) : "ok";

  useEffect(() => {
    if (!power || level === "ok") {
      setShown(null);
      return;
    }
    const key = seenKey(power.plan, power.periodKey, level);
    if (wasSeen(key)) return;

    markSeen(key);
    setShown(level);
    if (level === "depleted") return;

    const timeout = window.setTimeout(
      () => setShown((current) => (current === level ? null : current)),
      AUTO_DISMISS_MS,
    );
    return () => window.clearTimeout(timeout);
  }, [power?.plan, power?.periodKey, level, power]);

  if (!power || level === "ok") return null;

  const usable = power.effectiveBalance ?? power.balance;
  const isCritical = level === "critical" || level === "depleted";
  const message =
    level === "depleted"
      ? ti("credits.depleted", { resource: power.resourceLabel })
      : level === "critical"
        ? ti("credits.critical", { resource: power.resourceLabel })
        : ti("credits.low", { resource: power.resourceLabel });
  const numberLocale =
    language === "fr" ? "fr-FR" : language === "es" ? "es-ES" : "en-US";
  const goPricing = () => {
    setShown(null);
    setActivePage("pricing");
  };

  return (
    <div
      aria-live="polite"
      className={`pointer-events-none fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+172px)] z-40 flex justify-center transition-all duration-200 sm:inset-x-auto sm:bottom-6 sm:right-6 sm:justify-end ${shown ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"}`}
    >
      {shown && (
        <section
          aria-label={message}
          className="pointer-events-auto relative w-full max-w-[360px] rounded-2xl border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-1)] p-4 shadow-[0_12px_36px_rgba(0,0,0,0.18)]"
          role="status"
        >
          <button
            aria-label={t("common.close")}
            className="focus-ring absolute right-2.5 top-2.5 grid h-7 w-7 place-items-center rounded-full text-[var(--dsw-alias-label-tertiary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)]"
            onClick={() => setShown(null)}
            type="button"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="flex items-start gap-3 pr-7">
            <span
              className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full ${isCritical ? "bg-destructive/10 text-destructive" : "bg-amber-500/10 text-amber-500"}`}
            >
              <AlertCircle className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[13.5px] font-semibold leading-snug text-[var(--dsw-alias-label-primary)]">
                {message}
              </p>
              <p className="mt-1 text-[12px] leading-5 text-[var(--dsw-alias-label-secondary)]">
                {ti("credits.balanceRemaining", {
                  balance: Math.round(usable).toLocaleString(numberLocale),
                  cap: Math.round(power.walletCap).toLocaleString(numberLocale),
                })}
              </p>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-end gap-2 border-t border-[var(--dsw-alias-border-l2)] pt-3">
            <button
              className="focus-ring h-8 rounded-lg px-3 text-[12px] font-medium text-[var(--dsw-alias-label-secondary)] transition-colors hover:bg-[var(--dsw-alias-interactive-bg-hover)] hover:text-[var(--dsw-alias-label-primary)]"
              onClick={() => setShown(null)}
              type="button"
            >
              {t("credits.later")}
            </button>
            <button
              className="focus-ring h-8 rounded-lg bg-[var(--dsw-alias-label-primary)] px-3 text-[12px] font-medium text-[var(--dsw-alias-bg-layer-1)] transition-opacity hover:opacity-85"
              onClick={goPricing}
              type="button"
            >
              {t("credits.viewOffers")}
            </button>
          </div>
        </section>
      )}
    </div>
  );
};

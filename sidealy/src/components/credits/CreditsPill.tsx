import type React from "react";
import { useId, useState, useSyncExternalStore } from "react";
import { useApp } from "../../context/AppContext";
import {
  fetchPower,
  type PowerResult,
  powerLevel,
  toneFor,
} from "../../services/power";

const RADIUS = 15;
const CIRC = 2 * Math.PI * RADIUS;

// Un seul sondage partagé par la pastille, l'alerte et la bannière.
let current: PowerResult | null = null;
const listeners = new Set<() => void>();
let timer: number | undefined;
let inflight = false;

function refresh() {
  if (inflight) {
    return;
  }
  inflight = true;
  void fetchPower().then((r) => {
    inflight = false;
    current = r;
    for (const listener of listeners) {
      listener();
    }
  });
}

export function refreshPower() {
  refresh();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    refresh();
    timer = window.setInterval(refresh, 60_000);
    window.addEventListener("focus", refresh);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    }
  };
}

export function usePower(): PowerResult | null {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => null
  );
}

export const CreditsPill: React.FC<{ compact?: boolean }> = ({ compact }) => {
  const { language } = useApp();
  const result = usePower();
  const [open, setOpen] = useState(false);
  const gid = useId().replace(/:/g, "");
  if (!result || result.state !== "ok") {
    return null;
  }

  const { power } = result;
  const usable = power.effectiveBalance ?? power.balance;
  const level = powerLevel(power);
  const ratio = Math.max(0, Math.min(1, usable / power.walletCap));
  const rgb = toneFor(power.way).rgb;
  const tone =
    level === "critical"
      ? "#ef4444"
      : level === "low"
        ? "#f59e0b"
        : `rgb(${rgb})`;
  const localeTag =
    language === "en" ? "en-US" : language === "es" ? "es-ES" : "fr-FR";
  const text = `${Math.round(usable).toLocaleString(localeTag)} / ${Math.round(power.walletCap).toLocaleString(localeTag)}`;

  const costs = power.actionCosts ?? {
    image_generation: 3,
    mission_simple: 10,
    mission_squad: 50,
  };

  return (
    <div
      className="credits-pill relative inline-flex"
      onBlur={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        aria-expanded={open}
        aria-label={`${power.resourceLabel} : ${text}`}
        className={`focus-ring flex items-center gap-2 rounded-full border border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-layer-2)] ${
          compact ? "h-8 w-8 justify-center" : "h-8 px-2.5"
        } text-[11.5px] text-[var(--dsw-alias-label-secondary)] transition-all duration-300 hover:scale-[1.02] hover:bg-[var(--dsw-alias-interactive-bg-hover)] hover:text-[var(--dsw-alias-label-primary)] ${
          level === "critical" ? "animate-pulse" : ""
        }`}
        onClick={() => setOpen((v) => !v)}
        style={{
          borderColor: open ? `rgba(${rgb},0.55)` : undefined,
          boxShadow: open ? `0 0 16px -2px rgba(${rgb},0.4)` : undefined,
        }}
        type="button"
      >
        <svg
          aria-hidden="true"
          className="shrink-0 transition-transform duration-300"
          height="20"
          viewBox="0 0 36 36"
          width="20"
        >
          <circle
            cx="18"
            cy="18"
            fill="none"
            r={RADIUS}
            stroke="currentColor"
            strokeOpacity="0.15"
            strokeWidth="3"
          />
          <circle
            cx="18"
            cy="18"
            fill="none"
            r={RADIUS}
            stroke={tone}
            strokeDasharray={CIRC}
            strokeDashoffset={CIRC * (1 - ratio)}
            strokeLinecap="round"
            strokeWidth="3.2"
            style={{
              transition: "stroke-dashoffset 900ms cubic-bezier(.2,0,0,1)",
            }}
            transform="rotate(-90 18 18)"
          />
        </svg>
        {!compact && (
          <span className="tabular-nums font-medium tracking-tight">
            {Math.round(usable).toLocaleString(localeTag)}{" "}
            <span className="text-[10.5px] font-normal text-[var(--dsw-alias-label-tertiary)]">
              {power.resourceLabel}
            </span>
          </span>
        )}
      </button>

      <div
        className={`pointer-events-none absolute bottom-full left-0 z-40 mb-2 w-[252px] origin-bottom-left rounded-2xl border border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-layer-1)] p-4 transition-all duration-200 ${
          open
            ? "scale-100 opacity-100 translate-y-0"
            : "scale-95 opacity-0 translate-y-1"
        }`}
        role="status"
        style={{ boxShadow: `0 18px 48px -18px rgba(${rgb},0.5)` }}
      >
        <div className="flex items-center gap-3">
          <svg
            aria-hidden="true"
            className="shrink-0"
            height="50"
            viewBox="0 0 54 54"
            width="50"
          >
            <defs>
              <radialGradient cx="35%" cy="30%" id={`orb-${gid}`} r="75%">
                <stop offset="0%" stopColor="#fff" stopOpacity="0.95" />
                <stop offset="45%" stopColor={tone} stopOpacity="0.55" />
                <stop offset="100%" stopColor={tone} stopOpacity="0.9" />
              </radialGradient>
            </defs>
            <circle cx="27" cy="27" fill={`url(#orb-${gid})`} r="22" />
            <ellipse
              cx="20"
              cy="17"
              fill="#fff"
              opacity="0.55"
              rx="8"
              ry="4.5"
              transform="rotate(-25 20 17)"
            />
          </svg>
          <div className="min-w-0">
            <div className="text-[10px] uppercase tracking-wider font-semibold text-[var(--dsw-alias-label-tertiary)]">
              {power.resourceLabel}
            </div>
            <div className="text-[18px] font-semibold leading-tight tabular-nums text-[var(--dsw-alias-label-primary)]">
              {Math.round(usable).toLocaleString(localeTag)}
            </div>
            <div className="text-[10.5px] text-[var(--dsw-alias-label-tertiary)]">
              {language === "en"
                ? `of ${Math.round(power.walletCap).toLocaleString(localeTag)} max`
                : language === "es"
                  ? `de ${Math.round(power.walletCap).toLocaleString(localeTag)} máx`
                  : `sur ${Math.round(power.walletCap).toLocaleString(localeTag)} max`}
            </div>
          </div>
        </div>

        <p className="mt-2.5 text-[10.5px] leading-snug text-[var(--dsw-alias-label-secondary)] border-t border-[var(--dsw-alias-border-l1)]/60 pt-2">
          {language === "en"
            ? `Simple ${costs.mission_simple} · Squad ${costs.mission_squad} · Image ${costs.image_generation} — refunded on failure.`
            : language === "es"
              ? `Simple ${costs.mission_simple} · Escuadrón ${costs.mission_squad} · Imagen ${costs.image_generation} — reembolso si falla.`
              : `Simple ${costs.mission_simple} · Escouade ${costs.mission_squad} · Image ${costs.image_generation} — remboursé si échec.`}
        </p>

        {typeof power.freeGenerationsRemaining === "number" &&
          typeof power.freeGenerationsLimit === "number" && (
            <p className="mt-1.5 text-[10.5px] text-[var(--dsw-alias-label-tertiary)]">
              {language === "en"
                ? `Free beta runs left: ${power.freeGenerationsRemaining} / ${power.freeGenerationsLimit}`
                : language === "es"
                  ? `Generaciones beta restantes: ${power.freeGenerationsRemaining} / ${power.freeGenerationsLimit}`
                  : `Générations bêta restantes : ${power.freeGenerationsRemaining} / ${power.freeGenerationsLimit}`}
            </p>
          )}

        {power.blockedReason === "free_quota_exceeded" ? (
          <p className="mt-1.5 text-[11px] font-medium leading-snug text-rose-400">
            {language === "en"
              ? "Free beta quota reached. Server limit blocks new runs."
              : language === "es"
                ? "Cuota beta gratuita agotada. El servidor bloquea nuevas ejecuciones."
                : "Quota bêta épuisé : le serveur bloque les prochaines exécutions."}
          </p>
        ) : level !== "ok" ? (
          <p className="mt-1.5 text-[11px] leading-snug text-[var(--dsw-alias-label-secondary)]">
            {level === "critical"
              ? language === "en"
                ? "Balance almost depleted."
                : language === "es"
                  ? "Saldo casi agotado."
                  : "Réserve presque épuisée."
              : language === "en"
                ? "Low balance."
                : language === "es"
                  ? "Nivel bajo."
                  : "Niveau bas."}
          </p>
        ) : null}
      </div>
    </div>
  );
};

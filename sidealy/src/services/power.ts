import { getBearerToken } from "./firebase";
import { voiesCatalog } from "./voies-catalog";

export type PowerStatus = {
  actionCosts?: {
    image_generation: number;
    mission_simple: number;
    mission_squad: number;
  };
  balance: number;
  blockedReason?: "depleted" | "free_quota_exceeded" | "insufficient" | null;
  canExecute: boolean;
  effectiveBalance?: number;
  freeGenerationsLimit?: number | null;
  freeGenerationsRemaining?: number | null;
  monthlyAllocation?: number | null;
  periodKey: string;
  plan: string;
  resourceLabel: string;
  walletCap: number;
  way: string;
};

export type PowerResult =
  | { state: "ok"; power: PowerStatus }
  | { state: "signed-out" }
  | { state: "unavailable" };

const DEFAULT_ACTION_COSTS = {
  image_generation: 3,
  mission_simple: 10,
  mission_squad: 50,
} as const;

const WAY_LABELS: Record<string, string> = {
  hunter: "Nen",
  mage: "Mana",
  ninja: "Chakra",
  professional: "Énergie",
};

/**
 * Fallback cache when the Power backend is temporarily unreachable.
 * Never authorizes execution (`canExecute: false`).
 */
function getFallbackPower(): PowerResult {
  try {
    const cached = localStorage.getItem("idealy_power_cache");
    if (cached) {
      const parsed = JSON.parse(cached) as Partial<PowerStatus>;
      if (
        parsed &&
        typeof parsed.balance === "number" &&
        typeof parsed.walletCap === "number" &&
        parsed.walletCap > 0
      ) {
        const balance = parsed.balance;
        return {
          power: {
            actionCosts: parsed.actionCosts ?? { ...DEFAULT_ACTION_COSTS },
            balance,
            blockedReason: parsed.blockedReason ?? null,
            canExecute: false,
            effectiveBalance:
              typeof parsed.effectiveBalance === "number"
                ? parsed.effectiveBalance
                : balance,
            freeGenerationsLimit: parsed.freeGenerationsLimit ?? null,
            freeGenerationsRemaining: parsed.freeGenerationsRemaining ?? null,
            monthlyAllocation: parsed.monthlyAllocation ?? null,
            periodKey: parsed.periodKey ?? "",
            plan: parsed.plan ?? "free",
            resourceLabel: parsed.resourceLabel ?? "Mana",
            walletCap: parsed.walletCap,
            way: parsed.way ?? "mage",
          },
          state: "ok",
        };
      }
    }
  } catch {
    // ignore storage parse failure
  }

  return { state: "unavailable" };
}

export async function fetchPower(signal?: AbortSignal): Promise<PowerResult> {
  try {
    const bearer = await getBearerToken();
    const headers: Record<string, string> = { Accept: "application/json" };
    if (bearer) {
      headers["Authorization"] = `Bearer ${bearer}`;
    }

    const [response, quotaResponse] = await Promise.all([
      fetch("/api/idealy/power", {
        cache: "no-store",
        credentials: "include",
        headers,
        signal,
      }),
      fetch("/api/idealy/quota", {
        cache: "no-store",
        credentials: "include",
        headers,
        signal,
      }).catch(() => null),
    ]);

    if (response.status === 401) {
      return { state: "signed-out" };
    }
    if (!response.ok) {
      return getFallbackPower();
    }

    const data = (await response.json()) as Record<string, unknown>;
    const balance = Number(data.balance);
    const walletCap = Number(data.walletCap);
    if (
      !Number.isFinite(balance) ||
      !Number.isFinite(walletCap) ||
      walletCap <= 0
    ) {
      return getFallbackPower();
    }

    let freeGenerationsRemaining: number | null = null;
    let freeGenerationsLimit: number | null = null;
    let quotaAllowed: boolean | null = null;
    if (quotaResponse?.ok) {
      const quotaPayload = (await quotaResponse.json().catch(() => null)) as {
        allowed?: unknown;
        limit?: unknown;
        remaining?: unknown;
      } | null;
      if (
        quotaPayload &&
        typeof quotaPayload.remaining === "number" &&
        Number.isFinite(quotaPayload.remaining) &&
        typeof quotaPayload.limit === "number" &&
        Number.isFinite(quotaPayload.limit)
      ) {
        freeGenerationsRemaining = Math.max(0, quotaPayload.remaining);
        freeGenerationsLimit = Math.max(1, quotaPayload.limit);
        quotaAllowed =
          quotaPayload.allowed === true && freeGenerationsRemaining > 0;
      }
    }

    const rawCosts = data.actionCosts as
      | Partial<PowerStatus["actionCosts"]>
      | undefined;
    const actionCosts = {
      image_generation:
        typeof rawCosts?.image_generation === "number"
          ? rawCosts.image_generation
          : DEFAULT_ACTION_COSTS.image_generation,
      mission_simple:
        typeof rawCosts?.mission_simple === "number"
          ? rawCosts.mission_simple
          : DEFAULT_ACTION_COSTS.mission_simple,
      mission_squad:
        typeof rawCosts?.mission_squad === "number"
          ? rawCosts.mission_squad
          : DEFAULT_ACTION_COSTS.mission_squad,
    };

    const planPolicy = data.planPolicy as
      | { monthlyAllocation?: unknown }
      | undefined;
    const monthlyAllocation =
      typeof planPolicy?.monthlyAllocation === "number" &&
      Number.isFinite(planPolicy.monthlyAllocation)
        ? planPolicy.monthlyAllocation
        : null;

    const way = typeof data.way === "string" ? data.way : "mage";
    const plan = typeof data.plan === "string" ? data.plan : "free";
    const label =
      (typeof data.resourceLabel === "string" && data.resourceLabel) ||
      voiesCatalog[way]?.resourceLabel ||
      WAY_LABELS[way] ||
      "Mana";

    const freeQuotaBlocked =
      plan === "free" &&
      quotaAllowed === false &&
      freeGenerationsRemaining === 0;
    const belowMinimumExecutable =
      balance < actionCosts.mission_simple &&
      balance < actionCosts.image_generation;
    const canExecute = data.canExecute === true && !freeQuotaBlocked;
    const blockedReason: PowerStatus["blockedReason"] = freeQuotaBlocked
      ? "free_quota_exceeded"
      : balance <= 0
        ? "depleted"
        : belowMinimumExecutable || !canExecute
          ? "insufficient"
          : null;
    // Never advertise usable Mana/Power if the server quota blocks the next run.
    const effectiveBalance = freeQuotaBlocked ? 0 : balance;

    const power: PowerStatus = {
      actionCosts,
      balance,
      blockedReason,
      canExecute,
      effectiveBalance,
      freeGenerationsLimit,
      freeGenerationsRemaining,
      monthlyAllocation,
      periodKey:
        typeof data.lastMonthlyAllocationAt === "string"
          ? data.lastMonthlyAllocationAt
          : "",
      plan,
      resourceLabel: label,
      walletCap,
      way,
    };

    try {
      localStorage.setItem("idealy_power_cache", JSON.stringify(power));
    } catch {
      // ignore
    }

    return {
      power,
      state: "ok",
    };
  } catch {
    return getFallbackPower();
  }
}

export type PowerLevel = "ok" | "low" | "critical";

export function powerLevel(p: PowerStatus): PowerLevel {
  const usable = p.effectiveBalance ?? p.balance;
  if (p.blockedReason === "free_quota_exceeded" || usable <= 0) {
    return "critical";
  }
  const ratio = usable / p.walletCap;
  if (ratio <= 0.05) {
    return "critical";
  }
  if (ratio <= 0.2) {
    return "low";
  }
  return "ok";
}

/** Teinte ("r,g,b") et ton de voix par voie, partagés par la pastille et les alertes. */
export const WAY_TONE: Record<
  string,
  { rgb: string; low: string; critical: string; depleted: string }
> = {
  hunter: {
    critical: "Votre Nen est presque épuisé.",
    depleted: "Votre Nen est épuisé.",
    low: "Votre Nen se raréfie.",
    rgb: "20,184,166",
  },
  mage: {
    critical: "Votre Mana est presque épuisé.",
    depleted: "Votre Mana est épuisé.",
    low: "Votre Mana faiblit.",
    rgb: "139,92,246",
  },
  ninja: {
    critical: "Votre Chakra est presque épuisé.",
    depleted: "Votre Chakra est épuisé.",
    low: "Votre Chakra s’amenuise.",
    rgb: "249,115,22",
  },
  professional: {
    critical: "Votre Énergie est presque épuisée.",
    depleted: "Votre Énergie est épuisée.",
    low: "Votre Énergie baisse.",
    rgb: "217,70,239",
  },
};
export const toneFor = (way: string) => WAY_TONE[way] ?? WAY_TONE.mage;

export type PowerLevelEx = "ok" | "low" | "critical" | "depleted";
export function powerLevelEx(p: PowerStatus): PowerLevelEx {
  const usable = p.effectiveBalance ?? p.balance;
  if (usable <= 0 || p.blockedReason === "free_quota_exceeded") {
    return "depleted";
  }
  return powerLevel(p);
}

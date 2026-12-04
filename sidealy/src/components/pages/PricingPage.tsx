import { ArrowLeft, Check, LoaderCircle, Sparkles } from "lucide-react";
import type React from "react";
import { useState } from "react";
import { PRICING_DISPLAY } from "../../../../config/pricing-display";
import {
  powerActionCosts,
  powerPlanPolicy,
} from "../../../../lib/idealy/power-policy";
import { useApp } from "../../context/AppContext";

const COPY = {
  en: {
    annual: "Annual",
    annualBilling: "That's {total} billed yearly",
    back: "Back to workspace",
    badge: "Beta & transparent plans",
    betaNotice:
      "Public Beta active: paid Stripe subscriptions are currently paused. Every account starts with 200 monthly Power Points (250 cap) enforced server-side. Costs per operation: Simple mission ({simple}), Squad ({squad}), Image ({image}) — failed runs are automatically refunded.",
    billingLabel: "Billing cycle",
    continueFree: "Continue for free",
    customQuote: "On quote",
    customSubtitle: "Tailored billing and governance",
    footerLine1: "Prices in EUR. Subscriptions apply once checkout opens.",
    footerLine2:
      "Monthly Power Points renew automatically up to each plan's wallet cap.",
    freeNote: "Free access, no card required",
    monthly: "Monthly",
    monthlyBilling: "Monthly billing",
    perMonth: "/ month",
    perMonthFree: "free",
    plans: {
      business: {
        cta: "Choose {name}",
        desc: "For teams driving multiple applications in parallel.",
        features: [
          "{points} {resource} / month (cap {cap})",
          "Up to 20 active missions and 1,000 files",
          "Parallel multi-project orchestration",
          "OAuth connectors and cloud integrations",
          "Closed-loop Reviewer verification",
        ],
      },
      enterprise: {
        cta: "Contact support",
        desc: "Custom quotas, governance, and dedicated engineering support.",
        features: [
          "Tailored monthly Power capacity",
          "Organization-wide security & controls",
          "Priority model access",
          "Multi-cloud deployment support",
          "Dedicated onboarding & SLA",
        ],
      },
      free: {
        cta: "Continue for free",
        desc: "Explore Idealy and launch your first projects.",
        features: [
          "{points} {resource} / month (cap {cap})",
          "Access to all 4 Ways & multi-agent studio",
          "Up to 3 projects and 1 active mission",
          "Live WebContainer preview and ZIP export",
          "Up to 50 files per mission",
        ],
      },
      pro: {
        cta: "Choose {name}",
        desc: "Build real multi-file apps regularly with full control.",
        features: [
          "{points} {resource} / month (cap {cap})",
          "Unlimited projects and repositories",
          "Up to 5 active missions and 300 files per mission",
          "GitHub OAuth integration & branch sync",
          "Priority execution & support",
        ],
      },
    },
    recommended: "Recommended",
    saveTwoMonths: "2 months free",
    subtitle:
      "Every tier runs the full Idealy engine. Your plan sets your monthly {resource} capacity and workspace limits.",
    title: "Choose your capacity tier.",
    unavailableCheckout: "Paid upgrades are paused during the public beta.",
  },
  es: {
    annual: "Anual",
    annualBilling: "Equivale a {total} facturados anualmente",
    back: "Volver al espacio",
    badge: "Beta y planes transparentes",
    betaNotice:
      "Beta pública activa: las suscripciones de pago están en pausa. Cada cuenta comienza con 200 Power Points mensuales (límite 250) verificados por el servidor. Coste por operación: Misión simple ({simple}), Escuadrón ({squad}), Imagen ({image}) — las operaciones fallidas se reembolsan automáticamente.",
    billingLabel: "Frecuencia de facturación",
    continueFree: "Continuar gratis",
    customQuote: "A medida",
    customSubtitle: "Facturación y gobernanza personalizadas",
    footerLine1:
      "Precios en EUR. Las suscripciones se activarán al abrir el pago.",
    footerLine2:
      "Los Power Points mensuales se renuevan automáticamente hasta el tope de la cartera.",
    freeNote: "Sin coste ni tarjeta bancaria",
    monthly: "Mensual",
    monthlyBilling: "Facturación mensual",
    perMonth: "/ mes",
    perMonthFree: "gratis",
    plans: {
      business: {
        cta: "Pasar a {name}",
        desc: "Para equipos que dirigen varias aplicaciones en paralelo.",
        features: [
          "{points} {resource} / mes (tope {cap})",
          "Hasta 20 misiones activas y 1 000 archivos",
          "Orquestación multiproyecto paralela",
          "Conectores OAuth e integraciones cloud",
          "Verificación Reviewer en bucle cerrado",
        ],
      },
      enterprise: {
        cta: "Contactar con soporte",
        desc: "Cuotas personalizadas, gobernanza y acompañamiento dedicado.",
        features: [
          "Capacidad mensual de Power a medida",
          "Controles de seguridad para organización",
          "Acceso prioritario a modelos de IA",
          "Soporte de despliegue multicloud",
          "Acompañamiento dedicado y SLA",
        ],
      },
      free: {
        cta: "Continuar gratis",
        desc: "Para explorar Idealy y lanzar tus primeros proyectos.",
        features: [
          "{points} {resource} / mes (tope {cap})",
          "Acceso a las 4 Vías y al estudio multiagente",
          "Hasta 3 proyectos y 1 misión activa",
          "Vista previa en tiempo real y exportación ZIP",
          "Hasta 50 archivos por misión",
        ],
      },
      pro: {
        cta: "Pasar a {name}",
        desc: "Para construir aplicaciones reales con regularidad y control.",
        features: [
          "{points} {resource} / mes (tope {cap})",
          "Proyectos y repositorios ilimitados",
          "Hasta 5 misiones activas y 300 archivos por misión",
          "Integración GitHub OAuth y sincronización",
          "Modelos avanzados y soporte prioritario",
        ],
      },
    },
    recommended: "Recomendado",
    saveTwoMonths: "2 meses gratis",
    subtitle:
      "Cada plan incluye todo el motor Idealy. Tu nivel define la capacidad mensual de {resource} y los límites del espacio.",
    title: "Elige tu nivel de capacidad.",
    unavailableCheckout:
      "Las suscripciones de pago están en pausa durante la beta pública.",
  },
  fr: {
    annual: "Annuel",
    annualBilling: "Soit {total} facturés par an",
    back: "Retour au workspace",
    badge: "Bêta & Formules transparentes",
    betaNotice:
      "Bêta publique active : les abonnements payants sont temporairement en pause. Chaque compte dispose de 200 Power Points mensuels (plafond 250) appliqués côté serveur. Coût réel : Mission simple ({simple}), Escouade ({squad}), Image ({image}) — tout échec est remboursé.",
    billingLabel: "Fréquence de facturation",
    continueFree: "Continuer gratuitement",
    customQuote: "Sur devis",
    customSubtitle: "Tarification & gouvernance sur mesure",
    footerLine1:
      "Tarifs affichés en EUR. Paiement sécurisé Stripe dès l'ouverture.",
    footerLine2:
      "Les quotas mensuels se rechargent automatiquement dans la limite du plafond.",
    freeNote: "Sans frais et sans engagement",
    monthly: "Mensuel",
    monthlyBilling: "Facturation mensuelle",
    perMonth: "/ mois",
    perMonthFree: "gratuit",
    plans: {
      business: {
        cta: "Passer à {name}",
        desc: "Pour les équipes qui pilotent plusieurs applications en parallèle.",
        features: [
          "{points} {resource} / mois (plafond {cap})",
          "Jusqu'à 20 missions actives et 1 000 fichiers",
          "Orchestration multi-projets en parallèle",
          "Connecteurs OAuth et intégrations cloud",
          "Auto-correction Reviewer en boucle fermée",
        ],
      },
      enterprise: {
        cta: "Contacter le support",
        desc: "Quotas personnalisés, gouvernance et accompagnement dédié.",
        features: [
          "Capacité Power mensuelle sur mesure",
          "Sécurité et gouvernance d'organisation",
          "Accès prioritaire aux modèles d'IA",
          "Accompagnement déploiements multi-cloud",
          "Support dédié & SLA personnalisé",
        ],
      },
      free: {
        cta: "Continuer gratuitement",
        desc: "Pour explorer Idealy et lancer vos premiers projets.",
        features: [
          "{points} {resource} / mois (plafond {cap})",
          "Accès aux 4 Voies et au studio multi-agents",
          "Jusqu'à 3 projets et 1 mission active",
          "Workspace, aperçu WebContainer et export ZIP",
          "Jusqu'à 50 fichiers par mission",
        ],
      },
      pro: {
        cta: "Passer à {name}",
        desc: "Pour construire des applications réelles avec régularité et contrôle.",
        features: [
          "{points} {resource} / mois (plafond {cap})",
          "Projets et dépôts illimités",
          "Jusqu'à 5 missions actives et 300 fichiers par mission",
          "Intégration GitHub OAuth & sync de branches",
          "Modèles avancés et support prioritaire",
        ],
      },
    },
    recommended: "Recommandé",
    saveTwoMonths: "2 mois offerts",
    subtitle:
      "Chaque formule inclut l'intégralité du moteur Idealy. Votre palier définit votre capacité mensuelle de {resource} exécutable.",
    title: "Choisissez votre niveau de puissance.",
    unavailableCheckout:
      "Le passage aux formules payantes est temporairement en pause pendant la bêta publique.",
  },
} as const;

export const PricingPage: React.FC = () => {
  const { setActivePage, userWay, language } = useApp();
  const [pending, setPending] = useState("");
  const [yearly, setYearly] = useState(true);
  const [error, setError] = useState("");
  const locale: "fr" | "en" | "es" =
    language === "en" || language === "es" ? language : "fr";
  const copy = COPY[locale];
  const numberLocale =
    locale === "en" ? "en-US" : locale === "es" ? "es-ES" : "fr-FR";
  const euro = (n: number) =>
    n === 0
      ? "0 €"
      : `${n.toLocaleString(numberLocale, {
          minimumFractionDigits: n % 1 ? 2 : 0,
        })} €`;
  const fmt = (template: string, vars: Record<string, string | number>) =>
    template.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));

  const wayDetailsByWay = {
    hunter: {
      chunin: "Hunter Licencié",
      jonin: "Double Star",
      kage: "Enterprise",
      resource: "Nen",
      rgb: "20,184,166",
      starter: "Candidat",
    },
    mage: {
      chunin: "Mage",
      jonin: "Archimage",
      kage: "Enterprise",
      resource: "Mana",
      rgb: "139,92,246",
      starter: "Apprenti",
    },
    ninja: {
      chunin: "Chunin",
      jonin: "Jonin",
      kage: "Enterprise",
      resource: "Chakra",
      rgb: "249,115,22",
      starter: "Genin",
    },
    professional: {
      chunin: "Pro",
      jonin: "Team",
      kage: "Enterprise",
      resource:
        locale === "en" ? "Energy" : locale === "es" ? "Energía" : "Énergie",
      rgb: "37,99,235",
      starter: "Starter",
    },
  };
  const wayDetails = userWay
    ? wayDetailsByWay[userWay]
    : {
        chunin: "Pro",
        jonin: "Business",
        kage: "Enterprise",
        resource: "Power Points",
        rgb: "139,92,246",
        starter: "Discovery",
      };

  const plans = [
    {
      description: copy.plans.free.desc,
      features: copy.plans.free.features.map((f) =>
        fmt(f, {
          cap: powerPlanPolicy.free.walletCap.toLocaleString(numberLocale),
          points:
            powerPlanPolicy.free.monthlyAllocation.toLocaleString(numberLocale),
          resource: wayDetails.resource,
        })
      ),
      id: "free" as const,
      monthly: PRICING_DISPLAY.free.monthlyEur,
      name: wayDetails.starter,
      rgb: "45,212,191",
      yearly: 0,
      yearlyTotal: PRICING_DISPLAY.free.annualEur,
    },
    {
      description: copy.plans.pro.desc,
      features: copy.plans.pro.features.map((f) =>
        fmt(f, {
          cap: powerPlanPolicy.pro.walletCap.toLocaleString(numberLocale),
          points:
            powerPlanPolicy.pro.monthlyAllocation.toLocaleString(numberLocale),
          resource: wayDetails.resource,
        })
      ),
      highlighted: true,
      id: "pro" as const,
      monthly: PRICING_DISPLAY.pro.monthlyEur,
      name: wayDetails.chunin,
      rgb: wayDetails.rgb,
      yearly: Number((PRICING_DISPLAY.pro.annualEur / 12).toFixed(2)),
      yearlyTotal: PRICING_DISPLAY.pro.annualEur,
    },
    {
      description: copy.plans.business.desc,
      features: copy.plans.business.features.map((f) =>
        fmt(f, {
          cap: powerPlanPolicy.business.walletCap.toLocaleString(numberLocale),
          points:
            powerPlanPolicy.business.monthlyAllocation.toLocaleString(
              numberLocale
            ),
          resource: wayDetails.resource,
        })
      ),
      id: "business" as const,
      monthly: PRICING_DISPLAY.business.monthlyEur,
      name: wayDetails.jonin,
      rgb: "217,70,239",
      yearly: Number((PRICING_DISPLAY.business.annualEur / 12).toFixed(2)),
      yearlyTotal: PRICING_DISPLAY.business.annualEur,
    },
    {
      description: copy.plans.enterprise.desc,
      features: [...copy.plans.enterprise.features],
      id: "enterprise" as const,
      monthly: null,
      name: wayDetails.kage,
      rgb: "245,158,11",
      yearly: null,
      yearlyTotal: null,
    },
  ] as const;

  const choosePlan = async (planId: string) => {
    if (planId === "free") {
      setActivePage("chat");
      return;
    }
    if (planId === "enterprise") {
      setActivePage("support");
      return;
    }
    setPending(planId);
    setError("");
    try {
      const response = await fetch("/api/idealy/billing/checkout", {
        body: JSON.stringify({
          billingCycle: yearly ? "yearly" : "monthly",
          planId,
        }),
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });
      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
        url?: string;
      };
      if (!response.ok || !payload.url) {
        throw new Error(payload.error || copy.unavailableCheckout);
      }
      window.location.assign(payload.url);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : copy.unavailableCheckout
      );
    } finally {
      setPending("");
    }
  };

  return (
    <div className="relative min-h-screen w-full bg-[#08070d] text-zinc-100 flex flex-col overflow-y-auto selection:bg-teal-500/20 antialiased font-sans">
      <div className="sticky top-4 left-4 z-50 flex items-center justify-between px-5 py-2 pointer-events-none">
        <button
          aria-label={copy.back}
          className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-white/[0.12] bg-[#12131a]/80 backdrop-blur-md px-3.5 py-1.5 text-xs font-medium text-zinc-300 hover:text-white hover:bg-white/[0.1] transition-all shadow-md active:scale-95"
          onClick={() => setActivePage("chat")}
          type="button"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{copy.back}</span>
        </button>
      </div>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 left-1/2 -z-10 h-[500px] w-[900px] -translate-x-1/2 opacity-60"
        style={{
          background: `radial-gradient(50% 50% at 50% 50%, rgba(${wayDetails.rgb},0.15), transparent 70%)`,
          filter: "blur(50px)",
        }}
      />

      <main className="relative flex-1 max-w-6xl w-full mx-auto px-4 md:px-8 pt-4 pb-16">
        <header className="mx-auto max-w-2xl text-center space-y-3">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-white/[0.05] border border-white/[0.08] text-zinc-300">
            <Sparkles className="w-3 h-3 text-teal-400" />
            <span>{copy.badge}</span>
          </span>
          <h1 className="text-3xl sm:text-4xl md:text-[2.75rem] font-bold tracking-tight text-white leading-tight">
            {copy.title}
          </h1>
          <p className="text-sm md:text-base text-zinc-400 max-w-xl mx-auto">
            {fmt(copy.subtitle, { resource: wayDetails.resource })}
          </p>
          <p className="mx-auto max-w-2xl rounded-2xl border border-teal-500/20 bg-teal-500/[0.07] px-4 py-2.5 text-xs leading-relaxed text-teal-100/90">
            {fmt(copy.betaNotice, {
              image: powerActionCosts.image_generation,
              simple: powerActionCosts.mission_simple,
              squad: powerActionCosts.mission_squad,
            })}
          </p>

          <div className="pt-3 flex justify-center">
            <div
              aria-label={copy.billingLabel}
              className="inline-flex rounded-full border border-white/[0.08] bg-white/[0.04] p-1 text-xs font-medium backdrop-blur-md"
              role="group"
            >
              <button
                aria-pressed={!yearly}
                className={`rounded-full px-4 py-1.5 transition-all duration-150 ${
                  yearly
                    ? "text-zinc-400 hover:text-white"
                    : "bg-white text-black font-semibold shadow-sm"
                }`}
                onClick={() => setYearly(false)}
                type="button"
              >
                {copy.monthly}
              </button>
              <button
                aria-pressed={yearly}
                className={`rounded-full px-4 py-1.5 transition-all duration-150 flex items-center gap-1.5 ${
                  yearly
                    ? "bg-white text-black font-semibold shadow-sm"
                    : "text-zinc-400 hover:text-white"
                }`}
                onClick={() => setYearly(true)}
                type="button"
              >
                <span>{copy.annual}</span>
                <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-teal-500/20 text-teal-300 font-bold">
                  {copy.saveTwoMonths}
                </span>
              </button>
            </div>
          </div>
        </header>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4 items-stretch">
          {plans.map((plan) => {
            const highlighted = "highlighted" in plan && plan.highlighted;
            const price = yearly ? plan.yearly : plan.monthly;
            return (
              <article
                className={`relative flex flex-col rounded-2xl border p-6 transition-all duration-300 hover:-translate-y-1 ${
                  highlighted
                    ? "border-white/[0.2] bg-[#12131d] shadow-2xl ring-1 ring-white/[0.15]"
                    : "border-white/[0.08] bg-[#0c0d13]/80"
                }`}
                key={plan.id}
                style={{
                  background: `radial-gradient(110% 70% at 0% 0%, rgba(${plan.rgb},${
                    highlighted ? 0.16 : 0.05
                  }), transparent 65%), #0d0e14`,
                  boxShadow: highlighted
                    ? `0 20px 50px -20px rgba(${plan.rgb},0.35)`
                    : undefined,
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xl font-bold text-white">{plan.name}</h2>
                  {highlighted && (
                    <span
                      className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider"
                      style={{
                        background: `rgba(${plan.rgb},0.2)`,
                        color: `rgb(${plan.rgb})`,
                      }}
                    >
                      {copy.recommended}
                    </span>
                  )}
                </div>

                <div className="mt-6 flex items-baseline gap-1.5">
                  <span className="text-3xl font-extrabold tracking-tight text-white">
                    {price === null ? copy.customQuote : euro(price)}
                  </span>
                  {price !== null && (
                    <span className="text-xs text-zinc-400">
                      {plan.id === "free" ? copy.perMonthFree : copy.perMonth}
                    </span>
                  )}
                </div>

                <p className="mt-1 min-h-[30px] text-[11px] leading-4 text-zinc-500">
                  {plan.id === "enterprise"
                    ? copy.customSubtitle
                    : plan.id !== "free" && yearly && plan.yearlyTotal !== null
                      ? fmt(copy.annualBilling, {
                          total: euro(plan.yearlyTotal),
                        })
                      : plan.id === "free"
                        ? copy.freeNote
                        : copy.monthlyBilling}
                </p>

                <p className="mt-4 min-h-[44px] text-xs md:text-[13px] leading-snug text-zinc-300">
                  {plan.description}
                </p>

                <ul className="mt-6 flex-1 space-y-3 border-t border-white/[0.08] pt-6">
                  {plan.features.map((feature) => (
                    <li
                      className="flex items-start gap-2.5 text-xs md:text-sm text-zinc-300"
                      key={feature}
                    >
                      <Check
                        aria-hidden="true"
                        className="h-4 w-4 shrink-0 mt-0.5"
                        style={{ color: `rgb(${plan.rgb})` }}
                      />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>

                <button
                  className={`mt-8 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl text-xs md:text-sm font-semibold transition-all duration-150 active:scale-[0.98] ${
                    highlighted
                      ? "bg-white text-black hover:bg-zinc-200 shadow-md"
                      : "border border-white/[0.12] bg-white/[0.04] text-white hover:bg-white/[0.08]"
                  }`}
                  disabled={Boolean(pending)}
                  onClick={() => void choosePlan(plan.id)}
                  type="button"
                >
                  {pending === plan.id && (
                    <LoaderCircle
                      aria-hidden="true"
                      className="h-4 w-4 animate-spin"
                    />
                  )}
                  {plan.id === "free"
                    ? copy.continueFree
                    : plan.id === "enterprise"
                      ? copy.plans.enterprise.cta
                      : fmt(copy.plans[plan.id].cta, { name: plan.name })}
                </button>
              </article>
            );
          })}
        </div>

        {error && (
          <p
            aria-live="polite"
            className="mt-6 rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-center text-xs md:text-sm text-amber-400 max-w-md mx-auto"
          >
            {error}
          </p>
        )}

        <div className="mt-14 text-center text-xs text-zinc-500 space-y-1">
          <p>{copy.footerLine1}</p>
          <p>{copy.footerLine2}</p>
        </div>
      </main>
    </div>
  );
};

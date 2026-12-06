"use client";

import {
  ArrowLeft,
  ChevronDown,
  HelpCircle,
  MessageCircleQuestion,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { IdealyLogo } from "@/components/branding/idealy-logo";
import { useTranslation } from "@/lib/i18n/provider";

type FaqItem = {
  category: string;
  question: string;
  answer: string;
};

const FAQ_COPY: Record<
  "fr" | "en" | "es",
  {
    back: string;
    cta: string;
    subtitle: string;
    tag: string;
    title: string;
    items: FaqItem[];
  }
> = {
  fr: {
    back: "Retour à l’accueil",
    cta: "Lancer le studio",
    subtitle:
      "Des réponses directes sur les Voies, les Power Points, la génération d’images/code… et quelques questions cash qu’on nous pose vraiment.",
    tag: "Questions fréquentes & cash",
    title: "Tout ce que vous vouliez savoir sur Idealy.",
    items: [
      {
        category: "Voies & Tarifs",
        question:
          "Pourquoi les noms des plans changent selon ma Voie (Genin, Mage, Hunter, Pro) ?",
        answer:
          "Sur Idealy, votre Voie définit votre identité de création et la ressource associée : Chakra (Ninja), Mana (Mage), Nen (Hunter) ou Énergie (Pro). Les paliers et quotas restent identiques côté serveur ($0, $19/mois, $49/mois et Sur devis pour Enterprise), mais l’expérience parle votre langage.",
      },
      {
        category: "Power Points",
        question:
          "Comment le Power est-il géré pendant une mission, et que se passe-t-il si elle échoue ?",
        answer:
          "Le moteur Power vérifie le solde et réserve les ressources nécessaires avant l’exécution. La réservation est ensuite régularisée côté serveur selon le résultat de la mission. Le solde et son évolution restent consultables dans le Studio.",
      },
      {
        category: "Code & Création",
        question:
          "Est-ce que Idealy me génère une vraie app ou juste une page qui répète mon prompt ?",
        answer:
          "Chaque mission passe par un pipeline strict qui rejette les pages squelettes ou les répétitions de prompt. Les agents écrivent de vrais composants React/TypeScript ou HTML complets, puis un vérificateur valide les fichiers avant de lancer l’aperçu interactif et l’export ZIP.",
      },
      {
        category: "Médias & IA",
        question:
          "Quand je demande une image, pourquoi certains outils dessinent du SVG moche à la place ?",
        answer:
          "Plus chez nous : Idealy déclenche Gemini Native Image en priorité (avec Fal.ai en secours) pour produire de vraies images haute résolution, ou Pexels pour les photos libres de droits. Le SVG n’est produit que lorsque vous demandez explicitement du vectoriel.",
      },
      {
        category: "Questions décalées",
        question:
          "Est-ce que mes agents prennent la grosse tête ou se battent entre eux ?",
        answer:
          "Plus maintenant : un seul agent Lead vous suit en continu dans la conversation. L’escouade complète de 2 à 4 spécialistes n’est appelée que pour les gros projets qui le méritent, jamais à chaque virgule.",
      },
      {
        category: "Questions décalées",
        question:
          "L’IA a-t-elle besoin de dormir si je code à 3 h du matin sous caféine ?",
        answer:
          "Zéro sommeil requis. Les voix Google Gemini Live (Puck, Kore, Fenrir, Charon) et la dictée Groq Whisper restent opérationnelles 24 h/24 sans ton robotique de navigateur.",
      },
      {
        category: "Enterprise",
        question: "Comment demander l’offre Entreprise « Sur devis » ?",
        answer:
          "Rendez-vous dans Paramètres > Facturation ou créez votre compte gratuit puis contactez le support directement depuis le Studio pour dimensionner vos quotas, connecteurs privés et SLA.",
      },
    ],
  },
  en: {
    back: "Back to welcome",
    cta: "Open Studio",
    subtitle:
      "Honest answers about Ways, Power Points, USD billing, real images, live previews — plus a few blunt questions people actually ask.",
    tag: "Normal & candid FAQ",
    title: "Everything you wanted to ask about Idealy.",
    items: [
      {
        category: "Ways & Pricing",
        question:
          "Why do plan names change when I click Ninja, Mage, Hunter, or Pro?",
        answer:
          "Your Way tunes Idealy’s agent crew and energy vocabulary (Chakra, Mana, Nen, or Energy). Server quotas and USD prices ($0, $19/mo, $49/mo, and Enterprise custom quote) stay unified, while tier names and colors match the Way you follow.",
      },
      {
        category: "Power Points",
        question:
          "How is Power handled during a build, and what happens if a run fails?",
        answer:
          "The Power engine checks the available balance and reserves resources before execution. The reservation is then reconciled server-side according to the mission result. You can review your balance and its changes in Studio.",
      },
      {
        category: "Code & Builds",
        question:
          "Will Idealy build a real application instead of echoing my prompt onto a blank page?",
        answer:
          "Yes. Scaffold stubs and raw-prompt echo screens are rejected by validation. Agents write full interactive UI/logic files streamed directly into Code, verifiable in WebContainer or exportable as ZIP.",
      },
      {
        category: "Media & Voice",
        question:
          "Do you generate real AI images and real voices, or fake SVGs and robotic browser speech?",
        answer:
          "Real Gemini Native Image comes first (with Fal.ai Flux backup) plus Pexels photography — SVG is generated only when explicitly requested. Live Voice uses gemini-4-live with Google Puck, Kore, Fenrir, and Charon voices and Groq Whisper dictation.",
      },
      {
        category: "Offbeat",
        question:
          "Will the agents argue with each other or swap mid-sentence for no reason?",
        answer:
          "No. One persistent Lead agent stays with you throughout normal chat so conversations feel coherent. Additional specialists are mobilized only when genuinely needed.",
      },
      {
        category: "Enterprise",
        question: "How do I get the Enterprise custom quote tier?",
        answer:
          "You can view Enterprise availability directly inside Welcome and Settings > Billing, and request custom allocations or dedicated SLAs from Support.",
      },
    ],
  },
  es: {
    back: "Volver al inicio",
    cta: "Abrir Studio",
    subtitle:
      "Respuestas directas sobre Vías, Power Points, precios en USD, imágenes reales y algunas preguntas sin filtro.",
    tag: "Preguntas frecuentes",
    title: "Todo lo que querías saber sobre Idealy.",
    items: [
      {
        category: "Vías y Precios",
        question:
          "¿Por qué cambian los nombres de los planes según la Vía elegida?",
        answer:
          "Cada Vía adapta la energía y los rangos (Chakra, Maná, Nen o Energía), manteniendo precios transparentes en USD ($0, $19/mes, $49/mes y Empresa a medida).",
      },
      {
        category: "Power Points",
        question: "¿Qué pasa si falla una generación?",
        answer:
          "Si una misión o generación de imagen falla, los Power Points se reembolsan automáticamente en el servidor.",
      },
      {
        category: "Imágenes y Voz",
        question: "¿Las imágenes y las voces son reales?",
        answer:
          "Sí: Gemini Native Image y Fal.ai generan imágenes reales (solo SVG si lo pides), y Gemini Live usa las 4 voces reales de Google más dictado Groq Whisper.",
      },
    ],
  },
};

export default function FaqPage() {
  const { language, setLanguage } = useTranslation();
  const locale: "fr" | "en" | "es" =
    language === "en" || language === "es" ? language : "fr";
  const copy = FAQ_COPY[locale];
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <main className="min-h-dvh bg-[#0A0D14] text-white px-5 py-8 sm:px-10 sm:py-12">
      <div className="mx-auto max-w-4xl space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link
            className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-medium text-white/80 hover:bg-white/10 hover:text-white transition"
            href="/welcome"
          >
            <ArrowLeft className="size-3.5" />
            <span>{copy.back}</span>
          </Link>

          <div className="flex items-center gap-3">
            <div className="flex items-center rounded-xl border border-white/10 bg-white/5 p-1">
              {(["fr", "en", "es"] as const).map((l) => (
                <button
                  className={`rounded-lg px-2 py-1 text-[11px] font-semibold uppercase transition ${
                    locale === l
                      ? "bg-white/20 text-white"
                      : "text-white/50 hover:text-white"
                  }`}
                  key={l}
                  onClick={() => setLanguage(l)}
                  type="button"
                >
                  {l}
                </button>
              ))}
            </div>
            <Link
              className="rounded-xl bg-gradient-to-r from-teal-400 to-indigo-500 px-4 py-2 text-xs font-semibold text-white shadow-md hover:opacity-95 transition"
              href="/studio"
            >
              {copy.cta}
            </Link>
          </div>
        </div>

        <header className="rounded-3xl border border-white/10 bg-white/[0.03] p-7 sm:p-10">
          <div className="flex items-center gap-2.5">
            <IdealyLogo animated={false} compact size={26} />
            <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-400/30 bg-teal-400/10 px-3 py-1 text-[11px] font-semibold text-teal-300">
              <MessageCircleQuestion className="size-3.5" />
              {copy.tag}
            </span>
          </div>
          <h1 className="mt-4 text-3xl sm:text-4xl font-bold tracking-tight">
            {copy.title}
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/65">
            {copy.subtitle}
          </p>
        </header>

        <section aria-label={copy.title} className="space-y-3">
          {copy.items.map((item, idx) => {
            const expanded = openIdx === idx;
            return (
              <div
                className={`rounded-2xl border transition-colors ${
                  expanded
                    ? "border-teal-400/40 bg-white/[0.06]"
                    : "border-white/10 bg-white/[0.025] hover:border-white/20"
                }`}
                key={item.question}
              >
                <button
                  aria-expanded={expanded}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
                  onClick={() => setOpenIdx(expanded ? null : idx)}
                  type="button"
                >
                  <div className="flex items-start gap-3">
                    <HelpCircle className="mt-0.5 size-4 shrink-0 text-teal-400" />
                    <div>
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-white/45">
                        {item.category}
                      </span>
                      <span className="text-sm font-semibold text-white">
                        {item.question}
                      </span>
                    </div>
                  </div>
                  <ChevronDown
                    className={`size-4 shrink-0 text-white/60 transition-transform duration-200 ${
                      expanded ? "rotate-180 text-teal-300" : ""
                    }`}
                  />
                </button>
                {expanded && (
                  <div className="border-t border-white/[0.07] px-5 py-4 pl-12 text-xs sm:text-sm leading-relaxed text-white/75">
                    {item.answer}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      </div>
    </main>
  );
}

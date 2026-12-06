import React, {
  useRef,
  useEffect,
  useState,
  useCallback,
  useMemo,
} from "react";
import { useApp } from "../../context/AppContext";
import { MessageItem } from "./MessageItem";
import { ArrowDown, History, Info, Layers2, Sparkles, X } from "lucide-react";
import { Composer } from "./Composer";
import { useTranslation } from "../../services/i18n";

const HOME_COPY = {
  en: {
    greetings: [
      { prefix: "Welcome back.", highlight: "Ready when you are." },
      { prefix: "What would", highlight: "you like to build today?" },
      { prefix: "What are you", highlight: "thinking about today?" },
      { prefix: "Your agents are ready.", highlight: "What shall we make?" },
      {
        prefix: "Let’s bring your ideas to life,",
        highlight: "one line at a time.",
      },
    ],
    ideas: [
      {
        title: "SaaS dashboard & billing",
        prompt:
          "Build a production-ready SaaS dashboard with MRR and ARR metrics, revenue charts, Stripe subscription management, and downloadable invoices.",
        description: "Revenue metrics, live charts, and Stripe billing",
      },
      {
        title: "Ecommerce store & cart",
        prompt:
          "Create a responsive ecommerce store with a searchable catalog, category and price filters, a cart with tax calculations, and a clear checkout flow.",
        description: "Product catalog, filters, cart, and checkout",
      },
      {
        title: "Sales CRM & Kanban pipeline",
        prompt:
          "Build a sales CRM with a Kanban pipeline, lead stages, customer profiles, and follow-up tracking.",
        description: "Track opportunities and customer details",
      },
      {
        title: "Invoices & PDF quotes",
        prompt:
          "Create a professional invoicing app with quotes, custom branding, tax totals, and downloadable PDF documents.",
        description: "Create quotes and invoices, then export PDFs",
      },
      {
        title: "Team task manager",
        prompt:
          "Build a collaborative team project tracker with assignments, priorities, due dates, status filters, and a calendar view.",
        description: "Assignments, due dates, and team priorities",
      },
      {
        title: "Scientific calculator",
        prompt:
          "Create a scientific calculator with expression parsing, interactive graph plotting, unit conversions, and calculation history.",
        description: "Expressions, graphs, conversions, and history",
      },
    ],
  },
  fr: {
    greetings: [
      { prefix: "Ravi de vous revoir.", highlight: "Prêt quand vous l’êtes." },
      { prefix: "Par quoi", highlight: "voulez-vous commencer ?" },
      { prefix: "Qu’avez-vous", highlight: "en tête aujourd’hui ?" },
      { prefix: "Vos agents sont prêts.", highlight: "Que créons-nous ?" },
      { prefix: "Donnons vie à vos idées,", highlight: "ligne par ligne." },
    ],
    ideas: [
      {
        title: "Tableau de bord SaaS & facturation",
        prompt:
          "Construis un tableau de bord SaaS avec des indicateurs MRR et ARR, des graphiques de revenus, la gestion des abonnements Stripe et des factures téléchargeables.",
        description: "Revenus, graphiques et facturation Stripe",
      },
      {
        title: "Boutique e-commerce & panier",
        prompt:
          "Crée une boutique en ligne responsive avec un catalogue filtrable, un panier qui calcule les taxes et un parcours de commande clair.",
        description: "Catalogue, filtres, panier et commande",
      },
      {
        title: "CRM commercial & pipeline Kanban",
        prompt:
          "Crée un CRM commercial avec un pipeline Kanban, les étapes des prospects, les fiches clients et le suivi des relances.",
        description: "Suivi des opportunités et des clients",
      },
      {
        title: "Factures et devis PDF",
        prompt:
          "Crée une application de facturation professionnelle avec des devis, une identité visuelle personnalisable, le calcul des taxes et l’export PDF.",
        description: "Créer des devis et factures, puis exporter en PDF",
      },
      {
        title: "Gestion des tâches d’équipe",
        prompt:
          "Construis un outil de suivi de projet collaboratif avec attribution des tâches, priorités, échéances, filtres de statut et calendrier.",
        description: "Attributions, échéances et priorités d’équipe",
      },
      {
        title: "Calculatrice scientifique",
        prompt:
          "Crée une calculatrice scientifique avec analyse d’expressions, graphiques interactifs, conversions d’unités et historique des calculs.",
        description: "Expressions, graphiques, conversions et historique",
      },
    ],
  },
  es: {
    greetings: [
      {
        prefix: "Qué bueno verte de nuevo.",
        highlight: "Listo cuando quieras.",
      },
      { prefix: "¿Con qué", highlight: "te gustaría empezar?" },
      { prefix: "¿Qué tienes", highlight: "en mente hoy?" },
      { prefix: "Tus agentes están listos.", highlight: "¿Qué creamos?" },
      { prefix: "Demos vida a tus ideas,", highlight: "línea por línea." },
    ],
    ideas: [
      {
        title: "Panel SaaS y facturación",
        prompt:
          "Crea un panel SaaS listo para producción con métricas MRR y ARR, gráficos de ingresos, gestión de suscripciones de Stripe y facturas descargables.",
        description: "Ingresos, gráficos y facturación con Stripe",
      },
      {
        title: "Tienda online y carrito",
        prompt:
          "Crea una tienda online adaptable con catálogo filtrable, carrito con cálculo de impuestos y un proceso de compra claro.",
        description: "Catálogo, filtros, carrito y pago",
      },
      {
        title: "CRM de ventas y pipeline Kanban",
        prompt:
          "Crea un CRM de ventas con pipeline Kanban, etapas de clientes potenciales, perfiles de clientes y seguimiento de contactos.",
        description: "Seguimiento de oportunidades y clientes",
      },
      {
        title: "Facturas y presupuestos PDF",
        prompt:
          "Crea una aplicación profesional de facturación con presupuestos, identidad visual personalizada, cálculo de impuestos y exportación a PDF.",
        description: "Crea presupuestos y facturas y expórtalos a PDF",
      },
      {
        title: "Gestor de tareas de equipo",
        prompt:
          "Crea un gestor colaborativo de proyectos con asignaciones, prioridades, fechas límite, filtros por estado y vista de calendario.",
        description: "Asignaciones, fechas límite y prioridades",
      },
      {
        title: "Calculadora científica",
        prompt:
          "Crea una calculadora científica con análisis de expresiones, gráficos interactivos, conversión de unidades e historial de cálculos.",
        description: "Expresiones, gráficos, conversiones e historial",
      },
    ],
  },
} as const;

export const MessageList: React.FC = () => {
  const {
    activeMessages,
    generationStatus,
    isLoadingActiveMessages,
    setDraft,
    conversations,
    setActiveConversationId,
    language,
  } = useApp();
  const { t } = useTranslation();
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const bottomAnchorRef = useRef<HTMLDivElement>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const isAutoScrollEnabled = useRef(true);

  const [activePanel, setActivePanel] = useState<"none" | "ideas" | "recent">(
    "none"
  );

  const homeCopy = HOME_COPY[language];

  // Pick one greeting per session while keeping it in the selected language.
  const greeting = useMemo(() => {
    const idx = Math.floor(Math.random() * homeCopy.greetings.length);
    return homeCopy.greetings[idx];
  }, [homeCopy]);

  // Vrais projets récents issus des conversations de l'utilisateur
  const recentProjects = useMemo(() => {
    return conversations
      .filter(
        (c) =>
          c.title &&
          !["New chat", "Nouvelle conversation", "Nueva conversación"].includes(
            c.title
          ) &&
          !c.isArchived
      )
      .slice(0, 6);
  }, [conversations]);

  const handleScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distanceFromBottom > 120) {
      isAutoScrollEnabled.current = false;
      setShowScrollBottom(true);
    } else {
      isAutoScrollEnabled.current = true;
      setShowScrollBottom(false);
    }
  }, []);

  useEffect(() => {
    if (activeMessages.length === 0) {
      isAutoScrollEnabled.current = true;
      setShowScrollBottom(false);
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = 0;
      }
      return;
    }

    if (isAutoScrollEnabled.current && bottomAnchorRef.current) {
      bottomAnchorRef.current.scrollIntoView({
        behavior: generationStatus === "receiving" ? "auto" : "smooth",
        block: "end",
      });
    }
  }, [activeMessages, generationStatus]);

  const scrollToBottom = () => {
    isAutoScrollEnabled.current = true;
    setShowScrollBottom(false);
    bottomAnchorRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  const applyPrompt = (text: string) => {
    setDraft(text);
    setActivePanel("none");
    window.requestAnimationFrame(() => {
      const input = document.querySelector<HTMLTextAreaElement>(
        "[data-composer-input]"
      );
      if (input) {
        input.focus();
        input.setSelectionRange(text.length, text.length);
      }
    });
  };

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="idealy-message-scroll idealy-scroll message-scroll-region min-h-0 flex-1 overflow-y-auto px-2 py-3 relative scroll-smooth sm:px-4 sm:py-4"
        tabIndex={0}
        aria-label={t("home.messageThread")}
        aria-live="polite"
        aria-relevant="additions"
        role="log"
      >
      <div className="mx-auto flex min-h-full w-full max-w-[840px] flex-col space-y-4">
        {activeMessages.length === 0 ? (
          isLoadingActiveMessages ? (
            <div
              aria-busy="true"
              aria-label={t("home.messageThread")}
              className="mx-auto flex w-full max-w-[720px] flex-1 flex-col justify-center gap-4 px-4 py-8 animate-pulse"
            >
              <div className="ml-auto h-10 w-48 rounded-2xl bg-[var(--dsw-alias-bg-layer-2)]" />
              <div className="h-24 w-3/4 rounded-2xl bg-[var(--dsw-alias-bg-layer-2)]/70" />
              <div className="h-14 w-2/3 rounded-2xl bg-[var(--dsw-alias-bg-layer-2)]/50" />
            </div>
          ) : (
            <div className="idealy-home relative mx-auto flex min-h-full flex-1 w-full max-w-[720px] flex-col justify-center px-2 pb-8 pt-4 sm:px-6 sm:pb-12">
              {/* Header Greeting */}
              <div className="animate-fade-up text-center mb-5">
                <h1 className="text-2xl sm:text-3xl font-medium tracking-tight text-text-main">
                  {greeting.prefix}{" "}
                  <span className="bg-gradient-to-r from-[var(--idealy-teal-petrol)] via-[var(--idealy-indigo)] to-[rgb(167,139,250)] bg-clip-text text-transparent">
                    {greeting.highlight}
                  </span>
                </h1>
              </div>

              {/* Prompt Composer (Responsive & Pro) */}
              <div className="animate-fade-up-delay mb-3.5 w-full">
                <Composer placement="home" />
              </div>

              {/* Boutons d'action subtils avec micro-zoom */}
              <div
                className="flex flex-wrap items-center justify-center gap-2 animate-fade-up-delay-2"
                aria-label={t("home.startActions")}
              >
                <button
                  type="button"
                  onClick={() =>
                    setActivePanel((curr) =>
                      curr === "ideas" ? "none" : "ideas"
                    )
                  }
                  className={`focus-ring inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all duration-200 hover:scale-[1.02] active:scale-[0.98] ${
                    activePanel === "ideas"
                      ? "border-[var(--idealy-teal-petrol)] bg-[var(--idealy-teal-bg)]/30 text-[var(--idealy-teal-petrol)] shadow-xs"
                      : "border-[var(--dsw-alias-border-l1)] text-[var(--dsw-alias-label-secondary)] bg-[var(--dsw-alias-bg-layer-2)]/60 hover:bg-[var(--dsw-alias-interactive-bg-hover)] hover:text-[var(--dsw-alias-label-primary)]"
                  }`}
                >
                  <Layers2
                    className="h-3.5 w-3.5 text-[var(--idealy-teal-petrol)]"
                    aria-hidden="true"
                  />
                  <span>{t("home.createApplication")}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setActivePanel((curr) =>
                      curr === "recent" ? "none" : "recent"
                    )
                  }
                  className={`focus-ring inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all duration-200 hover:scale-[1.02] active:scale-[0.98] ${
                    activePanel === "recent"
                      ? "border-[var(--idealy-indigo)] bg-[var(--idealy-indigo)]/15 text-[var(--idealy-indigo)] shadow-xs"
                      : "border-[var(--dsw-alias-border-l1)] text-[var(--dsw-alias-label-secondary)] bg-[var(--dsw-alias-bg-layer-2)]/60 hover:bg-[var(--dsw-alias-interactive-bg-hover)] hover:text-[var(--dsw-alias-label-primary)]"
                  }`}
                >
                  <History
                    className="h-3.5 w-3.5 text-[var(--idealy-indigo)]"
                    aria-hidden="true"
                  />
                  <span>{t("home.resumeProject")}</span>
                </button>
              </div>

              {/* Panel Déplié : Idées d'applications réelles (Responsive, Micro-zoom, Titre seul + Info) */}
              {activePanel === "ideas" && (
                <div className="mt-4 p-3.5 rounded-2xl bg-[var(--dsw-alias-bg-layer-2)]/90 border border-[var(--dsw-alias-border-l2)] shadow-sm animate-fade-in w-full">
                  <div className="flex items-center justify-between mb-3 px-1">
                    <span className="text-xs font-semibold text-[var(--dsw-alias-label-primary)] flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-[var(--idealy-teal-petrol)]" />
                      {t("home.ideaTitle")}
                    </span>
                    <button
                      onClick={() => setActivePanel("none")}
                      className="text-[var(--dsw-alias-label-tertiary)] hover:text-[var(--dsw-alias-label-primary)] p-1 rounded-lg hover:bg-[var(--dsw-alias-interactive-bg-hover)] transition-colors"
                      type="button"
                      aria-label={t("home.closeSuggestions")}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 w-full">
                    {homeCopy.ideas.map((idea) => (
                      <button
                        key={idea.title}
                        onClick={() => applyPrompt(idea.prompt)}
                        className="group flex items-center justify-between gap-2 p-2.5 text-left rounded-xl border border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-layer-1)] hover:border-[var(--idealy-teal-petrol)]/50 hover:bg-[var(--idealy-teal-bg)]/10 hover:scale-[1.02] active:scale-[0.99] transition-all duration-200 focus-ring"
                        type="button"
                        title={idea.description}
                      >
                        <span className="text-xs font-medium text-[var(--dsw-alias-label-primary)] group-hover:text-[var(--idealy-teal-petrol)] transition-colors truncate">
                          {idea.title}
                        </span>
                        <span
                          className="grid h-5 w-5 shrink-0 place-items-center rounded-full text-[var(--dsw-alias-label-tertiary)] group-hover:text-[var(--idealy-teal-petrol)] transition-colors"
                          title={idea.description}
                        >
                          <Info className="h-3 w-3" />
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Panel Déplié : Projets récents */}
              {activePanel === "recent" && (
                <div className="mt-4 p-3.5 rounded-2xl bg-[var(--dsw-alias-bg-layer-2)]/90 border border-[var(--dsw-alias-border-l2)] shadow-sm animate-fade-in w-full">
                  <div className="flex items-center justify-between mb-3 px-1">
                    <span className="text-xs font-semibold text-[var(--dsw-alias-label-primary)] flex items-center gap-1.5">
                      <History className="h-3.5 w-3.5 text-[var(--idealy-indigo)]" />
                      {t("home.recentTitle")}
                    </span>
                    <button
                      onClick={() => setActivePanel("none")}
                      className="text-[var(--dsw-alias-label-tertiary)] hover:text-[var(--dsw-alias-label-primary)] p-1 rounded-lg hover:bg-[var(--dsw-alias-interactive-bg-hover)] transition-colors"
                      type="button"
                      aria-label={t("home.closeRecent")}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {recentProjects.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 w-full">
                      {recentProjects.map((proj) => (
                        <button
                          key={proj.id}
                          onClick={() => {
                            setActiveConversationId(proj.id);
                            setActivePanel("none");
                          }}
                          className="group flex flex-col p-2.5 text-left rounded-xl border border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-layer-1)] hover:border-[var(--idealy-indigo)]/50 hover:bg-[var(--idealy-indigo)]/10 hover:scale-[1.02] active:scale-[0.99] transition-all duration-200 focus-ring"
                          type="button"
                        >
                          <span className="text-xs font-medium text-[var(--dsw-alias-label-primary)] group-hover:text-[var(--idealy-indigo)] transition-colors truncate w-full">
                            {proj.title}
                          </span>
                          <span className="text-[10px] text-[var(--dsw-alias-label-tertiary)] mt-1 block">
                            {new Date(proj.updatedAt).toLocaleDateString(
                              language === "fr"
                                ? "fr-FR"
                                : language === "es"
                                  ? "es-ES"
                                  : "en-US",
                              {
                                day: "numeric",
                                month: "short",
                                hour: "2-digit",
                                minute: "2-digit",
                              }
                            )}
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[var(--dsw-alias-label-secondary)] py-4 text-center">
                      {t("home.recentEmpty")}
                    </p>
                  )}
                </div>
              )}
            </div>
          )
        ) : (
          activeMessages.map((msg) => (
            <MessageItem key={msg.id} message={msg} />
          ))
        )}
        <div ref={bottomAnchorRef} className="h-2" />
      </div>

      </div>

      {/* Bouton attaché à la conversation, jamais à la fenêtre complète */}
      {showScrollBottom && (
        <button
          onClick={scrollToBottom}
          type="button"
          aria-label={t("home.scrollLatest")}
          className="absolute bottom-3 left-1/2 z-20 inline-flex -translate-x-1/2 items-center gap-2 rounded-full idealy-glass px-3.5 py-2 text-xs font-medium text-[var(--dsw-alias-label-primary)] shadow-elevated transition-all duration-200 hover:bg-[var(--dsw-alias-interactive-bg-hover)] active:scale-95 focus-ring"
        >
          <ArrowDown className="h-4 w-4" />
          <span>{t("home.latestMessages")}</span>
        </button>
      )}
    </div>
  );
};

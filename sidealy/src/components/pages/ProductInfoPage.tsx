import {
  ArrowRight,
  BookOpen,
  CircleHelp,
  FileCode2,
  Plug,
  Rocket,
  Sparkles,
} from "lucide-react";
import type React from "react";
import type { LanguageCode } from "../../services/i18n";
import { PageFrame } from "../layout/PageFrame";
import { PageHeader } from "../layout/PageHeader";
import { useState } from "react";
import { useApp } from "../../context/AppContext";

type ProductPageKind = "welcome" | "about" | "docs" | "support";
type ProductCopy = {
  diagnosticLabels: { browser: string; date: string; url: string };
  docsLabel: string;
  features: Array<{ text: string; title: string }>;
  guide: string;
  pages: Record<ProductPageKind, { eyebrow: string; subtitle: string; title: string }>;
  support: {
    beforeAsking: string;
    checkSession: string;
    checkBackend: string;
    checkConnector: string;
    attachDiagnostics: string;
    diagnosticsDescription: string;
    copied: string;
    copy: string;
    openSettings: string;
  };
  docs: Array<{ body: string; title: string }>;
  openWorkspace: string;
};

const FEATURE_ICONS = [Sparkles, FileCode2, Plug] as const;

const PRODUCT_COPY: Record<LanguageCode, ProductCopy> = {
  en: {
    diagnosticLabels: { browser: "Browser", date: "Date", url: "URL" },
    docsLabel: "Idealy guides",
    features: [
      { title: "Shape ideas with AI", text: "Describe an idea, work through it with the assistant, and refine the result in the conversation." },
      { title: "Build project files", text: "Generated files and previews stay attached to the conversation that created them." },
      { title: "Connect your tools", text: "See the integrations provided by the backend and their current status on the Connectors page." },
    ],
    guide: "Read the guide",
    pages: {
      welcome: { eyebrow: "Welcome", title: "Give your idea a place to take shape.", subtitle: "Think, plan, and build with Idealy in one workspace that keeps your conversations, missions, files, and tools connected." },
      about: { eyebrow: "About", title: "From a clear idea to a working product.", subtitle: "Idealy brings an AI assistant, project generation, and connected tools into one continuous workspace." },
      docs: { eyebrow: "Documentation", title: "A practical guide to Idealy.", subtitle: "Learn how the features currently connected to your workspace fit together." },
      support: { eyebrow: "Support", title: "Get help with what is blocking you.", subtitle: "Try the quick checks below or copy a small diagnostic that contains no conversation content." },
    },
    support: {
      beforeAsking: "Before you contact support",
      checkSession: "Check that your account session is still active.",
      checkBackend: "Open Settings to see whether the backend is reachable and whether the AI service is configured.",
      checkConnector: "Open Connectors to review the status of an integration that is not responding.",
      attachDiagnostics: "Copy basic diagnostics",
      diagnosticsDescription: "Copies this page’s URL, the date, and browser details. It does not include your prompts or conversations.",
      copied: "Diagnostics copied",
      copy: "Copy diagnostics",
      openSettings: "Open settings",
    },
    docs: [
      { title: "Start a conversation", body: "Open a chat, describe the outcome you want, and attach files when the selected model supports their format." },
      { title: "Find your work", body: "Use the Library to return to conversations and project files saved to your account. Unsynced drafts remain in this browser." },
      { title: "Connect a tool", body: "The Connectors page lists integrations available from the backend. Some connections require you to authorize access with that provider." },
      { title: "Build an application", body: "Describe the product you want in chat. When the backend starts a build mission, its plan and generated files appear with the conversation." },
    ],
    openWorkspace: "Open workspace",
  },
  fr: {
    diagnosticLabels: { browser: "Navigateur", date: "Date", url: "URL" },
    docsLabel: "Guides Idealy",
    features: [
      { title: "Faire mûrir une idée avec l’IA", text: "Décrivez une idée, échangez avec l’assistant et affinez le résultat dans la conversation." },
      { title: "Construire les fichiers du projet", text: "Les fichiers générés et leurs aperçus restent associés à la conversation qui les a créés." },
      { title: "Connecter vos outils", text: "Consultez les intégrations proposées par le backend et leur état dans la page Connecteurs." },
    ],
    guide: "Lire le guide",
    pages: {
      welcome: { eyebrow: "Bienvenue", title: "Donnez à votre idée un espace pour grandir.", subtitle: "Réfléchissez, planifiez et construisez avec Idealy dans un workspace qui relie conversations, missions, fichiers et outils." },
      about: { eyebrow: "À propos", title: "D’une idée claire à un produit fonctionnel.", subtitle: "Idealy réunit un assistant IA, la génération de projets et des outils connectés dans un espace de travail continu." },
      docs: { eyebrow: "Documentation", title: "Un guide pratique d’Idealy.", subtitle: "Découvrez comment utiliser les fonctionnalités actuellement reliées à votre workspace." },
      support: { eyebrow: "Assistance", title: "Débloquons ce qui vous freine.", subtitle: "Essayez les vérifications rapides ci-dessous ou copiez un diagnostic sans contenu de conversation." },
    },
    support: {
      beforeAsking: "Avant de contacter l’assistance",
      checkSession: "Vérifiez que votre session de compte est toujours active.",
      checkBackend: "Ouvrez les paramètres pour vérifier si le backend répond et si le service IA est configuré.",
      checkConnector: "Ouvrez Connecteurs pour vérifier l’état d’une intégration qui ne répond pas.",
      attachDiagnostics: "Copier un diagnostic de base",
      diagnosticsDescription: "Copie l’URL de cette page, la date et les informations du navigateur. Aucun prompt ni échange n’est inclus.",
      copied: "Diagnostic copié",
      copy: "Copier le diagnostic",
      openSettings: "Ouvrir les paramètres",
    },
    docs: [
      { title: "Démarrer une conversation", body: "Ouvrez un chat, décrivez le résultat souhaité et joignez des fichiers si le modèle sélectionné prend en charge leur format." },
      { title: "Retrouver votre travail", body: "Utilisez la Bibliothèque pour retrouver les conversations et fichiers de projet enregistrés dans votre compte. Les brouillons non synchronisés restent dans ce navigateur." },
      { title: "Connecter un outil", body: "La page Connecteurs liste les intégrations disponibles depuis le backend. Certaines connexions demandent une autorisation auprès du fournisseur." },
      { title: "Construire une application", body: "Décrivez le produit souhaité dans le chat. Lorsque le backend lance une mission de construction, son plan et ses fichiers générés apparaissent avec la conversation." },
    ],
    openWorkspace: "Ouvrir le workspace",
  },
  es: {
    diagnosticLabels: { browser: "Navegador", date: "Fecha", url: "URL" },
    docsLabel: "Guías de Idealy",
    features: [
      { title: "Desarrolla ideas con IA", text: "Describe una idea, trabaja en ella con el asistente y mejora el resultado en la conversación." },
      { title: "Crea archivos del proyecto", text: "Los archivos y vistas previas generados permanecen vinculados a la conversación que los creó." },
      { title: "Conecta tus herramientas", text: "Consulta las integraciones proporcionadas por el backend y su estado en la página Conectores." },
    ],
    guide: "Leer la guía",
    pages: {
      welcome: { eyebrow: "Bienvenido", title: "Dale a tu idea un espacio para crecer.", subtitle: "Piensa, planifica y crea con Idealy en un espacio que mantiene conectados tus chats, misiones, archivos y herramientas." },
      about: { eyebrow: "Acerca de", title: "De una idea clara a un producto funcional.", subtitle: "Idealy reúne un asistente de IA, generación de proyectos y herramientas conectadas en un espacio de trabajo continuo." },
      docs: { eyebrow: "Documentación", title: "Una guía práctica de Idealy.", subtitle: "Aprende a utilizar las funciones conectadas actualmente a tu espacio de trabajo." },
      support: { eyebrow: "Ayuda", title: "Resolvamos lo que te está bloqueando.", subtitle: "Prueba las comprobaciones rápidas o copia un diagnóstico básico sin el contenido de tus conversaciones." },
    },
    support: {
      beforeAsking: "Antes de pedir ayuda",
      checkSession: "Comprueba que la sesión de tu cuenta siga activa.",
      checkBackend: "Abre Configuración para comprobar si el backend responde y si el servicio de IA está configurado.",
      checkConnector: "Abre Conectores para revisar una integración que no responde.",
      attachDiagnostics: "Copiar diagnóstico básico",
      diagnosticsDescription: "Copia la URL de esta página, la fecha y los datos del navegador. No incluye tus prompts ni conversaciones.",
      copied: "Diagnóstico copiado",
      copy: "Copiar diagnóstico",
      openSettings: "Abrir configuración",
    },
    docs: [
      { title: "Inicia una conversación", body: "Abre un chat, describe el resultado que necesitas y adjunta archivos si el modelo seleccionado admite su formato." },
      { title: "Encuentra tu trabajo", body: "Usa la Biblioteca para volver a las conversaciones y archivos guardados en tu cuenta. Los borradores sin sincronizar permanecen en este navegador." },
      { title: "Conecta una herramienta", body: "La página Conectores muestra las integraciones disponibles desde el backend. Algunas requieren que autorices el acceso con el proveedor." },
      { title: "Crea una aplicación", body: "Describe el producto que quieres en el chat. Cuando el backend inicia una misión de creación, el plan y los archivos generados aparecen con la conversación." },
    ],
    openWorkspace: "Abrir el espacio de trabajo",
  },
};

export const ProductInfoPage: React.FC<{ page: ProductPageKind }> = ({
  page,
}) => {
  const { language, setActivePage } = useApp();
  const [copied, setCopied] = useState(false);
  const locale: LanguageCode = language === "fr" || language === "es" ? language : "en";
  const copy = PRODUCT_COPY[locale];
  const title = copy.pages[page];
  const copyDiagnostics = async () => {
    const diagnostics = `Idealy\n${copy.diagnosticLabels.url}: ${window.location.origin}\n${copy.diagnosticLabels.browser}: ${navigator.userAgent}\n${copy.diagnosticLabels.date}: ${new Date().toISOString()}`;
    try {
      await navigator.clipboard.writeText(diagnostics);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <PageFrame label={title.eyebrow}>
      <div className="mx-auto max-w-5xl pb-12">
        <PageHeader
          description={title.subtitle}
          eyebrow={title.eyebrow}
          title={title.title}
        />

        {page === "welcome" && (
          <>
            <div className="mt-8 flex flex-wrap gap-3">
              <button
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-brand-primary px-4 text-sm font-medium text-brand-onPrimary hover:opacity-90 focus-ring"
                onClick={() => setActivePage("chat")}
                type="button"
              >
                <Rocket aria-hidden="true" className="h-4 w-4" />
                {copy.openWorkspace}
              </button>
              <button
                className="inline-flex h-11 items-center gap-2 rounded-xl border border-border-subtle bg-bg-surface px-4 text-sm font-medium text-text-main hover:bg-bg-subtle focus-ring"
                onClick={() => setActivePage("docs")}
                type="button"
              >
                <BookOpen aria-hidden="true" className="h-4 w-4" />
                {copy.guide}
              </button>
            </div>
            <div className="mt-12 grid gap-3 md:grid-cols-3">
              {copy.features.map(({ title, text }, index) => {
                const Icon = FEATURE_ICONS[index];
                return (
                <article
                  className="rounded-2xl border border-border-subtle bg-bg-surface p-5"
                  key={title}
                >
                  <Icon
                    aria-hidden="true"
                    className="h-5 w-5 text-brand-primary"
                  />
                  <h2 className="mt-4 text-sm font-semibold text-text-main">
                    {title}
                  </h2>
                  <p className="mt-2 text-sm leading-6 text-text-muted">
                    {text}
                  </p>
                </article>
                );
              })}
            </div>
          </>
        )}

        {page === "about" && (
          <section className="mt-10 grid gap-3 md:grid-cols-3">
            {copy.features.map(({ title, text }, index) => {
              const Icon = FEATURE_ICONS[index];
              return (
              <article
                className="rounded-2xl border border-border-subtle bg-bg-surface p-5"
                key={title}
              >
                <Icon
                  aria-hidden="true"
                  className="h-5 w-5 text-brand-primary"
                />
                <h2 className="mt-4 text-sm font-semibold text-text-main">
                  {title}
                </h2>
                <p className="mt-2 text-sm leading-6 text-text-muted">{text}</p>
              </article>
              );
            })}
          </section>
        )}

        {page === "docs" && (
          <section
            aria-label={copy.docsLabel}
            className="mt-9 divide-y divide-border-subtle rounded-2xl border border-border-subtle bg-bg-surface px-5 sm:px-6"
          >
            {copy.docs.map((item, index) => (
              <article
                className="grid gap-2 py-5 sm:grid-cols-[48px_1fr]"
                key={item.title}
              >
                <span className="text-xs font-medium text-text-muted">
                  0{index + 1}
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-text-main">
                    {item.title}
                  </h2>
                  <p className="mt-2 max-w-2xl text-sm leading-6 text-text-muted">
                    {item.body}
                  </p>
                </div>
              </article>
            ))}
          </section>
        )}

        {page === "support" && (
          <div className="mt-9 grid gap-4 md:grid-cols-[1fr_300px]">
            <section className="rounded-2xl border border-border-subtle bg-bg-surface p-5 sm:p-6">
              <div className="flex items-center gap-2">
                <CircleHelp
                  aria-hidden="true"
                  className="h-4 w-4 text-brand-primary"
                />
                <h2 className="text-sm font-semibold text-text-main">
                  {copy.support.beforeAsking}
                </h2>
              </div>
              <ul className="mt-4 space-y-3 text-sm leading-6 text-text-muted">
                <li>• {copy.support.checkSession}</li>
                <li>
                  • {copy.support.checkBackend}
                </li>
                <li>
                  • {copy.support.checkConnector}
                </li>
              </ul>
            </section>
            <aside className="rounded-2xl border border-border-subtle bg-bg-surface p-5">
              <h2 className="text-sm font-semibold text-text-main">
                {copy.support.attachDiagnostics}
              </h2>
              <p className="mt-2 text-xs leading-5 text-text-muted">
                {copy.support.diagnosticsDescription}
              </p>
              <button
                className="mt-4 inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-border-subtle text-xs font-medium text-text-main hover:bg-bg-subtle focus-ring"
                onClick={() => void copyDiagnostics()}
                type="button"
              >
                {copied ? copy.support.copied : copy.support.copy}
              </button>
              <button
                className="mt-2 inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-bg-subtle text-xs font-medium text-text-main hover:bg-border-subtle focus-ring"
                onClick={() => setActivePage("settings")}
                type="button"
              >
                {copy.support.openSettings}
                <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
              </button>
            </aside>
          </div>
        )}
      </div>
    </PageFrame>
  );
};

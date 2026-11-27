import { ArrowLeft } from "lucide-react";
import type React from "react";
import type { LanguageCode } from "../../services/i18n";
import { useApp } from "../../context/AppContext";
import { PageFrame } from "../layout/PageFrame";
import { PageHeader } from "../layout/PageHeader";

type LegalKind = "privacy" | "terms" | "eula";
type LegalSection = { body: string; title: string };
type LegalContent = {
  eyebrow: string;
  intro: string;
  sections: LegalSection[];
  title: string;
};

const legalCopy: Record<LanguageCode, Record<LegalKind, LegalContent>> = {
  en: {
    privacy: {
      eyebrow: "Privacy",
      title: "How Idealy handles your information.",
      intro:
        "Draft transparency notice based on the features currently visible in the code. The service owner must confirm the legal entity, contact details, retention periods, and final wording before publication.",
      sections: [
        {
          title: "Account and workspace data",
          body: "Idealy uses Firebase for account sign-in and Supabase for profile and workspace services. Depending on the features you use, the workspace can store your account details, preferences, conversations, missions, and project files so you can return to your work.",
        },
        {
          title: "Prompts, files, and AI providers",
          body: "When you ask the assistant to process a prompt or a file, the request and the content needed for that task are sent to the AI provider configured for the request. The provider may process that content under its own terms and privacy rules. Do not submit secrets or personal data that the task does not need.",
        },
        {
          title: "Connected services",
          body: "If you connect an external service, Idealy receives the account identifiers and permissions returned by that provider. Connector tokens are handled by the server. When you explicitly request an external action, such as a deployment, selected project files and the details needed for that action are sent to the provider.",
        },
        {
          title: "Hosting and security",
          body: "The application uses Vercel for hosting and Supabase for database and backend services. Access controls restrict some records to their authenticated owner. These measures reduce risk but cannot guarantee that every system or transmission is secure in all circumstances.",
        },
        {
          title: "Payments",
          body: "The code includes Stripe checkout and subscription services. Stripe processes payment details; Idealy receives identifiers and subscription status needed to provide account features. The production payment terms and enabled plans must be confirmed before billing is opened.",
        },
        {
          title: "Cookies and browser storage",
          body: "Technical cookies help maintain a session and remember the interface language. Browser storage is also used for interface preferences and local drafts. The current application notice describes these as essential product functions.",
        },
        {
          title: "Retention, requests, and contact",
          body: "Workspace records are kept so the service can provide continuity. The code does not establish one verified retention period or a complete automatic deletion process for every data type. For a privacy question or request, contact contact@idealy.app; the service owner must confirm the responsible legal entity and response process.",
        },
      ],
    },
    terms: {
      eyebrow: "Terms of use · Draft",
      title: "Using Idealy responsibly.",
      intro:
        "Product terms prepared for review. They are not a finalized contract. The service owner must confirm the legal entity, applicable jurisdiction, billing terms, and effective date before relying on them.",
      sections: [
        {
          title: "Your account",
          body: "Keep your account credentials secure and provide information you are authorized to use. Features that require authentication may be unavailable until the account and required profile details are verified.",
        },
        {
          title: "Content you submit",
          body: "You remain responsible for prompts, files, and instructions you submit, including having the rights and permissions needed to use them. Do not use Idealy to violate another person’s rights or to bypass access controls.",
        },
        {
          title: "AI output and review",
          body: "AI output can be inaccurate, incomplete, insecure, or similar to material generated for others. Review and test code, plans, and documents before relying on them or using them in production.",
        },
        {
          title: "External actions and connectors",
          body: "A connected service can receive the information needed to perform an action you request. Review the destination and scope before authorizing a connection or confirming an external action such as a deployment.",
        },
        {
          title: "Plans and payments",
          body: "Available plans and charges must come from the active server catalog and Stripe configuration. Idealy must show the applicable price and subscription terms before payment is enabled; an interface card alone does not create a charge or entitlement.",
        },
        {
          title: "Availability and changes",
          body: "Idealy and third-party services can change or become unavailable. The service owner must define the final notice, support, suspension, cancellation, and data-export procedures before these terms are treated as complete.",
        },
      ],
    },
    eula: {
      eyebrow: "End-user license · Draft",
      title: "Idealy software license terms.",
      intro:
        "Preparation draft only. It does not grant a final license until the service owner confirms the contracting entity, license scope, governing terms, and effective date.",
      sections: [
        {
          title: "License scope",
          body: "Idealy is designed to provide an AI-assisted workspace for conversations, project files, and connected tools. The exact permission to install, access, or use the service must be defined in the final license.",
        },
        {
          title: "Acceptable use",
          body: "Use the service only with accounts, data, and files you are authorized to access. Do not interfere with the service, evade security controls, or use generated material to violate applicable rights or rules.",
        },
        {
          title: "Your materials and generated results",
          body: "You are responsible for the materials you provide and for reviewing results before use. The service cannot guarantee that generated code is secure, original, compatible, or fit for a particular purpose.",
        },
        {
          title: "Third-party services",
          body: "AI providers, hosting, payment processors, and connected platforms operate under their own terms. Their availability, limits, and data practices are not controlled solely by this license.",
        },
        {
          title: "Suspension, termination, and data",
          body: "The service owner must define the final procedures for suspension, termination, export, and deletion of account data. These terms should be reviewed alongside the privacy notice before publication.",
        },
      ],
    },
  },
  fr: {
    privacy: {
      eyebrow: "Confidentialité",
      title: "Comment Idealy traite vos données.",
      intro:
        "Projet de transparence fondé sur les fonctions actuellement visibles dans le code. Le responsable doit confirmer l’entité juridique, les coordonnées, les durées de conservation et le texte définitif avant publication.",
      sections: [
        {
          title: "Compte et données du workspace",
          body: "Idealy utilise Firebase pour la connexion au compte et Supabase pour les services de profil et de workspace. Selon les fonctions utilisées, l’espace peut enregistrer les informations du compte, les préférences, les conversations, les missions et les fichiers du projet afin de retrouver votre travail.",
        },
        {
          title: "Prompts, fichiers et fournisseurs IA",
          body: "Lorsque vous demandez à l’assistant de traiter un prompt ou un fichier, la demande et le contenu nécessaire sont transmis au fournisseur IA configuré pour cette requête. Ce fournisseur peut traiter ces éléments selon ses propres conditions et règles de confidentialité. N’envoyez pas de secret ni de donnée personnelle inutile à la tâche.",
        },
        {
          title: "Services connectés",
          body: "Si vous connectez un service externe, Idealy reçoit les identifiants de compte et autorisations retournés par ce fournisseur. Les jetons des connecteurs sont traités côté serveur. Lors d’une action externe que vous demandez explicitement, comme un déploiement, les fichiers choisis et les informations nécessaires sont envoyés au fournisseur.",
        },
        {
          title: "Hébergement et sécurité",
          body: "L’application utilise Vercel pour l’hébergement et Supabase pour la base de données et les services backend. Des contrôles limitent l’accès à certains enregistrements à leur propriétaire authentifié. Ils réduisent les risques sans garantir une sécurité absolue de chaque système ou transmission.",
        },
        {
          title: "Paiements",
          body: "Le code inclut des services Stripe pour le paiement et les abonnements. Stripe traite les données de paiement ; Idealy reçoit les identifiants et l’état d’abonnement nécessaires aux fonctions du compte. Les conditions et forfaits actifs doivent être confirmés avant l’ouverture des paiements.",
        },
        {
          title: "Cookies et stockage du navigateur",
          body: "Des cookies techniques contribuent au maintien de la session et mémorisent la langue de l’interface. Le stockage du navigateur sert aussi aux préférences d’interface et aux brouillons locaux. L’avis actuel les décrit comme des fonctions essentielles du produit.",
        },
        {
          title: "Conservation, demandes et contact",
          body: "Les données du workspace sont conservées pour assurer la continuité du service. Le code ne définit pas une durée unique vérifiée ni une suppression automatique complète pour chaque catégorie de données. Pour une question ou demande de confidentialité, écrivez à contact@idealy.app ; le responsable doit confirmer l’entité juridique et la procédure de réponse.",
        },
      ],
    },
    terms: {
      eyebrow: "Conditions d’utilisation · Projet",
      title: "Utiliser Idealy de manière responsable.",
      intro:
        "Conditions produit préparées pour examen, sans valeur de contrat final. Le responsable doit confirmer l’entité juridique, la juridiction applicable, la facturation et la date d’entrée en vigueur avant de les utiliser.",
      sections: [
        {
          title: "Votre compte",
          body: "Protégez vos identifiants et fournissez des informations que vous êtes autorisé à utiliser. Certaines fonctions nécessitent un compte authentifié et la vérification des renseignements de profil demandés.",
        },
        {
          title: "Contenu envoyé",
          body: "Vous restez responsable des prompts, fichiers et instructions transmis, notamment des droits et autorisations nécessaires. N’utilisez pas Idealy pour enfreindre les droits d’autrui ni contourner des contrôles d’accès.",
        },
        {
          title: "Résultats IA et vérification",
          body: "Les résultats de l’IA peuvent être inexacts, incomplets, vulnérables ou proches de contenus produits pour d’autres personnes. Relisez et testez le code, les plans et les documents avant de les utiliser ou de les mettre en production.",
        },
        {
          title: "Actions externes et connecteurs",
          body: "Un service connecté peut recevoir les informations nécessaires à l’action demandée. Vérifiez la destination et la portée avant d’autoriser une connexion ou de confirmer une action externe telle qu’un déploiement.",
        },
        {
          title: "Forfaits et paiements",
          body: "Les forfaits et frais applicables doivent provenir du catalogue serveur actif et de la configuration Stripe. Idealy doit afficher le prix et les conditions d’abonnement avant l’activation des paiements ; une carte d’interface ne crée pas à elle seule un paiement ou un droit.",
        },
        {
          title: "Disponibilité et évolutions",
          body: "Idealy et les services tiers peuvent évoluer ou devenir indisponibles. Le responsable doit définir les procédures finales d’information, d’assistance, de suspension, de résiliation et d’export des données avant de considérer ces conditions comme complètes.",
        },
      ],
    },
    eula: {
      eyebrow: "Licence utilisateur final · Projet",
      title: "Conditions de licence du logiciel Idealy.",
      intro:
        "Projet préparatoire uniquement. Il ne constitue pas une licence définitive tant que le responsable n’a pas confirmé l’entité contractante, le périmètre de licence, les conditions applicables et la date d’entrée en vigueur.",
      sections: [
        {
          title: "Périmètre de la licence",
          body: "Idealy est conçu comme un workspace assisté par IA pour les conversations, les fichiers de projet et les outils connectés. L’autorisation exacte d’installer, d’accéder au service ou de l’utiliser doit être définie dans la licence finale.",
        },
        {
          title: "Utilisation autorisée",
          body: "Utilisez le service uniquement avec des comptes, données et fichiers auxquels vous êtes autorisé à accéder. Ne perturbez pas le service, ne contournez pas ses protections et n’utilisez pas les résultats pour enfreindre des droits ou règles applicables.",
        },
        {
          title: "Vos contenus et les résultats générés",
          body: "Vous êtes responsable des contenus fournis et de la vérification des résultats avant leur utilisation. Le service ne garantit pas que le code généré soit sécurisé, original, compatible ou adapté à un usage particulier.",
        },
        {
          title: "Services tiers",
          body: "Les fournisseurs IA, l’hébergement, les paiements et les plateformes connectées appliquent leurs propres conditions. Leur disponibilité, leurs limites et leurs pratiques de données ne dépendent pas uniquement de cette licence.",
        },
        {
          title: "Suspension, fin d’accès et données",
          body: "Le responsable doit définir les procédures finales de suspension, de résiliation, d’export et de suppression des données du compte. Ces conditions doivent être examinées avec la politique de confidentialité avant publication.",
        },
      ],
    },
  },
  es: {
    privacy: {
      eyebrow: "Privacidad",
      title: "Cómo trata Idealy tus datos.",
      intro:
        "Borrador de transparencia basado en las funciones visibles actualmente en el código. Antes de publicarlo, el responsable debe confirmar la entidad legal, los datos de contacto, los plazos de conservación y el texto definitivo.",
      sections: [
        {
          title: "Cuenta y datos del espacio de trabajo",
          body: "Idealy utiliza Firebase para iniciar sesión y Supabase para los servicios de perfil y espacio de trabajo. Según las funciones que utilices, puede guardar datos de cuenta, preferencias, conversaciones, misiones y archivos del proyecto para que puedas retomar tu trabajo.",
        },
        {
          title: "Prompts, archivos y proveedores de IA",
          body: "Cuando pides al asistente que procese un prompt o archivo, la solicitud y el contenido necesario se envían al proveedor de IA configurado para esa petición. El proveedor puede tratarlos según sus propias condiciones y reglas de privacidad. No envíes secretos ni datos personales que la tarea no necesite.",
        },
        {
          title: "Servicios conectados",
          body: "Al conectar un servicio externo, Idealy recibe los identificadores y permisos que devuelve ese proveedor. Los tokens de conexión se gestionan en el servidor. Para una acción externa que solicites expresamente, como un despliegue, se envían al proveedor los archivos seleccionados y los datos necesarios.",
        },
        {
          title: "Alojamiento y seguridad",
          body: "La aplicación utiliza Vercel para el alojamiento y Supabase para la base de datos y los servicios backend. Los controles limitan el acceso a algunos registros a su propietario autenticado. Estas medidas reducen riesgos, pero no garantizan la seguridad absoluta de todos los sistemas o transmisiones.",
        },
        {
          title: "Pagos",
          body: "El código incluye servicios de Stripe para pagos y suscripciones. Stripe procesa los datos de pago; Idealy recibe los identificadores y el estado de suscripción necesarios para las funciones de la cuenta. Los planes y condiciones activos deben confirmarse antes de habilitar los pagos.",
        },
        {
          title: "Cookies y almacenamiento del navegador",
          body: "Las cookies técnicas ayudan a mantener la sesión y recordar el idioma de la interfaz. El almacenamiento del navegador también guarda preferencias y borradores locales. El aviso actual las describe como funciones esenciales del producto.",
        },
        {
          title: "Conservación, solicitudes y contacto",
          body: "Los datos del espacio de trabajo se conservan para mantener la continuidad del servicio. El código no define un plazo único verificado ni un proceso automático completo de eliminación para cada tipo de dato. Para consultas o solicitudes de privacidad, escribe a contact@idealy.app; el responsable debe confirmar la entidad legal y el proceso de respuesta.",
        },
      ],
    },
    terms: {
      eyebrow: "Condiciones de uso · Borrador",
      title: "Usa Idealy de forma responsable.",
      intro:
        "Condiciones del producto preparadas para su revisión; no son un contrato definitivo. El responsable debe confirmar la entidad legal, la jurisdicción, las condiciones de pago y la fecha de entrada en vigor antes de utilizarlas.",
      sections: [
        {
          title: "Tu cuenta",
          body: "Protege tus credenciales y proporciona información que tengas autorización para usar. Algunas funciones requieren una cuenta autenticada y la verificación de los datos de perfil solicitados.",
        },
        {
          title: "Contenido que envías",
          body: "Sigues siendo responsable de los prompts, archivos e instrucciones que envías, incluidos los derechos y permisos necesarios. No utilices Idealy para infringir derechos ajenos ni eludir controles de acceso.",
        },
        {
          title: "Resultados de IA y revisión",
          body: "Los resultados de IA pueden ser inexactos, incompletos, inseguros o similares a contenido generado para otras personas. Revisa y prueba el código, los planes y los documentos antes de utilizarlos o ponerlos en producción.",
        },
        {
          title: "Acciones externas y conectores",
          body: "Un servicio conectado puede recibir la información necesaria para realizar la acción solicitada. Comprueba el destino y el alcance antes de autorizar una conexión o confirmar una acción externa, como un despliegue.",
        },
        {
          title: "Planes y pagos",
          body: "Los planes y cargos aplicables deben proceder del catálogo activo del servidor y de la configuración de Stripe. Idealy debe mostrar el precio y las condiciones de suscripción antes de habilitar los pagos; una tarjeta de interfaz no crea por sí sola un cargo o derecho.",
        },
        {
          title: "Disponibilidad y cambios",
          body: "Idealy y los servicios de terceros pueden cambiar o dejar de estar disponibles. El responsable debe definir los procesos finales de aviso, soporte, suspensión, cancelación y exportación de datos antes de considerar completas estas condiciones.",
        },
      ],
    },
    eula: {
      eyebrow: "Licencia de usuario final · Borrador",
      title: "Condiciones de licencia del software Idealy.",
      intro:
        "Solo es un borrador de preparación. No concede una licencia definitiva hasta que el responsable confirme la entidad contratante, el alcance, las condiciones aplicables y la fecha de entrada en vigor.",
      sections: [
        {
          title: "Alcance de la licencia",
          body: "Idealy está diseñado como un espacio asistido por IA para conversaciones, archivos de proyecto y herramientas conectadas. La autorización exacta para instalar, acceder o usar el servicio debe definirse en la licencia final.",
        },
        {
          title: "Uso permitido",
          body: "Utiliza el servicio solo con cuentas, datos y archivos a los que tengas permiso de acceso. No interfieras con el servicio, no eludas sus controles de seguridad ni utilices resultados para infringir derechos o normas aplicables.",
        },
        {
          title: "Tus materiales y resultados generados",
          body: "Eres responsable de los materiales que proporcionas y de revisar los resultados antes de usarlos. El servicio no garantiza que el código generado sea seguro, original, compatible o adecuado para un propósito concreto.",
        },
        {
          title: "Servicios de terceros",
          body: "Los proveedores de IA, alojamiento, pagos y plataformas conectadas se rigen por sus propias condiciones. Su disponibilidad, límites y prácticas de datos no dependen únicamente de esta licencia.",
        },
        {
          title: "Suspensión, finalización y datos",
          body: "El responsable debe definir los procesos finales de suspensión, cancelación, exportación y eliminación de datos de cuenta. Estas condiciones deben revisarse junto con el aviso de privacidad antes de publicarse.",
        },
      ],
    },
  },
};

const pageLabels: Record<LanguageCode, { back: string; draft: string }> = {
  en: { back: "Back", draft: "Draft · review required before publication" },
  fr: { back: "Retour", draft: "Projet · validation requise avant publication" },
  es: { back: "Volver", draft: "Borrador · requiere revisión antes de publicarse" },
};

export const LegalPage: React.FC<{ page: LegalKind }> = ({ page }) => {
  const { language, setActivePage } = useApp();
  const locale: LanguageCode = language === "fr" || language === "es" ? language : "en";
  const content = legalCopy[locale][page];
  const labels = pageLabels[locale];

  return (
    <PageFrame label={content.eyebrow}>
      <article className="mx-auto max-w-3xl px-4 pb-12 pt-4 sm:px-0">
        <div className="mb-4">
          <button
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-surface px-3 py-1.5 text-xs font-semibold text-text-muted transition-colors hover:bg-bg-subtle hover:text-text-main focus-ring"
            onClick={() => {
              if (window.history.length > 1) {
                window.history.back();
              } else {
                setActivePage("settings");
              }
            }}
            type="button"
          >
            <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
            {labels.back}
          </button>
        </div>
        <PageHeader eyebrow={content.eyebrow} title={content.title} />
        <p className="mt-4 rounded-xl border border-amber-500/20 bg-amber-500/[0.04] px-4 py-3 text-sm leading-6 text-text-muted">
          {content.intro}
        </p>
        <p className="mt-3 text-xs text-text-muted">{labels.draft}</p>
        <div className="mt-6 divide-y divide-border-subtle rounded-2xl border border-border-subtle bg-bg-surface px-5 sm:px-7">
          {content.sections.map((section, index) => (
            <section className="py-5" key={section.title}>
              <p className="text-[11px] font-medium text-text-muted">
                {String(index + 1).padStart(2, "0")}
              </p>
              <h2 className="mt-1.5 text-sm font-semibold text-text-main">
                {section.title}
              </h2>
              <p className="mt-2 text-sm leading-7 text-text-muted">
                {section.body}
              </p>
            </section>
          ))}
        </div>
      </article>
    </PageFrame>
  );
};

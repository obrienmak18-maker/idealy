"use client";

import { KeyRoundIcon, ShieldCheckIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { toast } from "sonner";
import { useTranslation } from "@/lib/i18n/provider";

const privacyCopy = {
  en: {
    byokBadge: "Planned for a future release",
    byokDesc:
      "Personal provider API keys (BYOK) are not collected or stored in this beta. So that secrets are never stored in browser storage, BYOK will launch only once encrypted server-side vaulting is active. All AI requests currently run through Idealy's secured server backend.",
    byokTitle: "Personal API Keys (BYOK)",
    clearData: "Clear local cache & drafts",
    clearedSuccess: "Local cache and drafts successfully cleared.",
    confirmClear:
      "Do you want to clear all local drafts and cached UI data on this device?",
    connectorsCta: "Review connected apps",
    protectionDesc:
      "Your browser communicates only with same-origin HTTPS APIs. AI provider keys and OAuth tokens remain server-side; permissions for third-party integrations can be revoked individually at any time.",
    protectionTitle: "Server-side protection & connector isolation",
    subtitle:
      "Understand how your data, drafts, and permissions are protected in Idealy.",
    title: "Privacy & Security",
  },
  es: {
    byokBadge: "Previsto para una versión futura",
    byokDesc:
      "Las claves de API personales (BYOK) no se recopilan ni guardan en esta beta. Para evitar almacenar secretos en el navegador, el soporte BYOK se habilitará únicamente cuando el cifrado en el servidor esté activo. Actualmente todas las solicitudes pasan por el backend seguro de Idealy.",
    byokTitle: "Claves de API personales (BYOK)",
    clearData: "Purgar caché local y borradores",
    clearedSuccess: "Caché local y borradores eliminados con éxito.",
    confirmClear:
      "¿Deseas borrar toda la caché local y los borradores guardados en este dispositivo?",
    connectorsCta: "Revisar aplicaciones conectadas",
    protectionDesc:
      "Tu navegador solo se comunica con APIs HTTPS del mismo origen. Las claves de proveedores y tokens OAuth permanecen en el servidor, y puedes revocar cada integración en cualquier momento.",
    protectionTitle: "Protección en servidor y aislamiento de conectores",
    subtitle:
      "Consulta cómo se protegen tus datos, borradores y permisos en Idealy.",
    title: "Privacidad y Seguridad",
  },
  fr: {
    byokBadge: "Prévu pour une prochaine version",
    byokDesc:
      "La saisie de clés API personnelles (BYOK) est volontairement désactivée sur cette bêta : afin de ne jamais stocker de secrets en clair dans votre navigateur, le mode BYOK n'ouvrira qu'avec un coffre chiffré côté serveur. Toutes les requêtes passent aujourd'hui par le backend sécurisé d'Idealy.",
    byokTitle: "Clés d'API personnelles (BYOK)",
    clearData: "Purger les brouillons et caches locaux",
    clearedSuccess: "Cache local et brouillons purgés avec succès.",
    confirmClear:
      "Voulez-vous réinitialiser le cache local et les brouillons enregistrés sur cet appareil ?",
    connectorsCta: "Gérer les applications connectées",
    protectionDesc:
      "Votre navigateur échange uniquement avec des API HTTPS du même domaine. Les clés des fournisseurs IA et jetons OAuth restent côté serveur, et chaque connecteur peut être révoqué à tout moment.",
    protectionTitle: "Protection côté serveur & isolation des connecteurs",
    subtitle:
      "Consultez de façon transparente la gestion de vos données, brouillons et accès.",
    title: "Confidentialité & Sécurité",
  },
} as const;

export default function PrivacyPage() {
  const { language } = useTranslation();
  const copy = privacyCopy[language] || privacyCopy.en;

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }
    // Remove any legacy unencrypted browser keys if previously saved.
    localStorage.removeItem("idealy_byok_gemini");
    localStorage.removeItem("idealy_byok_openai");
    localStorage.removeItem("idealy_secret_shield");
    localStorage.removeItem("idealy_retention");
  }, []);

  const clearLocalData = () => {
    if (window.confirm(copy.confirmClear)) {
      localStorage.removeItem("input");
      localStorage.removeItem("idealy_chat_draft");
      sessionStorage.clear();
      toast.success(copy.clearedSuccess);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-base font-semibold">{copy.title}</h3>
        <p className="mt-1 text-xs text-muted-foreground">{copy.subtitle}</p>
      </div>

      {/* BYOK roadmap card — no insecure plaintext key storage */}
      <section className="rounded-2xl border border-outline-variant/70 bg-surface-container-low p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 text-primary">
            <KeyRoundIcon className="size-4" />
            <h4 className="text-sm font-semibold text-foreground">
              {copy.byokTitle}
            </h4>
          </div>
          <span className="rounded-full border border-outline-variant bg-surface-container px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
            {copy.byokBadge}
          </span>
        </div>
        <p className="text-xs text-muted-foreground leading-relaxed">
          {copy.byokDesc}
        </p>
      </section>

      {/* Truthful server-side protection & OAuth management */}
      <section className="rounded-2xl border border-outline-variant/70 bg-surface-container-low p-5 space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheckIcon className="size-4 text-emerald-500" />
          <h4 className="text-sm font-semibold text-foreground">
            {copy.protectionTitle}
          </h4>
        </div>
        <p className="text-xs text-muted-foreground leading-relaxed">
          {copy.protectionDesc}
        </p>
        <div>
          <Link
            className="inline-flex items-center rounded-full border border-outline-variant bg-surface-container px-3.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-surface-container-high"
            href="/studio/connectors"
          >
            {copy.connectorsCta}
          </Link>
        </div>
      </section>

      {/* Clear Cache */}
      <div className="pt-2">
        <button
          className="inline-flex items-center gap-2 rounded-full border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-xs font-medium text-destructive transition-colors hover:bg-destructive/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive/40 cursor-pointer"
          onClick={clearLocalData}
          type="button"
        >
          <Trash2Icon className="size-3.5" />
          {copy.clearData}
        </button>
      </div>
    </div>
  );
}

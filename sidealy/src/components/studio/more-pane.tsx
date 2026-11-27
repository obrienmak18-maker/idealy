import {
  BarChart3,
  ExternalLink,
  Link2,
  Search,
  Settings,
  Shield,
  TrendingUp,
} from "lucide-react";
import type React from "react";
import { useMemo, useState } from "react";
import { useApp } from "../../context/AppContext";
import { useTranslation } from "../../services/i18n";

type MoreSubTab = "analytics" | "connectors" | "security" | "seo" | "settings";

interface MorePaneProps {
  onPublish?: () => void;
}

export const MorePane: React.FC<MorePaneProps> = ({ onPublish }) => {
  const { t } = useTranslation();
  const { setActivePage } = useApp();
  const [activeSubTab, setActiveSubTab] = useState<MoreSubTab>("connectors");

  const sideItems = useMemo<
    Array<{
      icon: React.ReactNode;
      id: MoreSubTab;
      label: string;
    }>
  >(
    () => [
      {
        icon: <Link2 className="h-4 w-4" />,
        id: "connectors",
        label: t("more.connectors"),
      },
      {
        icon: <BarChart3 className="h-4 w-4" />,
        id: "analytics",
        label: t("more.analytics"),
      },
      {
        icon: <Search className="h-4 w-4" />,
        id: "seo",
        label: t("more.seo"),
      },
      {
        icon: <Shield className="h-4 w-4" />,
        id: "security",
        label: t("more.security"),
      },
      {
        icon: <Settings className="h-4 w-4" />,
        id: "settings",
        label: t("more.settings"),
      },
    ],
    [t]
  );

  const renderContent = () => {
    switch (activeSubTab) {
      case "connectors":
        return (
          <div className="flex-1 p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-[var(--dsw-alias-label-primary)]">
                {t("more.connectors")}
              </h3>
              <p className="mt-1 text-xs text-[var(--dsw-alias-label-secondary)]">
                Connectez GitHub, Supabase, Slack, Google Cloud et vos services externes à ce projet.
              </p>
            </div>

            <div className="rounded-xl border border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-layer-1)] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-semibold text-[var(--dsw-alias-label-primary)]">
                    Gestion des intégrations
                  </h4>
                  <p className="text-[11px] text-[var(--dsw-alias-label-tertiary)] mt-0.5">
                    Configurez vos clés d'API et vos connexions OAuth vérifiées.
                  </p>
                </div>
                <button
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--idealy-teal-petrol)] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 active:scale-95 transition-all shadow-xs"
                  onClick={() => setActivePage("connectors")}
                  type="button"
                >
                  <span>Gérer les connecteurs</span>
                  <ExternalLink className="h-3 w-3" />
                </button>
              </div>
            </div>
          </div>
        );

      case "analytics":
        return (
          <div className="flex-1 p-5">
            <h3 className="text-sm font-semibold text-[var(--dsw-alias-label-primary)]">
              {t("more.analytics")}
            </h3>

            <div className="mt-4 rounded-xl border border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-layer-1)] p-5">
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <div className="grid h-12 w-12 place-items-center rounded-2xl bg-[var(--dsw-alias-bg-layer-2)] border border-[var(--dsw-alias-border-l1)] mb-3">
                  <TrendingUp className="h-5 w-5 text-[var(--dsw-alias-label-tertiary)]" />
                </div>
                <p className="text-xs font-medium text-[var(--dsw-alias-label-primary)]">
                  {t("more.publishPrompt")}
                </p>
                <p className="mt-1 text-[11px] text-[var(--dsw-alias-label-secondary)] max-w-[280px]">
                  {t("more.publishDesc")}
                </p>
                {onPublish && (
                  <button
                    className="mt-3 inline-flex items-center gap-1 rounded-xl bg-[var(--idealy-teal-petrol)] px-4 py-2 text-xs font-medium text-white hover:opacity-90 active:scale-95 transition-all shadow-xs"
                    onClick={onPublish}
                    type="button"
                  >
                    {t("common.publish")}
                  </button>
                )}
              </div>
            </div>
          </div>
        );

      default:
        return (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-[var(--dsw-alias-bg-layer-2)] border border-[var(--dsw-alias-border-l1)]">
              {sideItems.find((s) => s.id === activeSubTab)?.icon ?? (
                <Settings className="h-5 w-5 text-[var(--dsw-alias-label-tertiary)]" />
              )}
            </div>
            <p className="text-xs font-medium text-[var(--dsw-alias-label-primary)]">
              {sideItems.find((s) => s.id === activeSubTab)?.label ?? ""}
            </p>
            <p className="text-[11px] text-[var(--dsw-alias-label-secondary)] max-w-xs">
              {t("more.featureInProgress")}
            </p>
          </div>
        );
    }
  };

  return (
    <div className="flex h-full w-full flex-col sm:flex-row overflow-hidden bg-[var(--dsw-alias-bg-base)]">
      {/* Side navigation */}
      <div className="w-full sm:w-48 shrink-0 border-b sm:border-b-0 sm:border-r border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-base)] p-2 flex sm:flex-col gap-1 overflow-x-auto">
        {sideItems.map((item) => {
          const active = activeSubTab === item.id;
          return (
            <button
              className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors shrink-0 ${
                active
                  ? "bg-[var(--dsw-alias-interactive-bg-hover)] text-[var(--idealy-teal-petrol)] font-semibold shadow-2xs"
                  : "text-[var(--dsw-alias-label-secondary)] hover:text-[var(--dsw-alias-label-primary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)]"
              }`}
              key={item.id}
              onClick={() => setActiveSubTab(item.id)}
              type="button"
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Content panel */}
      <div className="flex-1 overflow-y-auto">{renderContent()}</div>
    </div>
  );
};

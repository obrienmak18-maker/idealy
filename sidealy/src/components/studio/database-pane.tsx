import {
  Database,
  FileKey,
  Key,
  Layers,
  Lock,
  Server,
  Table2,
  Terminal,
  Upload,
  Users,
} from "lucide-react";
import type React from "react";
import { useEffect, useMemo, useState } from "react";
import { authenticatedFetch } from "../../services/firebase";
import { useTranslation } from "../../services/i18n";

type DatabaseSubTab =
  | "tables"
  | "security"
  | "authentication"
  | "user-management"
  | "server-functions"
  | "file-storage"
  | "secrets"
  | "logs";

interface DatabasePaneProps {
  missionId?: string | null;
}

type MissionDatabaseSnapshot = {
  agentRuns?: Array<{
    agent_key: string;
    completed_at: string | null;
    id: string;
    started_at: string | null;
    status: string;
    step_index: number;
  }>;
  events?: Array<{
    created_at: string;
    event_type: string;
    id: string;
    path: string | null;
    sequence: number;
  }>;
  mission?: {
    created_at: string | null;
    id: string;
    status: string | null;
    title: string | null;
    way: string | null;
  } | null;
};

export const DatabasePane: React.FC<DatabasePaneProps> = ({ missionId }) => {
  const { t } = useTranslation();
  const [activeSubTab, setActiveSubTab] = useState<DatabaseSubTab>("tables");
  const [snapshot, setSnapshot] = useState<MissionDatabaseSnapshot | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!missionId) {
      setSnapshot(null);
      return;
    }
    const controller = new AbortController();
    setLoading(true);

    authenticatedFetch(
      `/api/idealy/missions/${encodeURIComponent(missionId)}/database`,
      {
        cache: "no-store",
        credentials: "same-origin",
        signal: controller.signal,
      }
    )
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as MissionDatabaseSnapshot;
      })
      .then((data) => {
        if (!controller.signal.aborted && data) {
          setSnapshot(data);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [missionId]);

  const subTabs = useMemo<
    Array<{
      icon: React.ReactNode;
      id: DatabaseSubTab;
      label: string;
    }>
  >(
    () => [
      {
        icon: <Table2 className="h-3.5 w-3.5" />,
        id: "tables",
        label: t("database.tables"),
      },
      {
        icon: <Lock className="h-3.5 w-3.5" />,
        id: "security",
        label: t("database.security"),
      },
      {
        icon: <Key className="h-3.5 w-3.5" />,
        id: "authentication",
        label: t("database.auth"),
      },
      {
        icon: <Users className="h-3.5 w-3.5" />,
        id: "user-management",
        label: t("database.users"),
      },
      {
        icon: <Server className="h-3.5 w-3.5" />,
        id: "server-functions",
        label: t("database.functions"),
      },
      {
        icon: <Upload className="h-3.5 w-3.5" />,
        id: "file-storage",
        label: t("database.storage"),
      },
      {
        icon: <FileKey className="h-3.5 w-3.5" />,
        id: "secrets",
        label: t("database.secrets"),
      },
      {
        icon: <Terminal className="h-3.5 w-3.5" />,
        id: "logs",
        label: t("database.logs"),
      },
    ],
    [t]
  );

  const renderContent = () => {
    switch (activeSubTab) {
      case "tables": {
        const events = snapshot?.events || [];
        const agentRuns = snapshot?.agentRuns || [];

        return (
          <div className="p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-[var(--dsw-alias-label-primary)]">
                {t("database.tables")}
              </h3>
              <p className="mt-1 text-xs text-[var(--dsw-alias-label-secondary)]">
                {t("database.desc")}
              </p>
            </div>

            {/* If mission has recorded events or agent runs */}
            {events.length > 0 || agentRuns.length > 0 ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-layer-1)] p-4">
                  <h4 className="text-xs font-semibold text-[var(--dsw-alias-label-primary)] mb-2 flex items-center gap-1.5">
                    <Layers className="h-3.5 w-3.5 text-[var(--idealy-teal-petrol)]" />
                    <span>Table système : idealy_agent_runs ({agentRuns.length} enregistrements)</span>
                  </h4>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left font-mono text-[11px]">
                      <thead className="border-b border-[var(--dsw-alias-border-l1)] text-[var(--dsw-alias-label-tertiary)]">
                        <tr>
                          <th className="py-1 px-2">agent_key</th>
                          <th className="py-1 px-2">status</th>
                          <th className="py-1 px-2">step</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--dsw-alias-border-l1)]/40 text-[var(--dsw-alias-label-secondary)]">
                        {agentRuns.map((run) => (
                          <tr key={run.id} className="hover:bg-white/5">
                            <td className="py-1 px-2 text-[var(--idealy-teal-petrol)]">{run.agent_key}</td>
                            <td className="py-1 px-2">{run.status}</td>
                            <td className="py-1 px-2">{run.step_index}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            ) : missionId && !loading ? (
              <div className="rounded-xl border border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-layer-1)] p-4 text-xs text-[var(--dsw-alias-label-secondary)]">
                {t("database.noTables")}
              </div>
            ) : (
              <div className="mt-8 flex flex-col items-center justify-center gap-3 text-center">
                <div className="grid h-12 w-12 place-items-center rounded-2xl bg-[var(--dsw-alias-bg-layer-2)] border border-[var(--dsw-alias-border-l1)]">
                  <Database className="h-5 w-5 text-[var(--dsw-alias-label-tertiary)]" />
                </div>
                <p className="text-xs font-medium text-[var(--dsw-alias-label-primary)]">
                  {t("database.notProvisioned")}
                </p>
                <p className="text-[11px] text-[var(--dsw-alias-label-secondary)] max-w-xs">
                  {t("database.askToCreate")}
                </p>
              </div>
            )}
          </div>
        );
      }

      case "logs": {
        const events = snapshot?.events || [];
        return (
          <div className="p-5 space-y-3 font-mono text-xs">
            <h3 className="text-sm font-semibold font-sans text-[var(--dsw-alias-label-primary)]">
              {t("database.logs")}
            </h3>
            {events.length > 0 ? (
              <div className="rounded-xl border border-[var(--dsw-alias-border-l1)] bg-[#0d1117] p-3 text-[11px] space-y-1.5 text-[#8b949e]">
                {events.map((evt) => (
                  <div key={evt.id} className="flex items-center gap-2">
                    <span className="text-[#484f58]">{new Date(evt.created_at).toLocaleTimeString()}</span>
                    <span className="text-emerald-400">[{evt.event_type}]</span>
                    <span className="text-white/80">{evt.path || "Événement de mission"}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[var(--dsw-alias-label-tertiary)]">
                Aucun log de base de données enregistré pour le moment.
              </p>
            )}
          </div>
        );
      }

      default:
        return (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-[var(--dsw-alias-bg-layer-2)] border border-[var(--dsw-alias-border-l1)]">
              {subTabs.find((tItem) => tItem.id === activeSubTab)?.icon ?? (
                <Database className="h-5 w-5 text-[var(--dsw-alias-label-tertiary)]" />
              )}
            </div>
            <p className="text-xs font-medium text-[var(--dsw-alias-label-primary)]">
              {subTabs.find((tItem) => tItem.id === activeSubTab)?.label ?? ""}
            </p>
            <p className="text-[11px] text-[var(--dsw-alias-label-secondary)] max-w-xs">
              {t("more.featureInProgress")}
            </p>
          </div>
        );
    }
  };

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[var(--dsw-alias-bg-base)]">
      {/* Sub-tabs bar */}
      <div className="flex items-center overflow-x-auto border-b border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-base)] px-2 py-1">
        {subTabs.map((tab) => {
          const active = activeSubTab === tab.id;
          return (
            <button
              className={`mr-0.5 inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors ${
                active
                  ? "bg-[var(--dsw-alias-interactive-bg-hover)] text-[var(--idealy-teal-petrol)] font-semibold shadow-2xs"
                  : "text-[var(--dsw-alias-label-secondary)] hover:text-[var(--dsw-alias-label-primary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)]"
              }`}
              key={tab.id}
              onClick={() => setActiveSubTab(tab.id)}
              type="button"
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">{renderContent()}</div>
    </div>
  );
};

import {
  Check,
  ChevronRight,
  LoaderCircle,
  Rocket,
  TriangleAlert,
} from "lucide-react";
import React, { Suspense, lazy, useState } from "react";
import { useApp } from "../../context/AppContext";
import { useTranslation } from "../../services/i18n";
import type { MissionRun } from "../../types";

const MissionWorkspace = lazy(() =>
  import("./MissionWorkspace").then((module) => ({
    default: module.MissionWorkspace,
  }))
);

export const MissionPlanCard: React.FC<{
  mission: MissionRun;
  messageId: string;
}> = ({ mission, messageId }) => {
  const { startMission } = useApp();
  const { t, ti } = useTranslation();
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const isBuilding = mission.status === "building";

  return (
    <section
      aria-label={t("missionPlan.ariaLabel")}
      className="my-4 overflow-hidden rounded-2xl border border-border-subtle/80 bg-[var(--dsw-alias-bg-layer-2)]/75 shadow-[0_12px_32px_rgba(0,0,0,0.16)] backdrop-blur-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border-subtle/80 bg-[var(--dsw-alias-bg-layer-1)]/60 px-4 py-3.5 md:px-5">
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--idealy-teal-petrol)]">
            {t("missionPlan.title")}
          </p>
          <h3 className="mt-1 truncate text-[15px] font-semibold text-text-main">
            {mission.plan.projectKind}
          </h3>
          {mission.route && mission.route.lane === "build" && (
            <p className="mt-1 text-[12px] text-text-muted">
              {mission.route.depth === "squad"
                ? ti("missionPlan.squadMode", {
                    count: mission.route.agents.length,
                  })
                : ti("missionPlan.focusedMode", {
                    count: mission.route.agents.length,
                  })}
              {mission.route.reasons.length > 0 &&
                ` — ${mission.route.reasons.slice(0, 3).join(", ")}`}
            </p>
          )}
        </div>
        <span
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ${
            mission.status === "ready"
              ? "bg-success/10 text-success"
              : isBuilding
                ? "bg-brand-primary/10 text-brand-primary"
                : mission.status === "needs-fix"
                  ? "bg-destructive/10 text-destructive"
                  : "bg-bg-base text-text-muted"
          }`}
        >
          {mission.status === "ready" ? (
            <Check aria-hidden="true" className="h-3 w-3" />
          ) : isBuilding ? (
            <LoaderCircle aria-hidden="true" className="h-3 w-3 animate-spin" />
          ) : null}
          {mission.status === "ready"
            ? "Build vérifié"
            : isBuilding
              ? "Construction en cours"
              : mission.status === "needs-fix"
                ? "Correction requise"
                : "À valider"}
        </span>
      </div>

      <div className="space-y-4 px-4 py-4 md:px-5">
        <div>
          <p className="text-[11px] font-medium text-text-muted">
            {t("missionPlan.objective")}
          </p>
          <p className="mt-1 text-[13px] leading-5 text-text-main">
            {mission.plan.intention}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-text-muted">
            {t("missionPlan.scope")}
          </p>
          <p className="mt-1 text-[13px] leading-5 text-text-main">
            {mission.plan.v1Scope}
          </p>
        </div>
        {mission.plan.agents.length > 0 && (
          <div>
            <p className="mb-2 text-[11px] font-medium text-text-muted">
              {mission.plan.agents.length === 1
                ? "Agent responsable"
                : "Équipe mobilisée"}
            </p>
            <div
              className={`grid gap-2 ${mission.plan.agents.length === 1 ? "grid-cols-1" : "sm:grid-cols-2"}`}
            >
              {mission.plan.agents.map((agent, index) => (
                <div
                  className="rounded-xl border border-border-subtle/70 bg-bg-base px-3 py-2.5"
                  key={`${agent.name}-${index}`}
                >
                  <p className="text-[12px] font-semibold text-text-main">
                    {agent.name}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-4 text-text-muted">
                    {agent.responsibility}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {mission.error && (
          <div
            className="flex items-start gap-2 rounded-xl border border-destructive/20 bg-destructive/5 px-3 py-2.5 text-[12px] leading-5 text-text-main"
            role="alert"
          >
            <TriangleAlert
              aria-hidden="true"
              className="mt-0.5 h-4 w-4 shrink-0 text-destructive"
            />
            <span>{mission.error}</span>
          </div>
        )}

        {mission.status === "planned" && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-3">
            <p className="text-[11px] text-text-muted">
              {t("missionPlan.buildAfterApproval")}
            </p>
            <button
              className="inline-flex h-9 items-center gap-2 rounded-full bg-text-main px-3.5 text-[12px] font-medium text-bg-base transition-opacity hover:opacity-85 focus-ring"
              onClick={() => void startMission(mission.id, messageId)}
              type="button"
            >
              <Rocket aria-hidden="true" className="h-3.5 w-3.5" />
              {t("missionPlan.approveAndLaunch")}
              <ChevronRight
                aria-hidden="true"
                className="h-3.5 w-3.5 opacity-70"
              />
            </button>
          </div>
        )}

        {isBuilding && (
          <p className="text-[12px] text-text-muted">
            {t("missionPlan.buildingNotice")}
          </p>
        )}
        {mission.status === "ready" && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-3">
            <p className="text-[12px] text-text-muted">
              {ti("missionPlan.filesLoaded", {
                count: mission.files?.length ?? 0,
              })}
            </p>
            <button
              className="inline-flex h-9 items-center gap-2 rounded-full bg-text-main px-3.5 text-[12px] font-medium text-bg-base transition-opacity hover:opacity-85 focus-ring"
              onClick={() => setWorkspaceOpen(true)}
              type="button"
            >
              <Rocket aria-hidden="true" className="h-3.5 w-3.5" />
              {t("missionPlan.openWorkspace")}
            </button>
          </div>
        )}
        {mission.status === "needs-fix" && (
          <p className="text-[12px] text-text-muted">
            {t("missionPlan.buildNotConfirmed")}
          </p>
        )}
      </div>
      {workspaceOpen && (
        <Suspense
          fallback={
            <div
              aria-live="polite"
              className="fixed inset-0 z-50 grid place-items-center bg-black/65 p-4 text-sm text-white"
              role="status"
            >
              <span className="flex items-center gap-2.5 rounded-xl bg-bg-surface px-4 py-3 text-text-main shadow-elevated">
                <LoaderCircle
                  aria-hidden="true"
                  className="h-4 w-4 animate-spin text-brand-primary"
                />
                {t("missionPlan.openingWorkspace")}
              </span>
            </div>
          }
        >
          <MissionWorkspace
            buildVerification={mission.buildVerification}
            initialFiles={mission.files ?? []}
            missionId={mission.id}
            onClose={() => setWorkspaceOpen(false)}
            projectName={mission.plan.projectKind}
          />
        </Suspense>
      )}
    </section>
  );
};

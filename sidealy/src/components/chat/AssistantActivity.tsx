import {
  AlertCircle,
  Check,
  Download,
  ExternalLink,
  FileCode2,
  Globe,
  Image,
  LoaderCircle,
  Plug,
  Search,
  Users,
  Video,
} from "lucide-react";
import type React from "react";
import { useTranslation } from "../../services/i18n";
import type {
  AssistantToolActivity,
  MissionFileActivity,
  SubAgentProgress,
} from "../../types";
import { GenerativeUIWidget } from "./GenerativeUIWidget";

const TOOL_LABELS_MAP: Record<
  string,
  Record<AssistantToolActivity["kind"], string>
> = {
  en: {
    dispatchSubAgents: "Planning squad assignments",
    generateImage: "Generating visual asset",
    generateVideo: "Generating video asset",
    renderWidget: "Preparing interactive preview",
    connectorAction: "Using connected service",
    searchImages: "Searching image references",
    webSearch: "Web search",
  },
  fr: {
    dispatchSubAgents: "Préparation du plan d’agents",
    generateImage: "Génération d’image",
    generateVideo: "Génération vidéo",
    renderWidget: "Préparation de l’aperçu",
    connectorAction: "Utilisation d’un service connecté",
    searchImages: "Recherche d’images",
    webSearch: "Recherche sur le web",
  },
  es: {
    dispatchSubAgents: "Planificación del escuadrón",
    generateImage: "Generación de imagen",
    generateVideo: "Generación de video",
    renderWidget: "Preparación de vista previa",
    connectorAction: "Usando un servicio conectado",
    searchImages: "Búsqueda de imágenes",
    webSearch: "Búsqueda web",
  },
};

const EVENT_LABELS_MAP: Record<string, Record<string, string>> = {
  en: {
    agent_started: "Agent started",
    agent_completed: "Agent completed",
    agent_failed: "Agent failed",
    auto_correction_started: "Self-correcting build",
    build_log: "Verifying project",
    file_content: "Writing file",
    file_saved: "File saved",
    file_started: "Creating file",
    mission_completed: "Mission completed",
    mission_error: "Build error",
    mission_started: "Mission started",
    validation_result: "Validation complete",
  },
  fr: {
    agent_started: "Agent démarré",
    agent_completed: "Agent terminé",
    agent_failed: "Échec de l’agent",
    auto_correction_started: "Correction automatique",
    build_log: "Vérification du projet",
    file_content: "Écriture du fichier",
    file_saved: "Fichier enregistré",
    file_started: "Création du fichier",
    mission_completed: "Mission terminée",
    mission_error: "Erreur de mission",
    mission_started: "Mission démarrée",
    validation_result: "Résultat de validation",
  },
  es: {
    agent_started: "Agente iniciado",
    agent_completed: "Agente terminado",
    agent_failed: "Error del agente",
    auto_correction_started: "Corrección automática",
    build_log: "Verificando proyecto",
    file_content: "Escribiendo archivo",
    file_saved: "Archivo guardado",
    file_started: "Creando archivo",
    mission_completed: "Misión completada",
    mission_error: "Error de misión",
    mission_started: "Misión iniciada",
    validation_result: "Resultado de validación",
  },
};

const ToolIcon: React.FC<{ kind: AssistantToolActivity["kind"] }> = ({
  kind,
}) => {
  if (kind === "webSearch" || kind === "searchImages") {
    return <Search aria-hidden="true" className="h-3.5 w-3.5" />;
  }
  if (kind === "generateImage") {
    return <Image aria-hidden="true" className="h-3.5 w-3.5" />;
  }
  if (kind === "generateVideo") {
    return <Video aria-hidden="true" className="h-3.5 w-3.5" />;
  }
  if (kind === "dispatchSubAgents") {
    return <Users aria-hidden="true" className="h-3.5 w-3.5" />;
  }
  if (kind === "connectorAction") {
    return <Plug aria-hidden="true" className="h-3.5 w-3.5" />;
  }
  return <FileCode2 aria-hidden="true" className="h-3.5 w-3.5" />;
};

export const AssistantActivity: React.FC<{
  activities?: AssistantToolActivity[];
  fileEvents?: MissionFileActivity[];
  isStreaming?: boolean;
  subagents?: SubAgentProgress[];
}> = ({
  activities = [],
  fileEvents = [],
  isStreaming = false,
  subagents = [],
}) => {
  const { language } = useTranslation();
  const currentLang = language === "fr" || language === "es" ? language : "en";
  const toolLabels = TOOL_LABELS_MAP[currentLang] || TOOL_LABELS_MAP.en;
  const eventLabels = EVENT_LABELS_MAP[currentLang] || EVENT_LABELS_MAP.en;

  const latestActivities = activities.slice(-4).reverse();
  const currentFileEvents = fileEvents.reduce<MissionFileActivity[]>(
    (current, event) => {
      const path = event.path || event.file?.path;
      const key = path ? `${event.missionId}:${path}` : null;
      if (!key) {
        current.push(event);
        return current;
      }
      const previousIndex = current.findIndex(
        (item) =>
          (item.path || item.file?.path) &&
          `${item.missionId}:${item.path || item.file?.path}` === key
      );
      if (previousIndex >= 0) current[previousIndex] = event;
      else current.push(event);
      return current;
    },
    []
  );
  const latestFileEvents = currentFileEvents.slice(-4).reverse();
  const skillUsages = new Map<
    string,
    { name: string; version: string; agents: Set<string> }
  >();
  for (const event of fileEvents) {
    if (
      event.eventType !== "agent_started" ||
      !Array.isArray(event.payload?.skillUsage)
    )
      continue;
    for (const value of event.payload.skillUsage) {
      if (!value || typeof value !== "object" || Array.isArray(value)) continue;
      const usage = value as Record<string, unknown>;
      if (
        typeof usage.id !== "string" ||
        typeof usage.name !== "string" ||
        typeof usage.version !== "string" ||
        typeof usage.agent !== "string" ||
        typeof usage.stage !== "string"
      )
        continue;
      const key = `${usage.id}@${usage.version}`;
      const existing = skillUsages.get(key) ?? {
        name: usage.name,
        version: usage.version,
        agents: new Set<string>(),
      };
      existing.agents.add(usage.agent);
      skillUsages.set(key, existing);
    }
  }
  if (!latestActivities.length && !latestFileEvents.length && !subagents.length)
    return null;

  const AGENT_TINTS = [
    "45,212,191",
    "129,140,248",
    "167,139,250",
    "251,146,60",
    "56,189,248",
  ];

  type Step = {
    key: string;
    state: "running" | "done" | "failed";
    label: string;
    detail?: string;
    icon: React.ReactNode;
  };
  const defaultToolFallback =
    currentLang === "en"
      ? "Idealy Tool"
      : currentLang === "es"
        ? "Herramienta Idealy"
        : "Outil Idealy";
  const defaultEventFallback =
    currentLang === "en"
      ? "Project Activity"
      : currentLang === "es"
        ? "Actividad del proyecto"
        : "Activité du projet";
  const skillsHeading =
    currentLang === "en"
      ? "Guides sent to agents"
      : currentLang === "es"
        ? "Guías enviadas a los agentes"
        : "Guides transmis aux agents";
  const roleLabels: Record<string, string> =
    currentLang === "en"
      ? {
          architect: "Architect",
          builder: "Builder",
          designer: "Designer",
          reviewer: "Reviewer",
          specialist: "Specialist",
        }
      : currentLang === "es"
        ? {
            architect: "Arquitecto",
            builder: "Constructor",
            designer: "Diseñador",
            reviewer: "Revisor",
            specialist: "Especialista",
          }
        : {
            architect: "Architecte",
            builder: "Builder",
            designer: "Designer",
            reviewer: "Réviseur",
            specialist: "Spécialiste",
          };

  const steps: Step[] = [
    ...[...latestActivities].reverse().map<Step>((activity) => {
      const inputRecord =
        activity.input && typeof activity.input === "object"
          ? (activity.input as Record<string, unknown>)
          : null;
      const queryOrPrompt =
        typeof inputRecord?.query === "string"
          ? inputRecord.query
          : typeof inputRecord?.prompt === "string"
            ? inputRecord.prompt
            : typeof activity.connectorId === "string"
              ? activity.connectorId
              : undefined;
      return {
        key: activity.toolCallId,
        state:
          activity.state === "output-error"
            ? "failed"
            : activity.state === "output-available"
              ? "done"
              : "running",
        label: toolLabels[activity.kind] ?? defaultToolFallback,
        detail: queryOrPrompt ? queryOrPrompt.slice(0, 72) : undefined,
        icon: <ToolIcon kind={activity.kind} />,
      };
    }),
    ...[...latestFileEvents].reverse().map<Step>((event) => {
      const failed = event.eventType === "mission_error" || event.eventType === "agent_failed";
      const payloadMsg =
        typeof event.payload?.message === "string" &&
        event.payload.message.trim()
          ? event.payload.message.trim()
          : null;
      const agentName =
        typeof event.payload?.agentName === "string"
          ? event.payload.agentName
          : typeof event.payload?.agent === "string"
            ? event.payload.agent
            : null;
      const agentRole =
        typeof event.payload?.agentRole === "string"
          ? event.payload.agentRole
          : null;
      const filePath = event.path || event.file?.path;
      const detail = [agentName, agentRole, filePath].filter(Boolean).join(" · ");
      const done =
        event.eventType === "file_saved" ||
        event.eventType === "agent_completed" ||
        event.eventType === "mission_completed" ||
        event.eventType === "validation_result" ||
        (event.eventType === "build_log" && Boolean(payloadMsg));
      return {
        key: `${event.missionId}-${event.sequence}`,
        state: failed ? "failed" : done ? "done" : "running",
        label:
          payloadMsg || eventLabels[event.eventType] || defaultEventFallback,
        detail: detail || undefined,
        icon: <FileCode2 aria-hidden="true" className="h-3.5 w-3.5" />,
      };
    }),
  ];

  return (
    <div
      aria-label={
        currentLang === "en"
          ? "Assistant activity"
          : currentLang === "es"
            ? "Actividad del asistente"
            : "Activité de l’assistant"
      }
      aria-live={isStreaming ? "polite" : undefined}
      className="my-2 space-y-4 text-[13px] text-[var(--dsw-alias-label-secondary)]"
      role={isStreaming ? "status" : undefined}
    >
      {skillUsages.size > 0 && (
        <section
          aria-label={skillsHeading}
          className="rounded-xl border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-2)]/50 px-3 py-2.5"
        >
          <h3 className="mb-2 text-[11px] font-medium uppercase tracking-wide text-[var(--dsw-alias-label-tertiary)]">
            {skillsHeading}
          </h3>
          <ul className="flex flex-wrap gap-1.5">
            {[...skillUsages.entries()].map(([key, skill]) => {
              const agents = [...skill.agents]
                .map((agent) => roleLabels[agent] ?? agent)
                .join(", ");
              return (
                <li
                  className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-base)] px-2 py-1 text-[11px]"
                  key={key}
                  title={`${skill.name} v${skill.version} · ${agents}`}
                >
                  <span className="truncate text-[var(--dsw-alias-label-primary)]">
                    {skill.name}
                  </span>
                  <span className="text-[var(--dsw-alias-label-tertiary)]">
                    · {agents}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {subagents.slice(-2).map((group) => {
        const total = group.agents.length || 1;
        const completed = group.agents.filter(
          (agent) => agent.status === "completed"
        ).length;
        const failed = group.agents.filter(
          (agent) => agent.status === "failed"
        ).length;
        const running = group.agents.filter(
          (agent) => agent.status === "running"
        ).length;
        const active =
          running +
          group.agents.filter((agent) => agent.status === "queued").length;
        const teamLabel =
          currentLang === "en"
            ? "Squad"
            : currentLang === "es"
              ? "Escuadrón"
              : "Équipe";
        const inProgressLabel =
          currentLang === "en"
            ? "in progress"
            : currentLang === "es"
              ? "en curso"
              : "en cours";
        const failedLabel =
          currentLang === "en"
            ? "failed"
            : currentLang === "es"
              ? "fallo"
              : "échec";
        const doneLabel =
          currentLang === "en"
            ? "Completed"
            : currentLang === "es"
              ? "Completado"
              : "Terminé";
        const status = active
          ? `${completed}/${total} · ${running} ${inProgressLabel}`
          : failed
            ? `${completed}/${total} · ${failed} ${failedLabel}${failed > 1 ? "s" : ""}`
            : doneLabel;
        return (
          <details
            className="group/agents rounded-2xl border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-2)]/60"
            key={group.timestamp}
            open={isStreaming}
          >
            <summary className="flex cursor-pointer list-none items-center gap-2.5 px-3.5 py-3 text-[var(--dsw-alias-label-primary)] [&::-webkit-details-marker]:hidden">
              <Users
                aria-hidden="true"
                className="h-4 w-4 text-[var(--dsw-alias-label-tertiary)]"
              />
              <span className="flex-1 text-[13.5px] font-medium">
                {teamLabel}
              </span>
              <span className="text-[12px] text-[var(--dsw-alias-label-tertiary)]">
                {status}
              </span>
            </summary>
            <div aria-hidden="true" className="mx-3.5 flex gap-1">
              {group.agents.map((agent, i) => (
                <span
                  className={`h-[3px] flex-1 rounded-full ${agent.status === "failed" ? "bg-red-400" : agent.status === "queued" ? "bg-[var(--dsw-alias-border-l2)]" : agent.status === "running" ? "animate-pulse" : ""}`}
                  key={agent.id}
                  style={
                    agent.status === "failed" || agent.status === "queued"
                      ? undefined
                      : {
                          background: `rgba(${AGENT_TINTS[i % AGENT_TINTS.length]},${agent.status === "running" ? 0.55 : 1})`,
                        }
                  }
                />
              ))}
            </div>
            {group.objective && (
              <p className="mx-3.5 mt-3 text-[12.5px] leading-snug text-[var(--dsw-alias-label-tertiary)]">
                {group.objective}
              </p>
            )}
            <ul className="space-y-3 px-3.5 pb-3.5 pt-3">
              {group.agents.map((agent, i) => {
                const rgb = AGENT_TINTS[i % AGENT_TINTS.length];
                return (
                  <li className="flex items-start gap-3" key={agent.id}>
                    <span
                      aria-hidden="true"
                      className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[12px] font-medium"
                      style={{
                        background: `rgba(${rgb},0.14)`,
                        color: `rgb(${rgb})`,
                        boxShadow:
                          agent.status === "running"
                            ? `0 0 0 1px rgba(${rgb},0.5), 0 0 16px -2px rgba(${rgb},0.5)`
                            : `0 0 0 1px rgba(${rgb},0.25)`,
                      }}
                    >
                      {agent.name.slice(0, 1).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] text-[var(--dsw-alias-label-primary)]">
                        {agent.name}{" "}
                        <span className="text-[var(--dsw-alias-label-tertiary)]">
                          · {agent.role}
                        </span>
                      </p>
                      <p
                        className={`text-[12.5px] leading-snug ${agent.status === "running" ? "idealy-shimmer-text" : "text-[var(--dsw-alias-label-secondary)]"}`}
                      >
                        {agent.task}
                      </p>
                      {agent.summary && (
                        <p className="mt-1 text-[12.5px] leading-snug text-[var(--dsw-alias-label-tertiary)]">
                          {agent.summary}
                        </p>
                      )}
                    </div>
                    <span className="mt-1 shrink-0">
                      {agent.status === "completed" ? (
                        <Check
                          aria-label="Terminé"
                          className="h-4 w-4 text-[var(--idealy-teal-petrol)]"
                        />
                      ) : agent.status === "failed" ? (
                        <AlertCircle
                          aria-label="Échec"
                          className="h-4 w-4 text-red-400"
                        />
                      ) : agent.status === "running" ? (
                        <LoaderCircle
                          aria-label="En cours"
                          className="h-4 w-4 animate-spin text-[var(--dsw-alias-label-tertiary)]"
                        />
                      ) : (
                        <span
                          aria-label="En attente"
                          className="block h-3.5 w-3.5 rounded-full border border-[var(--dsw-alias-border-l2)]"
                        />
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          </details>
        );
      })}

      {steps.length > 0 && (
        <ol className="relative space-y-2.5">
          {steps.map((step, i) => (
            <li
              className="relative flex min-w-0 items-start gap-3"
              key={step.key}
            >
              {i < steps.length - 1 && (
                <span
                  aria-hidden="true"
                  className="absolute left-[9px] top-5 h-[calc(100%+4px)] w-px bg-[var(--dsw-alias-border-l2)]"
                />
              )}
              <span
                className={`relative z-10 grid h-[19px] w-[19px] shrink-0 place-items-center rounded-full border bg-[var(--dsw-alias-bg-base)] ${step.state === "failed" ? "border-red-400/60 text-red-400" : step.state === "done" ? "border-[var(--idealy-teal-petrol)]/50 text-[var(--idealy-teal-petrol)]" : "border-[var(--dsw-alias-border-l2)] text-[var(--dsw-alias-label-tertiary)]"}`}
              >
                {step.state === "failed" ? (
                  <AlertCircle className="h-3 w-3" />
                ) : step.state === "done" ? (
                  <Check className="h-3 w-3" />
                ) : (
                  <LoaderCircle className="h-3 w-3 animate-spin" />
                )}
              </span>
              <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 pt-px">
                <span
                  className={
                    step.state === "running"
                      ? "idealy-shimmer-text"
                      : "text-[var(--dsw-alias-label-secondary)]"
                  }
                >
                  {step.label}
                </span>
                {step.detail && (
                  <code className="max-w-full truncate rounded-md border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-2)] px-1.5 py-0.5 font-mono text-[11.5px] text-[var(--dsw-alias-label-secondary)]">
                    {step.detail}
                  </code>
                )}
              </span>
            </li>
          ))}
        </ol>
      )}

      {activities
        .filter((activity) => activity.kind === "generateImage" && activity.state === "input-available")
        .map((activity) => {
          const input = activity.input as Record<string, unknown>;
          const prompt =
            typeof input.prompt === "string"
              ? input.prompt
              : typeof input.query === "string"
                ? input.query
                : "";
          const statusLabel =
            currentLang === "en"
              ? "Creating your image"
              : currentLang === "es"
                ? "Creando tu imagen"
                : "Création de votre image";
          const detailLabel =
            currentLang === "en"
              ? "Preparing the visual. The preview will appear here when it is ready."
              : currentLang === "es"
                ? "Préparando el visual. La vista previa aparecerá aquí cuando esté lista."
                : "Préparation du visuel. L’aperçu apparaîtra ici dès qu’il sera prêt.";
          return (
            <section
              aria-label={statusLabel}
              className="max-w-xl overflow-hidden rounded-2xl border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-1)]"
              key={`${activity.toolCallId}-image-progress`}
              role="status"
            >
              <div className="relative flex aspect-[16/9] items-center justify-center overflow-hidden bg-[var(--dsw-alias-bg-layer-2)]">
                <div className="absolute inset-0 animate-pulse bg-[linear-gradient(115deg,transparent_20%,rgba(255,255,255,0.055)_48%,transparent_72%)]" />
                <div className="relative grid h-14 w-14 place-items-center rounded-2xl border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-1)] text-[var(--dsw-alias-label-secondary)] shadow-sm">
                  <Image aria-hidden="true" className="h-6 w-6" />
                  <LoaderCircle aria-hidden="true" className="absolute -right-1.5 -top-1.5 h-4 w-4 animate-spin text-[var(--idealy-teal-petrol)]" />
                </div>
              </div>
              <div className="space-y-1.5 px-3.5 py-3">
                <p className="flex items-center gap-2 text-[13px] font-medium text-[var(--dsw-alias-label-primary)]">
                  {statusLabel}
                  <LoaderCircle aria-hidden="true" className="h-3.5 w-3.5 animate-spin text-[var(--dsw-alias-label-tertiary)]" />
                </p>
                <p className="text-[12px] leading-5 text-[var(--dsw-alias-label-tertiary)]">{detailLabel}</p>
                {prompt ? (
                  <p className="truncate text-[11.5px] text-[var(--dsw-alias-label-secondary)]" title={prompt}>
                    {prompt}
                  </p>
                ) : null}
              </div>
            </section>
          );
        })}

      {activities
        .filter(
          (act) =>
            act.state === "output-available" &&
            (act.kind === "generateImage" ||
              act.kind === "searchImages" ||
              act.kind === "webSearch") &&
            act.output
        )
        .map((act) => {
          const output = act.output as Record<string, unknown>;
          if (act.kind === "generateImage" && Array.isArray(output.images)) {
            const imgs = output.images as Array<{
              url?: string;
              dimensions?: string;
            }>;
            if (!imgs.some((img) => typeof img.url === "string")) return null;
            return (
              <div
                className="grid gap-2 sm:grid-cols-2 max-w-xl"
                key={`${act.toolCallId}-gen-imgs`}
              >
                {imgs.map((img, idx) =>
                  img.url ? (
                    <figure
                      className="overflow-hidden rounded-2xl border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-2)] shadow-sm"
                      key={idx}
                    >
                      <img
                        alt={
                          typeof output.prompt === "string"
                            ? output.prompt
                            : "Image générée"
                        }
                        className="w-full max-h-72 object-cover"
                        loading="lazy"
                        src={img.url}
                      />
                      <figcaption className="flex items-center justify-between gap-2 px-3 py-1.5 text-[11px] text-[var(--dsw-alias-label-secondary)] border-t border-[var(--dsw-alias-border-l1)]">
                        <span className="truncate">
                          {typeof output.provider === "string"
                            ? output.provider
                            : img.dimensions || "Image IA"}
                        </span>
                        <a
                          className="inline-flex items-center gap-1 font-medium text-[var(--idealy-teal-petrol)] hover:underline shrink-0"
                          download={`idealy-image-${idx + 1}.png`}
                          href={img.url}
                          rel="noopener noreferrer"
                          target="_blank"
                        >
                          <Download aria-hidden="true" className="h-3 w-3" />
                          <span>Ouvrir</span>
                        </a>
                      </figcaption>
                    </figure>
                  ) : null
                )}
              </div>
            );
          }

          if (act.kind === "searchImages" && Array.isArray(output.photos)) {
            const photos = (
              output.photos as Array<{
                url?: string;
                src?: string;
                previewUrl?: string;
                alt?: string;
                photographer?: string;
              }>
            ).slice(0, 6);
            if (!photos.length) return null;
            return (
              <div
                className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-w-2xl"
                key={`${act.toolCallId}-pexels`}
              >
                {photos.map((photo, idx) => {
                  const imgSrc = photo.previewUrl || photo.src || photo.url;
                  if (!imgSrc) return null;
                  return (
                    <a
                      className="group overflow-hidden rounded-xl border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-2)] transition-transform hover:-translate-y-0.5"
                      href={photo.url || imgSrc}
                      key={idx}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      <img
                        alt={photo.alt || "Photo Pexels"}
                        className="aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        loading="lazy"
                        src={imgSrc}
                      />
                      {photo.photographer && (
                        <div className="flex items-center justify-between gap-1 px-2 py-1 text-[10px] text-[var(--dsw-alias-label-tertiary)] truncate">
                          <span className="truncate">{photo.photographer}</span>
                          <ExternalLink className="h-2.5 w-2.5 shrink-0 opacity-70" />
                        </div>
                      )}
                    </a>
                  );
                })}
              </div>
            );
          }

          if (act.kind === "webSearch" && Array.isArray(output.results)) {
            const results = (
              output.results as Array<{
                title?: string;
                url?: string;
                snippet?: string;
              }>
            )
              .filter((r) => typeof r.url === "string")
              .slice(0, 5);
            if (!results.length) return null;
            return (
              <div
                className="flex flex-wrap gap-1.5"
                key={`${act.toolCallId}-sources`}
              >
                {results.map((item, idx) => {
                  let host = item.url || "";
                  try {
                    host = new URL(host).hostname.replace(/^www\./, "");
                  } catch {
                    // keep fallback
                  }
                  return (
                    <a
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-2)]/80 px-2.5 py-1 text-[11px] font-medium text-[var(--dsw-alias-label-secondary)] hover:border-[var(--idealy-teal-petrol)]/50 hover:text-[var(--dsw-alias-label-primary)] transition-colors max-w-[240px]"
                      href={item.url}
                      key={idx}
                      rel="noopener noreferrer"
                      target="_blank"
                      title={item.title || item.url}
                    >
                      <Globe
                        aria-hidden="true"
                        className="h-3 w-3 shrink-0 text-[var(--idealy-teal-petrol)]"
                      />
                      <span className="truncate">{item.title || host}</span>
                      <ExternalLink
                        aria-hidden="true"
                        className="h-2.5 w-2.5 shrink-0 opacity-60"
                      />
                    </a>
                  );
                })}
              </div>
            );
          }

          return null;
        })}

      {activities
        .filter(
          (act) => act.kind === "renderWidget" && (act.output || act.input)
        )
        .map((act) => {
          const payload = (act.output || act.input) as Record<string, unknown>;
          const widgetType = String(payload.type || "chart");
          const widgetTitle = String(payload.title || "Données interactives");
          const widgetSubtitle =
            typeof payload.subtitle === "string" ? payload.subtitle : undefined;
          const widgetData = (
            payload.data && typeof payload.data === "object"
              ? payload.data
              : payload
          ) as Record<string, unknown>;
          return (
            <GenerativeUIWidget
              key={act.toolCallId}
              type={widgetType}
              title={widgetTitle}
              subtitle={widgetSubtitle}
              data={widgetData}
            />
          );
        })}
    </div>
  );
};

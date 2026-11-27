import { extractJsonObject } from "./tolerantParsing.ts";

export type MissionArchitecture = {
  backend?: string;
  database?: string;
  frontend?: string;
  packageManager?: string;
  rationale?: string;
  runtimeNeeds?: string[];
  supportingLanguages?: string[];
};

export type MissionPlanAgent = {
  name: string;
  responsibility: string;
  result: string;
};

export type MissionPlan = {
  agents: MissionPlanAgent[];
  architecture?: MissionArchitecture;
  intention: string;
  nextStep: string;
  projectKind: string;
  v1Scope: string;
};

function boundedText(value: unknown, fallback: string, max = 1_000): string {
  if (typeof value !== "string" || !value.trim()) return fallback;
  return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, " ").trim().slice(0, max);
}

function textList(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const items = value
    .filter((item): item is string => typeof item === "string" && Boolean(item.trim()))
    .map((item) => item.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 180))
    .filter(Boolean)
    .slice(0, 8);
  return items.length ? items : undefined;
}

function parseArchitecture(value: unknown): MissionArchitecture | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const source = value as Record<string, unknown>;
  const architecture: MissionArchitecture = {};
  for (const key of ["frontend", "backend", "database", "packageManager", "rationale"] as const) {
    const result = boundedText(source[key], "", key === "rationale" ? 500 : 180);
    if (result) architecture[key] = result;
  }
  const supportingLanguages = textList(source.supportingLanguages);
  const runtimeNeeds = textList(source.runtimeNeeds);
  if (supportingLanguages) architecture.supportingLanguages = supportingLanguages;
  if (runtimeNeeds) architecture.runtimeNeeds = runtimeNeeds;
  return Object.keys(architecture).length ? architecture : undefined;
}

/** Parse and bound the chief agent's structured plan while preserving its architecture decision. */
export function parseMissionPlan(content: unknown): MissionPlan | null {
  if (typeof content !== "string") return null;
  const extracted = extractJsonObject(content);
  if (!extracted || typeof extracted !== "object" || Array.isArray(extracted)) return null;

  const value = extracted as Record<string, unknown>;
  if (!Array.isArray(value.agents)) return null;
  const agents = value.agents
    .filter((agent): agent is Record<string, unknown> => Boolean(agent && typeof agent === "object" && !Array.isArray(agent)))
    .map((agent) => ({
      name: boundedText(agent.name, "", 80),
      responsibility: boundedText(agent.responsibility, "", 400),
      result: boundedText(agent.result, "", 400),
    }))
    .filter((agent) => agent.name && agent.responsibility && agent.result)
    .slice(0, 8);
  if (!agents.length) return null;

  const architecture = parseArchitecture(value.architecture);
  return {
    projectKind: boundedText(value.projectKind, "application à préciser", 240),
    intention: boundedText(value.intention, "clarifier le résultat attendu"),
    v1Scope: boundedText(value.v1Scope, "premier parcours utilisable"),
    ...(architecture ? { architecture } : {}),
    agents,
    nextStep: boundedText(value.nextStep, "valider le plan avant la construction"),
  };
}

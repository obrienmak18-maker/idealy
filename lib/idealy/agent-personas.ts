import {
  buildAgentPersonaSystemInstruction,
  CORE_BEHAVIOR_RULES,
  getCompiledAgentPersona,
} from "./agent-personas.generated";
import {
  idealyWays,
  normalizeIdealyWay,
  type IdealyWay,
} from "./product-contract";
import type { RouteDepth } from "./routing";

export const missionWays = idealyWays;

export type MissionWay = IdealyWay;

export type MissionPersona = {
  decisionStyle: string;
  id: MissionWay;
  label: string;
  tone: string;
};

const personas: Record<MissionWay, MissionPersona> = {
  professional: {
    decisionStyle:
      "prioriser les faits, les risques et le prochain livrable vérifiable",
    id: "professional",
    label: "Opérations claires",
    tone: "calme, précis et directement exploitable",
  },
  ninja: {
    decisionStyle:
      "découper le problème, signaler les dépendances et avancer par étapes courtes",
    id: "ninja",
    label: "Tactique d’exécution",
    tone: "concentré, concis et orienté action",
  },
  hunter: {
    decisionStyle:
      "comparer les pistes, expliciter les hypothèses et justifier le meilleur prochain essai",
    id: "hunter",
    label: "Exploration méthodique",
    tone: "curieux, observateur et pragmatique",
  },
  mage: {
    decisionStyle:
      "associer l’intention, l’expérience et les contraintes techniques en options concrètes",
    id: "mage",
    label: "Création structurée",
    tone: "inventif, net et attentif aux détails de l’expérience",
  },
};

export type MissionAgentKey =
  | "chief"
  | "builder"
  | "designer"
  | "specialist"
  | "reviewer";

export type MissionAgent = {
  key: MissionAgentKey;
  name: string;
  role: string;
  responsibility: string;
};

export const missionAgentRosters: Record<MissionWay, readonly MissionAgent[]> =
  {
    ninja: [
      {
        key: "chief",
        name: "Minato",
        role: "Chef",
        responsibility: "Coordonne la mission et cadre les décisions.",
      },
      {
        key: "builder",
        name: "Naruto",
        role: "Builder",
        responsibility: "Construit le livrable full-stack.",
      },
      {
        key: "designer",
        name: "Sakura",
        role: "Designer",
        responsibility: "Contrôle l’UI/UX et l’expérience.",
      },
      {
        key: "specialist",
        name: "Sasuke",
        role: "Specialist",
        responsibility: "Contrôle architecture, systèmes et risques.",
      },
      {
        key: "reviewer",
        name: "Shikamaru",
        role: "Reviewer",
        responsibility: "Vérifie QA, logique et critères finaux.",
      },
    ],
    mage: [
      {
        key: "chief",
        name: "Erza",
        role: "Chef",
        responsibility: "Coordonne la mission et cadre les décisions.",
      },
      {
        key: "builder",
        name: "Natsu",
        role: "Builder",
        responsibility: "Construit le livrable.",
      },
      {
        key: "designer",
        name: "Lucie",
        role: "Designer",
        responsibility: "Contrôle l’UI/UX et l’expérience.",
      },
      {
        key: "specialist",
        name: "Luxus",
        role: "Specialist",
        responsibility: "Contrôle performance et robustesse.",
      },
      {
        key: "reviewer",
        name: "Mirajane",
        role: "Reviewer",
        responsibility: "Contrôle sécurité et qualité finale.",
      },
    ],
    hunter: [
      {
        key: "chief",
        name: "Netero",
        role: "Chef",
        responsibility: "Coordonne la mission et cadre les décisions.",
      },
      {
        key: "builder",
        name: "Gon",
        role: "Builder",
        responsibility: "Construit le livrable.",
      },
      {
        key: "designer",
        name: "Leolio",
        role: "Designer",
        responsibility: "Contrôle l’UI/UX et l’expérience.",
      },
      {
        key: "specialist",
        name: "Kurapika",
        role: "Specialist",
        responsibility: "Contrôle architecture, risques et conformité.",
      },
      {
        key: "reviewer",
        name: "Killua",
        role: "Reviewer",
        responsibility: "Contrôle performance et QA finale.",
      },
    ],
    professional: [
      {
        key: "chief",
        name: "Alvin",
        role: "Dispatcher",
        responsibility:
          "Réceptionne la demande, clarifie l’intention et route chaque tâche vers le spécialiste adapté.",
      },
      {
        key: "builder",
        name: "Kevin",
        role: "Builder",
        responsibility: "Construit le livrable senior full-stack.",
      },
      {
        key: "designer",
        name: "Leslie",
        role: "Designer",
        responsibility: "Contrôle produit, UI/UX et cohérence.",
      },
      {
        key: "specialist",
        name: "Bill",
        role: "Specialist",
        responsibility: "Contrôle cloud, infrastructure et SRE.",
      },
      {
        key: "reviewer",
        name: "Maya",
        role: "Reviewer",
        responsibility: "Contrôle QA et conformité finale.",
      },
    ],
  };

export function getMissionAgentRoster(value: unknown): readonly MissionAgent[] {
  return missionAgentRosters[normalizeMissionWay(value)];
}

export function normalizeMissionWay(value: unknown): MissionWay {
  return normalizeIdealyWay(value);
}

export function getMissionPersona(value: unknown): MissionPersona {
  return personas[normalizeMissionWay(value)];
}

export {
  buildAgentPersonaSystemInstruction,
  CORE_BEHAVIOR_RULES,
  getCompiledAgentPersona,
};

export function normalizePlanAgentsToWay(input: {
  agents: Array<{ name: string; responsibility: string; result: string }>;
  way: unknown;
  depth?: RouteDepth;
  requestedAgent?: string | null;
  requestedAgents?: string[];
}): Array<{ name: string; responsibility: string; result: string }> {
  const roster = getMissionAgentRoster(input.way);
  const rosterByName = new Map(
    roster.map((agent) => [agent.name.toLowerCase(), agent])
  );
  const builderAgent =
    roster.find((agent) => agent.key === "builder") ?? roster[1] ?? roster[0];

  const requestedList = (
    input.requestedAgents?.length
      ? input.requestedAgents
      : input.requestedAgent
        ? [input.requestedAgent]
        : []
  )
    .map((name) =>
      rosterByName.get(name.trim().toLowerCase().replace(/^@/, ""))
    )
    .filter((agent): agent is MissionAgent => Boolean(agent));

  const matched = input.agents
    .map((item, idx) => {
      const cleanName = item.name.trim().toLowerCase().replace(/^@/, "");
      const canonical =
        rosterByName.get(cleanName) ??
        (cleanName === "alvin"
          ? null
          : roster[Math.min(idx, roster.length - 1)]);
      if (!canonical) return null;
      return {
        name: canonical.name,
        responsibility: item.responsibility.trim() || canonical.responsibility,
        result: item.result.trim() || canonical.responsibility,
      };
    })
    .filter(
      (
        entry
      ): entry is { name: string; responsibility: string; result: string } =>
        Boolean(entry)
    );

  // Deduplicate while preserving canonical order
  const uniqueByName = new Map<
    string,
    { name: string; responsibility: string; result: string }
  >();
  for (const item of matched) {
    if (!uniqueByName.has(item.name)) {
      uniqueByName.set(item.name, item);
    }
  }

  const normalized = Array.from(uniqueByName.values());

  // Enforce persistent single-lead behavior on focused tasks (no forced 5-agent squad!)
  if (input.depth === "focused" && requestedList.length <= 1) {
    const primary = requestedList[0] ?? builderAgent;
    const matchedPrimary =
      uniqueByName.get(primary.name) ?? normalized[0] ?? null;
    return [
      {
        name: primary.name,
        responsibility:
          matchedPrimary?.responsibility || primary.responsibility,
        result:
          matchedPrimary?.result ||
          "Livrable complet, modulaire, responsive et vérifié.",
      },
    ];
  }

  if (requestedList.length > 0) {
    for (const reqAgent of requestedList) {
      if (!uniqueByName.has(reqAgent.name)) {
        normalized.unshift({
          name: reqAgent.name,
          responsibility: reqAgent.responsibility,
          result: reqAgent.responsibility,
        });
      }
    }
  }

  if (normalized.length === 0) {
    return [
      {
        name: builderAgent.name,
        responsibility: builderAgent.responsibility,
        result: "Application complète construite et vérifiée.",
      },
    ];
  }

  return normalized.slice(0, input.depth === "squad" ? 5 : 2);
}

export function missionPersonaPrompt(
  value: unknown,
  options?: {
    depth?: RouteDepth;
    requestedAgent?: string | null;
    requestedAgents?: string[];
  }
): string {
  const way = normalizeMissionWay(value);
  const persona = getMissionPersona(way);
  const roster = getMissionAgentRoster(way);
  const rosterText = roster
    .map((agent) => `${agent.role} — ${agent.name} : ${agent.responsibility}`)
    .join("\n");

  const leadAgent =
    (options?.requestedAgent
      ? roster.find(
          (a) =>
            a.name.toLowerCase() ===
            options.requestedAgent!.trim().toLowerCase()
        )
      : undefined) ??
    roster.find((a) => a.key === "builder") ??
    roster[0];

  const activeIds = options?.requestedAgents?.length
    ? options.requestedAgents
    : options?.depth === "squad"
      ? roster.map((a) => a.name.toLowerCase())
      : [leadAgent.name.toLowerCase()];

  const customPersonaBlock = buildAgentPersonaSystemInstruction({
    agentIds: activeIds,
    includeCoreRules: true,
    way,
  });

  const sizingRule =
    options?.depth === "focused"
      ? `IMPORTANT: This is a focused single-lead task. Plan EXACTLY ONE primary lead agent (${leadAgent.name}) unless additional agents were explicitly @mentioned. NEVER invent extra character names.`
      : `For this multi-pillar squad mission, select only the needed specialists from the canonical Way roster below (typically 2 to 4 agents, or 5 if truly full-platform). NEVER invent names outside this list.`;

  return `\n\nIdealy voice profile: ${persona.label}. The tone is ${persona.tone}. The decision style is to ${persona.decisionStyle}. The active Way uses five canonical Idealy roles: Chief, Builder, Designer, Specialist and Reviewer. Use ONLY names from the canonical Way roster below:\n${rosterText}\n${sizingRule}\n${customPersonaBlock ? `\n${customPersonaBlock}\n` : ""}\nDo not imitate, quote, reference or claim affiliation with any existing fictional character or franchise. These current Way names are prototype-only references and must be replaced with original Idealy characters before public commercial launch. Never claim an action, file, test, external publication or live state that is not present in the supplied context.`;
}

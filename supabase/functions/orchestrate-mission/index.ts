import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { authenticate } from "./auth.ts";
import { corsResponse, optionsResponse } from "./cors.ts";
import { extractJsonObject } from "../_shared/tolerantParsing.ts";
import {
  buildRuntimeSkillUsage,
  formatRuntimeSkillInstructions,
  inferRuntimeSkillCategories,
  loadRuntimeSkillInstructions,
  selectRuntimeSkills,
  type RuntimeAgentRole,
  type RuntimeSkillLoad,
} from "../_shared/runtimeSkillRegistry.ts";
import {
  createNextScaffold,
  createIdealyProjectContext,
  createReactViteScaffold,
  decideProjectScaffold,
  scaffoldBuilderInstructions,
  type ProjectScaffoldFramework,
} from "../_shared/projectScaffold.ts";
import type { MissionArchitecture } from "../_shared/missionPlan.ts";
import { buildAgentPersonaSystemInstruction } from "../_shared/agentPersonas.generated.ts";

type SquadRequest = {
  idempotencyKey?: unknown;
  missionId?: unknown;
};

type MissionPlan = {
  agents?: unknown[];
  architecture?: MissionArchitecture;
  framework?: unknown;
  intention?: string;
  nextStep?: string;
  projectKind?: string;
  technology?: unknown;
  techStack?: unknown;
  v1Scope?: string;
};

type AgentKey = "chief" | "builder" | "designer" | "specialist" | "reviewer";

type AgentDefinition = {
  key: AgentKey;
  name: string;
  role: string;
};

const MAX_REVIEW_ITERATIONS = 3;
const SQUAD_POWER_POINTS = 50;

const WAY_AGENTS: Record<string, AgentDefinition[]> = {
  ninja: [
    { key: "chief", name: "Minato", role: "Chef de mission et coordination stratégique" },
    { key: "builder", name: "Naruto", role: "Construction full-stack et implémentation" },
    { key: "designer", name: "Sakura", role: "UI/UX, expérience et qualité visuelle" },
    { key: "specialist", name: "Sasuke", role: "Architecture, systèmes et risques techniques" },
    { key: "reviewer", name: "Shikamaru", role: "Tactique, QA et vérification finale" },
  ],
  mage: [
    { key: "chief", name: "Erza", role: "Chef de mission et coordination stratégique" },
    { key: "builder", name: "Natsu", role: "Construction et implémentation" },
    { key: "designer", name: "Lucie", role: "UI/UX et expérience produit" },
    { key: "specialist", name: "Luxus", role: "Performance et robustesse technique" },
    { key: "reviewer", name: "Mirajane", role: "Sécurité, qualité et vérification finale" },
  ],
  hunter: [
    { key: "chief", name: "Netero", role: "Chef de mission et coordination stratégique" },
    { key: "builder", name: "Gon", role: "Construction et implémentation" },
    { key: "designer", name: "Leolio", role: "UI/UX et expérience produit" },
    { key: "specialist", name: "Kurapika", role: "Architecture, risques et conformité technique" },
    { key: "reviewer", name: "Killua", role: "Performance, QA et vérification finale" },
  ],
  professional: [
    { key: "chief", name: "Alvin", role: "Dispatcher universel, qualification et routage de mission" },
    { key: "builder", name: "Kevin", role: "Construction senior full-stack" },
    { key: "designer", name: "Leslie", role: "Produit, UI/UX et cohérence d’expérience" },
    { key: "specialist", name: "Bill", role: "Cloud, infrastructure et SRE" },
    { key: "reviewer", name: "Maya", role: "QA, conformité et vérification finale" },
  ],
};

function getWayAgents(way: unknown): AgentDefinition[] {
  const key = typeof way === "string" ? way.toLowerCase() : "";
  return WAY_AGENTS[key] ?? WAY_AGENTS.professional;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const RUN_KEY_PATTERN = /^[a-zA-Z0-9:_-]{16,180}$/;
const PROCESS_FUNCTION = "process-ai-request";

function powerDepletionMessage(way: unknown) {
  const resources: Record<string, string> = {
    hunter: "Nen",
    mage: "Mana",
    ninja: "Chakra",
    professional: "Énergie",
  };
  return `Votre ${resources[typeof way === "string" ? way : ""] ?? "Power"} est épuisé.`;
}

function voiceDirection(way: unknown) {
  const profiles: Record<string, string> = {
    hunter: "Voix d’exploration méthodique : comparer les pistes, expliciter les hypothèses et annoncer le prochain essai vérifiable.",
    mage: "Voix de création structurée : être inventif sans sacrifier les contraintes, les fichiers attendus ou les faits observables.",
    ninja: "Voix tactique : être concis, découper les dépendances et avancer par étapes courtes et contrôlées.",
    professional: "Voix opérationnelle : être calme, précis, centré sur les faits, les risques et le prochain livrable vérifiable.",
  };
  return `${profiles[typeof way === "string" ? way : ""] ?? profiles.professional} Ne pas imiter, citer ou revendiquer l’identité d’un personnage ou d’une franchise existante. Ne jamais annoncer une action, un test, une publication ou un état live non observé.`;
}

async function sha256(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function summary(value: unknown) {
  const serialized = JSON.stringify(value ?? {});
  return {
    preview: serialized.slice(0, 24_000),
    truncated: serialized.length > 24_000,
  };
}

function isMissionPlan(value: unknown): value is MissionPlan & { agents: unknown[] } {
  if (!value || typeof value !== "object") return false;
  const candidate = value as MissionPlan;
  return Array.isArray(candidate.agents) && candidate.agents.length > 0;
}

type ReviewerDiagnostic = {
  evidence: string;
  expectedBehavior: string;
  file: string;
  location: string;
  problem: string;
  severity: "critical" | "warning" | "info";
  suggestedCorrection: string;
};

function parseReviewerDecision(value: unknown): {
  reviewStatus: "PASS" | "FAIL";
  diagnostics: ReviewerDiagnostic[];
} {
  const raw = value && typeof value === "object" && typeof (value as Record<string, unknown>).message === "string"
    ? String((value as Record<string, unknown>).message)
    : "";
  try {
    // Tolerate prose or fences around the JSON verdict.
    const parsed = extractJsonObject(raw) as { reviewStatus?: unknown; diagnostics?: unknown } | null;
    if (!parsed) throw new Error("reviewer_not_json");
    const diagnostics = Array.isArray(parsed.diagnostics)
      ? parsed.diagnostics.filter(
          (item): item is ReviewerDiagnostic =>
            Boolean(
              item &&
                typeof item === "object" &&
                typeof (item as Record<string, unknown>).problem === "string" &&
                typeof (item as Record<string, unknown>).severity === "string",
            ),
        )
      : [];
    return {
      diagnostics,
      reviewStatus:
        parsed.reviewStatus === "PASS" ||
        (parsed.reviewStatus !== "FAIL" &&
          diagnostics.every((diagnostic) => diagnostic.severity !== "critical"))
          ? "PASS"
          : "FAIL",
    };
  } catch {
    if (/\b(?:PASS|PASSED|LGTM|APPROUV[ÉE]|VALID[ÉE])\b/i.test(raw) && !/\bFAIL\b/i.test(raw)) {
      return { diagnostics: [], reviewStatus: "PASS" };
    }
    return {
      diagnostics: [{
        evidence: raw.slice(0, 2000) || "Réponse Reviewer vide ou non JSON.",
        expectedBehavior: "Le Reviewer doit renvoyer un JSON structuré avec reviewStatus=PASS ou FAIL.",
        file: "",
        location: "",
        problem: "Réponse Reviewer non conforme au contrat de validation.",
        severity: "critical",
        suggestedCorrection: "Relancer l’itération avec un rapport Reviewer JSON strict.",
      }],
      reviewStatus: "FAIL",
    };
  }
}

function validateWorkspaceStructure(
  files: Array<{ checksum: string | null; content: string | null; path: string; status: string }>,
  expectedFramework: ProjectScaffoldFramework | null = "react-vite-typescript",
) {
  const idealyPaths = [
    ".idealy/project.json",
    ".idealy/rules.md",
    ".idealy/architecture.md",
    ".idealy/decisions.md",
    ".idealy/design-system.md",
    ".idealy/progress.md",
  ];
  const expectedPaths = expectedFramework === "react-vite-typescript"
    ? [
        "package.json",
        "index.html",
        "vite.config.ts",
        "tsconfig.json",
        "tailwind.config.ts",
        "src/main.tsx",
        "src/App.tsx",
        "src/styles.css",
        ...idealyPaths,
      ]
    : expectedFramework === "nextjs-react-typescript"
      ? [
          "package.json",
          "tsconfig.json",
          "next.config.ts",
          "tailwind.config.ts",
          ...idealyPaths,
        ]
      : idealyPaths;
  const savedPaths = new Set(files.map((file) => file.path));
  const missing = expectedPaths.filter((path) => !savedPaths.has(path));

  if (expectedFramework === "nextjs-react-typescript") {
    const hasLayout = savedPaths.has("app/layout.tsx") || savedPaths.has("src/app/layout.tsx");
    const hasPage = savedPaths.has("app/page.tsx") || savedPaths.has("src/app/page.tsx");
    const hasGlobals = savedPaths.has("app/globals.css") || savedPaths.has("src/app/globals.css");
    if (!hasLayout) missing.push("app/layout.tsx");
    if (!hasPage) missing.push("app/page.tsx");
    if (!hasGlobals) missing.push("app/globals.css");
  }

  const invalid = files
    .filter((file) => !file.checksum || file.status !== "saved" || !file.content?.trim() || file.path.startsWith("/") || file.path.includes(".."))
    .map((file) => file.path);

  const errors: ReviewerDiagnostic[] = [];
  const manifest = files.find((file) => file.path === "package.json");
  if (manifest) {
    try {
      const parsed = JSON.parse(manifest.content ?? "") as { scripts?: Record<string, unknown> };
      if (typeof parsed.scripts?.build !== "string" || !parsed.scripts.build.trim()) {
        throw new Error("missing_build_script");
      }
    } catch {
      errors.push({
        evidence: "Le contenu enregistré ne peut pas être analysé par JSON.parse.",
        expectedBehavior: "package.json doit être un manifeste JSON valide avec un script build non vide.",
        file: "package.json",
        location: "root",
        problem: "Le package.json généré n’est pas un JSON valide ou ne définit pas scripts.build.",
        severity: "critical",
        suggestedCorrection: "Réécrire package.json comme un objet JSON brut valide; ne pas sérialiser le fichier une seconde fois.",
      });
    }
  }

  const appSourceFiles = files.filter((file) => !file.path.startsWith(".idealy/"));
  if (appSourceFiles.length < 2) {
    errors.push({
      evidence: `Nombre de fichiers applicatifs hors .idealy : ${appSourceFiles.length}`,
      expectedBehavior: "Le workspace doit contenir une véritable architecture multifichiers exécutable, et jamais un seul HTML isolé.",
      file: appSourceFiles[0]?.path ?? "",
      location: "workspace",
      problem: "Génération insuffisante : l’application ne contient pas assez de fichiers source modulaires.",
      severity: "critical",
      suggestedCorrection: "Générer le manifeste, les routes, les composants et les styles natifs de la stack choisie.",
    });
  }

  for (const file of appSourceFiles) {
    if (/\.(?:tsx?|jsx?|vue|svelte|astro|py)$/i.test(file.path) && file.content) {
      if (/@idealy-scaffold-stub/.test(file.content)) {
        errors.push({
          evidence: `Stub d'amorçage encore présent dans ${file.path}`,
          expectedBehavior: `${file.path} doit implémenter le produit réel demandé par l'utilisateur, et non conserver le squelette d'amorçage.`,
          file: file.path,
          location: "entrypoint",
          problem: `${file.path} contient encore le squelette d'amorçage au lieu de l'application complète.`,
          severity: "critical",
          suggestedCorrection: `Réécrire ${file.path} avec une vraie interface complète, des sections métier crédibles et aucun marqueur @idealy-scaffold-stub.`,
        });
      }
      if (/(?:\/\/|#)\s*(?:TODO:\s*implement|add logic here|rest of code remains the same|le reste du code)/i.test(file.content)) {
        errors.push({
          evidence: `Placeholder détecté dans ${file.path}`,
          expectedBehavior: "Chaque fichier source doit être complet, sans commentaire placeholder ou troncature.",
          file: file.path,
          location: "body",
          problem: `Contenu incomplet (placeholder) détecté dans ${file.path}.`,
          severity: "critical",
          suggestedCorrection: `Réécrire ${file.path} avec son implémentation complète et fonctionnelle.`,
        });
      }
    }
  }

  for (const m of missing) {
    errors.push({
      evidence: `Fichiers enregistrés : ${Array.from(savedPaths).slice(0, 10).join(", ") || "aucun fichier"}`,
      expectedBehavior: `Le fichier ${m} doit être généré à la racine du workspace.`,
      file: m,
      location: "root",
      problem: `Fichier manifeste ou point d'entrée manquant : ${m}`,
      severity: "critical",
      suggestedCorrection: `Générer un fichier ${m} valide et complet pour l'application.`,
    });
  }

  for (const inv of invalid) {
    errors.push({
      evidence: `Chemin : ${inv}`,
      expectedBehavior: "Tous les chemins doivent être relatifs, sans '..' ni préfixe '/'.",
      file: inv,
      location: inv,
      problem: `Fichier avec chemin non sécurisé ou intégrité corrompue : ${inv}`,
      severity: "critical",
      suggestedCorrection: "Nettoyer le nom du fichier et recalculer le checksum sha256.",
    });
  }

  const isPassing = missing.length === 0 && invalid.length === 0 && files.length > 0 && errors.length === 0;

  return {
    checks: { expectedFramework, expectedPaths, savedFileCount: files.length },
    errors,
    files: files.map((file) => ({ path: file.path, status: file.status })),
    invalid,
    missing,
    source: "structural-preflight",
    status: isPassing ? ("passed" as const) : ("needs-fix" as const),
  };
}

async function invokeProcess(input: {
  authorization: string;
  body: Record<string, unknown>;
  supabaseUrl: string;
  anonKey: string;
}) {
  const response = await fetch(`${input.supabaseUrl}/functions/v1/${PROCESS_FUNCTION}`, {
    method: "POST",
    headers: {
      Authorization: input.authorization,
      apikey: input.anonKey,
      "Content-Type": "application/json",
      "x-client-info": "idealy-mission-orchestrator",
    },
    body: JSON.stringify(input.body),
  });
  const contentType = response.headers.get("content-type") ?? "";
  if (!response.ok) {
    const payload = await response.text();
    throw new Error(`AGENT_UPSTREAM_${response.status}:${payload.slice(0, 240)}`);
  }
  if (contentType.includes("text/event-stream")) {
    const stream = await response.text();
    if (stream.includes('"eventType":"mission_error"')) {
      throw new Error("BUILDER_WORKSPACE_FAILED");
    }
    return { stream: true, text: stream.slice(-1000) };
  }
  return (await response.json()) as Record<string, unknown>;
}

async function appendEvent(
  admin: ReturnType<typeof createClient>,
  eventType: string,
  missionId: string,
  idempotencyKey: string,
  payload: Record<string, unknown>,
) {
  const { error } = await admin.rpc("append_mission_file_event", {
    p_event_type: eventType,
    p_file_version: null,
    p_idempotency_key: idempotencyKey,
    p_mission_id: missionId,
    p_path: null,
    p_payload: payload,
  });
  if (error) throw new Error(`EVENT_PERSISTENCE_FAILED:${error.message}`);
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return optionsResponse(request);
  if (request.method !== "POST") return corsResponse({ error: "Method not allowed" }, 405, request);

  const auth = await authenticate(request);
  if ("error" in auth) return corsResponse({ error: auth.error }, auth.status, request);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const authorization = request.headers.get("Authorization") ?? "";
  if (!supabaseUrl || !anonKey || !serviceRoleKey || !authorization.startsWith("Bearer ")) {
    return corsResponse({ error: "Mission orchestration server configuration is incomplete." }, 500, request);
  }

  const body = (await request.json().catch(() => null)) as SquadRequest | null;
  const missionId = typeof body?.missionId === "string" ? body.missionId : "";
  const runKey = typeof body?.idempotencyKey === "string" ? body.idempotencyKey.trim() : "";
  if (!UUID_PATTERN.test(missionId) || !RUN_KEY_PATTERN.test(runKey)) {
    return corsResponse({ error: "missionId and an idempotencyKey of 16 to 180 safe characters are required." }, 400, request);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey);
  const { data: mission, error: missionError } = await admin
    .from("missions")
    .select("id,title,brief,contracts,dna,status,way")
    .eq("id", missionId)
    .eq("user_id", auth.user.id)
    .maybeSingle();
  if (missionError) return corsResponse({ error: "Unable to read mission." }, 500, request);
  if (!mission) return corsResponse({ error: "Mission not found." }, 404, request);

  const { data: existingRuns, error: existingError } = await admin
    .from("mission_agent_runs")
    .select("id,agent_key,agent_name,agent_role,status,output_summary,error_code")
    .eq("mission_id", missionId)
    .eq("run_key", runKey)
    .order("step_index");
  if (existingError) return corsResponse({ error: "Unable to read existing mission run." }, 500, request);
  if (existingRuns?.length) {
    return corsResponse({ missionId, runKey, runs: existingRuns, reused: true }, 200, request);
  }

  const missionContext = JSON.stringify({
    brief: mission.brief ?? {},
    contracts: mission.contracts ?? {},
    dna: mission.dna ?? {},
    title: mission.title,
  }).slice(0, 18_000);
  const missionVoice = voiceDirection(mission.way);
  const inputDigest = await sha256(missionContext);
  const allWayAgents = getWayAgents(mission.way);
  // Routage : une mission ciblée confie la continuité à un seul Lead Builder (10 Power) ;
  // sans décision explicite, l'escouade complète reste le comportement par défaut (50 Power).
  const routeDepth = (mission.dna as { route?: { depth?: unknown } } | null)?.route?.depth;
  const focusedRun = routeDepth === "focused" && isMissionPlan((mission.dna as { plan?: unknown } | null)?.plan);
  const wayAgents = focusedRun
    ? allWayAgents.filter((agent) => agent.key === "builder")
    : allWayAgents;
  const { error: insertError } = await admin.from("mission_agent_runs").insert(
    wayAgents.map((agent, index) => ({
      agent_key: agent.key,
      agent_name: agent.name,
      agent_role: agent.role,
      input_digest: inputDigest,
      mission_id: missionId,
      run_key: runKey,
      step_index: index + 1,
      user_id: auth.user.id,
    })),
  );
  if (insertError) return corsResponse({ error: "Unable to reserve mission run." }, 409, request);

  const squadPowerPoints = focusedRun ? 10 : SQUAD_POWER_POINTS;
  const powerOperation = focusedRun ? "mission_simple" : "mission_squad";
  const powerReservationKey = `${runKey}:power:mission_squad:reserve`;
  const { data: powerReservation, error: powerReservationError } = await admin.rpc("reserve_power_points", {
    p_user_id: auth.user.id,
    p_operation: powerOperation,
    p_reserved_points: squadPowerPoints,
    p_idempotency_key: powerReservationKey,
    p_mission_id: missionId,
    p_metadata: { actionType: powerOperation, source: "orchestrate-mission", runKey },
  });
  if (powerReservationError) {
    await admin.from("mission_agent_runs").delete().eq("mission_id", missionId).eq("run_key", runKey);
    if (powerReservationError.message.includes("Insufficient Power")) {
      return corsResponse({
        error: powerDepletionMessage(mission.way),
        code: "POWER_DEPLETED",
      }, 402, request);
    }
    console.error("Power reservation failed before mission squad", powerReservationError);
    return corsResponse({ error: "La puissance Idealy est momentanément indisponible." }, 503, request);
  }

  const rawReservation = Array.isArray(powerReservation) ? powerReservation[0] : powerReservation;
  const reservation = rawReservation && typeof rawReservation === "object"
    ? (rawReservation as Record<string, unknown>)
    : {};
  const reservationId = typeof reservation.reservation_id === "string" ? reservation.reservation_id : null;
  if (!reservationId) {
    try {
      await admin.rpc("release_power_reservation", {
        p_idempotency_key: powerReservationKey,
        p_reason: "missing_reservation_id",
      });
    } catch (releaseError) {
      console.error("Power reservation release failed", releaseError);
    }
    await admin.from("mission_agent_runs").delete().eq("mission_id", missionId).eq("run_key", runKey);
    return corsResponse({ error: "La réservation Power n’a pas pu être confirmée." }, 503, request);
  }

  await appendEvent(admin, "power_reserved", missionId, `${runKey}:power:reserved`, {
    actionType: powerOperation,
    amountReserved: squadPowerPoints,
    reservationId,
    runKey,
    source: "orchestrate-mission",
  });

  let powerReservationHeld = true;
  let activeAgent: AgentDefinition | null = null;
  const updateRun = async (
    agentKey: AgentKey,
    values: Record<string, unknown>,
  ) => {
    const { error } = await admin.from("mission_agent_runs")
      .update(values)
      .eq("mission_id", missionId)
      .eq("run_key", runKey)
      .eq("agent_key", agentKey);
    if (error) throw new Error(`RUN_PERSISTENCE_FAILED:${error.message}`);
  };

  const runAgent = async (
    agent: AgentDefinition,
    iteration: number,
    prompt: string,
    options?: {
      workspaceStream?: boolean;
      planOnly?: boolean;
      runtimeRole?: RuntimeAgentRole;
      runtimeSkills?: RuntimeSkillLoad[];
      skillStage?: "planning" | "implementation" | "review";
    },
  ) => {
    activeAgent = agent;
    const idempotencyKey =
      iteration === 1
        ? `${runKey}:${agent.key}`
        : `${runKey}:${agent.key}:iteration-${iteration}`;

    await updateRun(agent.key, {
      started_at: new Date().toISOString(),
      status: "running",
    });

    const skillUsage = options?.runtimeRole
      ? buildRuntimeSkillUsage(options.runtimeRole, options.skillStage ?? "implementation", options.runtimeSkills ?? [])
      : [];
    const skillInstructions = options?.runtimeRole
      ? formatRuntimeSkillInstructions(options.runtimeRole, options.runtimeSkills ?? [])
      : "";

    await appendEvent(admin, "agent_started", missionId, `${idempotencyKey}:started`, {
      agent: agent.key,
      agentName: agent.name,
      agentRole: agent.role,
      iteration,
      maxIterations: MAX_REVIEW_ITERATIONS,
      runKey,
      skillUsage,
    });

    const result = await invokeProcess({
      authorization,
      anonKey,
      supabaseUrl,
      body: {
        idempotencyKey,
        intentCategory: options?.planOnly ? "IDEATION" : "EXECUTION",
        iteration,
        missionId,
        maxTokens: options?.workspaceStream ? 1_000_000 : 8_000,
        mode: "auto",
        planOnly: options?.planOnly === true,
        prompt: [
          buildAgentPersonaSystemInstruction({
            agentIds: [agent.name.toLowerCase()],
            includeCoreRules: true,
            way: mission.way,
          }),
          prompt,
          skillInstructions,
        ]
          .filter(Boolean)
          .join("\n\n"),
        stream: options?.workspaceStream === true,
        workspaceStream: options?.workspaceStream === true,
        squadRun: true,
      },
    });

    await updateRun(agent.key, {
      completed_at: new Date().toISOString(),
      output_summary: summary({
        agent: agent.name,
        role: agent.role,
        iteration,
        upstream: result,
      }),
      status: "succeeded",
    });

    await appendEvent(admin, "agent_completed", missionId, `${idempotencyKey}:completed`, {
      agent: agent.key,
      agentName: agent.name,
      agentRole: agent.role,
      iteration,
      runKey,
    });

    return result;
  };

  // Preparation agents (designer, specialist) refine the brief but must never
  // block the build: if one fails, record it truthfully and continue without it.
  const runOptionalAgent = async (
    agent: AgentDefinition,
    iteration: number,
    prompt: string,
    options?: {
      workspaceStream?: boolean;
      planOnly?: boolean;
      runtimeRole?: RuntimeAgentRole;
      runtimeSkills?: RuntimeSkillLoad[];
      skillStage?: "planning" | "implementation" | "review";
    },
  ): Promise<Record<string, unknown> | null> => {
    try {
      return await runAgent(agent, iteration, prompt, options);
    } catch (error) {
      const code = error instanceof Error ? error.message.slice(0, 180) : "OPTIONAL_AGENT_FAILED";
      console.error(`Optional agent ${agent.key} failed; continuing without it`, code);
      await admin.from("mission_agent_runs")
        .update({ completed_at: new Date().toISOString(), error_code: code, status: "failed" })
        .eq("mission_id", missionId)
        .eq("run_key", runKey)
        .eq("agent_key", agent.key);
      await appendEvent(admin, "agent_failed", missionId, `${runKey}:${agent.key}:failed:optional`, {
        agent: agent.key,
        code,
        optional: true,
        runKey,
      }).catch(() => undefined);
      activeAgent = null;
      return null;
    }
  };

  try {
    await appendEvent(admin, "mission_started", missionId, `${runKey}:mission:started`, {
      runKey,
      source: "orchestrate-mission",
      way: mission.way,
      agentTeam: wayAgents,
    });

    const chief = allWayAgents.find((agent) => agent.key === "chief")!;
    const builder = allWayAgents.find((agent) => agent.key === "builder")!;
    const designer = allWayAgents.find((agent) => agent.key === "designer")!;
    const specialist = allWayAgents.find((agent) => agent.key === "specialist")!;
    const reviewer = allWayAgents.find((agent) => agent.key === "reviewer")!;

    const missionVoice = voiceDirection(mission.way);
    const persistedPlan =
      mission.dna && typeof mission.dna === "object"
        ? (mission.dna as { plan?: unknown }).plan
        : undefined;

    // The user already approved this plan in the chat. Reuse it as the source of truth
    // instead of asking the chief to silently replace the approved scope.
    let plan: MissionPlan;
    if (isMissionPlan(persistedPlan)) {
      plan = persistedPlan as MissionPlan;
    } else {
      const chiefResult = await runAgent(
        chief,
        1,
        `Agis comme ${chief.name}, chef de mission de la Way active. Tu es le coordinateur réel de cette mission Idealy. Cadre l’objectif, les hypothèses, les dépendances et les critères de réussite. Prépare un plan exploitable par les quatre autres agents : ${builder.name} (construction), ${designer.name} (UI/UX), ${specialist.name} (architecture/risques) et ${reviewer.name} (QA/finalisation). Réponds avec un seul objet JSON comprenant projectKind, intention, v1Scope, architecture, agents et nextStep. Dans architecture, indique séparément frontend, backend, database, packageManager, supportingLanguages (tableau) et runtimeNeeds (tableau), puis explique le choix dans rationale. Respecte les stacks explicitement demandées. Si rien n’est imposé, choisis une combinaison simple adaptée au produit. Frontend et backend peuvent utiliser des technologies différentes. Choisis parmi React/Vite, Next.js, Nuxt/Vue, Svelte/SvelteKit, Astro, Remix/React Router, TanStack Start ou HTML/CSS/JS pour le web ; Python (Django/FastAPI/Flask), PHP/Laravel, Ruby on Rails, Node.js, Rust ou d’autres technologies adaptées côté serveur. Choisis npm, pnpm ou Yarn Classic pour les projets Node, sauf si le plan demande un gestionnaire compatible différent. Un script Python ou un composant Rust peut compléter une application sans remplacer son framework principal. Ne choisis qu’une technologie supplémentaire si elle apporte un bénéfice concret. Le plan doit rester strictement dans le périmètre de la mission et ne doit déclencher aucun connecteur, aucune publication ni aucune action sur un compte tiers. ${missionVoice} Contexte mission : ${missionContext}`,
        { planOnly: true },
      );
      const generatedPlan = chiefResult.plan as MissionPlan | undefined;
      if (!isMissionPlan(generatedPlan)) throw new Error("CHIEF_INVALID_PLAN");
      plan = generatedPlan;
    }

    // Seed a canonical framework architecture only when it matches the approved plan.
    // Unsupported targets keep their explicitly selected stack unchanged.
    const { data: currentFiles, error: currentFilesError } = await admin
      .from("mission_files")
      .select("path")
      .eq("mission_id", missionId)
      .order("path")
      .limit(500);
    if (currentFilesError) throw new Error(`SCAFFOLD_FILE_READ_FAILED:${currentFilesError.message}`);

    const scaffoldContext = { plan, title: mission.title ?? plan.projectKind ?? "New application" };
    const scaffoldDecision = decideProjectScaffold(scaffoldContext);
    const existingPaths = new Set((currentFiles ?? []).map((file) => file.path));
    const frameworkFiles = scaffoldDecision.applicable
      ? scaffoldDecision.framework === "nextjs-react-typescript"
        ? createNextScaffold(scaffoldContext)
        : createReactViteScaffold(scaffoldContext)
      : [];
    const scaffoldByPath = new Map(createIdealyProjectContext(scaffoldContext).map((file) => [file.path, file]));
    for (const file of frameworkFiles) scaffoldByPath.set(file.path, file);
    const scaffoldFiles = [...scaffoldByPath.values()];
    const addedScaffoldPaths: string[] = [];
    for (const file of scaffoldFiles) {
      if (existingPaths.has(file.path)) continue;
      const checksum = await sha256(file.content);
      const { error } = await admin.from("mission_files").insert({
        checksum,
        content: file.content,
        language: file.language,
        mission_id: missionId,
        path: file.path,
        source: "system",
        status: "saved",
        version: 1,
      });
      if (error) {
        if (error.code === "23505") continue;
        throw new Error(`SCAFFOLD_FILE_WRITE_FAILED:${error.message}`);
      }
      addedScaffoldPaths.push(file.path);
      const { error: eventError } = await admin.rpc("append_mission_file_event", {
        p_event_type: "file_saved",
        p_file_version: 1,
        p_idempotency_key: `${runKey}:scaffold:${file.path}:v1`,
        p_mission_id: missionId,
        p_path: file.path,
        p_payload: { checksum, source: "system", scaffold: true },
      });
      if (eventError) throw new Error(`SCAFFOLD_EVENT_WRITE_FAILED:${eventError.message}`);
    }
    const scaffoldInstructions = scaffoldBuilderInstructions(
      scaffoldFiles.map((file) => file.path),
      scaffoldDecision.applicable ? scaffoldDecision.framework : null,
    );
    await appendEvent(
      admin,
      "build_log",
      missionId,
      `${runKey}:scaffold:${scaffoldDecision.applicable ? "prepared" : "skipped"}`,
      {
        addedPaths: addedScaffoldPaths,
        framework: scaffoldDecision.applicable ? scaffoldDecision.framework : null,
        reason: scaffoldDecision.reason,
        source: scaffoldDecision.applicable ? "system-scaffold" : "system-project-context",
      },
    );

    // Discover skills only after the approved plan has identified the project's
    // shape. This is the existing mission lifecycle: skills add scoped prompt
    // guidance to its current agents; they never create a second agent loop.
    const skillBrief = [
      mission.title,
      mission.brief,
      missionContext,
      plan.intention,
      plan.projectKind,
      plan.v1Scope,
      plan.framework,
      plan.technology,
      plan.techStack,
      plan.architecture,
    ].filter((value) => value !== null && value !== undefined)
      .map((value) => typeof value === "string" ? value : JSON.stringify(value))
      .join("\n");
    const skillFramework = [plan.framework, plan.technology, plan.techStack, plan.architecture]
      .filter((value) => value !== null && value !== undefined)
      .map((value) => typeof value === "string" ? value : JSON.stringify(value))
      .join(" ");
    const skillCategories = inferRuntimeSkillCategories(skillBrief);
    const agentSkillSelections = new Map<RuntimeAgentRole, RuntimeSkillLoad[]>();
    const loadedSkills = new Map<string, RuntimeSkillLoad>();
    const roleAssignments: RuntimeAgentRole[] = ["architect", "designer", "specialist", "builder", "reviewer"];
    for (const role of roleAssignments) {
      const selected = selectRuntimeSkills({
        request: skillBrief,
        categories: skillCategories,
        framework: skillFramework,
        role,
        maxSkills: 3,
      });
      const roleSkills: RuntimeSkillLoad[] = [];
      for (const manifest of selected) {
        try {
          let loaded = loadedSkills.get(manifest.id);
          if (!loaded) {
            loaded = loadRuntimeSkillInstructions(manifest.id);
            loadedSkills.set(manifest.id, loaded);
          }
          roleSkills.push(loaded);
        } catch (error) {
          console.error("RUNTIME_SKILL_LOAD_FAILED", manifest.id, error instanceof Error ? error.message : "unknown");
        }
      }
      agentSkillSelections.set(role, roleSkills);
    }

    const skillsFor = (role: RuntimeAgentRole) => agentSkillSelections.get(role) ?? [];

    let iteration = 1;
    let currentValidation: ReturnType<typeof validateWorkspaceStructure> | null = null;
    let designerReport: Record<string, unknown> | null = null;
    let specialistReport: Record<string, unknown> | null = null;
    let lastReviewerReport: Record<string, unknown> | null = null;
    let reviewerDecision: ReturnType<typeof parseReviewerDecision> = { diagnostics: [], reviewStatus: "FAIL" };

    // The five Way agents form the real execution team. The chief creates the
    // mission plan first; the designer and specialist are independent planning
    // nodes and can run concurrently; the builder consumes both plans; the
    // reviewer closes the loop. This is the live runtime's first safe DAG edge.
    [designerReport, specialistReport] = focusedRun ? [null, null] : await Promise.all([
      runOptionalAgent(
        designer,
        1,
        `Agis comme ${designer.name}, spécialiste ${designer.role}. Tu es le responsable UI/UX de préparation de mission. À partir du plan du chef, définis les contraintes d'expérience, de structure d'écran, de cohérence visuelle et d'accessibilité que le builder doit respecter. Ne modifie aucun fichier et n'appelle aucun connecteur. Signale uniquement des exigences vérifiables et produis un rapport structuré. ${missionVoice} Plan : ${JSON.stringify(plan).slice(0, 10_000)}. Contexte : ${missionContext}`,
        {
          planOnly: false,
          runtimeRole: "designer",
          runtimeSkills: skillsFor("designer"),
          skillStage: "planning",
        },
      ),
      runOptionalAgent(
        specialist,
        1,
        `Agis comme ${specialist.name}, spécialiste ${specialist.role}. Tu es le responsable architecture et risques de préparation de mission. À partir du plan du chef, définis les contraintes d'architecture, de sécurité, de dépendances, de performance et de régression que le builder doit respecter. Ne modifie aucun fichier et n'appelle aucun connecteur. Signale uniquement des exigences vérifiables et produis un rapport structuré. ${missionVoice} Plan : ${JSON.stringify(plan).slice(0, 10_000)}. Contexte : ${missionContext}`,
        {
          planOnly: false,
          runtimeRole: "specialist",
          runtimeSkills: skillsFor("specialist"),
          skillStage: "planning",
        },
      ),
    ]);

    while (iteration <= MAX_REVIEW_ITERATIONS) {
      const correctionInputs = [...(currentValidation?.errors ?? []), ...(reviewerDecision.diagnostics ?? [])].slice(0, 8);
      const diagnosticGuidance =
        correctionInputs.length > 0
          ? `\nDIAGNOSTIC DU REVIEWER ET DE VALIDATION (Itération précédente) :\n${JSON.stringify(correctionInputs)}\nCorrige impérativement ces problèmes sans introduire de régression.`
          : "";

      await appendEvent(admin, "build_log", missionId, `${runKey}:progress:build:${iteration}`, {
        agent: builder.name,
        message: iteration === 1
          ? `${builder.name} conçoit et écrit les fichiers du projet...`
          : `${builder.name} corrige les points relevés (itération ${iteration})...`,
      });

      await runAgent(
        builder,
        iteration,
        `Agis comme ${builder.name}, builder principal de la Way active. Construis l'application complète et sur-mesure ; remplace obligatoirement \`src/App.tsx\` (ou \`app/page.tsx\`) et supprime le marqueur \`@idealy-scaffold-stub\`. CONTINUITÉ ET INTÉGRITÉ DU PROJET : ne réécris jamais un écran générique qui recopie seulement le titre ou le prompt utilisateur. Construis des composants riches, réactifs et soignés. ${iteration > 1 ? `Applique la correction ciblée (itération ${iteration}/${MAX_REVIEW_ITERATIONS}).` : "Construis la première version complète."} Ne publie rien, n’appelle aucun connecteur et ne crée aucun secret. ${scaffoldInstructions} ${missionVoice} Plan approuvé : ${JSON.stringify(plan).slice(0, 12_000)}. ${designerReport ? `Directives UI/UX de ${designer.name} : ${JSON.stringify(designerReport).slice(0, 6_000)}.` : ""} ${specialistReport ? `Contraintes architecture de ${specialist.name} : ${JSON.stringify(specialistReport).slice(0, 6_000)}.` : ""} Contexte : ${missionContext}${diagnosticGuidance}`,
        {
          workspaceStream: true,
          runtimeRole: "builder",
          runtimeSkills: skillsFor("builder"),
          skillStage: "implementation",
        },
      );

      const { data: files, error: filesError } = await admin
        .from("mission_files")
        .select("path,language,checksum,status,version,content")
        .eq("mission_id", missionId)
        .eq("status", "saved")
        .order("path")
        .limit(500);

      if (filesError) throw new Error(`DESIGN_REVIEW_FILE_READ_FAILED:${filesError.message}`);

      currentValidation = validateWorkspaceStructure(
        files ?? [],
        scaffoldDecision.applicable ? scaffoldDecision.framework : null,
      );
      const enrichedValidation = {
        ...currentValidation,
        iteration,
        maxIterations: MAX_REVIEW_ITERATIONS,
      };

      await appendEvent(
        admin,
        "validation_result",
        missionId,
        `${runKey}:validation:structural:${iteration}`,
        enrichedValidation,
      );

      const { error: validationUpdateError } = await admin
        .from("missions")
        .update({ validation: enrichedValidation })
        .eq("id", missionId)
        .eq("user_id", auth.user.id);

      if (validationUpdateError) throw new Error(`VALIDATION_PERSISTENCE_FAILED:${validationUpdateError.message}`);

      if (focusedRun && currentValidation.status === "passed") {
        reviewerDecision = { diagnostics: [], reviewStatus: "PASS" };
        lastReviewerReport = {
          reviewStatus: "PASS",
          summary: `${builder.name} : structure, manifeste et implémentation complète validés.`,
        };
        break;
      }

      await appendEvent(admin, "build_log", missionId, `${runKey}:progress:review:${iteration}`, {
        agent: reviewer.name,
        message: `${reviewer.name} vérifie la cohérence, les imports et la qualité du code...`,
      });

      lastReviewerReport = await runAgent(
        reviewer,
        iteration,
        `Agis comme ${reviewer.name}, agent de ${reviewer.role}. Tu es la dernière vérification réelle. Ne modifie aucun fichier. Contrôle les faits, les risques, la conformité au plan, le préflight structurel et les rapports de préparation des autres agents. ${missionVoice} Réponds UNIQUEMENT avec un JSON valide de la forme {"reviewStatus":"PASS"|"FAIL","diagnostics":[{"evidence":"...","expectedBehavior":"...","file":"...","location":"...","problem":"...","severity":"critical|warning|info","suggestedCorrection":"..."}]}. Utilise PASS uniquement si tu as des preuves suffisantes et aucun blocage critique. Plan : ${JSON.stringify(plan).slice(0, 8_000)}. Préparation UI/UX : ${JSON.stringify(designerReport).slice(0, 8_000)}. Préparation technique : ${JSON.stringify(specialistReport).slice(0, 8_000)}. Préflight : ${JSON.stringify(enrichedValidation)}. Fichiers : ${JSON.stringify(files ?? []).slice(0, 10_000)}`,
        {
          runtimeRole: "reviewer",
          runtimeSkills: skillsFor("reviewer"),
          skillStage: "review",
        },
      );

      reviewerDecision = parseReviewerDecision(lastReviewerReport);
      const reviewerPassed =
        reviewerDecision.reviewStatus === "PASS" &&
        reviewerDecision.diagnostics.every(
          (diagnostic) => diagnostic.severity !== "critical",
        );

      if (currentValidation.status === "passed" && reviewerPassed) break;

      iteration++;
      if (iteration <= MAX_REVIEW_ITERATIONS) {
        await appendEvent(
          admin,
          "auto_correction_started",
          missionId,
          `${runKey}:correction:${iteration}`,
          {
            attempt: iteration,
            errors: [
              ...currentValidation.errors,
              ...reviewerDecision.diagnostics,
            ],
            maxAttempts: MAX_REVIEW_ITERATIONS,
            runKey,
            correctionOwner: builder.name,
            supportingAgents: [designer.name, specialist.name],
          },
        );
      }
    }

    const structuralPassed = currentValidation?.status === "passed";
    const reviewerPassed =
      reviewerDecision.reviewStatus === "PASS" &&
      reviewerDecision.diagnostics.every(
        (diagnostic) => diagnostic.severity !== "critical",
      );
    const isPassed = structuralPassed && reviewerPassed;
    const finalValidationStatus = isPassed ? "passed" : "needs-user-input";
    const missionStatus = isPassed ? "ready" : iteration > MAX_REVIEW_ITERATIONS ? "blocked" : "needs-fix";

    const finalValidationPayload = {
      ...(currentValidation ?? {
        checks: { expectedPaths: ["package.json", "index.html"], savedFileCount: 0 },
        errors: [],
        files: [],
        invalid: [],
        missing: ["package.json", "index.html"],
        source: "structural-preflight" as const,
      }),
      diagnosticReport: lastReviewerReport,
      reviewerDecision,
      iteration: Math.min(iteration, MAX_REVIEW_ITERATIONS),
      maxIterations: MAX_REVIEW_ITERATIONS,
      status: finalValidationStatus,
    };

    await admin.from("missions").update({
      status: missionStatus,
      validation: finalValidationPayload,
    }).eq("id", missionId).eq("user_id", auth.user.id);

    // Finalize every reservation, including successful missions. A held
    // reservation must never remain deducted indefinitely.
    const actualPowerPoints = isPassed ? squadPowerPoints : 0;
    const { data: settledPower, error: settlePowerError } = await admin.rpc("settle_power_reservation", {
      p_idempotency_key: powerReservationKey,
      p_actual_points: actualPowerPoints,
    });
    if (settlePowerError) {
      throw new Error(`POWER_SETTLEMENT_FAILED:${settlePowerError.message}`);
    }
    powerReservationHeld = false;
    const rawSettlement = Array.isArray(settledPower) ? settledPower[0] : settledPower;
    const settlement = rawSettlement && typeof rawSettlement === "object"
      ? (rawSettlement as Record<string, unknown>)
      : {};
    await appendEvent(admin, "power_consumed", missionId, `${runKey}:power:consumed`, {
      actionType: powerOperation,
      amountCharged: typeof settlement.charged_points === "number" ? settlement.charged_points : 0,
      powerReleased: typeof settlement.released_points === "number" ? settlement.released_points : squadPowerPoints,
      powerRemaining: typeof settlement.balance === "number" ? settlement.balance : null,
      reservationId,
      runKey,
      source: "orchestrate-mission",
    });

    await appendEvent(admin, "mission_completed", missionId, `${runKey}:mission:completed`, {
      finalStatus: missionStatus,
      iterationsExecuted: Math.min(iteration, MAX_REVIEW_ITERATIONS),
      runKey,
      source: "orchestrate-mission",
      validationStatus: finalValidationStatus,
    });

    const { data: completedRuns } = await admin.from("mission_agent_runs")
      .select("id,agent_key,agent_name,agent_role,status,output_summary,error_code,started_at,completed_at")
      .eq("mission_id", missionId)
      .eq("run_key", runKey)
      .order("step_index");
    return corsResponse({
      missionId,
      runKey,
      runs: completedRuns ?? [],
      status: missionStatus,
      validation: finalValidationPayload,
      powerPoints: squadPowerPoints,
    }, 200, request);
  } catch (error) {
    if (powerReservationHeld) {
      try {
        await admin.rpc("release_power_reservation", {
          p_idempotency_key: powerReservationKey,
          p_reason: error instanceof Error ? error.message.slice(0, 180) : "MISSION_RUN_FAILED",
        });
      } catch (releaseError) {
        console.error("Power reservation release failed", releaseError);
      }
    }
    const code = error instanceof Error ? error.message.slice(0, 180) : "MISSION_RUN_FAILED";
    if (activeAgent) {
      await admin.from("mission_agent_runs")
        .update({ completed_at: new Date().toISOString(), error_code: code, status: "failed" })
        .eq("mission_id", missionId)
        .eq("run_key", runKey)
        .eq("agent_key", activeAgent.key);
      await appendEvent(admin, "agent_failed", missionId, `${runKey}:${activeAgent.key}:failed`, { agent: activeAgent.key, code, runKey }).catch(() => undefined);
    }
    await admin.from("missions").update({ status: "needs-fix" }).eq("id", missionId).eq("user_id", auth.user.id);
    return corsResponse({ error: "Mission squad failed safely.", code }, 502, request);
  }
});

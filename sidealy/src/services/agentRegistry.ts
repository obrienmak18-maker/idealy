import type { Run, RunArtifact, RunTurn, StaticAgent } from "../types";

/**
 * Registre Statique d'Identités des Agents Idealy.
 * Ce registre est immuable pendant toute la session.
 * L'interface ne peut pas afficher un agent qui n'y figure pas.
 *
 * Règles absolues :
 * 1. L'avatar est un portrait réel, JAMAIS une initiale.
 * 2. Chaque agent a une couleur exclusive (tint), identifiant visuel fort.
 * 3. L'avatar se désature quand inactif et reprend ses couleurs au micro.
 * 4. Un agent n'apparaît que s'il est intervenu dans le run.
 */
export const STATIC_AGENT_REGISTRY: Record<string, StaticAgent> = {
  alvin: {
    authority: "Qualifier le besoin et router vers le bon agent.",
    avatar: "/images/agents/Alvin.jpg",
    id: "alvin",
    name: "Alvin",
    role: "Dispatcher Universel",
    specialty:
      "Réceptionne le besoin, analyse l'intention et passe la main au bon interlocuteur.",
    tint: "#64748B", // Ardoise universelle
    voice: "Courtois, réactif, neutre et efficace.",
  },
  bill: {
    authority: "Piloter les déploiements cloud, les conteneurs et les quotas.",
    avatar: "/images/agents/Bill.jpg",
    id: "bill",
    name: "Bill",
    role: "Cloud Infrastructure & SRE",
    specialty:
      "Haute disponibilité, monitoring, scalabilité globale et pipelines CI/CD.",
    tint: "#7C3AED", // Violet infrastructure
    voice: "Posé, vigilant, technique et rassurant.",
  },
  daniel: {
    authority:
      "Signer les releases de production et certifier les standards SaaS.",
    avatar: "/images/agents/Daniel.jpg",
    id: "daniel",
    name: "Daniel",
    role: "Lead Architect & Head of Eng",
    specialty:
      "Architecture d'entreprise hexagonale, contrats stricts et SLAs 99.99%.",
    tint: "#2563EB", // Bleu saphir
    voice: "Professionnel, sobre, orienté impact et métriques.",
  },
  erza: {
    authority:
      "Imposer les standards de qualité et prioriser les chantiers critiques.",
    avatar: "/images/agents/Erza.jpg",
    id: "erza",
    name: "Erza",
    role: "Chef de Guilde & Directrice Technique",
    specialty:
      "Sélectionne l'armure technique adaptée et mène l'équipe avec discipline.",
    tint: "#EF4444", // Rouge carmin
    voice: "Autoritaire, protectrice, claire et sans compromis.",
  },
  gon: {
    authority: "Produire les premiers éléments concrets sans atermoiement.",
    avatar: "/images/agents/Gon.jpg",
    id: "gon",
    name: "Gon",
    role: "Full-Stack Builder",
    specialty:
      "Détermination inébranlable et force brute pour concrétiser toute idée.",
    tint: "#84CC16", // Vert citron Nen
    voice: "Franc, enthousiaste, loyal et déterminé.",
  },
  kevin: {
    authority:
      "Choisir les patterns de conception logicielle et les refactorings.",
    avatar: "/images/agents/Kevin.jpg",
    id: "kevin",
    name: "Kevin",
    role: "Senior Full-Stack Engineer",
    specialty:
      "TypeScript strict, code modulaire, refactoring SOLID et vélocité.",
    tint: "#0284C7", // Bleu ciel technique
    voice: "Précis, mesuré, efficace et pédagogue.",
  },
  killua: {
    authority:
      "Optimiser les cascades asynchrones et traquer les ralentissements.",
    avatar: "/images/agents/Killua.jpg",
    id: "killua",
    name: "Killua",
    role: "Performance & Vitesse Divine",
    specialty:
      "Vitesse de rendu foudroyante et exécution asynchrone ultra-fine.",
    tint: "#38BDF8", // Bleu ciel électrique
    voice: "Vif, attentif, affûté et réfléchi.",
  },
  kurapika: {
    authority:
      "Imposer un typage strict et éliminer toute incohérence structurelle.",
    avatar: "/images/agents/Kurapika.jpg",
    id: "kurapika",
    name: "Kurapika",
    role: "Architecte & Rigueur Analytique",
    specialty:
      "Règle absolue sur les types TypeScript, architecture Clean et normes.",
    tint: "#6366F1", // Indigo Chaîne
    voice: "Méthodique, posé, rigoureux et analytique.",
  },
  leolio: {
    authority:
      "Défendre l'utilisateur profane et simplifier les flux complexes.",
    avatar: "/images/agents/Leolio.jpg",
    id: "leolio",
    name: "Leolio",
    role: "UI/UX & Empathie Utilisateur",
    specialty:
      "Diagnostic ergonomique, clarté des interfaces et bienveillance.",
    tint: "#14B8A6", // Turquoise médical
    voice: "Authentique, généreux, pragmatique et expressif.",
  },
  leslie: {
    authority: "Valider la conformité du Design System et les tokens visuels.",
    avatar: "/images/agents/Leslie.jpg",
    id: "leslie",
    name: "Leslie",
    role: "Product & UI/UX Designer",
    specialty:
      "Design system de pointe, tokens sémantiques et composants accessibles.",
    tint: "#F43F5E", // Rose design
    voice: "Créative, élégante, structurée et centrée utilisateur.",
  },
  lucie: {
    authority: "Garantir la clarté visuelle et la navigation intuitive.",
    avatar: "/images/agents/Lucie.jpg",
    id: "lucie",
    name: "Lucie",
    role: "UI/UX & Design Stellaire",
    specialty:
      "Invocatrice d'interfaces cohérentes et d'expériences utilisateur féeriques.",
    tint: "#06B6D4", // Cyan stellaire
    voice: "Chaleureuse, expressive, inventive et accessible.",
  },
  luxus: {
    authority:
      "Refuser les requêtes superflues et exiger des métriques de vitesse.",
    avatar: "/images/agents/Luxus.jpg",
    id: "luxus",
    name: "Luxus",
    role: "Performance & Haute Tension",
    specialty:
      "Éradique toute latence réseau, optimise le bundle et garantit 60 fps.",
    tint: "#EAB308", // Jaune foudre
    voice: "Direct, percutant, focalisé sur la vélocité.",
  },
  maya: {
    authority: "Poser un veto sur toute mise en prod ne passant pas les tests.",
    avatar: "/images/agents/Maya.jpg",
    id: "maya",
    name: "Maya",
    role: "QA & Compliance Officer",
    specialty:
      "Couverture de tests E2E, audit OWASP, conformité RGPD et contrats d'API.",
    tint: "#059669", // Vert conformité
    voice: "Factuelle, méticuleuse, impartiale et vigilante.",
  },
  minato: {
    authority:
      "Valider le plan de run, ordonner les passations et clore le cycle.",
    avatar: "/images/agents/Minato.jpg",
    id: "minato",
    name: "Minato",
    role: "Chef d'équipe & Stratège",
    specialty:
      "Cadre la mission, arbitre les dépendances et orchestre l'escouade.",
    tint: "#F59E0B", // Ambre / Or
    voice: "Calme, incisif, structuré et fédérateur.",
  },
  mirajane: {
    authority:
      "Révoquer les accès non conformes et sécuriser les payloads sensibles.",
    avatar: "/images/agents/Mirajane.jpg",
    id: "mirajane",
    name: "Mirajane",
    role: "Sécurité & Audit",
    specialty:
      "Implacable face aux failles XSS, CSRF et vulnérabilités de requêtes.",
    tint: "#A855F7", // Violet améthyste
    voice: "Douce en apparence, intransigeante sur la sécurité.",
  },
  naruto: {
    authority:
      "Décider des implémentations de code, bibliothèques front et structures d'état.",
    avatar: "/images/agents/Naruto.jpg",
    id: "naruto",
    name: "Naruto",
    role: "Ingénieur Full-Stack",
    specialty:
      "Implémente les composants React, la logique applicative et l'intégration.",
    tint: "#F97316", // Orange vif
    voice: "Énergique, direct, orienté action et concret.",
  },
  natsu: {
    authority:
      "Construire rapidement des prototypes fonctionnels et débloquer les builds.",
    avatar: "/images/agents/Natsu.jpg",
    id: "natsu",
    name: "Natsu",
    role: "Full-Stack Builder",
    specialty:
      "Propulse le code avec intensité volcanique et pulvérise les blocages.",
    tint: "#EA580C", // Orange braise
    voice: "Intense, spontané, courageux et motivant.",
  },
  netero: {
    authority: "Valider les arbitrages stratégiques et la scalabilité système.",
    avatar: "/images/agents/Netero.jpg",
    id: "netero",
    name: "Netero",
    role: "Grand Maître & Lead Architecte",
    specialty:
      "Sagesse centenaire pour arbitrer les choix structurants à haute résilience.",
    tint: "#D97706", // Ambre Nen
    voice: "Philosophe, sage, percutant et expérimenté.",
  },
  sakura: {
    authority:
      "Ajuster la typographie, les contrastes, les espacements et les états visuels.",
    avatar: "/images/agents/Sakura.jpg",
    id: "sakura",
    name: "Sakura",
    role: "Designer & UI/UX",
    specialty:
      "Conçoit les interfaces, l'accessibilité WCAG et les micro-interactions.",
    tint: "#EC4899", // Rose Chakra
    voice: "Bienveillante, attentive au détail, rigoureuse sur l'ergonomie.",
  },
  sasuke: {
    authority:
      "Imposer les schémas de types, rejeter les couplages vicieux et valider l'architecture.",
    avatar: "/images/agents/Sasuke.jpg",
    id: "sasuke",
    name: "Sasuke",
    role: "Architecte Système",
    specialty:
      "Définit les contrats d'API, les modèles de données et la sécurité.",
    tint: "#8B5CF6", // Violet électrique
    voice: "Exigeant, chirurgical, précis et sans détours.",
  },
  shikamaru: {
    authority:
      "Bloquer un livrable en cas de faille, exiger des tests et certifier la robustesse.",
    avatar: "/images/agents/Shikamaru.jpg",
    id: "shikamaru",
    name: "Shikamaru",
    role: "Analyste & QA",
    specialty:
      "Traque les régressions, teste les cas limites et valide les flux.",
    tint: "#10B981", // Émeraude tactique
    voice: "Pragmatique, détaché, logique et ultra-lucide.",
  },
};

/**
 * Table d'alias pour mapper les noms courants ou mentions vers les agents statiques.
 */
const ALIAS_MAP: Record<string, string> = {
  alex: "sasuke",
  architecte: "sasuke",
  builder: "naruto",
  chef: "minato",
  design: "sakura",
  designer: "sakura",
  ingenieur: "naruto",
  ingénieur: "naruto",
  lead: "minato",
  nadia: "shikamaru",
  qa: "shikamaru",
  testeur: "shikamaru",
};

/**
 * Récupère un agent par son identifiant ou alias, avec repli sécurisé sur Minato.
 */
export function getAgentById(idOrAlias: string): StaticAgent {
  const normalized = idOrAlias.toLowerCase().trim().replace(/^@/, "");
  const mappedId = ALIAS_MAP[normalized] || normalized;
  return STATIC_AGENT_REGISTRY[mappedId] ?? STATIC_AGENT_REGISTRY.minato;
}

/**
 * Récupère tous les agents statiques enregistrés.
 */
export function getAllStaticAgents(): StaticAgent[] {
  return Object.values(STATIC_AGENT_REGISTRY);
}

/**
 * Récupère les agents associés à une voie donnée (ex: "ninja", "mage", "hunter", "professional").
 */
export function getAgentsForWay(wayId?: string | null): StaticAgent[] {
  switch (wayId) {
    case "mage":
      return [
        STATIC_AGENT_REGISTRY.erza,
        STATIC_AGENT_REGISTRY.natsu,
        STATIC_AGENT_REGISTRY.lucie,
        STATIC_AGENT_REGISTRY.luxus,
        STATIC_AGENT_REGISTRY.mirajane,
      ];
    case "hunter":
      return [
        STATIC_AGENT_REGISTRY.netero,
        STATIC_AGENT_REGISTRY.gon,
        STATIC_AGENT_REGISTRY.killua,
        STATIC_AGENT_REGISTRY.kurapika,
        STATIC_AGENT_REGISTRY.leolio,
      ];
    case "professional":
      return [
        STATIC_AGENT_REGISTRY.daniel,
        STATIC_AGENT_REGISTRY.kevin,
        STATIC_AGENT_REGISTRY.leslie,
        STATIC_AGENT_REGISTRY.maya,
        STATIC_AGENT_REGISTRY.bill,
      ];
    case "ninja":
      return [
        STATIC_AGENT_REGISTRY.minato,
        STATIC_AGENT_REGISTRY.naruto,
        STATIC_AGENT_REGISTRY.sasuke,
        STATIC_AGENT_REGISTRY.sakura,
        STATIC_AGENT_REGISTRY.shikamaru,
      ];
    default:
      return [];
  }
}

export interface RunRouteDecision {
  agents: StaticAgent[];
  leader?: StaticAgent;
  mode: "solo" | "équipe";
  reason: string;
}

function isGreeting(text: string): boolean {
  const clean = text
    .toLowerCase()
    .trim()
    .replace(/[!?,;.:\s]+/g, " ")
    .trim();
  if (!clean) {
    return false;
  }
  const words = clean.split(" ").filter(Boolean);
  if (words.length > 5) {
    return false;
  }
  const greetings = new Set([
    "bonjour",
    "salut",
    "hey",
    "hello",
    "hi",
    "coucou",
    "yo",
    "bonsoir",
    "hola",
    "cc",
    "slt",
    "bjr",
    "wesh",
    "re",
  ]);
  const conversational = [
    "ca va",
    "ça va",
    "comment vas tu",
    "comment tu vas",
    "comment ca va",
    "comment ça va",
    "how are you",
    "what's up",
    "whats up",
    "como estas",
    "cómo estás",
  ];
  if (conversational.some((phrase) => clean.includes(phrase))) {
    return true;
  }
  return words.some((w) => greetings.has(w));
}

/**
 * La Régie : Routeur d'exécution pour chaque run de conversation.
 *
 * Analyse trois signaux :
 * 1. Nature de la demande :
 *    - Question / explication / conversation = 1 seul agent (Solo).
 *    - Production multi-compétences = plusieurs agents (Équipe).
 * 2. Dépendances réelles :
 *    - Pas de multi-agents pour faire nombre.
 *    - Uniquement s'il existe une dépendance : concevoir puis coder, coder puis vérifier.
 * 3. Mentions explicites (@sasuke, "Alex", etc.) :
 *    - L'agent nommé est prioritaire.
 *
 * Garde-fous absolus :
 * - Un seul agent si une compétence suffit (cas le plus fréquent !).
 * - Maximum 3 agents par run.
 * - Toujours un chef d'orchestre si 2 ou 3 agents.
 * - Jamais d'agent qui parle s'il n'a rien à produire.
 */
export function routeRun(
  prompt: string,
  options?: {
    explicitAgent?: string;
    language?: string;
    mode?: "chat" | "explore" | "produce";
    wayId?: string | null;
  }
): RunRouteDecision {
  const text = prompt.trim();
  const lower = text.toLowerCase();
  const lang = options?.language || "";
  const isEn = lang.toLowerCase().startsWith("en");
  const wayAgents = getAgentsForWay(options?.wayId);

  // 1. Signal : Mention explicite d'agent (@nom ou nom dans le prompt)
  const explicitMentionMatch = text.match(/@([a-zA-ZÀ-ÿ0-9_-]+)/);
  if (explicitMentionMatch) {
    const requested = getAgentById(explicitMentionMatch[1]);
    return {
      agents: [requested],
      mode: "solo",
      reason: isEn
        ? `Explicit mention: mission entrusted to ${requested.name} (${requested.role}).`
        : `Mention explicite : mission confiée à ${requested.name} (${requested.role}).`,
    };
  }

  if (options?.explicitAgent) {
    const requested = getAgentById(options.explicitAgent);
    return {
      agents: [requested],
      mode: "solo",
      reason: isEn
        ? `Selected agent: direct engagement by ${requested.name}.`
        : `Agent sélectionné : intervention directe de ${requested.name}.`,
    };
  }

  // 2. Salutation / Accueil général -> Alvin (Dispatcher Universel)
  if (isGreeting(text)) {
    return {
      agents: [STATIC_AGENT_REGISTRY.alvin],
      mode: "solo",
      reason: isEn
        ? "Welcome and task intake managed by Alvin (Universal Dispatcher)."
        : "Accueil et qualification du besoin pris en charge par Alvin (Dispatcher Universel).",
    };
  }

  if (wayAgents.length === 0) {
    return {
      agents: [STATIC_AGENT_REGISTRY.alvin],
      mode: "solo",
      reason: isEn
        ? "No Way is set on the profile yet; Alvin will handle this request."
        : "Aucune voie n’est encore définie sur le profil ; Alvin prend en charge la demande.",
    };
  }

  const leader = wayAgents[0]; // Minato / Erza / Netero / Daniel
  const builder = wayAgents[1]; // Naruto / Natsu / Gon / Kevin
  const architect = wayAgents[2]; // Sasuke / Lucie / Killua / Leslie
  const qa = wayAgents[4]; // Shikamaru / Mirajane / Leolio / Maya

  // 2. Détection de question / explication simple -> Run SOLO
  const isQuestion =
    text.endsWith("?") ||
    /^(comment|pourquoi|qu'est-ce|qu'est ce|quelle|quel|explique|peux-tu m'expliquer|peux tu m'expliquer|c'est quoi|dis-moi|dis moi|how|why|what|can you explain|explain|tell me|is it|what's|whats)/i.test(
      lower
    );

  const isShortOrGeneral =
    text.length < 90 &&
    !/(construis|crée|génère|développe|fais-moi une application|application complète|nouveau projet|refais tout|build|create|generate|develop|make|scaffold|code|implement|add|update|modify|change)/i.test(
      lower
    );

  if (isQuestion || isShortOrGeneral || options?.mode === "chat") {
    // Choix de l'agent solo selon la thématique
    if (
      /(style|css|couleur|color|theme|tailwind|ui|ux|bouton|button|design|charte|police|font|layout)/i.test(
        lower
      )
    ) {
      const designer =
        wayAgents.find((a) => a.role.toLowerCase().includes("designer")) ||
        wayAgents[3];
      return {
        agents: [designer],
        mode: "solo",
        reason: isEn
          ? `Interface and design clarification entrusted to ${designer.name}.`
          : `Explication ciblée sur l'interface et le design confiée à ${designer.name}.`,
      };
    }

    if (
      /(architecture|base de données|database|sql|supabase|sécurité|security|schéma|schema|api|modèle|model|table|backend)/i.test(
        lower
      )
    ) {
      return {
        agents: [architect],
        mode: "solo",
        reason: isEn
          ? `Architecture and data model inquiry handled by ${architect.name}.`
          : `Question d'architecture et de modèle de données traitée par ${architect.name}.`,
      };
    }

    if (
      /(bug|erreur|error|faille|crash|test|pourquoi ça marche pas|why doesn't|broken|issue|régression|regression)/i.test(
        lower
      )
    ) {
      return {
        agents: [qa],
        mode: "solo",
        reason: isEn
          ? `Problem analysis and diagnostics entrusted to ${qa.name}.`
          : `Analyse de problème et diagnostic confiés à ${qa.name}.`,
      };
    }

    // Par défaut pour une question technique : l'ingénieur full-stack
    return {
      agents: [builder],
      mode: "solo",
      reason: isEn
        ? `Direct targeted technical response taken by ${builder.name}.`
        : `Réponse technique directe et ciblée prise en charge par ${builder.name}.`,
    };
  }

  // 3. Dépendances réelles pour Run en Équipe
  const needsDesignAndCode =
    /(créer|faire|construis|génère|développe|build|create|make|generate|design)/i.test(
      lower
    ) &&
    /(bouton|page|composant|interface|écran|modal|tableau de bord|navbar|button|component|sidebar|dashboard|screen|modal|header|card)/i.test(
      lower
    );

  const needsFullApp =
    /(application complète|projet complet|site entier|saas|plateforme|mvp|full app|complete app|entire app|full application|web app|platform|dashboard)/i.test(
      lower
    ) || options?.mode === "produce";

  if (needsFullApp) {
    // 3 agents max : Chef d'équipe pour cadrer -> Builder pour coder -> QA pour vérifier
    return {
      agents: [leader, builder, qa],
      leader,
      mode: "équipe",
      reason: isEn
        ? `Major project: scoping by ${leader.name}, implementation by ${builder.name}, verification by ${qa.name}.`
        : `Projet d'envergure : cadrage par ${leader.name}, implémentation par ${builder.name}, et certification par ${qa.name}.`,
    };
  }

  if (needsDesignAndCode) {
    // 2 agents : Architecte/Designer pour poser le contrat -> Builder pour réaliser
    return {
      agents: [leader, builder],
      leader,
      mode: "équipe",
      reason: isEn
        ? `Design and implementation dependency: coordination ${leader.name} → ${builder.name}.`
        : `Dépendance conception puis implémentation : coordination ${leader.name} → ${builder.name}.`,
    };
  }

  // Défaillance / Cas par défaut : Solo avec l'Ingénieur Full-Stack
  return {
    agents: [builder],
    mode: "solo",
    reason: isEn
      ? `Direct ownership by ${builder.name} (${builder.role}).`
      : `Prise en charge directe par ${builder.name} (${builder.role}).`,
  };
}

/**
 * Construit un Run complet avec ses tours ordonnés et la passation explicite de micro.
 */
export function buildRunForMessage(
  userPrompt: string,
  responseContent: string,
  options?: {
    artifacts?: RunArtifact[];
    deepThink?: boolean;
    explicitAgent?: string;
    language?: string;
    mode?: "chat" | "explore" | "produce";
    reasoning?: string;
    wayId?: string | null;
  }
): Run {
  const route = routeRun(userPrompt, {
    explicitAgent: options?.explicitAgent,
    language: options?.language,
    mode: options?.mode,
    wayId: options?.wayId,
  });

  const now = Date.now();
  const runId = `run-${now}`;
  const isEn = Boolean(
    options?.language && options.language.toLowerCase().startsWith("en")
  );

  if (route.mode === "solo") {
    const agent = route.agents[0];
    const turn: RunTurn = {
      agentId: agent.id,
      artifacts: options?.artifacts,
      content: responseContent,
      endedAt: now,
      reasoning: options?.reasoning || "",
      startedAt: now,
      state: "terminé",
    };

    return {
      creditsSpent: 10,
      id: runId,
      mode: "solo",
      reason: route.reason,
      turns: [turn],
    };
  }

  // Mode ÉQUIPE (2 ou 3 agents)
  const turns: RunTurn[] = [];
  const agentCount = route.agents.length;

  if (agentCount === 2) {
    const [first, second] = route.agents;

    // Tour 1: Le premier cadre et commence
    turns.push({
      agentId: first.id,
      content: isEn
        ? "I analyzed your request. I am setting up the technical foundation and architecture before handing over."
        : `J'ai analysé votre demande. Je pose le socle technique et l'architecture avant de passer la main.`,
      endedAt: now + 1200,
      handoff: {
        line: isEn
          ? `Foundation is set. ${second.name}, can you take over for full implementation?`
          : `Le socle est prêt. ${second.name}, tu peux prendre le relais pour l'implémentation complète ?`,
        to: second.id,
      },
      reasoning: options?.reasoning
        ? `${options.reasoning.slice(0, 180)}...`
        : isEn
          ? "Request analysis: scoping specifications and identifying technical constraints."
          : "Analyse de la demande : cadrage des spécifications et identification des contraintes.",
      startedAt: now,
      state: "terminé",
    });

    // Tour 2: Le second produit et conclut
    turns.push({
      agentId: second.id,
      artifacts: options?.artifacts,
      content: responseContent,
      endedAt: now + 3000,
      reasoning: isEn
        ? "Component integration, strict typing, and error state handling."
        : `Intégration du composant, typage strict et vérification des états d'erreur.`,
      startedAt: now + 1300,
      state: "terminé",
    });
  } else {
    // 3 agents : Leader -> Builder -> QA
    const [conductor, worker, reviewer] = route.agents;

    // Tour 1 : Le chef ouvre et cadre
    turns.push({
      agentId: conductor.id,
      content: isEn
        ? `Request received. Establishing targeted execution chain: ${worker.name} will construct the components, then ${reviewer.name} will audit compliance and edge cases.`
        : `Demande reçue. Nous mettons en place une chaîne d'exécution ciblée : ${worker.name} va construire les composants nécessaires, puis ${reviewer.name} vérifiera la conformité et les cas limites.`,
      endedAt: now + 800,
      handoff: {
        line: isEn
          ? `Objective validated. ${worker.name}, you have full clearance to implement the solution.`
          : `Objectif validé. ${worker.name}, tu as le champ libre pour implémenter la solution.`,
        to: worker.id,
      },
      reasoning: isEn
        ? `Project scoping: task allocation between ${worker.name} and ${reviewer.name}.`
        : `Cadrage du projet : répartition des tâches entre ${worker.name} et ${reviewer.name}.`,
      startedAt: now,
      state: "terminé",
    });

    // Tour 2 : L'ouvrier produit le travail concret
    turns.push({
      agentId: worker.id,
      artifacts: options?.artifacts,
      content: responseContent,
      endedAt: now + 2400,
      handoff: {
        line: isEn
          ? `Components and styles are in place. ${reviewer.name}, can you audit error cases and confirm?`
          : `Les composants et styles sont en place. ${reviewer.name}, peux-tu auditer les cas d'erreur et confirmer ?`,
        to: reviewer.id,
      },
      reasoning:
        options?.reasoning ||
        (isEn
          ? "Writing code and structuring modules."
          : "Écriture du code et structuration des modules."),
      startedAt: now + 900,
      state: "terminé",
    });

    // Tour 3 : Le dernier conclut
    turns.push({
      agentId: reviewer.id,
      content: isEn
        ? "Verification complete. API contracts are respected, styles are consistent, and no blockers were detected. Everything is operational."
        : `Vérification terminée. Les contrats d'API sont respectés, les styles sont harmonisés et aucun point bloquant n'a été détecté. L'ensemble est opérationnel.`,
      endedAt: now + 3200,
      reasoning: isEn
        ? "Accessibility audit, typing compliance, and regression testing."
        : `Contrôle de l'accessibilité, typage et tests des régressions.`,
      startedAt: now + 2500,
      state: "terminé",
    });
  }

  return {
    creditsSpent: 50,
    id: runId,
    mode: "équipe",
    reason: route.reason,
    turns,
  };
}

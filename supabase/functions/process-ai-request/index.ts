import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { classifyIntent } from './intentRouter.ts';
import { WorkspaceFrameParser, type RawWorkspaceFrame } from '../_shared/tolerantParsing.ts';
import { parseMissionPlan } from '../_shared/missionPlan.ts';
import { streamUI, type AgentUIPhase } from './streamUI.ts';
import { createToolEnabledChatResponse } from "./toolCalling.ts";
import { normalizeSelectedConnectorIds } from "./connectorTools.ts";
import { fetchGeminiInteractions } from "./geminiInteractions.ts";
import {
  consumeManagedCredit,
  isSupportedProvider,
  PROVIDER_CONFIGS,
  resolveAIProvider,
  type Provider,
  type RequestedMode,
} from './aiProvider.ts';

/**
 * process-ai-request — proxy IA sécurisé.
 *
 * Les clés fournisseur ne sont utilisées que dans cette Edge Function.
 * Le navigateur ne reçoit jamais la clé centralisée ni la clé BYOK déchiffrée.
 */

const DEFAULT_ALLOWED_ORIGINS = [
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'https://idealy.app',
];

type LLMRequest = {
  prompt: string;
  systemPrompt?: string;
  provider?: Provider;
  model?: string;
  stream?: boolean;
  maxTokens?: number;
  mode?: RequestedMode;
  missionId?: string | null;
  idempotencyKey?: string;
  intentOnly?: boolean;
  intentCategory?: 'CONVERSATION' | 'IDEATION' | 'EXECUTION';
  uiStream?: boolean;
  uiPhase?: AgentUIPhase;
  uiProgress?: number;
  planOnly?: boolean;
  workspaceStream?: boolean;
  squadRun?: boolean;
  language?: string;
  connectors?: string[];
};

const DEFAULT_MODELS: Record<Provider, string> = {
  anthropic: 'claude-sonnet-4-6',
  deepseek: 'deepseek-chat',
  gemini: 'gemini-4-hydrogen',
  groq: 'openai/gpt-oss-120b',
  moonshot: 'kimi-k3',
  openai: 'gpt-5',
  openrouter: 'openrouter/free',
  together: 'openai/gpt-oss-120b',
};

const DEFAULT_ALLOWED_MODELS: Record<Provider, readonly string[]> = {
  anthropic: ['claude-sonnet-4-6', 'claude-haiku-4-5', 'claude-opus-4-7'],
  deepseek: ['deepseek-chat', 'deepseek-v4-flash', 'deepseek-v4-pro'],
  gemini: ['gemini-4-hydrogen'],
  groq: ['openai/gpt-oss-120b', 'moonshotai/kimi-k2-instruct'],
  moonshot: ['kimi-k3', 'kimi-k2.7-code', 'kimi-k2.6', 'kimi-k2.5'],
  openai: ['gpt-5', 'gpt-5-mini', 'gpt-5-nano'],
  openrouter: ['openrouter/free', 'deepseek/deepseek-coder'],
  together: ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'meta-llama/Llama-3.3-70B-Instruct-Turbo'],
};

const MODEL_ALIASES: Partial<Record<Provider, Readonly<Record<string, string>>>> = {
  groq: { 'llama-3.3-70b-versatile': 'openai/gpt-oss-120b' },
};

function getAllowedModels(): Record<Provider, readonly string[]> {
  const raw = Deno.env.get('IDEALY_PROVIDER_MODELS_JSON');
  if (!raw) return DEFAULT_ALLOWED_MODELS;

  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const configured = { ...DEFAULT_ALLOWED_MODELS } as Record<Provider, readonly string[]>;
    for (const provider of Object.keys(DEFAULT_ALLOWED_MODELS) as Provider[]) {
      const values = parsed[provider];
      if (Array.isArray(values)) {
        const models = values
          .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
          .map((value) => MODEL_ALIASES[provider]?.[value] ?? value);
        if (models.length > 0) configured[provider] = Array.from(new Set(models)).slice(0, 50);
      }
    }
    return configured;
  } catch {
    return DEFAULT_ALLOWED_MODELS;
  }
}

const MAX_PROMPT_CHARS = 120_000;
const MAX_SYSTEM_PROMPT_CHARS = 20_000;
const DEFAULT_OUTPUT_TOKENS = 30_000;
// Absolute request ceiling (1M). Each provider is then limited by its own budget
// (what Idealy allows) and by the hard cap the provider API actually accepts.
const MAX_OUTPUT_TOKENS = 1_000_000;
const PROVIDER_OUTPUT_BUDGETS: Record<Provider, number> = {
  anthropic: 500_000,
  deepseek: 200_000,
  gemini: 500_000,
  groq: 128_000,
  moonshot: 200_000,
  openai: 200_000,
  openrouter: 64_000,
  together: 128_000,
};
// Largest max_tokens a single provider call accepts. Sending more makes the API
// answer 400, so longer builds are produced file by file with continuation.
// Override with AI_MAX_OUTPUT_TOKENS_<PROVIDER> after checking the model's limit.
const PROVIDER_API_CAPS: Record<Provider, number> = {
  anthropic: 64_000,
  deepseek: 64_000,
  gemini: 65_536,
  groq: 32_000,
  moonshot: 64_000,
  openai: 128_000,
  openrouter: 64_000,
  together: 32_000,
};
function outputCeilingFor(provider: Provider): number {
  const override = Number(Deno.env.get(`AI_MAX_OUTPUT_TOKENS_${provider.toUpperCase()}`));
  const apiCap = Number.isInteger(override) && override >= 128 ? override : PROVIDER_API_CAPS[provider];
  return Math.min(apiCap, PROVIDER_OUTPUT_BUDGETS[provider], MAX_OUTPUT_TOKENS);
}
const MAX_IDEMPOTENCY_KEY_CHARS = 180;
const WORKSPACE_SYSTEM_PROMPT = `
Tu es le Builder d’Idealy. Pour une mission EXECUTION, réponds uniquement avec des lignes NDJSON valides, sans markdown ni texte autour. Une ligne par événement, dans cet ordre pour chaque fichier :
{"type":"build_log","message":"Initialisation des fichiers du projet..."}
{"type":"file_started","path":"src/App.tsx","language":"tsx"}
{"type":"file_content","path":"src/App.tsx","content":"contenu complet du fichier"}
Émets régulièrement {"type":"build_log","message":"..."} en une phrase courte et concrète entre les fichiers pour montrer ta progression réelle (ex. "Création de l'en-tête et navigation...", "Mise en place du thème et typographie...", "Assemblage de la page principale..."). N’émets jamais file_saved : le serveur calcule le checksum et confirme l’écriture. Le champ content doit contenir le texte source brut du fichier, jamais une chaîne source sérialisée une seconde fois. Pour package.json, écris un manifeste JSON valide avec de vrais retours à la ligne.

CONTRAINTE ABSOLUE DE CONTENU & DESIGN :
- Ne recopie JAMAIS littéralement la phrase du prompt utilisateur comme titre principal ou paragraphe (ex. ne jamais afficher "fais moi une page web qui présente X" dans l'interface). Produis une vraie identité produit, des titres éditoriaux soignés, des données crédibles et de vraies interactions.
- Tu DOIS écrire un \`src/App.tsx\` (ou \`app/page.tsx\` pour Next.js) complet et sur-mesure ; ne laisse JAMAIS de squelette d'amorçage ni le marqueur \`@idealy-scaffold-stub\`.

CHOIX DE STACK INTELLIGENT ET ARBORESCENCE MODULAIRE :
- Adapte la stack au besoin réel : ne force PAS \`shadcn/ui\` ni \`@radix-ui/react-slot\` sur un site vitrine, un portfolio ou une page marketing quand React + Vite + CSS/Tailwind propre suffit (ou Astro, HTML/CSS/JS, Vue, Svelte, Next.js). N'ajoute une librairie UI (comme Radix/shadcn) que si des contrôles complexes (modales, menus complexes, tableaux filtrables) le justifient vraiment.
- RESPECTE LE MULTIFICHIERS MODULAIRE : crée une architecture claire et exécutable dans des dossiers dédiés (routes/pages, components/, lib/, hooks/, data/, styles/).
- Pour React / Vite : inclut package.json (React, lucide-react, Tailwind si utilisé + uniquement les paquets réellement importés), vite.config.ts, tsconfig.json, index.html, src/main.tsx, src/App.tsx, src/styles.css et des modules métier sous src/components/, src/data/.
- Pour Next.js App Router : inclut app/layout.tsx, app/page.tsx, routes additionnelles app/.../page.tsx, next.config.ts, tailwind.config.ts, components/ et lib/.
- Respecte les autres frameworks explicitement demandés (Vue/Nuxt, Svelte/SvelteKit, Astro, Angular, Remix, Python Django/FastAPI/Flask, PHP/Laravel, Ruby on Rails, Node.js, Go, Rust) avec leur arborescence native et manifestes exacts.
- Pour chaque package importé dans les fichiers source, vérifie impérativement sa présence exacte dans package.json ou le manifeste correspondant afin que \`npm install && npm run build\` réussisse sans erreur.
- Garde des états réels (hover, focus-visible, loading, empty, error), du responsive 390px/820px/1440px, un contraste accessible clair/sombre et prefers-reduced-motion.
- N’écris JAMAIS de placeholder (« // TODO », « // rest of code », stubs factices) ni de lockfile fabriqué.

PROGRESSION ET SÉCURITÉ :
- Émets des événements de fichiers complets et vérifiables. Ne simule pas une compilation ou un déploiement qui n’a pas eu lieu.
- Chaque chemin doit être relatif, sûr et unique ; chaque contenu doit être complet ; aucun secret, fichier .env, chemin absolu ou segment .. n’est autorisé.`;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getCorsHeaders(req: Request): Record<string, string> {
  const configuredOrigins = (Deno.env.get('IDEALY_ALLOWED_ORIGINS') ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  const allowedOrigins = configuredOrigins.length > 0 ? configuredOrigins : DEFAULT_ALLOWED_ORIGINS;
  const requestOrigin = req.headers.get('Origin');
  const allowOrigin = requestOrigin && allowedOrigins.includes(requestOrigin)
    ? requestOrigin
    : allowedOrigins[0];

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

function jsonError(message: string, status: number, headers: Record<string, string>, code?: string): Response {
  return new Response(JSON.stringify({ error: message, ...(code ? { code } : {}) }), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json' },
  });
}

function isRequestedMode(value: unknown): value is RequestedMode {
  return value === undefined || value === 'auto' || value === 'free' || value === 'trial' || value === 'byok';
}

function isValidUUID(value: string): boolean {
  return UUID_PATTERN.test(value);
}

function normalizeResponseLanguage(value: unknown): 'fr' | 'en' | 'es' {
  if (value === 'en' || value === 'es' || value === 'fr') return value;
  if (typeof value === 'string') {
    const base = value.trim().toLowerCase().split('-')[0];
    if (base === 'en' || base === 'es' || base === 'fr') return base;
  }
  return 'fr';
}

function isAgentUIPhase(value: unknown): value is AgentUIPhase {
  return value === 'planning' || value === 'building' || value === 'validating' || value === 'completed' || value === 'needs-fix';
}

/**
 * Keep ordinary conversation on the provider's native token stream.
 * The bounded server tool loop is used when the user's request signals live
 * research or media retrieval/generation.
 */
function shouldUseChatTools(prompt: string): boolean {
  const normalized = prompt.toLocaleLowerCase();
  const researchTerms = [
    "search the web", "web search", "look up", "do research", "research this",
    "find sources", "cite sources", "latest", "current news", "today's", "today",
    "on the internet", "online sources", "fact check", "search online",
    "recherche sur le web", "recherche web", "fais des recherches", "faire des recherches",
    "cherche sur internet", "sur le web", "sources fiables", "sources officielles",
    "références officielles", "actualités", "aujourd'hui", "à jour", "récent",
    "recherches en ligne", "buscar en internet", "busca en la web", "investiga",
    "fuentes oficiales", "noticias actuales", "hoy", "últimas noticias",
  ];
  const imageTerms = [
    "pexels", "stock photos", "real photos", "real images", "search images",
    "find photos", "find images", "generate an image", "generate image",
    "create an image", "make an image", "draw a", "generate a logo", "create a logo",
    "image generation", "illustration", "poster", "artwork",
    "génère une image", "générer une image", "crée une image", "créer une image",
    "fais moi une image", "fais-moi une image", "dessine", "crée un logo", "génère un logo",
    "crée un visuel", "génère un visuel", "génère un avatar", "crée une affiche",
    "génération d'image", "génération d’images", "cherche des images",
    "chercher des images", "photos réelles", "images réelles", "photos libres",
    "recherche d'images", "buscar imágenes", "genera una imagen", "crear una imagen",
    "dibuja", "fotos reales", "imágenes reales",
  ];
  return researchTerms.some((term) => normalized.includes(term)) ||
    imageTerms.some((term) => normalized.includes(term));
}

function normalizeWorkspacePath(path: string) {
  const normalized = path.trim().replaceAll('\\', '/').replace(/^\.\//, '');
  if (!normalized || normalized.startsWith('/') || normalized.includes('..') || normalized.length > 240) {
    throw new Error('Invalid mission file path.');
  }
  return normalized;
}

type WorkspaceFrame =
  | { language?: string; path: string; type: 'file_started' }
  | { content: string; path: string; type: 'file_content' }
  | { message: string; type: 'build_log' };

function toWorkspaceFrame(frame: RawWorkspaceFrame): WorkspaceFrame | null {
  try {
    if (frame.type === 'build_log' && typeof frame.message === 'string') {
      return { message: frame.message.slice(0, 2_000), type: 'build_log' };
    }
    if (frame.type === 'file_started' && typeof frame.path === 'string') {
      return {
        ...(typeof frame.language === 'string' ? { language: frame.language.slice(0, 80) } : {}),
        path: normalizeWorkspacePath(frame.path),
        type: 'file_started',
      };
    }
    if (frame.type === 'file_content' && typeof frame.path === 'string' && typeof frame.content === 'string') {
      // An oversized file is skipped on its own; it must not abort the build.
      if (frame.content.length > 300_000) return null;
      return { content: frame.content, path: normalizeWorkspacePath(frame.path), type: 'file_content' };
    }
  } catch {
    // Unsafe or invalid path: ignore this frame only.
  }
  return null;
}

async function checksum(content: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(content));
  return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function appendMissionFileEvent(
  supabaseAdmin: ReturnType<typeof createClient>,
  input: {
    eventType: string;
    fileVersion?: number;
    missionId: string;
    path?: string;
    payload?: Record<string, unknown>;
    idempotencyKey: string;
  },
) {
  const { data, error } = await supabaseAdmin.rpc('append_mission_file_event', {
    p_event_type: input.eventType,
    p_file_version: input.fileVersion ?? null,
    p_idempotency_key: input.idempotencyKey,
    p_mission_id: input.missionId,
    p_path: input.path ?? null,
    p_payload: input.payload ?? {},
  });
  if (error) throw new Error(`Mission file event persistence failed: ${error.message}`);
  return Number(data);
}

async function emitMissionFileEvent(
  controller: ReadableStreamDefaultController<Uint8Array>,
  encoder: TextEncoder,
  supabaseAdmin: ReturnType<typeof createClient>,
  event: {
    eventType: string;
    file?: Record<string, unknown>;
    fileVersion?: number;
    missionId: string;
    path?: string;
    payload?: Record<string, unknown>;
    idempotencyKey: string;
  },
) {
  const sequence = await appendMissionFileEvent(supabaseAdmin, event);
  controller.enqueue(encoder.encode(`data: ${JSON.stringify({
    event: { ...event, idempotencyKey: undefined, sequence },
    type: 'idealy_file_event',
  })}\n\n`));
}

async function streamWorkspaceBuild(
  llmRes: Response,
  controller: ReadableStreamDefaultController<Uint8Array>,
  encoder: TextEncoder,
  supabaseAdmin: ReturnType<typeof createClient>,
  input: {
    idempotencyKey: string;
    missionId: string;
    signal?: AbortSignal;
  },
) {
  const reader = llmRes.body?.getReader();
  if (!reader) throw new Error('Workspace provider returned no stream.');
  const decoder = new TextDecoder();
  let providerPending = '';
  const frameParser = new WorkspaceFrameParser();
  const pendingFiles = new Map<string, { language?: string; version: number }>();
  let savedFileCount = 0;

  const persistFrame = async (frame: WorkspaceFrame) => {
    if (input.signal?.aborted) throw new DOMException('Workspace stream cancelled.', 'AbortError');
    if (frame.type === 'build_log') {
      await emitMissionFileEvent(controller, encoder, supabaseAdmin, {
        eventType: 'build_log',
        idempotencyKey: `${input.idempotencyKey}:log:${savedFileCount}:${await checksum(frame.message)}`,
        missionId: input.missionId,
        payload: { message: frame.message },
      });
      return;
    }

    if (frame.type === 'file_started') {
      // A repeated file_started simply restarts that file (upsert below).
      const version = 1;
      const { error } = await supabaseAdmin.from('mission_files').upsert({
        content: '',
        language: frame.language ?? null,
        mission_id: input.missionId,
        path: frame.path,
        source: 'builder',
        status: 'writing',
        version,
      }, { onConflict: 'mission_id,path,version' });
      if (error) throw new Error(`Mission file write failed: ${error.message}`);
      pendingFiles.set(frame.path, { language: frame.language, version });
      await emitMissionFileEvent(controller, encoder, supabaseAdmin, {
        eventType: 'file_started',
        file: { missionId: input.missionId, path: frame.path, status: 'writing', version },
        fileVersion: version,
        idempotencyKey: `${input.idempotencyKey}:file:${frame.path}:${version}:started`,
        missionId: input.missionId,
        path: frame.path,
        payload: { language: frame.language ?? null },
      });
      return;
    }

    if (!pendingFiles.has(frame.path)) {
      // The model skipped file_started: open the file implicitly.
      await persistFrame({ path: frame.path, type: 'file_started' });
    }
    const pendingFile = pendingFiles.get(frame.path)!;
    const fileChecksum = await checksum(frame.content);
    const { error } = await supabaseAdmin.from('mission_files').update({
      checksum: fileChecksum,
      content: frame.content,
      status: 'saved',
    }).eq('mission_id', input.missionId).eq('path', frame.path).eq('version', pendingFile.version);
    if (error) throw new Error(`Mission file save failed: ${error.message}`);
    await emitMissionFileEvent(controller, encoder, supabaseAdmin, {
      eventType: 'file_content',
      file: { content: frame.content, language: pendingFile.language, missionId: input.missionId, path: frame.path, status: 'writing', version: pendingFile.version },
      fileVersion: pendingFile.version,
      idempotencyKey: `${input.idempotencyKey}:file:${frame.path}:${pendingFile.version}:content`,
      missionId: input.missionId,
      path: frame.path,
      payload: { bytes: frame.content.length },
    });
    await emitMissionFileEvent(controller, encoder, supabaseAdmin, {
      eventType: 'file_saved',
      file: { checksum: fileChecksum, content: frame.content, language: pendingFile.language, missionId: input.missionId, path: frame.path, status: 'saved', version: pendingFile.version },
      fileVersion: pendingFile.version,
      idempotencyKey: `${input.idempotencyKey}:file:${frame.path}:${pendingFile.version}:saved`,
      missionId: input.missionId,
      path: frame.path,
      payload: { checksum: fileChecksum },
    });
    pendingFiles.delete(frame.path);
    savedFileCount += 1;
  };

  const persistRawFrames = async (rawFrames: RawWorkspaceFrame[]) => {
    for (const raw of rawFrames) {
      const frame = toWorkspaceFrame(raw);
      if (frame) await persistFrame(frame);
    }
  };

  const consumeProviderLine = async (line: string) => {
    if (!line.startsWith('data: ')) return;
    const raw = line.slice(6).trim();
    if (!raw || raw === '[DONE]') return;
    let chunk: { choices?: Array<{ delta?: { content?: string } }> };
    try {
      chunk = JSON.parse(raw);
    } catch {
      return; // keep-alive or partial provider event
    }
    const content = chunk.choices?.[0]?.delta?.content;
    if (!content) return;
    await persistRawFrames(frameParser.feed(content));
  };

  try {
    while (true) {
      if (input.signal?.aborted) throw new DOMException('Workspace stream cancelled.', 'AbortError');
      const { done, value } = await reader.read();
      if (done) break;
      providerPending += decoder.decode(value, { stream: true });
      const providerLines = providerPending.split('\n');
      providerPending = providerLines.pop() ?? '';
      for (const line of providerLines) await consumeProviderLine(line);
    }
    if (providerPending.trim()) await consumeProviderLine(providerPending);
    await persistRawFrames(frameParser.flush());
  } finally {
    if (input.signal?.aborted) await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }

  // Files the model started but never finished (truncated output): mark them
  // as errors so they are visible to validation, but keep everything that was
  // saved. The review loop asks the builder to complete the missing files.
  const incompletePaths = Array.from(pendingFiles.keys());
  if (incompletePaths.length > 0) {
    await supabaseAdmin.from('mission_files')
      .update({ status: 'error' })
      .eq('mission_id', input.missionId)
      .eq('status', 'writing')
      .in('path', incompletePaths);
  }
  const skippedFrames = frameParser.droppedFrames + incompletePaths.length;
  if (skippedFrames > 0 && savedFileCount > 0) {
    await emitMissionFileEvent(controller, encoder, supabaseAdmin, {
      eventType: 'build_log',
      idempotencyKey: `${input.idempotencyKey}:log:partial`,
      missionId: input.missionId,
      payload: {
        message: `${skippedFrames} fichier(s) incomplet(s) ignoré(s) ; ${savedFileCount} fichier(s) enregistré(s). La vérification demandera de compléter le reste.`,
      },
    });
  }
  if (savedFileCount === 0) {
    throw new Error(`The builder returned no valid files (${frameParser.droppedFrames} broken frame(s), ${frameParser.ignoredLines} ignored line(s)).`);
  }

  await emitMissionFileEvent(controller, encoder, supabaseAdmin, {
    eventType: 'validation_result',
    idempotencyKey: `${input.idempotencyKey}:validation`,
    missionId: input.missionId,
    payload: { status: 'pending', source: 'workspace-persistence' },
  });
  await emitMissionFileEvent(controller, encoder, supabaseAdmin, {
    eventType: 'mission_completed',
    idempotencyKey: `${input.idempotencyKey}:completed`,
    missionId: input.missionId,
    payload: { fileCount: savedFileCount },
  });

  const assistantMessage = 'La première version de votre application a été générée et enregistrée dans le workspace. Les fichiers sont disponibles dans l’onglet Code.';
  controller.enqueue(encoder.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: assistantMessage } }] })}\n\n`));
  controller.enqueue(encoder.encode('data: [DONE]\n\n'));
}


/**
 * Use configured server-side providers automatically. The client never needs
 * to choose a vendor, and one missing secret must not disable every other key.
 */
const AUTOMATIC_PROVIDER_ORDER: Provider[] = [
  "groq",
  "openrouter",
  "gemini",
  "deepseek",
  "openai",
  "anthropic",
  "together",
  "moonshot",
];

type ResolvedProvider = Awaited<ReturnType<typeof resolveAIProvider>>;

async function resolveConfiguredAIProvider(
  userId: string,
  supabaseAdmin: ReturnType<typeof createClient>,
  preferredProvider: Provider,
  preferredModel: string,
  mode: RequestedMode,
): Promise<ResolvedProvider> {
  const candidates = mode === "byok"
    ? [preferredProvider]
    : Array.from(new Set([preferredProvider, ...AUTOMATIC_PROVIDER_ORDER]));
  let lastError: unknown = null;

  for (const candidate of candidates) {
    if (
      candidate !== preferredProvider &&
      !Deno.env.get(PROVIDER_CONFIGS[candidate].envKey)?.trim()
    ) {
      continue;
    }
    try {
      return await resolveAIProvider(userId, supabaseAdmin, {
        provider: candidate,
        model: candidate === preferredProvider ? preferredModel : DEFAULT_MODELS[candidate],
        mode,
      });
    } catch (error) {
      lastError = error;
      const message = error instanceof Error ? error.message : String(error);
      // Continue only when the selected provider has no configured managed key.
      // Database failures and invalid encryption settings need real fixes, not masking.
      if (mode === "byok" || !/API key not configured:/i.test(message)) {
        throw error;
      }
    }
  }

  throw lastError ?? new Error("No configured AI provider is available.");
}

const RETRYABLE_PROVIDER_STATUSES = new Set([400, 401, 402, 403, 404, 408, 409, 429, 500, 502, 503, 504]);
const MAX_PROVIDER_ATTEMPTS = AUTOMATIC_PROVIDER_ORDER.length;

async function adaptAnthropicResponse(response: Response, stream: boolean): Promise<Response> {
  if (!response.ok) return response;

  if (!stream) {
    const payload = await response.json().catch(() => null) as
      | { content?: Array<{ type?: string; text?: string }> }
      | null;
    const content = Array.isArray(payload?.content)
      ? payload.content.filter((part) => part.type === "text").map((part) => part.text ?? "").join("")
      : "";
    return new Response(JSON.stringify({ choices: [{ message: { content } }] }), {
      status: response.status,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  if (!response.body) return new Response(null, { status: 502 });
  const reader = response.body.getReader();
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const transformed = new ReadableStream<Uint8Array>({
    start(controller) {
      void (async () => {
        let pending = "";
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          pending += decoder.decode(value, { stream: true });
          const lines = pending.split("\n");
          pending = lines.pop() ?? "";
          for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            const raw = line.slice(6).trim();
            if (!raw || raw === "[DONE]") continue;
            let event: { type?: string; delta?: { text?: unknown } };
            try {
              event = JSON.parse(raw);
            } catch {
              continue;
            }
            if (event.type === "content_block_delta" && typeof event.delta?.text === "string") {
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: event.delta.text } }] })}\n\n`));
            }
            if (event.type === "message_stop") {
              controller.enqueue(encoder.encode("data: [DONE]\n\n"));
              controller.close();
              await reader.cancel().catch(() => undefined);
              return;
            }
          }
        }
        controller.enqueue(encoder.encode("data: [DONE]\n\n"));
        controller.close();
      })().catch((error) => controller.error(error));
    },
    cancel(reason) {
      return reader.cancel(reason);
    },
  });

  return new Response(transformed, {
    status: response.status,
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" },
  });
}

async function fetchProviderWithFallback(input: {
  primary: ResolvedProvider;
  messages: Array<{ role: "system" | "user"; content: string }>;
  maxTokens: number;
  stream: boolean;
  signal: AbortSignal;
  responseHeaders: Record<string, string>;
}): Promise<{ response: Response; resolution: ResolvedProvider }> {
  const candidates = input.primary.mode === "byok"
    ? [input.primary.provider]
    : Array.from(new Set([input.primary.provider, ...AUTOMATIC_PROVIDER_ORDER]));
  let attempts = 0;
  let lastResponse: Response | null = null;
  let lastResolution = input.primary;

  for (const candidate of candidates) {
    if (attempts >= MAX_PROVIDER_ATTEMPTS) break;
    let resolution: ResolvedProvider = input.primary;
    if (candidate !== input.primary.provider) {
      const apiKey = Deno.env.get(PROVIDER_CONFIGS[candidate].envKey)?.trim();
      if (!apiKey) continue;
      resolution = {
        ...input.primary,
        apiKey,
        provider: candidate,
        model: DEFAULT_MODELS[candidate],
      };
    }

    const config = PROVIDER_CONFIGS[resolution.provider];
    const isAnthropic = resolution.provider === "anthropic";
    const providerMessages = input.messages.filter((message) => message.role !== "system");
    const systemText = input.messages
      .filter((message) => message.role === "system")
      .map((message) => message.content)
      .join("\n\n");
    const body = isAnthropic
      ? {
          model: resolution.model,
          max_tokens: Math.min(input.maxTokens, outputCeilingFor(resolution.provider)),
          stream: input.stream,
          ...(systemText ? { system: systemText } : {}),
          messages: providerMessages.map((message) => ({ role: "user", content: message.content })),
        }
      : {
          model: resolution.model,
          messages: input.messages,
          stream: input.stream,
          max_tokens: Math.min(input.maxTokens, outputCeilingFor(resolution.provider)),
          ...(resolution.provider === "moonshot" && resolution.model === "kimi-k3"
            ? { reasoning_effort: "high" }
            : {}),
          ...(resolution.provider === "moonshot" || resolution.provider === "gemini"
            ? {}
            : { temperature: 0.7 }),
        };

    attempts += 1;
    lastResolution = resolution;
    let response: Response;
    try {
      response = resolution.provider === "gemini"
        ? await fetchGeminiInteractions({
            apiKey: resolution.apiKey,
            body,
            signal: input.signal,
          })
        : await fetch(config.url, {
        method: "POST",
        headers: isAnthropic
          ? {
              "x-api-key": resolution.apiKey,
              "anthropic-version": "2023-06-01",
              "Content-Type": "application/json",
            }
          : {
              Authorization: `Bearer ${resolution.apiKey}`,
              "Content-Type": "application/json",
              ...(resolution.provider === "openrouter"
                ? {
                    "HTTP-Referer": Deno.env.get("APP_ORIGIN") ?? "https://idealy.app",
                    "X-Title": "Idealy",
                  }
                : {}),
            },
        body: JSON.stringify(body),
        signal: input.signal,
        });
    } catch (error) {
      if (input.signal.aborted) throw error;
      console.warn(`AI provider request failed before a response (provider=${resolution.provider}); checking configured fallback.`);
      continue;
    }

    if (response.ok) {
      return {
        response: isAnthropic ? await adaptAnthropicResponse(response, input.stream) : response,
        resolution,
      };
    }

    lastResponse = response;
    if (!RETRYABLE_PROVIDER_STATUSES.has(response.status) || attempts >= MAX_PROVIDER_ATTEMPTS) {
      return { response, resolution };
    }

    console.warn(`AI provider returned HTTP ${response.status} (provider=${resolution.provider}); checking configured fallback.`);
    if (response.body) await response.body.cancel().catch(() => undefined);
  }

  return {
    response: lastResponse ?? jsonError(
      "Aucun fournisseur IA configuré ne peut répondre pour le moment.",
      503,
      input.responseHeaders,
      "AI_PROVIDER_UNAVAILABLE",
    ),
    resolution: lastResolution,
  };
}

Deno.serve(async (req) => {
  const headers = getCorsHeaders(req);

  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'POST') return jsonError('Method not allowed.', 405, headers);

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    if (!supabaseUrl || !serviceRoleKey || !anonKey) {
      return jsonError('Supabase server configuration is incomplete.', 500, headers);
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey);
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) return jsonError('Unauthorized.', 401, headers);

    const anonClient = createClient(supabaseUrl, anonKey);
    const { data: { user }, error: userError } = await anonClient.auth.getUser(authHeader.slice('Bearer '.length));
    if (userError || !user) return jsonError('Unauthorized.', 401, headers);

    const body: unknown = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') return jsonError('Invalid JSON request.', 400, headers);
    const input = body as Partial<LLMRequest>;

    const prompt = typeof input.prompt === 'string' ? input.prompt.trim() : '';
    const systemPrompt = input.systemPrompt === undefined
      ? undefined
      : typeof input.systemPrompt === 'string'
        ? input.systemPrompt.trim()
        : null;
    if (!prompt) return jsonError('Prompt is required.', 400, headers);
    if (prompt.length > MAX_PROMPT_CHARS) return jsonError('Prompt is too large.', 413, headers);
    if (systemPrompt === null) return jsonError('systemPrompt must be a string.', 400, headers);
    if (systemPrompt && systemPrompt.length > MAX_SYSTEM_PROMPT_CHARS) return jsonError('systemPrompt is too large.', 413, headers);
    if (input.intentOnly !== undefined && typeof input.intentOnly !== 'boolean') return jsonError('intentOnly must be boolean.', 400, headers);
    if (input.intentCategory !== undefined && !['CONVERSATION', 'IDEATION', 'EXECUTION'].includes(input.intentCategory as string)) return jsonError('Invalid intentCategory.', 400, headers);
    if (input.uiStream !== undefined && typeof input.uiStream !== 'boolean') return jsonError('uiStream must be boolean.', 400, headers);
    if (input.planOnly !== undefined && typeof input.planOnly !== 'boolean') return jsonError('planOnly must be boolean.', 400, headers);
    if (input.workspaceStream !== undefined && typeof input.workspaceStream !== 'boolean') return jsonError('workspaceStream must be boolean.', 400, headers);
    if (input.squadRun !== undefined && typeof input.squadRun !== 'boolean') return jsonError('squadRun must be boolean.', 400, headers);
    if (input.language !== undefined && typeof input.language !== 'string') return jsonError('language must be a string.', 400, headers);
    if (input.language !== undefined && !['fr','en','es'].includes(normalizeResponseLanguage(input.language))) return jsonError('Unsupported language.', 400, headers);
    if (
      input.connectors !== undefined &&
      (!Array.isArray(input.connectors) ||
        input.connectors.length > 20 ||
        input.connectors.some(
          (connector) =>
            typeof connector !== "string" || connector.length > 80
        ))
    ) {
      return jsonError('connectors must be an array of up to 20 connector IDs.', 400, headers);
    }
    const selectedToolConnectors = Array.isArray(input.connectors)
      ? Array.from(
          new Set(
            input.connectors
              .map((connector) => connector.trim().toLowerCase())
              .filter((connector) => ["exa", "fal", "pexels"].includes(connector))
          )
        )
      : [];
    const selectedPluginConnectorIds = normalizeSelectedConnectorIds(
      input.connectors ?? []
    );
    const selectedConnectorIds = Array.from(
      new Set([...selectedToolConnectors, ...selectedPluginConnectorIds])
    );
    if (
      Array.isArray(input.connectors) &&
      input.connectors.length > 0 &&
      selectedConnectorIds.length === 0
    ) {
      return jsonError('No supported connector was selected.', 400, headers);
    }
    if (input.workspaceStream === true && (!input.missionId || !isValidUUID(input.missionId))) return jsonError('workspaceStream requires a missionId.', 400, headers);

    if (input.intentOnly === true) {
      return new Response(JSON.stringify({ intent: classifyIntent(prompt) }), {
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }

    if (input.uiStream === true) {
      if (!isAgentUIPhase(input.uiPhase)) return jsonError('uiPhase is required for uiStream.', 400, headers);
      if (input.uiProgress !== undefined && (typeof input.uiProgress !== 'number' || !Number.isFinite(input.uiProgress))) {
        return jsonError('uiProgress must be a finite number.', 400, headers);
      }
      return streamUI({ headers, missionId: input.missionId, phase: input.uiPhase, progress: input.uiProgress });
    }

    const { data: requestSlot, error: requestSlotError } = await supabaseAdmin
      .rpc('acquire_ai_request_slot', {
        p_minimum_interval_seconds: 3,
        p_user_id: user.id,
      });
    if (requestSlotError) {
      throw new Error(`AI request rate guard failed: ${requestSlotError.message}`);
    }
    if (requestSlot !== true) {
      return jsonError('Too many requests. Please wait a few seconds.', 429, headers, 'RATE_LIMIT');
    }

    const provider = input.provider ?? 'groq';
    if (!isSupportedProvider(provider)) return jsonError('Unsupported provider.', 400, headers);

    const requestedModel = input.model ?? DEFAULT_MODELS[provider];
    const model = MODEL_ALIASES[provider]?.[requestedModel] ?? requestedModel;
    const allowedModels = getAllowedModels();
    if (typeof model !== 'string' || !allowedModels[provider].includes(model)) {
      return jsonError('Model is not allowed for this provider.', 400, headers);
    }

    const stream = input.stream ?? false;
    if (typeof stream !== 'boolean') return jsonError('stream must be boolean.', 400, headers);

    const maxTokens = input.maxTokens ?? DEFAULT_OUTPUT_TOKENS;
    if (!Number.isInteger(maxTokens) || maxTokens < 128 || maxTokens > MAX_OUTPUT_TOKENS) {
      return jsonError(`maxTokens must be an integer between 128 and ${MAX_OUTPUT_TOKENS}.`, 400, headers);
    }

    const mode = input.mode ?? 'auto';
    if (!isRequestedMode(mode)) return jsonError('Invalid AI provider mode.', 400, headers);
    if (input.missionId !== undefined && input.missionId !== null && (typeof input.missionId !== 'string' || !isValidUUID(input.missionId))) {
      return jsonError('missionId must be a UUID.', 400, headers);
    }
    if (input.idempotencyKey !== undefined && (typeof input.idempotencyKey !== 'string' || input.idempotencyKey.length > MAX_IDEMPOTENCY_KEY_CHARS)) {
      return jsonError('idempotencyKey is invalid.', 400, headers);
    }

    if (input.workspaceStream && input.missionId) {
      const { data: mission, error: missionError } = await supabaseAdmin
        .from('missions')
        .select('id')
        .eq('id', input.missionId)
        .eq('user_id', user.id)
        .maybeSingle();
      if (missionError) {
        throw new Error(`Mission ownership check failed: ${missionError.message}`);
      }
      if (!mission) {
        return jsonError('Mission not found.', 404, headers, 'MISSION_NOT_FOUND');
      }
    }

    let resolution = await resolveConfiguredAIProvider(user.id, supabaseAdmin, provider, model, mode);
    const managed = resolution.mode !== 'byok';
    const intentCategory = input.intentCategory ?? 'EXECUTION';
    if (
      selectedConnectorIds.length > 0 &&
      resolution.provider === "anthropic" &&
      stream &&
      !input.workspaceStream &&
      input.planOnly !== true &&
      input.squadRun !== true &&
      !input.missionId &&
      intentCategory !== "EXECUTION"
    ) {
      return jsonError(
        "Selected connectors are not supported with the Anthropic provider yet. Choose a supported provider or deselect the connectors.",
        422,
        headers,
        "CONNECTOR_PROVIDER_UNSUPPORTED"
      );
    }
    let energyRemaining: number | null = null;

    // Mission execution is billed by the canonical Power contract.
    // Simple runs reserve points immediately before the provider call and settle
    // them only after a provider returns HTTP success. Squad runs have their own
    // reserve -> execute -> settle/release lifecycle in orchestrate-mission.
    const isSimpleMission =
      Boolean(input.missionId) &&
      input.squadRun !== true &&
      intentCategory === 'EXECUTION' &&
      input.workspaceStream !== true;
    const isMissionRuntime = Boolean(input.missionId);

    // Legacy managed credits remain only for non-mission chat/ideation.
    // Mission execution is already accounted for by Power and must not debit
    // the legacy user_credits ledger a second time. BYOK never debits either.
    if (managed && !isMissionRuntime) {
      const idempotencyKey = input.idempotencyKey?.trim() || `${user.id}:${crypto.randomUUID()}`;
      const amount = intentCategory === 'CONVERSATION' ? 1 : 3;
      try {
        const debit = await consumeManagedCredit(supabaseAdmin, {
          userId: user.id,
          missionId: null,
          idempotencyKey,
          amount,
          reason: `ai:${intentCategory.toLowerCase()}:${resolution.provider}:${resolution.model}`,
        });
        energyRemaining = debit.energyRemaining;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (/insufficient|energy|credit/i.test(message)) {
          return jsonError('Credits insuffisants pour cette action IA gérée.', 402, headers, 'CREDITS_REQUIRED');
        }
        throw error;
      }
    }

    const config = PROVIDER_CONFIGS[resolution.provider];
    const languageFromRequest = input.language ? normalizeResponseLanguage(input.language) : null;
    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('preferred_language')
      .eq('id', user.id)
      .maybeSingle();
    const responseLanguage = languageFromRequest ?? normalizeResponseLanguage(profile?.preferred_language);
    const languageInstruction =
      responseLanguage === 'en'
        ? 'Always respond in English.'
        : responseLanguage === 'es'
          ? 'Responde siempre en español.'
          : 'Réponds toujours en français.';
    const messages: { role: 'system' | 'user'; content: string }[] = [];
    const effectiveSystemPrompt = input.workspaceStream
      ? `${systemPrompt ?? ''}\n${WORKSPACE_SYSTEM_PROMPT}\n${languageInstruction}`.trim()
      : [systemPrompt, languageInstruction].filter(Boolean).join('\n');
    if (effectiveSystemPrompt) messages.push({ role: 'system', content: effectiveSystemPrompt });
    messages.push({ role: 'user', content: prompt });

    // Production chat and ideation can call the same real research/image tools
    // as the direct AI SDK path. Mission builders keep their strict NDJSON contract.
    const canUseChatTools =
      stream &&
      !input.workspaceStream &&
      input.planOnly !== true &&
      input.squadRun !== true &&
      !input.missionId &&
      intentCategory !== "EXECUTION" &&
      (shouldUseChatTools(prompt) ||
        selectedConnectorIds.length > 0) &&
      resolution.provider !== "anthropic";

    if (canUseChatTools) {
      return createToolEnabledChatResponse({
        apiUrl: config.url,
        apiKey: resolution.apiKey,
        provider: resolution.provider,
        model: resolution.model,
        messages,
        maxTokens,
        language: responseLanguage,
        connectors: selectedConnectorIds,
        accessToken: authHeader.slice("Bearer ".length),
        responseHeaders: headers,
        requestSignal: req.signal,
      });
    }

    let simplePowerReservationKey: string | null = null;
    let simplePowerReservedPoints = 0;
    if (managed && isSimpleMission && input.missionId) {
      const { data: policy, error: policyError } = await supabaseAdmin
        .from('power_action_policies')
        .select('cost_points')
        .eq('action_type', 'mission_simple')
        .eq('is_active', true)
        .maybeSingle();

      const policyCost = Number(policy?.cost_points);
      if (policyError || !Number.isInteger(policyCost) || policyCost <= 0) {
        console.error('Simple mission Power policy unavailable.');
        return jsonError('Le calcul Power est momentanément indisponible. Aucun point n’a été débité.', 503, headers, 'POWER_POLICY_UNAVAILABLE');
      }

      simplePowerReservedPoints = policyCost;
      const basePowerKey = input.idempotencyKey?.trim() || `${user.id}:mission-simple:${input.missionId}`;
      simplePowerReservationKey = `${basePowerKey}:power:simple`;
      if (simplePowerReservationKey.length > 200) {
        return jsonError('La clé de mission est trop longue pour réserver Power.', 400, headers, 'INVALID_POWER_KEY');
      }

      const { data: reservation, error: reserveError } = await supabaseAdmin.rpc('reserve_power_points', {
        p_user_id: user.id,
        p_operation: 'mission_simple',
        p_reserved_points: simplePowerReservedPoints,
        p_idempotency_key: simplePowerReservationKey,
        p_mission_id: input.missionId,
        p_task_id: null,
        p_metadata: { source: 'process-ai-request', providerMode: resolution.mode },
      });

      if (reserveError || !Array.isArray(reservation) || !reservation[0]?.reservation_id) {
        const message = reserveError?.message ?? 'Power reservation returned no result.';
        if (/insufficient|power/i.test(message)) {
          return jsonError('Power insuffisant pour cette mission.', 402, headers, 'POWER_REQUIRED');
        }
        console.error('Simple mission Power reservation failed.');
        return jsonError('La réservation Power a échoué. Réessayez sans relancer plusieurs fois.', 503, headers, 'POWER_RESERVATION_FAILED');
      }
    }

    let providerAttempt: { response: Response; resolution: ResolvedProvider };
    try {
      providerAttempt = await fetchProviderWithFallback({
        primary: resolution,
        messages,
        maxTokens,
        stream,
        signal: req.signal,
        responseHeaders: headers,
      });
    } catch (error) {
      if (simplePowerReservationKey) {
        const { error: releaseError } = await supabaseAdmin.rpc('release_power_reservation', {
          p_idempotency_key: simplePowerReservationKey,
          p_reason: 'AI provider request failed before a response',
        });
        if (releaseError) console.error('Simple mission Power release failed after provider error.');
      }
      throw error;
    }
    const llmRes = providerAttempt.response;
    resolution = providerAttempt.resolution;

    if (!llmRes.ok) {
      if (simplePowerReservationKey) {
        const { error: releaseError } = await supabaseAdmin.rpc('release_power_reservation', {
          p_idempotency_key: simplePowerReservationKey,
          p_reason: `AI provider returned HTTP ${llmRes.status}`,
        });
        if (releaseError) {
          console.error('Simple mission Power reservation remains held after provider failure.');
        }
      }
      const err = await llmRes.json().catch(() => ({ error: llmRes.statusText }));
      return jsonError(err.error?.message ?? err.error ?? 'LLM error.', llmRes.status, headers);
    }

    if (simplePowerReservationKey) {
      const { error: settleError } = await supabaseAdmin.rpc('settle_power_reservation', {
        p_idempotency_key: simplePowerReservationKey,
        p_actual_points: simplePowerReservedPoints,
      });
      if (settleError) {
        await llmRes.body?.cancel().catch(() => undefined);
        const { error: releaseError } = await supabaseAdmin.rpc('release_power_reservation', {
          p_idempotency_key: simplePowerReservationKey,
          p_reason: 'Power settlement failed before output was returned',
        });
        if (releaseError) console.error('Simple mission Power reservation remains held after settlement failure.');
        return jsonError('La génération n’a pas pu être confirmée dans Power. Réessayez dans un instant.', 503, headers, 'POWER_SETTLEMENT_FAILED');
      }
    }

    if (stream) {
      if (input.workspaceStream && input.missionId) {
        const encoder = new TextEncoder();
        const abortController = new AbortController();
        const workspaceReadable = new ReadableStream<Uint8Array>({
          start(controller) {
            streamWorkspaceBuild(llmRes, controller, encoder, supabaseAdmin, {
              idempotencyKey: input.idempotencyKey?.trim() || `${user.id}:${input.missionId}:workspace`,
              missionId: input.missionId as string,
              signal: abortController.signal,
            })
              .then(() => controller.close())
              .catch((error) => {
                const message = error instanceof Error ? error.message : String(error);
                controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'idealy_file_event', event: { eventType: 'mission_error', missionId: input.missionId, path: undefined, payload: { code: 'WORKSPACE_BUILD_FAILED', message }, sequence: 0 } })}\n\n`));
                controller.close();
              });
          },
          cancel() {
            abortController.abort();
            void llmRes.body?.cancel();
          },
        });
        return new Response(workspaceReadable, {
          headers: {
            ...headers,
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache',
          },
        });
      }
      return new Response(llmRes.body, {
        headers: {
          ...headers,
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
        },
      });
    }

    const result: unknown = await llmRes.json().catch(() => null);
    const resultObject =
      result && typeof result === 'object'
        ? result as {
          choices?: Array<{ message?: { content?: unknown } }>;
          error?: unknown;
        }
        : null;
    const rawMessage = resultObject?.choices?.[0]?.message?.content;
    const message = typeof rawMessage === 'string' ? rawMessage.trim() : '';
    if (!message) {
      const providerError = resultObject?.error;
      const detail =
        typeof providerError === 'string'
          ? providerError
          : providerError && typeof providerError === 'object' &&
              'message' in providerError &&
              typeof providerError.message === 'string'
            ? providerError.message
            : 'The provider returned an empty or unsupported response.';
      console.error('AI provider returned no usable message', {
        provider: resolution.provider,
        model: resolution.model,
        status: llmRes.status,
        detail,
      });
      return jsonError(
        'Le fournisseur IA n’a renvoyé aucune réponse exploitable. Vérifie le fournisseur, le modèle et sa configuration.',
        502,
        headers,
        'EMPTY_PROVIDER_RESPONSE',
      );
    }
    if (input.planOnly === true) {
      const plan = parseMissionPlan(message);
      if (!plan) return jsonError('Le fournisseur IA a renvoyé un plan de mission invalide.', 502, headers, 'INVALID_MISSION_PLAN');
      return new Response(JSON.stringify({
        plan,
        energyRemaining,
        mode: resolution.mode,
        model: resolution.model,
        provider: resolution.provider,
        intentCategory,
      }), {
        headers: { ...headers, 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({
      message,
      energyRemaining,
      mode: resolution.mode,
      model: resolution.model,
      provider: resolution.provider,
      intentCategory,
    }), {
      headers: { ...headers, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('process-ai-request failed', error);
    const message = error instanceof Error ? error.message : String(error);
    if (/No BYOK key configured/i.test(message)) return jsonError('No BYOK key is configured for this provider.', 409, headers, 'BYOK_NOT_CONFIGURED');
    if (/AI_KEY_ENCRYPTION_SECRET/i.test(message)) return jsonError('BYOK server encryption is not configured.', 500, headers, 'BYOK_CONFIG_ERROR');
    if (/API key not configured:/i.test(message)) {
      return jsonError(
        'Aucun fournisseur IA direct n’est configuré côté Supabase. Ajoutez au moins une clé de fournisseur dans les secrets des Edge Functions.',
        503,
        headers,
        'AI_PROVIDER_NOT_CONFIGURED',
      );
    }
    return jsonError('Unexpected AI proxy error.', 500, headers);
  }
});

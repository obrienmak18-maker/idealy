import { getDocumentById, saveDocument } from "@/lib/db/queries";
import { buildDesignSpecification, designSpecificationToPrompt } from "@/lib/idealy/design-engine";
import { getUiUxProMaxSystemPromptExtension } from "@/lib/idealy/design-intelligence";
import { languageFromMissionFilePath } from "@/lib/idealy/mission-files";
import {
  createIdealyProjectContext,
  createNextScaffold,
  createReactViteScaffold,
  decideProjectScaffold,
  scaffoldBuilderInstructions,
  type ProjectScaffoldFramework,
  type ScaffoldFile,
} from "../../supabase/functions/_shared/projectScaffold";
import {
  extractIdealyActionFiles,
  WorkspaceFrameParser,
} from "../../supabase/functions/_shared/tolerantParsing";

export type WorkspaceGeneratedFile = {
  path: string;
  content: string;
  language?: string;
  type?: "file" | "directory";
};

export type PersistedWorkspaceManifest = {
  version: 1;
  title: string;
  framework: string;
  files: WorkspaceGeneratedFile[];
};

const KNOWN_BROWSER_PACKAGE_VERSIONS: Record<string, string> = {
  "@radix-ui/react-accordion": "^1.2.3",
  "@radix-ui/react-avatar": "^1.1.3",
  "@radix-ui/react-checkbox": "^1.1.4",
  "@radix-ui/react-dialog": "^1.1.6",
  "@radix-ui/react-dropdown-menu": "^2.1.6",
  "@radix-ui/react-label": "^2.1.2",
  "@radix-ui/react-popover": "^1.1.6",
  "@radix-ui/react-progress": "^1.1.2",
  "@radix-ui/react-scroll-area": "^1.2.3",
  "@radix-ui/react-select": "^2.1.6",
  "@radix-ui/react-separator": "^1.1.2",
  "@radix-ui/react-slider": "^1.2.3",
  "@radix-ui/react-slot": "^1.1.2",
  "@radix-ui/react-switch": "^1.1.3",
  "@radix-ui/react-tabs": "^1.1.3",
  "@radix-ui/react-tooltip": "^1.1.8",
  "@tanstack/react-table": "^8.21.2",
  "class-variance-authority": "^0.7.1",
  clsx: "^2.1.1",
  "date-fns": "^4.1.0",
  "framer-motion": "^12.4.10",
  "lucide-react": "^0.475.0",
  motion: "^12.4.10",
  "react-router-dom": "^7.4.0",
  recharts: "^2.15.1",
  sonner: "^2.0.1",
  "tailwind-merge": "^2.6.0",
  zod: "^3.24.2",
  zustand: "^5.0.3",
};

const MANIFEST_DOC_TITLE = "__idealy_workspace_manifest__";

/**
 * Generates a deterministic UUIDv4 derived from a primary document UUID so
 * multi-file workspace snapshots coexist cleanly in the `Document` table
 * without polluting the primary human-readable document ID.
 */
export function getWorkspaceManifestDocumentId(documentId: string): string {
  const hex = documentId.replace(/-/g, "").toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(hex)) {
    return documentId;
  }
  const toggled = (Number.parseInt(hex.slice(0, 8), 16) ^ 0x5a3c96e1) >>> 0;
  const prefix = toggled.toString(16).padStart(8, "0");
  const combined =
    prefix +
    hex.slice(8, 12) +
    "4" +
    hex.slice(13, 16) +
    "a" +
    hex.slice(17, 32);
  return `${combined.slice(0, 8)}-${combined.slice(8, 12)}-${combined.slice(12, 16)}-${combined.slice(16, 20)}-${combined.slice(20, 32)}`;
}

export async function saveWorkspaceManifestRecord(input: {
  documentId: string;
  files: WorkspaceGeneratedFile[];
  framework: string;
  title: string;
  userId?: string;
}): Promise<void> {
  if (!input.userId || input.files.length === 0) return;
  const payload: PersistedWorkspaceManifest = {
    files: input.files
      .filter((file) => file.type !== "directory")
      .map((file) => ({
        content: file.content,
        language: file.language ?? languageFromMissionFilePath(file.path) ?? "text",
        path: normalizeRelativeFilePath(file.path),
        type: "file",
      })),
    framework: input.framework,
    title: input.title,
    version: 1,
  };
  await saveDocument({
    content: JSON.stringify(payload),
    id: getWorkspaceManifestDocumentId(input.documentId),
    kind: "text",
    title: MANIFEST_DOC_TITLE,
    userId: input.userId,
  }).catch(() => undefined);
}

export async function getWorkspaceManifestRecord(
  documentId: string,
): Promise<PersistedWorkspaceManifest | null> {
  try {
    const doc = await getDocumentById({
      id: getWorkspaceManifestDocumentId(documentId),
    });
    if (!doc?.content || doc.title !== MANIFEST_DOC_TITLE) return null;
    const parsed = JSON.parse(doc.content) as Partial<PersistedWorkspaceManifest>;
    if (!parsed || !Array.isArray(parsed.files) || parsed.files.length === 0) {
      return null;
    }
    return {
      files: parsed.files.filter(
        (f): f is WorkspaceGeneratedFile =>
          Boolean(f && typeof f.path === "string" && typeof f.content === "string"),
      ),
      framework: typeof parsed.framework === "string" ? parsed.framework : "react-vite-typescript",
      title: typeof parsed.title === "string" ? parsed.title : "Project",
      version: 1,
    };
  } catch {
    return null;
  }
}

export function normalizeRelativeFilePath(path: string): string {
  return path.trim().replaceAll("\\", "/").replace(/^\.\//, "").replace(/^\/+/, "");
}

export type MultiFileStackResolution = {
  isMultiFileApp: boolean;
  scaffoldFramework: ProjectScaffoldFramework | null;
  stackLabel: string;
  starterFiles: ScaffoldFile[];
  customStackHint: string;
};

/**
 * Decides whether a `kind: "code"` generation target is a complete multi-file
 * project vs an isolated single-file utility script, and prepares starter files.
 */
export function resolveMultiFileStack(
  title: string,
  prompt: string,
  explicitFramework?: string | null,
): MultiFileStackResolution {
  const combined = `${title} ${prompt} ${explicitFramework ?? ""}`.toLowerCase();

  const singleScriptOnly =
    /\b(single[ -]file|fichier unique|html seul|standalone snippet|sql query|regex|leetcode|fibonacci|sorting algorithm|bash script|one[- ]liner)\b/i.test(
      combined,
    ) &&
    !/\b(app|application|site|website|landing|dashboard|saas|react|next|vue|svelte|astro|tailwind|shadcn|multi[- ]?file|multifichiers)\b/i.test(
      combined,
    );

  if (singleScriptOnly) {
    return {
      customStackHint: "",
      isMultiFileApp: false,
      scaffoldFramework: null,
      stackLabel: "single-file-script",
      starterFiles: [],
    };
  }

  const nextWasExplicitlyRequested =
    /\bnext(?:\.js)?\b/i.test(explicitFramework ?? "") ||
    /\b(?:use|using|build(?:\s+it)?\s+(?:in|with)|create|develop|make|choose|prefer|want|needs?|avec|utilise[rz]?)[\w\s-]{0,28}\bnext(?:\.js)?\b/i.test(
      `${title} ${prompt}`,
    );
  const explicitlyAvoidsNext =
    /\b(?:do not use|don't use|avoid|without|not|no|sans|n'utilise pas|ne pas utiliser|évite[rz]?)\s+(?:next(?:\.js)?|nextjs)\b/i.test(
      combined,
    );
  const needsNextServerRuntime =
    /\b(?:server[- ]side rendering|ssr|server routes?|api endpoints?|server actions|server components)\b/i.test(
      combined,
    );
  const useNext =
    !explicitlyAvoidsNext &&
    (nextWasExplicitlyRequested || needsNextServerRuntime);

  const context = {
    plan: {
      framework: explicitFramework?.trim() || undefined,
      intention: prompt || title,
      projectKind: title || "Web application",
      technology: combined,
      v1Scope: prompt || title,
    },
    title: title || "Idealy App",
  };

  if (useNext && !/\b(nuxt|vue|svelte|astro|angular)\b/i.test(combined)) {
    const starterFiles = createNextScaffold({
      ...context,
      plan: { ...context.plan, architecture: { frontend: "Next.js App Router", packageManager: "pnpm" } },
    });
    return {
      customStackHint: "Next.js App Router + React + TypeScript + Tailwind CSS + shadcn/ui.",
      isMultiFileApp: true,
      scaffoldFramework: "nextjs-react-typescript",
      stackLabel: "nextjs-react-typescript",
      starterFiles,
    };
  }

  const nonReactMatches: Array<[RegExp, string, string]> = [
    [/\bnuxt\b/i, "nuxt-vue", "Nuxt 3 (nuxt.config.ts, package.json with dev/build, app.vue, pages/, components/, composables/, Tailwind CSS)"],
    [/\bvue(?:\.js)?\b/i, "vue-vite", "Vue 3 + Vite + TypeScript (package.json with dev/build, vite.config.ts, tsconfig.json, index.html, src/main.ts, src/App.vue, src/components/, src/composables/, src/styles.css)"],
    [/\bsveltekit\b/i, "sveltekit", "SvelteKit + TypeScript (package.json with dev/build, svelte.config.js, vite.config.ts, src/routes/+layout.svelte, src/routes/+page.svelte, src/lib/components/)"],
    [/\bsvelte\b/i, "svelte-vite", "Svelte + Vite + TypeScript (package.json with dev/build, vite.config.ts, index.html, src/main.ts, src/App.svelte, src/lib/, src/app.css)"],
    [/\bastro\b/i, "astro", "Astro (package.json with dev/build, astro.config.mjs, src/layouts/, src/pages/index.astro, src/components/, src/styles/)"],
    [/\bremix\b/i, "remix", "Remix / React Router (package.json with dev/build, app/root.tsx, app/routes/_index.tsx, app/components/)"],
    [/\bangular\b/i, "angular", "Angular TypeScript (package.json, angular.json, tsconfig.json, src/main.ts, src/app/)"],
    [/\bfastapi\b|\bdjango\b|\bflask\b/i, "python-web", "Python web backend + modular frontend/templates (pyproject.toml or requirements.txt, app/main.py, app/routes/, app/models/, tests/, README.md, and paired frontend if requested)"],
    [/\bexpo\b|\breact native\b/i, "expo-react-native", "Expo React Native TypeScript (package.json, app.json, tsconfig.json, app/_layout.tsx, app/(tabs)/, components/)"],
  ];

  for (const [pattern, label, hint] of nonReactMatches) {
    if (pattern.test(combined)) {
      return {
        customStackHint: hint,
        isMultiFileApp: true,
        scaffoldFramework: null,
        stackLabel: label,
        starterFiles: createIdealyProjectContext(context),
      };
    }
  }

  // Default & explicit React / Vite / Tailwind / shadcn
  const decision = decideProjectScaffold({
    ...context,
    plan: {
      ...context.plan,
      architecture: { frontend: "React + Vite + TypeScript + Tailwind CSS + shadcn/ui", packageManager: "pnpm" },
      projectKind: "web application",
    },
  });
  const framework =
    decision.applicable &&
    (decision.framework !== "nextjs-react-typescript" || useNext)
      ? decision.framework
      : "react-vite-typescript";
  const starterFiles =
    framework === "nextjs-react-typescript"
      ? createNextScaffold(context)
      : createReactViteScaffold({
          ...context,
          plan: { ...context.plan, architecture: { frontend: "React + Vite", packageManager: "pnpm" } },
        });

  return {
    customStackHint: "React 19 + Vite + TypeScript + Tailwind CSS v3 + shadcn/ui + Lucide Icons.",
    isMultiFileApp: true,
    scaffoldFramework: framework,
    stackLabel: framework,
    starterFiles,
  };
}

export function buildMultiFileSystemInstructions(
  title: string,
  userPrompt: string,
  resolution: MultiFileStackResolution,
): string {
  const designSpec = buildDesignSpecification(userPrompt || title);
  const designPrompt = designSpecificationToPrompt(designSpec);
  const uiProMax = getUiUxProMaxSystemPromptExtension();
  const starterPaths = resolution.starterFiles.map((f) => f.path);
  const scaffoldGuidance = scaffoldBuilderInstructions(
    starterPaths,
    resolution.scaffoldFramework,
  );

  return [
    "You are Idealy's elite full-stack software architect and builder.",
    "OUTPUT FORMAT — STRICT NDJSON STREAM:",
    "Respond ONLY with valid NDJSON lines (one JSON object per line, NO markdown ``` fences, NO conversational text before or after).",
    "For EVERY file you create or update, emit TWO NDJSON lines in order:",
    '{"type":"file_started","path":"src/App.tsx","language":"tsx"}',
    '{"type":"file_content","path":"src/App.tsx","content":"...full raw source code..."}',
    'The "content" string MUST contain complete, production-ready source code — NEVER use placeholders like "// TODO" or "// rest of code".',
    "MULTI-FILE ARCHITECTURE MANDATE:",
    "- NEVER emit a single standalone index.html for a web app or dashboard.",
    `- Target stack: ${resolution.customStackHint || resolution.stackLabel}.`,
    "- Organize code cleanly across multiple modular files: domain types (src/types/* or lib/types.ts), realistic structured data/state/hooks, reusable UI components (using existing @/components/ui/* shadcn primitives + lucide-react icons + Tailwind utility classes), routes/pages, and updated entry point (src/App.tsx or app/page.tsx).",
    "- Keep existing package.json scripts and installed dependencies intact; ONLY update package.json if you add new packages (declare EVERY imported npm package in package.json with valid semver versions!).",
    `- ${scaffoldGuidance}`,
    uiProMax,
    designPrompt,
  ].join("\n\n");
}

export function buildMultiFileUpdateInstructions(
  existingFiles: WorkspaceGeneratedFile[],
  framework: string,
): string {
  const fileIndex = existingFiles.map((f) => f.path).join(", ");
  const sourceExcerpts = existingFiles
    .filter((f) => !f.path.startsWith(".idealy/") && !f.path.endsWith(".svg"))
    .slice(0, 14)
    .map((f) => `--- ${f.path} ---\n${f.content.slice(0, 4500)}`)
    .join("\n\n");

  return [
    "You are updating an existing Idealy multi-file project.",
    `Framework: ${framework}. Existing project files: ${fileIndex}.`,
    "OUTPUT FORMAT — STRICT NDJSON STREAM:",
    "Respond ONLY with valid NDJSON lines (no markdown fences, no commentary outside JSON lines).",
    "Emit file_started + file_content ONLY for files you need to modify or add (existing untouched files will be preserved automatically).",
    'Example:\n{"type":"file_started","path":"src/App.tsx","language":"tsx"}\n{"type":"file_content","path":"src/App.tsx","content":"...complete updated file content..."}',
    "Always emit the COMPLETE contents of each changed file (never partial snippets or '// rest unchanged'). Keep package.json dependencies synced if adding imports.",
    `CURRENT SOURCE FILES:\n${sourceExcerpts}`,
  ].join("\n\n");
}

/**
 * Ensures any third-party package imported in TS/TSX/JS/JSX source files is
 * declared in package.json so WebContainer installs cleanly on first boot.
 */
export function reconcileWorkspaceDependencies(
  files: WorkspaceGeneratedFile[],
): WorkspaceGeneratedFile[] {
  const pkgIndex = files.findIndex(
    (f) => normalizeRelativeFilePath(f.path) === "package.json",
  );
  if (pkgIndex < 0) return files;

  let pkg: {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
    [key: string]: unknown;
  };
  try {
    pkg = JSON.parse(files[pkgIndex].content);
  } catch {
    return files;
  }

  const deps: Record<string, string> = { ...(pkg.dependencies ?? {}) };
  const devDeps: Record<string, string> = { ...(pkg.devDependencies ?? {}) };
  let added = false;

  const importRegex = /(?:from\s+["']|import\s+["'])([^"']+)["']/g;
  for (const file of files) {
    if (!/\.(?:tsx?|jsx?|mjs|cjs)$/i.test(file.path)) continue;
    for (const match of file.content.matchAll(importRegex)) {
      const specifier = match[1];
      if (
        !specifier ||
        specifier.startsWith(".") ||
        specifier.startsWith("/") ||
        specifier.startsWith("@/") ||
        specifier.startsWith("~/") ||
        specifier.startsWith("node:")
      ) {
        continue;
      }
      const pkgName = specifier.startsWith("@")
        ? specifier.split("/").slice(0, 2).join("/")
        : specifier.split("/")[0];

      if (!deps[pkgName] && !devDeps[pkgName] && KNOWN_BROWSER_PACKAGE_VERSIONS[pkgName]) {
        deps[pkgName] = KNOWN_BROWSER_PACKAGE_VERSIONS[pkgName];
        added = true;
      }
    }
  }

  if (!added) return files;

  const nextFiles = [...files];
  nextFiles[pkgIndex] = {
    ...files[pkgIndex],
    content: JSON.stringify({ ...pkg, dependencies: deps }, null, 2),
  };
  return nextFiles;
}

export function selectPrimaryCodeFile(files: WorkspaceGeneratedFile[]): WorkspaceGeneratedFile | undefined {
  const normalized = files.map((f) => ({
    ...f,
    path: normalizeRelativeFilePath(f.path),
  }));
  const priority = [
    "src/App.tsx",
    "app/page.tsx",
    "src/app/page.tsx",
    "src/App.vue",
    "src/App.svelte",
    "src/routes/+page.svelte",
    "src/pages/index.astro",
    "app/main.py",
    "main.py",
    "index.html",
  ];
  for (const target of priority) {
    const found = normalized.find((f) => f.path === target && f.content.trim());
    if (found) return found;
  }
  return normalized.find(
    (f) =>
      !f.path.startsWith(".idealy/") &&
      /\.(?:tsx?|jsx?|vue|svelte|astro|py|html)$/i.test(f.path) &&
      f.content.trim(),
  ) ?? normalized[0];
}

export function parseFallbackModelFiles(
  rawText: string,
): WorkspaceGeneratedFile[] {
  const xmlFiles = extractIdealyActionFiles(rawText);
  if (xmlFiles.length > 0) {
    return xmlFiles.map((f) => ({
      content: f.content,
      language: f.language ?? languageFromMissionFilePath(f.path) ?? "text",
      path: normalizeRelativeFilePath(f.path),
      type: "file" as const,
    }));
  }

  const p = new WorkspaceFrameParser();
  const frames = [...p.feed(rawText), ...p.flush()];
  const parsed: WorkspaceGeneratedFile[] = [];
  for (const frame of frames) {
    if (
      frame.type === "file_content" &&
      typeof frame.path === "string" &&
      typeof frame.content === "string" &&
      frame.content.trim()
    ) {
      const path = normalizeRelativeFilePath(frame.path);
      if (!path || path.startsWith("/") || path.includes("..")) continue;
      parsed.push({
        content: frame.content,
        language: languageFromMissionFilePath(path) ?? "text",
        path,
        type: "file",
      });
    }
  }
  return parsed;
}

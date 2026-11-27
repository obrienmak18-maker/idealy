export type ScaffoldFile = { content: string; language: string; path: string };

export type ScaffoldContext = {
  title: string;
  plan: {
    /** Optional planner-selected stack. Unknown fields are ignored safely. */
    framework?: unknown;
    intention?: string;
    projectKind?: string;
    technology?: unknown;
    techStack?: unknown;
    architecture?: unknown;
    packageManager?: unknown;
    v1Scope?: string;
  };
};

export type ScaffoldDecision =
  | { applicable: true; reason: string }
  | { applicable: false; reason: string };

export type ProjectScaffoldFramework = "nextjs-react-typescript" | "react-vite-typescript";
export type ProjectScaffoldDecision =
  | { applicable: true; framework: ProjectScaffoldFramework; reason: string }
  | { applicable: false; framework: null; reason: string };

function flattenTechnology(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(flattenTechnology);
  if (value && typeof value === "object") {
    return Object.values(value as Record<string, unknown>).flatMap(flattenTechnology);
  }
  return [];
}

function selectedFrontendStack(context: ScaffoldContext): string[] {
  const architecture = context.plan.architecture;
  const frontend = architecture && typeof architecture === "object" && !Array.isArray(architecture)
    ? (architecture as Record<string, unknown>).frontend
    : undefined;
  if (typeof frontend === "string" && frontend.trim()) return [frontend.trim()];
  return [
    ...flattenTechnology(context.plan.framework),
    ...flattenTechnology(context.plan.technology),
    ...flattenTechnology(context.plan.techStack),
  ];
}

/**
 * This scaffold is specifically for browser-based React/Vite applications.
 * Keep it out of native apps, backend-only work, and explicitly different
 * frontend frameworks; those missions must be scaffolded from their own plan.
 */
export function decideReactViteScaffold(context: ScaffoldContext): ScaffoldDecision {
  const plan = context.plan;
  const taskText = [
    context.title,
    plan.projectKind,
    plan.intention,
    plan.v1Scope,
    ...flattenTechnology(plan.framework),
    ...flattenTechnology(plan.technology),
    ...flattenTechnology(plan.techStack),
  ].filter((part): part is string => typeof part === "string").join(" ").toLowerCase();

  const explicitStack = [
    ...selectedFrontendStack(context),
  ].join(" ").toLowerCase();

  const unsupportedFramework = /\b(next(?:\.js)?|nuxt|vue(?:\.js)?|svelte(?:kit)?|angular|astro|remix|gatsby|react native|expo|flutter|swift(?:ui)?|kotlin|android|ios|\.net maui|django|fastapi|flask|laravel|rails|nest(?:\.js)?|express(?:\.js)?)\b/i;
  if (unsupportedFramework.test(explicitStack)) {
    return {
      applicable: false,
      reason: "The plan explicitly selects a framework or platform this React/Vite scaffold does not implement.",
    };
  }

  const nonBrowserProduct = /\b(native mobile|mobile app|ios app|android app|desktop app|command[- ]line|cli tool|backend[- ]only|api[- ]only|game engine|unity|unreal)\b/i;
  if (nonBrowserProduct.test(taskText)) {
    return {
      applicable: false,
      reason: "The requested product is not a browser-based React/Vite application.",
    };
  }

  if (explicitStack && !/\breact\b/i.test(explicitStack)) {
    return {
      applicable: false,
      reason: "The plan specifies a stack that is not React; this scaffold only provides React/Vite/TypeScript.",
    };
  }

  const browserApplication = /\b(web application|web app|website|web site|browser app|frontend|front[- ]end|landing page|dashboard|saas|e-?commerce|web platform|web portal)\b/i.test(taskText);
  if (!browserApplication && !/\breact\b/i.test(explicitStack)) {
    return {
      applicable: false,
      reason: "The plan does not establish a browser application target for the React/Vite scaffold.",
    };
  }

  return {
    applicable: true,
    reason: explicitStack
      ? "The plan is a browser application with a compatible React stack."
      : "The plan is a browser application and may use the supported React/Vite default.",
  };
}

/** Selects a concrete browser-app scaffold without overriding the approved stack. */
export function decideProjectScaffold(context: ScaffoldContext): ProjectScaffoldDecision {
  const explicitStack = [
    ...selectedFrontendStack(context),
  ].join(" ").toLowerCase();
  const taskText = [
    context.title,
    context.plan.projectKind,
    context.plan.intention,
    context.plan.v1Scope,
    explicitStack,
  ].filter((part): part is string => typeof part === "string").join(" ").toLowerCase();
  const nativeProduct = /\b(native mobile|mobile app|ios app|android app|desktop app|command[- ]line|cli tool|game engine|unity|unreal|react native|expo|flutter|swift(?:ui)?|kotlin)\b/i;

  if (/\bnext(?:\.js)?\b/i.test(explicitStack)) {
    const otherFramework = /\b(nuxt|vue(?:\.js)?|svelte(?:kit)?|angular|astro|remix|gatsby|django|fastapi|flask|laravel|rails|nest(?:\.js)?|express(?:\.js)?)\b/i;
    if (nativeProduct.test(taskText) || otherFramework.test(explicitStack)) {
      return {
        applicable: false,
        framework: null,
        reason: "The selected plan combines incompatible targets or frameworks; no scaffold was seeded.",
      };
    }
    return {
      applicable: true,
      framework: "nextjs-react-typescript",
      reason: "The plan explicitly selects Next.js for a browser application.",
    };
  }

  const reactDecision = decideReactViteScaffold(context);
  return reactDecision.applicable
    ? { ...reactDecision, framework: "react-vite-typescript" }
    : { ...reactDecision, framework: null };
}

function safeText(value: unknown, maxLength = 500): string {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, maxLength);
}

function architectureRecord(context: ScaffoldContext): Record<string, unknown> {
  const value = context.plan.architecture;
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function architectureSummary(context: ScaffoldContext): string {
  const architecture = architectureRecord(context);
  const entries = [
    ["Frontend", architecture.frontend],
    ["Backend", architecture.backend],
    ["Database", architecture.database],
    ["Package manager", architecture.packageManager],
  ].flatMap(([label, value]) => typeof value === "string" && value.trim()
    ? [`- ${label}: ${safeText(value, 180)}`]
    : []);
  const supporting = Array.isArray(architecture.supportingLanguages)
    ? architecture.supportingLanguages.filter((item): item is string => typeof item === "string").map((item) => safeText(item, 180)).filter(Boolean)
    : [];
  if (supporting.length) entries.push(`- Supporting languages: ${supporting.join(", ")}`);
  const runtimeNeeds = Array.isArray(architecture.runtimeNeeds)
    ? architecture.runtimeNeeds.filter((item): item is string => typeof item === "string").map((item) => safeText(item, 180)).filter(Boolean)
    : [];
  if (runtimeNeeds.length) entries.push(`- Runtime needs: ${runtimeNeeds.slice(0, 8).join(", ")}`);
  if (!entries.length) return "- Follow the approved mission plan; record the selected frontend, backend, data store, and runtime here.";
  const rationale = safeText(architecture.rationale, 500);
  if (rationale) entries.push(`- Rationale: ${rationale}`);
  return entries.join("\n");
}

function selectedPackageManager(context: ScaffoldContext): { name: "npm" | "pnpm" | "yarn"; packageManager: string } {
  const requested = architectureRecord(context).packageManager ?? context.plan.packageManager;
  const normalizedRequest = typeof requested === "string"
    ? requested.trim().toLowerCase().replace(/^yarn classic$/, "yarn").replace(/^yarn v1$/, "yarn")
    : "";
  const parsed = normalizedRequest
    ? normalizedRequest.match(/^(npm|pnpm|yarn)(?:@([0-9]+(?:\.[0-9]+){0,2}(?:[-+][\w.-]+)?))?$/)
    : null;
  const name = (parsed?.[1] as "npm" | "pnpm" | "yarn" | undefined) ?? "pnpm";
  const defaultVersions = { npm: "11.19.0", pnpm: "10.32.1", yarn: "1.22.22" };
  const version = parsed?.[2] ?? defaultVersions[name];
  return { name, packageManager: `${name}@${version}` };
}

function packageManagerReadme(name: "npm" | "pnpm" | "yarn") {
  const install = `${name} install`;
  const run = name === "npm" ? "npm run" : name;
  return { install, run };
}

/** Seeds persistent project guidance even when there is no built-in framework starter. */
export function createIdealyProjectContext(context: ScaffoldContext): ScaffoldFile[] {
  const title = safeText(context.title, 120) || "New application";
  const intention = safeText(context.plan.intention ?? "", 1_000);
  const projectKind = safeText(context.plan.projectKind ?? "application", 200);
  const scope = safeText(context.plan.v1Scope ?? "", 1_000);
  const architecture = architectureRecord(context);
  const metadata = {
    id: slug(title),
    name: title,
    version: 1,
    architecture: {
      frontend: safeText(architecture.frontend, 180) || null,
      backend: safeText(architecture.backend, 180) || null,
      database: safeText(architecture.database, 180) || null,
      packageManager: safeText(architecture.packageManager ?? context.plan.packageManager, 100) || null,
      supportingLanguages: Array.isArray(architecture.supportingLanguages)
        ? architecture.supportingLanguages.filter((item): item is string => typeof item === "string").map((item) => safeText(item, 180)).filter(Boolean).slice(0, 8)
        : [],
      runtimeNeeds: Array.isArray(architecture.runtimeNeeds)
        ? architecture.runtimeNeeds.filter((item): item is string => typeof item === "string").map((item) => safeText(item, 180)).filter(Boolean).slice(0, 8)
        : [],
      rationale: safeText(architecture.rationale, 500) || null,
    },
  };

  return [
    { path: ".idealy/project.json", language: "json", content: JSON.stringify(metadata, null, 2) },
    { path: ".idealy/rules.md", language: "markdown", content: `# Project rules\n\n- Preserve the approved requirements, selected stack, and existing working behavior.\n- Keep credentials and private data out of source files and project notes.\n- Use the package manager, folder structure, and conventions native to each selected stack.\n- Validate changes with the tools actually available for this project before reporting completion.\n- Prefer accessible, responsive UI and maintainable code in the project's selected languages.\n` },
    { path: ".idealy/architecture.md", language: "markdown", content: `# Architecture\n\n- Project type: ${projectKind}\n${architectureSummary(context)}\n\nCreate and maintain the native source tree for the approved architecture. Record the real entry points, services, and runtime boundaries after they exist. Frontend preview, backend execution, and build verification are separate capabilities.\n` },
    { path: ".idealy/decisions.md", language: "markdown", content: `# Decisions\n\n## Approved scope\n\n${scope || intention || "Implement the approved mission plan."}\n\nRecord user-approved technical decisions and reasons here. Do not store secrets or raw conversation dumps.\n` },
    { path: ".idealy/design-system.md", language: "markdown", content: `# Product design system\n\n## Stack and source of truth\n\n${architectureSummary(context)}\n\nUse the UI framework, component library, and design-system skills that fit the approved stack. Preserve existing tokens and components when they are sound. Do not add a design library simply because it is available.\n\n## Foundations\n\nDefine primitive values, semantic aliases, and component tokens. Record the chosen palette, typography, spacing, radii, borders, elevation, motion, icon set, responsive breakpoints, and accessible states.\n\n## Interaction and responsive behavior\n\nSpecify default, hover, focus, pressed, disabled, loading, success, empty, and error states as relevant. Design phone, tablet, and desktop layouts for their real use, and respect reduced-motion preferences.\n\n## Decisions\n\nUpdate this file with actual design tokens before expanding the interface across multiple screens.\n` },
    { path: ".idealy/progress.md", language: "markdown", content: `# Progress\n\n- Approved mission plan recorded.\n- The builder should create the selected stack's complete native project tree.\n- Record executed checks and their results here; do not report an unrun build or preview.\n` },
  ];
}

function slug(value: string): string {
  return safeText(value, 80)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "idealy-project";
}

function escapeHtml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

function escapeXml(value: string): string {
  return escapeHtml(value);
}

export function createReactViteScaffold(context: ScaffoldContext): ScaffoldFile[] {
  const title = safeText(context.title, 120) || "New application";
  const projectId = slug(title);
  const intention = safeText(context.plan.intention ?? "", 1_000);
  const projectKind = safeText(context.plan.projectKind ?? "web application", 200);
  const scope = safeText(context.plan.v1Scope ?? "", 1_000);
  const packageManager = selectedPackageManager(context);
  const packageCommands = packageManagerReadme(packageManager.name);
  const initials = title.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]?.toUpperCase()).join("") || "I";
  const metadata = JSON.stringify({
    framework: "react-vite-typescript",
    id: projectId,
    name: title,
    packageManager: packageManager.packageManager,
    version: 1,
  }, null, 2);

  return [
    {
      path: "package.json",
      language: "json",
      content: JSON.stringify({
        name: projectId,
        private: true,
        version: "0.1.0",
        type: "module",
        packageManager: packageManager.packageManager,
        scripts: {
          dev: "vite --host 0.0.0.0",
          build: "tsc --noEmit && vite build",
          preview: "vite preview --host 0.0.0.0",
          typecheck: "tsc --noEmit",
        },
        dependencies: { react: "^19.0.0", "react-dom": "^19.0.0" },
        devDependencies: {
          "@types/react": "^19.0.0",
          "@types/react-dom": "^19.0.0",
          "@vitejs/plugin-react": "^4.3.4",
          typescript: "^5.8.2",
          vite: "^6.2.0",
        },
      }, null, 2),
    },
    {
      path: "index.html",
      language: "html",
      content: `<!doctype html>\n<html lang="en">\n  <head>\n    <meta charset="UTF-8" />\n    <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n    <meta name="theme-color" content="#111318" />\n    <meta name="description" content="${escapeHtml(intention || title)}" />\n    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />\n    <title>${escapeHtml(title)}</title>\n  </head>\n  <body>\n    <div id="root"></div>\n    <script type="module" src="/src/main.tsx"></script>\n  </body>\n</html>\n`,
    },
    {
      path: "vite.config.ts",
      language: "typescript",
      content: `import { defineConfig } from "vite";\nimport react from "@vitejs/plugin-react";\n\nexport default defineConfig({ plugins: [react()] });\n`,
    },
    {
      path: "tsconfig.json",
      language: "json",
      content: JSON.stringify({ compilerOptions: { target: "ES2022", useDefineForClassFields: true, lib: ["ES2022", "DOM", "DOM.Iterable"], allowJs: false, skipLibCheck: true, esModuleInterop: true, allowImportingTsExtensions: true, strict: true, forceConsistentCasingInFileNames: true, module: "ESNext", moduleResolution: "Bundler", resolveJsonModule: true, isolatedModules: true, noEmit: true, jsx: "react-jsx" }, include: ["src"] }, null, 2),
    },
    { path: ".gitignore", language: "text", content: "node_modules\ndist\n.env\n.env.*\n!.env.example\n*.log\n.DS_Store\n" },
    { path: "README.md", language: "markdown", content: `# ${title}\n\n${intention || "A web application built with Idealy."}\n\n## Development\n\n- Install dependencies with \`${packageCommands.install}\`.\n- Start the development server with \`${packageCommands.run} dev\`.\n- Verify a production build with \`${packageCommands.run} build\`.\n\n## Project context\n\nLong-lived requirements and decisions are recorded in [\.idealy/](.idealy/).\n` },
    { path: ".idealy/project.json", language: "json", content: metadata },
    { path: ".idealy/rules.md", language: "markdown", content: `# Project rules\n\n- Preserve the approved requirements and existing working behavior.\n- Keep credentials and private data out of source files and project notes.\n- Validate changes with the project scripts before reporting completion.\n- Prefer accessible, responsive UI and maintainable TypeScript.\n` },
    { path: ".idealy/architecture.md", language: "markdown", content: `# Architecture\n\n- Project type: ${projectKind}\n- Framework: React, Vite, and TypeScript\n- Entry point: \`src/main.tsx\`\n- Application root: \`src/App.tsx\`\n\nUpdate this document when the implemented architecture changes.\n` },
    { path: ".idealy/decisions.md", language: "markdown", content: `# Decisions\n\n## Initial scope\n\n${scope || "The initial implementation should satisfy the approved mission plan."}\n\nRecord user-approved technical decisions here; do not store secrets or conversation dumps.\n` },
    { path: ".idealy/design-system.md", language: "markdown", content: `# Product design system\n\n## Stack and source of truth\n\nUse the framework, language, and UI/component libraries selected by the approved plan. Apply the matching design-system and UI skills available to this project; do not replace the stack or add a design library by default. Reuse sound existing tokens and components.\n\n## Foundations\n\nBefore implementing multiple screens, define three layers: primitive values, semantic aliases, and component-specific tokens. Record the actual palette, typography scale, spacing, radii, borders, elevation, and motion values below. Components should consume semantic/component tokens instead of scattering raw color values.\n\n## Component behavior\n\nFor each primary component, define default, hover, pressed, keyboard-focus, disabled, loading, success, empty, and error states where relevant. Use clear labels, accessible contrast, visible focus, comfortable touch targets, and reduced-motion support.\n\n## Responsive rules\n\nRecord content widths and breakpoints. Design phone, tablet, and desktop layouts for their real use; avoid horizontal overflow and reserve space for asynchronously loaded content.\n\n## Chosen tokens and decisions\n\n- Product visual direction: pending designer pass\n- Color tokens: pending designer pass\n- Typography: pending designer pass\n- Spacing and geometry: pending designer pass\n- Motion: pending designer pass\n- Component library and icon set: pending stack inspection\n` },
    { path: ".idealy/progress.md", language: "markdown", content: `# Progress\n\n- Starter scaffold created.\n- Next: implement the approved mission scope, then run typecheck and production build.\n` },
    { path: "public/brand/logo.svg", language: "svg", content: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-labelledby="title"><title id="title">${escapeXml(title)} mark</title><rect width="64" height="64" rx="18" fill="#1c2632"/><path d="M12 34c6-14 16-21 27-17 8 3 12 10 13 17-1 8-7 14-16 15-10 1-19-4-24-15Z" fill="#4dd4c0"/><text x="32" y="39" text-anchor="middle" font-family="Arial,sans-serif" font-size="19" font-weight="700" fill="#10202a">${escapeXml(initials)}</text></svg>\n` },
    { path: "public/favicon.svg", language: "svg", content: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="18" fill="#1c2632"/><text x="32" y="42" text-anchor="middle" font-family="Arial,sans-serif" font-size="26" font-weight="700" fill="#4dd4c0">${escapeXml(initials)}</text></svg>\n` },
    { path: "src/main.tsx", language: "tsx", content: `import React from "react";\nimport ReactDOM from "react-dom/client";\nimport App from "./App";\nimport "./styles.css";\n\nReactDOM.createRoot(document.getElementById("root")!).render(\n  <React.StrictMode><App /></React.StrictMode>\n);\n` },
    { path: "src/App.tsx", language: "tsx", content: `import "./App.css";\n\nexport default function App() {\n  return (\n    <main className="app-shell">\n      <header className="app-header">\n        <img src="/brand/logo.svg" alt="" width="36" height="36" />\n        <span>${escapeHtml(title)}</span>\n      </header>\n      <section className="app-content" aria-labelledby="app-title">\n        <p className="app-eyebrow">${escapeHtml(projectKind)}</p>\n        <h1 id="app-title">${escapeHtml(title)}</h1>\n        <p>${escapeHtml(intention || scope || "Your workspace is ready for the first implementation.")}</p>\n      </section>\n    </main>\n  );\n}\n` },
    { path: "src/App.css", language: "css", content: `.app-shell{min-height:100vh;color:#eef1f5}.app-header{display:flex;align-items:center;gap:12px;padding:20px clamp(20px,5vw,72px);border-bottom:1px solid #ffffff14;font-weight:600}.app-content{max-width:880px;margin:clamp(56px,12vh,128px) auto;padding:0 24px}.app-content h1{max-width:720px;margin:12px 0;font-size:clamp(2.25rem,6vw,4.5rem);line-height:1.04;letter-spacing:-.045em}.app-content p:last-child{max-width:620px;color:#aeb8c6;font-size:1.1rem;line-height:1.7}.app-eyebrow{color:#69dccb;text-transform:uppercase;letter-spacing:.12em;font-size:.75rem;font-weight:700}` },
    { path: "src/styles.css", language: "css", content: `:root{font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;font-synthesis:none;text-rendering:optimizeLegibility;background:#111318;color:#eef1f5;font-optical-sizing:auto}*{box-sizing:border-box}body{margin:0;min-width:320px;min-height:100vh}button,input,textarea,select{font:inherit}button:focus-visible,a:focus-visible,input:focus-visible,textarea:focus-visible,select:focus-visible{outline:2px solid #69dccb;outline-offset:3px}img{max-width:100%;height:auto}@media(prefers-reduced-motion:reduce){*,*::before,*::after{scroll-behavior:auto!important;animation-duration:.01ms!important;transition-duration:.01ms!important}}` },
  ];
}

export function createNextScaffold(context: ScaffoldContext): ScaffoldFile[] {
  const title = safeText(context.title, 120) || "New application";
  const projectId = slug(title);
  const intention = safeText(context.plan.intention ?? "", 1_000);
  const projectKind = safeText(context.plan.projectKind ?? "web application", 200);
  const scope = safeText(context.plan.v1Scope ?? "", 1_000);
  const packageManager = selectedPackageManager(context);
  const packageCommands = packageManagerReadme(packageManager.name);
  const initials = title.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]?.toUpperCase()).join("") || "I";
  const metadata = JSON.stringify({
    framework: "nextjs-react-typescript",
    id: projectId,
    name: title,
    packageManager: packageManager.packageManager,
    version: 1,
  }, null, 2);

  return [
    {
      path: "package.json",
      language: "json",
      content: JSON.stringify({
        name: projectId,
        private: true,
        version: "0.1.0",
        packageManager: packageManager.packageManager,
        scripts: {
          dev: "next dev",
          build: "next build",
          start: "next start",
          typecheck: "tsc --noEmit",
        },
        dependencies: { next: "16.2.10", react: "19.2.7", "react-dom": "19.2.7" },
        devDependencies: {
          "@types/node": "^22.0.0",
          "@types/react": "^19.0.0",
          "@types/react-dom": "^19.0.0",
          typescript: "^5.8.2",
        },
      }, null, 2),
    },
    {
      path: "tsconfig.json",
      language: "json",
      content: JSON.stringify({
        compilerOptions: {
          target: "ES2017",
          lib: ["dom", "dom.iterable", "esnext"],
          allowJs: true,
          skipLibCheck: true,
          strict: true,
          noEmit: true,
          esModuleInterop: true,
          module: "esnext",
          moduleResolution: "bundler",
          resolveJsonModule: true,
          isolatedModules: true,
          jsx: "preserve",
          incremental: true,
          plugins: [{ name: "next" }],
          paths: { "@/*": ["./*"] },
        },
        include: ["next-env.d.ts", ".next/types/**/*.ts", "**/*.ts", "**/*.tsx"],
        exclude: ["node_modules"],
      }, null, 2),
    },
    {
      path: "next.config.ts",
      language: "typescript",
      content: `import type { NextConfig } from "next";\n\nconst config: NextConfig = {};\nexport default config;\n`,
    },
    {
      path: "next-env.d.ts",
      language: "typescript",
      content: `/// <reference types="next" />\n/// <reference types="next/image-types/global" />\n\n// NOTE: This file should not be edited\n// see https://nextjs.org/docs/app/api-reference/config/typescript for more information.\n`,
    },
    {
      path: "app/layout.tsx",
      language: "tsx",
      content: `import type { Metadata } from "next";\nimport type { ReactNode } from "react";\nimport "./globals.css";\n\nexport const metadata: Metadata = ${JSON.stringify({ title, description: intention || title })};\n\nexport default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {\n  return <html lang="en"><body>{children}</body></html>;\n}\n`,
    },
    {
      path: "app/page.tsx",
      language: "tsx",
      content: `export default function HomePage() {\n  return (\n    <main className="shell">\n      <header className="topbar"><img src="/brand/logo.svg" alt="" width="34" height="34" /><span>${escapeHtml(title)}</span></header>\n      <section className="hero" aria-labelledby="project-title">\n        <p className="eyebrow">${escapeHtml(projectKind)}</p>\n        <h1 id="project-title">${escapeHtml(title)}</h1>\n        <p className="description">${escapeHtml(intention || scope || "Your application is ready for its first implementation.")}</p>\n      </section>\n    </main>\n  );\n}\n`,
    },
    {
      path: "app/globals.css",
      language: "css",
      content: `:root{color-scheme:dark;font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:#101116;color:#f5f6fa;font-synthesis:none;text-rendering:optimizeLegibility}*{box-sizing:border-box}body{margin:0;min-width:320px;min-height:100vh}.shell{min-height:100vh;background:radial-gradient(ellipse at 50% 20%,#253246 0,transparent 48%),#101116}.topbar{display:flex;align-items:center;gap:12px;height:64px;padding:0 clamp(20px,5vw,72px);border-bottom:1px solid #ffffff14;font-weight:600}.hero{max-width:900px;margin:clamp(72px,16vh,160px) auto;padding:0 24px}.eyebrow{color:#77dcca;text-transform:uppercase;letter-spacing:.14em;font-size:.72rem;font-weight:700}.hero h1{max-width:760px;margin:14px 0;font-size:clamp(2.5rem,7vw,5rem);line-height:1.02;letter-spacing:-.055em}.description{max-width:640px;color:#acb5c4;font-size:1.1rem;line-height:1.7}button:focus-visible,a:focus-visible,input:focus-visible,textarea:focus-visible,select:focus-visible{outline:2px solid #77dcca;outline-offset:3px}@media(prefers-reduced-motion:reduce){*,*::before,*::after{scroll-behavior:auto!important;animation-duration:.01ms!important;transition-duration:.01ms!important}}`,
    },
    { path: ".gitignore", language: "text", content: "node_modules\n.next\nout\n.env\n.env.*\n!.env.example\n*.log\n.DS_Store\n" },
    { path: "README.md", language: "markdown", content: `# ${title}\n\n${intention || "A web application built with Idealy."}\n\n## Development\n\n- Install dependencies with \`${packageCommands.install}\`.\n- Start the development server with \`${packageCommands.run} dev\`.\n- Build for production with \`${packageCommands.run} build\`.\n\n## Project context\n\nLong-lived requirements and decisions are recorded in [\.idealy/](.idealy/).\n` },
    { path: ".idealy/project.json", language: "json", content: metadata },
    { path: ".idealy/rules.md", language: "markdown", content: `# Project rules\n\n- Preserve the approved requirements and existing working behavior.\n- Keep credentials and private data out of source files and project notes.\n- Validate changes with the project scripts before reporting completion.\n- Prefer accessible, responsive UI and maintainable TypeScript.\n` },
    { path: ".idealy/architecture.md", language: "markdown", content: `# Architecture\n\n- Project type: ${projectKind}\n- Framework: Next.js App Router, React, and TypeScript\n- Entry point: \`app/page.tsx\`\n- Root layout: \`app/layout.tsx\`\n\nUpdate this document when the implemented architecture changes.\n` },
    { path: ".idealy/decisions.md", language: "markdown", content: `# Decisions\n\n## Initial scope\n\n${scope || "The initial implementation should satisfy the approved mission plan."}\n\nRecord user-approved technical decisions here; do not store secrets or conversation dumps.\n` },
    { path: ".idealy/design-system.md", language: "markdown", content: `# Product design system\n\n## Stack and source of truth\n\nUse the framework, language, and UI/component libraries selected by the approved plan. Apply the matching design-system and UI skills available to this project; do not replace the stack or add a design library by default. Reuse sound existing tokens and components.\n\n## Foundations\n\nBefore implementing multiple screens, define three layers: primitive values, semantic aliases, and component-specific tokens. Record the actual palette, typography scale, spacing, radii, borders, elevation, and motion values below. Components should consume semantic/component tokens instead of scattering raw color values.\n\n## Component behavior\n\nFor each primary component, define default, hover, pressed, keyboard-focus, disabled, loading, success, empty, and error states where relevant. Use clear labels, accessible contrast, visible focus, comfortable touch targets, and reduced-motion support.\n\n## Responsive rules\n\nRecord content widths and breakpoints. Design phone, tablet, and desktop layouts for their real use; avoid horizontal overflow and reserve space for asynchronously loaded content.\n\n## Chosen tokens and decisions\n\n- Product visual direction: pending designer pass\n- Color tokens: pending designer pass\n- Typography: pending designer pass\n- Spacing and geometry: pending designer pass\n- Motion: pending designer pass\n- Component library and icon set: pending stack inspection\n` },
    { path: ".idealy/progress.md", language: "markdown", content: `# Progress\n\n- Next.js App Router scaffold created.\n- Next: implement the approved mission scope, then run typecheck and production build.\n` },
    { path: "public/brand/logo.svg", language: "svg", content: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-labelledby="title"><title id="title">${escapeXml(title)} mark</title><rect width="64" height="64" rx="18" fill="#1c2632"/><path d="M12 34c6-14 16-21 27-17 8 3 12 10 13 17-1 8-7 14-16 15-10 1-19-4-24-15Z" fill="#4dd4c0"/><text x="32" y="39" text-anchor="middle" font-family="Arial,sans-serif" font-size="19" font-weight="700" fill="#10202a">${escapeXml(initials)}</text></svg>\n` },
  ];
}

export function scaffoldBuilderInstructions(paths: string[], framework: ProjectScaffoldFramework | null = "react-vite-typescript"): string {
  const frameworkName = framework === null
    ? "the frontend and backend selected in the approved architecture"
    : framework === "nextjs-react-typescript" ? "Next.js App Router/React/TypeScript" : "React/Vite/TypeScript";
  const starterGuidance = framework === null
    ? "No framework starter was seeded. Create the complete native project structure for the approved stack; never substitute React/Vite or Next.js just because a starter is absent."
    : `Start from the existing canonical ${frameworkName} scaffold. Do not replace its package manager or build scripts without a concrete compatibility reason.`;
  return `${starterGuidance} Keep the generated application mission-specific: implement working product flows and preserve existing infrastructure. Read and update the relevant .idealy project context files as actual technical decisions are made. Implement the approved requirements rather than leaving a starter page in place. The project context and scaffold files already present are: ${paths.join(", ")}. Emit complete source for files you change; never emit placeholder files or a fabricated lockfile.`;
}

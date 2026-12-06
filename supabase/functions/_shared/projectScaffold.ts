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

  const browserApplication = /\b(web application|web app|website|web site|browser app|frontend|front[- ]end|landing page|dashboard|saas|crm|erp|e-?commerce|web platform|web portal|webapp|application web|site web|site vitrine|tableau de bord|plateforme|portail|boutique|portfolio|outil web|studio|aplicaci[oó]n web|sitio web|panel|tienda|tailwind|shadcn|radix|lucide)\b/i.test(taskText);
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

function tailwindConfigSource(contentPaths: string[]) {
  return `import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: ${JSON.stringify(contentPaths)},
  theme: {
    extend: {
      colors: {
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        card: { DEFAULT: "hsl(var(--card))", foreground: "hsl(var(--card-foreground))" },
        primary: { DEFAULT: "hsl(var(--primary))", foreground: "hsl(var(--primary-foreground))" },
        secondary: { DEFAULT: "hsl(var(--secondary))", foreground: "hsl(var(--secondary-foreground))" },
        muted: { DEFAULT: "hsl(var(--muted))", foreground: "hsl(var(--muted-foreground))" },
        accent: { DEFAULT: "hsl(var(--accent))", foreground: "hsl(var(--accent-foreground))" },
        destructive: { DEFAULT: "hsl(var(--destructive))", foreground: "hsl(var(--destructive-foreground))" },
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
    },
  },
  plugins: [],
};

export default config;
`;
}

function cnUtilsSource() {
  return `import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
`;
}

function uiButtonSource(useClientDirective: boolean) {
  return `${useClientDirective ? '"use client";\n\n' : ""}import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:opacity-90",
        secondary: "bg-secondary text-secondary-foreground hover:opacity-85",
        outline: "border border-border bg-transparent hover:bg-accent hover:text-accent-foreground",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        destructive: "bg-destructive text-destructive-foreground hover:opacity-90",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-8 rounded-md px-3 text-xs",
        lg: "h-11 rounded-xl px-6",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return <Comp ref={ref} className={cn(buttonVariants({ variant, size, className }))} {...props} />;
  },
);
Button.displayName = "Button";
`;
}

function uiCardSource() {
  return `import * as React from "react";
import { cn } from "@/lib/utils";

export const Card = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn("rounded-xl border border-border bg-card text-card-foreground shadow-sm", className)} {...props} />
  ),
);
Card.displayName = "Card";

export const CardHeader = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => <div ref={ref} className={cn("flex flex-col space-y-1.5 p-5", className)} {...props} />,
);
CardHeader.displayName = "CardHeader";

export const CardTitle = React.forwardRef<HTMLHeadingElement, React.HTMLAttributes<HTMLHeadingElement>>(
  ({ className, ...props }, ref) => <h3 ref={ref} className={cn("font-semibold leading-tight tracking-tight", className)} {...props} />,
);
CardTitle.displayName = "CardTitle";

export const CardContent = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => <div ref={ref} className={cn("p-5 pt-0", className)} {...props} />,
);
CardContent.displayName = "CardContent";
`;
}

function uiBadgeSource() {
  return `import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground",
        secondary: "border-transparent bg-secondary text-secondary-foreground",
        outline: "border-border text-foreground",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
`;
}

function uiInputSource() {
  return `import * as React from "react";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type = "text", ...props }, ref) => (
    <input
      ref={ref}
      type={type}
      className={cn(
        "flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = "Input";
`;
}

function tailwindBaseStyles() {
  return `@tailwind base;
@tailwind components;
@tailwind utilities;

:root {
  --background: 224 22% 8%;
  --foreground: 214 32% 95%;
  --card: 223 21% 11%;
  --card-foreground: 214 32% 95%;
  --primary: 171 67% 58%;
  --primary-foreground: 224 30% 10%;
  --secondary: 221 19% 17%;
  --secondary-foreground: 214 28% 92%;
  --muted: 221 19% 16%;
  --muted-foreground: 215 16% 68%;
  --accent: 221 20% 20%;
  --accent-foreground: 214 32% 96%;
  --destructive: 0 72% 54%;
  --destructive-foreground: 0 0% 98%;
  --border: 220 18% 20%;
  --input: 220 18% 22%;
  --ring: 171 67% 58%;
  --radius: 0.75rem;
}

* { box-sizing: border-box; border-color: hsl(var(--border)); }
body {
  margin: 0;
  min-width: 320px;
  min-height: 100vh;
  background-color: hsl(var(--background));
  color: hsl(var(--foreground));
  font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  text-rendering: optimizeLegibility;
}
button, input, textarea, select { font: inherit; }
img { max-width: 100%; height: auto; }
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    scroll-behavior: auto !important;
    animation-duration: .01ms !important;
    transition-duration: .01ms !important;
  }
}
`;
}

function deriveDisplayTitle(raw: string): string {
  const normalized = safeText(raw, 120);
  if (!normalized) return "Idealy Studio App";
  const cleaned = normalized
    .replace(/@[A-Za-z0-9_-]{2,40}/g, "")
    .replace(
      /^(?:s['’]il te pla[îi]t\s*,?\s*|stp\s*,?\s*|please\s*,?\s*)?(?:peux[- ]tu\s+(?:me\s+)?)?(?:fais[- ]moi|cr[ée]e[- ]moi|g[ée]n[èe]re[- ]moi|construis[- ]moi|fais|cr[ée]er?|g[ée]n[èe]rer?|construire|build|make|create|design)\s+(?:un|une|des|le|la|les|a|an|the)?\s*(?:page\s+web|site\s+web|landing\s+page|application\s+web|application|app|site|vitrine|portfolio)?\s*(?:qui\s+(?:pr[ée]sente|montre|explique|fait)|pour\s+pr[ée]senter|pour|about|for|of)?\s*/i,
      ""
    )
    .replace(/\s+/g, " ")
    .trim();
  const base = cleaned || normalized;
  return base.charAt(0).toUpperCase() + base.slice(1);
}

function planWantsComponentLibrary(context: ScaffoldContext): boolean {
  const haystack = [
    context.plan.projectKind,
    context.plan.intention,
    context.plan.v1Scope,
    ...flattenTechnology(context.plan.framework),
    ...flattenTechnology(context.plan.technology),
    ...flattenTechnology(context.plan.techStack),
  ]
    .filter((value): value is string => typeof value === "string")
    .join(" ")
    .toLowerCase();
  return /\b(shadcn|radix|dashboard|admin|backoffice|crm|erp|table|dialog|modal|form|saas)\b/i.test(
    haystack
  );
}

export function createReactViteScaffold(context: ScaffoldContext): ScaffoldFile[] {
  const title = deriveDisplayTitle(context.plan.projectKind || context.title);
  const projectId = slug(title);
  const intention = safeText(context.plan.intention ?? "", 1_000);
  const projectKind = safeText(context.plan.projectKind ?? "web application", 200);
  const scope = safeText(context.plan.v1Scope ?? "", 1_000);
  const packageManager = selectedPackageManager(context);
  const packageCommands = packageManagerReadme(packageManager.name);
  const includeUiPrimitives = planWantsComponentLibrary(context);
  const initials = title.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]?.toUpperCase()).join("") || "I";
  const metadata = JSON.stringify({
    framework: "react-vite-typescript",
    id: projectId,
    name: title,
    packageManager: packageManager.packageManager,
    ui: includeUiPrimitives ? "tailwindcss-shadcn-lucide" : "tailwindcss-lucide",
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
        dependencies: {
          ...(includeUiPrimitives
            ? {
                "@radix-ui/react-slot": "^1.1.2",
                "class-variance-authority": "^0.7.1",
                clsx: "^2.1.1",
                "tailwind-merge": "^2.6.0",
              }
            : {}),
          "lucide-react": "^0.475.0",
          react: "^19.0.0",
          "react-dom": "^19.0.0",
        },
        devDependencies: {
          "@types/node": "^22.0.0",
          "@types/react": "^19.0.0",
          "@types/react-dom": "^19.0.0",
          "@vitejs/plugin-react": "^4.3.4",
          autoprefixer: "^10.4.20",
          postcss: "^8.4.49",
          tailwindcss: "^3.4.17",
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
      content: `import { fileURLToPath, URL } from "node:url";\nimport { defineConfig } from "vite";\nimport react from "@vitejs/plugin-react";\n\nexport default defineConfig({\n  plugins: [react()],\n  resolve: {\n    alias: {\n      "@": fileURLToPath(new URL("./src", import.meta.url)),\n    },\n  },\n});\n`,
    },
    {
      path: "postcss.config.js",
      language: "javascript",
      content: `export default {\n  plugins: {\n    tailwindcss: {},\n    autoprefixer: {},\n  },\n};\n`,
    },
    {
      path: "tailwind.config.ts",
      language: "typescript",
      content: tailwindConfigSource(["./index.html", "./src/**/*.{ts,tsx}"]),
    },
    ...(includeUiPrimitives
      ? [
          {
            path: "components.json",
            language: "json",
            content: JSON.stringify({
              style: "default",
              rsc: false,
              tsx: true,
              tailwind: {
                config: "tailwind.config.ts",
                css: "src/styles.css",
                baseColor: "slate",
                cssVariables: true,
              },
              aliases: {
                components: "@/components",
                utils: "@/lib/utils",
                ui: "@/components/ui",
              },
              iconLibrary: "lucide",
            }, null, 2),
          },
          { path: "src/lib/utils.ts", language: "typescript", content: cnUtilsSource() },
          { path: "src/components/ui/button.tsx", language: "tsx", content: uiButtonSource(false) },
          { path: "src/components/ui/card.tsx", language: "tsx", content: uiCardSource() },
          { path: "src/components/ui/badge.tsx", language: "tsx", content: uiBadgeSource() },
          { path: "src/components/ui/input.tsx", language: "tsx", content: uiInputSource() },
        ]
      : []),
    {
      path: "tsconfig.json",
      language: "json",
      content: JSON.stringify({ compilerOptions: { target: "ES2022", useDefineForClassFields: true, lib: ["ES2022", "DOM", "DOM.Iterable"], allowJs: false, skipLibCheck: true, esModuleInterop: true, allowImportingTsExtensions: true, strict: true, forceConsistentCasingInFileNames: true, module: "ESNext", moduleResolution: "Bundler", resolveJsonModule: true, isolatedModules: true, noEmit: true, jsx: "react-jsx", baseUrl: ".", paths: { "@/*": ["./src/*"] } }, include: ["src"] }, null, 2),
    },
    { path: ".gitignore", language: "text", content: "node_modules\ndist\n.env\n.env.*\n!.env.example\n*.log\n.DS_Store\n" },
    { path: "README.md", language: "markdown", content: `# ${title}\n\n${intention || "A web application built with Idealy."}\n\n## Development\n\n- Install dependencies with \`${packageCommands.install}\`.\n- Start the development server with \`${packageCommands.run} dev\`.\n- Verify a production build with \`${packageCommands.run} build\`.\n\n## Project context\n\nLong-lived requirements and decisions are recorded in [\.idealy/](.idealy/).\n` },
    { path: ".idealy/project.json", language: "json", content: metadata },
    { path: ".idealy/rules.md", language: "markdown", content: `# Project rules\n\n- Preserve the approved requirements and existing working behavior.\n- Keep credentials and private data out of source files and project notes.\n- Validate changes with the project scripts before reporting completion.\n- Prefer accessible, responsive UI and maintainable TypeScript.\n` },
    { path: ".idealy/architecture.md", language: "markdown", content: `# Architecture\n\n- Project type: ${projectKind}\n- Framework: React, Vite, TypeScript, Tailwind CSS & shadcn/ui\n- Entry point: \`src/main.tsx\`\n- Application root: \`src/App.tsx\`\n- UI primitives: \`src/components/ui/\`\n\nUpdate this document when the implemented architecture changes.\n` },
    { path: ".idealy/decisions.md", language: "markdown", content: `# Decisions\n\n## Initial scope\n\n${scope || "The initial implementation should satisfy the approved mission plan."}\n\nRecord user-approved technical decisions here; do not store secrets or conversation dumps.\n` },
    { path: ".idealy/design-system.md", language: "markdown", content: `# Product design system\n\n## Stack and source of truth\n\nUse React, TypeScript, Tailwind CSS utilities, shadcn/ui tokens in \`src/styles.css\`, and Lucide icons. Reuse \`@/components/ui/*\` primitives before creating ad-hoc buttons or inputs.\n\n## Foundations\n\nSemantic tokens (\`--background\`, \`--foreground\`, \`--card\`, \`--primary\`, \`--secondary\`, \`--muted\`, \`--accent\`, \`--border\`, \`--ring\`, \`--radius\`) are defined in \`src/styles.css\` and mapped in \`tailwind.config.ts\`.\n\n## Component behavior\n\nDefine default, hover, pressed, keyboard-focus, disabled, loading, empty, and error states cleanly with accessible contrast and reduced-motion support.\n` },
    { path: ".idealy/progress.md", language: "markdown", content: `# Progress\n\n- Starter scaffold created with Tailwind CSS & shadcn/ui primitives.\n- Next: implement the approved mission scope across modular files, then run typecheck and production build.\n` },
    { path: "public/brand/logo.svg", language: "svg", content: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-labelledby="title"><title id="title">${escapeXml(title)} mark</title><rect width="64" height="64" rx="18" fill="#1c2632"/><path d="M12 34c6-14 16-21 27-17 8 3 12 10 13 17-1 8-7 14-16 15-10 1-19-4-24-15Z" fill="#4dd4c0"/><text x="32" y="39" text-anchor="middle" font-family="Arial,sans-serif" font-size="19" font-weight="700" fill="#10202a">${escapeXml(initials)}</text></svg>\n` },
    { path: "public/favicon.svg", language: "svg", content: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="18" fill="#1c2632"/><text x="32" y="42" text-anchor="middle" font-family="Arial,sans-serif" font-size="26" font-weight="700" fill="#4dd4c0">${escapeXml(initials)}</text></svg>\n` },
    { path: "src/main.tsx", language: "tsx", content: `import React from "react";\nimport ReactDOM from "react-dom/client";\nimport App from "./App";\nimport "./styles.css";\n\nReactDOM.createRoot(document.getElementById("root")!).render(\n  <React.StrictMode><App /></React.StrictMode>\n);\n` },
    { path: "src/App.tsx", language: "tsx", content: `/* @idealy-scaffold-stub */\nexport default function App() {\n  return (\n    <main className="min-h-screen bg-background text-foreground p-8">\n      <h1 className="text-2xl font-semibold">${escapeHtml(title)}</h1>\n      <p className="mt-2 text-sm text-muted-foreground">${escapeHtml(intention || scope || "Workspace initialized.")}</p>\n    </main>\n  );\n}\n` },
    { path: "src/App.css", language: "css", content: `/* Additional custom rules for ${projectId} */\n` },
    { path: "src/styles.css", language: "css", content: tailwindBaseStyles() },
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
    ui: "tailwindcss-shadcn-lucide",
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
        dependencies: {
          "@radix-ui/react-slot": "^1.1.2",
          "class-variance-authority": "^0.7.1",
          clsx: "^2.1.1",
          "lucide-react": "^0.475.0",
          next: "16.2.10",
          react: "19.2.7",
          "react-dom": "19.2.7",
          "tailwind-merge": "^2.6.0",
        },
        devDependencies: {
          "@types/node": "^22.0.0",
          "@types/react": "^19.0.0",
          "@types/react-dom": "^19.0.0",
          autoprefixer: "^10.4.20",
          postcss: "^8.4.49",
          tailwindcss: "^3.4.17",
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
      path: "postcss.config.js",
      language: "javascript",
      content: `module.exports = {\n  plugins: {\n    tailwindcss: {},\n    autoprefixer: {},\n  },\n};\n`,
    },
    {
      path: "tailwind.config.ts",
      language: "typescript",
      content: tailwindConfigSource(["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./src/**/*.{ts,tsx}"]),
    },
    {
      path: "components.json",
      language: "json",
      content: JSON.stringify({
        style: "default",
        rsc: true,
        tsx: true,
        tailwind: {
          config: "tailwind.config.ts",
          css: "app/globals.css",
          baseColor: "slate",
          cssVariables: true,
        },
        aliases: {
          components: "@/components",
          utils: "@/lib/utils",
          ui: "@/components/ui",
        },
        iconLibrary: "lucide",
      }, null, 2),
    },
    {
      path: "next-env.d.ts",
      language: "typescript",
      content: `/// <reference types="next" />\n/// <reference types="next/image-types/global" />\n\n// NOTE: This file should not be edited\n// see https://nextjs.org/docs/app/api-reference/config/typescript for more information.\n`,
    },
    { path: "lib/utils.ts", language: "typescript", content: cnUtilsSource() },
    { path: "components/ui/button.tsx", language: "tsx", content: uiButtonSource(true) },
    { path: "components/ui/card.tsx", language: "tsx", content: uiCardSource() },
    { path: "components/ui/badge.tsx", language: "tsx", content: uiBadgeSource() },
    { path: "components/ui/input.tsx", language: "tsx", content: uiInputSource() },
    {
      path: "app/layout.tsx",
      language: "tsx",
      content: `import type { Metadata } from "next";\nimport type { ReactNode } from "react";\nimport "./globals.css";\n\nexport const metadata: Metadata = ${JSON.stringify({ title, description: intention || title })};\n\nexport default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {\n  return <html lang="en"><body>{children}</body></html>;\n}\n`,
    },
    {
      path: "app/page.tsx",
      language: "tsx",
      content: `import { Badge } from "@/components/ui/badge";\nimport { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";\n\nexport default function HomePage() {\n  return (\n    <main className="min-h-screen bg-background text-foreground">\n      <header className="flex h-16 items-center gap-3 border-b border-border px-6"><img src="/brand/logo.svg" alt="" width="34" height="34" className="rounded-lg" /><span className="font-semibold">${escapeHtml(title)}</span></header>\n      <section className="mx-auto max-w-4xl px-6 py-16" aria-labelledby="project-title">\n        <Badge variant="outline" className="mb-4">${escapeHtml(projectKind)}</Badge>\n        <Card>\n          <CardHeader><CardTitle id="project-title" className="text-3xl">${escapeHtml(title)}</CardTitle></CardHeader>\n          <CardContent className="text-muted-foreground"><p>${escapeHtml(intention || scope || "Your application is ready for modular implementation.")}</p></CardContent>\n        </Card>\n      </section>\n    </main>\n  );\n}\n`,
    },
    {
      path: "app/globals.css",
      language: "css",
      content: tailwindBaseStyles(),
    },
    { path: ".gitignore", language: "text", content: "node_modules\n.next\nout\n.env\n.env.*\n!.env.example\n*.log\n.DS_Store\n" },
    { path: "README.md", language: "markdown", content: `# ${title}\n\n${intention || "A web application built with Idealy."}\n\n## Development\n\n- Install dependencies with \`${packageCommands.install}\`.\n- Start the development server with \`${packageCommands.run} dev\`.\n- Build for production with \`${packageCommands.run} build\`.\n\n## Project context\n\nLong-lived requirements and decisions are recorded in [\.idealy/](.idealy/).\n` },
    { path: ".idealy/project.json", language: "json", content: metadata },
    { path: ".idealy/rules.md", language: "markdown", content: `# Project rules\n\n- Preserve the approved requirements and existing working behavior.\n- Keep credentials and private data out of source files and project notes.\n- Validate changes with the project scripts before reporting completion.\n- Prefer accessible, responsive UI and maintainable TypeScript.\n` },
    { path: ".idealy/architecture.md", language: "markdown", content: `# Architecture\n\n- Project type: ${projectKind}\n- Framework: Next.js App Router, React, TypeScript, Tailwind CSS & shadcn/ui\n- Entry point: \`app/page.tsx\`\n- Root layout: \`app/layout.tsx\`\n- UI primitives: \`components/ui/\`\n\nUpdate this document when the implemented architecture changes.\n` },
    { path: ".idealy/decisions.md", language: "markdown", content: `# Decisions\n\n## Initial scope\n\n${scope || "The initial implementation should satisfy the approved mission plan."}\n\nRecord user-approved technical decisions here; do not store secrets or conversation dumps.\n` },
    { path: ".idealy/design-system.md", language: "markdown", content: `# Product design system\n\n## Stack and source of truth\n\nUse Next.js App Router, TypeScript, Tailwind CSS utilities, shadcn/ui tokens in \`app/globals.css\`, and Lucide icons. Reuse \`@/components/ui/*\` primitives before creating ad-hoc elements.\n\n## Foundations\n\nSemantic tokens are configured in \`app/globals.css\` and \`tailwind.config.ts\`.\n` },
    { path: ".idealy/progress.md", language: "markdown", content: `# Progress\n\n- Next.js App Router + Tailwind + shadcn/ui scaffold created.\n- Next: implement the approved mission scope across modular routes and components, then run typecheck and production build.\n` },
    { path: "public/brand/logo.svg", language: "svg", content: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-labelledby="title"><title id="title">${escapeXml(title)} mark</title><rect width="64" height="64" rx="18" fill="#1c2632"/><path d="M12 34c6-14 16-21 27-17 8 3 12 10 13 17-1 8-7 14-16 15-10 1-19-4-24-15Z" fill="#4dd4c0"/><text x="32" y="39" text-anchor="middle" font-family="Arial,sans-serif" font-size="19" font-weight="700" fill="#10202a">${escapeXml(initials)}</text></svg>\n` },
  ];
}

export function scaffoldBuilderInstructions(paths: string[], framework: ProjectScaffoldFramework | null = "react-vite-typescript"): string {
  const frameworkName = framework === null
    ? "the frontend and backend selected in the approved architecture"
    : framework === "nextjs-react-typescript" ? "Next.js App Router/React/TypeScript with Tailwind CSS and shadcn/ui" : "React/Vite/TypeScript with Tailwind CSS and shadcn/ui";
  const starterGuidance = framework === null
    ? "No framework starter was seeded. Create the complete native multi-file project structure for the approved stack (e.g. Vue/Nuxt, Svelte/SvelteKit, Astro, Python/FastAPI/Django, Go, Rust, Node API — including its real package manifest, config files, routes, modular components, and styles); never collapse an application into a single index.html and never substitute React/Vite or Next.js when another stack was selected."
    : `Start from the existing canonical ${frameworkName} scaffold. Do not replace its package manager or build scripts without a concrete compatibility reason, and keep dependencies in package.json aligned with every package your imports use.`;
  return `${starterGuidance} Implement the approved requirements by decomposing features cleanly across multiple focused files (routes/pages, modular components, hooks/state, types, data, and styles) — never put an entire application into one monolithic file or leave a starter page in place. Keep the generated application mission-specific and fully interactive. Read and update the relevant .idealy project context files as actual technical decisions are made. The project context and scaffold files already present are: ${paths.join(", ")}. Emit complete source for files you create or change; never emit placeholder comments or a fabricated lockfile.`;
}

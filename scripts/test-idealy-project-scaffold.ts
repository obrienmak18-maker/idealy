import assert from "node:assert/strict";
import { createIdealyProjectContext, createReactViteScaffold, decideProjectScaffold, decideReactViteScaffold, scaffoldBuilderInstructions } from "../supabase/functions/_shared/projectScaffold";
import { parseMissionPlan } from "../supabase/functions/_shared/missionPlan";

const webContext = {
  title: "Café Tasks <Team>",
  plan: {
    intention: "Track approved team work",
    projectKind: "Task management web application",
    v1Scope: "Create and complete a task",
  },
};

assert.equal(decideReactViteScaffold(webContext).applicable, true);
assert.equal(
  decideReactViteScaffold({
    title: "Native iPhone tracker",
    plan: {
      framework: "SwiftUI",
      intention: "Track activity in a native iOS application",
      projectKind: "iOS app",
      v1Scope: "Record movement and goals",
    },
  }).applicable,
  false,
  "A native app must not receive a React/Vite starter."
);
assert.equal(
  decideReactViteScaffold({
    title: "Marketing site",
    plan: {
      framework: "Next.js",
      intention: "Build a public marketing website",
      projectKind: "Website",
      v1Scope: "Publish the landing page",
    },
  }).applicable,
  false,
  "An explicit different framework must not be overwritten by the React/Vite starter."
);
assert.equal(
  decideReactViteScaffold({
    title: "Data service",
    plan: {
      intention: "Expose a JSON API for internal consumers",
      projectKind: "Backend-only API",
      v1Scope: "Create authenticated endpoints",
    },
  }).applicable,
  false,
  "A backend-only service must not receive a frontend scaffold."
);

const mixedStack = {
  title: "Project workspace",
  plan: {
    projectKind: "Web application",
    intention: "Manage projects and users",
    architecture: {
      frontend: "Next.js App Router",
      backend: "Python + Django REST Framework",
      supportingLanguages: ["Rust for image processing"],
    },
  },
};
assert.deepEqual(
  decideProjectScaffold(mixedStack),
  {
    applicable: true,
    framework: "nextjs-react-typescript",
    reason: "The plan explicitly selects Next.js for a browser application.",
  },
  "A separate backend stack must not invalidate the selected frontend scaffold."
);
assert.equal(
  decideProjectScaffold({
    title: "Editorial site",
    plan: { projectKind: "Web application", architecture: { frontend: "Nuxt + Vue", backend: "Laravel PHP" } },
  }).applicable,
  false,
  "An explicitly selected Nuxt frontend must not be silently replaced with React."
);
assert.equal(
  decideProjectScaffold({
    title: "Internal API",
    plan: { projectKind: "Backend-only API", architecture: { backend: "Ruby on Rails" } },
  }).applicable,
  false,
  "A backend-only project must not receive an unrelated frontend scaffold."
);

const parsedPlan = parseMissionPlan(JSON.stringify({
  projectKind: "Web application",
  intention: "Manage projects",
  v1Scope: "Project management",
  architecture: {
    frontend: "Vue 3 + Nuxt",
    backend: "Django",
    database: "PostgreSQL",
    packageManager: "pnpm",
    supportingLanguages: ["Rust for image processing"],
    runtimeNeeds: ["Node.js preview", "Python build check"],
  },
  agents: [{ name: "Builder", responsibility: "Build the application", result: "Working project files" }],
  nextStep: "Implement the approved plan",
}));
assert.equal(parsedPlan?.architecture?.frontend, "Vue 3 + Nuxt");
assert.equal(parsedPlan?.architecture?.backend, "Django");
assert.deepEqual(parsedPlan?.architecture?.supportingLanguages, ["Rust for image processing"]);

const scaffold = createReactViteScaffold(webContext);
const byPath = new Map(scaffold.map((file) => [file.path, file]));

assert.equal(scaffold.length, byPath.size, "Scaffold paths must be unique.");
assert.ok(byPath.has("package.json"));
assert.ok(byPath.has("src/main.tsx"));
assert.ok(byPath.has("src/App.tsx"));
assert.ok(byPath.has(".idealy/project.json"));
assert.ok(byPath.has("public/brand/logo.svg"));
assert.equal(byPath.has("pnpm-lock.yaml"), false, "A lockfile must not be fabricated.");

const manifest = JSON.parse(byPath.get("package.json")!.content) as {
  scripts: Record<string, string>;
  name: string;
  packageManager: string;
};
assert.equal(manifest.name, "cafe-tasks-team");
assert.equal(manifest.packageManager, "pnpm@10.32.1");
assert.equal(manifest.scripts.dev, "vite --host 0.0.0.0");
assert.match(manifest.scripts.build, /vite build/);
assert.equal(manifest.scripts.typecheck, "tsc --noEmit");
assert.match(byPath.get("index.html")!.content, /src\/main\.tsx/);
assert.match(byPath.get("index.html")!.content, /Café Tasks &lt;Team&gt;/);
assert.match(byPath.get(".idealy\/project.json")!.content, /react-vite-typescript/);
assert.match(byPath.get(".idealy\/project.json")!.content, /pnpm@10\.32\.1/);
assert.match(byPath.get("README.md")!.content, /pnpm install/);
assert.doesNotMatch(byPath.get("README.md")!.content, /\bnpm install|\bnpm run/);
assert.match(scaffoldBuilderInstructions([...byPath.keys()]), /Implement the approved requirements/);
assert.match(scaffoldBuilderInstructions([...byPath.keys()]), /fabricated lockfile/);

const npmScaffold = createReactViteScaffold({
  ...webContext,
  plan: { ...webContext.plan, architecture: { frontend: "React + Vite", packageManager: "npm" } },
});
const npmManifest = JSON.parse(npmScaffold.find((file) => file.path === "package.json")!.content) as {
  packageManager: string;
};
assert.equal(npmManifest.packageManager, "npm@11.19.0", "The approved package manager must be kept in the project manifest.");
assert.match(npmScaffold.find((file) => file.path === "README.md")!.content, /npm run dev/);
const yarnScaffold = createReactViteScaffold({
  ...webContext,
  plan: { ...webContext.plan, architecture: { frontend: "React + Vite", packageManager: "Yarn Classic" } },
});
assert.match(yarnScaffold.find((file) => file.path === "package.json")!.content, /"packageManager": "yarn@1\.22\.22"/);
assert.match(yarnScaffold.find((file) => file.path === "README.md")!.content, /yarn dev/);

const contextOnly = createIdealyProjectContext({
  title: "Nuxt and Django project",
  plan: {
    projectKind: "Web application",
    architecture: { frontend: "Nuxt + Vue", backend: "Django", supportingLanguages: ["Rust for image processing"] },
  },
});
assert.ok(contextOnly.some((file) => file.path === ".idealy/project.json"));
assert.ok(contextOnly.some((file) => file.path === ".idealy/design-system.md"));
assert.equal(contextOnly.some((file) => file.path === "package.json"), false, "Context notes must not pretend to be a complete framework scaffold.");
assert.match(scaffoldBuilderInstructions(contextOnly.map((file) => file.path), null), /never substitute React\/Vite or Next\.js/);

console.log(`Project scaffold contract passed (${scaffold.length} non-empty files).`);

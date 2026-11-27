import { describe, expect, it } from "vitest";
import { parseMissionPlan } from "../../../supabase/functions/_shared/missionPlan";
import { decideProjectScaffold } from "../../../supabase/functions/_shared/projectScaffold";

describe("parseMissionPlan architecture", () => {
  it("preserves a deliberately mixed frontend and backend stack", () => {
    const plan = parseMissionPlan(JSON.stringify({
      projectKind: "Web application",
      intention: "Manage a team workspace",
      v1Scope: "Sign in and manage projects",
      architecture: {
        frontend: "Nuxt 4 + Vue 3",
        backend: "Python + Django REST Framework",
        database: "PostgreSQL",
        packageManager: "pnpm",
        supportingLanguages: ["Rust for image processing"],
        runtimeNeeds: ["Node.js browser preview", "Python build verification"],
        rationale: "Use the existing team expertise and keep image processing isolated.",
      },
      agents: [{ name: "Builder", responsibility: "Build the project", result: "A complete application" }],
      nextStep: "Implement the approved architecture",
    }));

    expect(plan?.architecture).toEqual({
      frontend: "Nuxt 4 + Vue 3",
      backend: "Python + Django REST Framework",
      database: "PostgreSQL",
      packageManager: "pnpm",
      supportingLanguages: ["Rust for image processing"],
      runtimeNeeds: ["Node.js browser preview", "Python build verification"],
      rationale: "Use the existing team expertise and keep image processing isolated.",
    });
  });

  it("bounds architecture text and arrays from model output", () => {
    const plan = parseMissionPlan(JSON.stringify({
      agents: [{ name: "Builder", responsibility: "Build", result: "Files" }],
      architecture: {
        frontend: "x".repeat(400),
        supportingLanguages: Array.from({ length: 20 }, (_, index) => `language-${index}`),
      },
    }));

    expect(plan?.architecture?.frontend).toHaveLength(180);
    expect(plan?.architecture?.supportingLanguages).toHaveLength(8);
  });

  it("keeps separate frontend and backend choices when deciding a starter", () => {
    const decision = decideProjectScaffold({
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
    });

    expect(decision).toMatchObject({ applicable: true, framework: "nextjs-react-typescript" });
  });

  it("does not silently replace another frontend or a backend-only project with React", () => {
    const nuxt = decideProjectScaffold({
      title: "Editorial website",
      plan: {
        projectKind: "Web application",
        architecture: { frontend: "Nuxt + Vue", backend: "Laravel PHP" },
      },
    });
    const backendOnly = decideProjectScaffold({
      title: "Internal API",
      plan: {
        projectKind: "Backend-only API",
        architecture: { backend: "Ruby on Rails" },
      },
    });

    expect(nuxt).toMatchObject({ applicable: false, framework: null });
    expect(backendOnly).toMatchObject({ applicable: false, framework: null });
  });
});

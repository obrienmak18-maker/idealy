import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  buildRuntimeSkillRegistry,
  buildRuntimeSkillUsage,
  formatRuntimeSkillInstructions,
  IDEALY_RUNTIME_SKILL_MANIFESTS,
  IDEALY_RUNTIME_SKILL_REGISTRY,
  inferRuntimeSkillCategories,
  loadRuntimeSkillInstructions,
  resolveSkillSourcePath,
  selectRuntimeSkills,
  validateRuntimeSkillManifest,
} from "../supabase/functions/_shared/runtimeSkillRegistry";
import { BUNDLED_RUNTIME_SKILL_SOURCES } from "../supabase/functions/_shared/runtimeSkillBundle.generated";

async function main() {
  const projectRoot = process.cwd();
  const registered = IDEALY_RUNTIME_SKILL_REGISTRY.entries;
  assert.equal(registered.length, 4, "Only bundled, first-party text skills are admitted.");
  assert.equal(IDEALY_RUNTIME_SKILL_REGISTRY.issues.length, 0);
  assert.deepEqual(registered.map((skill) => skill.id).sort(), [
    "idealy-dsh-engineering-standards",
    "idealy-integration-engineering",
    "idealy-quality-engineering",
    "idealy-ui-generation",
  ]);

  const base = registered.find((skill) => skill.id === "idealy-ui-generation")!;
  assert.equal(validateRuntimeSkillManifest(base).manifest?.id, base.id);
  assert.equal(
    validateRuntimeSkillManifest({ ...base, source: { ...base.source, license: "MIT" } }).reason,
    "source_provenance_or_license_not_approved",
    "Third-party and mismatched license claims must not become runtime entries.",
  );
  assert.equal(
    validateRuntimeSkillManifest({ ...base, source: { ...base.source, path: "../../outside/SKILL.md" } }).reason,
    "source_provenance_or_license_not_approved",
  );

  const duplicateBuild = buildRuntimeSkillRegistry([base, { ...base }]);
  assert.equal(duplicateBuild.entries.length, 0, "Duplicate IDs must not be selectable.");
  assert.ok(duplicateBuild.issues.some((issue) => issue.reason === "duplicate_skill_id"));
  const invalidBuild = buildRuntimeSkillRegistry([{ ...base, categories: ["unknown"] }]);
  assert.equal(invalidBuild.entries.length, 0);
  assert.equal(invalidBuild.issues[0]?.reason, "invalid_categories");

  const scenarios = [
    {
      label: "React SaaS dashboard",
      request: "Build a responsive React SaaS dashboard with a design system and testable states",
      expected: ["idealy-dsh-engineering-standards", "idealy-ui-generation", "idealy-quality-engineering"],
    },
    {
      label: "responsive landing page",
      request: "Create an accessible responsive marketing landing page with clear calls to action",
      expected: ["idealy-dsh-engineering-standards", "idealy-ui-generation", "idealy-quality-engineering"],
    },
    {
      label: "authenticated application",
      request: "Build an application with registration, login, sessions and secure authentication",
      expected: ["idealy-dsh-engineering-standards", "idealy-integration-engineering", "idealy-ui-generation"],
    },
    {
      label: "database-backed CRUD application",
      request: "Create a CRUD application backed by a Postgres database and verified persistence",
      expected: ["idealy-dsh-engineering-standards", "idealy-integration-engineering", "idealy-ui-generation"],
    },
    {
      label: "external integration",
      request: "Add an OAuth connector integration with validated webhooks and security tests",
      expected: ["idealy-dsh-engineering-standards", "idealy-integration-engineering", "idealy-quality-engineering"],
    },
  ];
  for (const scenario of scenarios) {
    const categories = inferRuntimeSkillCategories(scenario.request);
    const selected = selectRuntimeSkills({
      request: scenario.request,
      categories,
      framework: scenario.request.includes("React") ? "React/Vite" : "web",
      maxSkills: 3,
    });
    assert.deepEqual(
      selected.map((skill) => skill.id).sort(),
      [...scenario.expected].sort(),
      `Skill selection for ${scenario.label}`,
    );
  }

  assert.deepEqual(selectRuntimeSkills({ request: "Plan a birthday dinner for eight people" }), []);
  assert.deepEqual(
    selectRuntimeSkills({ request: "Plan a birthday dinner", framework: "React", role: "designer" }),
    [],
    "A framework and agent role alone must not cause irrelevant skill selection.",
  );
  assert.deepEqual(
    selectRuntimeSkills({ request: "Build a responsive React dashboard", categories: ["application-ui"], role: "specialist" }),
    [],
    "Skills must be scoped to the responsible agent role.",
  );
  const toolRequired = { ...base, requiredTools: ["stripe"] };
  assert.deepEqual(
    selectRuntimeSkills({ request: "Build a responsive React dashboard", categories: ["application-ui"], availableTools: [] }, [toolRequired]),
    [],
    "Skill requirements never grant access to an unavailable tool.",
  );

  assert.throws(() => resolveSkillSourcePath(projectRoot, base.id, "../../outside/SKILL.md"));
  assert.throws(() => resolveSkillSourcePath(projectRoot, base.id, "C:\\outside\\SKILL.md"));
  assert.throws(() => resolveSkillSourcePath(projectRoot, base.id, "scripts/run.py"));
  assert.ok(resolveSkillSourcePath(projectRoot, base.id, "references/tokens.md").endsWith(join("references", "tokens.md")));

  for (const skill of registered) {
    const loaded = loadRuntimeSkillInstructions(skill.id);
    const sourcePath = join(projectRoot, skill.source.path);
    const source = await readFile(sourcePath, "utf8");
    assert.equal(BUNDLED_RUNTIME_SKILL_SOURCES[skill.id as keyof typeof BUNDLED_RUNTIME_SKILL_SOURCES].markdown, source,
      `Deploy bundle should be synchronized with ${skill.id}`);
    assert.equal(loaded.version, skill.source.version);
    assert.ok(loaded.instructions.length > 80);
    assert.doesNotMatch(loaded.instructions, /```(?:bash|sh|powershell)\s+[^`]+/i,
      "Runtime skills should contain instructions, never executable command snippets.");
  }
  assert.throws(
    () => loadRuntimeSkillInstructions("../../outside"),
    /not in the validated runtime registry/,
  );
  assert.throws(
    () => loadRuntimeSkillInstructions(base.id, registered, {
      ...BUNDLED_RUNTIME_SKILL_SOURCES,
      [base.id]: { markdown: "---\nname: idealy-ui-generation\nlicense: Idealy-First-Party\nmetadata:\n  version: 9.9.9\n---\nchanged", license: "Idealy-First-Party", version: "1.0.0" },
    }),
    /metadata does not match/,
  );
  assert.throws(
    () => loadRuntimeSkillInstructions(base.id, registered, {
      ...BUNDLED_RUNTIME_SKILL_SOURCES,
      [base.id]: { markdown: "x".repeat(24_001), license: "Idealy-First-Party", version: "1.0.0" },
    }),
    /size limit/,
  );

  const loadedUi = loadRuntimeSkillInstructions("idealy-ui-generation");
  const loadedIntegration = loadRuntimeSkillInstructions("idealy-integration-engineering");
  const designerContext = formatRuntimeSkillInstructions("designer", [loadedUi, loadedIntegration]);
  assert.match(designerContext, /SELECTED SKILL GUIDANCE/);
  assert.match(designerContext, /never execute scripts/);
  assert.match(designerContext, /idealy-ui-generation/);
  assert.doesNotMatch(designerContext, /idealy-integration-engineering/);
  const recorded = buildRuntimeSkillUsage("reviewer", "review", [loadedUi, loadedIntegration]);
  assert.ok(recorded.some((usage) => usage.id === "idealy-ui-generation" && usage.stage === "review" && usage.version === "1.0.0"));
  assert.ok(recorded.some((usage) => usage.id === "idealy-integration-engineering"));

  assert.equal(IDEALY_RUNTIME_SKILL_MANIFESTS.length, 4);
  console.log(`Runtime skill contracts passed (${registered.length} bundled first-party skills; 5 task scenarios; source sync, role routing, tool gating and usage trace verified).`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

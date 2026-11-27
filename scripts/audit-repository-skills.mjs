import { readFileSync } from "node:fs";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const skillRoot = join(projectRoot, ".agents", "skills");
const outPath = join(projectRoot, "docs", "runtime-skill-inventory.md");
const runtimeIds = new Set([
  "idealy-ui-generation",
  "idealy-integration-engineering",
  "idealy-quality-engineering",
]);
const skillTextExtensions = new Set([".py", ".sh", ".ps1", ".js", ".cjs", ".mjs", ".ts", ".bat", ".cmd", ".zsh"]);
const escape = (value) => String(value ?? "").replaceAll("|", "\\|").replaceAll("\n", " ").trim();

function frontmatter(markdown) {
  const raw = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1] ?? "";
  const get = (key) => raw.match(new RegExp(`^${key}:\\s*(.+)$`, "m"))?.[1]?.trim().replace(/^['"]|['"]$/g, "") ?? "";
  const version = raw.match(/^\s+version:\s*["']?([^"'\r\n]+)["']?\s*$/m)?.[1]?.trim() ?? "";
  const repository = raw.match(/^(?:repository|repo|sourceRepository|source_repository):\s*["']?(https?:\/\/[^\s"']+)/im)?.[1] ?? "";
  return { name: get("name"), description: get("description"), license: get("license"), version, repository };
}

function declaredDependencies(files, markdown) {
  const dependencies = new Set();
  for (const file of files) {
    const base = file.split(/[\\/]/).pop() ?? "";
    if (base === "package.json") {
      try {
        const pkg = JSON.parse(readFileSync(file, "utf8"));
        for (const key of ["dependencies", "devDependencies", "peerDependencies"]) {
          for (const name of Object.keys(pkg[key] ?? {})) dependencies.add(name);
        }
      } catch { /* malformed package metadata is reported as unavailable */ }
    } else if (/^requirements(?:[-.].*)?\.txt$/i.test(base)) {
      try {
        for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
          const name = line.trim().match(/^([a-zA-Z0-9_.-]+)(?:\[[^\]]+\])?(?:[<>=!~;\s]|$)/)?.[1];
          if (name && !name.startsWith("#")) dependencies.add(name);
        }
      } catch { /* unreadable files are omitted */ }
    }
  }
  for (const match of markdown.matchAll(/(?:Skill Dependencies|dependencies):\s*([^\r\n]+)/gi)) {
    for (const value of match[1].split(/[,;]/)) {
      const name = value.trim().replace(/[`*]/g, "");
      if (name) dependencies.add(name);
    }
  }
  for (const match of markdown.matchAll(/\b(?:npm|pnpm|yarn|bun|pip|uv)\s+(?:install|add|i)\s+(?:-\S+\s+)*([^\r\n`]+)/gi)) {
    for (const value of match[1].trim().split(/\s+/)) {
      const name = value.replace(/[,;].*$/, "");
      if (name && !name.startsWith("-") && !name.startsWith("<")) dependencies.add(name);
    }
  }
  return [...dependencies].sort();
}

async function walk(dir) {
  const results = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) results.push(...await walk(path));
    else results.push(path);
  }
  return results;
}

const directories = (await readdir(skillRoot, { withFileTypes: true }))
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();
const entries = [];
for (const id of directories) {
  const dir = join(skillRoot, id);
  const files = await walk(dir);
  const skillPath = join(dir, "SKILL.md");
  const skillExists = files.includes(skillPath);
  const markdown = skillExists ? await readFile(skillPath, "utf8") : "";
  const meta = frontmatter(markdown);
  const dependencies = declaredDependencies(files, markdown);
  const licenseFiles = files.filter((path) => /^(license|copying|notice)(\.|$)/i.test(path.split(/[\\/]/).pop() ?? ""));
  const licenseText = (await Promise.all(licenseFiles.map((path) => readFile(path, "utf8").catch(() => "")))).join("\n");
  let licenseStatus = "No license declaration found";
  if (meta.license && licenseText) {
    const fileLicense = /Apache License\s+Version\s+2/i.test(licenseText) ? "Apache-2.0"
      : /Permission is hereby granted, free of charge/i.test(licenseText) ? "MIT"
      : /Mozilla Public License/i.test(licenseText) ? "MPL"
      : "License file present; SPDX not identified automatically";
    licenseStatus = meta.license.toLowerCase() === fileLicense.toLowerCase() ||
      (meta.license === "MIT" && fileLicense === "MIT")
      ? `${meta.license} (file present)`
      : `CONFLICT: frontmatter ${meta.license}; file ${fileLicense}`;
  } else if (meta.license) {
    licenseStatus = `${meta.license} claimed in metadata; no license file found`;
  } else if (licenseText) {
    licenseStatus = "License file present; SKILL.md has no license field";
  }
  const scripts = files.filter((path) => skillTextExtensions.has(`.${(path.split(".").pop() ?? "").toLowerCase()}`));
  const content = await Promise.all(scripts.map((path) => readFile(path, "utf8").catch(() => "")));
  const joinedScripts = content.join("\n");
  const risks = [];
  if (/(?:child_process|execSync|spawnSync|subprocess\.(?:run|Popen)|os\.system|Invoke-Expression|shell\s*[:=]\s*true)/i.test(joinedScripts)) risks.push("command execution");
  if (/(?:fetch\s*\(|axios\.|requests\.(?:get|post)|urllib|Invoke-WebRequest|\bcurl\b|\bwget\b)/i.test(joinedScripts)) risks.push("network access");
  if (/(?:process\.env|os\.environ|\.env\b|API[_ -]?KEY|SECRET|ACCESS[_ -]?TOKEN)/i.test(joinedScripts)) risks.push("environment/credential access");
  if (/(?:writeFile|writeFileSync|unlink|remove\(|rmtree|rm\s+-rf|Remove-Item|copyFile|moveFile)/i.test(joinedScripts)) risks.push("filesystem mutation");
  if (/(?:npm\s+(?:install|i|add)|pnpm\s+(?:install|add)|pip\s+install|corepack\s+pnpm)/i.test(joinedScripts)) risks.push("package installation");
  const folders = new Set(files.map((path) => relative(dir, path).split(/[\\/]/)[0]));
  const valid = Boolean(meta.name && meta.description && markdown.startsWith("---"));
  const disposition = runtimeIds.has(id)
    ? "Idealy runtime — first-party text only"
    : valid
      ? "Codex project skill; runtime blocked pending provenance/license review"
      : "Incomplete skill package; not runtime eligible";
  entries.push({
    id,
    name: meta.name || "—",
    version: meta.version || "Not recorded",
    sourceRepository: meta.repository || "Not recorded in package metadata",
    valid,
    description: meta.description || "No SKILL.md or required metadata",
    dependencies: dependencies.join(", ") || "No dependencies declared in package metadata or install instructions",
    licenseStatus,
    fileCount: files.length,
    scriptCount: scripts.length,
    supporting: ["references", "scripts", "assets"].filter((folder) => folders.has(folder)).join(", ") || "none",
    risk: risks.join(", ") || (scripts.length ? "No common execution/network/credential/file-write markers found; manual review still required" : "No scripts found"),
    disposition,
  });
}

const names = new Map();
for (const item of entries.filter((entry) => entry.valid)) names.set(item.name, [...(names.get(item.name) ?? []), item.id]);
const duplicates = [...names.entries()].filter(([, ids]) => ids.length > 1);
const validCount = entries.filter((entry) => entry.valid).length;
const scriptFiles = entries.reduce((total, item) => total + item.scriptCount, 0);
const riskScanCount = entries.filter((item) => item.scriptCount > 0).length;

const rows = entries.map((entry) => `| ${escape(entry.id)} | ${escape(entry.name)} | ${escape(entry.version)} | ${entry.valid ? "Valid" : "Incomplete"} | ${escape(entry.licenseStatus)} | ${escape(entry.sourceRepository)} | ${escape(entry.dependencies)} | ${entry.fileCount} | ${entry.scriptCount} | ${escape(entry.supporting)} | ${escape(entry.risk)} | ${escape(entry.disposition)} |`).join("\n");
const duplicateText = duplicates.length
  ? duplicates.map(([name, ids]) => `- **${name}:** ${ids.join(", ")}`).join("\n")
  : "- No duplicate `name` values found among valid manifests.";
const report = `# Idealy skill inventory and runtime boundary\n\nGenerated by \`scripts/audit-repository-skills.mjs\` from the project-local \`.agents/skills/\` tree. The audit reads Markdown and scans script text; it does not run any skill code. Source-repository fields and dependencies are reported only when explicitly declared in package metadata or install instructions. Missing values mean the package's origin or dependency set is unverified, not that none exist.\n\n## Summary\n\n- Top-level skill directories: **${entries.length}**.\n- Valid \`SKILL.md\` manifests: **${validCount}**.\n- Incomplete packages: **${entries.length - validCount}**.\n- Script-like files scanned without execution: **${scriptFiles}** across **${riskScanCount}** skill folders.\n- Runtime bundled skills: **${runtimeIds.size} first-party Idealy text guides**.\n- Downloaded/third-party skill text is not copied into the production Edge bundle until provenance and licensing are independently reconciled.\n- No skill script is exposed to or executed by the app runtime. Tool access, MCP connections, credentials, and user approvals remain separate.\n\n## Runtime selection\n\nThe existing \`orchestrate-mission\` lifecycle classifies the approved mission brief and plan, selects a small role-compatible set, loads only bundled Markdown, injects it into the existing designer/specialist/builder/reviewer calls, and records \`id\`, \`version\`, \`agent\`, and \`stage\` in the existing \`agent_started\` event payload. The mission activity UI displays only those recorded guides and the roles that received them. The runtime does not load arbitrary files from \`.agents/skills\`; \`scripts/sync-idealy-runtime-skills.mjs\` bundles only the explicit first-party allowlist. Missing bundles are skipped and logged, not represented as used.\n\n| Skill ID | Runtime scope | Responsible roles |\n|---|---|---|\n| \`idealy-ui-generation\` | UI hierarchy, responsive behavior, accessibility, truthful states | architect, designer, builder, reviewer |\n| \`idealy-integration-engineering\` | Auth, data, APIs, connectors, security boundaries | architect, specialist, builder, reviewer |\n| \`idealy-quality-engineering\` | Acceptance criteria, tests, evidence-based QA | architect, builder, reviewer |\n\n## License and duplicate notes\n\n${duplicateText}\n\nThe local \`ui-styling\` skill declares MIT in \`SKILL.md\`, while its adjacent \`LICENSE.txt\` contains Apache License 2.0. That conflict is unresolved; its content is not copied into Idealy's deployed runtime. Several other third-party manifests claim a license without an accompanying license file, so the claim is recorded but not treated as independent proof. First-party runtime guides were authored in this repository and contain no third-party skill text or executable scripts.\n\n## Per-skill review\n\n| Directory | Manifest name | Version | Manifest | License evidence | Source repository | Declared dependencies | Files | Script-like files | Support folders | Static risk markers | Codex/Idealy disposition |\n|---|---|---|---|---|---|---|---:|---:|---|---|---|\n${rows}\n\n## Security boundary\n\nStatic markers are triage signals, not a complete code audit. Script folders remain available to Codex only after human/agent review for the specific development task. This inventory does not authorize running them, installing dependencies, calling external services, or accessing secrets.\n`;
await writeFile(outPath, report, "utf8");
console.log(`Skill inventory written (${entries.length} directories; ${validCount} valid manifests; ${scriptFiles} script-like files scanned but not executed).`);

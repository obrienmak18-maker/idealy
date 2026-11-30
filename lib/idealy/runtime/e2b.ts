import "server-only";

export type SandboxExecutionResult = {
  success: boolean;
  language: "python" | "javascript" | "bash";
  stdout: string;
  stderr: string;
  results?: Array<{ text?: string; html?: string; png?: string }>;
  error?: string;
  executionTimeMs: number;
};

export function isE2BConfigured(): boolean {
  return Boolean(process.env.E2B_API_KEY?.trim());
}

export async function runCodeInSandbox(params: {
  code: string;
  language?: "python" | "javascript";
  timeoutMs?: number;
}): Promise<SandboxExecutionResult> {
  const startTime = Date.now();
  const apiKey = process.env.E2B_API_KEY?.trim();

  if (!apiKey) {
    return {
      error: "E2B_API_KEY_MISSING",
      executionTimeMs: 0,
      language: params.language || "python",
      stderr: "E2B_API_KEY is not configured.",
      stdout: "",
      success: false,
    };
  }

  const timeoutMs = Math.min(params.timeoutMs ?? 30_000, 60_000);
  let sbx: any = null;

  try {
    const { Sandbox } = await import("@e2b/code-interpreter");
    sbx = await Sandbox.create({
      apiKey,
      timeoutMs,
    });

    const execution = await sbx.runCode(params.code, {
      language: params.language === "javascript" ? "javascript" : "python",
    });

    const stdout = (execution.logs?.stdout || []).join("");
    const stderr = (execution.logs?.stderr || []).join("");
    const error = execution.error
      ? `${execution.error.name}: ${execution.error.value}\n${execution.error.traceback}`
      : undefined;

    return {
      error,
      executionTimeMs: Date.now() - startTime,
      language: params.language || "python",
      results: (execution.results || []).map((r: any) => ({
        html: r.html,
        png: r.png,
        text: r.text,
      })),
      stderr,
      stdout,
      success: !execution.error,
    };
  } catch (err: any) {
    return {
      error: err?.message || "SANDBOX_EXECUTION_FAILED",
      executionTimeMs: Date.now() - startTime,
      language: params.language || "python",
      stderr: err?.message || String(err),
      stdout: "",
      success: false,
    };
  } finally {
    if (sbx) {
      try {
        await sbx.kill();
      } catch {
        // ignore sandbox kill errors in cleanup
      }
    }
  }
}

export async function runBashInSandbox(params: {
  command: string;
  timeoutMs?: number;
}): Promise<SandboxExecutionResult> {
  const startTime = Date.now();
  const apiKey = process.env.E2B_API_KEY?.trim();

  if (!apiKey) {
    return {
      error: "E2B_API_KEY_MISSING",
      executionTimeMs: 0,
      language: "bash",
      stderr: "E2B_API_KEY is not configured.",
      stdout: "",
      success: false,
    };
  }

  const timeoutMs = Math.min(params.timeoutMs ?? 30_000, 60_000);
  let sbx: any = null;

  try {
    const { Sandbox } = await import("@e2b/code-interpreter");
    sbx = await Sandbox.create({
      apiKey,
      timeoutMs,
    });

    const result = await sbx.commands.run(params.command);

    return {
      error:
        result.exitCode === 0
          ? undefined
          : `Process exited with code ${result.exitCode}`,
      executionTimeMs: Date.now() - startTime,
      language: "bash",
      stderr: result.stderr || "",
      stdout: result.stdout || "",
      success: result.exitCode === 0,
    };
  } catch (err: any) {
    return {
      error: err?.message || "BASH_EXECUTION_FAILED",
      executionTimeMs: Date.now() - startTime,
      language: "bash",
      stderr: err?.message || String(err),
      stdout: "",
      success: false,
    };
  } finally {
    if (sbx) {
      try {
        await sbx.kill();
      } catch {
        // ignore sandbox kill errors in cleanup
      }
    }
  }
}

export type WorkspaceBuildFile = {
  path: string;
  content: string;
};

export type WorkspaceBuildRuntime =
  | "node"
  | "python"
  | "rust"
  | "go"
  | "java"
  | "php"
  | "ruby"
  | "static"
  | "multi";

export type WorkspaceBuildResult = {
  command?: string;
  durationMs: number;
  error?: string;
  runtime?: WorkspaceBuildRuntime;
  stderr: string;
  status: "passed" | "failed" | "not-configured" | "unsupported";
  stdout: string;
};

const MAX_BUILD_FILES = 250;
const MAX_BUILD_FILE_BYTES = 300_000;
const MAX_BUILD_TOTAL_BYTES = 3_000_000;

function clippedBuildOutput(value: unknown, max = 12_000): string {
  if (typeof value !== "string") {
    return "";
  }
  return value.length > max ? value.slice(-max) : value;
}

type BuildTarget =
  | {
      kind: "node";
      root: string;
      manager: "npm" | "pnpm" | "yarn" | "bun";
      locked: boolean;
      yarnMajor: number | null;
      buildCommand: string;
    }
  | { kind: "python"; root: string; installCommand?: string }
  | { kind: "rust"; root: string; locked: boolean }
  | { kind: "go"; root: string }
  | {
      kind: "java";
      root: string;
      manager: "maven" | "gradle";
      wrapper: boolean;
    }
  | {
      kind: "php";
      root: string;
      composer: boolean;
      locked: boolean;
      laravel: boolean;
    }
  | {
      kind: "ruby";
      root: string;
      bundler: boolean;
      locked: boolean;
      rails: boolean;
    };

function projectRoot(path: string): string {
  const slash = path.lastIndexOf("/");
  return slash < 0 ? "." : path.slice(0, slash);
}

function fileAtRoot(files: WorkspaceBuildFile[], root: string, name: string) {
  const path = root === "." ? name : `${root}/${name}`;
  return files.find((file) => file.path === path);
}

function buildTargets(files: WorkspaceBuildFile[]): {
  error?: string;
  unsupported?: boolean;
  targets: BuildTarget[];
} {
  const targets: BuildTarget[] = [];
  const nodeFiles = files.filter(
    (file) => file.path.split("/").at(-1) === "package.json"
  );
  let nodeManifestCount = 0;

  for (const packageFile of nodeFiles) {
    nodeManifestCount += 1;
    let manifest: unknown;
    try {
      manifest = JSON.parse(packageFile.content);
    } catch {
      return {
        error: `Invalid package.json at ${packageFile.path}.`,
        targets: [],
        unsupported: false,
      };
    }
    if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
      return {
        error: `Invalid package.json at ${packageFile.path}.`,
        targets: [],
        unsupported: false,
      };
    }

    const record = manifest as {
      packageManager?: unknown;
      scripts?: Record<string, unknown>;
      dependencies?: Record<string, unknown>;
      devDependencies?: Record<string, unknown>;
      workspaces?: unknown;
    };
    const buildScript = record.scripts?.build;
    if (typeof buildScript !== "string" || !buildScript.trim()) {
      continue;
    }

    const root = projectRoot(packageFile.path);
    let ancestor = root;
    let coveredByWorkspaceBuild = false;
    while (ancestor !== ".") {
      const slash = ancestor.lastIndexOf("/");
      ancestor = slash < 0 ? "." : ancestor.slice(0, slash);
      const ancestorPackage = fileAtRoot(files, ancestor, "package.json");
      if (!ancestorPackage) {
        continue;
      }
      try {
        const ancestorManifest = JSON.parse(ancestorPackage.content) as {
          scripts?: Record<string, unknown>;
          workspaces?: unknown;
        };
        const isWorkspaceRoot =
          Array.isArray(ancestorManifest.workspaces) ||
          Boolean(
            ancestorManifest.workspaces &&
              typeof ancestorManifest.workspaces === "object" &&
              Array.isArray(
                (ancestorManifest.workspaces as { packages?: unknown }).packages
              )
          );
        if (
          isWorkspaceRoot &&
          typeof ancestorManifest.scripts?.build === "string"
        ) {
          coveredByWorkspaceBuild = true;
          break;
        }
      } catch {
        // The child manifest's syntax is validated in the normal scan pass.
      }
    }
    // The workspace root's build script owns its child package build graph.
    // Building each child separately would reinstall dependencies and can
    // produce a false failure for private workspace packages.
    if (coveredByWorkspaceBuild) {
      continue;
    }
    const declaredManager =
      typeof record.packageManager === "string"
        ? record.packageManager.split("@")[0].toLowerCase()
        : "";
    const manager =
      declaredManager === "npm" ||
      declaredManager === "pnpm" ||
      declaredManager === "yarn" ||
      declaredManager === "bun"
        ? declaredManager
        : fileAtRoot(files, root, "pnpm-lock.yaml")
          ? "pnpm"
          : fileAtRoot(files, root, "yarn.lock")
            ? "yarn"
            : fileAtRoot(files, root, "bun.lock") ||
                fileAtRoot(files, root, "bun.lockb")
              ? "bun"
              : "npm";
    if (
      declaredManager &&
      !["npm", "pnpm", "yarn", "bun"].includes(declaredManager)
    ) {
      return {
        error: `Package manager ${declaredManager} is not supported by the isolated build worker.`,
        targets: [],
        unsupported: true,
      };
    }

    const lockName =
      manager === "npm"
        ? "package-lock.json"
        : manager === "pnpm"
          ? "pnpm-lock.yaml"
          : manager === "yarn"
            ? "yarn.lock"
            : "bun.lock";
    const packageManagerVersion =
      typeof record.packageManager === "string"
        ? Number(record.packageManager.match(/^yarn@(\d+)/)?.[1] ?? "")
        : Number.NaN;
    const deps = {
      ...(record.dependencies ?? {}),
      ...(record.devDependencies ?? {}),
    };
    const outputCheck =
      "next" in deps
        ? " && test -s .next/BUILD_ID"
        : "vite" in deps
          ? " && test -s dist/index.html"
          : "";

    const managerCommand =
      manager === "npm" || manager === "bun" ? manager : `corepack ${manager}`;

    targets.push({
      buildCommand: `${managerCommand} run build${outputCheck}`,
      kind: "node",
      locked: Boolean(fileAtRoot(files, root, lockName)),
      manager,
      root,
      yarnMajor: Number.isFinite(packageManagerVersion)
        ? packageManagerVersion
        : null,
    });
  }

  const pythonRoots = new Set(
    files
      .filter((file) =>
        ["pyproject.toml", "requirements.txt", "setup.py"].includes(
          file.path.split("/").at(-1) ?? ""
        )
      )
      .map((file) => projectRoot(file.path))
  );
  for (const root of pythonRoots) {
    const requirements = fileAtRoot(files, root, "requirements.txt");
    const pyproject = fileAtRoot(files, root, "pyproject.toml");
    const setup = fileAtRoot(files, root, "setup.py");
    targets.push({
      kind: "python",
      root,
      ...(requirements
        ? {
            installCommand:
              "python3 -m pip install --disable-pip-version-check --no-input -r requirements.txt",
          }
        : pyproject
          ? {
              installCommand:
                "python3 -m pip install --disable-pip-version-check --no-input -e .",
            }
          : setup
            ? {
                installCommand:
                  "python3 -m pip install --disable-pip-version-check --no-input -e .",
              }
            : {}),
    });
  }

  const rustManifests = files.filter(
    (file) => file.path.split("/").at(-1) === "Cargo.toml"
  );
  for (const manifest of rustManifests) {
    const root = projectRoot(manifest.path);
    targets.push({
      kind: "rust",
      locked: Boolean(fileAtRoot(files, root, "Cargo.lock")),
      root,
    });
  }

  const goRoots = new Set(
    files
      .filter((file) => file.path.split("/").at(-1) === "go.mod")
      .map((file) => projectRoot(file.path))
  );
  for (const root of goRoots) {
    targets.push({ kind: "go", root });
  }

  const javaBuildFiles = files.filter((file) =>
    ["pom.xml", "build.gradle", "build.gradle.kts"].includes(
      file.path.split("/").at(-1) ?? ""
    )
  );
  const javaRoots = new Map<string, "maven" | "gradle">();
  for (const file of javaBuildFiles) {
    const root = projectRoot(file.path);
    const manager = file.path.endsWith("pom.xml") ? "maven" : "gradle";
    // Prefer a Maven descriptor if both formats are present at one root.
    if (!javaRoots.has(root) || manager === "maven") {
      javaRoots.set(root, manager);
    }
  }
  for (const [root, manager] of javaRoots) {
    const wrapper =
      manager === "maven"
        ? Boolean(fileAtRoot(files, root, "mvnw"))
        : Boolean(fileAtRoot(files, root, "gradlew"));
    targets.push({ kind: "java", manager, root, wrapper });
  }

  const phpRoots = new Map<string, { composer: boolean; laravel: boolean }>();
  for (const composerFile of files.filter(
    (file) => file.path.split("/").at(-1) === "composer.json"
  )) {
    const root = projectRoot(composerFile.path);
    let manifest: unknown;
    try {
      manifest = JSON.parse(composerFile.content);
    } catch {
      return {
        error: `Invalid composer.json at ${composerFile.path}.`,
        targets: [],
        unsupported: false,
      };
    }
    if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
      return {
        error: `Invalid composer.json at ${composerFile.path}.`,
        targets: [],
        unsupported: false,
      };
    }
    const laravel = Boolean(
      fileAtRoot(files, root, "artisan") ||
        fileAtRoot(files, root, "bootstrap/app.php")
    );
    phpRoots.set(root, { composer: true, laravel });
  }

  // Laravel's conventional entry point is enough to identify an app even if
  // its Composer manifest was omitted from the saved workspace.
  for (const file of files.filter(
    (entry) => entry.path.split("/").at(-1) === "artisan"
  )) {
    const root = projectRoot(file.path);
    const existing = phpRoots.get(root);
    phpRoots.set(root, {
      composer: existing?.composer ?? false,
      laravel: true,
    });
  }

  const phpSourceFiles = files.filter((file) =>
    file.path.toLowerCase().endsWith(".php")
  );
  for (const file of phpSourceFiles) {
    const containingRoot = [...phpRoots.keys()]
      .filter((root) => root === "." || file.path.startsWith(`${root}/`))
      .sort((left, right) => right.length - left.length)[0];
    const root = containingRoot ?? ".";
    if (!phpRoots.has(root)) {
      phpRoots.set(root, { composer: false, laravel: false });
    }
  }
  for (const [root, project] of phpRoots) {
    phpRoots.set(root, {
      ...project,
      laravel:
        project.laravel ||
        Boolean(fileAtRoot(files, root, "bootstrap/app.php")),
    });
    targets.push({
      composer: project.composer,
      kind: "php",
      laravel:
        project.laravel ||
        Boolean(fileAtRoot(files, root, "bootstrap/app.php")),
      locked: Boolean(fileAtRoot(files, root, "composer.lock")),
      root,
    });
  }

  const rubyRoots = new Map<string, { bundler: boolean; rails: boolean }>();
  for (const gemfile of files.filter(
    (file) => file.path.split("/").at(-1) === "Gemfile"
  )) {
    const root = projectRoot(gemfile.path);
    const existing = rubyRoots.get(root);
    const declaresRails = /\bgem\s*\(?\s*["']rails["']/i.test(gemfile.content);
    rubyRoots.set(root, {
      bundler: true,
      rails: existing?.rails === true || declaresRails,
    });
  }
  for (const file of files) {
    const basename = file.path.split("/").at(-1) ?? "";
    if (basename === "Rakefile" || basename.endsWith(".gemspec")) {
      const root = projectRoot(file.path);
      if (!rubyRoots.has(root)) {
        rubyRoots.set(root, { bundler: false, rails: false });
      }
    }
    if (
      basename === "application.rb" &&
      file.path.split("/").at(-2) === "config"
    ) {
      const root = projectRoot(projectRoot(file.path));
      const existing = rubyRoots.get(root);
      rubyRoots.set(root, { bundler: existing?.bundler ?? false, rails: true });
    }
    if (basename === "rails" && file.path.split("/").at(-2) === "bin") {
      const root = projectRoot(projectRoot(file.path));
      const existing = rubyRoots.get(root);
      rubyRoots.set(root, { bundler: existing?.bundler ?? false, rails: true });
    }
  }

  const rubySourceFiles = files.filter((file) =>
    file.path.toLowerCase().endsWith(".rb")
  );
  for (const file of rubySourceFiles) {
    const containingRoot = [...rubyRoots.keys()]
      .filter((root) => root === "." || file.path.startsWith(`${root}/`))
      .sort((left, right) => right.length - left.length)[0];
    const root = containingRoot ?? ".";
    if (!rubyRoots.has(root)) {
      rubyRoots.set(root, { bundler: false, rails: false });
    }
  }
  for (const [root, project] of rubyRoots) {
    targets.push({
      bundler: project.bundler,
      kind: "ruby",
      locked: Boolean(fileAtRoot(files, root, "Gemfile.lock")),
      rails: project.rails,
      root,
    });
  }

  if (targets.length === 0 && nodeManifestCount > 0) {
    return {
      error:
        "The Node project manifest is present, but no project package defines a scripts.build command.",
      targets: [],
      unsupported: true,
    };
  }
  if (
    targets.length === 0 &&
    files.some((file) => file.path.split("/").at(-1) === "index.html")
  ) {
    return { targets: [] };
  }
  if (targets.length === 0) {
    return {
      error:
        "No supported project manifest was found (package.json, pyproject.toml, requirements.txt, Cargo.toml, go.mod, pom.xml, Gradle files, composer.json, Gemfile, Ruby/PHP source, or index.html).",
      targets: [],
      unsupported: true,
    };
  }

  return { targets };
}

function installCommand(
  target: Extract<BuildTarget, { kind: "node" }>
): string {
  if (target.manager === "npm") {
    return target.locked
      ? "npm ci --ignore-scripts --no-audit --no-fund"
      : "npm install --ignore-scripts --no-audit --no-fund --no-package-lock";
  }
  if (target.manager === "pnpm") {
    return `corepack pnpm install${target.locked ? " --frozen-lockfile" : ""} --ignore-scripts`;
  }
  if (target.manager === "bun") {
    return target.locked ? "bun install --frozen-lockfile" : "bun install";
  }
  return target.yarnMajor !== null && target.yarnMajor >= 2
    ? "corepack yarn install --immutable --mode=skip-builds"
    : `corepack yarn install${target.locked ? " --frozen-lockfile" : ""} --ignore-scripts`;
}

function targetRoot(workdir: string, root: string): string {
  return root === "." ? workdir : `${workdir}/${root}`;
}

function buildRuntime(targets: BuildTarget[]): WorkspaceBuildRuntime {
  const kinds = new Set(targets.map((target) => target.kind));
  if (kinds.size > 1) {
    return "multi";
  }
  return kinds.values().next().value ?? "static";
}

/**
 * Runs the generated project's real package build in an isolated E2B sandbox.
 * A generated iframe preview is not considered a substitute for this result.
 */
export async function runWorkspaceBuildInSandbox(
  inputFiles: WorkspaceBuildFile[]
): Promise<WorkspaceBuildResult> {
  const startedAt = Date.now();
  const apiKey = process.env.E2B_API_KEY?.trim();
  const result = (
    status: WorkspaceBuildResult["status"],
    values: Partial<WorkspaceBuildResult> = {}
  ): WorkspaceBuildResult => ({
    command: values.command,
    durationMs: Date.now() - startedAt,
    error: values.error,
    runtime: values.runtime,
    status,
    stderr: values.stderr ?? "",
    stdout: values.stdout ?? "",
  });

  if (
    !Array.isArray(inputFiles) ||
    inputFiles.length === 0 ||
    inputFiles.length > MAX_BUILD_FILES
  ) {
    return result("failed", {
      error:
        "The workspace must contain between 1 and 250 saved files to build.",
    });
  }

  const files: WorkspaceBuildFile[] = [];
  const paths = new Set<string>();
  let totalBytes = 0;

  for (const file of inputFiles) {
    if (
      !file ||
      typeof file.path !== "string" ||
      typeof file.content !== "string"
    ) {
      return result("failed", {
        error: "A workspace file has an invalid shape.",
      });
    }

    const path = file.path.replaceAll("\\", "/").trim();
    const segments = path.split("/");
    if (
      !path ||
      path.startsWith("/") ||
      path.length > 240 ||
      path.includes("\0") ||
      segments.some(
        (segment) => !segment || segment === "." || segment === ".."
      ) ||
      segments.some(
        (segment) =>
          segment === "node_modules" ||
          segment === ".git" ||
          segment === ".npmrc" ||
          (segment.startsWith(".env") && segment !== ".env.example")
      ) ||
      /^[A-Za-z]:/.test(path)
    ) {
      return result("failed", {
        error: "A workspace file has an unsafe path.",
      });
    }
    if (paths.has(path)) {
      return result("failed", {
        error: "The workspace contains duplicate file paths.",
      });
    }
    paths.add(path);

    const bytes = new TextEncoder().encode(file.content).byteLength;
    if (bytes > MAX_BUILD_FILE_BYTES) {
      return result("failed", {
        error: "A workspace file exceeds the 300 KB build limit.",
      });
    }
    totalBytes += bytes;
    if (totalBytes > MAX_BUILD_TOTAL_BYTES) {
      return result("failed", {
        error: "The workspace exceeds the 3 MB build input limit.",
      });
    }
    files.push({ content: file.content, path });
  }

  const detected = buildTargets(files);
  if (detected.error) {
    return result(detected.unsupported ? "unsupported" : "failed", {
      error: detected.error,
    });
  }
  if (detected.targets.length === 0) {
    return result("passed", {
      command: "Static web project; no compile step required.",
      runtime: "static",
      stdout: "Validated the project entry point: index.html.",
    });
  }

  const runtime = buildRuntime(detected.targets);
  if (!apiKey) {
    return result("not-configured", {
      error: "E2B_API_KEY is not configured for this deployment.",
      runtime,
    });
  }

  let sandbox: any = null;
  try {
    const { Sandbox } = await import("@e2b/code-interpreter");
    const languageTemplates: Partial<
      Record<BuildTarget["kind"], string | undefined>
    > = {
      go: process.env.E2B_GO_TEMPLATE,
      java: process.env.E2B_JAVA_TEMPLATE,
      node: process.env.E2B_NODE_TEMPLATE,
      php: process.env.E2B_PHP_TEMPLATE,
      python: process.env.E2B_PYTHON_TEMPLATE,
      ruby: process.env.E2B_RUBY_TEMPLATE,
      rust: process.env.E2B_RUST_TEMPLATE,
    };
    const projectTemplate =
      process.env.E2B_PROJECT_TEMPLATE?.trim() ||
      (new Set(detected.targets.map((target) => target.kind)).size === 1
        ? languageTemplates[detected.targets[0]?.kind]?.trim()
        : undefined);
    sandbox = await Sandbox.create({
      apiKey,
      ...(projectTemplate ? { template: projectTemplate } : {}),
      timeoutMs: 240_000,
    });

    const workdir = "/tmp/idealy-build";
    await sandbox.files.writeFiles(
      files.map((file) => ({
        data: file.content,
        path: workdir + "/" + file.path,
      })),
      { requestTimeoutMs: 45_000 }
    );

    const commandLabels: string[] = [];
    const stdoutChunks: string[] = [];
    const stderrChunks: string[] = [];
    const deadline = startedAt + 220_000;

    for (const target of detected.targets) {
      const cwd = targetRoot(workdir, target.root);
      const run = async (command: string) => {
        const remainingMs = Math.max(1000, deadline - Date.now());
        return await sandbox.commands.run(command, {
          cwd,
          requestTimeoutMs: Math.min(remainingMs + 10_000, 220_000),
          timeoutMs: remainingMs,
        });
      };

      if (target.kind === "python") {
        const pythonRootPrefix = target.root === "." ? "" : `${target.root}/`;
        if (
          !files.some(
            (file) =>
              file.path.startsWith(pythonRootPrefix) &&
              file.path.endsWith(".py")
          )
        ) {
          return result("failed", {
            error: `No Python source file was included for the project at ${target.root}.`,
            runtime,
          });
        }
        const probe = await run("python3 --version");
        stdoutChunks.push(probe.stdout || "");
        stderrChunks.push(probe.stderr || "");
        if (probe.exitCode !== 0) {
          return result("unsupported", {
            error:
              "The E2B worker has no Python 3 runtime. Configure E2B_PYTHON_TEMPLATE or E2B_PROJECT_TEMPLATE with Python installed.",
            runtime,
            stderr: stderrChunks.join("\n"),
            stdout: stdoutChunks.join("\n"),
          });
        }
        if (target.installCommand) {
          commandLabels.push(`${target.root}: ${target.installCommand}`);
          const install = await run(target.installCommand);
          stdoutChunks.push(install.stdout || "");
          stderrChunks.push(install.stderr || "");
          if (install.exitCode !== 0) {
            return result("failed", {
              command: commandLabels.join(" · "),
              error:
                "Python dependency installation failed in the isolated worker.",
              runtime,
              stderr: stderrChunks.join("\n"),
              stdout: stdoutChunks.join("\n"),
            });
          }
        }
        const command = "python3 -m compileall -q .";
        commandLabels.push(`${target.root}: ${command}`);
        const execution = await run(command);
        stdoutChunks.push(execution.stdout || "");
        stderrChunks.push(execution.stderr || "");
        if (execution.exitCode !== 0) {
          return result("failed", {
            command: commandLabels.join(" · "),
            error: "Python syntax compilation failed in the isolated worker.",
            runtime,
            stderr: stderrChunks.join("\n"),
            stdout: stdoutChunks.join("\n"),
          });
        }
        continue;
      }

      if (target.kind === "rust") {
        const probe = await run("cargo --version");
        stdoutChunks.push(probe.stdout || "");
        stderrChunks.push(probe.stderr || "");
        if (probe.exitCode !== 0) {
          return result("unsupported", {
            error:
              "The E2B worker has no Rust/Cargo toolchain. Configure E2B_RUST_TEMPLATE or E2B_PROJECT_TEMPLATE with Rust installed.",
            runtime,
            stderr: stderrChunks.join("\n"),
            stdout: stdoutChunks.join("\n"),
          });
        }
        const command = target.locked ? "cargo check --locked" : "cargo check";
        commandLabels.push(`${target.root}: ${command}`);
        const execution = await run(command);
        stdoutChunks.push(execution.stdout || "");
        stderrChunks.push(execution.stderr || "");
        if (execution.exitCode !== 0) {
          return result("failed", {
            command: commandLabels.join(" · "),
            error: "Rust compilation failed in the isolated worker.",
            runtime,
            stderr: stderrChunks.join("\n"),
            stdout: stdoutChunks.join("\n"),
          });
        }
        continue;
      }

      if (target.kind === "go") {
        const probe = await run("go version");
        stdoutChunks.push(probe.stdout || "");
        stderrChunks.push(probe.stderr || "");
        if (probe.exitCode !== 0) {
          return result("unsupported", {
            error:
              "The E2B worker has no Go toolchain. Configure E2B_GO_TEMPLATE or E2B_PROJECT_TEMPLATE with Go installed.",
            runtime,
            stderr: stderrChunks.join("\n"),
            stdout: stdoutChunks.join("\n"),
          });
        }
        const command = "go build ./...";
        commandLabels.push(`${target.root}: ${command}`);
        const execution = await run(command);
        stdoutChunks.push(execution.stdout || "");
        stderrChunks.push(execution.stderr || "");
        if (execution.exitCode !== 0) {
          return result("failed", {
            command: commandLabels.join(" · "),
            error: "Go compilation failed in the isolated worker.",
            runtime,
            stderr: stderrChunks.join("\n"),
            stdout: stdoutChunks.join("\n"),
          });
        }
        continue;
      }

      if (target.kind === "java") {
        const probeCommand =
          target.manager === "maven" ? "mvn --version" : "gradle --version";
        const tool = await run(probeCommand);
        stdoutChunks.push(tool.stdout || "");
        stderrChunks.push(tool.stderr || "");
        const executable = target.manager === "maven" ? "mvn" : "gradle";
        if (tool.exitCode !== 0 && !target.wrapper) {
          return result("unsupported", {
            error: `The E2B worker has no ${executable} installation or project wrapper. Configure E2B_JAVA_TEMPLATE or E2B_PROJECT_TEMPLATE with a Java build tool.`,
            runtime,
            stderr: stderrChunks.join("\n"),
            stdout: stdoutChunks.join("\n"),
          });
        }
        const command =
          target.manager === "maven"
            ? target.wrapper
              ? "sh ./mvnw -B -DskipTests package"
              : "mvn -B -DskipTests package"
            : target.wrapper
              ? "sh ./gradlew --no-daemon build -x test"
              : "gradle --no-daemon build -x test";
        commandLabels.push(`${target.root}: ${command}`);
        const execution = await run(command);
        stdoutChunks.push(execution.stdout || "");
        stderrChunks.push(execution.stderr || "");
        if (execution.exitCode !== 0) {
          return result("failed", {
            command: commandLabels.join(" · "),
            error: "Java compilation failed in the isolated worker.",
            runtime,
            stderr: stderrChunks.join("\n"),
            stdout: stdoutChunks.join("\n"),
          });
        }
        continue;
      }

      if (target.kind === "php") {
        const rootPrefix = target.root === "." ? "" : `${target.root}/`;
        const hasPhpSource = files.some(
          (file) =>
            file.path.startsWith(rootPrefix) &&
            file.path.toLowerCase().endsWith(".php")
        );
        const hasLaravelEntry = Boolean(
          fileAtRoot(files, target.root, "artisan")
        );
        if (!hasPhpSource && !hasLaravelEntry) {
          return result("unsupported", {
            command: commandLabels.join(" · "),
            error: `No PHP source or Laravel entry point was included for ${target.root}.`,
            runtime,
          });
        }
        if (target.laravel && !target.composer) {
          return result("unsupported", {
            error:
              "Laravel dependencies cannot be verified without composer.json. Add the project Composer manifest or configure E2B_PHP_TEMPLATE / E2B_PROJECT_TEMPLATE with the required dependencies.",
            runtime,
          });
        }

        const phpProbeCommand = "php --version";
        commandLabels.push(`${target.root}: ${phpProbeCommand}`);
        const phpProbe = await run(phpProbeCommand);
        stdoutChunks.push(phpProbe.stdout || "");
        stderrChunks.push(phpProbe.stderr || "");
        if (phpProbe.exitCode !== 0) {
          return result("unsupported", {
            command: commandLabels.join(" · "),
            error:
              "The E2B worker has no PHP runtime. Configure E2B_PHP_TEMPLATE or E2B_PROJECT_TEMPLATE with PHP installed.",
            runtime,
            stderr: stderrChunks.join("\n"),
            stdout: stdoutChunks.join("\n"),
          });
        }

        if (target.composer) {
          const composerProbeCommand = "composer --version";
          commandLabels.push(`${target.root}: ${composerProbeCommand}`);
          const composerProbe = await run(composerProbeCommand);
          stdoutChunks.push(composerProbe.stdout || "");
          stderrChunks.push(composerProbe.stderr || "");
          if (composerProbe.exitCode !== 0) {
            return result("unsupported", {
              command: commandLabels.join(" · "),
              error:
                "The E2B worker has no Composer runtime. Configure E2B_PHP_TEMPLATE or E2B_PROJECT_TEMPLATE with PHP and Composer installed.",
              runtime,
              stderr: stderrChunks.join("\n"),
              stdout: stdoutChunks.join("\n"),
            });
          }

          const validateCommand =
            "composer validate --no-check-publish --no-interaction";
          commandLabels.push(`${target.root}: ${validateCommand}`);
          const validate = await run(validateCommand);
          stdoutChunks.push(validate.stdout || "");
          stderrChunks.push(validate.stderr || "");
          if (validate.exitCode !== 0) {
            return result("failed", {
              command: commandLabels.join(" · "),
              error:
                "Composer manifest validation failed in the isolated worker.",
              runtime,
              stderr: stderrChunks.join("\n"),
              stdout: stdoutChunks.join("\n"),
            });
          }

          const installCommand =
            "composer install --no-interaction --prefer-dist --no-progress --no-scripts --no-plugins";
          commandLabels.push(`${target.root}: ${installCommand}`);
          const install = await run(installCommand);
          stdoutChunks.push(install.stdout || "");
          stderrChunks.push(install.stderr || "");
          if (install.exitCode !== 0) {
            return result("failed", {
              command: commandLabels.join(" · "),
              error:
                "Composer dependency installation failed in the isolated worker.",
              runtime,
              stderr: stderrChunks.join("\n"),
              stdout: stdoutChunks.join("\n"),
            });
          }
          if (!target.locked) {
            stdoutChunks.push(
              "Composer resolved dependencies without composer.lock; this result is not a lockfile-reproducible build."
            );
          }
        }

        if (hasPhpSource) {
          const lintCommand =
            "find . -type f -name '*.php' -not -path '*/vendor/*' -not -path '*/node_modules/*' -print0 | xargs -0 -r -n1 php -l";
          commandLabels.push(`${target.root}: ${lintCommand}`);
          const lint = await run(lintCommand);
          stdoutChunks.push(lint.stdout || "");
          stderrChunks.push(lint.stderr || "");
          if (lint.exitCode !== 0) {
            return result("failed", {
              command: commandLabels.join(" · "),
              error: "PHP syntax validation failed in the isolated worker.",
              runtime,
              stderr: stderrChunks.join("\n"),
              stdout: stdoutChunks.join("\n"),
            });
          }
        }

        if (target.laravel) {
          const laravelCommand = "php artisan --version";
          commandLabels.push(`${target.root}: ${laravelCommand}`);
          const boot = await run(laravelCommand);
          stdoutChunks.push(boot.stdout || "");
          stderrChunks.push(boot.stderr || "");
          if (boot.exitCode !== 0) {
            return result("failed", {
              command: commandLabels.join(" · "),
              error:
                "Laravel could not boot in the isolated worker with the supplied files and dependencies.",
              runtime,
              stderr: stderrChunks.join("\n"),
              stdout: stdoutChunks.join("\n"),
            });
          }
        } else if (!target.composer) {
          stdoutChunks.push(
            "PHP syntax was checked only; no Composer manifest was present, so dependencies were not built."
          );
        }
        continue;
      }

      if (target.kind === "ruby") {
        const rootPrefix = target.root === "." ? "" : `${target.root}/`;
        const hasRubySource = files.some(
          (file) =>
            file.path.startsWith(rootPrefix) &&
            (file.path.toLowerCase().endsWith(".rb") ||
              file.path.split("/").at(-1) === "Rakefile")
        );
        if (!hasRubySource) {
          return result("unsupported", {
            error: `No Ruby source or Rakefile was included for ${target.root}.`,
            runtime,
          });
        }
        if (target.rails && !target.bundler) {
          return result("unsupported", {
            error:
              "Rails dependencies cannot be verified without a Gemfile. Add the project Bundler manifest or configure E2B_RUBY_TEMPLATE / E2B_PROJECT_TEMPLATE with Ruby and Rails installed.",
            runtime,
          });
        }

        const rubyProbeCommand = "ruby --version";
        commandLabels.push(`${target.root}: ${rubyProbeCommand}`);
        const rubyProbe = await run(rubyProbeCommand);
        stdoutChunks.push(rubyProbe.stdout || "");
        stderrChunks.push(rubyProbe.stderr || "");
        if (rubyProbe.exitCode !== 0) {
          return result("unsupported", {
            command: commandLabels.join(" · "),
            error:
              "The E2B worker has no Ruby runtime. Configure E2B_RUBY_TEMPLATE or E2B_PROJECT_TEMPLATE with Ruby installed.",
            runtime,
            stderr: stderrChunks.join("\n"),
            stdout: stdoutChunks.join("\n"),
          });
        }

        if (target.bundler) {
          const bundlerProbeCommand = "bundle --version";
          commandLabels.push(`${target.root}: ${bundlerProbeCommand}`);
          const bundlerProbe = await run(bundlerProbeCommand);
          stdoutChunks.push(bundlerProbe.stdout || "");
          stderrChunks.push(bundlerProbe.stderr || "");
          if (bundlerProbe.exitCode !== 0) {
            return result("unsupported", {
              command: commandLabels.join(" · "),
              error:
                "The E2B worker has no Bundler runtime. Configure E2B_RUBY_TEMPLATE or E2B_PROJECT_TEMPLATE with Ruby and Bundler installed.",
              runtime,
              stderr: stderrChunks.join("\n"),
              stdout: stdoutChunks.join("\n"),
            });
          }

          const checkCommand = "bundle check";
          commandLabels.push(`${target.root}: ${checkCommand}`);
          const check = await run(checkCommand);
          stdoutChunks.push(check.stdout || "");
          stderrChunks.push(check.stderr || "");
          if (check.exitCode !== 0) {
            const installCommand = `bundle install --jobs 4 --retry 2${target.locked ? " --frozen" : ""}`;
            commandLabels.push(`${target.root}: ${installCommand}`);
            const install = await run(installCommand);
            stdoutChunks.push(install.stdout || "");
            stderrChunks.push(install.stderr || "");
            if (install.exitCode !== 0) {
              return result("failed", {
                command: commandLabels.join(" · "),
                error:
                  "Bundler dependency installation failed in the isolated worker.",
                runtime,
                stderr: stderrChunks.join("\n"),
                stdout: stdoutChunks.join("\n"),
              });
            }
            if (!target.locked) {
              stdoutChunks.push(
                "Bundler resolved dependencies without Gemfile.lock; this result is not a lockfile-reproducible build."
              );
            }
          }
        }

        const lintCommand =
          "find . -type f \\( -name '*.rb' -o -name 'Rakefile' \\) -not -path '*/vendor/*' -not -path '*/.bundle/*' -not -path '*/node_modules/*' -print0 | xargs -0 -r -n1 ruby -c";
        commandLabels.push(`${target.root}: ${lintCommand}`);
        const lint = await run(lintCommand);
        stdoutChunks.push(lint.stdout || "");
        stderrChunks.push(lint.stderr || "");
        if (lint.exitCode !== 0) {
          return result("failed", {
            command: commandLabels.join(" · "),
            error: "Ruby syntax validation failed in the isolated worker.",
            runtime,
            stderr: stderrChunks.join("\n"),
            stdout: stdoutChunks.join("\n"),
          });
        }

        if (target.rails) {
          const railsCommand = "bundle exec rails runner 'puts Rails.version'";
          commandLabels.push(`${target.root}: ${railsCommand}`);
          const boot = await run(railsCommand);
          stdoutChunks.push(boot.stdout || "");
          stderrChunks.push(boot.stderr || "");
          if (boot.exitCode !== 0) {
            return result("failed", {
              command: commandLabels.join(" · "),
              error:
                "Rails could not boot in the isolated worker with the supplied files and dependencies.",
              runtime,
              stderr: stderrChunks.join("\n"),
              stdout: stdoutChunks.join("\n"),
            });
          }
        } else if (!target.bundler) {
          stdoutChunks.push(
            "Ruby syntax was checked only; no Gemfile was present, so dependencies were not built."
          );
        }
        continue;
      }

      const managerCommand =
        target.manager === "npm" || target.manager === "bun"
          ? target.manager
          : `corepack ${target.manager}`;
      commandLabels.push(
        `${target.root}: ${installCommand(target)} && ${target.buildCommand}`
      );
      const install = await run(installCommand(target));
      stdoutChunks.push(install.stdout || "");
      stderrChunks.push(install.stderr || "");
      if (install.exitCode !== 0) {
        return result("failed", {
          command: commandLabels.join(" · "),
          error: `Dependency installation failed with ${target.manager}.`,
          runtime,
          stderr: stderrChunks.join("\n"),
          stdout: stdoutChunks.join("\n"),
        });
      }
      const execution = await run(target.buildCommand);
      stdoutChunks.push(execution.stdout || "");
      stderrChunks.push(execution.stderr || "");
      if (execution.exitCode !== 0) {
        return result("failed", {
          command: commandLabels.join(" · "),
          error: `The ${managerCommand} build command failed.`,
          runtime,
          stderr: stderrChunks.join("\n"),
          stdout: stdoutChunks.join("\n"),
        });
      }
    }

    return result("passed", {
      command: commandLabels.join(" · "),
      runtime,
      stderr: clippedBuildOutput(stderrChunks.join("\n")),
      stdout: clippedBuildOutput(stdoutChunks.join("\n")),
    });
  } catch (error: unknown) {
    return result("failed", {
      error:
        error instanceof Error
          ? clippedBuildOutput(error.message, 1200)
          : "Workspace build execution failed.",
      runtime,
    });
  } finally {
    if (sandbox) {
      try {
        await sandbox.kill();
      } catch {
        // The execution result should not be overwritten by cleanup errors.
      }
    }
  }
}

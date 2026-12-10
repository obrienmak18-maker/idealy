// biome-ignore lint/style/useFilenamingConvention: preserved naming convention
import {
  configureAPIKey,
  type FileSystemTree,
  WebContainer,
  type WebContainerProcess,
} from "@webcontainer/api";
import type { MissionWorkspaceFile } from "../../types";

let configuredCommercialApiKey: string | null = null;

function configureCommercialWebContainerApi(): void {
  const environment = import.meta.env as Record<string, string | undefined>;
  const apiKey = environment.VITE_WEBCONTAINER_API_KEY?.trim();
  if (!apiKey || configuredCommercialApiKey === apiKey) return;

  // StackBlitz requires this to run before the first WebContainer.boot().
  configureAPIKey(apiKey);
  configuredCommercialApiKey = apiKey;
}
import {
  isAllowedWorkspacePath,
  sanitizeWorkspacePath,
  validateAllowedCommand,
} from "./security";
import type {
  AllowedCommand,
  ProjectRuntimeAdapter,
  RuntimeCapabilities,
  RuntimeEvent,
  RuntimeKind,
  RuntimeSession,
  RuntimeState,
  RuntimeSupportResult,
} from "./types";

function createRuntimeAbortError(): Error {
  const error = new Error("Runtime operation was aborted.");
  error.name = "AbortError";
  return error;
}

export class WebcontainerAdapter implements ProjectRuntimeAdapter {
  readonly kind: RuntimeKind = "webcontainer";

  readonly capabilities: RuntimeCapabilities = {
    fileHotReload: true,
    filesystemPersistence: "ephemeral",
    interactivePreview: true,
    isolationLevel: "browser-wasm",
    maxDurationSeconds: 120,
    serverSideBuild: false,
    terminalExecution: true,
  };

  private containerPromise: Promise<WebContainer> | null = null;
  private devServerProcess: WebContainerProcess | null = null;
  private readonly commandProcesses = new Set<WebContainerProcess>();
  private activeSession: RuntimeSession | null = null;
  private readonly listeners = new Set<(event: RuntimeEvent) => void>();
  private sequence = 0;
  private cleanupReadyWait: ((reason?: string) => void) | null = null;
  private lifecycleQueue: Promise<void> = Promise.resolve();

  private runExclusive<T>(task: () => Promise<T>): Promise<T> {
    const run = this.lifecycleQueue.then(task, task);
    this.lifecycleQueue = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }

  private async clearWorkspaceDirectory(
    container: WebContainer
  ): Promise<void> {
    await container.fs
      .rm("workspace", { force: true, recursive: true })
      .catch(() => {
        // Ignore removal errors when the directory does not exist or is busy.
      });

    const entries = await container.fs.readdir("workspace").catch(() => null);
    if (!entries) return;

    await Promise.all(
      entries.map((entry) =>
        container.fs
          .rm(`workspace/${entry}`, { force: true, recursive: true })
          .catch(() => undefined)
      )
    );
  }

  isSupported(): RuntimeSupportResult {
    if (typeof window === "undefined") {
      return {
        reason: "WebContainer preview runtime requires a browser environment.",
        supported: false,
      };
    }

    if (!window.crossOriginIsolated) {
      return {
        reason:
          "Cross-origin isolation (crossOriginIsolated) is required. Check COOP (same-origin) and COEP (credentialless) headers.",
        supported: false,
      };
    }

    if (typeof SharedArrayBuffer === "undefined") {
      return {
        reason: "SharedArrayBuffer is unavailable in this browsing context.",
        supported: false,
      };
    }

    const ua = navigator.userAgent.toLowerCase();
    const isFirefox = ua.includes("firefox");
    const isSafari =
      ua.includes("safari") &&
      !ua.includes("chrome") &&
      !ua.includes("chromium");
    const isIos = /iphone|ipad|ipod/i.test(ua);
    const isAndroid = ua.includes("android");
    const isAndroidChromium =
      isAndroid && (ua.includes("chrome") || ua.includes("chromium"));
    const isUnsupportedMobile =
      isIos ||
      /webos|blackberry|iemobile|opera mini/i.test(ua) ||
      (isAndroid && !isAndroidChromium);

    if (isUnsupportedMobile) {
      return {
        reason:
          "Interactive preview is unavailable on this mobile browser. You can still generate and edit project files, or open the preview on a desktop Chromium browser.",
        supported: false,
      };
    }

    if (isSafari) {
      return {
        reason:
          "Safari does not currently support the COEP credentialless mode required for WebContainer. Please use Google Chrome or Microsoft Edge on desktop.",
        supported: false,
      };
    }

    if (isFirefox) {
      return {
        reason:
          "WebContainer preview is currently in beta on Firefox and may be unstable. For guaranteed compatibility, use Chrome or Edge.",
        supported: false,
        warning: "Firefox environment detected.",
      };
    }

    if (isAndroidChromium) {
      return {
        supported: true,
        warning:
          "Android Chromium WebContainer preview is experimental and subject to device memory limits.",
      };
    }

    return { supported: true };
  }

  prewarm(): void {
    const support = this.isSupported();
    if (!support.supported) {
      return;
    }
    void this.getContainer().catch(() => {
      // Best-effort prewarm while files stream; errors are surfaced cleanly on startDevServer
    });
  }

  private async getContainer(): Promise<WebContainer> {
    const support = this.isSupported();
    if (!support.supported) {
      throw new Error(support.reason || "Unsupported browser environment.");
    }

    this.containerPromise ??= Promise.resolve()
      .then(() => {
        configureCommercialWebContainerApi();
        return WebContainer.boot({
          coep: "credentialless",
          workdirName: "idealy",
        });
      })
      .catch((error: unknown) => {
        this.containerPromise = null;
        throw error;
      });

    return await this.containerPromise;
  }

  private emitEvent(
    type: RuntimeEvent["type"],
    payload: Record<string, unknown>
  ): void {
    if (!this.activeSession) {
      return;
    }
    this.sequence += 1;
    const event: RuntimeEvent = {
      at: new Date().toISOString(),
      missionId: this.activeSession.missionId,
      payload,
      sequence: this.sequence,
      sessionId: this.activeSession.sessionId,
      type,
    };
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch (err) {
        console.error("Runtime listener error:", err);
      }
    }
  }

  private transitionState(
    newState: RuntimeState,
    meta?: Record<string, unknown>
  ): void {
    if (!this.activeSession) {
      return;
    }
    this.activeSession.state = newState;
    this.emitEvent("runtime.state", { state: newState, ...(meta || {}) });
  }

  async createSession(missionId: string): Promise<RuntimeSession> {
    return await this.runExclusive(async () => {
      // If a session already exists (for same or other mission), tear it down cleanly
      if (this.activeSession) {
        await this.destroySessionInternal();
      }

      const sessionId =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `session_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

      this.sequence = 0;
      this.activeSession = {
        createdAt: new Date().toISOString(),
        missionId,
        previewUrl: null,
        sessionId,
        state: "idle",
      };

      this.transitionState("idle", {
        message: "Runtime session initialized.",
      });
      return this.activeSession;
    });
  }

  getActiveSession(): RuntimeSession | null {
    return this.activeSession;
  }

  async mountProject(files: MissionWorkspaceFile[]): Promise<void> {
    await this.runExclusive(async () => {
      if (!this.activeSession) {
        throw new Error(
          "No active runtime session. Call createSession() before mounting files."
        );
      }

      this.transitionState("booting");
      const container = await this.getContainer();

      // Secure file tree construction
      const tree: FileSystemTree = {};
      const validFiles = new Map<string, MissionWorkspaceFile>();

      for (const file of files) {
        if (file.status && !["saved", "validated"].includes(file.status)) {
          continue;
        }

        const pathCheck = isAllowedWorkspacePath(file.path);
        if (!pathCheck.allowed) {
          // Log rejection of sensitive/forbidden files without breaking entire mount
          console.warn(
            `[Runtime Security] Skipped file during mount: ${file.path} (${pathCheck.reason})`
          );
          continue;
        }

        const normalized = file.path.replaceAll("\\", "/").replace(/^\/+/, "");
        const previous = validFiles.get(normalized);
        if (!previous || (file.version ?? 0) >= (previous.version ?? 0)) {
          validFiles.set(normalized, file);
        }
      }

      for (const [path, file] of validFiles) {
        const segments = path.split("/");
        let cursor = tree;
        for (const segment of segments.slice(0, -1)) {
          const existing = cursor[segment];
          if (existing && !("directory" in existing)) {
            throw new Error(`Path "${segment}" is already used as a file.`);
          }
          if (!existing) {
            cursor[segment] = { directory: {} };
          }
          cursor = (cursor[segment] as { directory: FileSystemTree }).directory;
        }
        const fileName = segments.at(-1) ?? "";
        const targetNode = cursor[fileName];
        if (targetNode && "directory" in targetNode) {
          throw new Error(`Path "${path}" is already used as a directory.`);
        }
        cursor[fileName] = { file: { contents: file.content ?? "" } };
      }

      // Clear any leftover workspace safely and ensure the mount point exists.
      await this.clearWorkspaceDirectory(container);
      await container.fs.mkdir("workspace", { recursive: true });
      await container.mount(tree, { mountPoint: "workspace" });
    });
  }

  async writeFile(path: string, content: string): Promise<boolean> {
    if (!this.activeSession) {
      return false;
    }
    const sanitized = sanitizeWorkspacePath(path);
    const container = await this.getContainer();
    const parentPath = sanitized.slice(0, sanitized.lastIndexOf("/"));
    if (parentPath && parentPath !== "workspace") {
      await container.fs.mkdir(parentPath, { recursive: true });
    }
    await container.fs.writeFile(sanitized, content);
    return true;
  }

  async executeCommand(
    cmd: AllowedCommand,
    opts?: {
      signal?: AbortSignal;
      onOutput?: (chunk: string) => void;
    }
  ): Promise<{ exitCode: number; output: string }> {
    if (!this.activeSession) {
      throw new Error("Aucune session active pour exécuter une commande.");
    }
    if (opts?.signal?.aborted) {
      throw createRuntimeAbortError();
    }

    const validation = validateAllowedCommand(cmd);
    if (!validation.valid) {
      throw new Error(
        `Commande rejetée par la sécurité du runtime : ${validation.reason}`
      );
    }

    const container = await this.getContainer();
    if (opts?.signal?.aborted) {
      throw createRuntimeAbortError();
    }
    this.emitEvent("terminal.command", {
      command: `${validation.binary} ${validation.args.join(" ")}`,
      kind: cmd.kind,
    });

    const process = await container.spawn(validation.binary, validation.args, {
      cwd: "workspace",
      terminal: { cols: 84, rows: 20 },
    });
    if (opts?.signal?.aborted) {
      process.kill();
      throw createRuntimeAbortError();
    }

    this.commandProcesses.add(process);
    let combinedOutput = "";
    const reader = process.output.getReader();
    const stopOnAbort = () => {
      try {
        process.kill();
      } catch {
        // The process may have exited between the abort and the kill.
      }
    };
    if (opts?.signal?.aborted) {
      stopOnAbort();
    } else {
      opts?.signal?.addEventListener("abort", stopOnAbort, { once: true });
    }

    const readPromise = (async () => {
      try {
        while (true) {
          // biome-ignore lint/performance/noAwaitInLoops: sequential stream reading is required
          const { done, value } = await reader.read();
          if (done) {
            break;
          }
          if (value) {
            combinedOutput += value;
            opts?.onOutput?.(value);
            this.emitEvent("terminal.output", { chunk: value });
          }
        }
      } finally {
        reader.releaseLock();
      }
    })();

    try {
      const exitCode = await process.exit;
      await readPromise;
      if (opts?.signal?.aborted) {
        throw createRuntimeAbortError();
      }
      return { exitCode, output: combinedOutput };
    } finally {
      opts?.signal?.removeEventListener("abort", stopOnAbort);
      this.commandProcesses.delete(process);
    }
  }

  async startDevServer(opts?: {
    onOutput?: (chunk: string) => void;
    signal?: AbortSignal;
  }): Promise<{ url: string }> {
    if (!this.activeSession) {
      throw new Error(
        "Aucune session active pour démarrer le serveur de développement."
      );
    }

    const throwIfAborted = () => {
      if (opts?.signal?.aborted) {
        throw createRuntimeAbortError();
      }
    };
    throwIfAborted();

    const container = await this.getContainer();
    throwIfAborted();

    // Select the project's declared package manager, falling back to its lockfile.
    this.transitionState("installing");
    const readIfPresent = async (path: string) =>
      container.fs.readFile(`workspace/${path}`, "utf8").catch(() => null);
    const [packageJson, npmLock, pnpmLock, yarnLock, yarnConfig] =
      await Promise.all([
        readIfPresent("package.json"),
        readIfPresent("package-lock.json"),
        readIfPresent("pnpm-lock.yaml"),
        readIfPresent("yarn.lock"),
        readIfPresent(".yarnrc.yml"),
      ]);
    throwIfAborted();
    const manifest = packageJson
      ? (JSON.parse(packageJson) as {
          packageManager?: string;
          scripts?: Record<string, string>;
          dependencies?: Record<string, string>;
          devDependencies?: Record<string, string>;
        })
      : null;
    if (!manifest) {
      throw new Error(
        "The project does not contain a valid package.json manifest."
      );
    }
    const declaredManager = manifest?.packageManager?.split("@")[0];
    if (
      manifest.packageManager &&
      !["npm", "pnpm", "yarn"].includes(declaredManager ?? "")
    ) {
      throw new Error(
        `Declared package manager "${declaredManager}" is not supported by the browser runtime.`
      );
    }
    const manager =
      declaredManager === "npm" ||
      declaredManager === "pnpm" ||
      declaredManager === "yarn"
        ? declaredManager
        : pnpmLock
          ? "pnpm"
          : yarnLock
            ? "yarn"
            : "npm";
    const hasManagerLock =
      manager === "npm"
        ? Boolean(npmLock)
        : manager === "pnpm"
          ? Boolean(pnpmLock)
          : Boolean(yarnLock);
    const yarnMajor = manifest?.packageManager?.match(/^yarn@(\d+)/)?.[1];
    const yarnClassic =
      manager === "yarn" && (!yarnMajor || yarnMajor === "1") && !yarnConfig;
    if (manager === "yarn" && !yarnClassic) {
      throw new Error(
        "This project uses a newer Yarn version. Browser runtime currently supports npm, pnpm, and Yarn Classic (v1)."
      );
    }
    const hasDeclaredDeps = Boolean(
      (manifest.dependencies &&
        Object.keys(manifest.dependencies).length > 0) ||
        (manifest.devDependencies &&
          Object.keys(manifest.devDependencies).length > 0) ||
        hasManagerLock
    );

    if (hasDeclaredDeps) {
      const installCmd: AllowedCommand = {
        kind: "package-install",
        manager,
        locked: hasManagerLock,
        yarnClassic,
      };
      const installArgs =
        manager === "npm"
          ? hasManagerLock
            ? "ci --ignore-scripts"
            : "install --ignore-scripts"
          : manager === "pnpm"
            ? `install${hasManagerLock ? " --frozen-lockfile" : ""} --ignore-scripts`
            : `install${hasManagerLock ? " --frozen-lockfile" : ""} --ignore-scripts`;
      opts?.onOutput?.(`\n$ ${manager} ${installArgs}\n`);

      const installResult = await this.executeCommand(installCmd, {
        onOutput: opts?.onOutput,
        signal: opts?.signal,
      });
      throwIfAborted();

      if (installResult.exitCode !== 0) {
        this.transitionState("error", {
          message: `Dependency installation with ${manager} failed (exit code ${installResult.exitCode}).`,
        });
        throw new Error(
          `${manager} ${installArgs} exited with code ${installResult.exitCode}.`
        );
      }
    }

    // 2. Read package.json to identify dev script and framework flags
    const startScript =
      typeof manifest.scripts?.dev === "string"
        ? "dev"
        : typeof manifest.scripts?.start === "string"
          ? "start"
          : null;

    if (!startScript) {
      throw new Error('package.json must define a "dev" or "start" script.');
    }

    const allDeps = {
      ...(manifest.dependencies || {}),
      ...(manifest.devDependencies || {}),
    };

    const host = allDeps.next
      ? "next"
      : allDeps.vite || allDeps.astro
        ? "vite"
        : undefined;
    const startCommand: AllowedCommand = {
      kind: "package-run",
      manager,
      script: startScript,
      host,
    };
    const validatedStart = validateAllowedCommand(startCommand);

    this.transitionState("starting");
    opts?.onOutput?.(
      `\n$ ${validatedStart.binary} ${validatedStart.args.join(" ")}\n`
    );

    const readyPromise = new Promise<string>((resolve, reject) => {
      let settled = false;
      let unsubscribe: () => void = () => undefined;
      let cleanup: ((reason?: string) => void) | null = null;
      let abortReady: () => void = () => undefined;
      const failReady = (error: Error) => {
        if (settled) {
          return;
        }
        settled = true;
        window.clearTimeout(timeout);
        opts?.signal?.removeEventListener("abort", abortReady);
        unsubscribe();
        if (this.cleanupReadyWait === cleanup) {
          this.cleanupReadyWait = null;
        }
        reject(error);
      };

      const timeout = window.setTimeout(() => {
        failReady(
          new Error(
            "Dev server did not open a port within 120 seconds. Check terminal output for details."
          )
        );
      }, 120_000);

      unsubscribe = container.on("server-ready", (_port, url) => {
        if (settled) {
          return;
        }
        settled = true;
        window.clearTimeout(timeout);
        opts?.signal?.removeEventListener("abort", abortReady);
        unsubscribe();
        if (this.cleanupReadyWait === cleanup) {
          this.cleanupReadyWait = null;
        }
        resolve(url);
      });

      cleanup = (reason?: string) =>
        failReady(new Error(reason || "Preview startup aborted."));
      this.cleanupReadyWait = cleanup;
      abortReady = () => failReady(createRuntimeAbortError());
      opts?.signal?.addEventListener("abort", abortReady, { once: true });
      if (opts?.signal?.aborted) {
        abortReady();
      }
    });
    readyPromise.catch(() => undefined);

    throwIfAborted();
    const devProcess = await container.spawn(
      validatedStart.binary,
      validatedStart.args,
      {
        cwd: "workspace",
        terminal: { cols: 84, rows: 20 },
      }
    );
    if (opts?.signal?.aborted) {
      devProcess.kill();
      throw createRuntimeAbortError();
    }

    this.devServerProcess = devProcess;

    // Stream dev server logs
    (async () => {
      const reader = devProcess.output.getReader();
      try {
        while (true) {
          // biome-ignore lint/performance/noAwaitInLoops: sequential stream reading is required
          const { done, value } = await reader.read();
          if (done) {
            break;
          }
          if (value) {
            opts?.onOutput?.(value);
            this.emitEvent("terminal.output", { chunk: value });
          }
        }
      } catch (err) {
        opts?.onOutput?.(
          `\nTerminal stream error: ${err instanceof Error ? err.message : String(err)}\n`
        );
      } finally {
        reader.releaseLock();
      }
    })().catch((streamErr) => {
      console.error("Dev server log stream error:", streamErr);
    });

    devProcess.exit
      .then((code) => {
        if (this.devServerProcess === devProcess) {
          this.devServerProcess = null;
        }
        const wasStarting = this.activeSession?.state === "starting";
        if (this.activeSession?.state === "ready" || wasStarting) {
          if (wasStarting || code !== 0) {
            this.cleanupReadyWait?.(
              `Dev server exited with code ${code} before opening a preview port.`
            );
          }
          this.transitionState(code === 0 ? "stopped" : "error", {
            exitCode: code,
          });
        }
      })
      .catch((exitErr) => {
        console.error("Dev server process exit error:", exitErr);
      });

    const previewUrl = await readyPromise;
    throwIfAborted();
    this.activeSession.previewUrl = previewUrl;
    this.transitionState("ready", { url: previewUrl });
    this.emitEvent("preview.ready", { url: previewUrl });
    opts?.onOutput?.(
      `\n[Preview ready] Interactive application available at ${previewUrl}\n`
    );

    return { url: previewUrl };
  }

  getPreviewUrl(): string | null {
    return this.activeSession?.previewUrl ?? null;
  }

  subscribe(listener: (event: RuntimeEvent) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  stopProcess(): void {
    if (this.cleanupReadyWait) {
      this.cleanupReadyWait();
      this.cleanupReadyWait = null;
    }
    if (this.devServerProcess) {
      try {
        this.devServerProcess.kill();
      } catch {
        // Process might have already terminated
      }
      this.devServerProcess = null;
    }
    for (const process of this.commandProcesses) {
      try {
        process.kill();
      } catch {
        // Process might have already terminated
      }
    }
    this.commandProcesses.clear();
    if (this.activeSession && this.activeSession.state !== "stopped") {
      this.transitionState("stopped");
    }
  }

  private async destroySessionInternal(): Promise<void> {
    this.stopProcess();
    if (this.activeSession) {
      this.transitionState("stopped", {
        message: "Runtime session terminated.",
      });
      this.activeSession = null;
    }
    if (this.containerPromise) {
      const container = await this.containerPromise.catch(() => null);
      if (container) {
        await container.fs
          .rm("workspace", { force: true, recursive: true })
          .catch(() => {
            // Ignore cleanup errors
          });
      }
    }
  }

  async destroySession(): Promise<void> {
    return await this.runExclusive(async () => {
      await this.destroySessionInternal();
    });
  }
}

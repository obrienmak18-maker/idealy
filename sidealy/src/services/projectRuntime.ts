// biome-ignore lint/style/useFilenamingConvention: preserved for backward compatibility
import type { MissionWorkspaceFile } from "../types";
import { getRuntimeAdapter, type RuntimeEvent } from "./runtime";
import type { AllowedCommand } from "./runtime/types";

export type ProjectRuntimeState =
  | "booting"
  | "installing"
  | "starting"
  | "ready"
  | "stopped"
  | "error";

export type ProjectRuntimeCallbacks = {
  onOutput: (text: string) => void;
  onState: (state: ProjectRuntimeState) => void;
};

// Singleton adapter instance used for backward compatibility
const adapter = getRuntimeAdapter("webcontainer");
let unsubscribeRuntimeEvents: (() => void) | null = null;
let startSequence = 0;
let runtimeQueue: Promise<unknown> = Promise.resolve();
let runtimeAbortController: AbortController | null = null;

export function warmProjectRuntime(): void {
  const prewarm = (adapter as { prewarm?: () => void }).prewarm;
  if (typeof prewarm === "function") {
    prewarm.call(adapter);
  }
}

export async function updateProjectPreviewFile(
  path: string,
  content: string
): Promise<boolean> {
  return await adapter.writeFile(path, content);
}

export async function executeProjectCommand(
  command: AllowedCommand,
  options?: { signal?: AbortSignal; onOutput?: (chunk: string) => void }
): Promise<{ exitCode: number; output: string }> {
  return adapter.executeCommand(command, options);
}

export function startProjectPreview(
  files: MissionWorkspaceFile[],
  callbacks: ProjectRuntimeCallbacks,
  missionId: string
): Promise<string> {
  if (!missionId.trim()) {
    return Promise.reject(
      new Error("A mission ID is required to start a preview.")
    );
  }

  const sequence = ++startSequence;
  runtimeAbortController?.abort();
  const controller = new AbortController();
  runtimeAbortController = controller;
  const { signal } = controller;

  const task = runtimeQueue
    .catch(() => undefined)
    .then(async (): Promise<string> => {
      if (sequence !== startSequence) {
        throw new Error("Preview startup was superseded by a newer request.");
      }

      const support = adapter.isSupported();
      if (!support.supported) {
        callbacks.onState("error");
        callbacks.onOutput(`\n[Compatibility error] ${support.reason}\n`);
        throw new Error(support.reason);
      }

      // Keep exactly one callback per active preview. Repeated retries used to
      // accumulate listeners and duplicate every later terminal chunk.
      unsubscribeRuntimeEvents?.();
      unsubscribeRuntimeEvents = adapter.subscribe((event: RuntimeEvent) => {
        if (sequence !== startSequence) return;
        if (event.type === "runtime.state") {
          const state = event.payload.state as string;
          if (
            state === "booting" ||
            state === "installing" ||
            state === "starting" ||
            state === "ready" ||
            state === "stopped" ||
            state === "error"
          ) {
            callbacks.onState(state as ProjectRuntimeState);
          }
        } else if (event.type === "terminal.output") {
          const chunk = event.payload.chunk as string;
          if (chunk) {
            callbacks.onOutput(chunk);
          }
        }
      });

      try {
        // 1. Initialize session with the mission that owns this workspace.
        await adapter.createSession(missionId);
        if (sequence !== startSequence || signal.aborted) {
          throw new Error("Preview startup was superseded by a newer request.");
        }

        // 2. Mount files
        await adapter.mountProject(files);
        if (sequence !== startSequence || signal.aborted) {
          throw new Error("Preview startup was superseded by a newer request.");
        }

        // 3. Start dev server and stream output
        const { url } = await adapter.startDevServer({ signal });
        return url;
      } catch (error) {
        if (sequence === startSequence && !signal.aborted) {
          callbacks.onState("error");
          unsubscribeRuntimeEvents?.();
          unsubscribeRuntimeEvents = null;
        }
        throw error;
      }
    });

  runtimeQueue = task.catch(() => undefined);
  return task;
}

export function stopProjectPreview(): void {
  startSequence += 1;
  runtimeAbortController?.abort();
  runtimeAbortController = null;
  adapter.stopProcess();
  unsubscribeRuntimeEvents?.();
  unsubscribeRuntimeEvents = null;
}

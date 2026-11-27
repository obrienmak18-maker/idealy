export type RuntimeFailurePhase = "startup" | "typecheck" | "runtime";

export interface RuntimeFailureSignal {
  digest: string;
  lines: string[];
  phase: RuntimeFailurePhase;
  summary: string;
}

const NOISE_LINE_PATTERNS = [
  /download the react devtools/i,
  /\[vite\]\s*(?:connecting|connected|hmr update|page reload)/i,
  /vite\s+v\d+\.\d+/i,
  /ready in \d+/i,
];

const ERROR_LINE_PATTERNS = [
  /\(\d+,\d+\):\s*error\s+TS\d+/i,
  /\berror\s+TS\d+:/i,
  /failed to resolve import/i,
  /cannot find module/i,
  /module not found/i,
  /syntaxerror/i,
  /referenceerror/i,
  /typeerror/i,
  /\[plugin:vite/i,
  /internal server error/i,
  /err_module_not_found/i,
  /npm error|npm err!|eresolve/i,
  /transform failed|build failed/i,
  /unhandledrejection|unhandled rejection|uncaught error/i,
  /\belifecycle\b/i,
];

function stripAnsiAndReturns(raw: string): string {
  return raw
    .replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, "")
    .replace(/\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)/g, "")
    .replace(/[^\n]*\r(?!\n)/g, "");
}

export function extractRuntimeDiagnosticLines(raw: string): string[] {
  const cleaned = stripAnsiAndReturns(raw);
  const lines: string[] = [];
  const seen = new Set<string>();

  for (const rawLine of cleaned.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (NOISE_LINE_PATTERNS.some((pattern) => pattern.test(line))) continue;
    if (!ERROR_LINE_PATTERNS.some((pattern) => pattern.test(line))) continue;

    const compact = line.slice(0, 260);
    if (seen.has(compact)) continue;
    seen.add(compact);
    lines.push(compact);
    if (lines.length >= 6) break;
  }

  return lines;
}

export function buildRuntimeFailureSignal(
  phase: RuntimeFailurePhase,
  rawOutputs: readonly string[]
): RuntimeFailureSignal | null {
  const combined = rawOutputs.filter(Boolean).join("\n").trim();
  if (!combined) return null;

  let lines = extractRuntimeDiagnosticLines(combined);
  if (lines.length === 0) {
    const fallbackLines = stripAnsiAndReturns(combined)
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(
        (line) =>
          line.length > 0 &&
          !NOISE_LINE_PATTERNS.some((pattern) => pattern.test(line))
      );
    const tail = fallbackLines.slice(-3);
    if (tail.length === 0) return null;
    lines = tail.map((line) => line.slice(0, 260));
  }

  const summary = lines.join("\n").slice(0, 1400);
  const normalized = summary.toLowerCase().replace(/\s+/g, " ").slice(0, 320);

  return {
    digest: `${phase}:${normalized}`,
    lines,
    phase,
    summary,
  };
}

export function buildAutoRepairPrompt(
  signal: RuntimeFailureSignal,
  attempt: number,
  maxAttempts: number
): string {
  const phaseLabel =
    signal.phase === "typecheck"
      ? "TypeScript verification (`tsc --noEmit`)"
      : signal.phase === "runtime"
        ? "browser runtime preview"
        : "project install/dev server startup";

  return [
    `[Auto-verification ${attempt}/${maxAttempts}] The generated application failed ${phaseLabel} with the error(s) below:`,
    "```text",
    signal.summary,
    "```",
    "Repair ONLY the broken file(s) using targeted edits (`editDocument` or `updateDocument`). Preserve all existing UI design, visual theme, and working files.",
  ].join("\n");
}

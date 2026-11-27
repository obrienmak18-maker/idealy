import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const runtimeCode = await readFile(
  new URL("../lib/idealy/runtime/e2b.ts", import.meta.url),
  "utf8"
);
const toolCode = await readFile(
  new URL("../lib/ai/tools/execute-sandbox.ts", import.meta.url),
  "utf8"
);
const routeCode = await readFile(
  new URL("../app/(chat)/api/chat/route.ts", import.meta.url),
  "utf8"
);
const promptsCode = await readFile(
  new URL("../lib/ai/prompts.ts", import.meta.url),
  "utf8"
);

// 1. Boundary & Safety
assert.match(
  runtimeCode,
  /import "server-only"/,
  "E2B runtime must remain strictly server-only."
);
assert.match(
  runtimeCode,
  /sbx\.kill\(\)/,
  "E2B runtime must unconditionally terminate ephemeral sandboxes to prevent compute leaks."
);
assert.match(
  runtimeCode,
  /finally[\s\S]*?kill\(\)/,
  "E2B runtime must kill sandboxes inside a finally block."
);
assert.match(
  runtimeCode,
  /Math\.min\([\s\S]*?60_000\)/,
  "E2B execution timeout must be bounded by a strict hard ceiling."
);

// 2. Tool & Routing
assert.match(
  toolCode,
  /executeSandbox/,
  "executeSandbox AI tool must be defined."
);
assert.match(
  routeCode,
  /import \{ executeSandbox \} from "@\/lib\/ai\/tools\/execute-sandbox"/,
  "Chat route must import executeSandbox."
);
assert.match(
  routeCode,
  /"executeSandbox"/,
  "Chat route must include executeSandbox in activeTools."
);
assert.match(
  routeCode,
  /executeSandbox: executeSandbox\(\)/,
  "Chat route must register executeSandbox in tools mapping."
);

// 3. System Prompt Documentation
assert.match(
  promptsCode,
  /executeSandbox/,
  "artifactsPrompt must document executeSandbox for AI models."
);

// 4. Honest multi-stack build verification
assert.match(runtimeCode, /kind: "php"/, "E2B build detection must recognize PHP projects.");
assert.match(runtimeCode, /kind: "ruby"/, "E2B build detection must recognize Ruby projects.");
assert.match(runtimeCode, /E2B_PHP_TEMPLATE/, "PHP verification must accept a configured PHP template.");
assert.match(runtimeCode, /E2B_RUBY_TEMPLATE/, "Ruby verification must accept a configured Ruby template.");
assert.match(runtimeCode, /E2B_PROJECT_TEMPLATE/, "Mixed projects must be able to use a project template.");
assert.match(runtimeCode, /php --version/, "PHP tooling must be probed before verification.");
assert.match(runtimeCode, /composer --version/, "Composer tooling must be probed before dependency verification.");
assert.match(runtimeCode, /composer validate --no-check-publish/, "Composer manifests must be validated.");
assert.match(runtimeCode, /composer install .*--no-scripts --no-plugins/, "Composer dependencies must install without project hooks/plugins.");
assert.match(runtimeCode, /php -l/, "PHP sources must receive syntax validation.");
assert.match(runtimeCode, /php artisan --version/, "Laravel applications must receive an Artisan boot probe.");
assert.match(runtimeCode, /ruby --version/, "Ruby tooling must be probed before verification.");
assert.match(runtimeCode, /bundle --version/, "Bundler tooling must be probed before dependency verification.");
assert.match(runtimeCode, /bundle install --jobs 4 --retry 2/, "Bundler must install missing locked dependencies.");
assert.match(runtimeCode, /ruby -c/, "Ruby sources must receive syntax validation.");
assert.match(runtimeCode, /rails runner 'puts Rails\.version'/, "Rails applications must receive an application boot probe.");
assert.match(runtimeCode, /result\("unsupported"/, "Missing worker tools must never be reported as successful builds.");

console.log("Idealy E2B sandbox and multi-stack runtime contract passed.");

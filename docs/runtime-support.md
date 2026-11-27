# Project stacks, previews, and build checks

Idealy generates the native project files for the stack selected in the approved plan. Frontend, backend, database, package manager, and supporting languages are planned independently, so a web app can combine (for example) Nuxt/Vue with Django, Next.js with Laravel, or React with a Rails API. Python scripts and Rust components can be added where they solve a specific problem without replacing the application's main stack.

Supported generation choices include React/Vite, Next.js, Vue/Nuxt, Svelte/SvelteKit, Astro, Remix/React Router, TanStack Start, Angular, and plain HTML/CSS/JavaScript for web projects. Backend files can use Node.js, Python (Django, FastAPI, Flask), PHP/Laravel, Ruby on Rails, Rust, Go, Java, or another explicitly approved stack. A model can write complete project trees in these stacks; generation alone does not mean that a local build tool or persistent preview exists for every language.

## Browser preview

The interactive browser preview uses WebContainers for Node.js web projects with a root `package.json` and a `dev` or `start` script. The current adapter supports npm, pnpm, and Yarn Classic (v1). Vite, Next.js, Nuxt, Vue, Svelte/SvelteKit, Astro, Remix, and other Node-based frameworks can run when their scripts and dependencies are compatible with that browser runtime. Plain static sites use the static preview path.

Bun, Python, Rust, Go, Java, native applications, and projects requiring a system service do not become WebContainer projects merely because they contain browser UI.

## Isolated build verification

The server build verifier detects these project manifests:

| Runtime | Manifest | Verification |
| --- | --- | --- |
| Node.js | `package.json` | Install with npm, pnpm, Yarn, or Bun; run `scripts.build` |
| Python | `pyproject.toml`, `requirements.txt`, or `setup.py` | Install declared dependencies when available; run `compileall` |
| Rust | `Cargo.toml` | `cargo check`, locked when `Cargo.lock` is present |
| Go | `go.mod` | `go build ./...` |
| Java | `pom.xml`, `build.gradle`, or `build.gradle.kts` | Maven package or Gradle build, with tests skipped |
| Static web | `index.html` without another recognized manifest | Validate the entry point; no compiler is run |

PHP/Laravel and Ruby/Rails source can be generated as real projects, but the isolated verifier currently has no PHP or Ruby target. Their build checks and interactive server previews must not be reported as available until matching worker templates and runners are configured.

The E2B API key must be configured on the server. Language-specific E2B templates can be selected with `E2B_NODE_TEMPLATE`, `E2B_PYTHON_TEMPLATE`, `E2B_RUST_TEMPLATE`, `E2B_GO_TEMPLATE`, or `E2B_JAVA_TEMPLATE`. `E2B_PROJECT_TEMPLATE` can select a prebuilt template for a mixed-runtime workspace. If the selected worker does not contain the required toolchain, the verifier reports `unsupported` instead of claiming a successful build.

## Preview versus compile

Build verification is a short-lived isolated job. It does not provide a persistent terminal or an interactive application URL. The interactive preview remains the browser WebContainer path for compatible Node.js web projects. Python, Rust, Go, and Java projects can be generated and compile-checked when their E2B toolchain is configured; PHP and Ruby builds need a verifier extension. A persistent cloud preview for non-Node runtimes is a separate capability and is not reported as available by this build verifier.

## Design systems and skills

Mission orchestration loads the reviewed first-party Idealy UI, integration, and quality skills according to the approved brief, agent role, and selected framework. Generated projects record design foundations in `.idealy/design-system.md` using primitive, semantic, and component token layers. External local Codex skills are not automatically copied into a generated project or executed by the server runtime.

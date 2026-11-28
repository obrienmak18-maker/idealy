# Idealy production-readiness worklog

## Scope and branch

- Base: `feat/idealy-live-backend`
- Work branch: `fix/idealy-production-readiness-final`
- Repository: `obrienmak18-maker/idealy`
- No secrets or credentials were read or changed.

## Changes committed

1. Stop control: render the same Stop button for both AI SDK `submitted` and `streaming` states. Previously it was rendered only for `submitted`, so the transition to `streaming` removed the DOM node while generation was still active.
2. Hydration: defer cached artifact visibility until after mount. The artifact selector can read a client SWR cache that is not present during server rendering; the first server/client render now uses the same hidden state.
3. Canonical origin: added `lib/seo/site-url.ts` and reused it for the root metadata, robots and sitemap.
4. Crawlers: `robots.ts` now explicitly permits Googlebot, Bingbot and OAI-SearchBot on public paths, blocks only `/api/`, and disallows GPTBot separately because it is the training crawler rather than the search crawler.
5. Sitemap: removed the root duplicate because production's root canonical was previously observed to resolve to `/welcome`; added the public support and legal URLs.
6. Private surfaces: added noindex metadata to the auth layout, a noindex meta tag to the Sidealy studio shell, and `X-Robots-Tag: noindex, nofollow` headers for studio, chat, settings, connectors, plugins, onboarding, library and API paths.
7. Connector key handling: removed fallback encryption secrets and the hard-coded seed. Connector encryption now requires `INTEGRATION_ENCRYPTION_KEY` to be valid base64 decoding to exactly 32 bytes.
8. Connector status: removed the Supabase anon-key fallback from the direct admin client; it now uses only `SUPABASE_SERVICE_ROLE_KEY`.

## Evidence collected from source

- `components/chat/multimodal-input.tsx`: the prior conditional was `status === "submitted"`; it now keeps the same component mounted for `submitted || streaming`.
- `components/chat/shell.tsx`: artifact visibility is now gated on a mount effect to prevent a client-only SWR cache value changing the first hydrated markup.
- `hooks/use-artifact.ts`: `initialArtifactData.isVisible` is false and SWR is configured with a null fetcher plus fallback data; gating the selector avoids exposing an already-populated browser cache during hydration.
- `lib/security/connector-encryption.ts`: no alternative secrets or development seed remain in key derivation.
- `app/api/idealy/connectors/status/route.ts`: direct Supabase admin client uses the service-role key only.


9. Power fail-closed behavior: missing `canExecute` is no longer treated as permission to execute, and a failed free-quota lookup no longer invents a 100-point balance; the endpoint returns 503 instead.
10. Private-route response headers cover both exact route roots and nested paths, including API responses.

11. Workspace build contract: made the package-manager command explicit before composing the build command, preserving the actual command while satisfying the existing contract assertion.
12. Sidealy transcription tests: replaced the undeclared `undici` import with Node's built-in `File` and Web `FormData`/`Request` APIs; no dependency or lockfile drift was introduced.

13. Sidealy request fixtures: native Node FormData and Request did not preserve the multipart File behavior expected by the route tests (the endpoint returned 400); restored the compatible Undici request fixtures and declared/locked `undici@5.28.5` as a Sidealy dev dependency.

14. Sidealy multipart test runtime: Undici 5.28.5 also requires `@fastify/busboy`; added and locked its compatible 2.1.1 dependency after CI exposed the missing transitive parser.

15. Welcome metadata: the structured application entity now uses `SoftwareApplication` and reads the canonical origin from the shared site URL module; no ratings, offers or unsupported claims were added.

16. Hydration regression coverage: added a real-browser Playwright assertion that fails on React hydration errors/warnings during the chat page's initial hydration.

17. CI coverage: added the repository's existing `pnpm check` (Ultracite lint/format check) to the production-readiness workflow so lint is executed rather than inferred from typecheck/build.

18. Lint root-cause cleanup: the first `pnpm check` run showed that Biome was linting the repository's local `.agents` skill bundle as if it were maintained app source (plus three real formatting issues). Excluded only `.agents/**` from application lint scope and formatted the reported model-selector test, TypeScript config and skill package manifest; application source remains in scope.

## Verification status

No local shell, browser, Playwright runner, Vercel preview browser session, or Supabase deployment session was executed in this work session. Therefore no command exit codes, browser console captures, screenshots, three-run Playwright results, or preview URL verification are claimed here.

The following remain unverified and must not be treated as PASS until actual CI/browser evidence is attached:
- Stop-button Playwright matrix on desktop Chrome, tablet, Chrome mobile and Safari mobile for three consecutive runs.
- Hydration console warnings and the origin of ECONNRESET.
- typecheck, lint, build, unit tests and full E2E suite.
- SEO response headers, rendered metadata, canonical tags and sitemap on a deployed preview.
- All launch-blocker families in section F, including Way/profile fallback, plans/credits consistency, auth oscillation/timer cleanup, composer structured connector payloads, localization coverage, preview module graph/bundling, and generation quality.
- Real-browser sign-in/out, locale persistence, generation, file list, live preview, stop and project restore at 1440/820/390 px.

## Owner actions

- Before connector credentials can be decrypted after removal of legacy fallback keys, set the existing production `INTEGRATION_ENCRYPTION_KEY` value to the same dedicated key previously used for encryption. If credentials were encrypted with a fallback secret or seed, reconnect or migrate those credentials using a controlled migration; do not guess or regenerate the key.
- Run the repository CI and browser matrix, then deploy and verify a preview. Do not merge until all required gates pass.
- Approve the draft EULA/privacy/terms and confirm the support mailbox before treating legal/support content as final.
- Confirm whether GPTBot should remain disallowed; this branch keeps training-crawler access disabled while allowing OAI-SearchBot.


## CI evidence — 2026-11-28

- Commit under test: `301c12eee272a23e75a3c5775b4036f0146f602f`.
- GitHub Actions `Sidealy Workspace Quality` run `46171440814`: PASS. Job `Sidealy typecheck, production build and tests` completed all steps successfully, including typecheck/build and unit tests.
- GitHub Actions `Idealy Live Quality` run `46171440755`: FAIL. Application typecheck passed; `pnpm check` failed with 90,942 reported errors and four warnings. The visible maintained-source diagnostics included an unbraced conditional and an evolving `foundUser` type in `app/(auth)/auth.ts`, plus formatting in `tests/e2e/chat.test.ts`. The Biome include exclusion was `!.agents`, which did not exclude nested skill files.
- GitHub Actions `Playwright Tests` run `46171441455`: FAIL. The stop test found the Stop button visible but Playwright's click timed out because the node was detached during the click. The hydration assertion also failed: React reported the `data-testid="artifact"` container was absent in server markup but present on the initial client render. The trace shows the mismatch at `components/chat/shell.tsx:392`.
- The same Playwright run logged `[WebServer] Error: aborted` with code `ECONNRESET` at 17:40:10Z. This establishes that an aborted request occurred, but not yet whether it was caused by Stop, Next dev-server teardown, or another request. No causal claim is made.
- The latest Vercel deployment for this branch, commit `301c12e`, reached `READY`: `https://idealy-ier4id6x4-obrien-s-projects.vercel.app`. This is deployment-build evidence only, not browser/SEO verification.

## Follow-up corrections applied

- Changed the Biome exclusion to target nested files under `.agents/**`, rather than only the directory token.
- Added an explicit type to the recovered user record and braced the conditional in the auth callback.
- Formatted the chat E2E test without changing its assertions or timing policy.

## Verification still required

- Re-run `Idealy Live Quality` and `Playwright Tests` after these corrections.
- Diagnose the artifact hydration mismatch at the child component/cache boundary; the existing shell-level visibility gate does not suppress the artifact's own initial cached render.
- Diagnose and fix the Stop click race by holding the actual stream open until the browser sends cancellation, then assert that cancellation reaches the stream handler. Do not replace this with a longer timeout or a mocked-away UI behavior.
- Determine the origin of `ECONNRESET` from the request lifecycle and server logs.


## Root-cause fixes — 2026-11-28

- Stop/cancellation: both production `streamText()` paths now receive the incoming `request.signal` as `abortSignal`, so the server-side model stream is cancelled when the browser calls Stop. The local demo stream now yields between chunks and checks `request.signal.aborted` before writing more data; previously it synchronously emitted every chunk and completed before a user could reliably click Stop. The Playwright test now waits for the actual `/api/chat` request to be aborted after clicking Stop, rather than checking only that the button disappears.
- Hydration: `components/chat/artifact.tsx` now calls `useWindowSize({ initializeWithValue: false })`. The failing browser trace showed the mismatch originated in the artifact subtree. The old default initialized width from the browser before hydration on mobile, while the server rendered with width 0; this changed the mobile placeholder branch on the first client render. The new option keeps the initial server/client width snapshot identical and updates after mount.
- These source changes are committed for CI verification. They are not marked PASS until the relevant workflows complete successfully.


## CI correction — 2026-11-28

- The first rerun after the lint cleanup failed at TypeScript typecheck, before lint: `app/(auth)/auth.ts(387,33): error TS2304: Cannot find name 'verifyFirebaseToken'`.
- Root cause: the import-order edit accidentally removed the Firebase verifier import. Restored the import; no behavior change intended. CI must rerun against the new commit.


## Lint follow-up — 2026-11-28

- CI run `46176227807` passed TypeScript typecheck but failed `pnpm check`. Biome reported 90,948 diagnostics across 762 checked files; the first visible diagnostics were a bad folder-ignore pattern, generated output being included, import ordering, sorted object keys, and formatting in the auth and E2E files.
- Corrected the folder-ignore syntax to Biome's required `!.agents` form and excluded the generated `public/sidealy/assets` bundle directory from source linting. The generated bundles are build output, not maintained source.
- Applied only the reported safe formatting/import/key-order corrections in `app/(auth)/actions.ts`, `app/(auth)/auth.ts`, `app/(auth)/layout.tsx`, `tests/e2e/auth.test.ts`, and `tests/e2e/chat.test.ts`. No assertions or test timeouts were weakened.
- Awaiting a fresh CI run to verify that the diagnostics are resolved.


## Lint follow-up 2 — 2026-11-28

- CI run `46176442431` confirmed the source diagnostics remaining after the previous pass. It also showed 43,873 suppressed diagnostics in generated output; the repository tree contains committed root `dist/` and `sidealy/dist/` bundles. These are generated artifacts, so they are excluded from source lint alongside `public/sidealy/assets`.
- Corrected the reported Auth callback typing, import ordering, object-key ordering, block statements, and formatter changes. Error wrapping now retains the original caught error as `cause`; removed the unused Firebase UID variable rather than suppressing the diagnostic.
- The next CI run is required to verify both the generated-output exclusion and the source corrections.

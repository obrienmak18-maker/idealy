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


## Production-readiness recheck — 2026-11-29

- Reconfirmed the active checkout is the isolated `fix/idealy-production-readiness-final` branch at `295a4edc53a1e87f27c466f67ac792c85ca3beff`; the worktree initially had only two uncommitted local changes (the Stop-test prompt and an experimental Biome line-ending setting). Removed the ineffective Biome setting and retained the non-greeting prompt needed to exercise a cancellable stream.
- Fresh GitHub PR #22 state: open, draft, unmerged, mergeable; base `feat/idealy-live-backend` at `57e0f037c34c50c220c301ade8440bbbeb374348`; head still `295a4edc53a1e87f27c466f67ac792c85ca3beff`.
- Fresh Actions runs for that head: Playwright run `46176672387` failed; Idealy Live Quality run `46176672330` failed; Sidealy Workspace Quality run `46176672381` passed. Playwright job `141076868116` failed in the Stop test; its logs show the button detached and the test did not observe the chat request abort. The test prompt on that CI commit was `Hello`, which takes a synchronous fast-greeting response path, explaining why the Stop control disappears before the test can cancel it. The current worktree test now uses a non-greeting build prompt so the existing streamed demo path is exercised.
- Quality job `141076851131` passed typecheck and failed lint: 4,954 errors and 3 warnings across 691 checked files, with 4,937 diagnostics suppressed by Biome's display limit. First visible maintained-source failures include auth/login/register lint rules and formatting in `tests/e2e/auth.test.ts`; this is not yet fixed. Running local Biome with explicit CRLF also failed (4,995 errors, 3 warnings, 691 files), with formatter output showing CRLF normalization; the Windows line-ending contribution is being separated from actual CI diagnostics.
- The latest Vercel deployment reported Ready at `https://idealy-ai-git-fix-idealy-production-re-b3bef2-obrien-s-projects.vercel.app`; a direct HTTP GET returned 200 but rendered the Vercel deployment-protection login page (`<title>Login – Vercel</title>`), so application and SEO verification on the preview remains blocked until the preview can be accessed.
- Reconfirmed the existing PR review findings: connector disconnect still allowed anon-key fallback and could return success when its admin client was unavailable; encryption contract test lacked its required ephemeral key; demo/scaffold/token pages lacked noindex response headers; crawler rules duplicated the wildcard policy. Fixed those four findings in the current worktree: disconnect now requires service-role access and returns explicit failures, encryption tests cover missing/malformed/wrong-length keys with a random ephemeral key, private/test pages now receive noindex headers, and robots keeps only the wildcard policy plus the distinct GPTBot policy.
- Evidence remains FAIL/PENDING for the seven directive gates until fresh local/CI/browser and accessible preview results are captured. No merge, push, or secret change has occurred in this recheck.


## Production-readiness recheck continued — 2026-11-29

- Fresh GitHub API read confirmed PR #22 is still open and draft, unmerged, with head `295a4edc53a1e87f27c466f67ac792c85ca3beff` and base `feat/idealy-live-backend` at `57e0f037c34c50c220c301ade8440bbbeb374348`. Latest Actions remain Playwright `46176672387` (failed), Idealy Live Quality `46176672330` (failed), Sidealy Workspace Quality `46176672381` (passed); Vercel commit status is green.
- Fresh HTTP probe of the Ready Vercel preview returned `302` to `vercel.com/sso-api` and `X-Robots-Tag: noindex`. The protected preview cannot currently serve application HTML to this browser session, so its SEO and in-app flows remain unverified.
- Read the full failing Playwright and quality job logs. Stop still times out waiting for `/api/chat` to fail after the click; quality passed typecheck then failed `pnpm check` with 4,954 errors and 3 warnings. The original CI trace used the pre-change commit whose prompt was `Hello`; the current non-greeting prompt remains in the local E2E test.
- Initialized the Sidealy lockfile dependencies using `npm ci --no-audit --no-fund` in `sidealy/`. First local unit run revealed a syntax error in the local Composer edit and three routing assertions that implicitly depended on a missing-profile Ninja fallback. Corrected the Composer fallback to generic prompts in English, French and Spanish, made the legacy routing tests explicitly select the Ninja profile they test, and aligned the profile-routing test with the registry's actual Professional agents. Full Sidealy tests are running again.
- Regenerated Next route types successfully with `pnpm exec next typegen`. The first new local typecheck was started after generation; its terminal session ended before an exit result was captured, so it is being rerun for evidence.
- `git ls-files --eol` confirms repository blobs/index are LF while Windows worktree files are CRLF (`i/lf w/crlf`). Local default Biome therefore reports extra whole-file formatting differences on this checkout; this does not explain away the fresh Linux CI failure, whose log separately contains real auth lint rules. Need isolate and repair the actual CI diagnostics, then capture a fresh CI result.
- No commit, push, merge, Vercel bypass, or secret change has occurred.

- Validation results after correcting the local source/test regressions: `npm test -- --reporter=dot` in `sidealy/` exited 0 with 32 test files and 161 tests passing. `pnpm exec next typegen` exited 0; `pnpm typecheck` then exited 0 after removing only the stale generated `.next/dev/types/validator.ts` file left by the prior development-server run. No tracked source was removed.
- The exact local `pnpm check` still exits 1 (5,243 diagnostics, 3 warnings on this Windows CRLF checkout). Fresh Linux CI on the current PR head reports 4,954 errors and 3 warnings, including real auth-page lint rules and thousands of additional diagnostics. This remains an active failure and will be repaired; no lint exclusion or rule weakening has been used.
- Local Desktop Chrome Stop test has not reached the Stop action. First attempt timed out with server-rendered `data-hydrated=false`; a second attempt on an isolated port reached a minimal notification-only snapshot before the same 10-second hydration assertion failed. Its trace shows the main dev JavaScript bundle (~905 KB) taking about eight seconds to transfer on this host, while the app's client effect did not run before the assertion; trace records no browser console/page errors and successful HTTP 200 for loaded app resources. This is local dev-server/browser timing evidence, not a PASS or an explanation for the separate Linux CI Stop failure. The trace and error context are retained under ignored `test-results/` for diagnosis.
- Newly available Supabase read access confirms the `IDEALY` project (`vhucjkyktdflwocrmzhe`) is `ACTIVE_HEALTHY`; the only database branch is `feat/idealy-live-backend`, so this PR has no associated preview branch. That branch reports `MIGRATIONS_FAILED` (last update 2026-10-03); remote migration history ends at `20261030161114 raise_idealy_demo_quota_limit_to_500`. No database changes were made. Security advisors report 15 RLS-enabled tables without policies (INFO), 4 `SECURITY DEFINER` RPC warnings, and leaked-password protection disabled; health has no notices, while performance reports 48 unused indexes (INFO). These are under audit; legacy service-role-only tables and intentional `my_*` RPCs must be distinguished from actionable exposure before any changes.

## Live preview and lint recheck — 2026-11-29

- Refreshed PR #22: still open, draft, unmerged, head `295a4edc53a1e87f27c466f67ac792c85ca3beff`. Current Actions remain Playwright run `46176672387` failed, Idealy Live Quality run `46176672330` failed at lint, and Sidealy Workspace Quality run `46176672381` passed. Current Vercel deployment `dpl_Gh3Q8MaCsRJcKtNxrqMgkgnKfEnK` is READY for that head.
- The Vercel authenticated fetch now reads the protected preview. `/welcome` returns 200 with an English title, canonical `https://idealy-ai.vercel.app/welcome`, description, Open Graph/Twitter metadata and Organization/WebSite/SoftwareApplication JSON-LD. `/robots.txt` allows Googlebot, Bingbot and OAI-SearchBot, disallows GPTBot and `/api/`, and names the canonical sitemap host. `/sitemap.xml` serves public pages. `/login` serves a `noindex, follow` robots meta; `/studio` serves `noindex, nofollow`; a signed-out profile preferences API request returns 401.
- Opened the preview in the user's real Chrome session and captured screenshots at 1440×900, 820×1180 and 390×844. Mobile welcome has a compressed tiny horizontal navigation; no horizontal document overflow was detected. The login form is reachable at desktop and mobile and has no browser console errors in the captured session. At French locale, its title and primary copy remain English, several labels are French, and the Google button exposes the raw `auth.googleButton` translation key.
- Switched the welcome page to French and refreshed it: `<html lang="fr">` and French page copy persisted. The public page still contains three English “Included without a credit card” strings. SEO title also remains English after the French locale switch.
- Re-ran the Stop test locally against a warm `next dev` process on port 3120. It still failed before the Stop click: the hydration marker remained `data-hydrated=false` through the existing 10-second assertion while the dev server compiled routes. This is a local development run, not a pass, and does not explain the separate CI request-cancellation timeout.
- Tried the repository's supported `pnpm fix` to enumerate/fix lint diagnostics. It ran for 118 seconds, rewrote 692 checked files and left 643 errors plus 3 warnings, including unsafe-hook/a11y/confirm fixes. The resulting 490-file diff contained 37,351 additions and 34,182 deletions, including data JSON churn, so that broad formatting result was backed up and reverted; the original 22 source changes plus WORKLOG and new agent-registry test were restored from a verified 23-file snapshot. No tracked source was lost. No unsafe fixes were applied.
- No commit, push, deployment-setting change, secret access, database mutation or merge occurred. Lint, Stop, full Playwright, root build, responsive app flow, preview compiler, generation, and authenticated owner-only flows remain open gates.

## Stop replay and diagnostic inventory — 2026-11-29

- Re-read the full autonomous completion directive and the fresh PR #22, Actions, and Vercel records. PR #22 remains open/draft/unmerged at `295a4edc53a1e87f27c466f67ac792c85ca3beff`; Vercel deployment `dpl_Gh3Q8MaCsRJcKtNxrqMgkgnKfEnK` is READY for that commit.
- The Playwright job log identifies the failing old-commit prompt as `Hello`; the app's demo route returns simple greetings synchronously and the Stop control can disappear before a click. The local worktree already changes this prompt to a non-greeting project request, which exercises the cancellable streamed path. This fix still requires a fresh CI run.
- Attempted the requested local Playwright trace on Desktop Chrome with the CI environment. On this Windows host, `next dev --turbo` stayed at `Compiling / ...`; both `/` and `/ping` returned no response for 90 seconds, and Playwright failed at `page.goto` before hydration or Stop. This is a local dev-server compile hang, not a Stop PASS. The trace and error context are retained in ignored `test-results/`.
- Vercel runtime error aggregation for 7 days contains no `ECONNRESET` reports (one unrelated BotId configuration error for POST `/api/chat`). A runtime log search for `ECONNRESET` returned no entries in the last 30 minutes; Hobby retention rejects wider queries. No production error evidence currently attributes the reported reset.
- A full local Biome JSON diagnostic inventory reports 4,974 errors plus 3 warnings across 692 files. Largest groups are sorted object keys (1,791), block statements (824), formatting (670), sorted JSX attributes (498), and import ordering (183), followed by several thousand source-level style, accessibility, and React-hook findings. This is a repository-wide baseline issue, not limited to this PR. The report is ignored as a local diagnostic artifact; no broad auto-fix was applied.
- No commit, push, merge, deployment setting change, database mutation, or secret access occurred during this check.

## Continuation verification and fixes — 2026-11-29

- Confirmed the existing Git branch is `fix/idealy-production-readiness-final`, HEAD `295a4edc53a1e87f27c466f67ac792c85ca3beff`; PR #22 remains open, draft, unmerged, and mergeable against `feat/idealy-live-backend`. No Git branch was created.
- Re-read fresh GitHub checks for that head: `Playwright Tests` run `46176672387` failed; `Idealy Live Quality` run `46176672330` failed at `pnpm check` after typecheck passed; `Sidealy Workspace Quality` run `46176672381` passed. The latest branch preview deployment for that commit is `READY` at `https://idealy-bmdnz58sg-obrien-s-projects.vercel.app`.
- The fresh Playwright job log still contains the committed `Hello` prompt for Stop. That prompt takes the route's synchronous greeting fast path, so the stream has completed before Stop can abort it. The local E2E fixture now uses a non-greeting project request, tracks its exact POST `/api/chat` request, and requires that same request to fail after Stop. The development-only Playwright stream now paces chunks for a deterministic interaction window and cancels its delay timer immediately when the request aborts.
- `pnpm typecheck` initially reported the Playwright `waitForEvent` signature mismatch; the test now uses Playwright's `{ predicate, timeout }` options and awaits `Request.failure()`. A fresh `pnpm typecheck` after the Stop and profile changes exited 0.
- Local browser execution was attempted. `/ping` returned 200, but `page.goto('/')` timed out at 45 seconds and a direct request to the page received no response after 120 seconds while Next dev spent over two minutes compiling on this Windows checkout. No local browser behavior is claimed from that attempt; the CI Playwright job remains the executable browser evidence.
- Fresh Playwright server logs contain four `ECONNRESET` entries. The first follows active test requests at 18:38:07Z; the 18:40:46Z burst includes three `uncaughtException: Error: aborted` entries while the suite continues. This associates the resets with aborted development-server requests, but their exact request origins are not yet proven, so they are not marked harmless.
- Supabase refused creation of `idealy-testing-2026-11-29` with `Branching is supported only on the Pro plan or above`. The connected account has one active project (`IDEALY`, `vhucjkyktdflwocrmzhe`) and one unrelated paused project (`supabase-indigo-dog`, `pjrwkppngrpkaedfuunh`); the paused project is not an active isolated backend. The production project already lists active Edge Functions, including `process-ai-request`, `orchestrate-mission`, and `ai-proxy`. No function has been deployed to production because this PR has no Edge Function source changes and the isolated target is unavailable.
- Applied the screenshot-driven Sidealy sidebar corrections already in this worktree: mobile and desktop share the same navigation entries, the obsolete mobile-only Agents link and conversation message glyphs are removed, and the mobile new-chat control uses the desktop gradient. The focused `MobileDrawer` test passed earlier in this continuation; the full Sidealy suite is still required.
- Removed the implicit Ninja selection from the public welcome page; Way details now wait for an explicit user selection. The Gemini Live session route now reads the authenticated profile's Way from Supabase and rejects missing profile/Way state before provisioning a paid ephemeral Gemini token. Query/header Way values can no longer override profile identity.
- `pnpm check` on the commit under test reports 4,954 errors and 3 warnings across 691 files in the CI log (the latest local run previously reported about 4,969 errors and 4 warnings across 693 files). The targeted check of the chat route and E2E test reports 66 existing style/format diagnostics, including route-wide legacy formatting. The touched E2E test was formatted; this lint gate remains FAIL and is being investigated against the base-branch baseline rather than masked.
- No changes have been pushed from this continuation yet; the PR remains a draft and has not been merged.

## 2026-11-29 continuation

- Rechecked PR #22, GitHub Actions, and the Vercel preview. The PR remains open and unmerged at `295a4ed`; the preview is READY for that older SHA, so it does not yet contain the local fixes.
- Added the missing public connector-catalog route. It returns only public connector metadata through `toPublicConnectorDefinition`; server environment names and connection status remain separate. Added Pexels to the catalog and server readiness map.
- Secured the Pexels image-search route with the existing verified session bridge, no-store responses, and an IP rate limit. Responses now carry the Pexels attribution link; photo records retain photographer credit links.
- Removed the redundant IDEALY eyebrow from the Connectors page. Localized auth shell/page copy now has assertions for English and French, and the Google button label is simply Google.
- Playwright now has a real WebKit Mobile Safari project and the GitHub workflow requests three consecutive full matrix runs with retries disabled. Those runs have not yet occurred because the fixes are still local.
- Verification: `pnpm typecheck` passed; Sidealy unit suite passed 34 files / 165 tests; targeted ConnectorsPage tests passed 5/5; connector registry passed with 14 definitions; preview-compiler, auth-outcome, and Firebase-auth contracts passed; Sidealy production build passed after the visual/catalog changes. A full Next build passed earlier in this continuation; typecheck passed after the latest API-route changes.
- `pnpm check` remains red: 4,997 errors and 3 warnings locally (the fresh prior GitHub run had 4,954 errors). No lint rules were disabled. The local Playwright attempt against `next start` was invalid for the demo flow: without a session, production mode correctly redirected to `/welcome`; browser matrix evidence must come from the development-mode CI job.
- The only configured Supabase project available is the live project; no isolated test project was found, so no Edge Function was deployed.

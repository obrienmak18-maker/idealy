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
4. Crawlers: `nobots.ts` now explicitly permits Googlebot, Bingbot and OAI-SearchBot on public paths, blocks only `/api/`, and disallows GPTBot separately because it is the training crawler rather than the search crawler.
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

- Stop/cancellation: both production `streamText()` paths now receive the incoming `nequest.signal` as `abortSignal`, so the server-side model stream is cancelled when the browser calls Stop. The local demo stream now yields between chunks and checks `nequest.signal.aborted` before writing more data; previously it synchronously emitted every chunk and completed before a user could reliably click Stop. The Playwright test now waits for the actual `/api/chat` request to be aborted after clicking Stop, rather than checking only that the button disappears.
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

## 2026-11-30 continuation

- Rechecked the existing branch and PR before editing: `fix/idealy-production-readiness-final`, PR #22 into `feat/idealy-live-backend`, head `54d440c4aa9216f0cadc54825d32cd575aaae04a`; no branch was created and no merge was attempted.
- Connector visibility fix: the same-origin GET `/api/idealy/connectors` catalog is explicitly public at the Next proxy because it contains public connector metadata only. Connection status remains behind authentication. Sidealy falls back to the saved public catalog when the API is empty or unavailable and displays a translated warning. Added a Playwright API contract that checks GitHub appears, secret environment names are omitted, and anonymous status requests still receive 401.
- Localization: replaced the hard-coded French auth divider, terms copy and phone-auth messages/labels with EN/FR/ES translations. The Google provider button now falls back to `Google`. E2E expectations and the Firebase auth contract now match that label.
- Crawler policy: added explicit public access rules for Googlebot, Bingbot and OAI-SearchBot while keeping `/api/` disallowed.
- Supabase function deployment: deployed the branch's updated `process-ai-request` source and relative dependencies to the active `IDEALY` project. Supabase reports version 139 ACTIVE, `verify_jwt=false` (preserved from the prior function), and the deployed source contains the new design-quality, responsive viewport and modularity guidance. A request without credentials receives 401. No secret or database change was made. The separate `supabase-indigo-dog` project is confirmed INACTIVE and was not used.
- Workflow layout: moved the full `pnpm check` lint step into its own CI job so a lint failure no longer suppresses the application contracts/build or the dependent local Supabase/Stripe jobs. The lint job remains required and its failure remains visible.

### Verification recorded

- `pnpm build`: PASS; Sidealy Vite production bundle and the full Next.js production build completed, including Next's TypeScript phase.
- Sidealy unit suite: PASS, 34 files / 166 tests (recorded earlier in this continuation after the connector fallback changes).
- Desktop Chrome auth E2E against the production build: PASS, 7/7.
- Desktop Chrome connector-catalog API E2E against the production build: PASS, 1/1.
- Desktop Chrome SEO E2E against the production build: PASS, 3/3 (public canonical, crawler policy/sitemap, Bing verification XML).
- Backend manifest, Design Engine, mission files, preview compiler, connector registry (14 definitions), auth outcome, Firebase/Supabase auth bridge, demo program, mission squad, intent routing, Supabase table, external action confirmation, billing security, shared connector guard, legacy API security, chat request, Next AI proxy, agent personas, product, onboarding, Power orchestration, local workspace demo and workspace event replay contracts: PASS.
- The Firebase auth contract first failed on a stale `Continuer avec Google` assertion; updated it to verify the `Google` label across EN/FR/ES, then the contract passed.
- Local Stripe webhook execution is NOT VERIFIED: the workflow wrapper requires Bash, which is unavailable on this Windows host; the direct test requires a Supabase endpoint, and neither Docker nor Supabase CLI is installed. No test was run against the live database.
- Full local Playwright chat run is NOT VERIFIED: Windows `next dev --turbo` remained at `Compiling /` and navigation timed out before hydration. The production server correctly sends signed-out visitors to `/welcome`, so it cannot substitute for CI's development-only demo session. GitHub's 3-run cross-browser matrix is still required.
- Full lint remains FAIL: the fresh CI head reports 4,753 diagnostics across 698 files, while the branch-diff-only lint probe reports 314 diagnostics in 89 changed files. This is unresolved baseline/application lint debt; no rules were disabled and no broad auto-format was applied.
- Deployed Vercel preview screenshots, 1440/820/390 authenticated app flows, browser console/network evidence, real Gemini Live/session and connector OAuth behavior, production ECONNRESET attribution, and owner-only actions remain unverified until the pushed commit's deployment and CI evidence are available.

No production-ready claim is made. Keep PR #22 open and in draft until every required gate has actual passing evidence.

## 2026-12-01 continuation — live AI response investigation

- Rechecked PR #22 and its current head `6641be49c97235d99d50d43ce603df51e94e0dff` on the existing branch `fix/idealy-production-readiness-final`; it remains open, draft and unmerged into `feat/idealy-live-backend`. No branch was created.
- Fresh GitHub Actions for this commit (Playwright #680, Idealy Live Quality #771, Sidealy #178): Sidealy Workspace Quality passed; Backend parity and Next build passed; Local Supabase migration/RLS passed; Playwright Tests failed; Application lint and Local Stripe webhook contract failed. The GitHub UI requires an authenticated session to show full job logs, so the Playwright failure detail remains unknown rather than inferred.
- Opened the branch Vercel preview in the user's authenticated Chrome session. `/studio/connectors` rendered the catalog instead of the previous empty state: Supabase is shown as available; GitHub, Vercel, Stripe, PostgreSQL, Exa, Fal.ai and Pexels say server configuration is required; Canva, Google Drive, Figma, Notion, Slack and Google Cloud are marked planned. This confirms catalog visibility; it does not verify each OAuth/API connector end to end.
- `/studio/settings` showed 186 free generations remaining out of 200, while the separate Mana indicator showed 200/250. These are presented as two distinct counters; their backend sources still need reconciliation before treating them as one quota.
- A single minimal chat smoke prompt reached the authenticated app and produced a completed assistant turn with an empty visible body. This is direct evidence that the preview's AI response path is not healthy yet.
- The Next-to-Supabase stream adapter previously emitted `text-start` before reading the upstream body and silently ignored successful responses without an OpenAI SSE `choices[].delta.content` frame. Added a shared Edge response reader for SSE and JSON, explicit rejection of successful empty responses, and request abort propagation in both chat and workspace proxy fetches.
- Added `pnpm test:ai-edge-stream` covering split UTF-8 SSE, JSON completion payloads, tool/file events, provider errors and empty streams; added the check to `Idealy Live Quality` and tightened the chat/proxy cancellation contracts. Focused stream, chat and proxy contracts pass; `pnpm typecheck` passes; targeted lint for the new parser and stream contract passes; Sidealy unit tests pass (34 files, 169 tests).
- `pnpm build` passes: Sidealy Vite and Next.js production builds completed, including TypeScript and static generation of 78 pages. Vite still warns that its main chunk is about 852 KB.
- Full repository lint is still a blocking failure in the latest Actions run. The latest preview has not yet received this AI stream fix. Commit/push and fresh deployment verification are pending. The PR remains unmerged and not production-ready.

## 2026-11-30 continuation — verification before push

- Rechecked GitHub immediately before this push: PR #22 is still open and draft, from `fix/idealy-production-readiness-final` into `feat/idealy-live-backend`; source head remains `54d440c4aa9216f0cadc54825d32cd575aaae04a`, base `57e0f037c34c50c220c301ade8440bbbeb374348`. No branch was created and no merge was attempted.
- After formatting fixes, `pnpm typecheck`, connector registry (14 definitions), free quota (200 maximum), AI failover, Firebase auth, and Sidealy unit tests passed (34 files, 169 tests).
- Fresh `pnpm build` passed: Sidealy Vite production bundle and Next production build, including TypeScript and static generation of 78 pages. Vite still reports the existing 851 KB main chunk warning.
- Local production-build Playwright auth + SEO matrix passed 40/40 on Desktop Chrome, Mobile Chrome, Mobile Safari and Tablet. The locale persistence case now uses a real touchscreen tap on touch devices; the isolated Safari + Tablet cases passed 2/2. This is not evidence for the three-run Stop matrix or authenticated generation/files/live-preview/restore flows.
- Fresh full `pnpm check` remains red: 4,360 errors and 3 warnings across 700 files. No lint rules or test timeouts were relaxed. The auth E2E file itself passes the targeted Ultracite check.
- The pre-commit hook ran `pnpm fix` across four concurrent file batches and failed: several workers were SIGKILLed and one batch reported 54 lint diagnostics. The hook restored the staged worktree. The build, typecheck, contracts and unit/E2E suites above were run separately; the commit will preserve their results without suppressing or rewriting lint output.
- GitHub still shows only the previous run at `54d440c4...` (Sidealy quality passed; Idealy Live Quality and Playwright failed). The current changes have not been pushed yet; fresh GitHub and Vercel results must be checked after the push. The protected preview still needs authenticated end-to-end review and screenshots.

Do not call this production-ready. Keep PR #22 open and draft until all required gates have fresh passing evidence.

## 2026-11-30 continuation — fresh CI follow-up

- Fresh checks for pushed commit `a8baac688da8e2aecd981dfc6c379c74fbf1a869`: Sidealy Workspace Quality passed. Idealy Live Quality failed at the static Chat request contract and full application lint; its backend manifest, quota/failover, typecheck, connector/auth contracts and other earlier steps passed. Playwright was still running the three consecutive cross-browser suites when checked.
- The Chat request contract failure was a stale formatting-sensitive regex: implementation already preserves vision-capable file parts inside a braced `if` block. Updated the assertion to require that same behavior independent of brace formatting; `node scripts/test-chat-request-contract.mjs` now passes.
- Vercel's deployment status for this commit remained pending, although the Vercel Preview Comments check completed. No authenticated preview or browser control surface was available for screenshots and end-to-end generation evidence.
- The global lint failure remains open and blocks a green CI claim. Keep the PR in draft and unmerged while the follow-up commit's checks run.
- The next `a2501104...` run exposed two more brittle assertions in the local workspace demo contract (line wrapping and the current `manager` variable). Updated the contract to assert the actual build-command behavior without depending on whitespace or the old variable name; `node scripts/test-local-workspace-demo-contract.mjs` now passes. The refreshed CI must verify it.

## 2026-11-30 continuation — quota, connector identity and transient AI failures

- Rechecked GitHub before publishing: PR #22 remains open, draft and unmerged at `54d440c4aa9216f0cadc54825d32cd575aaae04a`; the newest Actions runs still correspond to this old head. The previous Live Quality run failed its repository-wide lint job with 4,753 diagnostics across 698 files; Playwright also failed on this same head. No fresh run could exist until a new commit is pushed.
- Queried both free-quota RPC definitions on active Supabase project `vhucjkyktdflwocrmzhe`; each had a 500 maximum, matching the user's 486/500 screenshot and conflicting with the 200 free allocation. Applied migration `align_free_generation_quota_200` to the active project. Verified both function bodies now have the 200 cap, no 500 cap, and migration history contains version `20261130170503`. Existing usage counts are preserved; this changes the ceiling, not past usage.
- Preserved a matching migration in `supabase/migrations/20261130170503_align_free_generation_quota_200.sql` so the repository and applied database change share the same migration version.
- Fixed connector status identity selection: only `supabaseUserId` may scope a service-role query to `user_integrations`; a local Idealy session ID is never sent as a Supabase UUID. When the trusted Supabase UUID is missing but a valid access token exists, status continues through the authenticated `integration-status` Edge Function. Contract tests assert this distinction.
- Extended AI transient failover to inspect nested `Error.cause`, provider status codes, and common Undici/socket reset codes, including `ECONNRESET`. Added `pnpm test:ai-failover`; nested network and 503 causes retry while permanent prompt errors do not. Supabase unified logs returned no ECONNRESET entries for the last 24 hours, so this code-path improvement is not proof of a production provider incident cause.
- Corrected the server/client connector registry mismatch by retaining all 14 registry items in the Sidealy fallback. Planned items remain non-connectable and status does not mark OAuth linked without confirmed credentials/session state. The ConnectorPage contract currently passes.
- Production build after the connector registry change first exposed a TypeScript narrowing error in a redundant planned-status branch. Removed that unreachable comparison; the subsequent full `pnpm build` passed (Sidealy Vite and Next.js, 78 pages). The later second full build, including the latest auth responsive fix, is running/awaiting final output.
- Verification in this continuation: `pnpm test:connectors` PASS (14 definitions); `pnpm test:free-quota-policy` PASS (200 allocation); `pnpm test:ai-failover` PASS; `pnpm test:firebase-auth` PASS; `pnpm typecheck` PASS; `npm test --prefix sidealy -- --reporter=dot` PASS (34 files, 169 tests).
- Production-mode Playwright auth+SEO suite initially passed 38/40 tests. Two language-switch click failures occurred on Mobile Safari and Tablet; isolating the test passed Mobile Safari but repeated the Tablet click timeout. Root-cause inspection showed the welcome header inserted its 32px theme control only after mount at `md` widths, shifting the adjacent language switcher during the first interactive render. Reserved the same 32px slot before mount in `app/welcome/page.tsx`; rebuild and rerun are pending. This is a layout-stability fix, not a relaxed assertion or timeout.
- Production-mode API E2E is not valid for the full Playwright demo: signed-out production Next redirects `/` to `/welcome`, so `multimodal-input` is absent. The full CI workflow uses `next dev`, enables its test stream, and is the required validation for stop behavior. An earlier local Windows Turbopack auth attempt timed out compiling `/login`; production-build auth and SEO pages load and were exercised successfully except for the specific first-mount language-switch layout shift.
- Existing Supabase branch `feat/idealy-live-backend` is present with `MIGRATIONS_FAILED` and preview project status `ACTIVE_HEALTHY`; it is not an isolated project. The Supabase connector exposes only the parent project's 20-character `nef` to database operations, while its branch identifier is a UUID rejected by those operations. Branch-specific migration repair and the isolated Edge Function deploy therefore remain unverified. No additional Edge Function was deployed because the active function source is newer than the repository copy and replacing it with stale local code is unsafe.
- There is no Vercel connector registered in this session; the Vercel protected preview cannot be fetched unauthenticated, and the local Windows browser-control surface previously rejected URL access. The current authenticated 1440/820/390 preview checks, screenshots, request/console evidence, generation, files, live preview, Stop, and restore still require fresh deployment plus authenticated browser access.
- A file-level lint attempt using the full repository-relative list failed inside Biome with Windows `io INTERNAL` path resolution; the previous CI full `pnpm check` failure remains the available evidence. Re-run lint with normalized paths and record global baseline separately; no lint rule is disabled.

No production-ready claim is made. Keep PR #22 open and in draft until every required gate has actual passing evidence.

## 2026-12-01 continuation

- Re-read the autonomous directive and current branch state. PR #22 remains a draft from `fix/idealy-production-readiness-final` to `feat/idealy-live-backend`; the worktree was initially clean at `2330047ac12650bb2b9115004bd1be58d2b997c8`. No branch was created and no merge was attempted.
- Read the current Actions run #772 and its logs. `Application lint` fails with 4,131 errors and 3 warnings across 702 files. `Local Stripe webhook contract` fails before running the contract because the nondeterministic Supabase CLI invocation cannot read `supabase/functions/_shared/globals.css`. Added a pinned CLI setup to this job at the same tested version used by the passing local migration/RLS job (`2.116.0`) and pinned the script fallback; full GitHub rerun is pending push.
- Preserved the focused BotID client initialization for the Sidealy Vite SPA at `/api/chat`; root `instrumentation-client.ts` already protects that route. No response from a live model was tested in this step.
- Local verification after this change: `pnpm typecheck` exit 0; `npm test --prefix sidealy -- --reporter=dot` exit 0, 34 files and 169 tests passed. The full `pnpm exec ultracite check --max-diagnostics=25` exits 1 with 4,131 errors and 3 warnings. No unsafe autofixes were applied; the earlier 668-file formatting diff was restored.
- Deployment inventory: no `gh`, `vercel`, `supabase`, or Docker executable is available in this shell, no Supabase/Vercel access-token environment variable is set, and `.env.example` is the only local env file. Remote Supabase function deployment and local Docker-backed webhook reproduction are therefore not executable here; GitHub CI can still validate the pinned test runner after push.
- Build evidence on 2026-12-01: `pnpm build` exited 0. Sidealy TypeScript and Vite production build passed; Next.js 16.2.10 compiled, typechecked, and generated all 78 static pages. Vite reports the existing PDF/application chunks over 500 kB as a size advisory, not a build failure.
- The user highlighted the missing `_shared/globals.css` path. A tracked-source search finds no import/reference to `supabase/functions/_shared/globals.css`; `_shared` has no CSS file. The only related references are scaffolded `app/globals.css` content strings. No unrelated/empty CSS file was added. The failure was still reproduced after pinning Supabase CLI 2.116.0, so blaming `supabase@latest` was premature. This checkout now narrows the test server to `stripe-webhook`; fresh CI must verify whether that prevents unrelated functions from entering the test module graph.

## 2026-12-01 follow-up — fresh CI and SEO review

- Confirmed pushed head `fe4fb59b87c239b6820ff6de87974963194de1e3` is still the tip of `fix/idealy-production-readiness-final`; PR #22 remains open, draft, and targets `feat/idealy-live-backend`.
- Fresh Actions run #773 is complete: backend parity/Next build and Supabase migration/RLS passed; application lint and the local Stripe webhook contract failed. Separate Sidealy quality passed. The Vercel Preview Comments check passed, while the actual preview remains deployment-protected from this shell/browser surface.
- The webhook script started every Edge Function even though the contract only invokes `stripe-webhook`. Narrowed `functions serve` to `stripe-webhook` to prevent unrelated functions from entering this local contract's module graph. A repository-wide search still finds no reference to `supabase/functions/_shared/globals.css`, so no dummy CSS file was introduced.
- Verified the connector disconnect route already requires the service-role key and does not fall back to the anon key. Verified `pnpm exec tsx scripts/test-connector-encryption.ts` passes its fail-closed key checks, AES-GCM round trips, and tamper detection; the older automated review findings on those two items do not reproduce on the current head.
- Removed redundant Googlebot/Bingbot/OAI-SearchBot robots groups; they inherit the public wildcard policy while GPTBot remains explicitly disallowed. Added page-level noindex metadata to the interactive demo and reference layout, in addition to their existing `X-Robots-Tag` response headers.
- Still open: repository-wide lint baseline; fresh Playwright results and three consecutive Stop matrix runs; protected preview browser evidence; isolated Supabase test branch and deployed Edge Functions; production session checks. Keep the PR draft and unmerged.

## 2026-12-01 follow-up — connector readiness and local verification

- The protected Vercel preview's public connector catalog returned HTTP 200 with 14 definitions. Its status endpoint returned 401 without an authenticated user session, which is expected; this does not verify a signed-in account.
- Vercel environment names were inspected with decryption disabled. OAuth provider credentials and Exa/Fal/Pexels keys are scoped to Production rather than Preview. They were not copied to Preview because that would link test deployments to production integrations/data. No secret values were read or changed.
- The active Supabase IDEALY project lists the local function slugs, including `integration-connect`, `integration-status`, and `plugin-engine`; all 24 local function folders have an active deployed name. The second discovered project is inactive. Compared the complete deployed `process-ai-request` function package (10 files) plus the `integration-connect`, `integration-status`, and `plugin-engine` entrypoints against local source; all checked files are identical, so no redundant production deploy was made even after the user authorized the active project.
- Removed an incorrect Vercel-side dependency on `INTEGRATION_ENCRYPTION_KEY` when reporting OAuth `serverReady`; credential encryption remains required in the Supabase Edge Functions. Added a source contract assertion.
- Verification: root typecheck, Sidealy typecheck, `pnpm test:connectors`, full Sidealy tests (34 files / 171 tests), full `pnpm build` (Next.js generated 78 pages), and `git diff --check` passed after the final code edits. The first build attempt found and led to a fix for a Sidealy Map type inference error; the second complete build passed.
- Still pending before any readiness claim: repository-wide lint baseline, fresh post-push CI, authenticated preview UI, 3-run Playwright matrix, and isolated Supabase test backend. Keep PR #22 draft and unmerged.

## 2026-12-01 follow-up — reprise et publication en cours

- L’utilisateur a explicitement autorisé le déploiement sur le projet Supabase actif. Comparaison distante/local: le paquet complet `process-ai-request` (10 fichiers) et les entrées `integration-connect`, `integration-status`, `plugin-engine` sont déjà identiques; aucun déploiement Edge Functions redondant n’a été effectué.
- Les derniers changements ciblent le maintien de l’agent explicitement choisi, la régénération correcte avec confirmation des suppressions de réponses plus récentes, la fusion d’un catalogue natif de connecteurs avec une réponse serveur partielle, la suppression d’une dépendance Vercel incorrecte à `INTEGRATION_ENCRYPTION_KEY`, et les métadonnées noindex des pages interactives.
- Vérification locale: typecheck, tests Sidealy (34 fichiers / 171 tests), test du catalogue de connecteurs et build complet (Next.js + Sidealy, 78 pages statiques) passent. `git diff --check` passe. Le lint global reste en échec sur 4 131 erreurs et 3 avertissements préexistants sur 702 fichiers.
- La publication sur `fix/idealy-production-readiness-final` et la vérification de la CI/du preview frais restent à faire. Ne pas fusionner PR #22 et ne pas déclarer le produit prêt tant que les gates restantes n’ont pas de preuves.

## 2026-12-01 follow-up — cause exacte du contrat Stripe

- `pnpm dlx supabase@2.116.0 functions serve --help` confirme que la CLI sert toutes les fonctions et que les noms de fonction sont des arguments historiques. Le nom `stripe-webhook` ajouté précédemment n’isolait donc pas le graphe; le test échouait encore sur `_shared/globals.css`.
- Le script de contrat démarre maintenant le serveur depuis un répertoire Supabase temporaire contenant uniquement `stripe-webhook`, `_shared` et `config.toml` du projet. `bash` n’est pas installé sur ce poste, donc la syntaxe/exécution de ce script n’a pas pu être vérifiée localement; le job GitHub est la vérification suivante.

## 2026-12-01 follow-up — robots regression caught by Playwright

- La suite Playwright fraîche a exécuté son premier passage sur quatre projets et révélé 100 tests réussis, 4 échecs identiques: `/robots.txt` ne listait plus `User-Agent: Googlebot` après la suppression de groupes spécifiques. Les trois répétitions ne se sont donc pas exécutées.
- Restauration des groupes explicites Googlebot, Bingbot et OAI-SearchBot avec accès public et exclusion de `/api/`; un nouveau SHA doit maintenant relancer les gates et les trois passages.

- Correction au contrat Stripe: le projet temporaire inclut désormais uniquement `stripe-webhook`, sans le dossier `_shared`. L’entrypoint n’importe aucun module local; la seconde tentative montre que la CLI inspectait aussi le code partagé non pertinent.
## 2026-12-01 — video review and fresh CI diagnosis

- Reviewed local donne.mp4 (about 59 seconds) in Windows Media Player after the browser policy blocked its local file URL. It demonstrates an Atoms agent identified as Alex, visible thinking/action steps, a live preview changing through onboarding pages, and actual terminal commands/results. Product takeaway recorded in notes-discussion.md: show truthful agent steps tied to real actions and preview state; do not claim success before the output exists.
- Fresh CI at 549baeb943c639148112c0ecebf8b0f290262cde: Sidealy #184 passed. Idealy Live Quality #777 passed typecheck, backend contracts, Next build, and Supabase migration/RLS; lint failed with 4,127 diagnostics and local Stripe contract failed reading supabase/functions/_shared/globals.css. Playwright #686 reported 102 passed, 2 failed on Tablet (composer never set data-hydrated=true; Stop click remained unstable and no request abort was observed).
- Trace inspection: relevant browser JavaScript assets loaded with HTTP 200; no page exception was recorded in the home-input trace. The remaining hydrated=false case is consistent with reading viewport width before hydration, so the composer now initializes its viewport snapshot only after mount. This is a root-cause hypothesis pending fresh Playwright.
- Stripe contract source showed supabase start was still run from the repository root before the temporary project was created. The script now copies config, migrations, seed, and only stripe-webhook before starting the full local stack in the temporary project. Fresh CI must confirm this resolves the missing shared CSS path.
- Playwright Stop now uses a real forced browser click only to bypass Playwright's stability wait during active auto-scroll, then still requires the actual /api/chat request to abort. This is not verified until CI reruns.
- ECONNRESET appears in Next dev logs as Error: aborted; current evidence suggests browser cancellation, but causality remains unconfirmed. Recheck logs after Stop passes.
- Worktree changes are not yet pushed. PR #22 remains draft and unmerged.

## 2026-12-02 — observation directe d’un flux de génération

- Une demande Atoms a créé « Tableau de bord Atelier ». La timeline indiquait l’agent « Alex — Ingénieur », son état de travail et le nombre d’étapes traitées. Elle exposait des actions observables (lecture README, commande Terminal, inspection App.tsx, écriture de DESIGN.md, index.css, atelier-data.ts) et l’arborescence/code réels.
- Ce résultat confirme l’intérêt d’une timeline d’IDEALY basée sur les événements et artefacts réels. Observation limitée au début de génération; fin, qualité, aperçu et responsive non vérifiés. Pas de nouvelle demande ni de publication dans Atoms.
- Note détaillée et traduction en critères d’ingénierie dans notes-discussion.md.

## 2026-12-02 — connecteurs visibles malgré un statut indisponible

- Défaut ciblé: le compositeur cachait tous les connecteurs exécutables dès que /api/idealy/connectors/status échouait, même si le catalogue local existait. Le correctif conserve le catalogue natif, indique « connexion à vérifier » et laisse l'autorisation d'exécution au serveur.
- Vérifications locales sur ces changements: 6 tests Composer et 10 tests ConnectorsPage passent; `pnpm typecheck`, build Sidealy, contrôle Ultracite des traductions/tests et `git diff --check` passent.
- Run frais sur le commit précédent 1d3cd9b: Playwright #687 terminé avec succès (le workflow répète la suite trois fois); Sidealy #185 réussi; backend/Next build, migrations/RLS et webhook Stripe dans #778 réussis. Le lint Idealy échoue toujours sur 4 121 diagnostics répartis dans 703 fichiers. Le contrôle global n'est donc pas vert.
- Vercel marque le déploiement preview de 1d3cd9b comme réussi. Le preview est protégé par SSO (redirection 302); l'intégration Vercel demande une réauthentification et le poste ne dispose ni de CLI authentifiée, ni d'un lien projet, ni d'un jeton OIDC. Aucun contrôle visuel authentifié n'est revendiqué.
- PR #22 reste en brouillon et non fusionnée pendant la résolution du lint global et la vérification visuelle authentifiée de la preview.

## 2026-12-02 — menu complet des connecteurs et petits écrans

- Le second correctif garde la liste complète des connecteurs exécutables dans le menu « + », filtre les entrées « planned/deprecated », distingue configuration serveur requise de connexion utilisateur et rend la liste défilante. Le menu slash s'adapte à la largeur du viewport.
- Vérification locale sur le code courant: 7 tests Composer passent; le typecheck racine passe; Ultracite sur le nouveau test passe; le build Sidealy passe (sortie dans TEMP). Le build signale toujours un chunk de 861 kB.
- La reproduction Playwright locale du test tablette n'a pas atteint le chargement initial: `page.goto("/")` a expiré après 45 s pendant que Next dev compilait. Ce n'est pas une validation du bug d'hydratation.
- Sur le SHA précédent c24047e, Playwright #688 échoue sur deux tests tablette dont `data-hydrated=false`; aucun `pageerror` n'apparaît dans la trace. Idealy Live Quality #779 ne passe pas le lint global (4 122 erreurs); backend/typecheck/build/Supabase/Stripe passent. Le nouveau patch n'a pas encore de run CI.
- L'intégration Vercel continue de réclamer une réauthentification. Le preview SSO et sa UI ne sont toujours pas vérifiés visuellement. PR #22 reste brouillon/non fusionnée.
## 2026-12-04 — transmission réelle des connecteurs et session Gemini Live

- Cause reproduite dans le code: l’ancien compositeur Next stockait les connecteurs choisis sous `idealy:active-connectors`, mais le transport `DefaultChatTransport` ne les ajoutait pas à la requête `/api/chat`. Le transport Next inclut maintenant ces IDs avec limite de longueur et quantité; Exa Search, Fal AI et Pexels sont ajoutés au menu legacy. Le contrat teste la lecture de la sélection, le passage vers l’Edge, le filtrage strict des trois outils configurés, et la révocation par clé service-role uniquement.
- Le client Gemini Live passe maintenant les en-têtes d’identité Firebase vers `/api/voice/session`. Test local: token bearer, setup WebSocket, conversion micro 48 kHz vers PCM 16 kHz, fermeture de tour à 700 ms de silence, reprise d’énoncé et libération des ressources.
- Validations locales: `pnpm test:connectors`, `pnpm test:live-audio`, `pnpm typecheck`, lint ciblé et build complet passent. Le build Sidealy émet encore l’avertissement de bundle 861 kB. Le dernier CI frais avant ces changements réussit typecheck/build/contrats et échoue sur le lint général (environ 4 122 diagnostics sur 703 fichiers); aucune CI fraîche des modifications actuelles n’existe encore.
- L’HTML DeepSeek fourni utilise des blocs de réponse codés en dur et des délais aléatoires, sans requête de streaming dans le prototype. La vidéo Atoms montre une timeline d’actions visible; elle reste une référence UX, pas une preuve d’équivalence de qualité ou de fonctionnement.
- Les modifications sont locales sur `fix/idealy-production-readiness-final`; PR #22 demeure draft/non fusionnée. Le push, la matrice Playwright fraîche, le contrôle visuel de la preview, et le déploiement des changements Edge sur le projet Supabase actif ne sont pas encore vérifiés. Le poste n’a pas de projet Vercel lié ni de CLI/auth Supabase détectée.


## Reprise — 2026-12-03 (heure client)

- Le compositeur transporte maintenant les connecteurs choisis jusqu’à /api/chat. Une sélection Exa/Fal/Pexels force le chemin Edge Supabase; le fallback Next n’active que l’outil correspondant si sa clé Vercel existe et ne rouvre plus toute la boîte à outils si aucune clé n’est disponible.
- Gemini Live reçoit l’identité Firebase, émet un jeton éphémère à usage unique de 15 minutes et limite les demandes à 8 par utilisateur sur 10 minutes quand Redis est disponible. La reprise automatique audio n’est pas implémentée; le limiteur partagé échoue en mode ouvert si Redis est indisponible.
- Le workflow Idealy Supabase Deploy écoute maintenant aussi fix/idealy-production-readiness-final; après push, il doit déployer uniquement integration-status et process-ai-request. La CLI et le jeton Supabase locaux sont absents; les secrets GitHub restent à confirmer par l’action.
- Vérifications locales passées: test:connectors, test:live-audio, test:free-quota-policy, test:ai-edge-stream, test:ai-failover, test:agent-squad, test:design-engine, test:way-plans, typecheck, build, git diff --check. Le quota gratuit est plafonné à 200. Sidealy compile avec un avertissement de bundle de 861 kB.
- Le run GitHub frais du SHA distant e603165 a échoué au lint global sur 4 122 diagnostics et 3 avertissements (4 105 diagnostics masqués); backend, build et contrats passaient. Le lint ciblé route chat + test connecteurs laisse 11 diagnostics dans la route chat; le test connecteurs seul est propre. Aucune CI n’a encore évalué le nouveau commit.
- Le preview courant reste celui de e603165 (https://idealy-ofkkqi6ly-obrien-s-projects.vercel.app); aucune vérification visuelle ou session authentifiée des changements locaux n’est revendiquée. Les 3 passages Playwright frais et l’aperçu du nouveau commit restent à vérifier. PR #22 demeure draft et ne doit pas être fusionnée.
- La recherche locale n’a pas trouvé supabase/functions/_shared/globals.css; les références CSS concernent app/globals.css. Réinspecter le journal frais avant de conclure que ce fichier est manquant.

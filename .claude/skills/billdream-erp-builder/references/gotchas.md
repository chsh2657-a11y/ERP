# Problems hit while building DreamERP, and the fixes

| Symptom | Cause | Fix |
| --- | --- | --- |
| `next build`: "Next.js encountered URL data `usePathname()` in a Client Component outside of `<Suspense>`" on a dynamic route | Next 16.3+ Instant Navigation check under Cache Components | Split the nav: a hook-free `NavList({ pathname: null })` as the Suspense fallback, and a small client component that calls `usePathname()` inside `<Suspense>`. Read `node_modules/next/dist/docs/messages/blocking-prerender-client-hook.md`. |
| `useSearchParams()` blocks prerender | same | Wrap the component (e.g. the sign-in form) in `<Suspense>`. |
| `LayoutProps` / `PageProps` not found, or route-literal type errors | route types not generated | `npx next typegen` (add it before `tsc` in a `typecheck` script); rerun after adding pages. |
| Better Auth CLI: "Cannot find module '../generated/prisma/client'" | client not generated yet | `npx prisma generate` first; keep `server-only` out of `lib/prisma.ts`. |
| Login returns 403 "Invalid origin" | `BETTER_AUTH_URL` differs from the browser origin (port) | Set it to the exact origin; when testing on another port, pass it in the environment. |
| `npm view prisma version` shows an 8.0 RC | dist-tag moved ahead of the ecosystem | Check `@prisma/client` latest and your adapters' peer ranges; pin 7.10.x. |
| Prisma config not picked up | 7.10 renamed it | Use `prisma7.config.ts` (what `prisma init` writes). |
| Server page passes `children={(close) => …}` to a client dialog | functions cannot cross the server/client boundary | Make tiny `"use client"` wrappers (`ClientDialogButton`, …) that own the render function. |
| "Attempted to call defaultDocumentValues() from the server" | helper exported from a `"use client"` module | Move shared helpers to `src/lib/*.ts`. |
| RHF fields double-registered, preview out of sync | the same form panel rendered twice for desktop/mobile | Render it once and move the preview with CSS grid. |
| Hydration mismatch on a mailto link | `window.location` read during render | Build the URL in the click handler. |
| PDF: big title overlaps the next line | react-pdf resolves inherited `lineHeight` against the parent font size | Set `lineHeight` on every style with a larger `fontSize`. |
| ESLint `jsx-a11y/alt-text` on react-pdf `<Image>` | rule maps `Image` to `img` | `import { Image as PdfImage }`. |
| `TS2352` casting a typed object to `Prisma.InputJsonValue` | interface lacks an index signature | `as unknown as Prisma.InputJsonValue`. |
| Recharts tooltip types reject your payload type | v3 uses readonly arrays | Type props as `readonly { dataKey?: unknown; value?: unknown }[]`. |
| Page scrolls sideways on a phone | `grid` without a column template lets an `overflow-x-auto` child grow its track | Add `grid-cols-1` (= `minmax(0,1fr)`) to mobile grids and `min-w-0` to the preview root. |
| Korean item names break one syllable per line in narrow tables | fixed numeric column widths squeeze the name column | Wrap the table in `overflow-x-auto` with a `min-w-[30rem] sm:min-w-0` table, `break-keep` on names, `whitespace-nowrap` on headers. |
| Revenue and receivables doubled after "invoice → tax invoice" | both documents counted | Exclude tax invoices whose source is an issued invoice; collect payments on the invoice. |
| Headless Chromium saves `download` instead of the Korean file name | container has no UTF-8 locale | Run Playwright with `LANG=C.UTF-8 LC_ALL=C.UTF-8`; the header is fine. |
| Playwright assertion fails right after navigation | streamed Suspense content not there yet | Wait for specific text (`getByText(/INV-\d{4}-\d{4}/).waitFor()`), not just `networkidle`. |
| Chart line looks cut off in a screenshot | Recharts draw animation | Wait about 2–3 s, or move the mouse away and wait. |
| `next start` still serves an old build | the `npx next start` wrapper died but `next-server` kept the port | Stop the `next-server` process you started (by its pid) before restarting. |
| Remote-sign test fails on the second run | the contract was already signed | Reseed before each E2E run. |
| lucide import not found | 1.x removed aliases | Use current names (`ChartColumn`, `Ellipsis`, …). |
| `npm audit`: 3 high in `effect` via `@prisma/config`, fix "downgrade to prisma 6.12" | Prisma 7.10 CLI pins `effect@3.20.0` (GHSA-7589-6fvf-x4pw) | Add `"overrides": { "@prisma/config": { "effect": "3.22.6" } }`, reinstall, then confirm `prisma generate`, `migrate status` and the seed still work. |
| ESLint fails on helper `.cjs` scripts or generated Prisma code | `no-require-imports` from eslint-config-next | Add `src/generated/**` and tool folders to `globalIgnores` in `eslint.config.mjs`. |
| Docker build: `Failed to collect configuration for /api/...`, cause `DATABASE_URL 환경 변수가 설정되지 않았습니다` | page-data collection imports `lib/auth.ts`, which builds the Prisma client; `.env` is excluded from the image | Pass placeholder `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` inline on the build `RUN`. A lazy Proxy client does not help because `prismaAdapter` touches it at import. |
| BuildKit warning `SecretsUsedInArgOrEnv` | a placeholder secret set with `ENV` | Put it inline on the `RUN` line; it also stays out of the final image. |
| `npm ci` in `docker build` fails with `SELF_SIGNED_CERT_IN_CHAIN` (sandbox only) | TLS-inspecting egress proxy | Test with a local base image that trusts the proxy CA and `--network host`; ship the normal `node:26-trixie-slim` base. |
| `docker pull` from Docker Hub returns 429 | anonymous rate limit | Test with `mcr.microsoft.com/devcontainers/javascript-node:26`; validate compose with `docker compose config`. |
| Sign-up suddenly returns 500 `DatabaseNotReachable` | the sandbox restarted and local PostgreSQL stopped | `service postgresql start`, then retry. |
| A second account can sign up in a "personal" app | Better Auth allows open sign-up | `databaseHooks.user.create.before` that throws `APIError("FORBIDDEN")` when a user exists (see `deploy.md`). |
| Neon on Vercel adds `NEON_AUTH_*` variables and a second auth system | the Marketplace "Auth" option is on by default | Turn it off; this app uses its own Better Auth. |
| "거래처 등록"/"수정" buttons do nothing, no error | `DialogTrigger asChild` passes `onClick`, `aria-*` and `ref` to a custom `TriggerButton` that did not forward props | Spread `...props` onto the inner `<Button>` (type it as `React.ComponentProps<typeof Button>`). E2E: open every dialog. |

## GitHub Pages edition (static export)

| Symptom | Cause | Fix |
| --- | --- | --- |
| `next build` with `output: "export"` fails on `[id]` routes, Server Actions or route handlers | not supported in a static export | Query-string routes (`/documents/view?id=`), client data layer in `src/data/*`, no `app/api`. |
| Export fails on `manifest.ts` / `robots.ts` | metadata routes are dynamic by default | `export const dynamic = "force-static"`. |
| `useSearchParams()` error in export build | needs a Suspense boundary | `page.tsx` renders `<Suspense><View/></Suspense>`; the hook lives in `content.tsx`. |
| Assets, fonts or manifest 404 on `user.github.io/repo/` | project sites live under `/repo` | `basePath` from `BASE_PATH` (configure-pages output `base_path`), prefix manual URLs with `NEXT_PUBLIC_BASE_PATH`, `trailingSlash: true`, `public/.nojekyll`. |
| Every browser call to api.github.com fails, works in Node | `X-GitHub-Api-Version` is not in GitHub's `Access-Control-Allow-Headers` list, so the preflight fails | Send only `Accept`, `Authorization`, `Content-Type`; test that no other `x-` header leaves the page. |
| PDF button throws a CSP error | react-pdf loads yoga wasm from a `data:` URL | CSP `connect-src 'self' data: https://api.github.com` and `script-src ... 'wasm-unsafe-eval'`. |
| Data written just before a reload is gone | debounced persistence (300 ms) never ran | Persist on a microtask through one serialized promise chain; one IndexedDB transaction for meta + state. |
| Second device imports, reloads at once, and is empty | vault written after the UI appeared | Write the vault before switching to "unlocked" on create/import. |
| Test waits for "동기화됨" and reads stale data | status from before unlock | Set "syncing" on unlock; wait on `data-last-sync` changing, not on the label. |
| Settings still shows the connect form after connecting | read once from IndexedDB, not reactive | Derive it from the session store (`sync.repo`). |
| Every Playwright `goto` lands on the lock screen | key is memory-only by design | Test helper unlocks after each full navigation; client-side links keep the session. |
| `import { Github } from "lucide-react"` fails | brand icons removed from lucide | Use `FolderGit2` or similar. |
| `X is not defined: useSearchParams` after splitting pages | import left in `page.tsx` | Put hooks and their imports in `content.tsx`; run `npm run typecheck` (it runs `next typegen` first). |
| First workflow run fails at "Configure Pages": `Get Pages site failed ... Not Found` | Pages is not enabled yet (on GitHub Free the repo must be public first) | User: make the repo public → Settings → Pages → Source: GitHub Actions → re-run the workflow. Leave `enablement: false`; the default `GITHUB_TOKEN` cannot turn Pages on. |
| A delete, then an instant reload or close, brings the record back (3 in 8 runs) | the action resolved before the microtask persist (AES-GCM + IndexedDB) finished | Await `whenSaved()` inside the action wrapper before returning success; navigate only after the action resolves. |
| Saving 사업자 정보 wipes another company setting (e.g. Popbill config) | `updateCompany` rebuilt `company` from the form fields only | Spread `...draft.company` first, then the parsed form fields. |
| Purchase document shows my company as the buyer's supplier | PURCHASE reverses the roles | In `toDocumentView`, vendor (client record) = 공급자, own company = 공급받는자; same in the PDF. |
| Supplier signature image overlaps the 공급자 table on 견적서/청구서 | absolutely positioned "seal" over the table | Put the signature inside the 대표자 row (fixed height, `object-contain`) in both preview and PDF; E2E compares the image box with the row box. |

## Popbill (e-tax invoice) relay

| Symptom | Cause | Fix |
| --- | --- | --- |
| `checkMgtKeyInUse(CorpNum, KeyType, MgtKey, success, error)` never calls back | popbill npm 1.64.2 registers that overload with the wrong arity | Use `getInfo` and treat error code `-11000005` as "not issued" (the Java and Python SDKs document the same code). |
| An SDK call silently does nothing | `BaseService.addMethod` picks the overload by `arguments.length` | Call every method with its full parameter list (UserID included, pass `""`); test arity against the SDK source. |
| Requests fail from Actions with an IP error | Popbill IP restriction on, runner IPs change | `IPRestrictOnOff: false` in the relay config. |
| Writing the workflow file returns 403/404/422 | token lacks **Workflows: write** | Ask the user to update the token (PAT prefill `workflows=write`) or upload the two files by hand. |
| `developers.popbill.com` unreachable from the sandbox | network policy | Read the SDK sources instead: npm `popbill` tarball, `linkhub-sdk/popbill.example.*` repos on GitHub, Maven `kr.co.linkhub:popbill-sdk` sources jar. |

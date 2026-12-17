# Verified stack (checked 2026-12-16)

Re-run `scripts/check-latest.sh` and compare before trusting this table. If a major version moved, read
that project's changelog or migration guide first.

| Package | Version used | Why / what changed |
| --- | --- | --- |
| next | 16.5.2 | `create-next-app@16.5` turns on `cacheComponents`, `partialPrefetching`, `reactCompiler` and writes `AGENTS.md` pointing to bundled docs in `node_modules/next/dist/docs/`. `middleware.ts` is now `proxy.ts` (export `proxy`, Node.js runtime only). `params`, `searchParams`, `cookies()`, `headers()` are async. Global `PageProps<'/route'>`, `LayoutProps`, `RouteContext` types come from `next typegen`. After a mutation call `refresh()` from `next/cache`; `revalidateTag(tag, profile)` needs the second argument; `updateTag` exists. 16.3 added Instant Navigation checks (see gotchas). |
| react / react-dom | 19.3.1 | React Compiler on via `babel-plugin-react-compiler` 1.0. |
| typescript | 5.9.3 | npm `latest` is 7.0 (native compiler, no JS API). `create-next-app` still installs `^5`. Next 16.5 can use TS 7 through `experimental.useTypeScriptCli`; not needed. |
| tailwindcss | 4.3.3 | CSS-first config, `@import "tailwindcss"`, `@theme inline`, `@custom-variant dark`. create-next-app wires `@tailwindcss/turbopack` as a Turbopack loader (no PostCSS file). |
| shadcn (CLI) | 4.24.1 | new-york v4 style. Components now import `cn` from the `cn` package; re-export it from `@/lib/utils`. Uses the unified `radix-ui` package (1.8.x) and `@import "shadcn/tailwind.css"`. Component sources: `raw.githubusercontent.com/shadcn-ui/ui/main/apps/v4/registry/new-york-v4/ui/<name>.tsx` (rewrite `@/registry/new-york-v4/ui/` to `@/components/ui/`). The registry host is `ui.shadcn.com`; `npx shadcn info` validates `components.json`. |
| prisma / @prisma/client / @prisma/adapter-pg | 7.10.1 | `prisma init` writes `prisma7.config.ts` (renamed from `prisma.config.ts` in 7.10) with `import "dotenv/config"` and `defineConfig({ schema, migrations: { path, seed }, datasource: { url } })`. Generator is `provider = "prisma-client"` with a required `output` (e.g. `../src/generated/prisma`); the datasource block has no `url`. A driver adapter is required: `new PrismaClient({ adapter: new PrismaPg({ connectionString }) })`. Import from `.../generated/prisma/client`; `enums.ts` and `browser.ts` are safe in client code. `migrate dev` no longer runs `generate` (add `postinstall: prisma generate`). npm `latest` for `prisma` pointed at 8.0.0-rc while `@prisma/client` latest was 7.10.1, and the Better Auth Prisma adapter did not support 8 yet. |
| better-auth | 1.7.30 | Auth.js (NextAuth) joined Better Auth in Sept 2025; `next-auth` v5 stayed in beta. Setup: `betterAuth({ database: prismaAdapter(prisma, { provider: "postgresql" }), emailAndPassword: { enabled: true }, plugins: [nextCookies()] })` with `nextCookies()` last; route `app/api/auth/[...all]/route.ts` exports `toNextJsHandler(auth)`; client `createAuthClient()` from `better-auth/react`; server `auth.api.getSession({ headers: await headers() })`; proxy uses `getSessionCookie(request)` from `better-auth/cookies`. CLI is `npx auth@latest generate`. Env: `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`. Password hashing for seeds: `hashPassword` from `better-auth/crypto`; credential accounts use `providerId: "credential"` and `accountId = userId`. |
| zod | 4.6.x | `z.input` / `z.output` differ for coerced fields; type RHF as `useForm<In, unknown, Out>`. |
| react-hook-form / @hookform/resolvers | 7.93 / 7.0 | |
| recharts | 3.11 | Tooltip payload types are readonly arrays. Lines animate in; wait about 2 s before a screenshot. |
| @react-pdf/renderer | 4.9.2 | Already in Next's `serverExternalPackages`. Register a Korean TTF with `Font.register` from a path under `process.cwd()` and add that folder to `outputFileTracingIncludes` for each PDF route. |
| signature_pad | 5.1.9 | Handle resize with devicePixelRatio; listen to `endStroke`. |
| lucide-react | 1.92 | Old aliases removed: `BarChart3` is `ChartColumn`, and so on. Check names in `node_modules/lucide-react/dist/lucide-react.d.ts`. |
| sonner 2.0, next-themes 0.4.6, date-fns 4.4 (+ `ko` locale), tsx 4.23, eslint 10 + eslint-config-next 16.5 | | |

## Runtime and deploy targets (checked 2026-12-16)

| Item | Version / fact |
| --- | --- |
| Node.js | 26 is Active LTS since 2026-10-28 (24 is LTS until 2028-04). Docker base `node:26-trixie-slim`. |
| PostgreSQL | 19.0 is current; the app was tested on 16.x locally. `postgres:18+` images keep data under `/var/lib/postgresql` (mount that path, not `.../data`). |
| Docker Compose | v5.7.1 in the sandbox; `name:` at the top level, no `version:` key. |
| Vercel CLI | 69.2.0 ships as a native binary. Not needed when the user imports the repo in the dashboard. |
| Neon on Vercel | Vercel-managed integration injects `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED` (direct); its "Auth" option (managed Better Auth) is on by default. Source: `raw.githubusercontent.com/neondatabase/website/main/content/docs/guides/vercel-managed-integration.md`. |

## GitHub Pages edition (checked 2026-12-16)

| Item | Version / fact | Source |
| --- | --- | --- |
| Node.js | 26.15.0 "Lithium" is the current LTS; the build was also run on 22.23 | `nodejs.org/dist/index.json` |
| actions/checkout | v7 (7.0.1) | `git ls-remote --tags https://github.com/actions/checkout` + `action.yml` (node24) |
| actions/setup-node | v7 (7.2.0) | same method |
| actions/configure-pages | v6 (6.0.0), output `base_path` | same method |
| actions/upload-pages-artifact | v5 (5.0.0), input `path` | same method |
| actions/deploy-pages | v5 (5.0.1), output `page_url` | same method |
| Next.js static export | `output: "export"`; no Server Actions, route handlers with `Request`, `proxy`, ISR or Cache Components; dynamic routes need `generateStaticParams` | `node_modules/next/dist/docs/app/guides/static-exports.md` |
| GitHub Pages plans | Free: public repos only; Pro/Team/Enterprise: private repos; private site visibility: Enterprise Cloud only | `github/docs` `content/pages/**` and `data/reusables/gated-features/pages.md` |
| GitHub REST CORS | allowed request headers: Authorization, Content-Type, If-Match, If-Modified-Since, If-None-Match, If-Unmodified-Since, X-Requested-With | `github/docs` REST "Using CORS and JSONP" |
| Fine-grained PAT prefill | `/settings/personal-access-tokens/new?name=&description=&contents=write&expires_in=` | `github/docs` "Managing your personal access tokens" |

## Popbill e-tax invoice (checked 2026-12-17)

| Item | Version / fact | Source |
| --- | --- | --- |
| npm `popbill` | 1.64.2 (Node SDK; `lib/TaxinvoiceService.js`, `lib/BaseService.js`) | `npm view popbill`, `npm pack popbill@1.64.2` |
| Java SDK | `kr.co.linkhub:popbill-sdk` 1.71.4: field names of `Taxinvoice`, `TaxinvoiceDetail`, `TaxinvoiceInfo` (`ntsconfirmNum`, `stateCode`, `ntsresult`) | Maven Central sources jar |
| Examples | `linkhub-sdk/popbill.example.*` (express, django, …) | raw.githubusercontent.com |
| Rules | 정발행 + 정과금; MgtKey up to 24 chars, unique per corp; up to 99 detail lines; `-11000005` = MgtKey not found; NTS transfer immediately with `sendToNTS`, otherwise Popbill sends at 15:00 on the next business day; buyer receives the issue mail at `invoiceeEmail1` | SDK sources + examples, developers.popbill.com tutorial (not reachable from the sandbox; cite it, do not quote from memory) |

## Where to verify when docs sites are blocked

Some sandboxes block nextjs.org, prisma.io, better-auth.com and ui.shadcn.com. These worked instead:

- `npm view <pkg> version dist-tags peerDependencies --json`
- Next.js: `node_modules/next/dist/docs/**` (guides, API reference, `messages/` for error pages)
- Prisma: `npx prisma init` output in a scratch folder; `@prisma/client` type definitions
- Better Auth: `raw.githubusercontent.com/better-auth/better-auth/main/docs/content/docs/**.mdx`
- shadcn/ui: `raw.githubusercontent.com/shadcn-ui/ui/main/apps/v4/...`
- Neon docs: `raw.githubusercontent.com/neondatabase/website/main/content/docs/**.md` (vercel.com itself may be blocked)
- Bill-Dream product brief: `raw.githubusercontent.com/Bill-Dream/.github/main/profile/README.md`

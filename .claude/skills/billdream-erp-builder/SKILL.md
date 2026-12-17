---
name: billdream-erp-builder
description: Build, extend or fix a Korean freelancer/SMB web ERP in the Bill-Dream (빌드림) style - 견적서·청구서·계약서·세금계산서·구매내역서, 부가세, PDF, 전자서명, 거래처·프로젝트 번호, 수금·미수금, 지출, 리포트, 대시보드, PWA - on Next.js 16 + Prisma 7 + PostgreSQL + Better Auth + shadcn/ui. Use this skill whenever the user asks for an ERP, 견적/청구/세금계산서 app, 소상공인·프리랜서 업무 웹앱, invoicing or receivables tool, mentions Bill-Dream or DreamERP, or wants a Next.js + Prisma + Better Auth business app built from the latest versions instead of memory - even if they only say 'ERP 웹 만들어줘' or '최신 버전으로'. Also use it to deploy such an app privately - GitHub Pages with an encrypted ledger synced to a private GitHub repo (no server), Vercel + Neon, or Docker Compose on the user's own machine - '배포해줘', '나만 쓸 거야', '깃허브로 배포'. Also 국세청 e-tax invoices via 팝빌 with GitHub Actions as the server. It gives a verify-latest-first workflow, the data model, Korean VAT rules, known breaking changes, private single-owner deployment and an end-to-end verification script.
---

# Bill-Dream style ERP builder

A recipe for building a Korean small-business web ERP the way DreamERP was built (reference implementation:
GitHub `chsh2657-a11y/erp`, if the user's repo is reachable). The product idea comes from the public profile
README of the Bill-Dream org (`raw.githubusercontent.com/Bill-Dream/.github/main/profile/README.md`): four
document types, automatic VAT, live preview, PDF, e-signature, clients/projects, dashboard, PWA, then a
roadmap of payment status, receivables alerts, duplication and stats. The org's app repo is private, so the
code is an independent implementation.

There are two editions. Pick one with the user before writing code:

| Edition | Host | Data | Read |
| --- | --- | --- | --- |
| Server (default for teams) | Vercel + Neon, Docker | PostgreSQL via Prisma, Better Auth login | steps 2-8 below |
| GitHub Pages (personal, free) | GitHub Pages, public repo | AES-GCM encrypted in the browser, optional sync to a private GitHub repo | `references/static-edition.md` |

"나만 쓸 거야" + "깃허브로" means the GitHub Pages edition. Reference code: `chsh2657-a11y/erp`, branch
`chhc` (Pages) and branch `server-edition` (server).

The user who made this skill asked for one thing above all: **do not build from memory**. Framework APIs in
this stack changed a lot in 2025-2026 (Next 16 proxy and Cache Components, Prisma 7 config and driver
adapters, Auth.js joining Better Auth, lucide 1.x renames, shadcn's `cn` package). Code written from training
data compiles badly or not at all. So every phase starts by checking what is true today.

## Workflow

### 1. Verify the latest stack first

Run `scripts/check-latest.sh` (prints versions and dist-tags from the npm registry), then read
`references/latest-stack.md`, which records what was verified on 2026-12-16 and why each choice was made.
Compare the two. If a major version moved, find out what changed before writing code:

- Next.js: after scaffolding, read the docs bundled at `node_modules/next/dist/docs/` (the `AGENTS.md` that
  `create-next-app` writes points there). Error messages link to files in `docs/messages/`.
- Prisma: run `npx prisma init` in a scratch folder and copy the generated config and generator block.
- Better Auth, shadcn/ui and most libraries: read docs from raw.githubusercontent.com (the repos' `docs/`
  folders) when the docs website is not reachable.
- Check peer-dependency limits, not just `latest`. Example: npm `latest` for `prisma` was an 8.0 RC while
  `@prisma/client` latest was 7.10 and the Better Auth Prisma adapter did not support 8 yet, so 7.10 was right.

Write what you verified (versions, notable changes, sources) into the project README; the user wants to see it.

### 2. Scaffold

```bash
npx create-next-app@latest <dir> --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm --react-compiler --agents-md --yes
```

Then add Prisma (+ `@prisma/adapter-pg`, `pg`), Better Auth, shadcn/ui components, RHF + Zod, Recharts,
`@react-pdf/renderer`, `signature_pad`, `date-fns`, `sonner`, `next-themes`. If the target folder is an
existing git repo, scaffold into a temp folder and move the files in, so the repo's `.git` survives.

### 3. Data model and auth

Start from `references/erp-schema.prisma` (Company, DocumentSequence, Client, Project, Item, Document,
DocumentLine, Payment, Expense). Generate the Better Auth tables with its CLI (`npx auth@latest generate`,
after `npx prisma generate` so the CLI can import your Prisma client), then `prisma migrate dev`.
`references/architecture.md` has the file layout and the patterns that worked: Prisma singleton with the pg
adapter, `requireCompany()` with React `cache`, the `run()` wrapper for Server Actions, `proxy.ts`.

### 4. Business rules

Read `references/business-rules.md` before writing any money logic: the three VAT modes and rounding,
recomputing totals on the server, per-type yearly numbering, issue-time snapshots, conversions
(quote → contract/invoice/tax invoice, invoice → tax invoice) without double-counting revenue, receivables
aging, the four VAT filing periods, and what the app must say about legal e-tax invoices (홈택스).

### 5. Screens

Dashboard, documents (list, editor with live preview, detail with actions), clients, projects, items,
receivables, expenses, reports + CSV, settings, public share/sign page `/s/[token]`, PDF routes, manifest.
For charts and KPI tiles follow a data-viz method if one is available (fixed series colors, one y-axis, table
view toggle, status colors only with icon + label). Korean UI copy should be plain and specific.

### 6. Verify like a user

1. `npm run lint`, `npx next typegen && npx tsc --noEmit`, `npx next build`. With Cache Components the build
   is where request-time data outside `<Suspense>` fails; fix as `references/gotchas.md` describes.
2. Seed realistic demo data dated relative to today (12 months of quotes → invoices → payments, expenses).
3. Start the production server with `BETTER_AUTH_URL` equal to the exact origin (port included).
4. Run `scripts/e2e-smoke.cjs` (Playwright; adjust labels if your UI differs). Run it with
   `LANG=C.UTF-8` so headless Chromium can save Korean file names.
5. Look at the screenshots and render one PDF page (`pdftoppm -r 70 -png`) and actually inspect them: chart
   drawn after animation, no text overlap in the PDF, no horizontal overflow on a phone.

For the PWA icons, `scripts/make-pwa-icons.cjs` renders 192/512/maskable/apple PNGs from `src/app/icon.svg`.

### 7. Hand-off

README in Korean (features, verified stack, setup, demo account, rules, deploy, disclaimer). Ask the user
before committing or pushing.

### 8. Deploy

If the user wants GitHub hosting, build the GitHub Pages edition (`references/static-edition.md`): static
export, encrypted vault, private-repo sync, Pages workflow, and the E2E script `scripts/e2e-pages.cjs`.
Tell them plainly that GitHub Free needs a public code repo for Pages and that the URL is reachable by
anyone, so privacy comes from the passphrase.

Otherwise ask whether the app is for the user alone. For personal use, follow `references/deploy.md`: first-sign-up-only
private mode, no landing page, `noindex`, a guarded seed, then two paths - Vercel + Neon by dashboard clicks
(the user never hands over a token) and Docker Compose bound to `127.0.0.1`. Build and run the Docker image
against an empty database and rerun the E2E script against the container before you call it done.

## Pitfalls that cost time last build

`references/gotchas.md` lists each problem with its fix. The ones most likely to bite:

- Next 16.5 Instant Navigation: `usePathname()` in the layout breaks prerender of dynamic routes; render a
  hook-free nav as the Suspense fallback.
- Prisma 7.10 reads `prisma7.config.ts`; `migrate dev` no longer runs `generate`.
- Server Components cannot pass functions to Client Components, and a helper exported from a `"use client"`
  file cannot be called on the server.
- react-pdf resolves inherited `lineHeight` against the parent's font size: set it on large text.
- `grid` without `grid-cols-1` lets wide children push the page wider than a phone screen.
- Revenue double-counts when an invoice is converted to a tax invoice unless one of them is excluded.
- `next build` imports route modules to collect page data, so a Docker build without `DATABASE_URL` fails; pass
  placeholders inline on the build `RUN` only.
- shadcn `DialogTrigger asChild` on your own button component: the component must spread `...props` onto
  the `<Button>`, or the dialog never opens (this shipped broken once; test that every dialog opens).
- GitHub Pages edition: do not send `X-GitHub-Api-Version` from the browser (not in GitHub's CORS allow
  list), persist writes immediately, and never store the key: `*.github.io` is one shared origin.
- Actions must resolve only after the change is in IndexedDB (`await whenSaved()` in `run()`), or a delete
  followed by a quick reload comes back.
- "국세청 자동 신고" needs an ASP (팝빌). Keys go to GitHub Actions secrets of the private data repo, never to
  the browser or the chat; see the Popbill section of `references/static-edition.md`. popbill 1.64.2's
  `checkMgtKeyInUse` overload never calls back: use `getInfo` and code -11000005.

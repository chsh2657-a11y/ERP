# GitHub Pages edition: no server, encrypted ledger, private GitHub repo sync (checked 2026-12-16)

Use this when the user wants to host on GitHub ("깃허브 웹서비스로", "임시 서버 말고") and use the app alone.
GitHub Pages serves static files only, so the whole server layer (Prisma, Better Auth, Server Actions,
route handlers, `proxy.ts`) goes away and the browser becomes the app. Reference implementation: branch
`chhc` of `chsh2657-a11y/erp`; the server edition is kept in branch `server-edition`.

## Facts to tell the user first (from `github/docs`, `content/pages/**`)

- GitHub Free: Pages works only on **public** repositories. Private repos need Pro, Team or Enterprise.
  Ask the user; switching visibility is their action in Settings (you cannot do it).
- Private Pages visibility (sign-in required) is Enterprise Cloud only. Anyone with the URL can load the
  page, so "only me" must come from encryption, not from hosting.
- Pages is not meant for running an online business/SaaS; personal use is fine.
- Everything on `<user>.github.io` shares **one origin** with the user's other Pages sites. IndexedDB and
  localStorage are therefore reachable by any other site the user publishes there. Never store the key.

## Architecture

```text
src/data/types.ts     Dataset { format, company, clients, projects, items, documents, payments, expenses,
                      deleted: Record<id, deletedAt> }  (every record has updatedAt)
src/data/crypto.ts    PBKDF2-SHA256 600k → AES-256-GCM (12-byte IV, AAD = shard path), gzip via
                      CompressionStream when > 512 bytes; VaultParams { v, kdf, iter, salt, check }
src/data/idb.ts       IndexedDB "dreamerp" / store "kv": "meta" (params, sync config, auto-lock) and
                      "state" (one sealed blob); setMany() writes both in one transaction
src/data/shards.ts    dataset ↔ files: dreamerp/vault.json (params, plaintext), master.enc,
                      docs|payments|expenses/YYYY-MM.enc, assets/<sha256>.enc (signature images are
                      lifted out of records as "asset:<sha>" refs); canonical JSON so equal data
                      gives equal bytes on every device
src/data/merge.ts     last-write-wins by updatedAt, tombstones in `deleted`, renumber duplicate DRAFT numbers
src/data/github.ts    fetch wrapper for api.github.com (Git Database API subset)
src/data/sync.ts      pull → merge → push of changed shards only (SyncState keeps remote blob SHAs and
                      plaintext sha256 per shard); retries non-fast-forward
src/data/session.ts   in-memory dataset + CryptoKey, useSyncExternalStore store, phases
                      (loading | welcome | locked | unlocked | demo), auto-lock timer, persist chain
src/data/queries.ts   former server queries, now pure functions of the dataset
src/data/actions.ts   former Server Actions; same Zod schemas and ActionResult shape, mutate + persist
src/components/vault/ AppGate (welcome/import/lock/remote-key dialog), SecuritySettings, PassphraseInput
```

Keep `src/lib/calc.ts`, validators and form components from the server edition; only the import path of
actions and queries changes (`@/data/actions`, `@/data/queries`).

### Routing under `output: "export"`

- No dynamic segments without `generateStaticParams`, and records live in the browser, so use query
  strings: `/documents/view?id=`, `/documents/edit?id=`, `/clients/view?id=`, `/projects/view?id=`.
- Each `page.tsx` stays a server file with `metadata` and renders `<Suspense><View /></Suspense>`;
  `content.tsx` is the `"use client"` view that calls `useSearchParams()` and `useDb()`.
- `/` is a client redirect to `/dashboard`. `manifest.ts` and `robots.ts` need
  `export const dynamic = "force-static"`. Prefix manifest URLs and fetched assets with `BASE_PATH`.
- `next.config.ts`: `output: "export"`, `basePath: process.env.BASE_PATH || ""`, `trailingSlash: true`,
  `images: { unoptimized: true }`, `env: { NEXT_PUBLIC_BASE_PATH }`. Drop `cacheComponents` and
  `partialPrefetching` (not supported with export). Add `public/.nojekyll`.

### Session rules that tests forced

- The CryptoKey lives only in memory. A reload shows the lock screen (by design); deep links survive.
- Persist **immediately** (queueMicrotask), not debounced: a quick reload after a write otherwise loses it.
- Immediate is still async (AES-GCM + IndexedDB take a few ms). The action wrapper `run()` awaits
  `whenSaved()` (one microtask, then the persist chain) before it reports success, so the
  `router.push` after a delete or save happens only once the change is on disk. Without it a delete
  followed by an instant reload came back 3 times in 8.
- Serialize writes through one promise chain, and write `meta` + `state` in one IndexedDB transaction.
- On create/import, write the vault to IndexedDB **before** showing the UI.
- After unlock, set sync status to "syncing" before the first pull so the UI never shows a stale "synced".
- After a sync, persist **before** setting the status to idle; tests (and users) reload as soon as it
  says "동기화됨".
- Expose sync state on a DOM attribute (`data-sync-kind`, `data-last-sync`) so tests can wait on it.
- Derive "connected" in settings from the session store, not from a one-off read of IndexedDB.
- Passphrase change: re-encrypt everything with a new salt and set a `rekey` flag so the next sync
  rewrites every shard. Another device then fails to decrypt and must show "다른 기기에서 암호를 바꿨습니다"
  with a field for the new passphrase (adopt the remote params, then merge).

## GitHub sync (browser → api.github.com)

1. `GET /repos/{o}/{r}`: refuse unless `private === true`.
2. `GET /repos/{o}/{r}/git/ref/heads/{branch}`; 409 "Git Repository is empty" → `PUT /contents/README.md`
   once to create the first commit.
3. `GET /git/commits/{sha}` → `GET /git/trees/{tree}?recursive=1` → `GET /git/blobs/{sha}` for changed shards
   (compare blob SHAs with the last synced tree).
4. Merge, then `POST /git/trees` (`base_tree`, entries with `content`, or `sha: null` to delete) →
   `POST /git/commits` → `PATCH /git/refs/heads/{branch}` with `force: false`. 422 (not fast-forward) →
   pull and retry, up to 4 times.

**CORS:** GitHub's REST docs list the allowed request headers as `Authorization, Content-Type, If-Match,
If-Modified-Since, If-None-Match, If-Unmodified-Since, X-Requested-With`. `X-GitHub-Api-Version` is not in
that list, so do not send it from the browser; the default API version applies and the endpoints above
are stable. Send `Accept: application/vnd.github+json` and `Authorization: Bearer <token>` only.

**Token:** fine-grained PAT limited to the one data repo, Contents: Read and write. Prefill link
(parameters from `github/docs` "Managing your personal access tokens"):
`https://github.com/settings/personal-access-tokens/new?name=DreamERP+sync&description=...&contents=write&expires_in=366`.
New private repo prefill: `https://github.com/new?name=dreamerp-data&visibility=private&description=...`.
The token is kept inside the encrypted local state (`{ dataset, sync }`), never in plaintext, and is
entered in the app, never in chat.

## Security headers on a static host

Pages cannot set headers, so put a CSP `<meta>` in the root layout (production only; dev needs eval):

```text
default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline';
img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' data: https://api.github.com;
worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'none'
```

`'unsafe-inline'` scripts are needed for Next's inline bootstrap in a static export. `connect-src data:`
is needed because react-pdf's yoga layout loads its wasm from a `data:` URL. Also add
`<meta name="referrer" content="no-referrer">` and `robots: { index: false }`.

## PDF and signatures in the browser

- `pdf(<DocumentPdf doc={...} />).toBlob()` from `@react-pdf/renderer`, loaded with a dynamic
  `import()` on click so the main bundle stays small. Register fonts from
  `${NEXT_PUBLIC_BASE_PATH}/fonts/NotoSansKR-*.ttf` (move them to `public/fonts`).
- Sharing: `navigator.canShare({ files })` → `navigator.share` (카카오톡/메일 on phones), else download.
- Remote signing links need a server; replace them with "대면 서명 받기" (sign on the owner's device).

## Deploy workflow (`.github/workflows/pages.yml`)

checkout@v7 → setup-node@v7 (`node-version: 26`, `cache: npm`) → configure-pages@v6 (`id: pages`) →
`npm ci` → lint + typecheck → `npm run build` with `BASE_PATH: ${{ steps.pages.outputs.base_path }}` →
upload-pages-artifact@v5 (`path: out`) → deploy job with `environment: github-pages` and deploy-pages@v5.
Permissions `contents: read, pages: write, id-token: write`; concurrency group `pages`, no cancel.
Check the current major versions with `git ls-remote --tags https://github.com/actions/<name>` and read
each `action.yml` before writing the file.

User steps: make the repo public → Settings → Pages → Source: **GitHub Actions** → push or run the workflow →
`https://<user>.github.io/<repo>/`. Then, optionally, create the private data repo and token and connect in
설정 → GitHub 동기화.

## Verify

`BASE_PATH=/ERP npm run build`, then `PORT=4173 BASE_PATH=/ERP node scripts/preview.mjs` (copy it from this skill's `scripts/preview-static.mjs`; it serves `out/`
under the base path, trailing-slash redirects, 404.html fallback), then
`LANG=C.UTF-8 BASE=http://localhost:4173/ERP node <skill>/scripts/e2e-pages.cjs <out-dir>`. That script mocks
api.github.com with an in-memory git server (`page.route`) and checks: only ciphertext in IndexedDB and in
the remote repo (decrypted independently in Node), public repo refused, wrong passphrase refused, lock on
reload, a second device (iPhone 13) importing, a forced non-fast-forward, two-device merge, deletion
propagation, passphrase rotation, PDF with the Korean font embedded, no mobile overflow, no CSP errors,
no requests to other hosts, and no request header outside GitHub's CORS list. A mock is not GitHub: tell
the user the real sync was not exercised if you could not reach api.github.com with a test repo.

## Documents per type, project numbers, purchases (added 2026-12-17)

Users asked to manage 견적서·청구서·계약서·세금계산서·구매내역서 separately and to find everything by a
project number.

- One list component, `DocumentListView({ fixedType? })`, and one route per type: `/quotes`,
  `/invoices`, `/contracts`, `/tax-invoices`, `/purchases` (each `page.tsx` renders it with
  `fixedType`), plus `/documents` = 전체 문서 with type tabs. `DOCUMENT_TYPE_META[type].route` is the
  single source for links, back buttons and the redirect after delete.
- Sidebar groups: 개요 / 문서 (one item per type + 전체 문서) / 영업 (프로젝트, 거래처, 품목) / 재무 /
  관리. Detail and editor pages live under `/documents/*`, so they publish a "nav hint"
  (`useNavHint(route)`, a tiny external store) to keep the right type highlighted.
- Project number `Project.code`, format `P-YYYY-NNN` (`PROJECT_CODE_PATTERN`), assigned by
  `nextProjectCode` and backfilled for old data in `normalizeDataset` (called from `setDb`, so imports
  and merges are fixed too). Editable but unique.
- Finding by project: the list's project select writes `?project=<code>`; the list search box also
  matches the project code; a quick search box above the nav goes to `/search?q=` (projects, documents
  incl. 국세청 승인번호, expenses, clients). The project page groups its documents by type with a
  "새 {type}" button that pre-fills the project.
- 구매내역서 = **PURCHASE**, what the owner bought (매입), prefix `PUR-`. The vendor is a client record;
  `toDocumentView` swaps the parties (vendor = 공급자, own company = 공급받는자). Status ISSUED is shown
  as "확정". Confirmed purchases join the expense/VAT reports (`confirmedPurchases`; deductible VAT only
  when `taxInvoiceReceived`). No payments, e-mail or e-tax on it.

## E-tax invoice to 국세청 via Popbill, without a server (added 2026-12-17)

국세청 has no direct filing API for individual programs; legal e-tax invoices go through a certified ASP.
The user chose **팝빌 (Popbill)**. Its keys must never reach the browser, and the Pages edition has no
server, so the **private data repo's GitHub Actions** is the server:

```text
app ─ sealed request ─> dreamerp/relay/outbox/<id>.json ─ push ─> .github/workflows/dreamerp-etax.yml
                                                                  └ node popbill-relay.mjs (popbill SDK)
app <─ next sync applies + deletes ─ dreamerp/relay/inbox/<id>.json <─ commit by github-actions[bot]
```

- Relay key: 32 random bytes (base64) in `company.popbill.relayKey` (inside the encrypted ledger). The
  user copies it into the data repo secret `DREAMERP_RELAY_KEY`, next to `POPBILL_LINK_ID` and
  `POPBILL_SECRET_KEY`. Envelope `{ v: 1, iv, ct }`, AES-256-GCM, AAD = file path. Requests and results
  are never plaintext in the repo.
- Install: the app commits `public/relay/popbill-relay.mjs` and `public/relay/dreamerp-etax.yml` into the
  data repo with the Git Database API. Writing under `.github/workflows/` needs the token permission
  **Workflows: write** (PAT prefill `&contents=write&workflows=write`); on 403/404/422 tell the user to
  update the token or upload the two files by hand.
- Workflow: trigger `push` on `dreamerp/relay/outbox/**` + `workflow_dispatch`, `permissions:
  contents: write`, `concurrency: dreamerp-etax`, checkout@v7 (`ref: ${{ github.ref_name }}`),
  setup-node@v7 (26), `npm install --prefix "$RUNNER_TEMP/popbill-sdk" popbill@<pinned>`, run the
  script, commit inbox + outbox deletions, `pull --rebase` retry loop on push.
- Relay script: `createRequire` from the SDK folder, `require("popbill/lib/TaxinvoiceService")`,
  config `{ LinkID, SecretKey, IsTest, IPRestrictOnOff: false (runner IPs change), UseStaticIP: false,
  UseLocalTimeYN: true }`. Issue = `getInfo` (code **-11000005** = not issued yet) → `registIssue` →
  `sendToNTS` (a failure there is a message, not a failed issue) → `getInfo` for 승인번호/state. Also
  `status`, `email` (`sendEmail`) and `check` (`checkCertValidation`, `getBalance`, `getUnitCost`). The
  idempotency key is the document number (MgtKey ≤ 24 chars). Logs carry no personal data.
- App side (`src/etax/popbill.ts`): `buildTaxinvoice` maps from the issue-time snapshots (정발행, 정과금,
  과세, 영수/청구 from the document, amounts as strings, dates `yyyyMMdd`) and refuses EXEMPT lines, a
  buyer without a 10-digit 사업자번호, a missing 대표자명 and more than 99 lines. Sync writes outbox files
  for `pendingRelayRequests(db)` not already in the tree, decrypts inbox files, `applyRelayResults`, and
  deletes them. Poll every 18 s while a request is pending (otherwise 120 s). A tax invoice with an e-tax
  request is locked (no edit/cancel; 수정세금계산서 is issued in Popbill/홈택스).
- UI: settings card (switches 연동 사용 / 테스트 환경 / 발행 즉시 국세청 전송, 팝빌 아이디, the 3 secrets
  with a link to `https://github.com/<repo>/settings/secrets/actions/new`, relay key show/copy/rotate,
  중계 설치, 연결 점검) and a panel on the tax invoice (국세청 발행, status check, resend mail, 승인번호,
  "응답이 없으면 요청 접기" to abandon a stuck request).
- Verify without Popbill: the E2E runs **the relay script the app installed into the mock repo** in Node
  against a fake TaxinvoiceService, then checks that every field sent exists in the official Java SDK
  model (`POPBILL_JAVA_SDK`) and that each call's argument count equals the official Node SDK function's
  `length` (`POPBILL_NODE_SDK`; the SDK dispatches overloads on `arguments.length`). Tell the user the real
  Popbill was not called and that they must test in the Popbill test environment first.

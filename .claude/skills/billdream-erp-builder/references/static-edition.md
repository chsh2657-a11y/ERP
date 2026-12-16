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
- Serialize writes through one promise chain, and write `meta` + `state` in one IndexedDB transaction.
- On create/import, write the vault to IndexedDB **before** showing the UI.
- After unlock, set sync status to "syncing" before the first pull so the UI never shows a stale "synced".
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

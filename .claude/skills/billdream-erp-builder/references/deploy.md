# Deploying a private, single-owner ERP (checked 2026-12-16)

If the user wants GitHub hosting ("깃허브로 배포", "임시 서버 말고"), use the GitHub Pages edition instead:
`static-edition.md`. Everything below is for the server edition.

Most users of this kind of app run it for themselves. Ask first; if it is personal, make the app private by
default and give two deploy paths. Never ask the user to paste a token into chat. If a platform token is
needed and the user declines the credential form, hand them click-through steps instead.

## Private mode (code)

- **Only the first sign-up is allowed.** Better Auth hook in `lib/auth.ts`:

  ```ts
  import { APIError } from "better-auth/api";
  const allowPublicSignup = process.env.ALLOW_PUBLIC_SIGNUP === "true";
  // inside betterAuth({ ... })
  databaseHooks: { user: { create: { before: async () => {
    if (allowPublicSignup) return;
    if ((await prisma.user.count()) > 0)
      throw new APIError("FORBIDDEN", { message: "비공개 모드입니다. …" });
  } } } },
  ```

  The sign-up endpoint then answers 403 with that message, and the existing form shows it.
- `baseURL: process.env.BETTER_AUTH_URL ?? (VERCEL_PROJECT_PRODUCTION_URL ? "https://" + it : undefined)`, so
  Vercel needs no `BETTER_AUTH_URL` unless a custom domain is attached.
- `/` redirects to `/dashboard` (proxy sends guests to `/sign-in`); no marketing landing page.
- `app/robots.ts` disallows `/`; root metadata `robots: { index: false, follow: false }`.
- Demo credentials hint only when `NODE_ENV === "development"`.
- Seed guard: refuse when `VERCEL` is set, `NODE_ENV === "production"`, or users other than the demo user
  exist, unless `ALLOW_DEMO_SEED=true`.
- Share/sign links (`/s/[token]`) stay public on purpose; the token is long and random.

## A. Vercel + Neon (no token needed from the user)

`vercel.json`:

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "framework": "nextjs",
  "buildCommand": "npx prisma migrate deploy && npx next build",
  "regions": ["icn1"]
}
```

`prisma7.config.ts` datasource URL: `DIRECT_URL ?? DATABASE_URL_UNPOOLED ?? DATABASE_URL`, so migrations use
the direct connection and the app uses the pooled one.

User steps: import the repo at vercel.com/new (the repo's default branch becomes production) → add
`BETTER_AUTH_SECRET` → Deploy (fails without a DB; expected) → Storage → Neon: pick an Asian region, **turn
off the "Auth" option** (it provisions Neon's managed Better Auth, which this app does not use), connect
the project → Redeploy → sign up once (that account becomes the owner).

Neon's Vercel-managed integration injects (from `neondatabase/website`
`content/docs/guides/vercel-managed-integration.md`, updated 2026-12-11): `DATABASE_URL` (pooled),
`DATABASE_URL_UNPOOLED` (direct), `PGHOST`, `PGHOST_UNPOOLED`, `PGUSER`, `PGDATABASE`, `PGPASSWORD`, legacy
`POSTGRES_*`, `NEON_PROJECT_ID`, and `NEON_AUTH_BASE_URL` when Auth is on. A custom prefix renames them.
Production and Preview get the variables by default, so previews share the production DB unless Preview
branching is on.

vercel.com was not reachable from the build sandbox, so plan terms (Hobby vs commercial use) could not be
checked; tell the user to confirm them.

## B. Docker Compose on the user's own machine

- `Dockerfile`: three stages on `node:26-trixie-slim` (Node 26 is Active LTS since 2026-10-28). deps
  (`npm ci`, copies `prisma/` and `prisma7.config.ts` first because postinstall runs `prisma generate`) →
  build → runner (`USER node`, `NPM_CONFIG_UPDATE_NOTIFIER=false`, CMD runs `npx prisma migrate deploy` then
  `exec npx next start -p "$PORT" -H "$HOSTNAME"`).
- `next build` collects page data by importing route modules, and `lib/auth.ts` builds the Prisma client
  at import time. Pass throw-away values **inline on the build `RUN`**, not as `ENV`/`ARG` (BuildKit warns
  `SecretsUsedInArgOrEnv`, and `ENV` would persist in the image):

  ```dockerfile
  RUN npx prisma generate && \
      DATABASE_URL=postgresql://build:build@127.0.0.1:5432/build \
      BETTER_AUTH_SECRET="$(node -e 'process.stdout.write(require("node:crypto").randomBytes(32).toString("base64"))')" \
      BETTER_AUTH_URL=http://localhost:3000 \
      npx next build
  ```

  A random throw-away secret keeps Better Auth's weak-secret warnings out of the log.
  A lazy `Proxy` around the Prisma client does not help: `prismaAdapter(prisma)` touches it at import.
- `.dockerignore`: `.git .next node_modules src/generated .env .env.* !.env.example .vercel .claude docs`.
- `docker-compose.yml`: `postgres:19-alpine` with volume `pgdata:/var/lib/postgresql` (18+ images keep
  data under a versioned subfolder of that path), `pg_isready` healthcheck, app `depends_on: condition:
  service_healthy`, required vars via `${VAR:?message}`, and ports
  `"${APP_BIND:-127.0.0.1}:${APP_PORT:-3000}:3000"` so it is local-only by default.
- `.env.docker.example` with `POSTGRES_PASSWORD` (alphanumeric, it goes into a URL), `BETTER_AUTH_SECRET`,
  `BETTER_AUTH_URL`, `APP_BIND`, `APP_PORT`; add `!.env.docker.example` to `.gitignore`.
- For outside access or client signing links, suggest a tunnel (Tailscale, Cloudflare Tunnel) with HTTPS
  and set `BETTER_AUTH_URL` to that address. Backup: `docker compose exec db pg_dump -U erp dream_erp`.

## Verifying the image in a sandbox

- Start the daemon yourself if needed (`dockerd &`) and stop it when done.
- Docker Hub may answer 429; `mcr.microsoft.com/devcontainers/javascript-node:26` works as a test base.
- Behind a TLS-inspecting proxy, `npm ci` inside the build fails with `SELF_SIGNED_CERT_IN_CHAIN`. Build a
  local test base that adds the proxy CA (`NODE_EXTRA_CA_CERTS`, `npm_config_cafile`) and build with
  `--network host --build-arg NODE_IMAGE=<that base>`. Never ship that base.
- Run the image with `--network host` against a fresh database, then check: migration applied in the logs,
  `/` → 307 `/dashboard`, `robots.txt` disallows, first sign-up 200, second sign-up 403, sign-in 200,
  dashboard 200 with the cookie, no demo hint. Then `docker exec -e ALLOW_DEMO_SEED=true <ctr> npx tsx
  prisma/seed.ts` and run `scripts/e2e-smoke.cjs` with `BASE=http://localhost:<port>`.
- `docker compose --env-file <file> config` validates interpolation and the bind address without pulling.

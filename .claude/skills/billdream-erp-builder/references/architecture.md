# Architecture and code patterns (server edition)

This file describes the server edition (Prisma + Better Auth). For the browser-only GitHub Pages edition,
see `static-edition.md`; it keeps `src/lib/*`, forms and UI and replaces `src/server/*` with `src/data/*`.

## Layout

```text
prisma/schema.prisma, prisma/migrations/, prisma/seed.ts
prisma7.config.ts
assets/fonts/NotoSansKR-{Regular,Bold}.ttf      # subset TTFs for react-pdf
src/proxy.ts                                    # optimistic auth redirect
src/app/(auth)/sign-in|sign-up                  # AuthForm inside <Suspense> (useSearchParams)
src/app/(erp)/layout.tsx                        # sidebar shell; UserMenu inside <Suspense>
src/app/(erp)/dashboard|documents|clients|projects|items|receivables|expenses|reports|settings
src/app/s/[token]/page.tsx                      # public view + remote signature
src/app/api/auth/[...all]/route.ts              # toNextJsHandler(auth)
src/app/api/documents/[id]/pdf/route.ts         # session + ownership check
src/app/api/share/[token]/pdf/route.ts
src/app/api/reports/export/route.ts             # CSV with UTF-8 BOM
src/app/manifest.ts, icon.svg, apple-icon.png   # PWA
src/components/ui/*                             # shadcn
src/components/{app-shell,documents,forms,dashboard,auth}/*
src/lib/{calc,format,constants,validators,document-defaults,prisma,auth,auth-client,utils}.ts
src/server/{context,dto,numbering,queries}.ts   # "server-only"
src/server/actions/{documents,master,result}.ts # "use server"
src/pdf/document-pdf.tsx
```

`src/lib` is shared by client and server, so nothing there may import `server-only` code. Put pure helpers
that both sides need (VAT math, default form values) there, not in a `"use client"` file.

## Prisma client (Prisma 7 + pg adapter)

```ts
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };
export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
```

Do not add `import "server-only"` here: the Better Auth CLI and the seed script import it from Node.

## Request context

```ts
import "server-only";
export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }));
export const requireUser = cache(async () => {
  const s = await getSession();
  if (!s) redirect("/sign-in");
  return s.user;
});
export const requireCompany = cache(async () => { /* find or create the user's Company */ });
export async function companyIdForAction() { /* throws instead of redirecting */ }
```

Every query takes `companyId` and filters by it. Every action re-checks ownership of related ids
(client, project, vendor) before writing.

## Server Actions

```ts
"use server";
type ActionResult<T = undefined> = ({ ok: true } & (T extends undefined ? object : { data: T })) | { ok: false; error: string };

async function run<T>(fn: (companyId: string) => Promise<T>): Promise<ActionResult<T>> {
  try {
    const companyId = await companyIdForAction();
    const data = await fn(companyId);
    refresh();                       // from "next/cache": re-render current route
    return { ok: true, data } as ActionResult<T>;
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "알 수 없는 오류" };
  }
}
```

Validate input with the same Zod schema the form uses. Client components call actions inside
`startTransition` and show `toast.success` / `toast.error`.

## Pages under Cache Components

Keep the page component synchronous and put request-time work in a child inside `<Suspense>`:

```tsx
export default function Page({ searchParams }: PageProps<"/documents">) {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}
async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const { company } = await requireCompany();
  /* query + render */
}
```

Static headers can stay outside the boundary so they prerender.

## Forms

React Hook Form + `zodResolver`, `useFieldArray` for document lines, `useWatch` for the live preview, and
the same `calcTotals()` as the server. Render the form once; on wide screens put the preview beside it
(`xl:sticky xl:self-start`), on phones below it. Dialog forms for master data are wrapped in small
`"use client"` button components, because a Server Component cannot pass a render function to them.

## PDF

`renderToBuffer(<DocumentPdf …/>)` in a route handler, `Font.register({ family: "NotoSansKR", fonts: [...] })`
with paths from `process.cwd()`, a hyphenation callback that returns the word unchanged (Korean), and a
response with `Content-Disposition: attachment; filename="INV-2026-0001.pdf"; filename*=UTF-8''<encoded Korean name>`.
Don't add a `download` attribute to the link; the header names the file.

## Charts

Recharts `ComposedChart`: revenue and expense as bars (max 16 px wide, 4 px top radius), collected as a 2 px
line, one y-axis with compact Korean units (만/억), custom legend and tooltip that use text colors, and a
"표로 보기" toggle that swaps the chart for a table.

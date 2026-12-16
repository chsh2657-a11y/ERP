import { FolderKanban } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ProjectStatusBadge } from "@/components/badges";
import { EmptyState } from "@/components/empty-state";
import { FilterTabs } from "@/components/filter-tabs";
import { ProjectDialogButton } from "@/components/forms/dialogs";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { ProjectStatus } from "@/generated/prisma/enums";
import { PROJECT_STATUS_LABEL } from "@/lib/constants";
import { formatDate, formatKRW } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { requireCompany } from "@/server/context";
import { listProjects } from "@/server/queries";

export const metadata: Metadata = { title: "프로젝트" };

export default function ProjectsPage({ searchParams }: PageProps<"/projects">) {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <ProjectsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function ProjectsContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const statusParam = typeof sp.status === "string" ? sp.status.toUpperCase() : undefined;
  const status = (Object.keys(PROJECT_STATUS_LABEL) as ProjectStatus[]).find((s) => s === statusParam);
  const { company } = await requireCompany();
  const [projects, clients] = await Promise.all([
    listProjects(company.id, status),
    prisma.client.findMany({ where: { companyId: company.id }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  return (
    <>
      <PageHeader
        title="프로젝트"
        description="프로젝트별 문서를 묶고 매출·지출·이익과 예산 소진율을 확인합니다."
        actions={<ProjectDialogButton clients={clients} />}
      />
      <div className="space-y-4">
        <FilterTabs
          active={status ?? "all"}
          items={[
            { label: "전체", value: "all", href: "/projects" },
            ...(Object.keys(PROJECT_STATUS_LABEL) as ProjectStatus[]).map((s) => ({
              label: PROJECT_STATUS_LABEL[s],
              value: s,
              href: `/projects?status=${s.toLowerCase()}`,
            })),
          ]}
        />
        {projects.length === 0 ? (
          <EmptyState icon={<FolderKanban />} title="프로젝트가 없습니다" action={<ProjectDialogButton clients={clients} />} />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {projects.map((p) => {
              const profit = p.revenue - p.expense;
              const usage = p.budget ? Math.min(p.expense / p.budget, 1) : null;
              return (
                <Card key={p.id} className="gap-3">
                  <CardHeader className="gap-1">
                    <div className="flex items-start justify-between gap-2">
                      <CardTitle className="text-base">
                        <Link href={`/projects/${p.id}`} className="hover:underline">
                          {p.name}
                        </Link>
                      </CardTitle>
                      <ProjectStatusBadge status={p.status} />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {p.client?.name ?? "거래처 미지정"} · {formatDate(p.startDate)} ~ {formatDate(p.endDate)}
                    </p>
                  </CardHeader>
                  <CardContent className="space-y-3 text-sm">
                    <dl className="grid grid-cols-3 gap-2">
                      <div>
                        <dt className="text-xs text-muted-foreground">매출</dt>
                        <dd className="num font-medium">{formatKRW(p.revenue)}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">지출</dt>
                        <dd className="num font-medium">{formatKRW(p.expense)}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">이익</dt>
                        <dd className="num font-medium">{formatKRW(profit)}</dd>
                      </div>
                    </dl>
                    {usage != null ? (
                      <div className="space-y-1">
                        <div className="flex justify-between text-xs text-muted-foreground">
                          <span>예산 소진</span>
                          <span>
                            {Math.round(usage * 100)}% · {formatKRW(p.budget)}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full" style={{ background: "color-mix(in oklab, var(--series-1) 18%, transparent)" }}>
                          <div
                            className="h-1.5 rounded-full"
                            style={{
                              width: `${usage * 100}%`,
                              background: usage >= 0.9 ? "var(--status-critical)" : usage >= 0.7 ? "var(--status-warning)" : "var(--series-1)",
                            }}
                          />
                        </div>
                      </div>
                    ) : null}
                    <p className="text-xs text-muted-foreground">문서 {p.documentCount}건</p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}

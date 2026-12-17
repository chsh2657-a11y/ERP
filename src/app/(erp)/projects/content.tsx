"use client";

import { useSearchParams } from "next/navigation";
import { FolderKanban } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { ProjectStatusBadge } from "@/components/badges";
import { EmptyState } from "@/components/empty-state";
import { FilterTabs } from "@/components/filter-tabs";
import { ProjectDialogButton } from "@/components/forms/dialogs";
import { PageHeader } from "@/components/page-header";
import { SearchBox } from "@/components/search-box";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { ProjectStatus } from "@/lib/enums";
import { PROJECT_STATUS_LABEL } from "@/lib/constants";
import { formatDate, formatKRW } from "@/lib/format";
import { useDataset } from "@/data/session";
import { clientOptions, listProjects } from "@/data/queries";

export default function ProjectsView() {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <ProjectsContent />
    </Suspense>
  );
}

function ProjectsContent() {
  const sp: Record<string, string | undefined> = Object.fromEntries(useSearchParams());
  const statusParam = typeof sp.status === "string" ? sp.status.toUpperCase() : undefined;
  const status = (Object.keys(PROJECT_STATUS_LABEL) as ProjectStatus[]).find((s) => s === statusParam);
  const q = sp.q?.trim() || undefined;
  const db = useDataset();
  const [projects, clients] = [
    listProjects(db, status, q),
    clientOptions(db),
  ];
  return (
    <>
      <PageHeader
        title="프로젝트"
        description="프로젝트 번호로 견적서·계약서·청구서·세금계산서·구매내역서를 묶고 매출·지출·이익을 확인합니다."
        actions={<ProjectDialogButton clients={clients} />}
      />
      <div className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <FilterTabs
            active={status ?? "all"}
            items={[
              { label: "전체", value: "all", href: `/projects${q ? `?q=${encodeURIComponent(q)}` : ""}` },
              ...(Object.keys(PROJECT_STATUS_LABEL) as ProjectStatus[]).map((s) => ({
                label: PROJECT_STATUS_LABEL[s],
                value: s,
                href: `/projects?status=${s.toLowerCase()}${q ? `&q=${encodeURIComponent(q)}` : ""}`,
              })),
            ]}
          />
          <SearchBox defaultValue={q} placeholder="프로젝트 번호·이름·거래처" params={{ status: sp.status }} />
        </div>
        {projects.length === 0 ? (
          <EmptyState
            icon={<FolderKanban />}
            title={q ? `‘${q}’에 맞는 프로젝트가 없습니다` : "프로젝트가 없습니다"}
            action={q ? undefined : <ProjectDialogButton clients={clients} />}
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {projects.map((p) => {
              const profit = p.revenue - p.expense;
              const usage = p.budget ? Math.min(p.expense / p.budget, 1) : null;
              return (
                <Card key={p.id} className="gap-3">
                  <CardHeader className="gap-1">
                    <div className="flex items-start justify-between gap-2">
                      <CardTitle className="min-w-0 text-base">
                        {p.code ? (
                          <span className="num mb-0.5 block text-xs font-medium text-muted-foreground" data-testid="project-code">
                            {p.code}
                          </span>
                        ) : null}
                        <Link href={`/projects/view?id=${p.id}`} className="hover:underline">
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
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>문서 {p.documentCount}건</span>
                      {p.code ? (
                        <Link href={`/documents?project=${encodeURIComponent(p.code)}`} className="text-primary hover:underline">
                          문서 모아 보기
                        </Link>
                      ) : null}
                    </div>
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

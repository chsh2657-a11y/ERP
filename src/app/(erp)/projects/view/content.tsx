"use client";

import { ArrowLeft, Plus } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { NotFound } from "@/components/not-found";
import { Suspense } from "react";
import { DocumentStatusBadge, DocumentTypeBadge, ProjectStatusBadge } from "@/components/badges";
import { NewDocumentMenu } from "@/components/documents/new-document-menu";
import { DeleteButton } from "@/components/forms/delete-button";
import { ProjectDialogButton } from "@/components/forms/dialogs";
import { StatTile } from "@/components/stat-tile";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { DOCUMENT_TYPE_META, DOCUMENT_TYPES } from "@/lib/constants";
import { formatDate, formatKRW } from "@/lib/format";
import { useDataset } from "@/data/session";
import { clientOptions, getProjectDetail } from "@/data/queries";

export default function ProjectDetailView() {
  return (
    <>
      <Link href="/projects" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> 프로젝트 목록
      </Link>
      <Suspense fallback={<Skeleton className="h-[36rem]" />}>
        <ProjectDetail />
      </Suspense>
    </>
  );
}

function ProjectDetail() {
  const id = useSearchParams().get("id") ?? "";
  const db = useDataset();
  const [data, clients] = [
    getProjectDetail(db, id),
    clientOptions(db),
  ];
  if (!data) return <NotFound />;
  const p = data.project;
  const margin = data.revenue > 0 ? data.profit / data.revenue : null;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          {p.code ? (
            <p className="num text-sm font-medium text-muted-foreground" data-testid="project-detail-code">
              프로젝트 번호 {p.code}
            </p>
          ) : null}
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{p.name}</h1>
            <ProjectStatusBadge status={p.status} />
          </div>
          <p className="text-sm text-muted-foreground">
            {p.client ? (
              <Link href={`/clients/view?id=${p.client.id}`} className="hover:underline">
                {p.client.name}
              </Link>
            ) : (
              "거래처 미지정"
            )}{" "}
            · {formatDate(p.startDate)} ~ {formatDate(p.endDate)}
            {p.budget ? ` · 예산 ${formatKRW(p.budget)}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <NewDocumentMenu
            query={`&projectId=${p.id}${p.clientId ? `&clientId=${p.clientId}` : ""}`}
            purchaseQuery={`&projectId=${p.id}`}
          />
          <ProjectDialogButton project={p} clients={clients} />
          <DeleteButton kind="project" id={p.id} redirectTo="/projects" />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="매출(공급가액)" value={formatKRW(data.revenue)} hint={`수금 ${formatKRW(data.collected)}`} />
        <StatTile label="지출(공급가액)" value={formatKRW(data.expense)} />
        <StatTile label="이익" value={formatKRW(data.profit)} hint={margin != null ? `이익률 ${Math.round(margin * 100)}%` : undefined} />
        <StatTile label="미수금" value={formatKRW(data.outstanding)} />
      </div>
      {p.description ? <p className="whitespace-pre-wrap rounded-md bg-muted p-4 text-sm">{p.description}</p> : null}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle className="text-base">문서 {data.documents.length}</CardTitle>
          {p.code ? (
            <Link href={`/documents?project=${encodeURIComponent(p.code)}`} className="text-sm text-primary hover:underline">
              전체 문서 목록에서 보기
            </Link>
          ) : null}
        </CardHeader>
        <CardContent className="grid gap-x-8 gap-y-6 md:grid-cols-2">
          {DOCUMENT_TYPES.map((t) => {
            const docs = data.documents.filter((d) => d.type === t);
            const meta = DOCUMENT_TYPE_META[t];
            return (
              <section key={t} aria-labelledby={`pd-${t}`} data-testid={`project-docs-${meta.slug}`}>
                <div className="mb-1 flex items-center justify-between gap-2 border-b pb-2">
                  <h3 id={`pd-${t}`} className="flex items-center gap-2 text-sm font-medium">
                    <DocumentTypeBadge type={t} />
                    <span className="text-muted-foreground">{docs.length}건</span>
                  </h3>
                  <Button asChild size="sm" variant="ghost" className="h-7">
                    <Link href={`/documents/new?type=${meta.slug}&projectId=${p.id}${p.clientId && t !== "PURCHASE" ? `&clientId=${p.clientId}` : ""}`}>
                      <Plus /> 새 {meta.label}
                    </Link>
                  </Button>
                </div>
                {docs.length === 0 ? (
                  <p className="py-2 text-sm text-muted-foreground">없음</p>
                ) : (
                  <ul className="divide-y">
                    {docs.map((d) => (
                      <li key={d.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                        <span className="min-w-0">
                          <Link href={`/documents/view?id=${d.id}`} className="block truncate hover:underline">
                            {d.title}
                          </Link>
                          <span className="text-xs text-muted-foreground">
                            {d.number} · {formatDate(d.issueDate)}
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-2">
                          <span className="num">{formatKRW(d.totalAmount)}</span>
                          <DocumentStatusBadge status={d.status} type={d.type} />
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </CardContent>
      </Card>
      <div className="grid grid-cols-1 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">지출</CardTitle>
          </CardHeader>
          <CardContent>
            {data.expenses.length === 0 ? (
              <p className="text-sm text-muted-foreground">연결된 지출이 없습니다.</p>
            ) : (
              <ul className="divide-y">
                {data.expenses.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                    <span>
                      {e.description}
                      <span className="block text-xs text-muted-foreground">
                        {e.category} · {formatDate(e.spentAt)}
                      </span>
                    </span>
                    <span className="num">{formatKRW(e.totalAmount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

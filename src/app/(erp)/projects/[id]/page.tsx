import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DocumentStatusBadge, DocumentTypeBadge, ProjectStatusBadge } from "@/components/badges";
import { NewDocumentMenu } from "@/components/documents/new-document-menu";
import { DeleteButton } from "@/components/forms/delete-button";
import { ProjectDialogButton } from "@/components/forms/dialogs";
import { StatTile } from "@/components/stat-tile";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate, formatKRW } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { requireCompany } from "@/server/context";
import { getProjectDetail } from "@/server/queries";

export const metadata: Metadata = { title: "프로젝트 상세" };

export default function ProjectDetailPage({ params }: PageProps<"/projects/[id]">) {
  return (
    <>
      <Link href="/projects" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> 프로젝트 목록
      </Link>
      <Suspense fallback={<Skeleton className="h-[36rem]" />}>
        <ProjectDetail params={params} />
      </Suspense>
    </>
  );
}

async function ProjectDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { company } = await requireCompany();
  const [data, clients] = await Promise.all([
    getProjectDetail(company.id, id),
    prisma.client.findMany({ where: { companyId: company.id }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  if (!data) notFound();
  const p = data.project;
  const margin = data.revenue > 0 ? data.profit / data.revenue : null;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{p.name}</h1>
            <ProjectStatusBadge status={p.status} />
          </div>
          <p className="text-sm text-muted-foreground">
            {p.client ? (
              <Link href={`/clients/${p.client.id}`} className="hover:underline">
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
          <NewDocumentMenu query={`&projectId=${p.id}${p.clientId ? `&clientId=${p.clientId}` : ""}`} />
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
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">문서</CardTitle>
          </CardHeader>
          <CardContent>
            {data.documents.length === 0 ? (
              <p className="text-sm text-muted-foreground">연결된 문서가 없습니다.</p>
            ) : (
              <ul className="divide-y">
                {data.documents.map((d) => (
                  <li key={d.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                    <span className="flex min-w-0 items-center gap-2">
                      <DocumentTypeBadge type={d.type} />
                      <Link href={`/documents/${d.id}`} className="truncate hover:underline">
                        {d.title}
                      </Link>
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="num">{formatKRW(d.totalAmount)}</span>
                      <DocumentStatusBadge status={d.status} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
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

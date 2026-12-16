import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DocumentStatusBadge, DocumentTypeBadge, PaymentStateBadge, ProjectStatusBadge } from "@/components/badges";
import { NewDocumentMenu } from "@/components/documents/new-document-menu";
import { DeleteButton } from "@/components/forms/delete-button";
import { ClientDialogButton } from "@/components/forms/dialogs";
import { StatTile } from "@/components/stat-tile";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatBizNo, formatDate, formatKRW } from "@/lib/format";
import { requireCompany } from "@/server/context";
import { getClientDetail } from "@/server/queries";

export const metadata: Metadata = { title: "거래처 상세" };

export default function ClientDetailPage({ params }: PageProps<"/clients/[id]">) {
  return (
    <>
      <Link href="/clients" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> 거래처 목록
      </Link>
      <Suspense fallback={<Skeleton className="h-[36rem]" />}>
        <ClientDetail params={params} />
      </Suspense>
    </>
  );
}

async function ClientDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { company } = await requireCompany();
  const data = await getClientDetail(company.id, id);
  if (!data) notFound();
  const c = data.client;
  const info: [string, string | null][] = [
    ["사업자번호", formatBizNo(c.bizNo)],
    ["대표자", c.ceoName],
    ["담당자", c.contactName],
    ["연락처", c.phone],
    ["이메일", c.email],
    ["주소", c.address],
    ["업태/종목", [c.bizType, c.bizItem].filter(Boolean).join(" / ")],
  ];
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{c.name}</h1>
          <p className="text-sm text-muted-foreground">등록일 {formatDate(c.createdAt)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <NewDocumentMenu query={`&clientId=${c.id}`} />
          <ClientDialogButton
            client={{
              id: c.id,
              name: c.name,
              bizNo: c.bizNo,
              ceoName: c.ceoName,
              contactName: c.contactName,
              phone: c.phone,
              email: c.email,
              address: c.address,
              bizType: c.bizType,
              bizItem: c.bizItem,
              memo: c.memo,
            }}
          />
          <DeleteButton kind="client" id={c.id} redirectTo="/clients" />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile label="누적 매출(공급가액)" value={formatKRW(data.revenue)} />
        <StatTile label="수금액" value={formatKRW(data.collected)} />
        <StatTile label="미수금" value={formatKRW(data.outstanding)} />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">거래처 정보</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="space-y-2 text-sm">
              {info.map(([k, v]) => (
                <div key={k} className="grid grid-cols-[88px_1fr] gap-2">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="break-all">{v || "-"}</dd>
                </div>
              ))}
            </dl>
            {c.memo ? <p className="mt-4 whitespace-pre-wrap rounded-md bg-muted p-3 text-sm">{c.memo}</p> : null}
            {data.client.projects.length ? (
              <div className="mt-4 space-y-2">
                <p className="text-sm font-medium">프로젝트</p>
                {data.client.projects.map((p) => (
                  <Link key={p.id} href={`/projects/${p.id}`} className="flex items-center justify-between text-sm hover:underline">
                    {p.name} <ProjectStatusBadge status={p.status} />
                  </Link>
                ))}
              </div>
            ) : null}
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">문서 이력</CardTitle>
          </CardHeader>
          <CardContent>
            {data.documents.length === 0 ? (
              <p className="text-sm text-muted-foreground">아직 문서가 없습니다.</p>
            ) : (
              <ul className="divide-y">
                {data.documents.map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <span className="flex min-w-0 items-center gap-2">
                      <DocumentTypeBadge type={d.type} />
                      <Link href={`/documents/${d.id}`} className="truncate text-sm font-medium hover:underline">
                        {d.title}
                      </Link>
                    </span>
                    <span className="flex items-center gap-2 text-sm">
                      <span className="text-muted-foreground">{formatDate(d.issueDate)}</span>
                      <span className="num">{formatKRW(d.totalAmount)}</span>
                      <DocumentStatusBadge status={d.status} />
                      <PaymentStateBadge state={d.state} />
                    </span>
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

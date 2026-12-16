import { ArrowLeft, GitBranch } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DocumentStatusBadge, DocumentTypeBadge, PaymentStateBadge } from "@/components/badges";
import { DocumentActions } from "@/components/documents/document-actions";
import { DocumentPreview } from "@/components/documents/document-preview";
import { PaymentPanel } from "@/components/documents/payment-panel";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { BILLABLE_TYPES, DOCUMENT_TYPE_META } from "@/lib/constants";
import { formatDate } from "@/lib/format";
import { requireCompany } from "@/server/context";
import { getDocumentDetail } from "@/server/queries";

export const metadata: Metadata = { title: "문서 상세" };

export default function DocumentDetailPage({ params }: PageProps<"/documents/[id]">) {
  return (
    <>
      <Link href="/documents" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> 문서 목록
      </Link>
      <Suspense fallback={<Skeleton className="h-[48rem]" />}>
        <DocumentDetail params={params} />
      </Suspense>
    </>
  );
}

async function DocumentDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { company } = await requireCompany();
  const detail = await getDocumentDetail(company.id, id);
  if (!detail) notFound();
  const { view, meta } = detail;
  const billable = BILLABLE_TYPES.includes(meta.type);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <DocumentTypeBadge type={meta.type} />
            <DocumentStatusBadge status={meta.status} />
            {billable ? <PaymentStateBadge state={detail.state} /> : null}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">{view.title}</h1>
          <p className="text-sm text-muted-foreground">
            {meta.number} · 작성 {formatDate(view.issueDate)}
            {meta.issuedAt ? ` · 발행 ${formatDate(meta.issuedAt, "yyyy-MM-dd HH:mm")}` : ""}
            {meta.project ? (
              <>
                {" · "}
                <Link href={`/projects/${meta.project.id}`} className="underline-offset-4 hover:underline">
                  {meta.project.name}
                </Link>
              </>
            ) : null}
          </p>
        </div>
        <DocumentActions
          id={meta.id}
          type={meta.type}
          status={meta.status}
          number={meta.number}
          title={view.title}
          clientEmail={meta.clientEmail}
          shareToken={meta.shareToken}
          hasPayments={detail.payments.length > 0}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="rounded-lg bg-muted/40 p-2 sm:p-6">
          <DocumentPreview doc={view} className="shadow-md" />
        </div>

        <div className="space-y-6">
          {billable ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">수금</CardTitle>
              </CardHeader>
              <CardContent>
                {meta.linkedInvoice ? (
                  <p className="text-sm text-muted-foreground">
                    청구서에서 전환된 세금계산서입니다. 매출·수금은 원 청구서{" "}
                    <Link href={`/documents/${meta.linkedInvoice.id}`} className="font-medium text-primary underline-offset-4 hover:underline">
                      {meta.linkedInvoice.number}
                    </Link>
                    에서 한 번만 집계됩니다.
                  </p>
                ) : (
                  <PaymentPanel
                    documentId={meta.id}
                    total={view.totalAmount}
                    paid={detail.paid}
                    outstanding={detail.outstanding}
                    payments={detail.payments}
                    canAdd={meta.status === "ISSUED"}
                  />
                )}
              </CardContent>
            </Card>
          ) : null}

          {meta.type === "CONTRACT" ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">서명 현황</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-sm">
                <p>공급자: {view.supplierSignature ? "서명 완료" : "미서명"}</p>
                <p>
                  수급자:{" "}
                  {view.clientSignature
                    ? `서명 완료 (${view.clientSignerName ?? ""}${view.clientSignedAt ? `, ${formatDate(view.clientSignedAt, "yyyy-MM-dd HH:mm")}` : ""})`
                    : meta.status === "ISSUED"
                      ? "미서명 — ‘서명 요청 링크’를 보내세요"
                      : "미서명 — 발행 후 서명 요청 가능"}
                </p>
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <GitBranch className="size-4" aria-hidden /> 문서 흐름
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {meta.source ? (
                <p>
                  원본:{" "}
                  <Link className="text-primary hover:underline" href={`/documents/${meta.source.id}`}>
                    {DOCUMENT_TYPE_META[meta.source.type].label} {meta.source.number}
                  </Link>
                </p>
              ) : null}
              {meta.derivatives.length ? (
                <ul className="space-y-1">
                  {meta.derivatives.map((d) => (
                    <li key={d.id} className="flex items-center justify-between gap-2">
                      <Link className="text-primary hover:underline" href={`/documents/${d.id}`}>
                        → {DOCUMENT_TYPE_META[d.type].label} {d.number}
                      </Link>
                      <DocumentStatusBadge status={d.status} />
                    </li>
                  ))}
                </ul>
              ) : null}
              {!meta.source && !meta.derivatives.length ? (
                <p className="text-muted-foreground">
                  {meta.type === "QUOTE" ? "‘더 보기 → 다른 문서로 전환’으로 계약서·청구서를 만들 수 있어요." : "연결된 문서가 없습니다."}
                </p>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

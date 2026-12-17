"use client";

import { ArrowLeft, GitBranch } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { NotFound } from "@/components/not-found";
import { DocumentStatusBadge, DocumentTypeBadge, PaymentStateBadge } from "@/components/badges";
import { DocumentActions } from "@/components/documents/document-actions";
import { DocumentPreview } from "@/components/documents/document-preview";
import { EtaxPanel } from "@/components/etax/etax-panel";
import { useNavHint } from "@/components/app-shell/nav-hint";
import { PaymentPanel } from "@/components/documents/payment-panel";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { BILLABLE_TYPES, DOCUMENT_TYPE_META } from "@/lib/constants";
import { formatDate } from "@/lib/format";
import { useDataset } from "@/data/session";
import { getDocumentDetail } from "@/data/queries";

export default function DocumentDetailView() {
  return (
    <Suspense fallback={<Skeleton className="h-[48rem]" />}>
      <DocumentDetail />
    </Suspense>
  );
}

function DocumentDetail() {
  const id = useSearchParams().get("id") ?? "";
  const db = useDataset();
  const detail = getDocumentDetail(db, id);
  useNavHint(detail ? DOCUMENT_TYPE_META[detail.meta.type].route : null);
  if (!detail) return <NotFound />;
  const { view, meta } = detail;
  const billable = BILLABLE_TYPES.includes(meta.type);

  const typeMeta = DOCUMENT_TYPE_META[meta.type];
  return (
    <div className="space-y-6">
      <Link href={typeMeta.route} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> {typeMeta.label} 목록
      </Link>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <DocumentTypeBadge type={meta.type} />
            <DocumentStatusBadge status={meta.status} type={meta.type} />
            {billable ? <PaymentStateBadge state={detail.state} /> : null}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">{view.title}</h1>
          <p className="text-sm text-muted-foreground">
            {meta.number} · {meta.type === "PURCHASE" ? "구매" : "작성"} {formatDate(view.issueDate)}
            {meta.issuedAt ? ` · ${meta.type === "PURCHASE" ? "확정" : "발행"} ${formatDate(meta.issuedAt, "yyyy-MM-dd HH:mm")}` : ""}
            {meta.project ? (
              <>
                {" · 프로젝트 "}
                <Link href={`/projects/view?id=${meta.project.id}`} className="underline-offset-4 hover:underline" data-testid="doc-project-link">
                  {meta.project.code ? <span className="num font-medium">{meta.project.code} </span> : null}
                  {meta.project.name}
                </Link>
              </>
            ) : null}
          </p>
        </div>
        <DocumentActions
          doc={view}
          id={meta.id}
          type={meta.type}
          status={meta.status}
          number={meta.number}
          title={view.title}
          clientEmail={meta.clientEmail}
          hasPayments={detail.payments.length > 0}
          needsClientSignature={meta.type === "CONTRACT" && meta.status === "ISSUED" && !view.clientSignature}
          signerName={view.client?.ceoName}
          etaxLocked={Boolean(meta.etax && meta.etax.state !== "failed")}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="rounded-lg bg-muted/40 p-2 sm:p-6">
          <DocumentPreview doc={view} className="shadow-md" />
        </div>

        <div className="space-y-6">
          {meta.type === "TAX_INVOICE" ? (
            <EtaxPanel
              documentId={meta.id}
              status={meta.status}
              etax={meta.etax}
              enabled={meta.etaxEnabled}
              clientEmail={meta.clientEmail ?? view.client?.email ?? null}
            />
          ) : null}
          {billable ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">수금</CardTitle>
              </CardHeader>
              <CardContent>
                {meta.linkedInvoice ? (
                  <p className="text-sm text-muted-foreground">
                    청구서에서 전환된 세금계산서입니다. 매출·수금은 원 청구서{" "}
                    <Link href={`/documents/view?id=${meta.linkedInvoice.id}`} className="font-medium text-primary underline-offset-4 hover:underline">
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

          {meta.type === "PURCHASE" ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">매입 집계</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-sm">
                <p>
                  {meta.status === "ISSUED"
                    ? "확정된 구매내역서는 지출·프로젝트 이익·리포트에 매입으로 집계됩니다."
                    : meta.status === "DRAFT"
                      ? "‘확정하기’를 누르면 지출·프로젝트 이익·리포트에 매입으로 집계됩니다."
                      : "취소된 구매내역서는 집계에서 빠집니다."}
                </p>
                <p className="text-muted-foreground">
                  매입 세금계산서: {view.taxInvoiceReceived ? "받음 — 부가세 리포트의 매입세액에 포함" : "받지 않음 — 매입세액 공제 대상에서 제외"}
                </p>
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
                      ? "미서명 — ‘대면 서명 받기’로 서명을 받으세요"
                      : "미서명 — 발행 후 서명 가능"}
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
                  <Link className="text-primary hover:underline" href={`/documents/view?id=${meta.source.id}`}>
                    {DOCUMENT_TYPE_META[meta.source.type].label} {meta.source.number}
                  </Link>
                </p>
              ) : null}
              {meta.derivatives.length ? (
                <ul className="space-y-1">
                  {meta.derivatives.map((d) => (
                    <li key={d.id} className="flex items-center justify-between gap-2">
                      <Link className="text-primary hover:underline" href={`/documents/view?id=${d.id}`}>
                        → {DOCUMENT_TYPE_META[d.type].label} {d.number}
                      </Link>
                      <DocumentStatusBadge status={d.status} type={d.type} />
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

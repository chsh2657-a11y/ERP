import { CircleCheck, Clock, Hourglass, OctagonExclamationPoint } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { DocumentTypeBadge, PaymentStateBadge } from "@/components/badges";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PAYMENT_METHOD_LABEL } from "@/lib/constants";
import { formatDate, formatKRW } from "@/lib/format";
import { requireCompany } from "@/server/context";
import { getReceivables } from "@/server/queries";

export const metadata: Metadata = { title: "수금·미수금" };

const BUCKET_ICON = {
  current: { icon: Clock, color: "var(--status-good)" },
  d30: { icon: Hourglass, color: "var(--status-warning)" },
  d60: { icon: OctagonExclamationPoint, color: "var(--status-serious)" },
  d61: { icon: OctagonExclamationPoint, color: "var(--status-critical)" },
} as const;

export default function ReceivablesPage() {
  return (
    <>
      <PageHeader title="수금·미수금" description="발행된 청구서·세금계산서의 미수금과 연체 현황, 최근 입금 내역입니다." />
      <Suspense fallback={<Skeleton className="h-[32rem]" />}>
        <ReceivablesContent />
      </Suspense>
    </>
  );
}

async function ReceivablesContent() {
  const { company } = await requireCompany();
  const data = await getReceivables(company.id);
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Card className="gap-1 p-5 xl:col-span-1">
          <p className="text-sm text-muted-foreground">미수금 합계</p>
          <p className="text-2xl font-semibold">{formatKRW(data.totalOutstanding)}</p>
          <p className="text-xs text-muted-foreground">{data.open.length}건</p>
        </Card>
        {data.buckets.map((b) => {
          const cfg = BUCKET_ICON[b.key as keyof typeof BUCKET_ICON];
          const Icon = cfg.icon;
          return (
            <Card key={b.key} className="gap-1 p-5">
              <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Icon className="size-4" style={{ color: cfg.color }} aria-hidden />
                {b.label}
              </p>
              <p className="num text-xl font-semibold">{formatKRW(b.amount)}</p>
              <p className="text-xs text-muted-foreground">{b.count}건</p>
            </Card>
          );
        })}
      </div>

      <Card className="gap-0 overflow-hidden py-0">
        <CardHeader className="py-4">
          <CardTitle className="text-base">미수 문서</CardTitle>
          <CardDescription>연체일이 긴 순서 · 문서를 열어 입금을 등록하세요.</CardDescription>
        </CardHeader>
        {data.open.length === 0 ? (
          <div className="p-6">
            <EmptyState icon={<CircleCheck />} title="미수금이 없습니다" description="모든 청구가 정산되었습니다." />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead>문서</TableHead>
                <TableHead className="hidden md:table-cell">거래처</TableHead>
                <TableHead className="hidden sm:table-cell">결제기한</TableHead>
                <TableHead className="text-right">청구액</TableHead>
                <TableHead className="hidden text-right lg:table-cell">입금액</TableHead>
                <TableHead className="text-right">미수금</TableHead>
                <TableHead className="text-right">상태</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.open.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <DocumentTypeBadge type={r.type} />
                      <Link href={`/documents/${r.id}`} className="font-medium hover:underline">
                        {r.number}
                      </Link>
                    </div>
                    <span className="block max-w-64 truncate text-xs text-muted-foreground">{r.title}</span>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">{r.clientName}</TableCell>
                  <TableCell className="hidden sm:table-cell">
                    {formatDate(r.dueDate)}
                    {r.overdueDays > 0 ? <span className="block text-xs text-muted-foreground">{r.overdueDays}일 경과</span> : null}
                  </TableCell>
                  <TableCell className="num text-right">{formatKRW(r.totalAmount)}</TableCell>
                  <TableCell className="num hidden text-right lg:table-cell">{formatKRW(r.paid)}</TableCell>
                  <TableCell className="num text-right font-medium">{formatKRW(r.outstanding)}</TableCell>
                  <TableCell className="text-right">
                    <PaymentStateBadge state={r.state} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">최근 입금</CardTitle>
        </CardHeader>
        <CardContent>
          {data.payments.length === 0 ? (
            <p className="text-sm text-muted-foreground">입금 내역이 없습니다.</p>
          ) : (
            <ul className="divide-y">
              {data.payments.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                  <span>
                    <Link href={`/documents/${p.document.id}`} className="font-medium hover:underline">
                      {p.document.clientName}
                    </Link>
                    <span className="ml-2 text-muted-foreground">
                      {p.document.number} · {PAYMENT_METHOD_LABEL[p.method]}
                      {p.memo ? ` · ${p.memo}` : ""}
                    </span>
                  </span>
                  <span className="flex items-center gap-3">
                    <span className="text-muted-foreground">{formatDate(p.paidAt)}</span>
                    <span className="num font-medium">{formatKRW(p.amount)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

"use client";

import { useSearchParams } from "next/navigation";
import { Receipt } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState } from "@/components/empty-state";
import { DeleteButton } from "@/components/forms/delete-button";
import { ExpenseDialogButton } from "@/components/forms/dialogs";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, formatKRW } from "@/lib/format";
import { useDataset } from "@/data/session";
import { clientOptions, listExpenses, projectOptions } from "@/data/queries";

export default function ExpensesView() {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <ExpensesContent />
    </Suspense>
  );
}

function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function ExpensesContent() {
  const sp: Record<string, string | undefined> = Object.fromEntries(useSearchParams());
  const now = new Date();
  const current = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const month = typeof sp.month === "string" && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : current;
  const db = useDataset();
  const [data, projects, vendors] = [
    listExpenses(db, month),
    projectOptions(db),
    clientOptions(db),
  ];
  const [y, m] = month.split("-");
  return (
    <>
      <PageHeader
        title="지출"
        description="매입·경비를 기록하면 프로젝트 손익과 부가세 매입세액에 반영됩니다."
        actions={<ExpenseDialogButton projects={projects} vendors={vendors} />}
      />
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href={`/expenses?month=${shiftMonth(month, -1)}`}>← 이전 달</Link>
            </Button>
            <span className="min-w-28 text-center font-medium">
              {y}년 {Number(m)}월
            </span>
            <Button asChild variant="outline" size="sm">
              <Link href={`/expenses?month=${shiftMonth(month, 1)}`}>다음 달 →</Link>
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">
            합계 <strong className="num text-foreground">{formatKRW(data.total)}</strong> · 공제 가능 매입세액{" "}
            <strong className="num text-foreground">{formatKRW(data.deductibleVat)}</strong>
          </p>
        </div>
        {data.purchaseCount ? (
          <p className="rounded-md border bg-card px-3 py-2 text-sm" data-testid="expense-purchases">
            이 달에 확정된 구매내역서 <strong className="num">{data.purchaseCount}건</strong> ·{" "}
            <strong className="num">{formatKRW(data.purchaseTotal)}</strong>
            <span className="text-muted-foreground"> — 프로젝트 이익과 부가세 리포트에 함께 집계됩니다. </span>
            <Link href="/purchases" className="text-primary hover:underline">
              구매내역서 보기
            </Link>
          </p>
        ) : null}
        {data.byCategory.length ? (
          <div className="flex flex-wrap gap-2 text-xs">
            {data.byCategory.map((c) => (
              <span key={c.category} className="rounded-md border bg-card px-2 py-1">
                {c.category} <span className="num font-medium">{formatKRW(c.amount)}</span>
              </span>
            ))}
          </div>
        ) : null}
        {data.rows.length === 0 ? (
          <EmptyState icon={<Receipt />} title="이 달의 지출이 없습니다" action={<ExpenseDialogButton projects={projects} vendors={vendors} />} />
        ) : (
          <Card className="gap-0 overflow-hidden py-0">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead>지출일</TableHead>
                  <TableHead>내용</TableHead>
                  <TableHead className="hidden md:table-cell">분류</TableHead>
                  <TableHead className="hidden lg:table-cell">프로젝트 / 매입처</TableHead>
                  <TableHead className="text-right">합계</TableHead>
                  <TableHead className="hidden text-right sm:table-cell">세액</TableHead>
                  <TableHead className="w-12" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.rows.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell className="text-muted-foreground">{formatDate(e.spentAt, "MM-dd")}</TableCell>
                    <TableCell className="font-medium">
                      {e.description}
                      {e.memo ? <span className="block text-xs font-normal text-muted-foreground">{e.memo}</span> : null}
                    </TableCell>
                    <TableCell className="hidden md:table-cell">{e.category}</TableCell>
                    <TableCell className="hidden lg:table-cell text-muted-foreground">
                      {[e.project?.name, e.vendor?.name].filter(Boolean).join(" / ") || "-"}
                    </TableCell>
                    <TableCell className="num text-right">{formatKRW(e.totalAmount)}</TableCell>
                    <TableCell className="num hidden text-right sm:table-cell">
                      {e.hasTaxInvoice ? formatKRW(e.vatAmount) : <span className="text-muted-foreground">공제 없음</span>}
                    </TableCell>
                    <TableCell>
                      <DeleteButton kind="expense" id={e.id} iconOnly />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        )}
      </div>
    </>
  );
}

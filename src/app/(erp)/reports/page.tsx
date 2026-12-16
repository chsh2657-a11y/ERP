import { Download, Info } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { StatTile } from "@/components/stat-tile";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatKRW, formatNumber } from "@/lib/format";
import { requireCompany } from "@/server/context";
import { getYearReport } from "@/server/queries";

export const metadata: Metadata = { title: "리포트·부가세" };

export default function ReportsPage({ searchParams }: PageProps<"/reports">) {
  return (
    <Suspense fallback={<Skeleton className="h-[40rem]" />}>
      <ReportsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function ReportsContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const thisYear = new Date().getFullYear();
  const year = typeof sp.year === "string" && /^\d{4}$/.test(sp.year) ? Number(sp.year) : thisYear;
  const { company } = await requireCompany();
  const r = await getYearReport(company.id, year);
  return (
    <>
      <PageHeader
        title="리포트·부가세"
        description="월별 매출·매입과 부가가치세 신고 기간별 예상 납부세액을 집계합니다."
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href={`/reports?year=${year - 1}`}>← {year - 1}</Link>
            </Button>
            <span className="px-2 font-semibold">{year}년</span>
            <Button asChild variant="outline" size="sm">
              <Link href={`/reports?year=${year + 1}`}>{year + 1} →</Link>
            </Button>
            <Button asChild size="sm">
              <a href={`/api/reports/export?year=${year}`}>
                <Download /> CSV(엑셀)
              </a>
            </Button>
          </>
        }
      />
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatTile label="연 매출(공급가액)" value={formatKRW(r.totals.salesSupply)} />
          <StatTile label="연 지출(공급가액)" value={formatKRW(r.totals.purchaseSupply)} />
          <StatTile label="영업이익(추정)" value={formatKRW(r.totals.profit)} />
          <StatTile label="수금액" value={formatKRW(r.totals.collected)} />
        </div>

        <div>
          <h2 className="mb-3 text-lg font-semibold">부가가치세 신고 기간별 요약</h2>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {r.periods.map((p) => (
              <Card key={p.label} className="gap-2 p-5">
                <div className="flex items-baseline justify-between">
                  <p className="font-medium">{p.label}</p>
                  <p className="text-xs text-muted-foreground">{p.range}</p>
                </div>
                <dl className="space-y-1 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">매출세액</dt>
                    <dd className="num">{formatKRW(p.salesVat)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">매입세액(공제)</dt>
                    <dd className="num">− {formatKRW(p.purchaseVat)}</dd>
                  </div>
                  <div className="flex justify-between border-t pt-1 font-semibold">
                    <dt>{p.payable >= 0 ? "납부 예상" : "환급 예상"}</dt>
                    <dd className="num">{formatKRW(Math.abs(p.payable))}</dd>
                  </div>
                </dl>
              </Card>
            ))}
          </div>
          <p className="mt-2 flex items-start gap-1.5 text-xs text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            발행된 청구서·세금계산서의 세액과 세금계산서를 수취한 지출의 세액만 반영한 추정치입니다. 실제 신고는 홈택스 자료와
            세무 전문가 확인을 거치세요.
          </p>
        </div>

        <Card className="gap-0 overflow-hidden py-0">
          <CardHeader className="py-4">
            <CardTitle className="text-base">월별 손익</CardTitle>
            <CardDescription>단위: 원</CardDescription>
          </CardHeader>
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead>월</TableHead>
                <TableHead className="text-right">매출 공급가액</TableHead>
                <TableHead className="text-right">매출세액</TableHead>
                <TableHead className="text-right">매입 공급가액</TableHead>
                <TableHead className="text-right">매입세액</TableHead>
                <TableHead className="text-right">수금액</TableHead>
                <TableHead className="text-right">영업이익</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {r.months.map((m) => (
                <TableRow key={m.month}>
                  <TableCell>{m.month}월</TableCell>
                  <TableCell className="num text-right">{formatNumber(m.salesSupply)}</TableCell>
                  <TableCell className="num text-right">{formatNumber(m.salesVat)}</TableCell>
                  <TableCell className="num text-right">{formatNumber(m.purchaseSupply)}</TableCell>
                  <TableCell className="num text-right">{formatNumber(m.purchaseVat)}</TableCell>
                  <TableCell className="num text-right">{formatNumber(m.collected)}</TableCell>
                  <TableCell className="num text-right font-medium">{formatNumber(m.profit)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell className="font-semibold">합계</TableCell>
                <TableCell className="num text-right">{formatNumber(r.totals.salesSupply)}</TableCell>
                <TableCell className="num text-right">{formatNumber(r.totals.salesVat)}</TableCell>
                <TableCell className="num text-right">{formatNumber(r.totals.purchaseSupply)}</TableCell>
                <TableCell className="num text-right">{formatNumber(r.totals.purchaseVat)}</TableCell>
                <TableCell className="num text-right">{formatNumber(r.totals.collected)}</TableCell>
                <TableCell className="num text-right font-semibold">{formatNumber(r.totals.profit)}</TableCell>
              </TableRow>
            </TableFooter>
          </Table>
        </Card>
      </div>
    </>
  );
}

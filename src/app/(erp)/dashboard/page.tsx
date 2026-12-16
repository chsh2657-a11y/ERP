import { AlarmClock, CircleCheck, FileText, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { DocumentStatusBadge, DocumentTypeBadge, PaymentStateBadge } from "@/components/badges";
import { BarList } from "@/components/dashboard/bar-list";
import { RevenueChart } from "@/components/dashboard/revenue-chart";
import { NewDocumentMenu } from "@/components/documents/new-document-menu";
import { EmptyState } from "@/components/empty-state";
import { DOCUMENT_TYPE_META } from "@/lib/constants";
import { PageHeader } from "@/components/page-header";
import { StatTile } from "@/components/stat-tile";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PROJECT_STATUS_LABEL } from "@/lib/constants";
import { formatCompactKRW, formatDate, formatKRW } from "@/lib/format";
import { requireCompany } from "@/server/context";
import { getDashboard } from "@/server/queries";

export const metadata: Metadata = { title: "대시보드" };

export default function DashboardPage() {
  return (
    <>
      <PageHeader title="대시보드" description="이번 달 매출·수금 현황과 처리할 일을 한눈에 확인하세요." actions={<NewDocumentMenu />} />
      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardContent />
      </Suspense>
    </>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-32" />
        ))}
      </div>
      <Skeleton className="h-96" />
    </div>
  );
}

async function DashboardContent() {
  const { company } = await requireCompany();
  const data = await getDashboard(company.id);
  const { kpi } = data;
  const delta = kpi.revenueLast > 0 ? (kpi.revenueThis - kpi.revenueLast) / kpi.revenueLast : null;
  const needsSetup = !company.bizNo || !company.bankAccount;

  return (
    <div className="space-y-6">
      {needsSetup ? (
        <Card className="border-primary/30 bg-primary/5">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <p>
              <strong>사업자 정보를 먼저 등록하세요.</strong> 사업자등록번호와 입금 계좌가 문서에 자동으로 들어갑니다.
            </p>
            <Link href="/settings" className="font-medium text-primary underline-offset-4 hover:underline">
              설정으로 이동 →
            </Link>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="이번 달 매출"
          value={formatKRW(kpi.revenueThis)}
          delta={delta}
          hint="지난달 대비 · 공급가액"
          icon={<FileText className="size-4" aria-hidden />}
        />
        <StatTile
          label="이번 달 수금"
          value={formatKRW(kpi.collectedThis)}
          hint="입금 등록 기준"
          icon={<CircleCheck className="size-4" aria-hidden />}
        />
        <StatTile
          label="미수금 잔액"
          value={formatKRW(kpi.outstanding)}
          hint={
            kpi.overdueCount > 0 ? (
              <span className="inline-flex items-center gap-1">
                <AlarmClock className="size-3.5" style={{ color: "var(--status-critical)" }} aria-hidden />
                연체 {kpi.overdueCount}건 · {formatCompactKRW(kpi.overdueAmount)}원
              </span>
            ) : (
              "연체 없음"
            )
          }
          icon={<Wallet className="size-4" aria-hidden />}
        />
        <StatTile
          label="이번 달 영업이익(추정)"
          value={formatKRW(kpi.profitThis)}
          hint={`매출 − 지출 ${formatCompactKRW(kpi.expenseThis)}원`}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>최근 12개월 추이</CardTitle>
            <CardDescription>발행된 청구서·세금계산서의 공급가액, 지출 공급가액, 실제 수금액</CardDescription>
          </CardHeader>
          <CardContent>
            <RevenueChart data={data.months} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>미결제 알림</CardTitle>
            <CardDescription>결제기한이 가까운 순</CardDescription>
          </CardHeader>
          <CardContent>
            {data.unpaid.length === 0 ? (
              <EmptyState title="미수금이 없습니다" description="발행한 청구서가 모두 입금되었어요." />
            ) : (
              <ul className="divide-y">
                {data.unpaid.map((d) => (
                  <li key={d.id}>
                    <Link href={`/documents/${d.id}`} className="flex items-center justify-between gap-3 py-2.5 hover:bg-muted/40">
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{d.clientName}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {d.number} · 기한 {formatDate(d.dueDate)}
                        </span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-1">
                        <span className="num text-sm font-medium">{formatKRW(d.outstanding)}</span>
                        <PaymentStateBadge state={d.state} />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <Link href="/receivables" className="mt-3 inline-block text-sm text-primary underline-offset-4 hover:underline">
              수금 관리로 이동 →
            </Link>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>최근 문서</CardTitle>
          </CardHeader>
          <CardContent>
            {data.recent.length === 0 ? (
              <EmptyState title="아직 문서가 없습니다" description="첫 견적서를 만들어 보세요." action={<NewDocumentMenu />} />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <tbody>
                    {data.recent.map((d) => (
                      <tr key={d.id} className="border-b last:border-0">
                        <td className="hidden py-2.5 pr-3 sm:table-cell">
                          <DocumentTypeBadge type={d.type} />
                        </td>
                        <td className="py-2.5 pr-3 break-keep">
                          <Link href={`/documents/${d.id}`} className="font-medium hover:underline">
                            {d.title}
                          </Link>
                          <span className="block text-xs text-muted-foreground">
                            <span className="sm:hidden">{DOCUMENT_TYPE_META[d.type].label} · </span>
                            {d.number} · {d.client?.name ?? "거래처 미지정"}
                          </span>
                        </td>
                        <td className="hidden py-2.5 pr-3 text-muted-foreground sm:table-cell">{formatDate(d.issueDate)}</td>
                        <td className="num py-2.5 text-right whitespace-nowrap sm:pr-3">{formatKRW(d.totalAmount)}</td>
                        <td className="hidden py-2.5 text-right sm:table-cell">
                          <DocumentStatusBadge status={d.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>거래처별 매출 Top 5</CardTitle>
              <CardDescription>최근 12개월 · 공급가액</CardDescription>
            </CardHeader>
            <CardContent>
              {data.topClients.length ? <BarList items={data.topClients} /> : <p className="text-sm text-muted-foreground">데이터가 없습니다.</p>}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>영업 지표</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-muted-foreground">견적 전환율</p>
                <p className="text-xl font-semibold">{Math.round(kpi.quoteConversion * 100)}%</p>
                <p className="text-xs text-muted-foreground">발행 견적 {kpi.quoteCount}건 중</p>
              </div>
              <div>
                <p className="text-muted-foreground">거래처</p>
                <p className="text-xl font-semibold">{kpi.clientCount}곳</p>
                <p className="text-xs text-muted-foreground">작성중 문서 {kpi.draftCount}건</p>
              </div>
              {(["IN_PROGRESS", "COMPLETED", "ON_HOLD"] as const).map((s) => (
                <div key={s}>
                  <p className="text-muted-foreground">프로젝트 {PROJECT_STATUS_LABEL[s]}</p>
                  <p className="text-xl font-semibold">{data.projects[s] ?? 0}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

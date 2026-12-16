import { FileText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { DocumentStatusBadge, DocumentTypeBadge, PaymentStateBadge } from "@/components/badges";
import { NewDocumentMenu } from "@/components/documents/new-document-menu";
import { EmptyState } from "@/components/empty-state";
import { FilterTabs } from "@/components/filter-tabs";
import { PageHeader } from "@/components/page-header";
import { SearchBox } from "@/components/search-box";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { DocumentStatus } from "@/generated/prisma/enums";
import { DOCUMENT_STATUS_LABEL, DOCUMENT_TYPE_META, DOCUMENT_TYPES, documentTypeFromSlug } from "@/lib/constants";
import { formatDate, formatKRW } from "@/lib/format";
import { requireCompany } from "@/server/context";
import { listDocuments } from "@/server/queries";

export const metadata: Metadata = { title: "문서" };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default function DocumentsPage({ searchParams }: PageProps<"/documents">) {
  return (
    <>
      <PageHeader title="문서" description="견적서·청구서·계약서·세금계산서를 한 곳에서 관리합니다." actions={<NewDocumentMenu />} />
      <Suspense fallback={<Skeleton className="h-[32rem]" />}>
        <DocumentsContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function DocumentsContent({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const typeSlug = one(sp.type);
  const type = documentTypeFromSlug(typeSlug);
  const statusParam = one(sp.status)?.toUpperCase();
  const status = (["DRAFT", "ISSUED", "CANCELED"] as const).find((s) => s === statusParam) as DocumentStatus | undefined;
  const q = one(sp.q)?.trim() || undefined;
  const page = Number(one(sp.page)) || 1;

  const { company } = await requireCompany();
  const data = await listDocuments(company.id, { type, status, q, page });

  const qs = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const merged = { type: typeSlug, status: one(sp.status), q, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    return `/documents${p.size ? `?${p}` : ""}`;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <FilterTabs
          active={type ? DOCUMENT_TYPE_META[type].slug : "all"}
          items={[
            { label: "전체", value: "all", href: qs({ type: undefined, page: undefined }) },
            ...DOCUMENT_TYPES.map((t) => ({
              label: DOCUMENT_TYPE_META[t].label,
              value: DOCUMENT_TYPE_META[t].slug,
              href: qs({ type: DOCUMENT_TYPE_META[t].slug, page: undefined }),
            })),
          ]}
        />
        <div className="flex flex-wrap items-center gap-2">
          <FilterTabs
            active={status ?? "all"}
            items={[
              { label: "모든 상태", value: "all", href: qs({ status: undefined, page: undefined }) },
              ...(["DRAFT", "ISSUED", "CANCELED"] as const).map((s) => ({
                label: DOCUMENT_STATUS_LABEL[s],
                value: s,
                href: qs({ status: s.toLowerCase(), page: undefined }),
              })),
            ]}
          />
          <SearchBox defaultValue={q} placeholder="제목·번호·거래처 검색" params={{ type: typeSlug, status: one(sp.status) }} />
        </div>
      </div>

      {data.rows.length === 0 ? (
        <EmptyState
          icon={<FileText />}
          title={q ? "검색 결과가 없습니다" : "문서가 없습니다"}
          description={q ? "다른 검색어로 시도해 보세요." : "새 문서를 만들어 거래를 시작하세요."}
          action={<NewDocumentMenu />}
        />
      ) : (
        <Card className="gap-0 overflow-hidden py-0">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead className="w-28">유형</TableHead>
                <TableHead>건명 / 번호</TableHead>
                <TableHead className="hidden md:table-cell">거래처</TableHead>
                <TableHead className="hidden sm:table-cell">작성일</TableHead>
                <TableHead className="text-right">합계</TableHead>
                <TableHead className="text-right">상태</TableHead>
                <TableHead className="hidden text-right lg:table-cell">수금</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.rows.map((d) => (
                <TableRow key={d.id}>
                  <TableCell>
                    <DocumentTypeBadge type={d.type} />
                  </TableCell>
                  <TableCell className="max-w-72">
                    <Link href={`/documents/${d.id}`} className="block truncate font-medium hover:underline">
                      {d.title}
                    </Link>
                    <span className="text-xs text-muted-foreground">{d.number}</span>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">{d.clientName ?? "-"}</TableCell>
                  <TableCell className="hidden text-muted-foreground sm:table-cell">{formatDate(d.issueDate)}</TableCell>
                  <TableCell className="num text-right">{formatKRW(d.totalAmount)}</TableCell>
                  <TableCell className="text-right">
                    <DocumentStatusBadge status={d.status} />
                  </TableCell>
                  <TableCell className="hidden text-right lg:table-cell">
                    <PaymentStateBadge state={d.state} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      {data.pageCount > 1 ? (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>
            총 {data.total}건 · {data.page}/{data.pageCount} 페이지
          </span>
          <div className="flex gap-2">
            <Button asChild variant="outline" size="sm" disabled={data.page <= 1}>
              <Link href={qs({ page: String(Math.max(1, data.page - 1)) })} aria-disabled={data.page <= 1}>
                이전
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href={qs({ page: String(Math.min(data.pageCount, data.page + 1)) })} aria-disabled={data.page >= data.pageCount}>
                다음
              </Link>
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

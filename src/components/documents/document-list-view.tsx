"use client";

import { FileText, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { DocumentStatusBadge, DocumentTypeBadge, EtaxBadge, PaymentStateBadge } from "@/components/badges";
import { NewDocumentMenu } from "@/components/documents/new-document-menu";
import { EmptyState } from "@/components/empty-state";
import { FilterTabs } from "@/components/filter-tabs";
import { PageHeader } from "@/components/page-header";
import { SearchBox } from "@/components/search-box";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { DocumentStatus, DocumentType } from "@/lib/enums";
import { BILLABLE_TYPES, DOCUMENT_TYPE_META, DOCUMENT_TYPES, documentStatusLabel, documentTypeFromSlug } from "@/lib/constants";
import { formatDate, formatKRW } from "@/lib/format";
import { useDataset } from "@/data/session";
import { findProjectByCode, listDocuments, projectOptions } from "@/data/queries";

// 문서 목록. fixedType 이 있으면 그 유형만 따로 관리하는 화면(견적서·청구서·계약서·세금계산서·구매내역서),
// 없으면 모든 유형을 함께 보는 '전체 문서' 화면입니다. 프로젝트 번호로 거르거나 찾을 수 있습니다.

const ALL = "__all__";

export function DocumentListView({ fixedType }: { fixedType?: DocumentType }) {
  const meta = fixedType ? DOCUMENT_TYPE_META[fixedType] : null;
  return (
    <>
      <PageHeader
        title={meta ? meta.label : "전체 문서"}
        description={meta ? meta.description : "모든 유형의 문서를 한 곳에서 찾습니다. 유형별 관리는 왼쪽 메뉴에서 고르세요."}
        actions={
          fixedType ? (
            <Button asChild>
              <Link href={`/documents/new?type=${DOCUMENT_TYPE_META[fixedType].slug}`}>
                <Plus /> 새 {DOCUMENT_TYPE_META[fixedType].label}
              </Link>
            </Button>
          ) : (
            <NewDocumentMenu />
          )
        }
      />
      <Suspense fallback={<Skeleton className="h-[32rem]" />}>
        <DocumentsContent fixedType={fixedType} />
      </Suspense>
    </>
  );
}

function DocumentsContent({ fixedType }: { fixedType?: DocumentType }) {
  const router = useRouter();
  const sp = useSearchParams();
  const typeSlug = fixedType ? undefined : (sp.get("type") ?? undefined);
  const type = fixedType ?? documentTypeFromSlug(typeSlug);
  const statusParam = sp.get("status")?.toUpperCase();
  const status = (["DRAFT", "ISSUED", "CANCELED"] as const).find((s) => s === statusParam) as DocumentStatus | undefined;
  const q = sp.get("q")?.trim() || undefined;
  const projectCode = sp.get("project") ?? undefined;
  const page = Number(sp.get("page")) || 1;

  const db = useDataset();
  const project = findProjectByCode(db, projectCode);
  const data = listDocuments(db, { type, status, q, projectId: project?.id, page });
  const projects = projectOptions(db);
  const base = fixedType ? DOCUMENT_TYPE_META[fixedType].route : "/documents";

  const qs = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const merged = { type: typeSlug, status: sp.get("status") ?? undefined, q, project: project?.code ?? undefined, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    return `${base}${p.size ? `?${p}` : ""}`;
  };

  const showType = !fixedType;
  const isPurchase = type === "PURCHASE";
  const showPayment = !type || BILLABLE_TYPES.includes(type);
  const showEtax = type === "TAX_INVOICE";
  const counterpart = isPurchase ? "구매처" : "거래처";

  return (
    <div className="space-y-4">
      {!fixedType ? (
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
      ) : null}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <FilterTabs
          active={status ?? "all"}
          items={[
            { label: "모든 상태", value: "all", href: qs({ status: undefined, page: undefined }) },
            ...(["DRAFT", "ISSUED", "CANCELED"] as const).map((s) => ({
              label: documentStatusLabel(s, type),
              value: s,
              href: qs({ status: s.toLowerCase(), page: undefined }),
            })),
          ]}
        />
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Select
            value={project?.code ?? ALL}
            onValueChange={(v) => router.push(qs({ project: v === ALL ? undefined : v, page: undefined }))}
          >
            <SelectTrigger className="w-full sm:w-60" aria-label="프로젝트로 거르기">
              <SelectValue placeholder="모든 프로젝트" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>모든 프로젝트</SelectItem>
              {projects
                .filter((p) => p.code)
                .map((p) => (
                  <SelectItem key={p.id} value={p.code!}>
                    {p.code} · {p.name}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
          <SearchBox
            defaultValue={q}
            placeholder={`번호·건명·${counterpart}·프로젝트 번호`}
            params={{ type: typeSlug, status: sp.get("status") ?? undefined, project: project?.code ?? undefined }}
          />
        </div>
      </div>

      <p className="text-sm text-muted-foreground" data-testid="doc-summary">
        {project ? (
          <>
            프로젝트 <span className="font-medium text-foreground">{project.code}</span> {project.name} ·{" "}
          </>
        ) : null}
        {data.total}건 · {documentStatusLabel("ISSUED", type)} {data.issuedCount}건{" "}
        <span className="num font-medium text-foreground">{formatKRW(data.issuedAmount)}</span>
      </p>

      {data.rows.length === 0 ? (
        <EmptyState
          icon={<FileText />}
          title={q || project ? "조건에 맞는 문서가 없습니다" : `${type ? DOCUMENT_TYPE_META[type].label : "문서"}가 없습니다`}
          description={q || project ? "다른 검색어나 프로젝트로 찾아보세요." : "새 문서를 만들어 거래를 시작하세요."}
          action={
            fixedType ? (
              <Button asChild>
                <Link href={`/documents/new?type=${DOCUMENT_TYPE_META[fixedType].slug}${project ? `&projectId=${project.id}` : ""}`}>
                  <Plus /> 새 {DOCUMENT_TYPE_META[fixedType].label}
                </Link>
              </Button>
            ) : (
              <NewDocumentMenu />
            )
          }
        />
      ) : (
        <Card className="gap-0 overflow-hidden py-0">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                {showType ? <TableHead className="w-28">유형</TableHead> : null}
                <TableHead>건명 / 번호</TableHead>
                <TableHead className="hidden md:table-cell">{counterpart}</TableHead>
                <TableHead className="hidden lg:table-cell">프로젝트</TableHead>
                <TableHead className="hidden sm:table-cell">{isPurchase ? "구매일" : "작성일"}</TableHead>
                <TableHead className="text-right">합계</TableHead>
                <TableHead className="text-right">상태</TableHead>
                {showEtax ? <TableHead className="hidden text-right md:table-cell">국세청</TableHead> : null}
                {isPurchase ? <TableHead className="hidden text-right md:table-cell">세금계산서</TableHead> : null}
                {showPayment && !showEtax ? <TableHead className="hidden text-right lg:table-cell">수금</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.rows.map((d) => (
                <TableRow key={d.id}>
                  {showType ? (
                    <TableCell>
                      <DocumentTypeBadge type={d.type} />
                    </TableCell>
                  ) : null}
                  <TableCell className="max-w-72">
                    <Link href={`/documents/view?id=${d.id}`} className="block truncate font-medium hover:underline">
                      {d.title}
                    </Link>
                    <span className="text-xs text-muted-foreground">{d.number}</span>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">{d.clientName ?? "-"}</TableCell>
                  <TableCell className="hidden lg:table-cell">
                    {d.project ? (
                      <Link href={qs({ project: d.project.code ?? undefined, page: undefined })} className="text-sm hover:underline">
                        <span className="num font-medium">{d.project.code}</span>
                        <span className="block max-w-40 truncate text-xs text-muted-foreground">{d.project.name}</span>
                      </Link>
                    ) : (
                      <span className="text-muted-foreground">-</span>
                    )}
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground sm:table-cell">{formatDate(d.issueDate)}</TableCell>
                  <TableCell className="num text-right">{formatKRW(d.totalAmount)}</TableCell>
                  <TableCell className="text-right">
                    <DocumentStatusBadge status={d.status} type={d.type} />
                  </TableCell>
                  {showEtax ? (
                    <TableCell className="hidden text-right md:table-cell">
                      <EtaxBadge etax={d.etax} />
                    </TableCell>
                  ) : null}
                  {isPurchase ? (
                    <TableCell className="hidden text-right text-sm md:table-cell">{d.taxInvoiceReceived ? "받음" : "없음"}</TableCell>
                  ) : null}
                  {showPayment && !showEtax ? (
                    <TableCell className="hidden text-right lg:table-cell">
                      <PaymentStateBadge state={d.state} />
                    </TableCell>
                  ) : null}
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

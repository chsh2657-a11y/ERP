"use client";

import { FolderKanban, Search } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { DocumentStatusBadge, DocumentTypeBadge, ProjectStatusBadge } from "@/components/badges";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { SearchBox } from "@/components/search-box";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, formatKRW } from "@/lib/format";
import { useDataset } from "@/data/session";
import { searchAll } from "@/data/queries";

export default function SearchView() {
  return (
    <>
      <PageHeader title="통합 검색" description="프로젝트 번호, 문서 번호, 건명, 거래처, 국세청 승인번호로 한 번에 찾습니다." />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Results />
      </Suspense>
    </>
  );
}

function Results() {
  const q = useSearchParams().get("q")?.trim() ?? "";
  const db = useDataset();
  const r = searchAll(db, q);
  const nothing = !r.projects.length && !r.documents.length && !r.expenses.length && !r.clients.length;

  return (
    <div className="space-y-6">
      <SearchBox key={q} defaultValue={q} placeholder="예: P-2026-003, QUO-2026, 거래처명" />
      {!q ? (
        <EmptyState icon={<Search />} title="검색어를 입력하세요" description="프로젝트 번호(예: P-2026-001)를 넣으면 그 프로젝트의 문서와 지출이 모두 나옵니다." />
      ) : nothing ? (
        <EmptyState icon={<Search />} title={`‘${q}’에 맞는 결과가 없습니다`} description="번호 일부나 거래처 이름으로 다시 찾아보세요." />
      ) : (
        <>
          {r.projects.length ? (
            <Card className="gap-0 py-0">
              <CardHeader className="py-4">
                <CardTitle className="flex items-center gap-2 text-base">
                  <FolderKanban className="size-4" aria-hidden /> 프로젝트 {r.projects.length}
                </CardTitle>
              </CardHeader>
              <CardContent className="divide-y px-0">
                {r.projects.map((p) => (
                  <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-6 py-3" data-testid="search-project">
                    <div className="min-w-0">
                      <Link href={`/projects/view?id=${p.id}`} className="font-medium hover:underline">
                        <span className="num">{p.code}</span> · {p.name}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {p.clientName ?? "거래처 없음"} · 문서 {p.documentCount}건
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <ProjectStatusBadge status={p.status} />
                      {p.code ? (
                        <Link href={`/documents?project=${encodeURIComponent(p.code)}`} className="text-sm text-primary hover:underline">
                          문서 보기
                        </Link>
                      ) : null}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}

          {r.documents.length ? (
            <Card className="gap-0 overflow-hidden py-0">
              <CardHeader className="py-4">
                <CardTitle className="text-base">문서 {r.documents.length}</CardTitle>
              </CardHeader>
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50">
                    <TableHead className="w-28">유형</TableHead>
                    <TableHead>건명 / 번호</TableHead>
                    <TableHead className="hidden md:table-cell">프로젝트</TableHead>
                    <TableHead className="hidden sm:table-cell">작성일</TableHead>
                    <TableHead className="text-right">합계</TableHead>
                    <TableHead className="text-right">상태</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {r.documents.map((d) => (
                    <TableRow key={d.id}>
                      <TableCell>
                        <DocumentTypeBadge type={d.type} />
                      </TableCell>
                      <TableCell className="max-w-72">
                        <Link href={`/documents/view?id=${d.id}`} className="block truncate font-medium hover:underline">
                          {d.title}
                        </Link>
                        <span className="text-xs text-muted-foreground">
                          {d.number}
                          {d.clientName ? ` · ${d.clientName}` : ""}
                        </span>
                      </TableCell>
                      <TableCell className="hidden text-sm md:table-cell">
                        {d.project ? <span className="num">{d.project.code}</span> : <span className="text-muted-foreground">-</span>}
                      </TableCell>
                      <TableCell className="hidden text-muted-foreground sm:table-cell">{formatDate(d.issueDate)}</TableCell>
                      <TableCell className="num text-right">{formatKRW(d.totalAmount)}</TableCell>
                      <TableCell className="text-right">
                        <DocumentStatusBadge status={d.status} type={d.type} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          ) : null}

          {r.expenses.length ? (
            <Card className="gap-0 py-0">
              <CardHeader className="py-4">
                <CardTitle className="text-base">지출 {r.expenses.length}</CardTitle>
              </CardHeader>
              <CardContent className="divide-y px-0">
                {r.expenses.map((e) => (
                  <div key={e.id} className="flex items-center justify-between gap-2 px-6 py-2 text-sm">
                    <span className="min-w-0 truncate">
                      {e.description} <span className="text-muted-foreground">· {e.category} · {formatDate(e.spentAt)}</span>
                      {e.project ? <span className="num text-muted-foreground"> · {e.project.code}</span> : null}
                    </span>
                    <span className="num shrink-0">{formatKRW(e.totalAmount)}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}

          {r.clients.length ? (
            <Card className="gap-0 py-0">
              <CardHeader className="py-4">
                <CardTitle className="text-base">거래처 {r.clients.length}</CardTitle>
              </CardHeader>
              <CardContent className="divide-y px-0">
                {r.clients.map((c) => (
                  <Link key={c.id} href={`/clients/view?id=${c.id}`} className="flex justify-between px-6 py-2 text-sm hover:bg-muted/50">
                    <span className="font-medium">{c.name}</span>
                    <span className="num text-muted-foreground">{c.bizNo ?? ""}</span>
                  </Link>
                ))}
              </CardContent>
            </Card>
          ) : null}
        </>
      )}
    </div>
  );
}

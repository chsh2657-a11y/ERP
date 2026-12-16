import { Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState } from "@/components/empty-state";
import { ClientDialogButton } from "@/components/forms/dialogs";
import { PageHeader } from "@/components/page-header";
import { SearchBox } from "@/components/search-box";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatBizNo, formatKRW } from "@/lib/format";
import { requireCompany } from "@/server/context";
import { listClients } from "@/server/queries";

export const metadata: Metadata = { title: "거래처" };

export default function ClientsPage({ searchParams }: PageProps<"/clients">) {
  return (
    <>
      <PageHeader title="거래처" description="거래처별 사업자 정보, 문서 이력, 매출과 미수금을 관리합니다." actions={<ClientDialogButton />} />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <ClientsContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function ClientsContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : undefined;
  const { company } = await requireCompany();
  const clients = await listClients(company.id, q);
  return (
    <div className="space-y-4">
      <SearchBox defaultValue={q} placeholder="거래처명·담당자·사업자번호" />
      {clients.length === 0 ? (
        <EmptyState icon={<Users />} title={q ? "검색 결과가 없습니다" : "등록된 거래처가 없습니다"} action={<ClientDialogButton />} />
      ) : (
        <Card className="gap-0 overflow-hidden py-0">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead>거래처</TableHead>
                <TableHead className="hidden md:table-cell">사업자번호</TableHead>
                <TableHead className="hidden lg:table-cell">담당자 / 연락처</TableHead>
                <TableHead className="text-right">문서</TableHead>
                <TableHead className="text-right">누적 매출</TableHead>
                <TableHead className="text-right">미수금</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {clients.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>
                    <Link href={`/clients/${c.id}`} className="font-medium hover:underline">
                      {c.name}
                    </Link>
                    {c.ceoName ? <span className="block text-xs text-muted-foreground">대표 {c.ceoName}</span> : null}
                  </TableCell>
                  <TableCell className="num hidden md:table-cell">{formatBizNo(c.bizNo) || "-"}</TableCell>
                  <TableCell className="hidden lg:table-cell">
                    {c.contactName ?? "-"}
                    <span className="block text-xs text-muted-foreground">{c.phone ?? c.email ?? ""}</span>
                  </TableCell>
                  <TableCell className="num text-right">{c.documentCount}</TableCell>
                  <TableCell className="num text-right">{formatKRW(c.revenue)}</TableCell>
                  <TableCell className="num text-right">{c.outstanding > 0 ? formatKRW(c.outstanding) : "-"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
}

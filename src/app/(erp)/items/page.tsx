import { Package } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { EmptyState } from "@/components/empty-state";
import { DeleteButton } from "@/components/forms/delete-button";
import { ItemDialogButton } from "@/components/forms/dialogs";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatKRW } from "@/lib/format";
import { requireCompany } from "@/server/context";
import { listItems } from "@/server/queries";

export const metadata: Metadata = { title: "품목" };

export default function ItemsPage() {
  return (
    <>
      <PageHeader title="품목" description="자주 쓰는 상품·서비스의 단가를 등록해 문서 작성 시간을 줄이세요." actions={<ItemDialogButton />} />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <ItemsContent />
      </Suspense>
    </>
  );
}

async function ItemsContent() {
  const { company } = await requireCompany();
  const items = await listItems(company.id);
  if (items.length === 0) return <EmptyState icon={<Package />} title="등록된 품목이 없습니다" action={<ItemDialogButton />} />;
  return (
    <Card className="gap-0 overflow-hidden py-0">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/50">
            <TableHead>품목명</TableHead>
            <TableHead className="hidden sm:table-cell">규격</TableHead>
            <TableHead className="hidden sm:table-cell">단위</TableHead>
            <TableHead className="text-right">단가</TableHead>
            <TableHead className="hidden text-right md:table-cell">사용 횟수</TableHead>
            <TableHead className="w-32" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((i) => (
            <TableRow key={i.id}>
              <TableCell className="font-medium">
                {i.name}
                {i.memo ? <span className="block text-xs font-normal text-muted-foreground">{i.memo}</span> : null}
              </TableCell>
              <TableCell className="hidden sm:table-cell">{i.spec ?? "-"}</TableCell>
              <TableCell className="hidden sm:table-cell">{i.unit ?? "-"}</TableCell>
              <TableCell className="num text-right">{formatKRW(i.unitPrice)}</TableCell>
              <TableCell className="num hidden text-right md:table-cell">{i.usage}</TableCell>
              <TableCell className="text-right">
                <ItemDialogButton item={i} />
                <DeleteButton kind="item" id={i.id} iconOnly />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}

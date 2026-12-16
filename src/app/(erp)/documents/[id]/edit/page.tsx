import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DocumentEditor } from "@/components/documents/document-editor";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { requireCompany } from "@/server/context";
import { getDocumentForEdit, getEditorOptions } from "@/server/queries";

export const metadata: Metadata = { title: "문서 수정" };

export default function EditDocumentPage({ params }: PageProps<"/documents/[id]/edit">) {
  return (
    <>
      <PageHeader title="문서 수정" />
      <Suspense fallback={<Skeleton className="h-[40rem]" />}>
        <EditDocument params={params} />
      </Suspense>
    </>
  );
}

async function EditDocument({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { company } = await requireCompany();
  const [doc, options] = await Promise.all([getDocumentForEdit(company.id, id), getEditorOptions(company.id)]);
  if (!doc) notFound();
  if (doc.status === "CANCELED") {
    return <p className="text-sm text-muted-foreground">취소된 문서는 수정할 수 없습니다. 복제해서 새 문서로 작성하세요.</p>;
  }
  return (
    <DocumentEditor
      documentId={doc.id}
      number={doc.number}
      status={doc.status}
      initialValues={doc.values}
      options={options}
    />
  );
}

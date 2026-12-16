"use client";

import { useSearchParams } from "next/navigation";
import { NotFound } from "@/components/not-found";
import { Suspense } from "react";
import { DocumentEditor } from "@/components/documents/document-editor";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { useDataset } from "@/data/session";
import { getDocumentForEdit, getEditorOptions } from "@/data/queries";

export default function EditDocumentView() {
  return (
    <>
      <PageHeader title="문서 수정" />
      <Suspense fallback={<Skeleton className="h-[40rem]" />}>
        <EditDocument />
      </Suspense>
    </>
  );
}

function EditDocument() {
  const id = useSearchParams().get("id") ?? "";
  const db = useDataset();
  const doc = getDocumentForEdit(db, id);
  const options = getEditorOptions(db);
  if (!doc) return <NotFound />;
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

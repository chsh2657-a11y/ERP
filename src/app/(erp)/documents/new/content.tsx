"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { DocumentEditor } from "@/components/documents/document-editor";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { DOCUMENT_TYPE_META, documentTypeFromSlug } from "@/lib/constants";
import { defaultDocumentValues } from "@/lib/document-defaults";
import { useDataset } from "@/data/session";
import { getEditorOptions } from "@/data/queries";

export default function NewDocumentView() {
  return (
    <>
      <PageHeader title="새 문서 작성" description="입력하는 즉시 금액이 계산되고 오른쪽에 미리보기가 표시됩니다." />
      <Suspense fallback={<Skeleton className="h-[40rem]" />}>
        <NewDocument />
      </Suspense>
    </>
  );
}

function NewDocument() {
  const sp: Record<string, string | undefined> = Object.fromEntries(useSearchParams());
  const get = (k: string) => {
    const v = sp[k];
    return Array.isArray(v) ? v[0] : v;
  };
  const type = documentTypeFromSlug(get("type")) ?? "QUOTE";
  const db = useDataset();
  const options = getEditorOptions(db);
  const clientId = options.clients.some((c) => c.id === get("clientId")) ? get("clientId") : undefined;
  const projectId = options.projects.some((p) => p.id === get("projectId")) ? get("projectId") : undefined;
  return (
    <DocumentEditor
      key={type}
      initialValues={defaultDocumentValues(type, options, { clientId, projectId })}
      options={options}
      number={`${DOCUMENT_TYPE_META[type].prefix}-${new Date().getFullYear()}-(자동)`}
    />
  );
}

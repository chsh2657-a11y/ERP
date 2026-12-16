import { Download } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DocumentPreview } from "@/components/documents/document-preview";
import { ShareSignForm } from "@/components/documents/share-sign-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { DOCUMENT_TYPE_META } from "@/lib/constants";
import { formatKRW } from "@/lib/format";
import { getSharedDocument } from "@/server/queries";

export const metadata: Metadata = { title: "공유 문서", robots: { index: false, follow: false } };

// 로그인 없이 접근하는 공개 공유 페이지 (열람 + 계약서 원격 서명)
export default function SharedDocumentPage({ params }: PageProps<"/s/[token]">) {
  return (
    <div className="min-h-svh bg-muted/40 px-3 py-8 sm:px-6">
      <Suspense fallback={<Skeleton className="mx-auto h-[48rem] max-w-5xl" />}>
        <Shared params={params} />
      </Suspense>
    </div>
  );
}

async function Shared({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const doc = await getSharedDocument(token);
  if (!doc) notFound();
  const label = DOCUMENT_TYPE_META[doc.type].label;
  const needsSign = doc.type === "CONTRACT" && !doc.clientSignature;

  return (
    <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <DocumentPreview doc={doc} className="shadow-md" />
      <div className="space-y-4 lg:sticky lg:top-8 lg:self-start">
        <Card>
          <CardHeader>
            <CardTitle>{doc.supplier.name}</CardTitle>
            <CardDescription>
              {label} · {doc.number}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-2xl font-semibold">{formatKRW(doc.totalAmount)}</p>
            <Button asChild variant="outline" className="w-full">
              <a href={`/api/share/${token}/pdf`}>
                <Download /> PDF 다운로드
              </a>
            </Button>
          </CardContent>
        </Card>
        {doc.type === "CONTRACT" ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{needsSign ? "계약서 서명" : "서명 완료"}</CardTitle>
              <CardDescription>
                {needsSign ? "내용을 확인한 뒤 아래에 서명해 주세요." : `${doc.clientSignerName ?? ""}님이 서명했습니다.`}
              </CardDescription>
            </CardHeader>
            {needsSign ? (
              <CardContent>
                <ShareSignForm token={token} defaultName={doc.client?.ceoName} />
              </CardContent>
            ) : null}
          </Card>
        ) : null}
        <p className="text-center text-xs text-muted-foreground">DreamERP 로 발행된 문서입니다.</p>
      </div>
    </div>
  );
}

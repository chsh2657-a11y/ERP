"use client";

import { Ban, Copy, Download, Ellipsis, FileCheck, Mail, Pencil, PenLine, Printer, Repeat2, Share2, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ConfirmAction } from "@/components/confirm-action";
import { ContractSignForm } from "@/components/documents/contract-sign-form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cancelDocument, copyDocument, deleteDocument, issueDocument } from "@/data/actions";
import type { DocumentView } from "@/data/dto";
import { DOCUMENT_TYPE_META } from "@/lib/constants";
import { downloadBlob, shareFile } from "@/lib/download";
import type { DocumentStatus, DocumentType } from "@/lib/enums";

const CONVERSIONS: Partial<Record<DocumentType, DocumentType[]>> = {
  QUOTE: ["CONTRACT", "INVOICE", "TAX_INVOICE"],
  CONTRACT: ["INVOICE", "TAX_INVOICE"],
  INVOICE: ["TAX_INVOICE"],
};

async function makePdf(doc: DocumentView) {
  // PDF 엔진(약 1MB)은 버튼을 누를 때만 불러옵니다.
  const { renderDocumentPdf, pdfFileName } = await import("@/pdf/document-pdf");
  return { blob: await renderDocumentPdf(doc), filename: pdfFileName(doc) };
}

export function DocumentActions({
  doc,
  id,
  type,
  status,
  number,
  title,
  clientEmail,
  hasPayments,
  needsClientSignature,
  signerName,
  etaxLocked = false,
}: {
  doc: DocumentView;
  id: string;
  type: DocumentType;
  status: DocumentStatus;
  number: string;
  title: string;
  clientEmail: string | null;
  hasPayments: boolean;
  needsClientSignature: boolean;
  signerName?: string | null;
  /** 국세청 발행(팝빌)을 요청했거나 마친 세금계산서: 수정·취소 대신 수정세금계산서를 발행해야 합니다. */
  etaxLocked?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [pdfBusy, setPdfBusy] = useState(false);
  const [signOpen, setSignOpen] = useState(false);
  const label = DOCUMENT_TYPE_META[type].label;
  const isPurchase = type === "PURCHASE";

  const copyTo = (target?: DocumentType) =>
    startTransition(async () => {
      const res = await copyDocument(id, target);
      if (!res.ok) return void toast.error(res.error);
      toast.success(target ? `${DOCUMENT_TYPE_META[target].label}로 전환했습니다. 내용을 확인하고 발행하세요.` : "문서를 복제했습니다.");
      router.push(`/documents/edit?id=${res.data.id}`);
    });

  const withPdf = async (consume: (blob: Blob, filename: string) => Promise<void> | void) => {
    setPdfBusy(true);
    try {
      const { blob, filename } = await makePdf(doc);
      await consume(blob, filename);
    } catch (e) {
      console.error(e);
      toast.error("PDF를 만들지 못했습니다. 잠시 뒤 다시 시도하세요.");
    } finally {
      setPdfBusy(false);
    }
  };

  const downloadPdf = () => withPdf((blob, filename) => downloadBlob(blob, filename));

  const sharePdf = () =>
    withPdf(async (blob, filename) => {
      const shared = await shareFile(blob, filename, `[${label}] ${title}`);
      if (!shared) {
        downloadBlob(blob, filename);
        toast.info("이 브라우저는 파일 공유를 지원하지 않아 PDF를 내려받았습니다. 메일이나 메신저에 첨부해 보내세요.");
      }
    });

  const mailHref = () => {
    const subject = `[${label}] ${title} (${number})`;
    const body = `안녕하세요.\n\n요청하신 ${label}를 PDF로 첨부해 보내드립니다.\n\n감사합니다.`;
    return `mailto:${clientEmail ?? ""}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {status === "DRAFT" ? (
        <Button
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const res = await issueDocument(id);
              if (res.ok) toast.success(isPurchase ? "구매내역서를 확정했습니다. 매입으로 집계됩니다." : `${label}를 발행했습니다.`);
              else toast.error(res.error);
            })
          }
        >
          <FileCheck /> {isPurchase ? "확정하기" : "발행하기"}
        </Button>
      ) : null}
      {status !== "CANCELED" && !etaxLocked ? (
        <Button asChild variant="outline">
          <Link href={`/documents/edit?id=${id}`}>
            <Pencil /> 수정
          </Link>
        </Button>
      ) : null}
      <Button variant="outline" disabled={pdfBusy} onClick={downloadPdf}>
        <Download /> {pdfBusy ? "PDF 만드는 중…" : "PDF"}
      </Button>
      {needsClientSignature ? (
        <Button variant="outline" onClick={() => setSignOpen(true)}>
          <PenLine /> 대면 서명 받기
        </Button>
      ) : null}

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="icon" aria-label="더 보기">
            <Ellipsis />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem disabled={pdfBusy} onSelect={sharePdf}>
            <Share2 /> PDF 공유(카카오톡·메일 등)
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => window.print()}>
            <Printer /> 인쇄
          </DropdownMenuItem>
          {!isPurchase ? (
            <DropdownMenuItem onSelect={() => window.location.assign(mailHref())}>
              <Mail /> 이메일 쓰기
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem disabled={pending} onSelect={() => copyTo()}>
            <Copy /> 복제
          </DropdownMenuItem>
          {CONVERSIONS[type]?.length ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="text-xs text-muted-foreground">다른 문서로 전환</DropdownMenuLabel>
              {CONVERSIONS[type]!.map((t) => (
                <DropdownMenuItem key={t} disabled={pending} onSelect={() => copyTo(t)}>
                  <Repeat2 /> {DOCUMENT_TYPE_META[t].label} 만들기
                </DropdownMenuItem>
              ))}
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>

      {status !== "CANCELED" && !etaxLocked ? (
        <ConfirmAction
          trigger={
            <Button variant="ghost" className="text-muted-foreground">
              <Ban /> 취소
            </Button>
          }
          title={`${label}를 취소할까요?`}
          description={isPurchase ? "취소된 구매내역서는 매입·지출 집계에서 제외됩니다." : "취소된 문서는 매출·미수금 집계에서 제외됩니다."}
          confirmLabel="문서 취소"
          destructive
          action={() => cancelDocument(id)}
          successMessage="문서를 취소했습니다."
        />
      ) : null}
      {status !== "ISSUED" && !hasPayments ? (
        <ConfirmAction
          trigger={
            <Button variant="ghost" className="text-destructive">
              <Trash2 /> 삭제
            </Button>
          }
          title="문서를 영구 삭제할까요?"
          description="삭제한 문서는 되돌릴 수 없습니다."
          confirmLabel="삭제"
          destructive
          action={() => deleteDocument(id)}
          successMessage="문서를 삭제했습니다."
          onDone={() => router.push(DOCUMENT_TYPE_META[type].route)}
        />
      ) : null}

      <Dialog open={signOpen} onOpenChange={setSignOpen}>
        <DialogContent className="max-h-[90svh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>계약서 대면 서명</DialogTitle>
            <DialogDescription>
              거래처 담당자에게 이 화면을 건네 계약 내용을 확인받고 서명을 받으세요. 서명은 장부와 함께 암호화되어 저장됩니다.
            </DialogDescription>
          </DialogHeader>
          <ContractSignForm documentId={id} defaultName={signerName} onDone={() => setSignOpen(false)} />
        </DialogContent>
      </Dialog>
    </div>
  );
}

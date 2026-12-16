"use client";

import {
  Ban,
  Copy,
  Download,
  Ellipsis,
  FileCheck,
  Link as LinkIcon,
  Mail,
  Pencil,
  Printer,
  Repeat2,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ConfirmAction } from "@/components/confirm-action";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import type { DocumentStatus, DocumentType } from "@/generated/prisma/enums";
import { DOCUMENT_TYPE_META } from "@/lib/constants";
import {
  cancelDocument,
  copyDocument,
  createShareLink,
  deleteDocument,
  issueDocument,
  revokeShareLink,
} from "@/server/actions/documents";

const CONVERSIONS: Partial<Record<DocumentType, DocumentType[]>> = {
  QUOTE: ["CONTRACT", "INVOICE", "TAX_INVOICE"],
  CONTRACT: ["INVOICE", "TAX_INVOICE"],
  INVOICE: ["TAX_INVOICE"],
};

export function DocumentActions({
  id,
  type,
  status,
  number,
  title,
  clientEmail,
  shareToken,
  hasPayments,
}: {
  id: string;
  type: DocumentType;
  status: DocumentStatus;
  number: string;
  title: string;
  clientEmail: string | null;
  shareToken: string | null;
  hasPayments: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [shareOpen, setShareOpen] = useState(false);
  const [token, setToken] = useState<string | null>(shareToken);
  const shareUrl = token && typeof window !== "undefined" ? `${window.location.origin}/s/${token}` : "";
  const label = DOCUMENT_TYPE_META[type].label;

  const copyTo = (target?: DocumentType) =>
    startTransition(async () => {
      const res = await copyDocument(id, target);
      if (!res.ok) return void toast.error(res.error);
      toast.success(target ? `${DOCUMENT_TYPE_META[target].label}로 전환했습니다. 내용을 확인하고 발행하세요.` : "문서를 복제했습니다.");
      router.push(`/documents/${res.data.id}/edit`);
    });

  const openShare = () =>
    startTransition(async () => {
      const res = await createShareLink(id);
      if (!res.ok) return void toast.error(res.error);
      setToken(res.data.token);
      setShareOpen(true);
    });

  const mailHref = () => {
    const link = token ? `\n\n문서 확인${type === "CONTRACT" ? " 및 서명" : ""}: ${window.location.origin}/s/${token}` : "";
    const subject = `[${label}] ${title} (${number})`;
    const body = `안녕하세요.\n\n요청하신 ${label}를 보내드립니다.${link}\n\n감사합니다.`;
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
              if (res.ok) toast.success(`${label}를 발행했습니다.`);
              else toast.error(res.error);
            })
          }
        >
          <FileCheck /> 발행하기
        </Button>
      ) : null}
      {status !== "CANCELED" ? (
        <Button asChild variant="outline">
          <Link href={`/documents/${id}/edit`}>
            <Pencil /> 수정
          </Link>
        </Button>
      ) : null}
      <Button asChild variant="outline">
        <a href={`/api/documents/${id}/pdf`}>
          <Download /> PDF
        </a>
      </Button>
      {status === "ISSUED" ? (
        <Button variant="outline" disabled={pending} onClick={openShare}>
          <LinkIcon /> {type === "CONTRACT" ? "서명 요청 링크" : "공유 링크"}
        </Button>
      ) : null}

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="icon" aria-label="더 보기">
            <Ellipsis />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem onSelect={() => window.print()}>
            <Printer /> 인쇄
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => window.location.assign(mailHref())}>
            <Mail /> 이메일로 보내기
          </DropdownMenuItem>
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

      {status !== "CANCELED" ? (
        <ConfirmAction
          trigger={
            <Button variant="ghost" className="text-muted-foreground">
              <Ban /> 취소
            </Button>
          }
          title={`${label}를 취소할까요?`}
          description="취소된 문서는 매출·미수금 집계에서 제외되고 공유 링크도 비활성화됩니다."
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
          onDone={() => router.push("/documents")}
        />
      ) : null}

      <Dialog open={shareOpen} onOpenChange={setShareOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{type === "CONTRACT" ? "계약서 서명 요청 링크" : "문서 공유 링크"}</DialogTitle>
            <DialogDescription>
              링크를 받은 사람은 로그인 없이 문서를 열람하고 PDF로 받을 수 있습니다.
              {type === "CONTRACT" ? " 수급자는 휴대폰에서 바로 서명할 수 있습니다." : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-2">
            <Input readOnly value={shareUrl} aria-label="공유 링크" onFocus={(e) => e.currentTarget.select()} />
            <Button
              onClick={async () => {
                await navigator.clipboard.writeText(shareUrl);
                toast.success("링크를 복사했습니다.");
              }}
            >
              <Copy /> 복사
            </Button>
          </div>
          <DialogFooter className="sm:justify-between">
            <Button
              variant="ghost"
              className="text-destructive"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const res = await revokeShareLink(id);
                  if (!res.ok) return void toast.error(res.error);
                  setToken(null);
                  setShareOpen(false);
                  toast.success("공유 링크를 비활성화했습니다.");
                })
              }
            >
              링크 비활성화
            </Button>
            <Button asChild variant="outline">
              <a href={shareUrl} target="_blank" rel="noreferrer">
                새 창에서 열기
              </a>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

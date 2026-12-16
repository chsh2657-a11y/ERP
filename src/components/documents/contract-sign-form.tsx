"use client";

import { PenLine } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { SignatureCanvas } from "@/components/signature-pad";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signContract } from "@/data/actions";

/**
 * 대면 서명: 거래처가 이 기기(휴대폰·태블릿)에 직접 서명합니다.
 * GitHub Pages 판은 서버가 없어 원격 서명 링크 대신 이 방식을 씁니다.
 */
export function ContractSignForm({
  documentId,
  defaultName,
  onDone,
}: {
  documentId: string;
  defaultName?: string | null;
  onDone?: () => void;
}) {
  const [name, setName] = useState(defaultName ?? "");
  const [signature, setSignature] = useState<string | null>(null);
  const [agree, setAgree] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!signature) return void toast.error("서명을 입력해 주세요.");
        startTransition(async () => {
          const res = await signContract({ documentId, signerName: name, signature });
          if (!res.ok) return void toast.error(res.error);
          toast.success("수급자 서명을 받았습니다.");
          onDone?.();
        });
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor="signer">수급자 서명인 이름</Label>
        <Input id="signer" value={name} onChange={(e) => setName(e.target.value)} required placeholder="홍길동" />
      </div>
      <div className="space-y-1.5">
        <Label>서명</Label>
        <SignatureCanvas onChange={setSignature} />
      </div>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
        위 계약서의 내용을 모두 확인했으며, 이에 동의하여 전자 서명합니다.
      </label>
      <Button type="submit" className="w-full" disabled={pending || !agree || !name.trim()}>
        <PenLine /> 동의하고 서명하기
      </Button>
    </form>
  );
}

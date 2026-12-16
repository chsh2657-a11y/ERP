"use client";

import { CircleCheck, PenLine } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { SignatureCanvas } from "@/components/signature-pad";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signByToken } from "@/server/actions/documents";

export function ShareSignForm({ token, defaultName }: { token: string; defaultName?: string | null }) {
  const [name, setName] = useState(defaultName ?? "");
  const [signature, setSignature] = useState<string | null>(null);
  const [agree, setAgree] = useState(false);
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();

  if (done) {
    return (
      <p className="flex items-center gap-2 text-sm font-medium">
        <CircleCheck className="size-4" style={{ color: "var(--status-good)" }} /> 서명이 완료되었습니다. 감사합니다.
      </p>
    );
  }

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!signature) return void toast.error("서명을 입력해 주세요.");
        startTransition(async () => {
          const res = await signByToken({ token, signerName: name, signature });
          if (!res.ok) return void toast.error(res.error);
          setDone(true);
          toast.success("계약서에 서명했습니다.");
        });
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor="signer">서명인 이름</Label>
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

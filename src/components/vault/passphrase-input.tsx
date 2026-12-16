"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function PassphraseInput(props: Omit<React.ComponentProps<typeof Input>, "type">) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input {...props} type={show ? "text" : "password"} className="pr-10" autoCapitalize="off" spellCheck={false} />
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className="absolute top-1/2 right-1 -translate-y-1/2 text-muted-foreground"
        aria-label={show ? "암호 숨기기" : "암호 보기"}
        onClick={() => setShow((v) => !v)}
      >
        {show ? <EyeOff /> : <Eye />}
      </Button>
    </div>
  );
}

/** 암호 강도: 길이와 문자 종류만으로 대략 판단합니다(사전 공격 방어는 PBKDF2 반복 횟수가 맡음). */
export function passphraseStrength(value: string) {
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/, /[가-힣]/].filter((r) => r.test(value)).length;
  if (value.length >= 16 || (value.length >= 12 && kinds >= 3)) return { level: 3, label: "강함" } as const;
  if (value.length >= 10 && kinds >= 2) return { level: 2, label: "보통" } as const;
  return { level: 1, label: "약함" } as const;
}

export const MIN_PASSPHRASE = 10;

export function StrengthMeter({ value }: { value: string }) {
  if (!value) return null;
  const { level, label } = passphraseStrength(value);
  const color = level === 3 ? "var(--status-good)" : level === 2 ? "var(--status-warning)" : "var(--status-critical)";
  return (
    <div className="flex items-center gap-2 text-xs text-muted-foreground" aria-live="polite">
      <div className="flex flex-1 gap-1" aria-hidden>
        {[1, 2, 3].map((i) => (
          <span key={i} className="h-1 flex-1 rounded-full" style={{ background: i <= level ? color : "var(--muted)" }} />
        ))}
      </div>
      <span>암호 강도: {label}</span>
    </div>
  );
}

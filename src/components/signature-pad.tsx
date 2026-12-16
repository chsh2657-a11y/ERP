"use client";

import { Eraser, PenLine } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import SignaturePad from "signature_pad";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

/** 캔버스 기반 자필 서명 입력 (signature_pad v5) */
export function SignatureCanvas({ onChange }: { onChange: (dataUrl: string | null) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const padRef = useRef<SignaturePad | null>(null);
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const pad = new SignaturePad(canvas, { penColor: "#111827", minWidth: 0.8, maxWidth: 2.6 });
    padRef.current = pad;

    const resize = () => {
      const ratio = Math.max(window.devicePixelRatio || 1, 1);
      const data = pad.toData();
      canvas.width = canvas.offsetWidth * ratio;
      canvas.height = canvas.offsetHeight * ratio;
      canvas.getContext("2d")?.scale(ratio, ratio);
      pad.clear();
      pad.fromData(data);
    };
    resize();
    window.addEventListener("resize", resize);
    const handleEnd = () => onChangeRef.current(pad.isEmpty() ? null : pad.toDataURL("image/png"));
    pad.addEventListener("endStroke", handleEnd);
    return () => {
      window.removeEventListener("resize", resize);
      pad.removeEventListener("endStroke", handleEnd);
      pad.off();
    };
  }, []);

  return (
    <div className="space-y-2">
      <canvas
        ref={canvasRef}
        className="h-44 w-full touch-none rounded-md border border-dashed bg-white"
        aria-label="서명 입력 영역. 마우스나 손가락으로 서명하세요."
      />
      <div className="flex justify-end">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            padRef.current?.clear();
            onChange(null);
          }}
        >
          <Eraser /> 지우기
        </Button>
      </div>
    </div>
  );
}

/** 서명 미리보기 + 서명 입력 대화상자 */
export function SignatureField({
  value,
  onChange,
  label,
}: {
  value?: string | null;
  onChange: (dataUrl: string) => void;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div className="flex items-center gap-3">
      <div className="flex h-14 w-32 items-center justify-center rounded-md border border-dashed bg-white">
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt={`${label} 서명`} className="h-12 w-auto" />
        ) : (
          <span className="text-xs text-neutral-400">서명 없음</span>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button type="button" variant="outline" size="sm">
              <PenLine /> {value ? "다시 서명" : "서명하기"}
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>{label} 서명</DialogTitle>
              <DialogDescription>아래 영역에 마우스, 펜 또는 손가락으로 서명하세요.</DialogDescription>
            </DialogHeader>
            {open ? <SignatureCanvas onChange={setDraft} /> : null}
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                취소
              </Button>
              <Button
                type="button"
                disabled={!draft}
                onClick={() => {
                  if (draft) onChange(draft);
                  setOpen(false);
                }}
              >
                서명 적용
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        {value ? (
          <Button type="button" variant="ghost" size="xs" onClick={() => onChange("")}>
            서명 제거
          </Button>
        ) : null}
      </div>
    </div>
  );
}

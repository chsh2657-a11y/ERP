"use client";

import { Landmark, Mail, RefreshCw, Send, Undo2 } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { EtaxBadge } from "@/components/badges";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { abandonEtaxRequest, requestEtaxEmail, requestEtaxIssue, requestEtaxStatus } from "@/data/actions";
import type { EtaxState } from "@/data/types";
import { useSession } from "@/data/session";
import type { DocumentStatus } from "@/lib/enums";
import { formatDate } from "@/lib/format";

const PENDING_LABEL = { issue: "국세청 발행", status: "상태 확인", email: "메일 재전송" } as const;

/** 세금계산서 화면의 '국세청 전자세금계산서' 카드 */
export function EtaxPanel({
  documentId,
  status,
  etax,
  enabled,
  clientEmail,
}: {
  documentId: string;
  status: DocumentStatus;
  etax?: EtaxState | null;
  enabled: boolean;
  clientEmail: string | null;
}) {
  const { sync } = useSession();
  const [pending, startTransition] = useTransition();
  const [email, setEmail] = useState(etax?.emailTo ?? clientEmail ?? "");
  const connected = sync.kind !== "off";
  const act = (fn: () => Promise<{ ok: boolean; error?: string }>, success: string) =>
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) return void toast.error(res.error ?? "요청하지 못했습니다.");
      toast.success(success);
    });
  const waiting = etax?.pending;

  return (
    <Card data-testid="etax-panel">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
          <span className="flex items-center gap-2 whitespace-nowrap">
            <Landmark className="size-4" aria-hidden /> 국세청 전자세금계산서
          </span>
          <EtaxBadge etax={etax} />
        </CardTitle>
        <CardDescription>팝빌로 발행하면 국세청에 신고되고, 거래처 메일로 발행 안내가 자동으로 갑니다.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {!enabled ? (
          <p className="text-muted-foreground">
            <Link href="/settings" className="text-primary hover:underline">
              설정 → 전자세금계산서(팝빌)
            </Link>
            에서 연동을 켜면 여기서 바로 발행할 수 있습니다. 연동 전에는 홈택스에서 직접 발급하세요.
          </p>
        ) : status !== "ISSUED" ? (
          <p className="text-muted-foreground">앱에서 세금계산서를 먼저 발행(확정)하면 국세청 발행을 요청할 수 있습니다.</p>
        ) : (
          <>
            {etax ? (
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1" data-testid="etax-detail">
                <dt className="text-muted-foreground">환경</dt>
                <dd>{etax.test ? "팝빌 테스트 (국세청 신고 안 됨)" : "실제 발행"}</dd>
                <dt className="text-muted-foreground">요청</dt>
                <dd>{formatDate(etax.requestedAt, "yyyy-MM-dd HH:mm")}</dd>
                {etax.ntsConfirmNum ? (
                  <>
                    <dt className="text-muted-foreground">국세청 승인번호</dt>
                    <dd className="num font-medium" data-testid="etax-confirm">
                      {etax.ntsConfirmNum}
                    </dd>
                  </>
                ) : null}
                {etax.ntsResult ? (
                  <>
                    <dt className="text-muted-foreground">전송 결과</dt>
                    <dd>{etax.ntsResult}</dd>
                  </>
                ) : null}
                {etax.emailTo ? (
                  <>
                    <dt className="text-muted-foreground">발행 안내 메일</dt>
                    <dd className="break-all">{etax.emailTo}</dd>
                  </>
                ) : null}
                {etax.stateCode != null ? (
                  <>
                    <dt className="text-muted-foreground">팝빌 상태 코드</dt>
                    <dd className="num">{etax.stateCode}</dd>
                  </>
                ) : null}
              </dl>
            ) : (
              <p className="text-muted-foreground">
                발행하면 팝빌 요금이 차감됩니다. 거래처 사업자번호·대표자·메일 주소가 맞는지 먼저 확인하세요.
              </p>
            )}
            {etax?.message ? (
              <p className="rounded-md bg-muted p-2" role="status" data-testid="etax-message">
                {etax.message}
              </p>
            ) : null}
            {waiting ? (
              <div className="space-y-2 rounded-md border border-dashed p-2">
                <p>
                  {PENDING_LABEL[waiting.kind]} 요청을 GitHub Actions 가 처리하는 중입니다. 보통 1~2분 걸리고, 결과는 자동으로 표시됩니다.
                </p>
                <p className="text-xs text-muted-foreground">
                  10분이 넘도록 그대로면 데이터 저장소의 Actions 실행 기록과 비밀값을 확인하세요. 요청한 시각:{" "}
                  {formatDate(waiting.at, "HH:mm")}
                </p>
                <Button size="sm" variant="ghost" disabled={pending} onClick={() => act(() => abandonEtaxRequest(documentId), "요청을 접었습니다.")}>
                  <Undo2 /> 응답이 없으면 요청 접기
                </Button>
              </div>
            ) : null}
            {!connected ? <p className="text-muted-foreground">GitHub 동기화가 연결되어 있어야 요청을 보낼 수 있습니다.</p> : null}
            <div className="flex flex-wrap gap-2">
              {!etax || etax.state === "failed" ? (
                <>
                  <Button
                    disabled={pending || !connected || Boolean(waiting)}
                    onClick={() => act(() => requestEtaxIssue(documentId), "국세청 발행을 요청했습니다. 1~2분 뒤 결과가 표시됩니다.")}
                  >
                    <Send /> {etax ? "다시 발행 요청" : "국세청 발행(팝빌)"}
                  </Button>
                  {etax?.state === "failed" ? (
                    <Button
                      variant="outline"
                      disabled={pending || !connected || Boolean(waiting)}
                      onClick={() =>
                        act(() => requestEtaxIssue(documentId, { forceIssue: true }), "지연 발행으로 다시 요청했습니다.")
                      }
                      title="발행 기한이 지나 거부된 경우: 가산세를 감수하고 발행합니다."
                    >
                      지연 발행으로 다시 요청
                    </Button>
                  ) : null}
                </>
              ) : null}
              {etax && etax.state !== "queued" ? (
                <Button
                  variant="outline"
                  disabled={pending || !connected || Boolean(waiting)}
                  onClick={() => act(() => requestEtaxStatus(documentId), "상태 확인을 요청했습니다.")}
                >
                  <RefreshCw /> 국세청 상태 확인
                </Button>
              ) : null}
            </div>
            {etax?.state === "issued" ? (
              <div className="flex flex-wrap gap-2 border-t pt-3">
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="max-w-64"
                  aria-label="발행 안내 메일 받을 주소"
                  placeholder="거래처 메일 주소"
                />
                <Button
                  variant="outline"
                  disabled={pending || !connected || Boolean(waiting) || !email.trim()}
                  onClick={() => act(() => requestEtaxEmail(documentId, email), "메일 재전송을 요청했습니다.")}
                >
                  <Mail /> 메일 다시 보내기
                </Button>
              </div>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}

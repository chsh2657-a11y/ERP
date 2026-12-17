"use client";

import { Copy, Eye, EyeOff, ExternalLink, Landmark, PlugZap, RefreshCw, ShieldCheck, Wrench } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { markRelayInstalled, requestPopbillCheck, rotateRelayKey, savePopbillSettings } from "@/data/actions";
import { installEtaxRelay, updateGitHubToken, useDataset, useSession } from "@/data/session";
import { formatDate } from "@/lib/format";

// 팝빌 개발자센터(공식): 연동 신청·테스트 환경 안내
const POPBILL_TUTORIAL = "https://developers.popbill.com/guide/taxinvoice/java/getting-started/tutorial";
const POPBILL_HOME = "https://www.popbill.com";
const TOKEN_WITH_WORKFLOWS_URL =
  "https://github.com/settings/personal-access-tokens/new?name=DreamERP+sync+and+e-tax&description=DreamERP+ledger+sync+and+e-tax+relay&contents=write&workflows=write&expires_in=366";
const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

function Ext({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a className="inline-flex items-center gap-0.5 font-medium text-primary hover:underline" href={href} target="_blank" rel="noreferrer">
      {children} <ExternalLink className="size-3" aria-hidden />
    </a>
  );
}

export function PopbillSettings() {
  const db = useDataset();
  const { sync } = useSession();
  const pb = db.company.popbill;
  const connected = sync.kind !== "off" && !!sync.repo;
  const [enabled, setEnabled] = useState(pb?.enabled ?? false);
  const [test, setTest] = useState(pb?.test ?? true);
  const [userId, setUserId] = useState(pb?.userId ?? "");
  const [sendToNts, setSendToNts] = useState(pb?.sendToNts ?? true);
  const [showKey, setShowKey] = useState(false);
  const [token, setToken] = useState("");
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);

  const save = () =>
    startTransition(async () => {
      const res = await savePopbillSettings({ enabled, test, userId, sendToNts });
      if (!res.ok) return void toast.error(res.error);
      toast.success(enabled ? "전자세금계산서 연동 설정을 저장했습니다." : "전자세금계산서 연동을 껐습니다.");
    });

  const runBusy = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    try {
      await fn();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const secretsUrl = sync.repo ? `https://github.com/${sync.repo}/settings/secrets/actions/new` : null;
  const actionsUrl = sync.repo ? `https://github.com/${sync.repo}/actions` : null;
  const check = pb?.lastCheck;

  return (
    <Card data-testid="popbill-settings">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Landmark className="size-4" aria-hidden /> 전자세금계산서 (팝빌 · 국세청 전송)
        </CardTitle>
        <CardDescription>
          세금계산서를 국세청 인증 발행업체인 팝빌로 발행하면 국세청에 전송되고, 거래처 메일로 발행 안내가 자동으로 갑니다. 팝빌 비밀키는 이 앱에
          두지 않고 <strong>비공개 데이터 저장소의 GitHub Actions 비밀값</strong>에만 둡니다. 앱은 암호화한 요청만 올립니다.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5 text-sm">
        {!connected ? (
          <p className="rounded-md border border-dashed p-3 text-muted-foreground">
            먼저 위의 <strong>GitHub 동기화</strong>를 연결하세요. 발행 요청과 결과가 그 비공개 저장소를 거쳐 오갑니다.
          </p>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex items-center justify-between gap-3 rounded-md border p-3">
            <span>
              <span className="font-medium">연동 사용</span>
              <span className="block text-xs text-muted-foreground">세금계산서 화면에 ‘국세청 발행’ 버튼이 생깁니다.</span>
            </span>
            <Switch checked={enabled} onCheckedChange={setEnabled} aria-label="전자세금계산서 연동 사용" />
          </label>
          <label className="flex items-center justify-between gap-3 rounded-md border p-3">
            <span>
              <span className="font-medium">팝빌 테스트 환경</span>
              <span className="block text-xs text-muted-foreground">켜 두면 국세청에 실제로 신고되지 않습니다. 확인 후 끄세요.</span>
            </span>
            <Switch checked={test} onCheckedChange={setTest} aria-label="팝빌 테스트 환경" />
          </label>
          <label className="flex items-center justify-between gap-3 rounded-md border p-3">
            <span>
              <span className="font-medium">발행 즉시 국세청 전송</span>
              <span className="block text-xs text-muted-foreground">끄면 팝빌이 다음 영업일 오후 3시에 전송합니다.</span>
            </span>
            <Switch checked={sendToNts} onCheckedChange={setSendToNts} aria-label="발행 즉시 국세청 전송" />
          </label>
          <div className="space-y-1.5 rounded-md border p-3">
            <Label htmlFor="pb-user">팝빌 아이디 (선택)</Label>
            <Input id="pb-user" value={userId} onChange={(e) => setUserId(e.target.value)} placeholder="팝빌 회원 아이디" autoComplete="off" />
          </div>
        </div>
        <Button onClick={save} disabled={pending}>
          {pending ? "저장 중…" : "설정 저장"}
        </Button>

        {pb?.enabled && pb.relayKey ? (
          <ol className="list-decimal space-y-4 border-t pt-4 pl-5">
            <li className="space-y-1">
              <p className="font-medium">팝빌 연동 준비</p>
              <p className="text-muted-foreground">
                <Ext href={POPBILL_HOME}>팝빌</Ext>에 사업자 회원으로 가입하고 <strong>공동인증서(전자세금계산서용)</strong>를 등록합니다. 그다음{" "}
                <Ext href={POPBILL_TUTORIAL}>팝빌 개발자센터</Ext>에서 연동 신청을 해 <strong>링크아이디(LinkID)</strong>와{" "}
                <strong>비밀키(SecretKey)</strong>를 받습니다. 발행 1건마다 팝빌 요금(포인트)이 차감됩니다.
              </p>
            </li>
            <li className="space-y-2">
              <p className="font-medium">데이터 저장소에 비밀값 3개 넣기</p>
              <p className="text-muted-foreground">
                {secretsUrl ? <Ext href={secretsUrl}>{sync.repo} → Actions 비밀값 추가</Ext> : "데이터 저장소 → Settings → Secrets and variables → Actions"}{" "}
                에서 아래 이름으로 하나씩 추가합니다. 비밀키는 이 앱이나 대화창에 붙여 넣지 마세요.
              </p>
              <ul className="space-y-1.5">
                <li>
                  <code className="rounded bg-muted px-1.5 py-0.5">POPBILL_LINK_ID</code> — 팝빌 링크아이디
                </li>
                <li>
                  <code className="rounded bg-muted px-1.5 py-0.5">POPBILL_SECRET_KEY</code> — 팝빌 비밀키
                </li>
                <li className="space-y-1.5">
                  <span>
                    <code className="rounded bg-muted px-1.5 py-0.5">DREAMERP_RELAY_KEY</code> — 아래 중계 키 (요청·결과 파일을 잠그는 키)
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      readOnly
                      value={showKey ? pb.relayKey : "•".repeat(44)}
                      className="max-w-sm font-mono text-xs"
                      aria-label="중계 키"
                      data-testid="relay-key"
                    />
                    <Button size="icon" variant="outline" aria-label={showKey ? "중계 키 가리기" : "중계 키 보기"} onClick={() => setShowKey((v) => !v)}>
                      {showKey ? <EyeOff /> : <Eye />}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(pb.relayKey);
                          toast.success("중계 키를 복사했습니다. GitHub 비밀값에 붙여 넣으세요.");
                        } catch {
                          setShowKey(true);
                          toast.info("복사하지 못했습니다. 키를 직접 선택해 복사하세요.");
                        }
                      }}
                    >
                      <Copy /> 복사
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        startTransition(async () => {
                          const res = await rotateRelayKey();
                          if (!res.ok) return void toast.error(res.error);
                          toast.success("새 중계 키를 만들었습니다. GitHub 비밀값 DREAMERP_RELAY_KEY 도 바꾸세요.");
                        })
                      }
                    >
                      <RefreshCw /> 키 새로 만들기
                    </Button>
                  </div>
                </li>
              </ul>
            </li>
            <li className="space-y-2">
              <p className="font-medium">중계 설치</p>
              <p className="text-muted-foreground">
                데이터 저장소에 GitHub Actions 워크플로(<code>.github/workflows/dreamerp-etax.yml</code>)와 중계 스크립트를 올립니다. 동기화 토큰에{" "}
                <strong>Workflows: Read and write</strong> 권한도 있어야 합니다.
                {pb.installedAt ? ` 설치함: ${formatDate(pb.installedAt, "yyyy-MM-dd HH:mm")}` : ""}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant={pb.installedAt ? "outline" : "default"}
                  disabled={!connected || busy !== null}
                  onClick={() =>
                    runBusy("install", async () => {
                      await installEtaxRelay();
                      const res = await markRelayInstalled();
                      if (!res.ok) throw new Error(res.error);
                      toast.success("중계를 설치했습니다. 이제 ‘연결 점검’으로 확인하세요.");
                    })
                  }
                >
                  <Wrench /> {busy === "install" ? "설치 중…" : pb.installedAt ? "중계 다시 설치(업데이트)" : "중계 설치"}
                </Button>
                {actionsUrl ? (
                  <Button asChild variant="ghost">
                    <a href={actionsUrl} target="_blank" rel="noreferrer">
                      실행 기록 보기 <ExternalLink />
                    </a>
                  </Button>
                ) : null}
              </div>
              <details className="text-muted-foreground">
                <summary className="cursor-pointer">토큰 권한이 모자랄 때</summary>
                <div className="mt-2 space-y-2">
                  <p>
                    <Ext href={TOKEN_WITH_WORKFLOWS_URL}>Contents + Workflows 권한 토큰 만들기</Ext> (Only select repositories 에서 데이터 저장소 하나만
                    고르세요) 후 아래에 넣습니다. 또는 데이터 저장소에{" "}
                    <a className="text-primary hover:underline" href={`${base}/relay/dreamerp-etax.yml`} download>
                      워크플로 파일
                    </a>
                    과{" "}
                    <a className="text-primary hover:underline" href={`${base}/relay/popbill-relay.mjs`} download>
                      중계 스크립트
                    </a>
                    를 같은 경로로 직접 올려도 됩니다.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Input
                      type="password"
                      value={token}
                      onChange={(e) => setToken(e.target.value)}
                      placeholder="github_pat_…"
                      className="max-w-sm"
                      aria-label="새 GitHub 토큰"
                      autoComplete="off"
                    />
                    <Button
                      variant="outline"
                      disabled={!connected || !token.trim() || busy !== null}
                      onClick={() =>
                        runBusy("token", async () => {
                          await updateGitHubToken(token);
                          setToken("");
                          toast.success("동기화 토큰을 바꿨습니다.");
                        })
                      }
                    >
                      토큰 바꾸기
                    </Button>
                    {pb.installedAt ? null : (
                      <Button
                        variant="ghost"
                        onClick={() =>
                          startTransition(async () => {
                            const res = await markRelayInstalled();
                            if (res.ok) toast.success("직접 설치한 것으로 표시했습니다.");
                          })
                        }
                      >
                        직접 올렸어요
                      </Button>
                    )}
                  </div>
                </div>
              </details>
            </li>
            <li className="space-y-2">
              <p className="font-medium">연결 점검</p>
              <p className="text-muted-foreground">
                GitHub Actions 가 팝빌에 접속해 공동인증서 등록 여부, 잔여 포인트, 발행 단가를 확인합니다. 결과는 보통 1~2분 뒤 표시됩니다.
              </p>
              <Button
                variant="outline"
                disabled={!connected || !pb.installedAt || Boolean(pb.pendingCheck) || pending}
                onClick={() =>
                  startTransition(async () => {
                    const res = await requestPopbillCheck();
                    if (!res.ok) return void toast.error(res.error);
                    toast.success("점검을 요청했습니다.");
                  })
                }
              >
                <PlugZap /> {pb.pendingCheck ? "점검 결과 기다리는 중…" : "연결 점검"}
              </Button>
              {check ? (
                <div className="rounded-md border bg-muted/40 p-3" data-testid="popbill-check" data-ok={check.ok}>
                  <p className="flex items-center gap-1.5 font-medium">
                    <ShieldCheck className="size-4" style={{ color: check.ok ? "var(--status-good)" : "var(--status-critical)" }} aria-hidden />
                    {check.ok ? "정상" : "확인 필요"} {check.test ? "(테스트 환경)" : "(실제 환경)"} · {formatDate(check.at, "yyyy-MM-dd HH:mm")}
                  </p>
                  <p className="text-muted-foreground">{check.message}</p>
                  {check.balance != null || check.unitCost != null ? (
                    <p className="text-muted-foreground">
                      {check.balance != null ? `잔여 포인트 ${check.balance.toLocaleString("ko-KR")}` : ""}
                      {check.unitCost != null ? ` · 발행 단가 ${check.unitCost.toLocaleString("ko-KR")}` : ""}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </li>
          </ol>
        ) : null}
      </CardContent>
    </Card>
  );
}

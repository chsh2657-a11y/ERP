"use client";

import { Download, FolderGit2, KeyRound, Link2Off, RefreshCw, Upload } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { SyncIcon, syncLabel } from "@/components/app-shell/session-menu";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { WrongPassphraseError } from "@/data/crypto";
import {
  changePassphrase,
  connectGitHub,
  disconnectGitHub,
  exportBackup,
  importBackup,
  setAutoLockMinutes,
  syncNow,
  useSession,
} from "@/data/session";
import { downloadBlob } from "@/lib/download";
import { GitHubFields, GitHubGuide, parseRepo } from "./github-fields";
import { WipeLocalButton } from "./app-gate";
import { MIN_PASSPHRASE, PassphraseInput, StrengthMeter } from "./passphrase-input";

function errorText(e: unknown) {
  if (e instanceof WrongPassphraseError) return "장부 암호가 맞지 않습니다.";
  return e instanceof Error ? e.message : String(e);
}

const AUTOLOCK_OPTIONS = [5, 15, 30, 60, 0];

export function SecuritySettings() {
  const { sync, autoLockMinutes } = useSession();
  // 연결 정보는 세션 상태(sync.repo)에서 읽어야 연결·해제 즉시 화면이 바뀝니다.
  const connected = sync.kind !== "off" && !!sync.repo;

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <FolderGit2 className="size-4" aria-hidden /> GitHub 동기화
          </CardTitle>
          <CardDescription>
            장부를 내 비공개 GitHub 저장소에 암호화해 올려 두고, 휴대폰·PC 등 여러 기기에서 같은 장부를 씁니다. 저장소에는 암호로 잠긴
            파일만 올라갑니다.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/40 p-3 text-sm">
            <SyncIcon sync={sync} className="size-4" />
            <span
              className="min-w-0 flex-1 break-words"
              data-testid="settings-sync-status"
              data-sync-kind={sync.kind}
              data-last-sync={sync.lastSyncAt ?? ""}
            >
              {syncLabel(sync)}
              {connected ? ` · ${sync.repo}` : ""}
            </span>
            {connected ? (
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={sync.kind === "syncing"} onClick={() => void syncNow()}>
                  <RefreshCw /> 지금 동기화
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={async () => {
                    await disconnectGitHub();
                    toast.success("연결을 끊었습니다. 저장소의 데이터는 그대로 남아 있습니다.");
                  }}
                >
                  <Link2Off /> 연결 끊기
                </Button>
              </div>
            ) : null}
          </div>
          {!connected ? <ConnectForm /> : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <KeyRound className="size-4" aria-hidden /> 잠금과 암호
          </CardTitle>
          <CardDescription>장부 암호는 이 기기에도 GitHub에도 저장되지 않습니다. 잊으면 복구할 수 없으니 따로 적어 두세요.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex flex-wrap items-center gap-3">
            <Label htmlFor="autolock" className="shrink-0">
              자동 잠금
            </Label>
            <Select
              value={String(autoLockMinutes)}
              onValueChange={async (v) => {
                await setAutoLockMinutes(Number(v));
                toast.success("자동 잠금 시간을 바꿨습니다.");
              }}
            >
              <SelectTrigger id="autolock" className="w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {AUTOLOCK_OPTIONS.map((m) => (
                  <SelectItem key={m} value={String(m)}>
                    {m === 0 ? "자동 잠금 안 함" : `${m}분 동안 쓰지 않으면`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <ChangePassphraseForm />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Download className="size-4" aria-hidden /> 백업 파일
          </CardTitle>
          <CardDescription>
            지금 장부 암호로 잠긴 백업 파일을 내려받거나, 백업 파일을 지금 장부에 합칩니다(같은 항목은 더 최근에 고친 쪽이 남습니다).
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={async () => {
              try {
                const text = await exportBackup();
                const day = new Date().toISOString().slice(0, 10);
                downloadBlob(new Blob([text], { type: "application/json" }), `dreamerp-backup-${day}.json`);
              } catch (e) {
                toast.error(errorText(e));
              }
            }}
          >
            <Download /> 백업 내려받기
          </Button>
          <ImportBackupButton />
          <WipeLocalButton variant="outline" />
        </CardContent>
      </Card>
    </>
  );
}

function ConnectForm() {
  const [repo, setRepo] = useState("");
  const [token, setToken] = useState("");
  const [pass, setPass] = useState("");
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const target = parseRepo(repo);
        if (!target) return void toast.error("저장소는 '사용자/저장소' 형식으로 적어 주세요.");
        startTransition(async () => {
          try {
            await connectGitHub({ ...target, token }, pass);
            setToken("");
            setPass("");
            toast.success("GitHub 저장소와 연결했습니다.");
          } catch (err) {
            toast.error(errorText(err));
          }
        });
      }}
    >
      <GitHubGuide />
      <GitHubFields repo={repo} token={token} onRepo={setRepo} onToken={setToken} />
      <div className="space-y-1.5">
        <Label htmlFor="connect-pass">장부 암호 확인</Label>
        <PassphraseInput id="connect-pass" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="current-password" required />
      </div>
      <Button type="submit" disabled={pending || !repo || !token || !pass}>
        <FolderGit2 /> {pending ? "연결하는 중…" : "연결하고 동기화"}
      </Button>
    </form>
  );
}

function ChangePassphraseForm() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [next2, setNext2] = useState("");
  const [pending, startTransition] = useTransition();
  const error =
    next.length > 0 && next.length < MIN_PASSPHRASE
      ? `새 암호는 ${MIN_PASSPHRASE}자 이상으로 정하세요.`
      : next2 && next !== next2
        ? "두 암호가 다릅니다."
        : null;
  return (
    <form
      className="grid gap-3 sm:grid-cols-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (error) return;
        startTransition(async () => {
          try {
            await changePassphrase(current, next);
            setCurrent("");
            setNext("");
            setNext2("");
            toast.success("장부 암호를 바꿨습니다. 다른 기기는 다음 동기화 때 새 암호를 묻습니다.");
          } catch (err) {
            toast.error(errorText(err));
          }
        });
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor="cur-pass">지금 암호</Label>
        <PassphraseInput id="cur-pass" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" required />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="new-pass">새 암호</Label>
        <PassphraseInput id="new-pass" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" required />
        <StrengthMeter value={next} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="new-pass2">새 암호 확인</Label>
        <PassphraseInput id="new-pass2" value={next2} onChange={(e) => setNext2(e.target.value)} autoComplete="new-password" required />
      </div>
      {error ? <p className="text-sm text-destructive sm:col-span-3">{error}</p> : null}
      <div className="sm:col-span-3">
        <Button type="submit" variant="outline" disabled={pending || !!error || !current || !next2}>
          {pending ? "바꾸는 중…" : "암호 바꾸기"}
        </Button>
      </div>
    </form>
  );
}

function ImportBackupButton() {
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState<string | null>(null);
  const [pass, setPass] = useState("");
  const [pending, startTransition] = useTransition();
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="application/json,.json"
        className="hidden"
        aria-label="백업 파일 선택"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) setText(await file.text());
        }}
      />
      <Button variant="outline" onClick={() => input.current?.click()}>
        <Upload /> 백업 불러오기
      </Button>
      <Dialog open={text !== null} onOpenChange={(open) => !open && setText(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>백업 파일 합치기</DialogTitle>
            <DialogDescription>백업을 만들 때 쓰던 장부 암호를 넣으세요.</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              startTransition(async () => {
                try {
                  await importBackup(text ?? "", pass);
                  setText(null);
                  setPass("");
                  toast.success("백업을 장부에 합쳤습니다.");
                } catch (err) {
                  toast.error(errorText(err));
                }
              });
            }}
          >
            <PassphraseInput value={pass} onChange={(e) => setPass(e.target.value)} aria-label="백업 암호" required />
            <Button type="submit" className="w-full" disabled={pending || !pass}>
              {pending ? "합치는 중…" : "합치기"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

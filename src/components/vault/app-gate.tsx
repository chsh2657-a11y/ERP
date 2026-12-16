"use client";

import { FlaskConical, KeyRound, Lock, ShieldCheck } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { Brand } from "@/components/app-shell/brand";
import { ThemeToggle } from "@/components/app-shell/theme-toggle";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { WrongPassphraseError } from "@/data/crypto";
import {
  acceptRemotePassphrase,
  createNew,
  exitDemo,
  importFromGitHub,
  initSession,
  startDemo,
  unlock,
  useSession,
  wipeLocal,
} from "@/data/session";
import { GitHubFields, GitHubGuide, parseRepo } from "./github-fields";
import { MIN_PASSPHRASE, PassphraseInput, StrengthMeter } from "./passphrase-input";

function errorText(e: unknown) {
  if (e instanceof WrongPassphraseError) return "암호가 맞지 않습니다.";
  return e instanceof Error ? e.message : String(e);
}

/** 잠금이 풀렸을 때만 ERP 화면을 보여 줍니다. */
export function AppGate({ children }: { children: React.ReactNode }) {
  const { phase } = useSession();

  useEffect(() => {
    void initSession();
  }, []);

  if (phase === "loading") {
    return (
      <div className="grid min-h-svh place-items-center p-6" aria-busy="true">
        <Skeleton className="h-64 w-full max-w-md" />
      </div>
    );
  }
  if (phase === "welcome") return <Welcome />;
  if (phase === "locked") return <LockScreen />;
  return (
    <>
      {phase === "demo" ? <DemoBanner /> : null}
      {children}
      <RemoteKeyDialog />
    </>
  );
}

function GateFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-6 bg-muted/40 px-4 py-10">
      <div className="flex w-full max-w-md items-center justify-between">
        <Brand href="/dashboard" />
        <ThemeToggle />
      </div>
      {children}
      <p className="max-w-md text-center text-xs text-muted-foreground">
        장부는 이 브라우저에서 암호화된 뒤에만 저장·전송됩니다. 이 사이트(GitHub Pages)에는 화면 파일만 있고, 장부 데이터는 없습니다.
      </p>
    </div>
  );
}

function Welcome() {
  const [pending, startTransition] = useTransition();
  const [company, setCompany] = useState("");
  const [pass, setPass] = useState("");
  const [pass2, setPass2] = useState("");
  const [understood, setUnderstood] = useState(false);
  const [repo, setRepo] = useState("");
  const [token, setToken] = useState("");
  const [importPass, setImportPass] = useState("");

  const createError =
    pass.length > 0 && pass.length < MIN_PASSPHRASE
      ? `암호는 ${MIN_PASSPHRASE}자 이상으로 정하세요.`
      : pass2 && pass !== pass2
        ? "두 암호가 다릅니다."
        : null;

  return (
    <GateFrame>
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="size-5 text-primary" aria-hidden /> 나만 쓰는 장부
          </CardTitle>
          <CardDescription>
            암호를 아는 사람만 열 수 있습니다. 사이트 주소가 알려져도 장부 내용은 보이지 않습니다.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="new">
            <TabsList className="mb-4 grid w-full grid-cols-2">
              <TabsTrigger value="new">새로 시작</TabsTrigger>
              <TabsTrigger value="import">GitHub에서 불러오기</TabsTrigger>
            </TabsList>

            <TabsContent value="new">
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (createError || !understood) return;
                  startTransition(async () => {
                    try {
                      await createNew(pass, company);
                      toast.success("장부를 만들었습니다. 설정에서 사업자 정보를 채워 주세요.");
                    } catch (err) {
                      toast.error(errorText(err));
                    }
                  });
                }}
              >
                <div className="space-y-1.5">
                  <Label htmlFor="company">상호(나중에 바꿀 수 있음)</Label>
                  <Input id="company" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="드림스튜디오" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pass">장부 암호</Label>
                  <PassphraseInput id="pass" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="new-password" required />
                  <StrengthMeter value={pass} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pass2">암호 확인</Label>
                  <PassphraseInput id="pass2" value={pass2} onChange={(e) => setPass2(e.target.value)} autoComplete="new-password" required />
                </div>
                {createError ? <p className="text-sm text-destructive">{createError}</p> : null}
                <label className="flex items-start gap-2 rounded-md border bg-muted/40 p-3 text-sm">
                  <input type="checkbox" className="mt-1" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} />
                  <span>
                    암호를 잊으면 <strong>누구도 장부를 복구할 수 없다</strong>는 것을 이해했습니다. (암호는 어디에도 저장되지 않습니다)
                  </span>
                </label>
                <Button type="submit" className="w-full" disabled={pending || !!createError || !pass2 || !understood}>
                  <KeyRound /> {pending ? "암호 키를 만드는 중…" : "장부 만들기"}
                </Button>
              </form>
            </TabsContent>

            <TabsContent value="import">
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  const target = parseRepo(repo);
                  if (!target) return void toast.error("저장소는 '사용자/저장소' 형식으로 적어 주세요.");
                  startTransition(async () => {
                    try {
                      await importFromGitHub({ ...target, token }, importPass);
                      toast.success("GitHub에서 장부를 불러왔습니다.");
                    } catch (err) {
                      toast.error(errorText(err));
                    }
                  });
                }}
              >
                <p className="text-sm text-muted-foreground">
                  다른 기기에서 쓰던 장부를 이 기기로 가져옵니다. 그 기기의 설정 → 동기화에서 연결한 저장소와 장부 암호를 넣으세요.
                </p>
                <GitHubFields repo={repo} token={token} onRepo={setRepo} onToken={setToken} />
                <div className="space-y-1.5">
                  <Label htmlFor="import-pass">장부 암호</Label>
                  <PassphraseInput id="import-pass" value={importPass} onChange={(e) => setImportPass(e.target.value)} autoComplete="current-password" required />
                </div>
                <Button type="submit" className="w-full" disabled={pending || !repo || !token || !importPass}>
                  {pending ? "불러오는 중…" : "불러오기"}
                </Button>
                <details className="text-sm">
                  <summary className="cursor-pointer text-muted-foreground">저장소·토큰 만드는 법</summary>
                  <div className="pt-2">
                    <GitHubGuide />
                  </div>
                </details>
              </form>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      <Button
        variant="link"
        className="text-muted-foreground"
        onClick={async () => {
          const { makeDemoData } = await import("@/data/demo");
          startDemo(makeDemoData());
        }}
      >
        <FlaskConical /> 데모 데이터로 먼저 둘러보기(저장 안 됨)
      </Button>
    </GateFrame>
  );
}

function LockScreen() {
  const [pending, startTransition] = useTransition();
  const [pass, setPass] = useState("");
  const [error, setError] = useState<string | null>(null);

  return (
    <GateFrame>
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Lock className="size-5 text-primary" aria-hidden /> 장부가 잠겨 있습니다
          </CardTitle>
          <CardDescription>장부 암호를 넣으면 이 기기에서 잠금이 풀립니다.</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              setError(null);
              startTransition(async () => {
                try {
                  await unlock(pass);
                } catch (err) {
                  setError(errorText(err));
                  setPass("");
                }
              });
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="unlock-pass">장부 암호</Label>
              <PassphraseInput
                id="unlock-pass"
                value={pass}
                onChange={(e) => setPass(e.target.value)}
                autoComplete="current-password"
                autoFocus
                required
                aria-invalid={!!error}
              />
            </div>
            {error ? <p className="text-sm text-destructive">{error}</p> : null}
            <Button type="submit" className="w-full" disabled={pending || !pass}>
              {pending ? "여는 중…" : "잠금 풀기"}
            </Button>
          </form>
        </CardContent>
      </Card>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Button
          variant="link"
          className="text-muted-foreground"
          onClick={async () => {
            const { makeDemoData } = await import("@/data/demo");
            startDemo(makeDemoData());
          }}
        >
          <FlaskConical /> 데모 보기
        </Button>
        <WipeLocalButton />
      </div>
    </GateFrame>
  );
}

export function WipeLocalButton({ variant = "link" }: { variant?: "link" | "outline" }) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant={variant} className={variant === "link" ? "text-destructive" : "text-destructive"}>
          이 기기에서 장부 지우기
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>이 기기의 장부를 지울까요?</AlertDialogTitle>
          <AlertDialogDescription>
            이 브라우저에 저장된 장부와 GitHub 연결 정보가 지워집니다. GitHub 저장소에 동기화된 장부는 그대로 남아 있어 ‘GitHub에서
            불러오기’로 되찾을 수 있습니다. 동기화하지 않은 장부는 백업 파일이 없으면 되돌릴 수 없습니다.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>취소</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-white hover:bg-destructive/90"
            onClick={async () => {
              await wipeLocal();
              toast.success("이 기기의 장부를 지웠습니다.");
            }}
          >
            지우기
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function DemoBanner() {
  return (
    <div className="sticky top-0 z-40 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b bg-amber-50 px-4 py-2 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-50">
      <FlaskConical className="size-4" aria-hidden />
      <span>데모 모드입니다. 고친 내용은 저장되지 않고, 창을 닫으면 사라집니다.</span>
      <Button size="sm" variant="outline" className="h-7" onClick={exitDemo}>
        데모 끝내기
      </Button>
    </div>
  );
}

function RemoteKeyDialog() {
  const { remoteKeyChange } = useSession();
  const [pass, setPass] = useState("");
  const [pending, startTransition] = useTransition();
  return (
    <Dialog open={remoteKeyChange}>
      <DialogContent showCloseButton={false} onEscapeKeyDown={(e) => e.preventDefault()} onPointerDownOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>다른 기기에서 장부 암호를 바꿨습니다</DialogTitle>
          <DialogDescription>
            GitHub에 있는 장부가 새 암호로 잠겨 있어 동기화를 멈췄습니다. 새 암호를 넣으면 이 기기도 새 암호로 바뀌고 동기화를 이어 갑니다.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            startTransition(async () => {
              try {
                await acceptRemotePassphrase(pass);
                setPass("");
                toast.success("새 암호로 바꾸고 동기화했습니다.");
              } catch (err) {
                toast.error(errorText(err));
              }
            });
          }}
        >
          <PassphraseInput value={pass} onChange={(e) => setPass(e.target.value)} aria-label="새 장부 암호" autoComplete="current-password" required />
          <Button type="submit" className="w-full" disabled={pending || !pass}>
            {pending ? "확인 중…" : "새 암호로 열기"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

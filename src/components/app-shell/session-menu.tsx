"use client";

import { CloudAlert, CloudCheck, CloudOff, FlaskConical, Lock, RefreshCw, Settings } from "lucide-react";
import Link from "next/link";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { exitDemo, lock, syncNow, useDataset, useSession, type SyncStatus } from "@/data/session";
import { formatDate } from "@/lib/format";

export function syncLabel(sync: SyncStatus, demo = false) {
  if (demo) return "데모 — 저장 안 됨";
  switch (sync.kind) {
    case "off":
      return "이 기기에만 저장";
    case "syncing":
      return "동기화 중…";
    case "offline":
      return "오프라인 — 연결되면 동기화";
    case "error":
      return `동기화 오류: ${sync.message ?? ""}`;
    default:
      return sync.lastSyncAt ? `동기화됨 ${formatDate(sync.lastSyncAt, "M/d HH:mm")}` : "동기화 대기";
  }
}

export function SyncIcon({ sync, demo = false, className }: { sync: SyncStatus; demo?: boolean; className?: string }) {
  if (demo) return <FlaskConical className={className} aria-hidden />;
  if (sync.kind === "syncing") return <RefreshCw className={`${className ?? ""} animate-spin`} aria-hidden />;
  if (sync.kind === "error") return <CloudAlert className={className} style={{ color: "var(--status-critical)" }} aria-hidden />;
  if (sync.kind === "off" || sync.kind === "offline") return <CloudOff className={className} aria-hidden />;
  return <CloudCheck className={className} style={{ color: "var(--status-good)" }} aria-hidden />;
}

function MenuItems({ demo, canSync }: { demo: boolean; canSync: boolean }) {
  return (
    <>
      {canSync ? (
        <DropdownMenuItem onSelect={() => void syncNow()}>
          <RefreshCw /> 지금 동기화
        </DropdownMenuItem>
      ) : null}
      {!demo ? (
        <DropdownMenuItem asChild>
          <Link href="/settings">
            <Settings /> 설정 · 동기화 · 백업
          </Link>
        </DropdownMenuItem>
      ) : null}
      <DropdownMenuSeparator />
      {demo ? (
        <DropdownMenuItem onSelect={exitDemo}>
          <FlaskConical /> 데모 끝내기
        </DropdownMenuItem>
      ) : (
        <DropdownMenuItem onSelect={() => void lock()}>
          <Lock /> 잠그기
        </DropdownMenuItem>
      )}
    </>
  );
}

/** 사이드바 아래: 상호, 동기화 상태, 잠금 */
export function SessionMenu() {
  const { phase, sync } = useSession();
  const db = useDataset();
  const demo = phase === "demo";
  const name = db.company.name || "내 사업장";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex w-full items-center gap-2.5 rounded-md p-2 text-left outline-none hover:bg-sidebar-accent/60 focus-visible:ring-2 focus-visible:ring-ring">
        <Avatar className="size-8">
          <AvatarFallback className="bg-primary/10 text-xs font-medium text-primary">{name.slice(0, 2)}</AvatarFallback>
        </Avatar>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{name}</span>
          <span
            className="flex items-center gap-1 truncate text-xs text-muted-foreground"
            data-testid="sync-status"
            data-sync-kind={demo ? "demo" : sync.kind}
            data-last-sync={sync.lastSyncAt ?? ""}
          >
            <SyncIcon sync={sync} demo={demo} className="size-3 shrink-0" />
            <span className="truncate">{syncLabel(sync, demo)}</span>
          </span>
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" side="top" className="w-60">
        <DropdownMenuLabel className="font-normal text-muted-foreground">{sync.repo ? `GitHub: ${sync.repo}` : syncLabel(sync, demo)}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <MenuItems demo={demo} canSync={!demo && sync.kind !== "off"} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** 휴대폰 상단바: 동기화 상태 아이콘과 잠금 */
export function SessionButtons() {
  const { phase, sync } = useSession();
  const demo = phase === "demo";
  return (
    <div className="flex items-center gap-1">
      <DropdownMenu>
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label={syncLabel(sync, demo)}>
                <SyncIcon sync={sync} demo={demo} />
              </Button>
            </DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent>{syncLabel(sync, demo)}</TooltipContent>
        </Tooltip>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuLabel className="font-normal text-muted-foreground">{syncLabel(sync, demo)}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <MenuItems demo={demo} canSync={!demo && sync.kind !== "off"} />
        </DropdownMenuContent>
      </DropdownMenu>
      {!demo ? (
        <Button variant="ghost" size="icon-sm" aria-label="잠그기" onClick={() => void lock()}>
          <Lock />
        </Button>
      ) : null}
    </div>
  );
}

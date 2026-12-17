"use client";

import { useSyncExternalStore } from "react";
import { createVault, openVault, seal, unseal, WrongPassphraseError, type Sealed, type VaultParams } from "./crypto";
import { hasPendingRelay, RELAY_SCRIPT_PATH, RELAY_WORKFLOW_PATH } from "@/etax/popbill";
import { commitFiles, getHead, getRepo, getTree, GitHubError, NotFastForwardError } from "./github";
import { idb } from "./idb";
import { mergeDatasets, normalizeDataset } from "./merge";
import { inspectRemote, RemoteKeyChangedError, syncOnce, type SyncState } from "./sync";
import { emptyDataset, type Dataset } from "./types";

// 앱 전체 상태: 잠금 여부, 장부 데이터, 동기화 상태.
// 이 기기에는 암호화된 데이터만 저장되고, 잠금을 풀면 메모리에서만 복호화해 씁니다.

export type Phase = "loading" | "welcome" | "locked" | "unlocked" | "demo";

export interface SyncStatus {
  kind: "off" | "idle" | "syncing" | "error" | "offline";
  message?: string;
  lastSyncAt?: string | null;
  repo?: string;
}

interface Meta {
  params: VaultParams;
  autoLockMinutes: number;
}

interface LocalState {
  dataset: Dataset;
  sync: SyncState | null;
}

export interface SessionSnapshot {
  phase: Phase;
  sync: SyncStatus;
  autoLockMinutes: number;
  /** 다른 기기에서 암호가 바뀌어 새 암호가 필요함 */
  remoteKeyChange: boolean;
}

const META_KEY = "meta";
const STATE_KEY = "state";
const LOCAL_AAD = "local-state";
const BACKUP_AAD = "backup";
const DEFAULT_AUTOLOCK = 15;

// ── 메모리 상태 ───────────────────────────────────────────────
let session: SessionSnapshot = {
  phase: "loading",
  sync: { kind: "off" },
  autoLockMinutes: DEFAULT_AUTOLOCK,
  remoteKeyChange: false,
};
let db: Dataset | null = null;
let version = 0;
let key: CryptoKey | null = null;
let meta: Meta | null = null;
let syncState: SyncState | null = null;
let pendingRemoteParams: VaultParams | null = null;

const sessionListeners = new Set<() => void>();
const dataListeners = new Set<() => void>();

function setSession(patch: Partial<SessionSnapshot>) {
  session = { ...session, ...patch };
  sessionListeners.forEach((l) => l());
}

function syncStatusFromState(kind: SyncStatus["kind"] = "idle", message?: string): SyncStatus {
  if (!syncState) return { kind: "off" };
  return {
    kind,
    message,
    lastSyncAt: syncState.lastSyncAt,
    repo: `${syncState.config.owner}/${syncState.config.repo}`,
  };
}

function setDb(next: Dataset | null) {
  // 예전 버전 데이터에 프로젝트 번호를 붙이는 등 형식을 맞춥니다(바뀐 것이 없으면 그대로).
  db = next ? normalizeDataset(next) : null;
  version++;
  dataListeners.forEach((l) => l());
}

// ── React 훅 ─────────────────────────────────────────────────
export function useSession() {
  return useSyncExternalStore(
    (l) => (sessionListeners.add(l), () => sessionListeners.delete(l)),
    () => session,
    () => session,
  );
}

const subscribeData = (l: () => void) => (dataListeners.add(l), () => dataListeners.delete(l));

/** 잠금이 풀린 화면 안에서만 씁니다. */
export function useDataset(): Dataset {
  const snapshot = useSyncExternalStore(subscribeData, () => db, () => db);
  if (!snapshot) throw new Error("장부가 잠겨 있습니다.");
  return snapshot;
}

export function getDataset(): Dataset {
  if (!db) throw new Error("장부가 잠겨 있습니다.");
  return db;
}

// ── 저장 ─────────────────────────────────────────────────────
// 모든 저장은 한 줄로 차례대로 실행합니다. 암호를 바꾸는 중에 예전 키로 저장하는 일이 없도록
// 키는 실행하는 순간의 값을 씁니다.
let persistChain: Promise<void> = Promise.resolve();

function enqueue(task: () => Promise<void>) {
  const next = persistChain.then(task);
  persistChain = next.catch((e) => console.error("로컬 저장 실패", e));
  return next;
}

async function sealState(k: CryptoKey, state: LocalState) {
  return seal(k, JSON.stringify(state), LOCAL_AAD);
}

/** 암호 매개변수(meta)와 장부(state)를 한 트랜잭션으로 저장합니다. */
async function writeVault(k: CryptoKey, m: Meta, state: LocalState) {
  await idb.setMany([
    [STATE_KEY, await sealState(k, state)],
    [META_KEY, m],
  ]);
}

function persistNow() {
  return enqueue(async () => {
    if (session.phase !== "unlocked" || !key || !db) return;
    await idb.set(STATE_KEY, await sealState(key, { dataset: db, sync: syncState }));
  }).catch(() => undefined);
}

/**
 * 지금까지의 변경이 이 기기(IndexedDB)에 저장될 때까지 기다립니다.
 * commit()이 예약한 저장(마이크로태스크)이 줄에 들어간 다음의 끝을 기다리므로,
 * 이 약속이 끝난 뒤에는 새로 고치거나 창을 닫아도 방금 고친 내용이 남습니다.
 */
export async function whenSaved(): Promise<void> {
  await Promise.resolve();
  await persistChain;
}

// 변경은 곧바로(같은 작업 묶음이 끝나자마자) 암호화해 저장합니다. 늦게 저장하면
// 바로 새로 고침하거나 창을 닫을 때 방금 고친 내용이 사라질 수 있습니다.
let persistQueued = false;
function schedulePersist() {
  if (persistQueued) return;
  persistQueued = true;
  queueMicrotask(() => {
    persistQueued = false;
    void persistNow();
  });
}

/** 데이터 변경: 새 객체를 만들어 바꿉니다. 저장과 동기화는 자동으로 이어집니다. */
export function commit(mutate: (draft: Dataset) => void) {
  if (!db) throw new Error("장부가 잠겨 있습니다.");
  const draft: Dataset = { ...db, deleted: { ...db.deleted } };
  mutate(draft);
  setDb(draft);
  if (session.phase === "unlocked") {
    schedulePersist();
    scheduleSync(4000);
  }
}

// ── 동기화 ───────────────────────────────────────────────────
let syncTimer: ReturnType<typeof setTimeout> | null = null;
let syncing = false;
let syncAgain = false;
let lastSyncAttempt = 0;

function scheduleSync(delay: number) {
  if (!syncState || session.phase !== "unlocked") return;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => void syncNow(), delay);
}

export async function syncNow(): Promise<void> {
  if (!syncState || !key || !meta || !db || session.phase !== "unlocked" || session.remoteKeyChange) return;
  if (syncing) {
    syncAgain = true;
    return;
  }
  syncing = true;
  lastSyncAttempt = Date.now();
  setSession({ sync: syncStatusFromState("syncing") });
  const startVersion = version;
  const startDb = db;
  const startKey = key;
  try {
    const result = await syncOnce({ db: startDb, state: syncState, key, params: meta.params });
    if (session.phase !== "unlocked") return;
    // 동기화하는 동안 암호를 바꿨으면 '새 키로 다시 올리기' 표시를 잃지 않게 합니다.
    const rekeyPending = key !== startKey && !!syncState?.rekey;
    syncState = rekeyPending ? { ...result.state, rekey: true } : result.state;
    if (result.changedLocal) {
      // 동기화하는 동안 이 기기에서 고친 내용이 있으면 함께 합칩니다.
      setDb(version === startVersion ? result.db : mergeDatasets(db!, result.db));
    }
    if (version !== startVersion) syncAgain = true;
    // 이 기기에 먼저 저장한 뒤 '동기화됨'으로 표시합니다(곧바로 새로 고쳐도 받은 내용이 남도록).
    await persistNow();
    setSession({ sync: syncStatusFromState("idle") });
  } catch (e) {
    if (e instanceof RemoteKeyChangedError) {
      pendingRemoteParams = e.params;
      setSession({ remoteKeyChange: true, sync: syncStatusFromState("error", e.message) });
    } else if (e instanceof GitHubError && e.status === 0) {
      setSession({ sync: syncStatusFromState("offline", e.message) });
    } else {
      setSession({ sync: syncStatusFromState("error", e instanceof Error ? e.message : String(e)) });
    }
  } finally {
    syncing = false;
    if (syncAgain) {
      syncAgain = false;
      scheduleSync(1500);
    }
  }
}

// ── 자동 잠금 · 화면 전환 ─────────────────────────────────────
let lastActivity = Date.now();
let watchersStarted = false;

function startWatchers() {
  if (watchersStarted || typeof window === "undefined") return;
  watchersStarted = true;
  const touch = () => (lastActivity = Date.now());
  for (const ev of ["pointerdown", "keydown", "wheel", "touchstart"]) window.addEventListener(ev, touch, { passive: true });
  document.addEventListener("visibilitychange", () => {
    if (session.phase !== "unlocked") return;
    if (document.visibilityState === "hidden") {
      void persistNow();
      if (syncState) void syncNow();
    } else if (Date.now() - lastSyncAttempt > 30_000) {
      void syncNow();
    }
  });
  window.addEventListener("online", () => void syncNow());
  window.addEventListener("pagehide", () => void persistNow());
  setInterval(() => {
    if (session.phase !== "unlocked") return;
    if (session.autoLockMinutes > 0 && Date.now() - lastActivity > session.autoLockMinutes * 60_000) {
      void lock();
      return;
    }
    // 전자세금계산서 요청을 기다리는 동안에는 20초마다 결과를 확인합니다.
    const interval = hasPendingRelay(db) ? 18_000 : 120_000;
    if (document.visibilityState === "visible" && Date.now() - lastSyncAttempt > interval) void syncNow();
  }, 20_000);
}

// ── 금고 수명주기 ─────────────────────────────────────────────
export async function initSession() {
  if (session.phase !== "loading") return;
  try {
    meta = (await idb.get<Meta>(META_KEY)) ?? null;
  } catch {
    meta = null;
  }
  setSession({ phase: meta ? "locked" : "welcome", autoLockMinutes: meta?.autoLockMinutes ?? DEFAULT_AUTOLOCK });
}

/**
 * 잠금 해제 상태로 바꿉니다. 새로 만들거나 불러온 장부(fresh)는 화면을 열기 전에 먼저 저장해서,
 * 곧바로 새로 고침해도 장부와 GitHub 연결 정보가 남아 있게 합니다.
 */
async function becomeUnlocked(k: CryptoKey, m: Meta, data: Dataset, sync: SyncState | null, fresh: boolean) {
  if (fresh) await enqueue(() => writeVault(k, m, { dataset: data, sync }));
  key = k;
  meta = m;
  syncState = sync;
  lastActivity = Date.now();
  setDb(data);
  // 잠금을 풀면 곧바로 동기화하므로, 그동안 예전 '동기화됨' 표시가 보이지 않게 합니다.
  setSession({ phase: "unlocked", remoteKeyChange: false, autoLockMinutes: m.autoLockMinutes, sync: syncStatusFromState(sync ? "syncing" : "idle") });
  startWatchers();
  if (syncState) void syncNow();
}

export async function createNew(passphrase: string, companyName?: string) {
  const { key: k, params } = await createVault(passphrase);
  const data = emptyDataset();
  if (companyName?.trim()) data.company = { ...data.company, name: companyName.trim() };
  await becomeUnlocked(k, { params, autoLockMinutes: DEFAULT_AUTOLOCK }, data, null, true);
}

export async function unlock(passphrase: string) {
  if (!meta) throw new Error("이 기기에 저장된 장부가 없습니다.");
  const k = await openVault(passphrase, meta.params);
  const sealed = await idb.get<Sealed>(STATE_KEY);
  const state: LocalState = sealed
    ? (JSON.parse(await unseal(k, sealed, LOCAL_AAD)) as LocalState)
    : { dataset: emptyDataset(), sync: null };
  await becomeUnlocked(k, meta, state.dataset, state.sync, false);
}

export async function lock() {
  if (session.phase === "demo") return exitDemo();
  if (session.phase !== "unlocked") return;
  await persistNow();
  key = null;
  syncState = null;
  pendingRemoteParams = null;
  if (syncTimer) clearTimeout(syncTimer);
  setSession({ phase: "locked", sync: { kind: "off" }, remoteKeyChange: false });
  setDb(null);
}

export function startDemo(data: Dataset) {
  setDb(data);
  setSession({ phase: "demo", sync: { kind: "off" } });
}

export function exitDemo() {
  setSession({ phase: meta ? "locked" : "welcome" });
  setDb(null);
}

/** 이 기기의 장부를 모두 지웁니다(GitHub 에 올린 데이터는 그대로). */
export async function wipeLocal() {
  await idb.clear();
  key = null;
  meta = null;
  syncState = null;
  setSession({ phase: "welcome", sync: { kind: "off" }, remoteKeyChange: false });
  setDb(null);
}

export async function setAutoLockMinutes(minutes: number) {
  if (!meta) return;
  await enqueue(async () => {
    meta = { ...meta!, autoLockMinutes: minutes };
    await idb.set(META_KEY, meta);
  });
  setSession({ autoLockMinutes: minutes });
}

async function verifyPassphrase(passphrase: string) {
  if (!meta) throw new Error("장부가 없습니다.");
  await openVault(passphrase, meta.params);
}

export async function changePassphrase(current: string, next: string) {
  await verifyPassphrase(current);
  const { key: k, params } = await createVault(next);
  await enqueue(async () => {
    const m: Meta = { ...meta!, params };
    const sync = syncState ? { ...syncState, rekey: true } : null;
    await writeVault(k, m, { dataset: db!, sync });
    key = k;
    meta = m;
    syncState = sync;
  });
  void syncNow();
}

// ── GitHub 연결 ──────────────────────────────────────────────
export interface GitHubInput {
  owner: string;
  repo: string;
  token: string;
}

function cleanInput(input: GitHubInput): GitHubInput {
  return { owner: input.owner.trim(), repo: input.repo.trim().replace(/\.git$/, ""), token: input.token.trim() };
}

/** 다른 기기에서 쓰던 장부를 GitHub 에서 불러와 이 기기에 새로 만듭니다. */
export async function importFromGitHub(input: GitHubInput, passphrase: string) {
  const cfg = cleanInput(input);
  const { branch, params } = await inspectRemote(cfg);
  if (!params) throw new Error("이 저장소에는 아직 DreamERP 데이터가 없습니다. '새로 시작'으로 장부를 만든 뒤 설정에서 연결하세요.");
  const k = await openVault(passphrase, params);
  const state: SyncState = { config: { ...cfg, branch }, head: null, treeSha: null, known: {}, plain: {}, lastSyncAt: null };
  const result = await syncOnce({ db: emptyDataset("1970-01-01T00:00:00.000Z"), state, key: k, params });
  await becomeUnlocked(k, { params, autoLockMinutes: DEFAULT_AUTOLOCK }, result.db, result.state, true);
}

/** 지금 쓰는 장부를 GitHub 저장소와 연결합니다. 이미 다른 기기의 데이터가 있으면 같은 암호여야 합니다. */
export async function connectGitHub(input: GitHubInput, passphrase: string) {
  await verifyPassphrase(passphrase);
  const cfg = cleanInput(input);
  const { branch, params } = await inspectRemote(cfg);
  let k = key!;
  let m = meta!;
  if (params && params.kdf.salt !== meta!.params.kdf.salt) {
    // 저장소에 이미 다른 기기의 장부가 있으면 그 금고의 키로 바꿔서 함께 씁니다.
    try {
      k = await openVault(passphrase, params);
    } catch (e) {
      if (e instanceof WrongPassphraseError) {
        throw new Error("이 저장소의 장부는 다른 암호로 잠겨 있습니다. 그 장부를 만든 기기와 같은 암호를 쓰세요.");
      }
      throw e;
    }
    m = { ...meta!, params };
  }
  const sync: SyncState = { config: { ...cfg, branch }, head: null, treeSha: null, known: {}, plain: {}, lastSyncAt: null };
  await enqueue(async () => {
    await writeVault(k, m, { dataset: db!, sync });
    key = k;
    meta = m;
    syncState = sync;
  });
  setSession({ sync: syncStatusFromState("idle") });
  await syncNow();
}

export function isSyncConnected() {
  return Boolean(syncState);
}

/** 동기화 토큰만 바꿉니다(만료·권한 추가). 같은 저장소에 접근할 수 있는지 먼저 확인합니다. */
export async function updateGitHubToken(token: string) {
  if (!syncState) throw new Error("GitHub 동기화가 연결되어 있지 않습니다.");
  const next = { ...syncState.config, token: token.trim() };
  if (!next.token) throw new Error("토큰을 입력하세요.");
  const repo = await getRepo(next);
  if (!repo.private) throw new Error("데이터 저장소가 공개(Public) 상태입니다. 비공개로 바꾼 뒤 다시 시도하세요.");
  syncState = { ...syncState, config: next };
  await persistNow();
  setSession({ sync: syncStatusFromState("idle") });
  void syncNow();
}

/**
 * 전자세금계산서 중계(워크플로 + 스크립트)를 비공개 데이터 저장소에 커밋합니다.
 * 워크플로 파일을 쓰려면 토큰에 Contents 와 Workflows 읽기·쓰기 권한이 모두 있어야 합니다.
 */
export async function installEtaxRelay() {
  if (!syncState) throw new Error("먼저 GitHub 동기화(비공개 데이터 저장소)를 연결하세요.");
  const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  const load = async (name: string) => {
    const res = await fetch(`${base}/relay/${name}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`중계 파일(${name})을 읽지 못했습니다.`);
    return res.text();
  };
  const [script, workflow] = await Promise.all([load("popbill-relay.mjs"), load("dreamerp-etax.yml")]);
  const cfg = syncState.config;
  for (let attempt = 0; attempt < 3; attempt++) {
    const head = await getHead(cfg, cfg.branch);
    if (!head) {
      await syncNow();
      continue;
    }
    const { treeSha } = await getTree(cfg, head);
    try {
      await commitFiles(
        cfg,
        cfg.branch,
        head,
        treeSha,
        [
          { path: RELAY_SCRIPT_PATH, content: script },
          { path: RELAY_WORKFLOW_PATH, content: workflow },
        ],
        "DreamERP 전자세금계산서 중계 설치",
      );
      void syncNow();
      return;
    } catch (e) {
      if (e instanceof NotFastForwardError) continue;
      if (e instanceof GitHubError && (e.status === 403 || e.status === 404 || e.status === 422)) {
        throw new Error(
          "워크플로 파일을 올리지 못했습니다. 토큰에 Contents 와 Workflows 를 모두 'Read and write' 로 준 토큰이 필요합니다. 아래 링크로 토큰을 새로 만들어 ‘토큰 바꾸기’에 넣은 뒤 다시 설치하세요.",
        );
      }
      throw e;
    }
  }
  throw new Error("다른 기기와 동시에 저장하느라 설치하지 못했습니다. 잠시 뒤 다시 시도하세요.");
}

export async function disconnectGitHub() {
  syncState = null;
  setSession({ sync: { kind: "off" } });
  await persistNow();
}

/** 다른 기기에서 바꾼 새 암호로 다시 엽니다. */
export async function acceptRemotePassphrase(passphrase: string) {
  if (!pendingRemoteParams || !meta) return;
  const params = pendingRemoteParams;
  const k = await openVault(passphrase, params);
  await enqueue(async () => {
    const m: Meta = { ...meta!, params };
    await writeVault(k, m, { dataset: db!, sync: syncState });
    key = k;
    meta = m;
  });
  pendingRemoteParams = null;
  setSession({ remoteKeyChange: false });
  await syncNow();
}

// ── 백업 파일 ─────────────────────────────────────────────────
interface BackupFile {
  app: "DreamERP-backup";
  format: 1;
  createdAt: string;
  params: VaultParams;
  data: Sealed;
}

/** 지금 암호로 잠근 백업 파일(JSON) */
export async function exportBackup() {
  if (!key || !meta || !db) throw new Error("장부가 잠겨 있습니다.");
  const file: BackupFile = {
    app: "DreamERP-backup",
    format: 1,
    createdAt: new Date().toISOString(),
    params: meta.params,
    data: await seal(key, JSON.stringify(db), BACKUP_AAD),
  };
  return JSON.stringify(file);
}

/** 백업 파일을 지금 장부에 합칩니다(같은 항목은 더 최근에 고친 쪽이 남음). */
export async function importBackup(text: string, passphrase: string) {
  if (!db) throw new Error("장부가 잠겨 있습니다.");
  let file: BackupFile;
  try {
    file = JSON.parse(text) as BackupFile;
  } catch {
    throw new Error("DreamERP 백업 파일이 아닙니다.");
  }
  if (file.app !== "DreamERP-backup") throw new Error("DreamERP 백업 파일이 아닙니다.");
  const k = await openVault(passphrase, file.params);
  const data = JSON.parse(await unseal(k, file.data, BACKUP_AAD)) as Dataset;
  commit((draft) => Object.assign(draft, mergeDatasets(draft, data)));
}

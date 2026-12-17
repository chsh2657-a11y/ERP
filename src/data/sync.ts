import { openVault, seal, sha256Hex, unseal, type Sealed, type VaultParams } from "./crypto";
import {
  commitFiles,
  getBlobText,
  getHead,
  getRepo,
  getTree,
  GitHubError,
  initRepository,
  NotFastForwardError,
  type GitHubTarget,
} from "./github";
import {
  applyRelayResults,
  inboxPath,
  isInboxPath,
  openRelay,
  outboxPath,
  pendingRelayRequests,
  sealRelay,
  type RelayEnvelope,
  type RelayResult,
} from "@/etax/popbill";
import { mergeDatasets } from "./merge";
import { assetPath, assetRefs, fromShards, resolveAssets, ROOT, toShards, VAULT_PATH, type ShardContent } from "./shards";
import { COLLECTIONS, type Dataset } from "./types";

export interface SyncConfig {
  owner: string;
  repo: string;
  token: string;
  branch: string;
}

/** 이 기기가 마지막으로 본 원격 상태 */
export interface SyncState {
  config: SyncConfig;
  head: string | null;
  treeSha: string | null;
  /** 원격 파일 경로 → blob sha */
  known: Record<string, string>;
  /** 원격 조각 경로 → 암호화 전 내용의 sha256 (바뀐 조각만 올리기 위해) */
  plain: Record<string, string>;
  /** 암호를 바꿔서 모든 파일을 새 키로 다시 올려야 함 */
  rekey?: boolean;
  lastSyncAt: string | null;
}

export class RemoteKeyChangedError extends Error {
  constructor(readonly params: VaultParams) {
    super("다른 기기에서 암호를 바꿨습니다. 새 암호를 입력하세요.");
    this.name = "RemoteKeyChangedError";
  }
}

export class RemotePublicError extends Error {
  constructor() {
    super("데이터 저장소가 공개(Public) 상태입니다. GitHub 에서 비공개(Private)로 바꾼 뒤 다시 연결하세요.");
    this.name = "RemotePublicError";
  }
}

const target = (c: SyncConfig): GitHubTarget => ({ owner: c.owner, repo: c.repo, token: c.token });

/** git 이 계산하는 blob sha (sha1("blob <바이트수>\0<내용>")) */
async function gitBlobSha(content: string) {
  const body = new TextEncoder().encode(content);
  const header = new TextEncoder().encode(`blob ${body.length}\0`);
  const all = new Uint8Array(header.length + body.length);
  all.set(header);
  all.set(body, header.length);
  const digest = await crypto.subtle.digest("SHA-1", all);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const isShard = (path: string) => path.startsWith(`${ROOT}/`) && path.endsWith(".enc") && !path.startsWith(`${ROOT}/assets/`);

/** 저장소 연결 확인: 비공개인지, 기본 브랜치, 기존 데이터의 암호 매개변수 */
export async function inspectRemote(config: Omit<SyncConfig, "branch">) {
  const t = target({ ...config, branch: "" });
  const repo = await getRepo(t);
  if (!repo.private) throw new RemotePublicError();
  const branch = repo.default_branch;
  const head = await getHead(t, branch);
  let params: VaultParams | null = null;
  if (head) {
    const { files } = await getTree(t, head);
    const sha = files.get(VAULT_PATH);
    if (sha) params = JSON.parse(await getBlobText(t, sha)) as VaultParams;
  }
  return { branch, params };
}

/** 원격 암호 매개변수로 암호를 확인합니다 (다른 기기에서 쓰던 데이터를 불러올 때) */
export const unlockRemote = (passphrase: string, params: VaultParams) => openVault(passphrase, params);

interface SyncInput {
  db: Dataset;
  state: SyncState;
  key: CryptoKey;
  params: VaultParams;
}

/**
 * 한 번의 동기화: 원격에서 바뀐 조각을 받아 합치고, 이 기기에서 바뀐 조각을 한 커밋으로 올립니다.
 * 다른 기기가 그 사이에 먼저 올렸으면 다시 받아 합친 뒤 재시도합니다.
 */
export async function syncOnce({ db, state, key, params }: SyncInput): Promise<{ db: Dataset; state: SyncState; changedLocal: boolean }> {
  const t = target(state.config);
  let current = db;
  let s: SyncState = { ...state, known: { ...state.known }, plain: { ...state.plain } };
  let changedLocal = false;
  /** 문서에 반영한 전자세금계산서 결과 파일 (이번 커밋에서 지웁니다) */
  const inboxApplied = new Set<string>();

  for (let attempt = 0; attempt < 4; attempt++) {
    let head = await getHead(t, s.config.branch);
    if (!head) {
      await initRepository(t);
      head = await getHead(t, s.config.branch);
      if (!head) throw new GitHubError("데이터 저장소를 초기화하지 못했습니다.", 0);
    }

    // 1) 원격이 바뀌었으면 바뀐 조각만 받아서 합칩니다.
    if (head !== s.head || !s.treeSha) {
      const { treeSha, files } = await getTree(t, head);
      const vaultSha = files.get(VAULT_PATH);
      if (vaultSha && vaultSha !== s.known[VAULT_PATH]) {
        const remoteParams = JSON.parse(await getBlobText(t, vaultSha)) as VaultParams;
        if (remoteParams.kdf.salt !== params.kdf.salt) {
          if (!s.rekey) throw new RemoteKeyChangedError(remoteParams);
        }
      }
      const contents: ShardContent[] = [];
      const plain: Record<string, string> = {};
      for (const [path, sha] of files) {
        if (!isShard(path) || s.known[path] === sha) continue;
        const text = await unseal(key, JSON.parse(await getBlobText(t, sha)) as Sealed, path);
        plain[path] = await sha256Hex(text);
        contents.push(JSON.parse(text) as ShardContent);
      }
      if (contents.length) {
        const remote = fromShards(contents);
        // 서명 이미지: 이 기기에 없는 것만 받아옵니다.
        const { assets: localAssets } = await toShards(current);
        const assets: Record<string, string> = Object.fromEntries(localAssets);
        const needed = new Set<string>();
        const rows: Record<string, unknown>[] = [remote.company as unknown as Record<string, unknown>];
        for (const name of COLLECTIONS) rows.push(...(remote[name] as unknown as Record<string, unknown>[]));
        for (const row of rows) for (const h of assetRefs(row)) if (!assets[h]) needed.add(h);
        for (const h of needed) {
          const sha = files.get(assetPath(h));
          if (!sha) continue;
          assets[h] = await unseal(key, JSON.parse(await getBlobText(t, sha)) as Sealed, assetPath(h));
        }
        remote.company = resolveAssets(remote.company as unknown as Record<string, unknown>, assets) as unknown as Dataset["company"];
        for (const name of COLLECTIONS) {
          (remote[name] as unknown as Record<string, unknown>[]) = (remote[name] as unknown as Record<string, unknown>[]).map((r) =>
            resolveAssets(r, assets),
          );
        }
        current = mergeDatasets(current, remote);
        changedLocal = true;
      }
      // 전자세금계산서 중계(GitHub Actions) 결과를 반영합니다. 중계 키가 없거나 맞지 않으면 그대로 둡니다.
      const relayKey = current.company.popbill?.relayKey;
      if (relayKey) {
        const results: { path: string; result: RelayResult }[] = [];
        for (const [path, sha] of files) {
          if (!isInboxPath(path)) continue;
          try {
            results.push({ path, result: await openRelay<RelayResult>(relayKey, JSON.parse(await getBlobText(t, sha)) as RelayEnvelope, path) });
          } catch {
            // 다른 키로 암호화된 결과: 설정의 중계 키와 GitHub 비밀값 DREAMERP_RELAY_KEY 가 같은지 확인해야 합니다.
          }
        }
        if (results.length) {
          current = applyRelayResults(current, results.map((r) => r.result)).db;
          for (const r of results) inboxApplied.add(r.path);
          changedLocal = true;
        }
      }
      // 원격 파일 목록을 기준으로 상태를 갱신합니다.
      const known: Record<string, string> = {};
      for (const [path, sha] of files) known[path] = sha;
      const nextPlain: Record<string, string> = {};
      for (const path of Object.keys(known)) {
        if (!isShard(path)) continue;
        const v = plain[path] ?? s.plain[path];
        if (v) nextPlain[path] = v;
      }
      s = { ...s, head, treeSha, known, plain: nextPlain };
    }

    // 2) 이 기기에서 바뀐 조각을 모읍니다.
    const { shards, assets } = await toShards(current);
    const writes: { path: string; content: string; hash?: string }[] = [];
    const deletes: string[] = [];
    if (s.rekey || !s.known[VAULT_PATH]) writes.push({ path: VAULT_PATH, content: JSON.stringify(params, null, 2) });
    for (const [path, text] of shards) {
      const hash = await sha256Hex(text);
      if (!s.rekey && s.plain[path] === hash) continue;
      writes.push({ path, content: JSON.stringify(await seal(key, text, path)), hash });
    }
    for (const path of Object.keys(s.known)) if (isShard(path) && !shards.has(path)) deletes.push(path);
    for (const path of inboxApplied) if (s.known[path]) deletes.push(path);
    // 전자세금계산서 요청: 아직 저장소에 없고 결과도 오지 않은 것만 올립니다(GitHub Actions 가 처리 후 지움).
    const relayKey = current.company.popbill?.relayKey;
    if (relayKey) {
      for (const req of pendingRelayRequests(current)) {
        const path = outboxPath(req.id);
        if (s.known[path] || s.known[inboxPath(req.id)]) continue;
        writes.push({ path, content: JSON.stringify(await sealRelay(relayKey, req, path)) });
      }
    }
    for (const [hash, dataUrl] of assets) {
      const path = assetPath(hash);
      if (!s.rekey && s.known[path]) continue;
      writes.push({ path, content: JSON.stringify(await seal(key, dataUrl, path)) });
    }

    if (!writes.length && !deletes.length) {
      return { db: current, state: { ...s, rekey: false, lastSyncAt: new Date().toISOString() }, changedLocal };
    }

    // 3) 한 커밋으로 올립니다.
    try {
      const { commitSha, treeSha } = await commitFiles(
        t,
        s.config.branch,
        s.head!,
        s.treeSha!,
        [...writes.map((w) => ({ path: w.path, content: w.content })), ...deletes.map((path) => ({ path, content: null }))],
        `DreamERP 동기화 (${writes.length + deletes.length}개 파일)`,
      );
      const known = { ...s.known };
      const plain = { ...s.plain };
      for (const w of writes) {
        known[w.path] = await gitBlobSha(w.content);
        if (w.hash) plain[w.path] = w.hash;
      }
      for (const path of deletes) {
        delete known[path];
        delete plain[path];
      }
      return {
        db: current,
        state: { ...s, head: commitSha, treeSha, known, plain, rekey: false, lastSyncAt: new Date().toISOString() },
        changedLocal,
      };
    } catch (e) {
      if (e instanceof NotFastForwardError) continue; // 다시 받아서 합친 뒤 재시도
      throw e;
    }
  }
  throw new GitHubError("다른 기기와 동시에 저장하느라 동기화하지 못했습니다. 잠시 뒤 다시 시도하세요.", 0);
}

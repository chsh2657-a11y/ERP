import { sha256Hex } from "./crypto";
import { COLLECTIONS, emptyDataset, type CollectionName, type Dataset } from "./types";

// GitHub 에 올릴 때 장부를 작은 조각(shard)으로 나눕니다. 바뀐 조각만 다시 올리므로
// 커밋이 작고 저장소가 덜 커집니다.
//   master                : 사업자 정보, 거래처, 프로젝트, 품목, 삭제 기록
//   docs/2026-12          : 그 달에 작성한 문서
//   payments/2026-12      : 그 달의 입금
//   expenses/2026-12      : 그 달의 지출
//   assets/<sha256>       : 서명 이미지 (한 번 올리면 바뀌지 않음)

export const ROOT = "dreamerp";
export const VAULT_PATH = `${ROOT}/vault.json`;

/** 키 순서를 고정한 JSON. 같은 데이터면 어느 기기에서든 같은 문자열이 나옵니다. */
export function canonical(value: unknown): string {
  if (value === undefined) return "null";
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
}

const IMAGE_FIELDS = ["signature", "supplierSignature", "clientSignature"] as const;
const ASSET_PREFIX = "asset:";

type Rec = Record<string, unknown>;

/** 서명 이미지(data URL)를 asset:<해시> 참조로 바꾸고, 이미지는 따로 모읍니다. */
async function extractAssets<T extends Rec>(rec: T, assets: Map<string, string>): Promise<T> {
  let out: Rec | null = null;
  for (const field of IMAGE_FIELDS) {
    const v = rec[field];
    if (typeof v === "string" && v.startsWith("data:")) {
      const hash = await sha256Hex(v);
      assets.set(hash, v);
      out ??= { ...rec };
      out[field] = `${ASSET_PREFIX}${hash}`;
    }
  }
  return (out ?? rec) as T;
}

export function assetRefs(rec: Rec) {
  const refs: string[] = [];
  for (const field of IMAGE_FIELDS) {
    const v = rec[field];
    if (typeof v === "string" && v.startsWith(ASSET_PREFIX)) refs.push(v.slice(ASSET_PREFIX.length));
  }
  return refs;
}

export function resolveAssets<T extends Rec>(rec: T, assets: Record<string, string>): T {
  let out: Rec | null = null;
  for (const field of IMAGE_FIELDS) {
    const v = rec[field];
    if (typeof v === "string" && v.startsWith(ASSET_PREFIX)) {
      out ??= { ...rec };
      // 이미지를 아직 못 받았으면 빈 값으로 둡니다(다음 동기화 때 채워짐).
      out[field] = assets[v.slice(ASSET_PREFIX.length)] ?? null;
    }
  }
  return (out ?? rec) as T;
}

const MONTHLY: Partial<Record<CollectionName, { dir: string; dateField: string }>> = {
  documents: { dir: "docs", dateField: "issueDate" },
  payments: { dir: "payments", dateField: "paidAt" },
  expenses: { dir: "expenses", dateField: "spentAt" },
};

export interface ShardContent {
  company?: Dataset["company"];
  deleted?: Dataset["deleted"];
  clients?: Rec[];
  projects?: Rec[];
  items?: Rec[];
  documents?: Rec[];
  payments?: Rec[];
  expenses?: Rec[];
}

export const shardPath = (name: string) => `${ROOT}/${name}.enc`;
export const assetPath = (hash: string) => `${ROOT}/assets/${hash}.enc`;

/** 데이터 전체 → { 조각 경로: 정규화된 JSON } + 서명 이미지 */
export async function toShards(db: Dataset) {
  const assets = new Map<string, string>();
  const shards = new Map<string, ShardContent>();
  const get = (path: string) => {
    let s = shards.get(path);
    if (!s) shards.set(path, (s = {}));
    return s;
  };
  const master = get(shardPath("master"));
  master.company = (await extractAssets(db.company as unknown as Rec, assets)) as unknown as Dataset["company"];
  master.deleted = db.deleted;
  for (const name of COLLECTIONS) {
    const rows = [...(db[name] as unknown as Rec[])].sort((a, b) => String(a.id).localeCompare(String(b.id)));
    const monthly = MONTHLY[name];
    for (const row of rows) {
      const rec = await extractAssets(row, assets);
      const shard = monthly
        ? get(shardPath(`${monthly.dir}/${String(rec[monthly.dateField] ?? "0000-00").slice(0, 7)}`))
        : master;
      (shard[name] ??= []).push(rec);
    }
  }
  const text = new Map<string, string>();
  for (const [path, content] of shards) text.set(path, canonical(content));
  return { shards: text, assets };
}

/** 조각들 → 데이터 (서명 참조는 resolveAssets 로 따로 풉니다) */
export function fromShards(contents: ShardContent[]): Dataset {
  const db = emptyDataset("1970-01-01T00:00:00.000Z");
  for (const c of contents) {
    if (c.company && c.company.updatedAt >= db.company.updatedAt) db.company = c.company;
    if (c.deleted) Object.assign(db.deleted, c.deleted);
    for (const name of COLLECTIONS) {
      const rows = c[name];
      if (rows) (db[name] as unknown as Rec[]).push(...rows);
    }
  }
  return db;
}

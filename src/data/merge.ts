import { DOCUMENT_TYPE_META } from "@/lib/constants";
import type { DocumentType } from "@/lib/enums";
import { canonical } from "./shards";
import { COLLECTIONS, type Dataset, type ErpDocument } from "./types";

/** 유형·연도별 다음 문서 번호: 예) INV-2026-0007. 지금 있는 가장 큰 번호 + 1 */
export function nextDocumentNumber(db: Pick<Dataset, "documents">, type: DocumentType, issueDate: string) {
  const year = issueDate.slice(0, 4);
  const prefix = `${DOCUMENT_TYPE_META[type].prefix}-${year}-`;
  let max = 0;
  for (const d of db.documents) {
    if (!d.number.startsWith(prefix)) continue;
    const n = Number(d.number.slice(prefix.length));
    if (Number.isFinite(n) && n > max) max = n;
  }
  return `${prefix}${String(max + 1).padStart(4, "0")}`;
}

/** 연도별 다음 프로젝트 번호: 예) P-2026-007 */
export function nextProjectCode(codes: Iterable<string | null | undefined>, year: string | number) {
  const prefix = `P-${year}-`;
  let max = 0;
  for (const code of codes) {
    if (!code?.startsWith(prefix)) continue;
    const n = Number(code.slice(prefix.length));
    if (Number.isFinite(n) && n > max) max = n;
  }
  return `${prefix}${String(max + 1).padStart(3, "0")}`;
}

/**
 * 예전 버전에서 만든 프로젝트에 번호를 붙이고, 두 기기에서 같은 번호가 생겼으면 나중 것을 다시 매깁니다.
 * 같은 데이터면 어느 기기에서든 같은 결과가 나오도록 생성 시각 순서로 처리합니다.
 */
export function normalizeDataset(db: Dataset): Dataset {
  const sorted = [...db.projects].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  // 1) 먼저 만든 프로젝트의 번호를 지킵니다.
  const taken = new Set<string>();
  const needs: Dataset["projects"] = [];
  for (const p of sorted) {
    const code = p.code?.trim().toUpperCase();
    if (code && !taken.has(code)) taken.add(code);
    else needs.push(p);
  }
  if (!needs.length) return db;
  // 2) 번호가 없거나 겹치는 프로젝트에 그 해의 다음 번호를 줍니다.
  const assigned = new Map<string, string>();
  for (const p of needs) {
    const year = (p.startDate || p.createdAt).slice(0, 4);
    const code = nextProjectCode(taken, year);
    taken.add(code);
    assigned.set(p.id, code);
  }
  return { ...db, projects: db.projects.map((p) => (assigned.has(p.id) ? { ...p, code: assigned.get(p.id)! } : p)) };
}

type Stamped = { id: string; updatedAt: string };

function newer<T extends Stamped>(a: T, b: T): T {
  if (a.updatedAt !== b.updatedAt) return a.updatedAt > b.updatedAt ? a : b;
  // 같은 시각이면 어느 기기에서든 같은 결과가 나오도록 내용으로 정합니다.
  return canonical(a) >= canonical(b) ? a : b;
}

/**
 * 두 기기의 장부를 합칩니다. 레코드마다 더 늦게 바뀐 쪽을 쓰고(last-write-wins),
 * 삭제 기록보다 먼저 바뀐 레코드는 지웁니다.
 */
export function mergeDatasets(local: Dataset, remote: Dataset): Dataset {
  const deleted: Record<string, string> = { ...remote.deleted };
  for (const [id, at] of Object.entries(local.deleted)) if (!deleted[id] || deleted[id] < at) deleted[id] = at;

  const out: Dataset = {
    format: 1,
    company: newer({ ...local.company, id: "company" }, { ...remote.company, id: "company" }),
    clients: [],
    projects: [],
    items: [],
    documents: [],
    payments: [],
    expenses: [],
    deleted,
  };
  delete (out.company as { id?: string }).id;

  for (const name of COLLECTIONS) {
    const map = new Map<string, Stamped>();
    for (const row of [...(remote[name] as Stamped[]), ...(local[name] as Stamped[])]) {
      const prev = map.get(row.id);
      map.set(row.id, prev ? newer(prev, row) : row);
    }
    const rows = [...map.values()].filter((r) => !(deleted[r.id] && deleted[r.id] >= r.updatedAt));
    (out[name] as Stamped[]) = rows;
  }
  out.documents = fixDuplicateNumbers(out.documents);
  return normalizeDataset(out);
}

/** 두 기기에서 동시에 만든 작성중 문서가 같은 번호를 받았으면 나중 것의 번호를 다시 매깁니다. */
function fixDuplicateNumbers(docs: ErpDocument[]) {
  const seen = new Map<string, ErpDocument>();
  const sorted = [...docs].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  const result: ErpDocument[] = [];
  for (const doc of sorted) {
    if (seen.has(doc.number) && doc.status === "DRAFT") {
      const renumbered = { ...doc, number: nextDocumentNumber({ documents: result }, doc.type, doc.issueDate) };
      seen.set(renumbered.number, renumbered);
      result.push(renumbered);
    } else {
      seen.set(doc.number, doc);
      result.push(doc);
    }
  }
  return result;
}

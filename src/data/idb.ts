// 아주 작은 IndexedDB 키-값 저장소. 장부는 암호화된 상태로만 저장됩니다
// (암호 확인용 매개변수와 자동 잠금 시간만 평문).

const DB_NAME = "dreamerp";
const STORE = "kv";

let dbPromise: Promise<IDBDatabase> | null = null;

function open() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function run<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  return open().then(
    (db) =>
      new Promise<T | undefined>((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const req = fn(tx.objectStore(STORE));
        tx.oncomplete = () => resolve(req ? req.result : undefined);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      }),
  );
}

export const idb = {
  get: <T>(key: string) => run<T>("readonly", (s) => s.get(key) as IDBRequest<T>),
  set: (key: string, value: unknown) => run("readwrite", (s) => void s.put(value, key)),
  /** 여러 값을 한 트랜잭션으로 저장합니다(중간에 꺼져도 둘 중 하나만 바뀌는 일이 없음). */
  setMany: (entries: [string, unknown][]) => run("readwrite", (s) => void entries.forEach(([k, v]) => s.put(v, k))),
  del: (key: string) => run("readwrite", (s) => void s.delete(key)),
  clear: () => run("readwrite", (s) => void s.clear()),
};

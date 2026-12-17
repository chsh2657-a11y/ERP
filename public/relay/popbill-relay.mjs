// DreamERP 전자세금계산서 중계 (GitHub Actions 에서 실행).
// 앱이 올린 암호화 요청(dreamerp/relay/outbox/*.json)을 풀어 팝빌 API 로 처리하고,
// 결과를 암호화해 dreamerp/relay/inbox/ 에 쓴 뒤 요청 파일을 지웁니다. 커밋·푸시는 워크플로가 합니다.
//
// 필요한 GitHub Actions 비밀값: POPBILL_LINK_ID, POPBILL_SECRET_KEY, DREAMERP_RELAY_KEY
// 팝빌 SDK: npm popbill (워크플로가 RUNNER_TEMP 에 설치하고 POPBILL_SDK_DIR 로 알려 줍니다)
// 호출 형식은 SDK 1.64.2 의 lib/TaxinvoiceService.js 를 기준으로 했습니다.
//  - getInfo / sendToNTS / sendEmail / registIssue / checkCertValidation 은 UserID 까지 모두 넘기는 형태로 부릅니다.
//  - checkMgtKeyInUse 는 SDK 의 인자 오버로드 문제로 콜백이 불리지 않을 수 있어 쓰지 않고,
//    getInfo 의 '문서 없음'(-11000005, 공식 Java·Python SDK 와 같은 판단)으로 이미 발행됐는지 확인합니다.

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const RELAY_DIR = "dreamerp/relay";
const NOT_FOUND = -11000005;

// ── 암호화 (앱의 src/etax/popbill.ts 와 같은 형식: AES-256-GCM, 추가 인증 데이터 = 파일 경로) ──
function keyBytes(keyB64) {
  const key = Buffer.from(keyB64 ?? "", "base64");
  if (key.length !== 32) throw new Error("DREAMERP_RELAY_KEY 가 없거나 올바르지 않습니다 (앱 설정의 중계 키를 그대로 넣으세요).");
  return key;
}

export function openEnvelope(keyB64, env, relPath) {
  const data = Buffer.from(env.ct, "base64");
  const decipher = createDecipheriv("aes-256-gcm", keyBytes(keyB64), Buffer.from(env.iv, "base64"));
  decipher.setAAD(Buffer.from(relPath, "utf8"));
  decipher.setAuthTag(data.subarray(data.length - 16));
  const plain = Buffer.concat([decipher.update(data.subarray(0, data.length - 16)), decipher.final()]);
  return JSON.parse(plain.toString("utf8"));
}

export function sealEnvelope(keyB64, value, relPath) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyBytes(keyB64), iv);
  cipher.setAAD(Buffer.from(relPath, "utf8"));
  const ct = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final(), cipher.getAuthTag()]);
  return { v: 1, iv: iv.toString("base64"), ct: ct.toString("base64") };
}

// ── 팝빌 호출 (콜백 → Promise) ──
const call = (service, method, ...args) =>
  new Promise((resolve, reject) => {
    try {
      service[method](...args, resolve, (err) => reject(err));
    } catch (e) {
      reject(e);
    }
  });

const errInfo = (e) => ({
  code: typeof e?.code === "number" ? e.code : null,
  message: String(e?.message ?? e ?? "알 수 없는 오류"),
});

const pickInfo = (info) =>
  info
    ? {
        stateCode: info.stateCode ?? null,
        stateDT: info.stateDT ?? null,
        issueDT: info.issueDT ?? null,
        ntsconfirmNum: info.ntsconfirmNum ?? null,
        ntsresult: info.ntsresult ?? null,
        ntssendDT: info.ntssendDT ?? null,
        ntsresultDT: info.ntsresultDT ?? null,
        ntssendErrCode: info.ntssendErrCode ?? null,
      }
    : null;

async function findInfo(svc, req) {
  try {
    return await call(svc, "getInfo", req.corpNum, "SELL", req.mgtKey, req.userId ?? "");
  } catch (e) {
    if (e?.code === NOT_FOUND) return null;
    throw e;
  }
}

/** 요청 하나 처리 → 결과 객체 (예외를 던지지 않음) */
export async function handle(req, getService, now = () => new Date().toISOString()) {
  const base = { v: 1, id: req.id, kind: req.kind, test: !!req.test, mgtKey: req.mgtKey };
  try {
    if (!/^\d{10}$/.test(req.corpNum ?? "")) throw { code: null, message: "공급자 사업자등록번호(10자리)가 없습니다." };
    const svc = getService(!!req.test);
    if (req.kind === "check") {
      const result = { ...base, ok: true, at: now() };
      const notes = [];
      try {
        const cert = await call(svc, "checkCertValidation", req.corpNum, req.userId ?? "");
        result.cert = String(cert?.message ?? "인증서 확인됨");
      } catch (e) {
        result.ok = false;
        result.cert = errInfo(e).message;
        notes.push(`인증서: ${errInfo(e).message}`);
      }
      try {
        result.balance = Number(await call(svc, "getBalance", req.corpNum));
      } catch (e) {
        result.ok = false;
        notes.push(`잔여 포인트: ${errInfo(e).message}`);
      }
      try {
        result.unitCost = Number(await call(svc, "getUnitCost", req.corpNum));
      } catch (e) {
        notes.push(`발행 단가: ${errInfo(e).message}`);
      }
      result.message = result.ok ? "팝빌 연결과 공동인증서가 정상입니다." : notes.join(" / ");
      return result;
    }
    if (!req.mgtKey) throw { code: null, message: "문서번호가 없습니다." };

    if (req.kind === "issue") {
      let issued = false;
      let info = await findInfo(svc, req);
      if (!info) {
        // registIssue(사업자번호, 세금계산서, 거래명세서 동시작성, 지연발행 강제, 메모, 메일 제목, 거래명세서 문서번호, 팝빌 아이디)
        await call(svc, "registIssue", req.corpNum, req.invoice, false, !!req.forceIssue, "", "", "", req.userId ?? "");
        issued = true;
      }
      let sentToNts = false;
      let ntsMessage = null;
      if (req.sendToNts) {
        try {
          await call(svc, "sendToNTS", req.corpNum, "SELL", req.mgtKey, req.userId ?? "");
          sentToNts = true;
          ntsMessage = "국세청 즉시 전송을 요청했습니다. 보통 30분 안에 처리됩니다.";
        } catch (e) {
          // 이미 전송됐거나 전송 중이면 오류가 날 수 있습니다. 발행은 성공이므로 메시지만 남깁니다.
          ntsMessage = `국세청 즉시 전송 요청 실패: ${errInfo(e).message} — 팝빌이 다음 영업일 오후 3시에 자동 전송합니다.`;
        }
      }
      info = await findInfo(svc, req);
      return { ...base, ok: true, at: now(), issued, sentToNts, ntsMessage, info: pickInfo(info), message: issued ? "발행했습니다." : "이미 발행된 세금계산서입니다." };
    }
    if (req.kind === "status") {
      const info = await findInfo(svc, req);
      if (!info) throw { code: NOT_FOUND, message: "팝빌에 이 문서번호의 세금계산서가 없습니다." };
      return { ...base, ok: true, at: now(), info: pickInfo(info) };
    }
    if (req.kind === "email") {
      await call(svc, "sendEmail", req.corpNum, "SELL", req.mgtKey, req.email, req.userId ?? "");
      return { ...base, ok: true, at: now(), email: req.email };
    }
    throw { code: null, message: `알 수 없는 요청 종류: ${req.kind}` };
  } catch (e) {
    return { ...base, ok: false, at: now(), ...errInfo(e) };
  }
}

/** outbox 의 모든 요청을 처리합니다. 처리한 개수를 돌려줍니다. */
export async function processAll({ root, keyB64, getService, log = console.log }) {
  const outDir = path.join(root, RELAY_DIR, "outbox");
  const inDir = path.join(root, RELAY_DIR, "inbox");
  let names = [];
  try {
    names = (await readdir(outDir)).filter((n) => n.endsWith(".json")).sort();
  } catch {
    log("처리할 요청이 없습니다.");
    return 0;
  }
  await mkdir(inDir, { recursive: true });
  let count = 0;
  for (const name of names) {
    const rel = `${RELAY_DIR}/outbox/${name}`;
    let result;
    let id = name.slice(0, -5);
    try {
      const req = openEnvelope(keyB64, JSON.parse(await readFile(path.join(outDir, name), "utf8")), rel);
      id = req.id ?? id;
      if (id !== name.slice(0, -5)) throw new Error("요청 id 와 파일 이름이 다릅니다.");
      result = await handle(req, getService);
    } catch (e) {
      result = { v: 1, id, kind: "unknown", ok: false, test: false, at: new Date().toISOString(), ...errInfo(e) };
    }
    const inRel = `${RELAY_DIR}/inbox/${id}.json`;
    await writeFile(path.join(root, inRel), JSON.stringify(sealEnvelope(keyB64, result, inRel)));
    await rm(path.join(outDir, name));
    // 로그에는 개인정보·금액을 남기지 않습니다 (공개 저장소가 아니어도 Actions 로그는 오래 남습니다).
    log(`${id}: ${result.kind} ${result.ok ? "성공" : `실패 (${result.code ?? "-"})`}`);
    count++;
  }
  return count;
}

function popbillFactory() {
  const sdkDir = process.env.POPBILL_SDK_DIR;
  if (!sdkDir) throw new Error("POPBILL_SDK_DIR 가 없습니다.");
  const require = createRequire(path.join(sdkDir, "noop.js"));
  const TaxinvoiceService = require("popbill/lib/TaxinvoiceService");
  const linkId = process.env.POPBILL_LINK_ID;
  const secretKey = process.env.POPBILL_SECRET_KEY;
  if (!linkId || !secretKey) throw new Error("POPBILL_LINK_ID / POPBILL_SECRET_KEY 비밀값이 없습니다.");
  const cache = new Map();
  return (test) => {
    if (!cache.has(test)) {
      cache.set(
        test,
        new TaxinvoiceService({
          LinkID: linkId,
          SecretKey: secretKey,
          IsTest: test,
          // GitHub Actions 러너는 IP 가 매번 바뀌므로 IP 제한을 끕니다.
          IPRestrictOnOff: false,
          UseStaticIP: false,
          UseLocalTimeYN: true,
        }),
      );
    }
    return cache.get(test);
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = process.env.GITHUB_WORKSPACE ?? process.cwd();
  const keyB64 = process.env.DREAMERP_RELAY_KEY;
  keyBytes(keyB64);
  let factory;
  const getService = (test) => (factory ??= popbillFactory())(test);
  const n = await processAll({ root, keyB64, getService });
  console.log(`처리한 요청: ${n}건`);
}

// DreamERP (GitHub Pages edition) end-to-end test against the static preview server.
// GitHub REST API is replaced by an in-memory git server (page.route) so two "devices" can sync.
//   BASE=http://localhost:4173/ERP node e2e-pages.cjs <out-dir>
// Popbill: the relay script the app installs is executed in Node against a FAKE TaxinvoiceService
// (no real Popbill call). Optional cross-checks against the official SDK sources:
//   POPBILL_NODE_SDK=<dir with lib/TaxinvoiceService.js>  POPBILL_JAVA_SDK=<dir with Taxinvoice.java>
const { chromium, devices } = require("playwright");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const BASE = process.env.BASE || "http://localhost:4173/ERP";
const OUT = process.argv[2] || ".";
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const ok = (name, detail = "") => (results.push(["PASS", name, detail]), console.log("PASS", name, detail));
const bad = (name, detail = "") => (results.push(["FAIL", name, detail]), console.log("FAIL", name, detail));
const check = (cond, name, detail = "") => (cond ? ok(name, detail) : bad(name, detail));

// ── in-memory GitHub (Git Database API subset) ─────────────────────────────
const sha1 = (s) => crypto.createHash("sha1").update(s).digest("hex");
const gh = {
  owner: "me",
  repo: "dreamerp-data",
  token: "github_pat_TEST",
  private: true,
  head: null,
  commits: {}, // sha -> { tree, parents, message }
  trees: {}, // sha -> { path: blobSha }
  blobs: {}, // sha -> Buffer
  raceNext: false,
  calls: [],
  patchConflicts: 0,
  badHeaders: new Set(),
};
function putBlob(buf) {
  const sha = sha1(Buffer.concat([Buffer.from(`blob ${buf.length}\0`), buf]));
  gh.blobs[sha] = buf;
  return sha;
}
function putTree(files) {
  const sha = sha1("tree" + JSON.stringify(Object.entries(files).sort()));
  gh.trees[sha] = files;
  return sha;
}
function putCommit(tree, parents, message) {
  const sha = sha1("commit" + JSON.stringify({ tree, parents, message, n: Object.keys(gh.commits).length }));
  gh.commits[sha] = { tree, parents, message };
  return sha;
}
function headFiles() {
  return gh.head ? gh.trees[gh.commits[gh.head].tree] : {};
}
function fileText(path) {
  const sha = headFiles()[path];
  return sha ? gh.blobs[sha].toString("utf8") : null;
}

async function ghRoute(route) {
  const req = route.request();
  const url = new URL(req.url());
  const method = req.method();
  gh.calls.push(`${method} ${url.pathname}`);
  const json = (status, body) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
  // GitHub 문서의 CORS 허용 헤더 밖의 사용자 지정 헤더(x-…)를 보내면 실제 브라우저에서 막힐 수 있습니다.
  for (const h of Object.keys(req.headers())) if (/^x-/.test(h)) gh.badHeaders.add(h);
  if (req.headers()["authorization"] !== `Bearer ${gh.token}`) return json(401, { message: "Bad credentials" });
  const prefix = `/repos/${gh.owner}/${gh.repo}`;
  if (!url.pathname.startsWith(prefix)) return json(404, { message: "Not Found" });
  const p = url.pathname.slice(prefix.length);
  const body = req.postData() ? JSON.parse(req.postData()) : null;

  if (method === "GET" && p === "") return json(200, { private: gh.private, default_branch: "main", full_name: `${gh.owner}/${gh.repo}` });
  if (method === "GET" && p === "/git/ref/heads/main") {
    if (!gh.head) return json(409, { message: "Git Repository is empty." });
    return json(200, { ref: "refs/heads/main", object: { sha: gh.head, type: "commit" } });
  }
  if (method === "PUT" && p.startsWith("/contents/")) {
    const path = decodeURIComponent(p.slice("/contents/".length));
    const files = { ...headFiles(), [path]: putBlob(Buffer.from(body.content, "base64")) };
    gh.head = putCommit(putTree(files), gh.head ? [gh.head] : [], body.message);
    return json(201, { commit: { sha: gh.head } });
  }
  let m;
  if (method === "GET" && (m = /^\/git\/commits\/([0-9a-f]+)$/.exec(p))) {
    const c = gh.commits[m[1]];
    return c ? json(200, { sha: m[1], tree: { sha: c.tree }, parents: c.parents.map((sha) => ({ sha })) }) : json(404, { message: "Not Found" });
  }
  if (method === "GET" && (m = /^\/git\/trees\/([0-9a-f]+)$/.exec(p))) {
    const t = gh.trees[m[1]];
    if (!t) return json(404, { message: "Not Found" });
    const dirs = new Set();
    for (const path of Object.keys(t)) path.split("/").slice(0, -1).forEach((_, i, a) => dirs.add(a.slice(0, i + 1).join("/")));
    const tree = [
      ...[...dirs].map((d) => ({ path: d, type: "tree", sha: sha1("dir" + d), mode: "040000" })),
      ...Object.entries(t).map(([path, sha]) => ({ path, type: "blob", sha, mode: "100644", size: gh.blobs[sha].length })),
    ];
    return json(200, { sha: m[1], tree, truncated: false });
  }
  if (method === "GET" && (m = /^\/git\/blobs\/([0-9a-f]+)$/.exec(p))) {
    const b = gh.blobs[m[1]];
    return b ? json(200, { sha: m[1], content: b.toString("base64").replace(/(.{60})/g, "$1\n"), encoding: "base64", size: b.length }) : json(404, { message: "Not Found" });
  }
  if (method === "POST" && p === "/git/trees") {
    const files = { ...(body.base_tree ? gh.trees[body.base_tree] : {}) };
    for (const e of body.tree) {
      if (e.sha === null) delete files[e.path];
      else if (typeof e.content === "string") files[e.path] = putBlob(Buffer.from(e.content, "utf8"));
      else files[e.path] = e.sha;
    }
    return json(201, { sha: putTree(files) });
  }
  if (method === "POST" && p === "/git/commits") return json(201, { sha: putCommit(body.tree, body.parents, body.message) });
  if (method === "PATCH" && p === "/git/refs/heads/main") {
    if (gh.raceNext) {
      // 다른 기기가 바로 앞에서 먼저 커밋한 상황을 흉내 냅니다(장부와 무관한 파일).
      gh.raceNext = false;
      const files = { ...headFiles(), "notes.txt": putBlob(Buffer.from(`race ${Date.now()}`)) };
      gh.head = putCommit(putTree(files), [gh.head], "other device");
    }
    const c = gh.commits[body.sha];
    if (!c) return json(422, { message: "Object does not exist" });
    if (!body.force && !c.parents.includes(gh.head)) {
      gh.patchConflicts++;
      return json(422, { message: "Update is not a fast forward" });
    }
    gh.head = body.sha;
    return json(200, { ref: "refs/heads/main", object: { sha: gh.head } });
  }
  return json(404, { message: `unmocked ${method} ${p}` });
}

// ── Node 쪽 복호화(형식 독립 검증): PBKDF2-SHA256 → AES-256-GCM(AAD=경로) → gzip ──
const zlib = require("node:zlib");
function nodeKey(pass, params) {
  return crypto.pbkdf2Sync(Buffer.from(pass.normalize("NFC")), Buffer.from(params.kdf.salt, "base64"), params.kdf.iterations, 32, "sha256");
}
function nodeUnseal(key, sealed, aad) {
  const data = Buffer.from(sealed.data, "base64");
  const d = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(sealed.iv, "base64"));
  d.setAAD(Buffer.from(aad));
  d.setAuthTag(data.subarray(-16));
  let out = Buffer.concat([d.update(data.subarray(0, -16)), d.final()]);
  if (sealed.gzip) out = zlib.gunzipSync(out);
  return out.toString("utf8");
}
function remoteJson(key, path) {
  return JSON.parse(nodeUnseal(key, JSON.parse(fileText(path)), path));
}

// ── helpers ───────────────────────────────────────────────────────────────
const PASS = "봄날 장부 2026 secret";
const PASS2 = "새 암호 2027 rotation!";
const errors = [];
const external = new Set();

async function newDevice(browser, name, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 960 }, deviceScaleFactor: 1, locale: "ko-KR", timezoneId: "Asia/Seoul", acceptDownloads: true, ...opts });
  await ctx.route("https://api.github.com/**", ghRoute);
  await ctx.route(/^(?!http:\/\/localhost:4173|https:\/\/api\.github\.com)/, (route) => {
    external.add(route.request().url().slice(0, 120));
    return route.abort();
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`${name} pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`${name} console: ${m.text().slice(0, 300)}`);
  });
  return { ctx, page };
}

// 새로 고침(전체 이동)하면 메모리의 키가 사라져 잠금 화면이 나옵니다(설계). 잠겨 있으면 풀어 줍니다.
const passOf = new WeakMap();
async function go(page, path) {
  await page.goto(BASE + path);
  const lock = page.locator("#unlock-pass");
  const h1 = page.getByRole("heading", { level: 1 }).first();
  await Promise.race([lock.waitFor({ timeout: 20000 }), h1.waitFor({ timeout: 20000 })]).catch(() => {});
  if (await lock.isVisible().catch(() => false)) {
    await lock.fill(passOf.get(page));
    await page.getByRole("button", { name: "잠금 풀기" }).click();
    await lock.waitFor({ state: "detached", timeout: 20000 });
  }
}

async function waitSynced(page, after = "", timeout = 30000) {
  await page.waitForFunction(
    (after) => {
      const el = document.querySelector('[data-testid="settings-sync-status"]') || document.querySelector('[data-testid="sync-status"]');
      if (!el) return false;
      const kind = el.getAttribute("data-sync-kind");
      const last = el.getAttribute("data-last-sync") || "";
      return kind === "idle" && last && last > after;
    },
    after,
    { timeout },
  );
}

async function syncViaSettings(page) {
  const before = new Date().toISOString();
  await go(page, "/settings/");
  await page.getByTestId("settings-sync-status").waitFor();
  await page.getByRole("button", { name: "지금 동기화" }).click();
  await waitSynced(page, before);
}

async function addClient(page, name, extra = {}) {
  await go(page, "/clients/");
  await page.getByRole("button", { name: "거래처 등록" }).first().click();
  await page.locator("#c-name").fill(name);
  for (const [id, value] of Object.entries(extra)) await page.locator(`#c-${id}`).fill(value);
  await page.getByRole("dialog").getByRole("button", { name: /저장|등록/ }).last().click();
  await page.getByRole("dialog").waitFor({ state: "detached" });
  await page.getByText(name).first().waitFor();
}

async function mainText(page) {
  return page.locator("main").innerText();
}

async function draw(page, canvas) {
  const box = await canvas.boundingBox();
  await page.mouse.move(box.x + 20, box.y + box.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(box.x + 20 + i * 18, box.y + box.height / 2 + (i % 2 ? -18 : 18), { steps: 3 });
  await page.mouse.up();
}

async function waitRemote(pred, what, timeout = 30000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (pred(Object.keys(headFiles()))) return true;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`timeout waiting for remote: ${what}`);
}

/** 공급자 서명 이미지가 '대표자' 줄 안에 있고 다른 줄(등록번호·상호 등)과 겹치지 않는지 */
async function signatureGeometry(scope) {
  return scope.evaluate(() => {
    const img = document.querySelector('[data-testid="supplier-signature"]');
    if (!img) return { found: false };
    const r = img.getBoundingClientRect();
    const tr = img.closest("tr");
    const row = tr ? tr.getBoundingClientRect() : null;
    const label = tr ? tr.innerText.split(/\s/)[0] : "";
    const table = img.closest("table");
    const overlaps = [];
    for (const other of table ? table.querySelectorAll("tr") : []) {
      if (other === tr) continue;
      const o = other.getBoundingClientRect();
      if (r.top < o.bottom - 0.5 && r.bottom > o.top + 0.5) overlaps.push(other.innerText.split(/\s/)[0]);
    }
    return { found: true, label, inside: !!row && r.top >= row.top - 0.5 && r.bottom <= row.bottom + 0.5, overlaps, h: r.height };
  });
}

// ── 가짜 팝빌 TaxinvoiceService (콜백 형식, SDK 1.64.2 와 같은 인자 순서) ──
const CONFIRM = "20261217-41000000-00000001";
function fakePopbill() {
  const issued = new Map();
  const calls = [];
  const later = (fn) => setTimeout(fn, 5);
  const svc = {
    getInfo(corp, keyType, mgtKey, userId, ok, err) {
      calls.push(["getInfo", arguments.length, keyType, mgtKey]);
      const inv = issued.get(mgtKey);
      later(() =>
        inv
          ? ok({ itemKey: "k" + mgtKey, stateCode: 304, stateDT: "20261217100000", issueDT: "20261217100000", ntsconfirmNum: CONFIRM, ntsresult: "전송중", ntssendDT: "20261217100100" })
          : err({ code: -11000005, message: "해당 관리번호의 세금계산서가 없습니다." }),
      );
    },
    registIssue(corp, invoice, writeSpecification, forceIssue, memo, emailSubject, dealKey, userId, ok) {
      calls.push(["registIssue", arguments.length, invoice, forceIssue]);
      issued.set(invoice.invoicerMgtKey, invoice);
      later(() => ok({ code: 1, message: "발행 완료", ntsConfirmNum: CONFIRM }));
    },
    sendToNTS(corp, keyType, mgtKey, userId, ok) {
      calls.push(["sendToNTS", arguments.length, keyType, mgtKey]);
      later(() => ok({ code: 1, message: "전송 요청 완료" }));
    },
    sendEmail(corp, keyType, mgtKey, receiver, userId, ok) {
      calls.push(["sendEmail", arguments.length, receiver]);
      later(() => ok({ code: 1, message: "메일 전송 완료" }));
    },
    checkCertValidation(corp, userId, ok) {
      calls.push(["checkCertValidation", arguments.length]);
      later(() => ok({ code: 1, message: "인증서가 유효합니다." }));
    },
    getBalance(corp, ok) {
      calls.push(["getBalance", arguments.length]);
      later(() => ok(98000));
    },
    getUnitCost(corp, ok) {
      calls.push(["getUnitCost", arguments.length]);
      later(() => ok(200));
    },
  };
  return { svc, calls, issued };
}

/** 원격 저장소의 중계 파일을 임시 폴더에 풀고, 앱이 설치한 그 스크립트로 처리한 뒤 결과를 커밋합니다 (= GitHub Actions 1회 실행). */
let relayRuns = 0;
async function runRelay(keyB64, fake) {
  const root = path.join(OUT, `relay-run-${++relayRuns}`);
  fs.rmSync(root, { recursive: true, force: true });
  const files = headFiles();
  for (const [p, sha] of Object.entries(files)) {
    if (!p.startsWith("dreamerp/relay/")) continue;
    fs.mkdirSync(path.dirname(path.join(root, p)), { recursive: true });
    fs.writeFileSync(path.join(root, p), gh.blobs[sha]);
  }
  const mod = await import(pathToFileURL(path.join(root, "dreamerp/relay/popbill-relay.mjs")).href);
  const logs = [];
  const n = await mod.processAll({ root, keyB64, getService: () => fake.svc, log: (m) => logs.push(m) });
  const next = { ...files };
  for (const p of Object.keys(next)) if (/^dreamerp\/relay\/(inbox|outbox)\//.test(p)) delete next[p];
  for (const dir of ["inbox", "outbox"]) {
    const d = path.join(root, "dreamerp/relay", dir);
    if (!fs.existsSync(d)) continue;
    for (const name of fs.readdirSync(d)) next[`dreamerp/relay/${dir}/${name}`] = putBlob(fs.readFileSync(path.join(d, name)));
  }
  gh.head = putCommit(putTree(next), [gh.head], "DreamERP 전자세금계산서 처리 결과");
  return { n, logs };
}

/** 공식 SDK 소스에서 메서드의 '전체 인자' 정의 개수를 읽습니다(오버로드 대신 원래 함수로 가는지 확인). */
function sdkArity(file, owner, name) {
  const src = fs.readFileSync(file, "utf8");
  const m = new RegExp(`${owner}\\.prototype\\.${name} = function ?\\(([^)]*)\\)`).exec(src);
  return m ? m[1].split(",").length : null;
}

(async () => {
  const browser = await chromium.launch();

  // 1) 기기 A: 첫 화면 → 장부 만들기
  const A = await newDevice(browser, "A");
  let page = A.page;
  await page.goto(`${BASE}/`);
  await page.waitForURL(/\/dashboard\/$/);
  await page.getByText("나만 쓰는 장부").waitFor();
  await page.screenshot({ path: `${OUT}/01-welcome.png` });
  await page.locator("#company").fill("봄날스튜디오");
  await page.locator("#pass").fill("short");
  check(await page.getByText(/10자 이상/).isVisible(), "short passphrase rejected");
  await page.locator("#pass").fill(PASS);
  await page.locator("#pass2").fill(PASS);
  await page.getByRole("checkbox").check();
  passOf.set(page, PASS);
  await page.getByRole("button", { name: /장부 만들기/ }).click();
  await page.getByRole("heading", { level: 1 }).first().waitFor({ timeout: 20000 });
  check((await mainText(page)).length > 20, "vault created → dashboard");
  const idbDump = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const r = indexedDB.open("dreamerp");
        r.onsuccess = () => {
          const tx = r.result.transaction("kv", "readonly");
          const all = tx.objectStore("kv").getAll();
          all.onsuccess = () => resolve(JSON.stringify(all.result));
        };
      }),
  );
  check(idbDump.length > 50 && !idbDump.includes("봄날스튜디오"), "IndexedDB holds only ciphertext");

  // 1b) 사업자 정보 + 기본 서명 (견적서·청구서의 공급자 서명 위치 확인, 전자세금계산서 필수값)
  await go(page, "/settings/");
  await page.locator("#s-bizno").fill("123-45-67890");
  await page.locator("#s-ceo").fill("최봄날");
  await page.locator("#s-email").fill("me@bomnal.example");
  await page.locator("#s-addr").fill("서울특별시 예시구 예시로 1");
  await page.locator("#s-type").fill("서비스업");
  await page.locator("#s-item").fill("디자인");
  await page.getByRole("button", { name: "서명하기" }).first().click();
  await draw(page, page.getByRole("dialog").locator("canvas"));
  await page.getByRole("button", { name: "서명 적용" }).click();
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await page.waitForTimeout(600);
  ok("company info + default signature saved");

  // 2) 거래처·청구서·입금
  await addClient(page, "한빛상사", { bizno: "111-22-33333", ceo: "김한빛", email: "tax@hanbit.example", addr: "서울특별시 예시구 한빛로 2", type: "도소매", item: "전자상거래" });
  ok("client created");
  await go(page, `/documents/new/?type=invoice`);
  await page.getByLabel("건명").fill("홈페이지 유지보수 12월");
  await page.locator('div:has(> label:text-is("거래처")) [role=combobox]').click();
  await page.getByRole("option", { name: "한빛상사" }).click();
  await page.getByLabel("품목명").first().fill("유지보수");
  await page.getByLabel("수량").first().fill("1");
  await page.getByLabel("단가").first().fill("500000");
  await page.waitForTimeout(300);
  const preview = await page.locator('section[aria-label="실시간 미리보기"]').innerText();
  check(preview.includes("550,000"), "live preview VAT total 550,000");
  await page.getByRole("button", { name: /발행하기/ }).click();
  await page.waitForURL(/\/documents\/view\/\?id=/, { timeout: 20000 });
  await page.getByText(/INV-\d{4}-0001/).first().waitFor();
  ok("invoice issued", (await mainText(page)).match(/INV-\d{4}-\d{4}/)[0]);
  const invoiceUrl = page.url();
  {
    const g = await signatureGeometry(page);
    check(g.found && g.label === "대표자" && g.inside && !g.overlaps.length, "invoice: supplier signature sits inside the 대표자 row", JSON.stringify(g));
    const sig = page.locator('[data-testid="supplier-signature"]');
    const tbl = await sig.locator("xpath=ancestor::table[1]").boundingBox();
    await page.screenshot({ path: `${OUT}/09-signature-row.png`, clip: { x: tbl.x - 8, y: tbl.y - 8, width: tbl.width + 16, height: tbl.height + 16 } });
  }
  await page.getByLabel("입금액").fill("200000");
  await page.getByRole("button", { name: /입금 등록/ }).click();
  await page.getByText("350,000").first().waitFor();
  ok("partial payment recorded (outstanding 350,000)");

  // 3) PDF (브라우저에서 생성, 한글 폰트)
  const [download] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), page.getByRole("button", { name: "PDF" }).click()]);
  const pdfPath = `${OUT}/invoice.pdf`;
  await download.saveAs(pdfPath);
  const pdfBuf = fs.readFileSync(pdfPath);
  check(pdfBuf.subarray(0, 5).toString() === "%PDF-" && pdfBuf.length > 5000, "PDF generated in browser", `${download.suggestedFilename()} ${pdfBuf.length}B`);
  check(pdfBuf.includes("NotoSansKR"), "PDF embeds Noto Sans KR");
  await page.screenshot({ path: `${OUT}/02-invoice.png`, fullPage: true });

  // 4) 견적서 → 계약서 전환 → 발행 → 대면 서명
  await go(page, `/documents/new/?type=contract`);
  await page.getByLabel("건명").fill("연간 유지보수 계약");
  await page.locator('div:has(> label:text-is("거래처")) [role=combobox]').click();
  await page.getByRole("option", { name: "한빛상사" }).click();
  await page.getByLabel("품목명").first().fill("연간 유지보수");
  await page.getByLabel("단가").first().fill("6000000");
  await page.getByRole("button", { name: /발행하기/ }).click();
  await page.waitForURL(/\/documents\/view\/\?id=/, { timeout: 20000 });
  await page.getByRole("button", { name: /대면 서명 받기/ }).click();
  await page.locator("#signer").fill("김한빛");
  const canvas = page.getByRole("dialog").locator("canvas");
  const box = await canvas.boundingBox();
  await page.mouse.move(box.x + 20, box.y + box.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(box.x + 20 + i * 18, box.y + box.height / 2 + (i % 2 ? -18 : 18), { steps: 3 });
  await page.mouse.up();
  await page.getByRole("dialog").getByRole("checkbox").check();
  await page.getByRole("button", { name: /동의하고 서명하기/ }).click();
  await page.getByText(/수급자: 서명 완료 \(김한빛/).waitFor();
  ok("in-person contract signature");

  // 5) CSV
  await go(page, `/reports/`);
  const [csvDl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /CSV/ }).click()]);
  const csvPath = `${OUT}/report.csv`;
  await csvDl.saveAs(csvPath);
  const csvText = fs.readFileSync(csvPath, "utf8");
  check(csvText.charCodeAt(0) === 0xfeff && csvText.includes("매출 공급가액") && csvText.includes("500000"), "CSV export (BOM, sales 500,000)");

  // 6) GitHub 연결 → 동기화 (암호문만 올라가는지)
  await go(page, `/settings/`);
  await page.locator("#gh-repo").fill("https://github.com/me/dreamerp-data");
  await page.locator("#gh-token").fill(gh.token);
  await page.locator("#connect-pass").fill(PASS);
  const beforeConnect = new Date().toISOString();
  await page.getByRole("button", { name: /연결하고 동기화/ }).click();
  await waitSynced(page, beforeConnect);
  check(
    (await page.getByRole("button", { name: "연결 끊기" }).isVisible()) && !(await page.locator("#gh-token").isVisible()),
    "settings switches to connected state",
  );
  const files = Object.keys(headFiles()).sort();
  ok("connected & synced", files.join(", "));
  check(files.includes("dreamerp/vault.json") && files.includes("dreamerp/master.enc") && files.some((f) => /^dreamerp\/docs\/\d{4}-\d{2}\.enc$/.test(f)), "remote layout: vault + master + monthly docs");
  check(files.some((f) => f.startsWith("dreamerp/assets/")), "signature stored as encrypted asset");
  {
    const key = nodeKey(PASS, JSON.parse(fileText("dreamerp/vault.json")));
    const master = remoteJson(key, "dreamerp/master.enc");
    const docsPath = files.find((f) => f.startsWith("dreamerp/docs/"));
    const docs = remoteJson(key, docsPath);
    const contract = docs.documents.find((d) => d.type === "CONTRACT");
    const ref = contract && contract.clientSignature;
    const assetOk = typeof ref === "string" && ref.startsWith("asset:") && files.includes(`dreamerp/assets/${ref.slice(6)}.enc`);
    const img = assetOk ? nodeUnseal(key, JSON.parse(fileText(`dreamerp/assets/${ref.slice(6)}.enc`)), `dreamerp/assets/${ref.slice(6)}.enc`) : "";
    check(
      master.company.name === "봄날스튜디오" && master.clients.some((c) => c.name === "한빛상사") && assetOk && img.startsWith("data:image/png;base64,"),
      "independent Node decryption of remote data (PBKDF2 → AES-GCM, AAD=path)",
      `docs=${docs.documents.length} ref=${String(ref).slice(0, 20)}`,
    );
  }
  const allRemote = files.map((f) => fileText(f)).join("\n");
  check(!/봄날스튜디오|한빛상사|유지보수|김한빛/.test(allRemote), "remote files contain no plaintext");
  await page.screenshot({ path: `${OUT}/03-settings-synced.png`, fullPage: true });

  // 6b) 프로젝트 번호 · 유형별 메뉴 · 통합 검색
  await go(page, "/projects/");
  await page.getByRole("button", { name: "프로젝트 등록" }).first().click();
  await page.locator("#p-name").fill("한빛 홈페이지 리뉴얼");
  await page.getByRole("dialog").getByRole("button", { name: "저장" }).click();
  await page.getByRole("dialog").waitFor({ state: "detached" });
  const code = (await page.getByTestId("project-code").first().innerText()).trim();
  check(/^P-\d{4}-001$/.test(code), "project code auto-assigned", code);
  const pickProject = async () => {
    await page.getByRole("combobox", { name: "프로젝트" }).click();
    await page.getByRole("option", { name: new RegExp(code) }).click();
  };
  await go(page, `/documents/new/?type=quote`);
  await page.getByLabel("건명").fill("리뉴얼 견적");
  await page.getByRole("combobox", { name: "거래처" }).click();
  await page.getByRole("option", { name: "한빛상사" }).click();
  await pickProject();
  await page.getByLabel("품목명").first().fill("리뉴얼 디자인");
  await page.getByLabel("단가").first().fill("3000000");
  await page.waitForTimeout(300);
  check((await page.getByTestId("preview-project").innerText()).includes(code), "editor preview shows project number");
  {
    const g = await signatureGeometry(page.locator('section[aria-label="실시간 미리보기"]'));
    check(g.found && g.label === "대표자" && g.inside && !g.overlaps.length, "quote preview: signature inside 대표자 row", JSON.stringify(g));
  }
  await page.getByRole("button", { name: /발행하기/ }).click();
  await page.waitForURL(/\/documents\/view\/\?id=/, { timeout: 20000 });
  check((await page.getByTestId("doc-project-link").innerText()).includes(code), "document header links project number");
  await go(page, "/quotes/");
  {
    const t = await mainText(page);
    check(t.includes("리뉴얼 견적") && t.includes(code) && !t.includes("홈페이지 유지보수 12월"), "견적서 menu lists only quotes, with project number");
  }
  await go(page, `/documents/?project=${code}`);
  {
    const t = await mainText(page);
    check(t.includes("리뉴얼 견적") && !t.includes("홈페이지 유지보수 12월"), "전체 문서 filtered by project number");
  }
  await page.getByLabel("통합 검색").first().fill(code.toLowerCase());
  await page.getByLabel("통합 검색").first().press("Enter");
  await page.waitForURL(/\/search\/\?q=/);
  await page.getByTestId("search-project").first().waitFor();
  check((await mainText(page)).includes("리뉴얼 견적"), "quick search by project number finds project + documents");
  await page.screenshot({ path: `${OUT}/10-search.png`, fullPage: true });

  // 6c) 구매내역서 (매입)
  await addClient(page, "자재상사");
  await go(page, `/documents/new/?type=purchase`);
  await page.getByLabel("건명").fill("리뉴얼 자재 구매");
  await page.getByRole("combobox", { name: "구매처" }).click();
  await page.getByRole("option", { name: "자재상사" }).click();
  await pickProject();
  await page.getByLabel("품목명").first().fill("서버 장비");
  await page.getByLabel("단가").first().fill("1000000");
  await page.waitForTimeout(300);
  {
    const pv = await page.locator('section[aria-label="실시간 미리보기"]').innerText();
    check(pv.includes("구 매 내 역 서") && pv.includes("자재상사") && pv.includes("1,100,000"), "purchase preview (vendor as supplier, VAT)");
  }
  await page.getByRole("button", { name: /확정하기/ }).click();
  await page.waitForURL(/\/documents\/view\/\?id=/, { timeout: 20000 });
  await page.getByText(/PUR-\d{4}-\d{4}/).first().waitFor();
  check((await mainText(page)).includes("확정"), "purchase confirmed");
  await go(page, "/purchases/");
  check((await mainText(page)).includes("리뉴얼 자재 구매"), "구매내역서 menu lists the purchase");
  await go(page, "/expenses/");
  {
    const t = await page.getByTestId("expense-purchases").innerText();
    check(t.includes("1건") && t.includes("1,100,000"), "expenses page counts confirmed purchase", t.replace(/\n/g, " "));
  }
  await go(page, "/projects/");
  await page.getByRole("link", { name: "한빛 홈페이지 리뉴얼" }).first().click();
  await page.waitForURL(/projects\/view/);
  check(
    (await page.getByTestId("project-docs-quote").innerText()).includes("리뉴얼 견적") &&
      (await page.getByTestId("project-docs-purchase").innerText()).includes("리뉴얼 자재 구매"),
    "project detail groups documents by type",
  );
  await page.screenshot({ path: `${OUT}/11-project-detail.png`, fullPage: true });

  // 6d) 전자세금계산서(팝빌) — 앱 → 비공개 저장소(outbox) → 중계(가짜 팝빌) → inbox → 앱
  await go(page, `/documents/new/?type=tax-invoice`);
  await page.getByLabel("건명").fill("리뉴얼 1차");
  await page.getByRole("combobox", { name: "거래처" }).click();
  await page.getByRole("option", { name: "한빛상사" }).click();
  await pickProject();
  await page.getByLabel("품목명").first().fill("리뉴얼 디자인 1차");
  await page.getByLabel("수량").first().fill("2");
  await page.getByLabel("단가").first().fill("1500000");
  await page.getByRole("button", { name: /발행하기/ }).click();
  await page.waitForURL(/\/documents\/view\/\?id=/, { timeout: 20000 });
  await page.getByText(/TAX-\d{4}-\d{4}/).first().waitFor();
  const taxPath = page.url().replace(BASE, "");
  const taxNumber = (await mainText(page)).match(/TAX-\d{4}-\d{4}/)[0];
  check((await page.getByTestId("etax-panel").innerText()).includes("설정 → 전자세금계산서"), "e-tax panel asks to enable Popbill first");

  await go(page, "/settings/");
  const card = page.getByTestId("popbill-settings");
  await card.getByRole("switch", { name: "전자세금계산서 연동 사용" }).click();
  await card.getByRole("button", { name: "설정 저장" }).click();
  await card.getByTestId("relay-key").waitFor();
  await card.getByRole("button", { name: "중계 키 보기" }).click();
  const relayKey = await card.getByTestId("relay-key").inputValue();
  check(Buffer.from(relayKey, "base64").length === 32, "relay key is 32 random bytes");
  await card.getByRole("button", { name: "중계 설치" }).click();
  await page.getByText("중계를 설치했습니다").first().waitFor({ timeout: 20000 });
  {
    const served = await (await fetch(`${BASE}/relay/popbill-relay.mjs`)).text();
    const wf = fileText(".github/workflows/dreamerp-etax.yml") || "";
    check(fileText("dreamerp/relay/popbill-relay.mjs") === served && /dreamerp\/relay\/outbox/.test(wf) && /POPBILL_SECRET_KEY/.test(wf), "relay workflow + script committed to the data repo");
  }
  await card.getByRole("button", { name: "연결 점검" }).click();
  await waitRemote((f) => f.some((x) => x.startsWith("dreamerp/relay/outbox/")), "check request");
  const fake = fakePopbill();
  const r1 = await runRelay(relayKey, fake);
  check(r1.n === 1 && fake.calls.some((c) => c[0] === "checkCertValidation"), "relay processed connection check", r1.logs.join(" | "));
  await syncViaSettings(page);
  await page.getByTestId("popbill-check").waitFor({ timeout: 20000 });
  check((await page.getByTestId("popbill-check").getAttribute("data-ok")) === "true" && (await page.getByTestId("popbill-check").innerText()).includes("98,000"), "check result shown (cert ok, balance)");

  await go(page, taxPath);
  await page.getByTestId("etax-panel").getByRole("button", { name: "국세청 발행(팝빌)" }).click();
  await page.getByTestId("etax-panel").getByText(/처리하는 중/).waitFor({ timeout: 10000 });
  check(!(await page.getByRole("link", { name: "수정" }).count()), "issued-to-NTS invoice hides edit");
  await waitRemote((f) => f.some((x) => x.startsWith("dreamerp/relay/outbox/")), "issue request");
  {
    const outPath = Object.keys(headFiles()).find((x) => x.startsWith("dreamerp/relay/outbox/"));
    check(!/한빛상사|리뉴얼|111-?22-?33333/.test(fileText(outPath)), "outbox request is encrypted (no plaintext)");
  }
  const r2 = await runRelay(relayKey, fake);
  const reg = fake.calls.find((c) => c[0] === "registIssue");
  check(r2.n === 1 && reg && fake.calls.some((c) => c[0] === "sendToNTS"), "relay issued via registIssue + sendToNTS", r2.logs.join(" | "));
  {
    const inv = reg[2];
    const lines = inv.detailList || [];
    check(
      inv.invoicerMgtKey === taxNumber &&
        inv.invoicerCorpNum === "1234567890" &&
        inv.invoiceeCorpNum === "1112233333" &&
        inv.invoiceeEmail1 === "tax@hanbit.example" &&
        /^\d{8}$/.test(inv.writeDate) &&
        inv.issueType === "정발행" &&
        inv.chargeDirection === "정과금" &&
        inv.taxType === "과세" &&
        inv.purposeType === "청구" &&
        inv.supplyCostTotal === "3000000" &&
        inv.taxTotal === "300000" &&
        inv.totalAmount === "3300000" &&
        lines.length === 1 &&
        lines[0].qty === "2" &&
        lines[0].unitCost === "1500000",
      "Popbill Taxinvoice values (MgtKey, 사업자번호, 합계, 품목)",
      JSON.stringify({ mgt: inv.invoicerMgtKey, total: inv.totalAmount, date: inv.writeDate }),
    );
    if (process.env.POPBILL_JAVA_SDK) {
      const fields = (f) =>
        new Set([...fs.readFileSync(path.join(process.env.POPBILL_JAVA_SDK, f), "utf8").matchAll(/private [A-Za-z<>]+ ([a-zA-Z0-9]+);/g)].map((m) => m[1]));
      const tiFields = fields("Taxinvoice.java");
      const dtFields = fields("TaxinvoiceDetail.java");
      const unknown = [...Object.keys(inv).filter((k) => !tiFields.has(k)), ...Object.keys(lines[0]).filter((k) => !dtFields.has(k))];
      check(!unknown.length, "every Taxinvoice field exists in the official SDK model", unknown.join(","));
    }
    if (process.env.POPBILL_NODE_SDK) {
      const ti = path.join(process.env.POPBILL_NODE_SDK, "lib/TaxinvoiceService.js");
      const bs = path.join(process.env.POPBILL_NODE_SDK, "lib/BaseService.js");
      const want = { getInfo: sdkArity(ti, "TaxinvoiceService", "getInfo"), registIssue: sdkArity(ti, "TaxinvoiceService", "registIssue"), sendToNTS: sdkArity(ti, "TaxinvoiceService", "sendToNTS"), sendEmail: sdkArity(ti, "TaxinvoiceService", "sendEmail"), checkCertValidation: sdkArity(ti, "TaxinvoiceService", "checkCertValidation"), getUnitCost: sdkArity(ti, "TaxinvoiceService", "getUnitCost"), getBalance: sdkArity(bs, "BaseService", "getBalance") };
      const mismatch = [];
      for (const c of fake.calls) if (want[c[0]] != null && want[c[0]] !== c[1]) mismatch.push(`${c[0]}:${c[1]}≠${want[c[0]]}`);
      check(!mismatch.length && Object.values(want).every((v) => v), "relay calls the SDK's full-arity methods", JSON.stringify(want) + " " + mismatch.join(","));
    }
  }
  await syncViaSettings(page);
  await go(page, taxPath);
  await page.getByTestId("etax-confirm").waitFor({ timeout: 20000 });
  check((await page.getByTestId("etax-confirm").innerText()).trim() === CONFIRM, "NTS confirm number shown on the tax invoice", CONFIRM);
  check(
    (await page.getByRole("navigation").getByRole("link", { name: "세금계산서", exact: true }).first().getAttribute("aria-current")) === "page",
    "document view highlights its type menu (세금계산서)",
  );
  check(!Object.keys(headFiles()).some((x) => /^dreamerp\/relay\/(inbox|outbox)\//.test(x)), "relay inbox/outbox cleaned up after apply");
  await page.getByTestId("etax-panel").getByLabel("발행 안내 메일 받을 주소").fill("acct@hanbit.example");
  await page.getByTestId("etax-panel").getByRole("button", { name: "메일 다시 보내기" }).click();
  await waitRemote((f) => f.some((x) => x.startsWith("dreamerp/relay/outbox/")), "email request");
  await runRelay(relayKey, fake);
  check(fake.calls.some((c) => c[0] === "sendEmail" && c[2] === "acct@hanbit.example"), "relay re-sent the email via Popbill");
  await syncViaSettings(page);
  await go(page, taxPath);
  await page.getByTestId("etax-message").filter({ hasText: "acct@hanbit.example" }).waitFor({ timeout: 20000 });
  ok("email resend result shown");
  await page.screenshot({ path: `${OUT}/12-etax-issued.png`, fullPage: true });
  await go(page, "/tax-invoices/");
  check((await mainText(page)).includes("국세청 전송"), "세금계산서 menu shows NTS status");
  await go(page, `/search/?q=${CONFIRM}`);
  check((await mainText(page)).includes("리뉴얼 1차"), "search by NTS confirm number");

  // 공개 저장소 거부
  const B0 = await newDevice(browser, "B0");
  gh.private = false;
  await B0.page.goto(`${BASE}/dashboard/`);
  await B0.page.getByRole("tab", { name: "GitHub에서 불러오기" }).click();
  await B0.page.locator("#gh-repo").fill("me/dreamerp-data");
  await B0.page.locator("#gh-token").fill(gh.token);
  await B0.page.locator("#import-pass").fill(PASS);
  await B0.page.getByRole("button", { name: "불러오기" }).click();
  await B0.page.getByText(/공개|비공개/).last().waitFor({ timeout: 15000 });
  const toast0 = await B0.page.locator("[data-sonner-toast]").innerText().catch(() => "");
  check(/비공개|공개/.test(toast0), "public data repo refused", toast0.replace(/\n/g, " "));
  gh.private = true;
  // 틀린 암호
  await B0.page.locator("#import-pass").fill("wrong passphrase!!");
  await B0.page.getByRole("button", { name: "불러오기" }).click();
  await B0.page.getByText("암호가 맞지 않습니다.").waitFor({ timeout: 20000 });
  ok("import with wrong passphrase refused");
  await B0.ctx.close();

  // 7) 잠금 · 새로고침 · 잠금 풀기
  await page.getByRole("button", { name: "잠그기" }).first().click().catch(async () => {
    await page.locator('[data-testid="sync-status"]').click();
    await page.getByRole("menuitem", { name: "잠그기" }).click();
  });
  await page.getByText("장부가 잠겨 있습니다").waitFor();
  ok("manual lock");
  await page.goto(invoiceUrl);
  await page.getByText("장부가 잠겨 있습니다").waitFor();
  await page.locator("#unlock-pass").fill("틀린 암호입니다!!");
  await page.getByRole("button", { name: "잠금 풀기" }).click();
  await page.getByText("암호가 맞지 않습니다.").waitFor({ timeout: 20000 });
  ok("wrong passphrase on lock screen");
  await page.locator("#unlock-pass").fill(PASS);
  await page.getByRole("button", { name: "잠금 풀기" }).click();
  await page.getByText(/INV-\d{4}-0001/).first().waitFor({ timeout: 20000 });
  ok("reload + unlock restores data (deep link kept)");

  // 8) 기기 B: GitHub 에서 불러오기
  const B = await newDevice(browser, "B", { ...devices["iPhone 13"], locale: "ko-KR", timezoneId: "Asia/Seoul" });
  const pb = B.page;
  await pb.goto(`${BASE}/dashboard/`);
  await pb.getByRole("tab", { name: "GitHub에서 불러오기" }).click();
  await pb.locator("#gh-repo").fill("me/dreamerp-data");
  await pb.locator("#gh-token").fill(gh.token);
  await pb.locator("#import-pass").fill(PASS);
  await pb.screenshot({ path: `${OUT}/04-import-mobile.png`, fullPage: true });
  passOf.set(pb, PASS);
  await pb.getByRole("button", { name: "불러오기" }).click();
  await pb.getByRole("heading", { level: 1 }).first().waitFor({ timeout: 30000 });
  await go(pb, `/documents/`);
  await pb.getByText(/INV-\d{4}-0001/).first().waitFor({ timeout: 15000 });
  ok("device B imported ledger from GitHub");
  await go(pb, `/documents/`);
  const bDocs = await mainText(pb);
  check(/CON-\d{4}-0001|계약/.test(bDocs), "device B sees contract");

  // 9) 동시 수정 → 합치기 (+ fast-forward 충돌 재시도)
  await addClient(pb, "B거래처");
  await syncViaSettings(pb);
  await addClient(page, "A거래처");
  gh.raceNext = true;
  await syncViaSettings(page);
  check(gh.patchConflicts >= 1, "non-fast-forward conflict retried", `conflicts=${gh.patchConflicts}`);
  await go(page, `/clients/`);
  await page.getByText("B거래처").waitFor({ timeout: 15000 });
  await syncViaSettings(pb);
  await go(pb, `/clients/`);
  await pb.getByText("A거래처").waitFor({ timeout: 15000 });
  ok("two-device merge (A+B clients on both)");

  // 10) 삭제 전파
  await go(page, `/clients/`);
  await page.getByRole("link", { name: "A거래처" }).first().click();
  await page.waitForURL(/clients\/view/);
  await page.getByRole("button", { name: "삭제" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "삭제" }).click();
  await page.waitForURL(/\/clients\/$/);
  // 삭제 직후 곧바로 새로 고침해도 삭제가 남아야 합니다(액션은 IndexedDB 저장을 마친 뒤 끝남).
  await go(page, `/clients/`);
  await page.getByText("B거래처").first().waitFor();
  check(!(await mainText(page)).includes("A거래처"), "deletion survives an instant reload");
  await syncViaSettings(page);
  await syncViaSettings(pb);
  await go(pb, `/clients/`);
  await pb.getByText("B거래처").first().waitFor();
  check(!(await mainText(pb)).includes("A거래처"), "deletion propagated to device B");

  // 11) 암호 변경 → 다른 기기에서 새 암호 요구
  await go(page, `/settings/`);
  await page.locator("#cur-pass").fill(PASS);
  await page.locator("#new-pass").fill(PASS2);
  await page.locator("#new-pass2").fill(PASS2);
  const beforeRekey = new Date().toISOString();
  await page.getByRole("button", { name: "암호 바꾸기" }).click();
  passOf.set(page, PASS2);
  await page.getByText(/암호를 바꿨습니다/).first().waitFor({ timeout: 20000 });
  await waitSynced(page, beforeRekey);
  await go(pb, `/settings/`);
  // 잠금을 풀자마자 자동 동기화가 새 암호를 감지할 수도 있습니다.
  const dialog = pb.getByText("다른 기기에서 장부 암호를 바꿨습니다");
  if (!(await dialog.isVisible().catch(() => false))) {
    await dialog.waitFor({ timeout: 4000 }).catch(async () => {
      await pb.getByRole("button", { name: "지금 동기화" }).click();
    });
  }
  await dialog.waitFor({ timeout: 20000 });
  await pb.screenshot({ path: `${OUT}/05-remote-key-mobile.png` });
  await pb.getByLabel("새 장부 암호").fill(PASS2);
  await pb.getByRole("button", { name: "새 암호로 열기" }).click();
  passOf.set(pb, PASS2);
  await pb.getByText("다른 기기에서 장부 암호를 바꿨습니다").waitFor({ state: "detached", timeout: 20000 });
  await waitSynced(pb, beforeRekey);
  ok("device B adopted rotated passphrase");
  const vault = JSON.parse(fileText("dreamerp/vault.json"));
  check(vault.kdf && vault.kdf.iterations >= 600000, "vault KDF PBKDF2 ≥ 600k", JSON.stringify(vault.kdf).slice(0, 120));

  // 12) 모바일 가로 넘침 (기기 B)
  const overflow = [];
  const mobilePaths = ["/dashboard/", "/documents/", "/quotes/", "/tax-invoices/", "/purchases/", "/documents/new/?type=tax-invoice", "/documents/new/?type=purchase", "/clients/", "/projects/", "/search/?q=P-", "/receivables/", "/expenses/", "/reports/", "/settings/", invoiceUrl.replace(BASE, ""), taxPath];
  for (const p of mobilePaths) {
    await go(pb, p);
    await pb.waitForTimeout(300);
    const [sw, cw] = await pb.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    if (sw > cw + 1) overflow.push(`${p} ${sw}>${cw}`);
  }
  check(!overflow.length, `no horizontal overflow on mobile (${mobilePaths.length} pages)`, overflow.join(", "));
  await go(pb, taxPath);
  await pb.screenshot({ path: `${OUT}/13-etax-mobile.png`, fullPage: true });
  await go(pb, `/dashboard/`);
  await pb.waitForTimeout(800);
  await pb.screenshot({ path: `${OUT}/06-dashboard-mobile.png`, fullPage: true });

  // 13) 데모 모드
  const D = await newDevice(browser, "D");
  await D.page.goto(`${BASE}/dashboard/`);
  await D.page.getByRole("button", { name: /데모 데이터로 먼저 둘러보기/ }).click();
  await D.page.waitForSelector(".recharts-surface", { timeout: 20000 });
  await D.page.waitForTimeout(800);
  await D.page.screenshot({ path: `${OUT}/07-demo-dashboard.png`, fullPage: true });
  check(await D.page.getByText("데모 모드입니다").isVisible(), "demo mode with banner");
  // 데모는 메모리에만 있으므로 새로 고침하면 첫 화면으로 돌아갑니다.
  await D.page.goto(`${BASE}/documents/`);
  await D.page.getByText("나만 쓰는 장부").waitFor({ timeout: 15000 }).catch(() => {});
  const demoAfterReload = await D.page.getByText("나만 쓰는 장부").isVisible().catch(() => false);
  check(demoAfterReload, "demo data not persisted (reload → welcome)");
  await D.ctx.close();

  // 14) 다크 모드 스크린샷(데모)
  const Dk = await newDevice(browser, "Dark", { colorScheme: "dark" });
  await Dk.page.goto(`${BASE}/dashboard/`);
  await Dk.page.getByRole("button", { name: /데모 데이터로 먼저 둘러보기/ }).click();
  await Dk.page.waitForSelector(".recharts-surface", { timeout: 20000 });
  await Dk.page.waitForTimeout(800);
  await Dk.page.screenshot({ path: `${OUT}/08-demo-dark.png`, fullPage: true });
  // 데모에서 메뉴 이동(클라이언트 내비게이션은 메모리 유지)
  const navFails = [];
  for (const label of ["견적서", "청구서", "계약서", "세금계산서", "구매내역서", "전체 문서", "프로젝트", "거래처", "품목", "수금·미수금", "지출", "리포트·부가세"]) {
    await Dk.page.getByRole("navigation").getByRole("link", { name: label, exact: true }).first().click();
    await Dk.page.waitForTimeout(400);
    const t = await Dk.page.locator("main").innerText().catch(() => "");
    if (t.length < 30 || /Application error/.test(t)) navFails.push(label);
  }
  check(!navFails.length, "demo: client-side navigation across all menus", navFails.join(","));
  await Dk.page.getByRole("navigation").getByRole("link", { name: "구매내역서", exact: true }).first().click();
  await Dk.page.waitForTimeout(400);
  check(/PUR-\d{4}-\d{4}/.test(await Dk.page.locator("main").innerText()), "demo has purchase records");
  await Dk.page.getByRole("navigation").getByRole("link", { name: "프로젝트", exact: true }).first().click();
  await Dk.page.waitForTimeout(400);
  check(/P-\d{4}-00\d/.test(await Dk.page.locator("main").innerText()), "demo projects have project numbers");
  await Dk.ctx.close();

  // 409(빈 저장소)·422(다른 기기가 먼저 저장)는 동기화 과정에서 예상된 응답입니다.
  const relevant = errors.filter((e) => !/favicon|DevTools|status of (409|422)/.test(e));
  check(!relevant.length, "no browser console/page errors (incl. CSP)", relevant.join("\n  "));
  check(!external.size, "no requests outside the site and api.github.com", [...external].join(", "));
  check(!gh.badHeaders.size, "GitHub requests use only CORS-allowed headers", [...gh.badHeaders].join(", "));

  await browser.close();
  fs.writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, 2));
  const fails = results.filter((r) => r[0] === "FAIL").length;
  console.log(`\n${results.length - fails}/${results.length} passed; github calls=${gh.calls.length}`);
  process.exit(fails ? 1 : 0);
})().catch(async (e) => {
  console.error(e);
  console.error("errors so far:\n  " + errors.join("\n  "));
  process.exit(2);
});

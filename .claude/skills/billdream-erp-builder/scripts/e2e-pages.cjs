// DreamERP (GitHub Pages edition) end-to-end test against the static preview server.
// GitHub REST API is replaced by an in-memory git server (page.route) so two "devices" can sync.
//   BASE=http://localhost:4173/ERP node e2e-pages.cjs <out-dir>
const { chromium, devices } = require("playwright");
const crypto = require("node:crypto");
const fs = require("node:fs");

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

async function addClient(page, name) {
  await go(page, "/clients/");
  await page.getByRole("button", { name: "거래처 등록" }).first().click();
  await page.locator("#c-name").fill(name);
  await page.getByRole("dialog").getByRole("button", { name: /저장|등록/ }).last().click();
  await page.getByRole("dialog").waitFor({ state: "detached" });
  await page.getByText(name).first().waitFor();
}

async function mainText(page) {
  return page.locator("main").innerText();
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

  // 2) 거래처·청구서·입금
  await addClient(page, "한빛상사");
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
  for (const path of ["/dashboard/", "/documents/", "/documents/new/?type=tax-invoice", "/clients/", "/projects/", "/receivables/", "/expenses/", "/reports/", "/settings/", invoiceUrl.replace(BASE, "")]) {
    await go(pb, path);
    await pb.waitForTimeout(300);
    const [sw, cw] = await pb.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    if (sw > cw + 1) overflow.push(`${path} ${sw}>${cw}`);
  }
  check(!overflow.length, "no horizontal overflow on mobile (10 pages)", overflow.join(", "));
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
  for (const label of ["문서", "거래처", "품목", "프로젝트", "수금·미수금", "지출", "리포트·부가세"]) {
    await Dk.page.getByRole("navigation").getByRole("link", { name: label, exact: true }).first().click();
    await Dk.page.waitForTimeout(400);
    const t = await Dk.page.locator("main").innerText().catch(() => "");
    if (t.length < 30 || /Application error/.test(t)) navFails.push(label);
  }
  check(!navFails.length, "demo: client-side navigation across all menus", navFails.join(","));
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

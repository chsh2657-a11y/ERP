// DreamERP (server edition) end-to-end smoke test. For the GitHub Pages edition use e2e-pages.cjs.
// End-to-end smoke test for a DreamERP-style app, run against a production server.
//
//   npm run db:seed                     # fresh demo data (the remote-sign step needs an unsigned contract)
//   BETTER_AUTH_URL=http://localhost:3100 npx next start -p 3100 &
//   LANG=C.UTF-8 LC_ALL=C.UTF-8 BASE=http://localhost:3100 node e2e-smoke.cjs ./shots
//
// Env: BASE, EMAIL, PASSWORD. Selectors use the Korean labels of DreamERP's UI (이메일, 건명, 거래처, 품목명,
// 수량, 단가, 발행하기, 더 보기, 입금액, 서명 요청 링크, 서명인 이름 …); change them if your UI differs.
// Writes screenshots, quote.pdf and results.json to the output folder; exits 1 when any check fails.
const { chromium } = require("playwright");
const fs = require("node:fs");

const BASE = process.env.BASE || "http://localhost:3100";
const EMAIL = process.env.EMAIL || "demo@dreamerp.kr";
const PASSWORD = process.env.PASSWORD || "demo1234!";
const OUT = process.argv[2] || ".";
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const ok = (name, detail = "") => { results.push(["PASS", name, detail]); console.log("PASS", name, detail); };
const bad = (name, detail = "") => { results.push(["FAIL", name, detail]); console.log("FAIL", name, detail); };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 960 }, deviceScaleFactor: 1, locale: "ko-KR", acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error") errors.push(`console: ${m.text().slice(0, 300)}`); });

  // 1) 로그인
  await page.goto(`${BASE}/dashboard`);
  await page.waitForURL(/sign-in/);
  await page.getByLabel("이메일").fill(EMAIL);
  await page.getByLabel("비밀번호").fill(PASSWORD);
  await page.getByRole("button", { name: /로그인/ }).click();
  await page.waitForURL(/\/dashboard/, { timeout: 20000 });
  await page.waitForSelector(".recharts-surface", { timeout: 20000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/01-dashboard.png`, fullPage: true });
  ok("sign-in → dashboard (chart rendered)");

  // 2) 모든 메뉴 페이지 열기
  const pages = ["documents", "clients", "items", "projects", "receivables", "expenses", "reports", "settings"];
  for (const p of pages) {
    const res = await page.goto(`${BASE}/${p}`);
    await page.waitForLoadState("networkidle");
    const h1 = await page.locator("h1").first().textContent().catch(() => null);
    const errText = await page.getByText(/Application error|Unhandled Runtime Error|This page couldn’t load/).count();
    if (res && res.status() === 200 && h1 && !errText) ok(`page /${p}`, h1.trim());
    else bad(`page /${p}`, `status=${res && res.status()} h1=${h1}`);
    await page.screenshot({ path: `${OUT}/02-${p}.png`, fullPage: true });
  }

  // 3) 새 견적서 작성 → 발행
  await page.goto(`${BASE}/documents/new?type=quote`);
  await page.getByLabel("건명").fill("E2E 테스트 견적 — 홈페이지 제작");
  await page.locator('div:has(> label:text-is("거래처")) [role=combobox]').click();
  await page.getByRole("option", { name: "스카이랩" }).click();
  await page.getByLabel("품목명").first().fill("반응형 홈페이지 제작");
  await page.getByLabel("수량").first().fill("2");
  await page.getByLabel("단가").first().fill("1250000");
  await page.waitForTimeout(300);
  const previewText = await page.locator('section[aria-label="실시간 미리보기"]').innerText();
  if (previewText.includes("2,750,000")) ok("live preview VAT total 2,750,000"); else bad("live preview total", previewText.slice(0, 200));
  await page.screenshot({ path: `${OUT}/03-editor.png`, fullPage: false });
  await page.getByRole("button", { name: /발행하기/ }).click();
  await page.waitForURL(/\/documents\/[a-z0-9]+$/, { timeout: 20000 });
  await page.waitForLoadState("networkidle");
  const quoteUrl = page.url();
  await page.getByText(/Q-\d{4}-\d{4}/).first().waitFor({ timeout: 15000 }).catch(() => {});
  const quoteBody = await page.locator("main").innerText();
  if (/Q-\d{4}-\d{4}/.test(quoteBody) && quoteBody.includes("발행")) ok("quote issued", quoteBody.match(/Q-\d{4}-\d{4}/)[0]); else bad("quote issued");

  // 4) PDF 다운로드
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "PDF" }).click()]);
  const pdfPath = `${OUT}/quote.pdf`;
  await download.saveAs(pdfPath);
  const head = fs.readFileSync(pdfPath).subarray(0, 5).toString();
  const size = fs.statSync(pdfPath).size;
  if (head === "%PDF-" && size > 5000) ok("PDF download", `${download.suggestedFilename()} ${size}B`); else bad("PDF download", `${head} ${size}`);

  // 5) 견적서 → 청구서 전환, 발행, 입금
  await page.getByRole("button", { name: "더 보기" }).click();
  await page.getByRole("menuitem", { name: /청구서 만들기/ }).click();
  await page.waitForURL((u) => u.href !== quoteUrl && /\/documents\/[a-z0-9]+(\/edit)?$/.test(u.pathname), { timeout: 20000 });
  await page.waitForLoadState("networkidle");
  if (page.url().endsWith("/edit")) {
    await page.getByRole("button", { name: /발행하기/ }).click();
  } else {
    await page.getByRole("button", { name: /발행하기/ }).first().click();
  }
  await page.waitForTimeout(1500);
  if (page.url().endsWith("/edit")) await page.waitForURL(/\/documents\/[a-z0-9]+$/, { timeout: 20000 });
  await page.waitForLoadState("networkidle");
  let body = await page.locator("main").innerText();
  if (!/INV-\d{4}-\d{4}/.test(body)) { await page.getByText(/INV-\d{4}-\d{4}/).first().waitFor({ timeout: 15000 }).catch(() => {}); body = await page.locator("main").innerText(); }
  if (/INV-\d{4}-\d{4}/.test(body)) ok("converted to invoice", body.match(/INV-\d{4}-\d{4}/)[0]); else bad("convert to invoice", body.slice(0, 300));
  await page.getByLabel("입금액").fill("1000000");
  await page.getByRole("button", { name: /입금 등록/ }).click();
  await page.waitForTimeout(1500);
  body = await page.locator("main").innerText();
  if (body.includes("부분 입금") || body.includes("1,000,000")) ok("partial payment recorded"); else bad("partial payment", body.slice(0, 400));
  await page.screenshot({ path: `${OUT}/04-invoice-detail.png`, fullPage: true });

  // 6) 청구서 → 세금계산서 전환: 이중 집계 방지 안내
  await page.getByRole("button", { name: "더 보기" }).click();
  await page.getByRole("menuitem", { name: /세금계산서 만들기/ }).click();
  await page.waitForTimeout(1500);
  await page.waitForLoadState("networkidle");
  if (page.url().endsWith("/edit")) {
    await page.getByRole("button", { name: /발행하기/ }).click();
    await page.waitForURL(/\/documents\/[a-z0-9]+$/, { timeout: 20000 });
  } else {
    await page.getByRole("button", { name: /발행하기/ }).first().click();
    await page.waitForTimeout(1500);
  }
  await page.waitForLoadState("networkidle");
  await page.getByText("한 번만 집계").waitFor({ timeout: 15000 }).catch(() => {});
  body = await page.locator("main").innerText();
  if (/TAX-\d{4}-\d{4}/.test(body) && body.includes("한 번만 집계")) ok("tax invoice linked to invoice (no double count)"); else bad("tax invoice link note", body.slice(0, 500));
  await page.screenshot({ path: `${OUT}/05-tax-invoice.png`, fullPage: true });

  // 7) 계약서 공유 링크 → 비로그인 원격 서명
  await page.goto(`${BASE}/documents?type=contract`);
  await page.waitForLoadState("networkidle");
  await page.locator("table tbody tr a").first().click();
  await page.waitForURL(/\/documents\/[a-z0-9]+$/);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: /서명 요청 링크/ }).click();
  const shareUrl = await page.getByLabel("공유 링크").inputValue();
  ok("share link created", shareUrl.replace(BASE, ""));
  const anon = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: "ko-KR", hasTouch: true, isMobile: true });
  const sp = await anon.newPage();
  sp.on("pageerror", (e) => errors.push(`share pageerror: ${e.message}`));
  await sp.goto(shareUrl);
  await sp.waitForLoadState("networkidle");
  await sp.getByLabel("서명인 이름").waitFor({ timeout: 15000 });
  await sp.getByLabel("서명인 이름").fill("한하늘");
  const canvas = sp.locator("canvas");
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  await sp.mouse.move(box.x + 20, box.y + box.height / 2);
  await sp.mouse.down();
  for (let i = 1; i <= 12; i++) await sp.mouse.move(box.x + 20 + i * 18, box.y + box.height / 2 + (i % 2 ? -18 : 18), { steps: 3 });
  await sp.mouse.up();
  await sp.locator('input[type="checkbox"]').check();
  await sp.screenshot({ path: `${OUT}/06-share-sign-mobile.png`, fullPage: true });
  await sp.getByRole("button", { name: /동의하고 서명하기/ }).click();
  await sp.waitForTimeout(2000);
  const sbody = await sp.locator("body").innerText();
  if (sbody.includes("서명했습니다") || sbody.includes("서명 완료")) ok("remote signature by anonymous client"); else bad("remote signature", sbody.slice(0, 400));
  const pdfRes = await sp.request.get(shareUrl.replace("/s/", "/api/share/") + "/pdf");
  if (pdfRes.ok() && (await pdfRes.body()).subarray(0, 5).toString() === "%PDF-") ok("shared PDF (signed contract)"); else bad("shared PDF", String(pdfRes.status()));
  await anon.close();

  // 8) CSV 내보내기
  const csv = await page.request.get(`${BASE}/api/reports/export?year=${new Date().getFullYear()}`);
  const csvText = (await csv.body()).toString("utf8");
  if (csv.ok() && csvText.charCodeAt(0) === 0xfeff && csvText.includes("매출 공급가액")) ok("CSV export (UTF-8 BOM)"); else bad("CSV export", String(csv.status()));

  // 9) 다크 모드 & 모바일 대시보드
  await page.emulateMedia({ colorScheme: "dark" });
  await page.evaluate(() => localStorage.setItem("theme", "dark"));
  await page.goto(`${BASE}/dashboard`);
  await page.waitForSelector(".recharts-surface");
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/07-dashboard-dark.png`, fullPage: true });
  await page.evaluate(() => localStorage.setItem("theme", "light"));
  await page.emulateMedia({ colorScheme: "light" });
  const mob = await browser.newContext({ ...require("playwright").devices["iPhone 13"], locale: "ko-KR", storageState: await ctx.storageState() });
  const mp = await mob.newPage();
  await mp.goto(`${BASE}/dashboard`);
  await mp.waitForSelector(".recharts-surface");
  await mp.waitForTimeout(800);
  await mp.screenshot({ path: `${OUT}/08-dashboard-mobile.png`, fullPage: true });
  // 모바일 가로 넘침 검사
  const overflow = [];
  for (const path of ["/dashboard", "/documents", "/documents/new?type=tax-invoice", "/clients", "/projects", "/receivables", "/expenses", "/reports", "/settings", quoteUrl.replace(BASE, "")]) {
    await mp.goto(BASE + path);
    await mp.waitForLoadState("networkidle");
    await mp.waitForTimeout(300);
    const [sw, cw] = await mp.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    if (sw > cw + 1) overflow.push(`${path} ${sw}>${cw}`);
  }
  if (overflow.length) bad("mobile horizontal overflow", overflow.join(", ")); else ok("no horizontal overflow on mobile (10 pages)");
  await mob.close();

  // 10) 비로그인 접근 차단
  const anon2 = await browser.newContext();
  const ap = await anon2.newPage();
  const r = await ap.request.get(`${BASE}/api/documents/xyz/pdf`, { maxRedirects: 0 });
  if ([307, 401, 404].includes(r.status())) ok("unauthenticated PDF blocked", String(r.status())); else bad("unauthenticated PDF", String(r.status()));
  await anon2.close();

  const relevant = errors.filter((e) => !/favicon|Download the React DevTools/.test(e));
  if (relevant.length) bad("browser errors", "\n  " + relevant.join("\n  ")); else ok("no browser console/page errors");

  await browser.close();
  fs.writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, 2));
  const fails = results.filter((r) => r[0] === "FAIL").length;
  console.log(`\n${results.length - fails}/${results.length} passed`);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });

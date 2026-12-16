// Render PWA icons (192, 512, maskable 512, apple 180) from an SVG with Playwright.
// Usage: node make-pwa-icons.cjs src/app/icon.svg public   (then move apple-icon.png to src/app/)
(async () => {
const { chromium } = require("playwright");
const { readFileSync } = require("node:fs");
const svg = readFileSync(process.argv[2], "utf8");
const out = process.argv[3];
const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, size, pad] of [["icon-192.png", 192, 0], ["icon-512.png", 512, 0], ["icon-maskable-512.png", 512, 1], ["apple-icon.png", 180, 0]]) {
  await page.setViewportSize({ width: size, height: size });
  const inner = pad
    ? `<div style="width:${size}px;height:${size}px;background:#1f5fbf;display:grid;place-items:center"><div style="width:${size * 0.72}px;height:${size * 0.72}px">${svg.replace('rx="14"', 'rx="0"')}</div></div>`
    : `<div style="width:${size}px;height:${size}px">${svg}</div>`;
  await page.setContent(`<html><body style="margin:0;background:transparent">${inner}<style>svg{width:100%;height:100%;display:block}</style></body></html>`);
  await page.screenshot({ path: `${out}/${name}`, omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
}
await browser.close();
})();

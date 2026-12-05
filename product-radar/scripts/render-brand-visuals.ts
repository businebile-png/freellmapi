/**
 * Renders the PRODUCT RADAR brand visuals (Beacons product gallery, social
 * previews) from the offer config and the shared copy, so a price change in
 * config/offer.ts is reflected everywhere after one re-run:
 *
 *   npx tsx scripts/render-brand-visuals.ts
 *
 * Output: public/brand/*.png. No screenshot of the product is drawn here:
 * real screenshots of the running application are captured separately.
 */
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "@playwright/test";
import { BRAND } from "../config/brand";
import { OFFER_HEADLINE, OFFER_PAYMENT_NOTICE } from "../config/offer";
import { FEATURES, HOW_IT_WORKS, PRODUCT_TAGLINE } from "../content/offer-copy";

const root = resolve(__dirname, "..");
const outDir = join(root, "public", "brand");
const fontDir = join(root, "node_modules", "@fontsource-variable", "mona-sans", "files");
// Inlined as data URIs: a page loaded with setContent() has no origin from
// which file:// fonts could be fetched.
const fontUrl = (file: string) =>
  `data:font/woff2;base64,${readFileSync(join(fontDir, file)).toString("base64")}`;
const logoSvg = readFileSync(join(outDir, "logo-mark.svg"), "utf8").replace(
  /<title[^>]*>.*?<\/title>/,
  "",
);

const c = BRAND.colors;

const baseCss = `
@font-face { font-family: "Mona Sans"; font-weight: 200 900; src: url("${fontUrl("mona-sans-latin-wght-normal.woff2")}") format("woff2"); unicode-range: U+0000-00FF,U+0131,U+0152-0153,U+2000-206F,U+20AC; }
@font-face { font-family: "Mona Sans"; font-weight: 200 900; src: url("${fontUrl("mona-sans-latin-ext-wght-normal.woff2")}") format("woff2"); unicode-range: U+0100-02BA,U+20A0-20AB,U+20AD-20C0; }
:root { --page: ${c.page}; --surface: ${c.surface}; --rule: ${c.rule}; --text: ${c.text}; --muted: ${c.textMuted}; --accent: ${c.accent}; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { overflow-x: clip; }
body { background: var(--page); color: var(--text); font-family: "Mona Sans", sans-serif; font-weight: 400; -webkit-font-smoothing: antialiased; }
.frame { width: var(--w); height: var(--h); padding: 88px; display: flex; flex-direction: column; justify-content: space-between; }
.brand { display: flex; align-items: center; gap: 18px; }
.brand svg { width: 60px; height: 60px; }
.wordmark { font-weight: 720; font-size: 27px; letter-spacing: 0.06em; }
h1 { font-weight: 640; letter-spacing: -0.025em; line-height: 1.03; overflow-wrap: break-word; min-width: 0; }
.lede { color: var(--muted); line-height: 1.4; }
.offer { border: 1px solid var(--rule); background: var(--surface); border-radius: 22px; padding: 30px 36px; }
.offer .price { font-weight: 660; letter-spacing: -0.015em; }
.offer .notice { color: var(--muted); margin-top: 8px; }
.tagline { color: var(--muted); font-size: 22px; }
`;

function page(width: number, height: number, body: string): string {
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>${baseCss}</style></head>
<body style="--w:${width}px;--h:${height}px">${body}</body></html>`;
}

const brandRow = `<div class="brand">${logoSvg}<span class="wordmark">PRODUCT RADAR</span></div>`;

const cover = page(
  1080,
  1080,
  `<main class="frame">
    ${brandRow}
    <div>
      <h1 style="font-size:88px;max-width:880px">Étudiez un produit avant de le tester.</h1>
      <p class="lede" style="font-size:31px;margin-top:28px;max-width:820px">Tendances, concurrence et score expliqué, avec la source de chaque donnée.</p>
    </div>
    <div>
      <div class="offer"><p class="price" style="font-size:46px">${OFFER_HEADLINE}</p><p class="notice" style="font-size:25px">${OFFER_PAYMENT_NOTICE}</p></div>
      <p class="tagline" style="margin-top:26px">${PRODUCT_TAGLINE}</p>
    </div>
  </main>`,
);

const check = `<svg viewBox="0 0 24 24" width="28" height="28" style="flex:none" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="none" stroke="${c.rule}" stroke-width="1.5"/><path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="${c.accent}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const features = page(
  1080,
  1080,
  `<main class="frame">
    ${brandRow}
    <div>
      <h1 style="font-size:62px;max-width:860px">Ce que contient l’accès Premium</h1>
      <ul style="list-style:none;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:26px 40px;margin-top:52px">
        ${FEATURES.map((f) => `<li style="display:flex;gap:14px;align-items:flex-start;font-size:27px;font-weight:560;line-height:1.25">${check}<span>${f.title}</span></li>`).join("")}
      </ul>
    </div>
    <div class="offer"><p class="price" style="font-size:38px">${OFFER_HEADLINE}</p><p class="notice" style="font-size:23px">${OFFER_PAYMENT_NOTICE}</p></div>
  </main>`,
);

const steps = page(
  1080,
  1080,
  `<main class="frame">
    ${brandRow}
    <div>
      <h1 style="font-size:62px">Comment ça marche</h1>
      <ol style="list-style:none;margin-top:44px;display:grid;gap:26px">
        ${HOW_IT_WORKS.map(
          (s, i) => `<li style="display:grid;grid-template-columns:64px minmax(0,1fr);gap:22px;align-items:start;border-top:1px solid ${c.rule};padding-top:22px">
            <span style="font-size:40px;font-weight:640;color:${c.accent};font-variant-numeric:tabular-nums">${i + 1}</span>
            <span><strong style="display:block;font-size:29px;font-weight:620">${s.title}</strong><span class="lede" style="display:block;font-size:22px;margin-top:6px">${s.description}</span></span>
          </li>`,
        ).join("")}
      </ol>
    </div>
    <p class="tagline">${OFFER_PAYMENT_NOTICE}</p>
  </main>`,
);

const og = page(
  1200,
  630,
  `<main class="frame" style="padding:64px 72px">
    ${brandRow}
    <h1 style="font-size:70px;max-width:980px">Étudiez un produit avant de le tester.</h1>
    <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:32px">
      <div><p class="price" style="font-size:36px;font-weight:660">${OFFER_HEADLINE}</p><p class="lede" style="font-size:22px;margin-top:6px">${OFFER_PAYMENT_NOTICE}</p></div>
      <p class="tagline" style="font-size:20px">${PRODUCT_TAGLINE}</p>
    </div>
  </main>`,
);

async function main() {
  const browser = await chromium.launch();
  // Gallery images are drawn on a 1080 grid and exported at 2x (2160 px) so
  // they stay sharp on high-density screens. The social preview keeps the
  // standard 1200 x 630 pixel size expected by link unfurlers.
  const jobs: [string, string, number, number, number][] = [
    ["cover.png", cover, 1080, 1080, 2],
    ["features.png", features, 1080, 1080, 2],
    ["steps.png", steps, 1080, 1080, 2],
    ["og-1200x630.png", og, 1200, 630, 1],
  ];
  for (const [file, html, width, height, scale] of jobs) {
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale });
    const tab = await context.newPage();
    await tab.setContent(html, { waitUntil: "load" });
    await tab.evaluate(() => document.fonts.ready);
    const fontOk = await tab.evaluate(() => document.fonts.check('700 20px "Mona Sans"'));
    if (!fontOk) throw new Error(`Font failed to load for ${file}`);
    await tab.screenshot({ path: join(outDir, file), fullPage: false });
    await context.close();
    console.log(`rendered public/brand/${file}`);
  }
  await browser.close();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

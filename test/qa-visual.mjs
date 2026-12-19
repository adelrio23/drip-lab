import http from 'node:http';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdirSync, copyFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('/workspace/tunnel-game/node_modules/playwright');

const ROOT = resolve(new URL('..', import.meta.url).pathname);
const SRC = join(ROOT, 'src');
const SHOTS = join(ROOT, 'qa-screenshots');
const ICON_DEST = join(ROOT, 'ios-app/ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png');
mkdirSync(SHOTS, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const full = join(SRC, rel);
  if (!existsSync(full)) {
    res.writeHead(404);
    res.end('Not Found');
    return;
  }
  res.writeHead(200, { 'Content-Type': MIME[extname(full)] || 'application/octet-stream' });
  res.end(readFileSync(full));
});

await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const baseUrl = 'http://127.0.0.1:' + port + '/';

const browser = await chromium.launch({
  executablePath: existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined,
  headless: true,
  args: ['--no-sandbox', '--disable-gpu-sandbox'],
});

const errors = [];
const failedRequests = [];

async function renderAppIcon() {
  const page = await browser.newPage({ viewport: { width: 1024, height: 1024 }, deviceScaleFactor: 1 });
  await page.setContent(`<!DOCTYPE html>
  <html><body style="margin:0;padding:0;overflow:hidden;background:#070B1A;">
  <canvas id="c" width="1024" height="1024"></canvas>
  <script>
    const c = document.getElementById('c');
    const ctx = c.getContext('2d');
    const TAU = Math.PI * 2;

    // Full-bleed rich twilight obsidian-indigo alchemy backdrop
    const bg = ctx.createRadialGradient(512, 410, 40, 512, 512, 740);
    bg.addColorStop(0, '#27398C');
    bg.addColorStop(0.5, '#111948');
    bg.addColorStop(1, '#060918');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1024, 1024);

    // Warm golden & cyan atmospheric blooms
    const g1 = ctx.createRadialGradient(220, 240, 20, 220, 240, 540);
    g1.addColorStop(0, 'rgba(23, 214, 245, 0.36)');
    g1.addColorStop(1, 'rgba(23, 214, 245, 0)');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, 1024, 1024);

    const g2 = ctx.createRadialGradient(800, 780, 20, 800, 780, 560);
    g2.addColorStop(0, 'rgba(255, 184, 34, 0.34)');
    g2.addColorStop(1, 'rgba(255, 184, 34, 0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, 1024, 1024);

    // Subtle arcane ring behind emblem
    ctx.save();
    ctx.strokeStyle = 'rgba(140, 251, 255, 0.24)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(512, 520, 390, 0, TAU);
    ctx.stroke();
    ctx.restore();

    // Glowing golden-cyan Catalyst Ring orbiting the hero flask
    ctx.save();
    ctx.translate(512, 540);
    ctx.rotate(-0.22);
    ctx.shadowColor = '#17D6F5';
    ctx.shadowBlur = 46;
    ctx.strokeStyle = '#FFF3B0';
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.ellipse(0, 0, 360, 118, 0, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = '#52F2FF';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.ellipse(0, 0, 395, 136, 0.08, 0, TAU);
    ctx.stroke();
    ctx.restore();

    // Hero 3D Borosilicate Alchemical Flask (centered, bold silhouette)
    ctx.save();
    ctx.translate(512, 525);
    ctx.rotate(-0.14);

    const w = 270, h = 620, r = 135;
    function flaskPath() {
      ctx.beginPath();
      ctx.moveTo(-w/2, -h/2 + 65);
      ctx.lineTo(-w/2, h/2 - r);
      ctx.arc(0, h/2 - r, r, Math.PI, 0, true);
      ctx.lineTo(w/2, -h/2 + 65);
      ctx.closePath();
    }

    flaskPath();
    const gb = ctx.createLinearGradient(-w/2, 0, w/2, 0);
    gb.addColorStop(0, 'rgba(160, 230, 255, 0.34)');
    gb.addColorStop(0.5, 'rgba(16, 26, 68, 0.62)');
    gb.addColorStop(1, 'rgba(140, 220, 255, 0.32)');
    ctx.fillStyle = gb;
    ctx.fill();

    ctx.save();
    flaskPath();
    ctx.clip();

    // 3 luminous layered potions inside hero flask
    const bands = [
      { y: 120, hh: 220, c1: '#FF98AE', c2: '#FF3B6B', c3: '#9E0B39' },
      { y: -35, hh: 165, c1: '#FFF099', c2: '#FFB822', c3: '#B56205' },
      { y: -175, hh: 150, c1: '#9CFFFF', c2: '#17D6F5', c3: '#0973A8' },
    ];
    for (const b of bands) {
      const lg = ctx.createLinearGradient(-w/2, b.y, w/2, b.y + b.hh);
      lg.addColorStop(0, b.c1);
      lg.addColorStop(0.45, b.c2);
      lg.addColorStop(1, b.c3);
      ctx.fillStyle = lg;
      ctx.fillRect(-w/2 - 10, b.y, w + 20, b.hh + 8);
    }

    // Glowing meniscus ellipse at top of liquid
    ctx.fillStyle = '#B8FFFF';
    ctx.beginPath();
    ctx.ellipse(0, -175, w * 0.49, 26, 0, 0, TAU);
    ctx.fill();

    // Crisp bubbles
    for (const [bx, by, br] of [[-42, -90, 14], [38, 25, 18], [-22, 160, 22], [46, -120, 10]]) {
      ctx.fillStyle = 'rgba(255,255,255,0.58)';
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, TAU);
      ctx.fill();
    }

    // Strong vertical glass specular reflection
    const sp = ctx.createLinearGradient(-w/2, 0, -w/2 + 95, 0);
    sp.addColorStop(0, 'rgba(255,255,255,0.08)');
    sp.addColorStop(0.4, 'rgba(255,255,255,0.52)');
    sp.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sp;
    ctx.fillRect(-w/2 + 12, -h/2, 95, h);
    ctx.restore();

    // Outer crisp glass stroke
    flaskPath();
    ctx.strokeStyle = 'rgba(216, 248, 255, 0.88)';
    ctx.lineWidth = 14;
    ctx.stroke();

    // Flared glass lip collar
    const lipG = ctx.createLinearGradient(-165, -h/2 + 30, 165, -h/2 + 84);
    lipG.addColorStop(0, '#FFFFFF');
    lipG.addColorStop(0.5, '#72C2F0');
    lipG.addColorStop(1, '#CCF6FF');
    ctx.fillStyle = lipG;
    ctx.beginPath();
    ctx.roundRect(-165, -h/2 + 32, 330, 52, 26);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 5;
    ctx.stroke();

    // Luminous floating golden alchemical star above mouth
    ctx.shadowColor = '#FFE07D';
    ctx.shadowBlur = 32;
    ctx.fillStyle = '#FFF7C8';
    ctx.beginPath();
    ctx.moveTo(0, -h/2 - 96);
    ctx.lineTo(24, -h/2 - 36);
    ctx.lineTo(84, -h/2 - 12);
    ctx.lineTo(24, -h/2 + 12);
    ctx.lineTo(0, -h/2 + 72);
    ctx.lineTo(-24, -h/2 + 12);
    ctx.lineTo(-84, -h/2 - 12);
    ctx.lineTo(-24, -h/2 - 36);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  </script></body></html>`);
  const iconOut = join(SHOTS, 'app-icon-1024.png');
  await page.screenshot({ path: iconOut });
  if (existsSync(resolve(ICON_DEST, '..'))) {
    copyFileSync(iconOut, ICON_DEST);
  }
  await page.close();
  console.log('Rendered 1024x1024 App Icon ->', iconOut);
}

async function waitPourDone(page) {
  await page.waitForFunction(() => !window.__DRIP_LAB__.getState().pouring, { timeout: 6000 });
  await page.waitForTimeout(80);
}

async function tapVial(page, idx) {
  const rects = await page.evaluate(() => window.__DRIP_LAB__.getVialRects());
  const r = rects[idx];
  assert.ok(r, 'Vial rect ' + idx + ' must exist');
  await page.mouse.click(r.cx, r.cy);
}

async function runDeviceSuite(label, width, height, scale) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: scale,
    hasTouch: true,
    isMobile: label === 'iphone',
  });
  const page = await context.newPage();
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(label + ' console.error: ' + msg.text());
  });
  page.on('pageerror', (err) => errors.push(label + ' pageerror: ' + err.message));
  page.on('response', (res) => {
    if (res.status() >= 400) failedRequests.push(label + ' HTTP ' + res.status() + ' ' + res.url());
  });

  // Cold start: clear localStorage cleanly
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(350);

  // 1. Home screen
  await page.screenshot({ path: join(SHOTS, label + '-01-home.png') });

  // 2. Tap PLAY LEVEL 1 -> verify guided onboarding active
  await page.click('#play-btn');
  await page.waitForTimeout(350);
  const st1 = await page.evaluate(() => window.__DRIP_LAB__.getState());
  assert.equal(st1.levelNum, 1, label + ' should load Level 1');
  assert.equal(st1.guidedActive, true, label + ' Level 1 guided onboarding should be active on cold start');
  await page.screenshot({ path: join(SHOTS, label + '-02-lvl1-guided.png') });

  // 3. Test invalid tap feedback (tap empty vial #3 first)
  await tapVial(page, 3);
  await page.waitForTimeout(180);
  const toastText = await page.textContent('#toast');
  assert.ok(toastText && toastText.length > 5, label + ' invalid tap must show helpful toast feedback');

  // 4. Cold-Start Tap-to-Win Level 1 using real canvas taps!
  let safety = 0;
  while (safety < 30) {
    safety++;
    const winOpen = await page.evaluate(() => document.getElementById('win-modal').classList.contains('open'));
    if (winOpen) break;
    const hint = await page.evaluate(() => window.__DRIP_LAB__.getHint());
    if (!hint) break;
    await tapVial(page, hint[0]);
    await page.waitForTimeout(70);
    await tapVial(page, hint[1]);
    await waitPourDone(page);
    await page.waitForTimeout(120);
  }
  await page.waitForSelector('#win-modal.open', { timeout: 5000 });
  await page.waitForTimeout(260);
  await page.screenshot({ path: join(SHOTS, label + '-03-win.png') });

  const stWin = await page.evaluate(() => window.__DRIP_LAB__.getState());
  assert.ok(stWin.economy.coins > 150, label + ' winning Level 1 should award coins');
  assert.equal(stWin.progress.unlockedLevel, 2, label + ' winning Level 1 should unlock Level 2');

  // 5. Tap NEXT LEVEL -> verify Level 2 (Catalyst Spark) loads
  await page.click('#win-next-btn');
  await page.waitForTimeout(350);
  const st2 = await page.evaluate(() => window.__DRIP_LAB__.getState());
  assert.equal(st2.levelNum, 2, label + ' should advance to Level 2');
  const hasCat = st2.vials.some((v) => v.catalystActive);
  const hasSealed = st2.vials.some((v) => v.sealed);
  assert.equal(hasCat, true, label + ' Level 2 must have an active Catalyst Ring vial');
  assert.equal(hasSealed, true, label + ' Level 2 must have a Sealed Mystery Flask');
  await page.screenshot({ path: join(SHOTS, label + '-04-catalyst-lvl2.png') });

  // Trigger the Catalyst Ring pour on Level 2 (Vial 0 top Ruby -> Vial 1 Catalyst Ring Ruby!)
  await tapVial(page, 0);
  await page.waitForTimeout(80);
  await tapVial(page, 1);
  await waitPourDone(page);
  await page.waitForTimeout(200);
  const st2After = await page.evaluate(() => window.__DRIP_LAB__.getState());
  assert.equal(st2After.vials.some((v) => v.sealed), false, label + ' Catalyst pour must uncork the Sealed Mystery Flask');

  // 6. Open Shop modal, verify all 5 IAPs + Restore Purchases, test persistence across reload
  await page.click('#game-coins-btn');
  await page.waitForSelector('#shop-modal.open', { timeout: 3000 });
  await page.waitForTimeout(250);
  const shopCards = await page.locator('#shop-list .shop-item').count();
  assert.equal(shopCards, 6, label + ' Shop must render 1 Free Bonus + 5 StoreKit 2 IAP cards');
  await page.screenshot({ path: join(SHOTS, label + '-05-shop.png') });
  await page.click('#shop-close-btn');
  await page.waitForTimeout(160);

  // 7. Verify persistence across page reload
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(250);
  const stReload = await page.evaluate(() => window.__DRIP_LAB__.getState());
  assert.equal(stReload.progress.unlockedLevel, 2, label + ' Level 2 unlock must persist across reload');

  // 8. Daily Alchemy screenshot
  await page.click('#daily-btn');
  await page.waitForTimeout(350);
  await page.screenshot({ path: join(SHOTS, label + '-06-daily.png') });

  await context.close();
  console.log('PASS device suite:', label, '(' + (width * scale) + 'x' + (height * scale) + ')');
}

try {
  await renderAppIcon();
  await runDeviceSuite('iphone', 440, 956, 3);  // 1320x2868 (6.9" iPhone)
  await runDeviceSuite('ipad', 1032, 1376, 2);  // 2064x2752 (13" iPad)

  assert.equal(errors.length, 0, 'Zero console/page errors required: ' + errors.join(' | '));
  assert.equal(failedRequests.length, 0, 'Zero failed requests required: ' + failedRequests.join(' | '));
  console.log('ALL PLAYWRIGHT QA CHECKS PASSED: 0 console errors, 0 failed requests, cold-start tap-to-win verified on iPhone 6.9" & iPad 13"!');
} finally {
  await browser.close();
  server.close();
}

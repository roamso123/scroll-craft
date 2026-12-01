/* Record an animation page to a PNG frame sequence.
 *
 *   node tools/record.mjs [outDir]
 *   PAGE=crt.html node tools/record.mjs out/frames-crt
 *
 * Frames are stepped through window.__seek rather than captured in real time,
 * so the output is frame-exact and does not depend on how fast the headless
 * browser happens to run.
 *
 * index.html is a single canvas, so its backing store is read directly at the
 * full 1920x1080 regardless of the CSS size the element is laid out at.
 * crt.html is a stack of layers over a photograph, so it is screenshotted as
 * a composited element instead.
 */
import { chromium } from 'playwright-core';
import { chromePath } from './browser.mjs';
import fs from 'node:fs';
import path from 'node:path';

const PAGE = process.env.PAGE || 'index.html';
const FPS = Number(process.env.FPS || 30);
const OUT = process.argv[2] || path.resolve('out/frames');
const COMPOSITED = PAGE !== 'index.html';

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const b = await chromium.launch({ executablePath: chromePath() });
const p = await b.newPage({
  viewport: { width: 1920, height: 1080 },
  deviceScaleFactor: 1
});
const errs = [];
p.on('pageerror', e => errs.push(e.message));

await p.goto('file://' + path.resolve(PAGE), { waitUntil: 'load' });
await p.waitForFunction(() => typeof window.__seek === 'function');
await p.evaluate(() => document.fonts.ready);
// the HUD is a viewer control, not part of the frame
await p.addStyleTag({ content: '#hud{display:none!important}' });

const dur = await p.evaluate(() => window.__duration);
const total = Math.round(dur * FPS);
console.log(`recording ${PAGE} -> ${total} frames @ ${FPS}fps (${dur}s)`);

const target = COMPOSITED ? p.locator('#stage') : null;

for (let i = 0; i < total; i++) {
  const t = i / FPS;
  await p.evaluate(tt => window.__seek(tt), t);
  const file = path.join(OUT, String(i).padStart(5, '0') + '.png');
  if (COMPOSITED) {
    await target.screenshot({ path: file });
  } else {
    const data = await p.evaluate(() => document.getElementById('c').toDataURL('image/png'));
    fs.writeFileSync(file, Buffer.from(data.split(',')[1], 'base64'));
  }
  if (i % 60 === 0) process.stderr.write(`  ${i}/${total}\n`);
}

console.log('errors:', errs.length ? errs : 'none');
await b.close();

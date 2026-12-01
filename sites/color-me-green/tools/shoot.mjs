import { chromium } from 'playwright-core';
import { chromePath } from './browser.mjs';
import fs from 'node:fs';
import path from 'node:path';
const PAGE = process.env.PAGE || 'index.html';
const OUT = process.argv[2] || '/tmp/claude-0/-home-user-scroll-craft/e28d8229-fa7a-5cc5-b831-44d7fab161fb/scratchpad/frames';
const TIMES = (process.argv[3] || '0.3,1.0,3.6,8.0,9.0,11.6').split(',').map(Number);
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: chromePath() });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto('file://' + path.resolve(PAGE), { waitUntil: 'load' });
await p.waitForFunction(() => typeof window.__seek === 'function');
await p.evaluate(() => document.fonts.ready);
await p.addStyleTag({ content: '#hud{display:none!important}' });
const composited = PAGE !== 'index.html';
for (const t of TIMES) {
  await p.evaluate(tt => window.__seek(tt), t);
  const f = `${OUT}/t${t.toFixed(2).replace('.','_')}.png`;
  if (composited) await p.locator('#stage').screenshot({ path: f });
  else { const d = await p.evaluate(() => document.getElementById('c').toDataURL('image/png'));
         fs.writeFileSync(f, Buffer.from(d.split(',')[1], 'base64')); }
}
console.log('errors:', errs.length ? errs : 'none');
await b.close();

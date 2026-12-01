/* Resolve Chromium wherever this container put it. The path carries a build
   number that changes between container images, so hardcoding it breaks on
   the next rebuild. */
import fs from 'node:fs';
import path from 'node:path';
const ROOT = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/pw-browsers';
export function chromePath() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const dirs = fs.readdirSync(ROOT).filter(d => d.startsWith('chromium-')).sort().reverse();
  for (const d of dirs) {
    for (const sub of ['chrome-linux64/chrome', 'chrome-linux/chrome']) {
      const p = path.join(ROOT, d, sub);
      if (fs.existsSync(p)) return p;
    }
  }
  throw new Error(`no chromium found under ${ROOT}`);
}

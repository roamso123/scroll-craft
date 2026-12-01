/* Find the monitor's screen quad in a generated plate.
   The plate is rendered with a flat magenta screen precisely so it can be
   keyed: magenta appears nowhere else in a dark room, so a simple colour test
   isolates it, and the extremes of x+y / x-y give the four corners of a
   convex quad regardless of how the monitor is angled. */
import sharp from 'sharp';
import fs from 'node:fs';

const src = process.argv[2];
const { data, info } = await sharp(src).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: W, height: H } = info;

let n = 0, best = { tl: null, tr: null, bl: null, br: null };
let sTL = Infinity, sBR = -Infinity, dTR = -Infinity, dBL = Infinity;

for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 3, r = data[o], g = data[o + 1], b = data[o + 2];
    // magenta: red and blue both strong, green clearly suppressed
    if (r > 110 && b > 110 && g < r * 0.62 && g < b * 0.75) {
      n++;
      const s = x + y, d = x - y;
      if (s < sTL) { sTL = s; best.tl = [x, y]; }
      if (s > sBR) { sBR = s; best.br = [x, y]; }
      if (d > dTR) { dTR = d; best.tr = [x, y]; }
      if (d < dBL) { dBL = d; best.bl = [x, y]; }
    }
  }
}

const pct = (n / (W * H)) * 100;
const out = { src, width: W, height: H, pixels: n, coverage: +pct.toFixed(2), corners: best };
console.log(JSON.stringify(out, null, 1));
if (pct < 2) console.warn('WARNING: screen key found almost nothing - check the plate');
fs.writeFileSync(src.replace(/\.png$/, '-quad.json'), JSON.stringify(out, null, 1));

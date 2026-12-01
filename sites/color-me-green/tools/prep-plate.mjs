/* Split a generated CRT plate into a neutral base and a screen light map.
 *
 *   node tools/prep-plate.mjs out/gen/crt-a.png
 *
 * The plate was generated with a flat magenta screen. Magenta appears nowhere
 * else in a dark room, so the magenta excess at each pixel is a direct
 * measurement of how much screen light landed on that surface: strong on the
 * bezel and the desk in front, weak on the back wall, zero in shadow.
 *
 * So instead of masking the magenta away and lighting the room with a guess,
 * split the plate in two:
 *
 *   crt-base.png   the room with the screen light subtracted out - what the
 *                  scene looks like with the monitor off
 *   crt-light.png  greyscale, the screen's own contribution
 *
 * crt.html then tints the light map with whatever colour the screen is
 * emitting at time t and screens it back over the base, so the room actually
 * turns green when the screen does, following the real falloff in the
 * photograph rather than a radial gradient pasted on top.
 */
import sharp from 'sharp';
import path from 'node:path';
import fs from 'node:fs';

const src = process.argv[2] || 'out/gen/crt-a.png';
const dir = path.dirname(src);

const { data, info } = await sharp(src).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: W, height: H } = info;
const n = W * H;

const base = Buffer.alloc(n * 3);
const light = Buffer.alloc(n);

let maxM = 0;
const m = new Uint8Array(n);

for (let i = 0; i < n; i++) {
  const o = i * 3;
  const r = data[o], g = data[o + 1], b = data[o + 2];
  // magenta excess: how far red and blue sit above green
  const ex = Math.max(0, Math.min(r, b) - g);
  m[i] = ex;
  if (ex > maxM) maxM = ex;
}

for (let i = 0; i < n; i++) {
  const o = i * 3;
  const r = data[o], g = data[o + 1], b = data[o + 2];
  const ex = m[i];
  // subtract the magenta cast, leaving the surface lit neutrally
  base[o]     = Math.max(0, r - ex);
  base[o + 1] = g;
  base[o + 2] = Math.max(0, b - ex);
  light[i]    = Math.round((ex / (maxM || 1)) * 255);
}

await sharp(base, { raw: { width: W, height: H, channels: 3 } })
  .png({ compressionLevel: 9 }).toFile(path.join(dir, 'crt-base.png'));
await sharp(light, { raw: { width: W, height: H, channels: 1 } })
  .png({ compressionLevel: 9 }).toFile(path.join(dir, 'crt-light.png'));

// how much of the frame the screen actually lit, as a sanity check
let lit = 0;
for (let i = 0; i < n; i++) if (light[i] > 24) lit++;
console.log(`plate ${W}x${H}  peak magenta ${maxM}/255  screen light touches ${((lit / n) * 100).toFixed(1)}% of frame`);
console.log('wrote', path.join(dir, 'crt-base.png'), 'and', path.join(dir, 'crt-light.png'));
if (maxM < 60) console.warn('WARNING: weak magenta - the plate may not have rendered a flat magenta screen');

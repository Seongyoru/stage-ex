#!/usr/bin/env node
// Grade generated albedo maps to the palette colour of the material they are bound to
// (CPU only: Pillow + numpy). A generated texture replaces the material colour (see
// applyTextureManifest in src/core/materials.js), so its mean has to BE the palette colour
// of research/00-consolidated.md section 9.2; the image generator only gets it roughly right
// (the navy seat fabric came out 2.7 times too dark, the stand concrete 1.7 times too light).
//
// Each channel is scaled in linear light until the mean of the map is the palette colour,
// which keeps the weave / pores / mottling at the same relative contrast. The generated
// <set>_albedo.webp is left as it is; the result is written beside it as
// <set>_graded_albedo.webp, and that is the file public/textures/manifest.json points to.
// Run it again after regenerating one of these sets with run-textures.mjs.
//
// The three seat fabrics get FABRIC_SHEEN (src/core/materials.js) on top of the palette colour, the
// same on every channel: the unsaturated light a woven fabric scatters at its surface, which the
// hemisphere house light cannot produce. Their mean is therefore palette + sheen in linear light.
//
//   node tools/gen/grade-textures.mjs                    # all sets below
//   node tools/gen/grade-textures.mjs seat_fabric_navy   # only these
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FABRIC_SHEEN } from '../../src/core/materials.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const dir = resolve(root, 'public/textures');

// set → palette colour (research/00-consolidated.md 9.2) of the material that shows it
const FABRICS = ['seat_fabric_navy', 'seat_fabric_vermilion', 'fabric_waffle_midnight'];
const GRADES = {
  seat_fabric_navy: '#2F4A78', // standard seat fabric (Lux)
  seat_fabric_vermilion: '#D8391F', // balcony seat fabric (Cadenza)
  fabric_waffle_midnight: '#2B3F6B', // VIP box seat fabric
  stage_deck_grey: '#55565A', // basic stage deck
  concrete_stand: '#8E8E8C', // stand terraces
  concrete_floor_sealed: '#8F8A80', // arena floor
  concrete_painted_cream: '#D8D2C4', // stand parapets and fascias
};

const GRADE = `
import sys
import numpy as np
from PIL import Image
src, dst, target, sheen = sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4])
lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
enc = lambda l: np.where(l <= 0.0031308, 12.92 * l, 1.055 * np.power(np.clip(l, 0, None), 1 / 2.4) - 0.055)
hx = lambda v: '#%02x%02x%02x' % tuple(int(round(float(x) * 255)) for x in enc(v))
a = lin(np.asarray(Image.open(src).convert('RGB')).astype(float) / 255)
want = lin(np.array([int(target[i:i + 2], 16) for i in (1, 3, 5)]) / 255)
before = a.reshape(-1, 3).mean(axis=0)
gain = want / before
for _ in range(6):  # bright threads may clip: correct the gain until the clipped mean fits
    gain = gain * (want + sheen) / np.clip(a * gain + sheen, 0, 1).reshape(-1, 3).mean(axis=0)
out = np.clip(a * gain + sheen, 0, 1)
Image.fromarray((enc(out) * 255 + 0.5).astype(np.uint8)).save(dst, 'WEBP', quality=86, method=6)
after = lin(np.asarray(Image.open(dst).convert('RGB')).astype(float) / 255).reshape(-1, 3).mean(axis=0)
print('%s -> %s (palette %s%s, gain %s)' % (hx(before), hx(after), target, ' + sheen %.3f' % sheen if sheen else '', ' '.join('%.2f' % g for g in gain)))
`;

const names = process.argv.slice(2).filter((a) => !a.startsWith('--'));
let failed = false;
for (const [name, colour] of Object.entries(GRADES)) {
  if (names.length && !names.includes(name)) continue;
  const r = spawnSync('python', ['-I', '-c', GRADE, resolve(dir, `${name}_albedo.webp`), resolve(dir, `${name}_graded_albedo.webp`), colour, String(FABRICS.includes(name) ? FABRIC_SHEEN : 0)], { encoding: 'utf8' });
  if (r.status !== 0) {
    failed = true;
    console.log(`${name}: failed: ${(r.stderr || '').trim().slice(-300)}`);
  } else console.log(`${name}: ${(r.stdout || '').trim()}`);
}
process.exit(failed ? 1 : 0);

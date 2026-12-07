// Surfaces of Arena Street that have no generated texture set: small procedural textures
// rasterised into DataTextures (they also build in Node), and one canvas atlas for the
// lettering of the doors and signs plus the mural placeholder (browser only: without a DOM
// the quads keep their plain material).
//
// The lettering is what is painted on the real doors and sign boards (visitor photos 2023-25):
// names of facilities only, no figures.
import * as THREE from 'three';

const hash = (i, j = 0) => {
  let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ 0x5bf03635;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
/** Smooth value noise in [0, 1] that repeats every `period` cells. */
function noise(x, y, period) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const w = (a) => ((a % period) + period) % period;
  const s = (t) => t * t * (3 - 2 * t);
  const a = hash(w(xi), w(yi));
  const b = hash(w(xi + 1), w(yi));
  const c = hash(w(xi), w(yi + 1));
  const d = hash(w(xi + 1), w(yi + 1));
  return a + (b - a) * s(fx) + (c - a) * s(fy) + (a - b - c + d) * s(fx) * s(fy);
}

/** RGBA DataTexture from a pixel function (x, y) → [r, g, b, a?] (0-255); one repeat = tileU × tileV metres. */
function dataTexture(w, h, px, tileU, tileV) {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const c = px(x, y);
      const i = (y * w + x) * 4;
      data[i] = c[0];
      data[i + 1] = c[1];
      data[i + 2] = c[2];
      data[i + 3] = c.length > 3 ? c[3] : 255;
    }
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.repeat.set(1 / tileU, 1 / tileV);
  t.needsUpdate = true;
  return t;
}
const grey = (v, a = 255) => {
  const c = Math.max(0, Math.min(255, Math.round(v)));
  return [c, c, c, a];
};

/**
 * Concrete pavers in stretcher bond: courses of `course` metres across U, units of `unit`
 * metres along V, every other course shifted by half a unit. Tones only (the material colour
 * gives the hue), so the same picture serves the light paving and the darker band.
 */
export function paverTexture(course = 0.15, unit = 0.3) {
  const N = 512;
  const nc = 16; // courses per repeat
  const nu = 8; // units per repeat
  const cw = N / nc;
  const uw = N / nu;
  return dataTexture(
    N,
    N,
    (x, y) => {
      const c = Math.floor(x / cw);
      const yy = (y + (c % 2 ? uw / 2 : 0)) % N;
      const u = Math.floor(yy / uw);
      const fx = x - c * cw;
      const fy = yy - u * uw;
      const tone = 226 + (hash(c, u) - 0.5) * 30 + (hash(x * 7 + 3, y * 13 + 1) - 0.5) * 10;
      return grey(fx < 1 || fy < 1 ? tone * 0.74 : tone);
    },
    nc * course,
    nu * unit,
  );
}

/** Narrow vertical metal panels: `module` metres wide, slightly different tones, dark joints. */
export function wallPanelTexture(module = 0.6) {
  const N = 512;
  const n = 8;
  const pw = N / n;
  return dataTexture(
    N,
    4,
    (x) => {
      const p = Math.floor(x / pw);
      const fx = x - p * pw;
      return grey(fx < 1.5 ? 150 : 236 + (hash(p, 11) - 0.5) * 16);
    },
    n * module,
    1,
  );
}

/** Fair-faced concrete plinth: one formwork panel per repeat with its joint and two rows of tie holes. */
export function plinthTexture(panel = 1.8, height = 0.65) {
  const W = 512;
  const H = 184;
  const ppm = W / panel;
  const holes = [];
  for (const u of [0.3, 0.9, 1.5]) for (const v of [0.17, 0.47]) holes.push([u * ppm, (v / height) * H]);
  const r = 0.014 * ppm;
  return dataTexture(
    W,
    H,
    (x, y) => {
      let tone = 222 + (noise(x / 40, y / 40, 12) - 0.5) * 22 + (noise(x / 9, y / 9, 56) - 0.5) * 10;
      if (x < 2) tone *= 0.78;
      for (const [hx, hy] of holes) {
        const d = Math.hypot(x - hx, y - hy);
        if (d < r + 1) tone *= d < r ? 0.5 : 0.8;
      }
      return grey(tone);
    },
    panel,
    height,
  );
}

/** White soffit boards with thin joints: `len` metres along the walk, `wid` across. */
export function soffitTexture(len = 2.5, wid = 1.25) {
  return dataTexture(256, 128, (x, y) => grey(x < 1 || y < 1 ? 176 : 246 + (hash(Math.floor(x / 256), Math.floor(y / 128)) - 0.5) * 4), len, wid);
}

/** Lower part of the screen: fine vertical bars with thin rails, as coverage in the alpha channel. */
export function screenGridTexture(color, barPitch = 0.1, railPitch = 0.22) {
  const c = new THREE.Color(color).convertLinearToSRGB();
  const rgb = [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)];
  return dataTexture(
    32,
    64,
    (x, y) => {
      const bar = x >= 13 && x < 18;
      const rail = y >= 29 && y < 34;
      return [...rgb, bar || rail ? 255 : 0];
    },
    barPitch,
    railPitch,
  );
}

/** Horizontal slats (roller shutter, door louvres): light on the upper edge, a shadow line below. */
export function slatTexture(pitch = 0.09) {
  return dataTexture(
    4,
    32,
    (x, y) => {
      const f = y / 32;
      return grey(f < 0.12 ? 120 : 190 + f * 60);
    },
    1,
    pitch,
  );
}

// ---------------------------------------------------------------------------------------
// lettering atlas (canvas): white on transparent for door lettering, white on black for boards
const ATLAS_W = 2048;
const ATLAS_H = 1024;
const PX_PER_M = 400;
const FONT = 'Bahnschrift, "DIN Alternate", "DIN Condensed", "Roboto Condensed", "Arial Narrow", Arial, sans-serif';
const FONT_JA = '"Yu Gothic UI", "Yu Gothic", Meiryo, "Hiragino Sans", "Noto Sans JP", sans-serif';
const WHITE = '#F4F3EE';
const BOARD = '#141516';

const cells = new Map();
const cursor = { x: 4, y: 4, shelf: 0 };
/**
 * Atlas cell for artwork `key` (a name in ARTWORK) of w × h metres. Shelf packing in request
 * order (the list is short and known); the uv rectangle [u0, v0, u1, v1] is valid at once.
 */
export function signCell(key, w, h) {
  let c = cells.get(key);
  if (c) return c;
  const pw = Math.ceil(w * PX_PER_M);
  const ph = Math.ceil(h * PX_PER_M);
  if (cursor.x + pw + 4 > ATLAS_W) {
    cursor.x = 4;
    cursor.y += cursor.shelf + 8;
    cursor.shelf = 0;
  }
  c = { key, x: cursor.x, y: cursor.y, w: pw, h: ph, ok: cursor.y + ph + 4 <= ATLAS_H };
  if (!c.ok) console.warn('arena street: lettering atlas is full, dropped', key);
  cursor.x += pw + 8;
  cursor.shelf = Math.max(cursor.shelf, ph);
  c.uv = [c.x / ATLAS_W, 1 - (c.y + c.h) / ATLAS_H, (c.x + c.w) / ATLAS_W, 1 - c.y / ATLAS_H];
  cells.set(key, c);
  return c;
}

function text(ctx, s, x, y, px, { align = 'left', font = FONT, weight = 600, color = WHITE, max = undefined } = {}) {
  ctx.font = `${weight} ${px}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color;
  // max: the line is condensed to this width when the fallback font runs wider than the cell
  if (max) ctx.fillText(s, x, y, max);
  else ctx.fillText(s, x, y);
}
function arrow(ctx, cx, cy, size, dir) {
  // dir: 'left' | 'right' | 'up'
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(dir === 'left' ? Math.PI : dir === 'up' ? -Math.PI / 2 : 0);
  ctx.strokeStyle = WHITE;
  ctx.lineWidth = size * 0.14;
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';
  ctx.beginPath();
  ctx.moveTo(-size / 2, 0);
  ctx.lineTo(size / 2, 0);
  ctx.moveTo(size * 0.12, -size * 0.38);
  ctx.lineTo(size / 2, 0);
  ctx.lineTo(size * 0.12, size * 0.38);
  ctx.stroke();
  ctx.restore();
}
/** Small white pictograms in a box of side s with its top-left corner at (x, y). */
function picto(ctx, kind, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = WHITE;
  ctx.strokeStyle = WHITE;
  ctx.lineWidth = Math.max(2, s * 0.08);
  const person = (cx, skirt) => {
    ctx.beginPath();
    ctx.arc(cx, s * 0.14, s * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    if (skirt) {
      ctx.moveTo(cx - s * 0.1, s * 0.28);
      ctx.lineTo(cx + s * 0.1, s * 0.28);
      ctx.lineTo(cx + s * 0.2, s * 0.68);
      ctx.lineTo(cx - s * 0.2, s * 0.68);
    } else ctx.rect(cx - s * 0.13, s * 0.28, s * 0.26, s * 0.4);
    ctx.fill();
    ctx.fillRect(cx - s * 0.1, s * 0.66, s * 0.08, s * 0.32);
    ctx.fillRect(cx + s * 0.02, s * 0.66, s * 0.08, s * 0.32);
  };
  if (kind === 'locker') {
    // a bag in a frame with a key above it
    ctx.strokeRect(s * 0.14, s * 0.3, s * 0.72, s * 0.62);
    ctx.fillRect(s * 0.3, s * 0.52, s * 0.4, s * 0.28);
    ctx.strokeRect(s * 0.4, s * 0.43, s * 0.2, s * 0.1);
    ctx.beginPath();
    ctx.arc(s * 0.26, s * 0.12, s * 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(s * 0.3, s * 0.09, s * 0.34, s * 0.06);
    ctx.fillRect(s * 0.54, s * 0.12, s * 0.05, s * 0.09);
  } else if (kind === 'smoking') {
    ctx.fillRect(s * 0.08, s * 0.6, s * 0.62, s * 0.14);
    ctx.fillRect(s * 0.74, s * 0.6, s * 0.06, s * 0.14);
    ctx.fillRect(s * 0.84, s * 0.6, s * 0.06, s * 0.14);
    ctx.beginPath();
    ctx.moveTo(s * 0.8, s * 0.5);
    ctx.bezierCurveTo(s * 0.8, s * 0.34, s * 0.62, s * 0.38, s * 0.62, s * 0.22);
    ctx.stroke();
  } else if (kind === 'toilet') {
    person(s * 0.26, true);
    person(s * 0.74, false);
    ctx.fillRect(s * 0.49, s * 0.04, s * 0.02, s * 0.94);
  } else if (kind === 'ticket') {
    ctx.strokeRect(s * 0.08, s * 0.3, s * 0.84, s * 0.44);
    ctx.fillRect(s * 0.6, s * 0.3, s * 0.03, s * 0.44);
  }
  ctx.restore();
}

/** Board with an arrow and a list of facility names: rows = [[english, japanese, pictogram]]. */
function board(ctx, c, rows, dir) {
  ctx.fillStyle = BOARD;
  ctx.fillRect(c.x, c.y, c.w, c.h);
  const m = c.h * 0.11;
  arrow(ctx, c.x + m + c.h * 0.085, c.y + m + c.h * 0.07, c.h * 0.17, dir);
  const row = (c.h - m * 2 - c.h * 0.2) / rows.length;
  rows.forEach(([en, ja, pic], i) => {
    const y = c.y + m + c.h * 0.22 + row * i;
    const s = Math.min(row * 0.62, c.h * 0.16);
    picto(ctx, pic, c.x + m, y + row * 0.12, s);
    text(ctx, en, c.x + m + s * 1.35, y + row * 0.5, s * 0.82, { max: c.w - m * 2 - s * 1.35 });
    text(ctx, ja, c.x + m + s * 1.35, y + row * 0.5 + s * 0.52, s * 0.36, { font: FONT_JA, weight: 500 });
  });
}

const ARTWORK = {
  // door lettering: two lines running down the leaf, pictograms below (photo miho_05)
  lockerDoor(ctx, c) {
    ctx.save();
    ctx.translate(c.x + c.w / 2, c.y);
    ctx.rotate(Math.PI / 2);
    const px = c.w * 0.4;
    text(ctx, 'COIN', 0, -c.w * 0.06, px, { weight: 500 });
    text(ctx, 'LOCKERS', 0, c.w * 0.4, px, { weight: 500 });
    ctx.restore();
    picto(ctx, 'locker', c.x + c.w * 0.14, c.y + c.h - c.w * 0.8, c.w * 0.72);
  },
  toiletDoor(ctx, c) {
    ctx.save();
    ctx.translate(c.x + c.w / 2, c.y);
    ctx.rotate(Math.PI / 2);
    text(ctx, 'TOILET', 0, c.w * 0.3, c.w * 0.8, { weight: 500 });
    ctx.restore();
  },
  toiletSign(ctx, c) {
    ctx.fillStyle = BOARD;
    ctx.fillRect(c.x, c.y, c.w, c.h);
    picto(ctx, 'toilet', c.x + c.h * 0.14, c.y + c.h * 0.14, c.h * 0.72);
    text(ctx, 'Toilets', c.x + c.h * 1.05, c.y + c.h * 0.52, c.h * 0.3);
    text(ctx, 'トイレ', c.x + c.h * 1.05, c.y + c.h * 0.8, c.h * 0.17, { font: FONT_JA, weight: 500 });
  },
  smokingSign(ctx, c) {
    ctx.fillStyle = BOARD;
    ctx.fillRect(c.x, c.y, c.w, c.h);
    picto(ctx, 'smoking', c.x + c.h * 0.12, c.y + c.h * 0.14, c.h * 0.7);
    text(ctx, 'Smoking Room', c.x + c.h * 0.95, c.y + c.h * 0.5, c.h * 0.26, { max: c.w - c.h * 1.05 });
    text(ctx, '喫煙所', c.x + c.h * 0.95, c.y + c.h * 0.8, c.h * 0.17, { font: FONT_JA, weight: 500 });
  },
  ticketSign(ctx, c) {
    ctx.fillStyle = BOARD;
    ctx.fillRect(c.x, c.y, c.w, c.h);
    picto(ctx, 'ticket', c.x + c.h * 0.15, c.y + c.h * 0.14, c.h * 0.72);
    text(ctx, 'Ticket Counter', c.x + c.h * 1.1, c.y + c.h * 0.52, c.h * 0.34, { max: c.w - c.h * 1.2 });
    text(ctx, 'チケットカウンター', c.x + c.h * 1.1, c.y + c.h * 0.84, c.h * 0.19, { font: FONT_JA, weight: 500 });
  },
  boardEntranceLeft: (ctx, c) => board(ctx, c, [['Coin Lockers', 'コインロッカー', 'locker'], ['Ticket Counter', 'チケットカウンター', 'ticket']], 'left'),
  boardEntranceRight: (ctx, c) => board(ctx, c, [['Coin Lockers', 'コインロッカー', 'locker'], ['Ticket Counter', 'チケットカウンター', 'ticket']], 'right'),
  boardCornerRight: (ctx, c) => board(ctx, c, [['Toilets', 'トイレ', 'toilet'], ['Smoking Room', '喫煙所', 'smoking'], ['Coin Lockers', 'コインロッカー', 'locker']], 'right'),
  // wayfinding pier: arrow and three right-aligned lines high on the face (photo miho_03)
  pier(ctx, c) {
    const s = c.w * 0.12;
    arrow(ctx, c.x + c.w - s * 0.9, c.y + s * 0.8, s * 1.3, 'up');
    [['Coin Lockers', 'コインロッカー', 'locker'], ['Smoking Room', '喫煙所', 'smoking'], ['Toilets', 'トイレ', 'toilet']].forEach(([en, ja, pic], i) => {
      const y = c.y + s * 2.6 + i * s * 1.75;
      picto(ctx, pic, c.x + c.w - s * 1.5, y - s * 0.75, s);
      text(ctx, en, c.x + c.w - s * 1.9, y, s * 0.82, { align: 'right' });
      text(ctx, ja, c.x + c.w - s * 1.9, y + s * 0.5, s * 0.36, { align: 'right', font: FONT_JA, weight: 500 });
    });
  },
};

/** Paint every requested cell and attach the atlas to the lettering material (browser only). */
export function finishSignAtlas(m) {
  if (typeof document === 'undefined' || m.map) return;
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_W;
  canvas.height = ATLAS_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, ATLAS_W, ATLAS_H);
  for (const c of cells.values()) {
    if (!c.ok) continue;
    const draw = ARTWORK[c.key];
    if (!draw) continue;
    try {
      ctx.save();
      // nothing may run over into the neighbouring cell
      ctx.beginPath();
      ctx.rect(c.x, c.y, c.w, c.h);
      ctx.clip();
      draw(ctx, c);
      ctx.restore();
    } catch (e) {
      console.warn('arena street: could not draw', c.key, e);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.generateMipmaps = true;
  m.map = tex;
  m.emissiveMap = tex;
  m.emissive = new THREE.Color('#ffffff');
  m.emissiveIntensity = 0.3;
  m.alphaTest = 0.4;
  m.userData.canvasAtlas = true; // not a tileable surface: keep it out of the texture manifest
  m.needsUpdate = true;
}

/**
 * Placeholder for the mural at the South Entrance end: an abstract burst of coloured rays with
 * light spatter. It marks where the artwork hangs and how large it is; it is not a copy of it.
 */
export function muralTexture() {
  if (typeof document === 'undefined') return null;
  const W = 768;
  const H = 704;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#7A1E22';
  ctx.fillRect(0, 0, W, H);
  const ox = W * 0.04;
  const oy = H * 0.97;
  const palette = ['#B3202A', '#1F3C8C', '#E0A21B', '#F1ECE2', '#5B1F5E', '#1E8FA0', '#D9531E', '#20222A', '#C8283A', '#F4D35E'];
  const n = 150;
  for (let i = 0; i < n; i++) {
    const a0 = -Math.PI / 2 + (i / n) * (Math.PI / 2) * 1.02 - 0.01;
    const a1 = a0 + (0.004 + hash(i, 3) * 0.016);
    const r = Math.hypot(W, H) * 1.1;
    ctx.fillStyle = palette[Math.floor(hash(i, 7) * palette.length)];
    ctx.globalAlpha = 0.75 + hash(i, 9) * 0.25;
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(ox + Math.cos(a0) * r, oy + Math.sin(a0) * r);
    ctx.lineTo(ox + Math.cos(a1) * r, oy + Math.sin(a1) * r);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 260; i++) {
    const x = W * (0.2 + 0.75 * hash(i, 21));
    const y = H * (0.04 + 0.5 * hash(i, 22) * hash(i, 25));
    const r = 1.5 + hash(i, 23) * hash(i, 24) * 15;
    ctx.fillStyle = hash(i, 26) < 0.75 ? '#F7F3EA' : '#E9B62B';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

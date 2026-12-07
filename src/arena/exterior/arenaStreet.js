// Arena Street: the public walk at Arena Deck level (LEVEL 3) along both flanks and round the
// stage end. Floor slab with its paving, kerb, black steel screen and white fascia at the
// outer edge, the recessed LEVEL 3 wall with every door of ARENA_STREET.doors, the soffit under
// the white upper volume, the locker rooms behind the open doors, the signs, the charcoal
// casing of the end columns (the south one is the wayfinding pier) and the mural placeholder
// at the South Entrance end.
//
// Every station and width comes from core/arenaStreet.js (flank frame: t = metres from the
// stage-end corner, n = metres outward from the face of the upper volume). The section is
// estimated from visitors' photos, see that file; nothing here is a surveyed dimension.
//
// Walking: the screen is solid for the walker (posts, slats and the plane of the bar grid);
// it stands 0.13 m inside the outer face of the kerb so that a walker pressed against it
// does not climb the kerb. Door leaves lie flat on the wall, the blade sign hangs above head
// height, the open locker rooms have a clear doorway of 1.0 x 2.1 m.
import * as THREE from 'three';
import { ARENA_STREET as A } from '../../core/arenaStreet.js';
import { frame, fpt, flankFrame, stageFrame, slab, obox, UP, cross, dot, mul, add, norm, lerp, SC, DFX, DFZ, T_FLANK, WALL_T, CORNER_R, Y5, Y_BAY0, S_WALL, S_BAY, S_COL, FACETS, Z, SPEC, material } from './common.js';
import { TC, CORNER_ARC, FLANK_INFO } from './flanks.js';
import { columnsOf } from './eave.js';
import { paverTexture, wallPanelTexture, plinthTexture, soffitTexture, screenGridTexture, slatTexture, signCell, finishSignAtlas, muralTexture } from './streetTextures.js';

const Y0 = A.y; // 7.27
const YS = A.soffitY; // 10.3
const REC = A.flank.recess;
const OUT = A.flank.out;
const T1 = A.flank.wallEnd; // 108.39
const TW = T_FLANK - S_WALL; // exact face of the entrance-facet wall (T1 is this station rounded to the centimetre)
const LAP = 0.01; // the paving laps this far over the Arena Deck paving: a shared edge leaves a hairline open
const SREC = A.stage.recess;
const SOUT = A.stage.out;
const WT = A.wallT;
const KW = A.kerb.w;
const KH = A.kerb.h;
const PL = A.wall.plinthH;
const DOOR_H = A.wall.doorH;
const PLINTH_OUT = 0.03; // the concrete plinth stands this far proud of the panels
const SCREEN_IN = 0.13; // screen plane inside the outer face of the kerb
const GRID_H = 1.1; // lower part of the screen: fine bars
const NB = -(REC + WT); // back of the flank wall
const SB = -(SREC + WT); // back of the stage-end wall
const BAND = A.band; // darker paving band along the walk (n on the flanks)
const ROOM_H = 2.45; // clear height of the locker rooms (ceiling and lights stay under the LEVEL 4 floor fill of arena/hall at y 9.81)
const YF = A.forecourt.soffitY; // 11.25: flat soffit over the forecourt at each entrance end
const FRAME_W = 0.06; // steel frame members round a door
const TICKET_H = 2.3; // ticket counter shutter
const TICKET_FRAME = 0.1; // its charcoal frame
const SIDE_DOOR_HW = 0.475; // service door beside the shutter
const L3 = (part) => ({ level: 3, part });

/** Flank station where the offset lines n = nF (flank) and nS (stage end) meet at a corner. */
const tAt = (nF, nS) => (DFX * nF - nS) / DFZ;
/** Half-length of the stage-end line at offset nS up to that corner (world x of house right). */
const xAt = (nF, nS) => SC[0] + DFX * tAt(nF, nS) + DFZ * nF;
/** World [x, z] of the house-right half → flank coordinates [t, n]. */
const toF = ([x, z]) => [(x - SC[0]) * DFX + (z - SC[1]) * DFZ, (x - SC[0]) * DFZ - (z - SC[1]) * DFX];
/** Stage-end offset that belongs to a flank offset of the outer zone (kerb, screen, band). */
const sOf = (n) => n + (SOUT - OUT);

// plan frames: fpt(H, along, outward, y)
const flankH = (sg) => {
  const F = flankFrame(sg);
  return frame(F.O, F.U, UP, F.N);
};
const stageH = () => frame([0, 0, Z.stageEndFacade], [1, 0, 0], UP, [0, 0, -1]);

/** Horizontal polygon at height y in a plan frame, facing up or down. uv maps a plan point to texture metres. */
function hpoly(geo, H, pts, y, { down = false, uv = (p) => p } = {}) {
  const tris = THREE.ShapeUtils.triangulateShape(pts.map(([u, v]) => new THREE.Vector2(u, v)), []);
  const n = down ? [0, -1, 0] : UP;
  for (const [i, j, k] of tris) geo.tri(fpt(H, pts[i][0], pts[i][1], y), fpt(H, pts[j][0], pts[j][1], y), fpt(H, pts[k][0], pts[k][1], y), n, uv(pts[i]), uv(pts[j]), uv(pts[k]));
}
/** Small vertical prism with `seg` sides (fittings). */
function cyl(geo, c, r, y0, y1, seg = 8) {
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2;
    const a1 = ((i + 1) / seg) * Math.PI * 2;
    const p = [c[0] + Math.cos(a0) * r, c[2] + Math.sin(a0) * r];
    const q = [c[0] + Math.cos(a1) * r, c[2] + Math.sin(a1) * r];
    const am = (a0 + a1) / 2;
    geo.quad([p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]], [Math.cos(am), 0, Math.sin(am)]);
    geo.tri([c[0], y0, c[2]], [p[0], y0, p[1]], [q[0], y0, q[1]], [0, -1, 0]);
  }
}
/** Flat disc with `seg` sides at height y, facing down (soffit fittings). */
function disc(geo, c, r, y, seg = 8) {
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2;
    const a1 = ((i + 1) / seg) * Math.PI * 2;
    geo.tri([c[0], y, c[2]], [c[0] + Math.cos(a0) * r, y, c[2] + Math.sin(a0) * r], [c[0] + Math.cos(a1) * r, y, c[2] + Math.sin(a1) * r], [0, -1, 0]);
  }
}
/** Lettering quad from the atlas: centre c (world), read from the side of normal nf, w x h metres. */
function letterQuad(geo, c, nf, w, h, cell, lift = 0.004) {
  if (!cell.ok) return;
  const r = norm(cross(UP, nf)); // reading direction = the viewer's right
  const o = add(c, mul(nf, lift));
  const [u0, v0, u1, v1] = cell.uv;
  const P = (sx, sy) => [o[0] + (r[0] * sx * w) / 2, o[1] + (sy * h) / 2, o[2] + (r[2] * sx * w) / 2];
  geo.quad(P(-1, -1), P(1, -1), P(1, 1), P(-1, 1), nf, { uv: [[u0, v0], [u1, v0], [u1, v1], [u0, v1]] });
}

// ---------------------------------------------------------------------------------------
// floor slab, kerb, fascia
function floors(col) {
  const paver = col.geo('street.paver', L3('walk paving'));
  const band = col.geo('street.paverBand', L3('walk paving band'));
  const under = col.geo('street.slabUnder', L3('walk slab underside'));
  const kerb = col.geo('facade.kerbConcrete', L3('walk kerb'));
  const fascia = col.geo('street.fascia', L3('walk fascia'));
  const yU = Y0 - A.fascia.slab;
  const swap = (p) => [p[1], p[0]];
  const kIn = OUT - KW; // inner face of the kerb
  const strips = [
    [NB, BAND[0], paver, undefined],
    [BAND[0], BAND[1], band, swap],
    [BAND[1], kIn, paver, undefined],
  ];
  const sOfIn = (n) => (n === NB ? SB : sOf(n));
  for (const sg of [1, -1]) {
    const H = flankH(sg);
    // the kerb stops where the Arena Deck takes over: south at the wall end, east at the deck's East Gate end
    const tK = sg === 1 ? T1 : A.flank.eastDeckFrom + 0.35;
    for (const [n0, n1, geo, uv] of strips)
      hpoly(geo, H, [[tAt(n0, sOfIn(n0)), n0], [T1 + LAP, n0], [T1 + LAP, n1], [tAt(n1, sOfIn(n1)), n1]], Y0, { uv });
    if (tK < T1) hpoly(paver, H, [[tK, kIn], [T1 + LAP, kIn], [T1 + LAP, OUT], [tK, OUT]], Y0);
    // underside over the service lane (and the ceiling of the ground storeys behind the plinth)
    hpoly(under, H, [[tAt(NB, SB), NB], [T1, NB], [T1, kIn], [tAt(kIn, sOf(kIn)), kIn]], yU, { down: true });
    if (tK < T1) hpoly(under, H, [[tK, kIn], [T1, kIn], [T1, OUT], [tK, OUT]], yU, { down: true });
    // the Arena Deck slab is 0.1 m deeper: close the step where the two meet
    const yD = Y0 - 0.45;
    const c = (t, n, y) => fpt(H, t, n, y);
    under.quad(c(T1, NB, yD), c(T1, OUT, yD), c(T1, OUT, yU), c(T1, NB, yU), mul(H.U, -1));
    if (tK < T1) under.quad(c(tK, OUT, yD), c(T1, OUT, yD), c(T1, OUT, yU), c(tK, OUT, yU), mul(H.V, -1));
    const edge = [[tAt(kIn, sOf(kIn)), kIn], [tK, kIn], [tK, OUT], [tAt(OUT, SOUT), OUT]];
    slab(kerb, H, edge, { t: KH, off: Y0 + KH, back: false });
    slab(fascia, H, edge, { t: Y0 - A.fascia.y0, off: Y0, front: false });
  }
  const H = stageH();
  const x = (n) => xAt(n, sOfIn(n));
  for (const [n0, n1, geo, uv] of strips) hpoly(geo, H, [[-x(n0), sOfIn(n0)], [x(n0), sOfIn(n0)], [x(n1), sOfIn(n1)], [-x(n1), sOfIn(n1)]], Y0, { uv });
  hpoly(under, H, [[-x(NB), SB], [x(NB), SB], [x(kIn), sOf(kIn)], [-x(kIn), sOf(kIn)]], yU, { down: true });
  const edge = [[-x(kIn), sOf(kIn)], [x(kIn), sOf(kIn)], [xAt(OUT, SOUT), SOUT], [-xAt(OUT, SOUT), SOUT]];
  slab(kerb, H, edge, { t: KH, off: Y0 + KH, back: false });
  slab(fascia, H, edge, { t: Y0 - A.fascia.y0, off: Y0, front: false });
}

// ---------------------------------------------------------------------------------------
// screen: paired flat-bar posts, wide slats above, fine bars below
function screenRun(col, F, u0, u1, d, detail) {
  const steel = col.geo('street.screenSteel', L3('walk screen'));
  const grid = col.geo('street.screenGrid', L3('walk screen bars'));
  const yb = Y0 + KH;
  const ym = yb + GRID_H;
  const yt = yb + A.screen.h;
  const len = u1 - u0;
  const c = (u, y) => fpt(F, u, y, d);
  grid.quad(c(u0, yb), c(u1, yb), c(u1, ym), c(u0, ym), F.N, { uv: [[0, 0], [len, 0], [len, GRID_H], [0, GRID_H]] });
  obox(steel, F, u0, u1, yb, yb + 0.035, d - 0.02, d + 0.02, 'lru');
  obox(steel, F, u0, u1, yt - 0.04, yt, d - 0.025, d + 0.025, 'lr');
  const n = A.screen.slats;
  const pitch = (yt - 0.04 - ym) / n;
  for (let i = 0; i < n; i++) obox(steel, F, u0, u1, ym + i * pitch + 0.02, ym + i * pitch + 0.02 + pitch * 0.56, d - 0.012, d + 0.012, 'lr');
  const bays = Math.max(1, Math.round(len / A.screen.postPitch));
  for (let i = 0; i <= bays; i++) {
    const u = u0 + (len * i) / bays;
    if (detail) {
      obox(steel, F, u - 0.032, u - 0.018, yb, yt + 0.03, d - 0.04, d + 0.04, 'u');
      obox(steel, F, u + 0.018, u + 0.032, yb, yt + 0.03, d - 0.04, d + 0.04, 'u');
    } else obox(steel, F, u - 0.032, u + 0.032, yb, yt + 0.03, d - 0.04, d + 0.04, 'u');
  }
}
function screens(col, detail) {
  const nS = OUT - SCREEN_IN;
  const sS = SOUT - SCREEN_IN;
  for (const sg of [1, -1]) screenRun(col, flankFrame(sg), tAt(nS, sS), sg === 1 ? A.flank.southScreenTo : A.flank.eastDeckFrom + 0.18, nS, detail);
  screenRun(col, stageFrame(), -xAt(nS, sS), xAt(nS, sS), sS, detail);
  // sign boards on the walk side of the screen (photo fab44_5163): toward the facilities from the
  // entrance end of each flank, and the way back from each stage-end corner
  const boardG = col.geo('street.signPanel', L3('walk sign boards'));
  const text = col.geo('street.signs', L3('walk lettering'));
  const W = 1.25;
  const Hh = 0.8;
  const y0 = Y0 + KH + GRID_H - 0.05;
  for (const sg of [1, -1]) {
    const F = flankFrame(sg);
    const nf = mul(F.N, -1);
    const boards = [
      [sg === 1 ? T1 - 3.9 : A.flank.eastDeckFrom - 4.5, sg === 1 ? 'boardEntranceLeft' : 'boardEntranceRight'],
      [6.0, 'boardCornerRight'],
    ];
    for (const [t, key] of boards) {
      obox(boardG, F, t - W / 2, t + W / 2, y0, y0 + Hh, nS - 0.07, nS - 0.03);
      letterQuad(text, fpt(F, t, y0 + Hh / 2, nS - 0.07), nf, W, Hh, signCell(key, W, Hh));
    }
  }
}

// ---------------------------------------------------------------------------------------
// soffit under the white upper volume and its fittings
function soffits(col, detail) {
  const soffit = col.geo('street.soffit', L3('walk soffit'));
  const T = T_FLANK;
  const zRim = SC[1] + WALL_T; // inner edge of the bottom rim of the stage-end panels
  const xc = SC[0] - TC;
  const arc = [];
  for (let i = 0; i <= CORNER_ARC.n; i++) {
    const a = lerp(CORNER_ARC.a0, CORNER_ARC.a1, i / CORNER_ARC.n);
    arc.push(toF([xc + Math.cos(a) * CORNER_R, SC[1] + CORNER_R + Math.sin(a) * CORNER_R]));
  }
  const tD = T - FLANK_INFO.S_DIAG; // from here on the ribbed wedge stands 0.12 m behind the panel face
  const poly = [
    [tAt(-REC, -SREC), -REC],
    toF([xAt(-REC, -SREC), zRim]),
    toF([xc, zRim]),
    ...arc,
    [TC, -WALL_T],
    [tD, -WALL_T],
    [tD, -0.52],
    [TW, -0.52],
    [TW, -REC],
  ];
  for (const sg of [1, -1]) {
    const H = flankH(sg);
    hpoly(soffit, H, poly, YS, { down: true });
    hpoly(soffit, H, [[tD, -0.12], [TW, -0.12], [TW, 0], [tD, 0]], YS, { down: true });
  }
  const xw = xAt(-REC, -SREC);
  hpoly(soffit, stageH(), [[-xw, -SREC], [xw, -SREC], [xw, -WALL_T], [-xw, -WALL_T]], YS, { down: true });
  // under the notch of the stage end there is no panel wall whose bottom edge would continue the
  // soffit to the face: the soffit itself runs out under the floor of the notch
  const xn = FLANK_INFO.NOTCH_HALF + FLANK_INFO.NOTCH_LEAN;
  hpoly(soffit, stageH(), [[-xn, -WALL_T], [xn, -WALL_T], [xn, 0], [-xn, 0]], YS, { down: true });

  // recessed round downlights in the middle board, one every 3 m; a pool of light under each at night
  const trim = col.geo('street.fitting', L3('walk downlights'));
  const lamp = col.geo('street.downlightGlow', L3('walk downlights lit'));
  const pool = col.geo('street.poolGlow', L3('walk light pools'));
  const dark = col.geo('street.fittingDark', L3('walk soffit fittings'));
  const nL = -REC / 2;
  for (const sg of [1, -1]) {
    const H = flankH(sg);
    for (let t = 2.5; t < T1 - 1; t += 3) {
      const c = fpt(H, t, nL, 0);
      disc(trim, c, 0.07, YS - 0.004);
      disc(lamp, c, 0.05, YS - 0.008);
      const seg = 12;
      const ring = [];
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        ring.push(fpt(H, t + Math.cos(a) * 1.7, nL + Math.sin(a) * 1.2, Y0 + 0.015));
      }
      const mid = fpt(H, t, nL, Y0 + 0.015);
      const k1 = [0.55, 0.55, 0.55];
      const k0 = [0, 0, 0];
      for (let i = 0; i < seg; i++) pool.tri(mid, ring[i], ring[(i + 1) % seg], UP, undefined, undefined, undefined, undefined, undefined, undefined, k1, k0, k0);
    }
    // camera domes
    if (detail) for (const t of [14, 58, 101]) cyl(dark, fpt(H, t, -0.7, 0), 0.07, YS - 0.07, YS, 8);
  }
}

// ---------------------------------------------------------------------------------------
// coin lockers: columns of four medium doors over one large one
/**
 * A bank of n columns. O = world point at the floor, at the left end of the bank's front as
 * seen from in front of it; nf = plan normal of the front.
 */
function lockerBank(col, O, nf, n, zone, detail) {
  const L = A.locker;
  const B = frame(O, cross(UP, nf), nf);
  const body = col.geo(`street.locker${zone}`, L3('coin lockers'));
  const gap = col.geo('street.charcoal', L3('street dark metal'));
  const lock = col.geo('street.lockIvory', L3('locker locks'));
  const base = 0.08;
  const len = n * L.colW;
  obox(body, B, 0, len, 0, base + L.h, -L.depth, -0.004, 'fbu');
  obox(gap, B, 0, len, 0, base + L.h, -L.depth, -0.004, 'blrtu');
  const hLarge = 0.5;
  const hMed = (L.h - hLarge) / L.medium;
  const g = 0.006;
  for (let c = 0; c < n; c++) {
    const r0 = c * L.colW + g;
    const r1 = (c + 1) * L.colW - g;
    for (let k = 0; k <= L.medium; k++) {
      const v0 = base + (k === 0 ? 0 : hLarge + (k - 1) * hMed) + g;
      const v1 = base + (k === 0 ? hLarge : hLarge + k * hMed) - g;
      body.quad(fpt(B, r0, v0, 0), fpt(B, r1, v0, 0), fpt(B, r1, v1, 0), fpt(B, r0, v1, 0), nf);
      if (!detail) continue;
      const vm = k === 0 ? v1 - 0.16 : (v0 + v1) / 2;
      obox(lock, B, r1 - 0.075, r1 - 0.018, vm - 0.05, vm + 0.05, 0, 0.035, 'b');
      gap.quad(fpt(B, r0 + 0.03, v0 + 0.03, 0.002), fpt(B, r0 + 0.09, v0 + 0.03, 0.002), fpt(B, r0 + 0.09, v0 + 0.055, 0.002), fpt(B, r0 + 0.03, v0 + 0.055, 0.002), nf);
    }
  }
}

/** Shell of a locker room in a door frame D: r in [-r0, r0], d from the back of the wall to dBack. */
function roomShell(col, D, r0, dBack) {
  const wall = col.geo('street.charcoal', L3('street dark metal'));
  const floor = col.geo('street.roomFloor', L3('locker room floors'));
  const led = col.geo('street.led', L3('locker room lights'));
  const t = 0.1;
  floor.quad(fpt(D, -r0, 0, dBack), fpt(D, r0, 0, dBack), fpt(D, r0, 0, -WT), fpt(D, -r0, 0, -WT), UP);
  obox(wall, D, -r0 - t, r0 + t, 0, ROOM_H + t, dBack - t, dBack, 'u');
  obox(wall, D, -r0 - t, -r0, 0, ROOM_H + t, dBack, -WT, 'bfu');
  obox(wall, D, r0, r0 + t, 0, ROOM_H + t, dBack, -WT, 'bfu');
  // ceiling: underside only, so that the plan of LEVEL 3 (floor selector) looks into the room
  // like into every other room of the storey; from above it is covered by the building
  obox(wall, D, -r0, r0, ROOM_H, ROOM_H + t, dBack, -WT, 'bflrt');
  // lining of the room side of the street wall, either side of the doorway and above it
  const c = (r, v) => fpt(D, r, v, -WT - 0.006);
  const back = mul(D.N, -1);
  wall.quad(c(-r0, 0), c(-0.5, 0), c(-0.5, ROOM_H), c(-r0, ROOM_H), back);
  wall.quad(c(0.5, 0), c(r0, 0), c(r0, ROOM_H), c(0.5, ROOM_H), back);
  wall.quad(c(-0.5, DOOR_H), c(0.5, DOOR_H), c(0.5, ROOM_H), c(-0.5, ROOM_H), back);
  return { wall, led };
}

/**
 * Back of the street wall above the level of the soffit, over r in [-r0, r0] of a door frame, up
 * to the LEVEL 5 slab. Where arena/structure leaves its wall lining open for a room of the walk,
 * the cavity over that room (LEVEL 4 storey of the flank zone) would otherwise be open to the
 * void above the soffit, and through the back of the soffit to the walk. Seen only from inside.
 */
function closeAbove(col, D, r0) {
  const g = col.geo('street.charcoal', { level: 4, part: 'wall over the street rooms' });
  const c = (r, y) => fpt(D, r, y - Y0, -WT);
  g.quad(c(-r0, YS), c(r0, YS), c(r0, Y5), c(-r0, Y5), mul(D.N, -1));
}

/** Shallow locker room behind an open flank door: one bank on the back wall. */
function alcove(col, D, zone, detail) {
  const r0 = A.alcove.halfLen - 0.1;
  const dBack = A.alcove.back + REC + 0.1; // inner face of the back wall, 0.1 m inside the reserved depth
  const { led } = roomShell(col, D, r0, dBack);
  closeAbove(col, D, A.alcove.halfLen + 0.02);
  const n = Math.floor((2 * r0 - 0.1) / A.locker.colW);
  lockerBank(col, fpt(D, (-n * A.locker.colW) / 2, 0, dBack + A.locker.depth), D.N, n, zone, detail);
  for (const r of [-1.7, 1.7]) obox(led, D, r - 0.6, r + 0.6, ROOM_H - 0.06, ROOM_H, -1.0, -0.92, 't');
}

/**
 * Stage-end locker room in the pocket of the backstage plate behind the centre door (world
 * |x| < 4.66, z up to -26.44): banks on both side walls and a double-sided island across it.
 */
function stageRoom(col, D, zone, detail) {
  const r0 = 4.5;
  const dBack = -(7.33 + WT); // inner face of the back wall at z = -26.7
  const { led } = roomShell(col, D, r0, dBack);
  const L = A.locker;
  const R = D.U;
  const side = 16;
  const island = 10;
  const dS = -WT - 0.55; // the side banks start this far behind the street wall
  // (a bank runs to the right of its origin as seen from in front of it: toward the door for the
  // banks that face -R, away from it for those that face +R)
  lockerBank(col, fpt(D, r0 - L.depth, 0, dS - side * L.colW), mul(R, -1), side, zone, detail);
  lockerBank(col, fpt(D, -r0 + L.depth, 0, dS), R, side, zone, detail);
  // the island stands across the room, 2.4 m behind the door, so that the doorway shows a face
  // of lockers (its layout is not known; with the island end-on the door showed a blank end)
  const dI = -WT - 2.4;
  const half = (island * L.colW) / 2;
  lockerBank(col, fpt(D, -half, 0, dI), D.N, island, zone, detail);
  lockerBank(col, fpt(D, half, 0, dI - 2 * L.depth), mul(D.N, -1), island, zone, detail);
  for (const r of [-2.25, 2.25]) for (const d of [-2.0, -4.2, -6.4]) obox(led, D, r - 0.04, r + 0.04, ROOM_H - 0.06, ROOM_H, d - 0.6, d + 0.6, 't');
}

// ---------------------------------------------------------------------------------------
// doors
function frameBars(col, D, hw, h, d0 = 0, d1 = 0.045, w = FRAME_W) {
  const g = col.geo('facade.doorFrame', L3('street door frames'));
  obox(g, D, -hw - w, -hw, 0, h + w, d0, d1, 'bu');
  obox(g, D, hw, hw + w, 0, h + w, d0, d1, 'bu');
  obox(g, D, -hw, hw, h, h + w, d0, d1, 'blr');
}
function lever(col, D, r, v = 1.0, d = 0.03) {
  const g = col.geo('facade.doorPull', L3('street door pulls'));
  obox(g, D, r - 0.02, r + 0.02, v - 0.02, v + 0.02, d, d + 0.05, 'b');
  obox(g, D, Math.min(r, r - Math.sign(r) * 0.12), Math.max(r, r - Math.sign(r) * 0.12), v - 0.012, v + 0.012, d + 0.035, d + 0.055, 'b');
}

const DOOR = {
  locker(col, D, d, detail) {
    const zone = d.side;
    const leaf = col.geo(`street.locker${zone}`, L3('coin lockers'));
    const text = col.geo('street.signs', L3('walk lettering'));
    const cell = signCell('lockerDoor', 0.3, 1.2);
    frameBars(col, D, 0.5, DOOR_H);
    if (!d.open) {
      obox(leaf, D, -0.5, 0.5, 0.01, DOOR_H, 0, 0.03, 'bu');
      letterQuad(text, fpt(D, 0.2, 1.3, 0.03), D.N, 0.3, 1.2, cell);
      lever(col, D, 0.42);
      return;
    }
    // open: the leaf is swung right round and lies flat on the wall beside the doorway
    obox(leaf, D, 0.57, 1.57, 0.01, DOOR_H, 0.05, 0.085, 'u');
    letterQuad(text, fpt(D, 1.27, 1.3, 0.085), D.N, 0.3, 1.2, cell);
    lever(col, D, 1.49, 1.0, 0.085);
    if (zone === 'SE') stageRoom(col, D, zone, detail);
    else alcove(col, D, zone, detail);
  },
  smoking(col, D, d) {
    const hw = d.w / 2;
    frameBars(col, D, hw, DOOR_H);
    const leaf = col.geo('street.doorGrey', L3('street doors'));
    obox(leaf, D, -hw, hw, 0.01, DOOR_H, 0, 0.03, 'bu');
    // glazed upper panel, louvred lower panel, long vertical pull
    const glass = col.geo('facade.stripWindow', L3('street door glazing'));
    const c = (r, v) => fpt(D, r, v, 0.033);
    glass.quad(c(-hw + 0.14, 1.15), c(hw - 0.14, 1.15), c(hw - 0.14, 1.95), c(-hw + 0.14, 1.95), D.N);
    const louvre = col.geo('street.louvre', L3('street louvres'));
    louvre.quad(c(-hw + 0.14, 0.22), c(hw - 0.14, 0.22), c(hw - 0.14, 0.78), c(-hw + 0.14, 0.78), D.N);
    obox(col.geo('facade.doorPull', L3('street door pulls')), D, hw - 0.12, hw - 0.09, 0.85, 1.5, 0.03, 0.09, 'b');
    // black blade sign projecting from the wall above head height, lettered on both faces
    const board = col.geo('street.signPanel', L3('walk sign boards'));
    const text = col.geo('street.signs', L3('walk lettering'));
    const cell = signCell('smokingSign', 0.7, 0.28);
    const r = -hw - 0.3;
    obox(board, D, r - 0.015, r + 0.015, 2.2, 2.48, 0.02, 0.76);
    letterQuad(text, fpt(D, r + 0.015, 2.34, 0.39), D.U, 0.7, 0.28, cell);
    letterQuad(text, fpt(D, r - 0.015, 2.34, 0.39), mul(D.U, -1), 0.7, 0.28, cell);
  },
  toilet(col, D, d) {
    // doorway recessed 0.6 m with two grey leaves on its back wall
    const hw = d.w / 2;
    const dep = -A.toiletRecess.depth;
    const t = A.toiletRecess.shell;
    const wall = col.geo('street.wallPanel', L3('LEVEL 3 wall'));
    const floor = col.geo('street.roomFloor', L3('locker room floors'));
    floor.quad(fpt(D, -hw, 0, dep), fpt(D, hw, 0, dep), fpt(D, hw, 0, -WT), fpt(D, -hw, 0, -WT), UP);
    obox(wall, D, -hw - t, hw + t, 0, DOOR_H + t, dep - t, dep, 'u');
    obox(wall, D, -hw - t, -hw, 0, DOOR_H + t, dep, -WT, 'bfu');
    obox(wall, D, hw, hw + t, 0, DOOR_H + t, dep, -WT, 'bfu');
    obox(wall, D, -hw, hw, DOOR_H, DOOR_H + t, dep, -WT, 'bflr');
    closeAbove(col, D, hw + t + 0.2); // arena/structure steps its lining back this wide round the recess
    const leaf = col.geo('street.doorGrey', L3('street doors'));
    const text = col.geo('street.signs', L3('walk lettering'));
    const cell = signCell('toiletDoor', 0.2, 0.9);
    for (const s of [-1, 1]) {
      const c = (s * hw) / 2;
      obox(leaf, D, c - hw / 2 + 0.04, c + hw / 2 - 0.04, 0.01, DOOR_H - 0.04, dep, dep + 0.03, 'bu');
      letterQuad(text, fpt(D, c + s * 0.1, 1.35, dep + 0.03), D.N, 0.2, 0.9, cell);
      obox(col.geo('facade.doorPull', L3('street door pulls')), D, c - s * 0.32 - 0.015, c - s * 0.32 + 0.015, 0.9, 1.3, dep + 0.03, dep + 0.08, 'b');
    }
    // pictogram board on the wall beside the doorway
    const board = col.geo('street.signPanel', L3('walk sign boards'));
    const sc = signCell('toiletSign', 0.75, 0.3);
    const rc = hw + 0.6;
    obox(board, D, rc - 0.375, rc + 0.375, 1.75, 2.05, 0, 0.02, 'b');
    letterQuad(text, fpt(D, rc, 1.9, 0.02), D.N, 0.75, 0.3, sc);
  },
  ticket(col, D, d) {
    // roller shutter 3.5 x 2.3 m in a charcoal frame, service door and intercom beside it
    // (the frame stands in the opening of the wall: see cutsOf)
    const hw = d.w / 2;
    const h = TICKET_H;
    const fw = TICKET_FRAME;
    const g = col.geo('street.charcoal', L3('street dark metal'));
    obox(g, D, -hw - fw, -hw, 0, h + fw, -0.14, 0.045, 'bu');
    obox(g, D, hw, hw + fw, 0, h + fw, -0.14, 0.045, 'bu');
    obox(g, D, -hw, hw, h, h + fw, -0.14, 0.045, 'blr');
    const shutter = col.geo('street.shutter', L3('ticket counter shutter'));
    obox(shutter, D, -hw, hw, 0, h, -0.16, -0.12, 'lrtu');
    const board = col.geo('street.signPanel', L3('walk sign boards'));
    const text = col.geo('street.signs', L3('walk lettering'));
    obox(board, D, -0.45, 0.45, 2.52, 2.76, 0, 0.02, 'b');
    letterQuad(text, fpt(D, 0, 2.64, 0.02), D.N, 0.9, 0.24, signCell('ticketSign', 0.9, 0.24));
    const DD = frame(fpt(D, ticketSideDoor(d), 0, 0), D.U, D.N);
    frameBars(col, DD, SIDE_DOOR_HW, DOOR_H);
    obox(col.geo('street.doorGrey', L3('street doors')), DD, -SIDE_DOOR_HW, SIDE_DOOR_HW, 0.01, DOOR_H, 0, 0.03, 'bu');
    lever(col, DD, 0.38);
    obox(g, D, -hw - 0.33, -hw - 0.19, 1.25, 1.47, 0, 0.035, 'b');
  },
  service(col, D, d) {
    const hw = d.w / 2;
    frameBars(col, D, hw, DOOR_H);
    const leaf = col.geo('street.doorGrey', L3('street doors'));
    const leaves = d.w > 1.4 ? [[-hw, -0.004], [0.004, hw]] : [[-hw, hw]];
    for (const [a, b] of leaves) obox(leaf, D, a, b, 0.01, DOOR_H, 0, 0.03, 'bu');
    if (leaves.length === 2) {
      lever(col, D, -0.1);
      lever(col, D, 0.1);
    } else {
      lever(col, D, hw - 0.1);
      // louvre strip at the foot of the single service doors
      const c = (r, v) => fpt(D, r, v, 0.033);
      col.geo('street.louvre', L3('street louvres')).quad(c(-hw + 0.12, 0.2), c(hw - 0.12, 0.2), c(hw - 0.12, 0.55), c(-hw + 0.12, 0.55), D.N);
    }
  },
};
/** Middle of the service door beside the ticket shutter, in the frame of the shutter (r, see cutsOf). */
const ticketSideDoor = (d) => -(d.w / 2 + TICKET_FRAME + 0.35 + SIDE_DOOR_HW);
/**
 * What a door takes out of the street wall, in its own frame (r = metres to the viewer's right
 * of its middle): [r0, r1, h, frame].
 *  h > 0: the wall is open over r0..r1 up to h above the walk (doorway, recess, the shutter with
 *         its charcoal frame); h = 0: a leaf that sits on the wall face.
 *  frame: width of the steel frame members either side. The concrete plinth stops at their outer
 *         edge and the panels run down to the floor behind leaf and frame, so that neither a
 *         leaf nor a frame member lies in a face of the plinth (the plinth is 0.03 m proud of
 *         the panels, exactly as far as a leaf).
 */
function cutsOf(d) {
  const hw = d.w / 2;
  if (d.kind === 'locker') return [[-hw, hw, d.open ? DOOR_H : 0, FRAME_W]];
  if (d.kind === 'toilet') return [[-hw, hw, DOOR_H, 0]];
  if (d.kind === 'ticket') {
    const rd = ticketSideDoor(d);
    return [
      [-hw - TICKET_FRAME, hw + TICKET_FRAME, TICKET_H + TICKET_FRAME, 0],
      [rd - SIDE_DOOR_HW, rd + SIDE_DOOR_HW, 0, FRAME_W],
    ];
  }
  return [[-hw, hw, 0, FRAME_W]];
}

// ---------------------------------------------------------------------------------------
// LEVEL 3 wall along the walk: narrow panels over a fair-faced concrete plinth
function wallRun(col, FW, u0, u1, doors, detail) {
  const panel = col.geo('street.wallPanel', L3('LEVEL 3 wall'));
  const plinth = col.geo('street.plinth', L3('wall plinth'));
  // a door's own r axis (the viewer's right) runs along or against the wall's u
  const right = dot(cross(UP, FW.N), FW.U) > 0 ? 1 : -1;
  const cuts = [];
  for (const d of doors)
    for (const [r0, r1, h, fw] of cutsOf(d)) cuts.push({ a: d.at + (right > 0 ? r0 : -r1), b: d.at + (right > 0 ? r1 : -r0), h, fw });
  cuts.sort((p, q) => p.a - q.a);
  // plain wall between two doors: plinth below, panels above. An end face is only wanted where
  // the wall is open right beside it (jamb of a doorway without a frame)
  const plain = (a, b, before, after) => {
    if (b - a < 1e-4) return;
    const open = (o) => o && o.h > 0 && o.fw === 0;
    const ends = (open(before) ? '' : 'l') + (open(after) ? '' : 'r');
    obox(plinth, FW, a, b, Y0, Y0 + PL, -WT, PLINTH_OUT, 'u' + ends);
    obox(panel, FW, a, b, Y0 + PL, YS, -WT, 0, 'tu' + ends);
  };
  let u = u0;
  cuts.forEach((o, i) => {
    plain(u, o.a - o.fw, cuts[i - 1], o);
    if (o.h > 0) {
      // open: head above the opening; behind the frame members the panels run down to the floor
      // and end in the jamb
      obox(panel, FW, o.a, o.b, Y0 + o.h, YS, -WT, 0, 'lrt');
      if (o.fw > 0) {
        obox(panel, FW, o.a - o.fw, o.a, Y0, YS, -WT, 0, 'tul');
        obox(panel, FW, o.b, o.b + o.fw, Y0, YS, -WT, 0, 'tur');
      }
    } else obox(panel, FW, o.a - o.fw, o.b + o.fw, Y0, YS, -WT, 0, 'tulr'); // closed: panels behind leaf and frame
    u = o.b + o.fw;
  });
  plain(u, u1, cuts[cuts.length - 1], null);
  for (const d of doors) {
    const O = fpt(FW, d.at, Y0, 0);
    DOOR[d.kind](col, frame(O, cross(UP, FW.N), FW.N), d, detail);
  }
}

function walls(col, detail) {
  const of = (side) => A.doors.filter((d) => d.side === side);
  wallRun(col, flankFrame(1, REC), tAt(-REC, -SREC), T1, of('S'), detail);
  wallRun(col, flankFrame(-1, REC), tAt(-REC, -SREC), T1, of('E'), detail);
  const xw = xAt(-REC, -SREC);
  wallRun(col, stageFrame(SREC), -xw, xw, of('SE'), detail);
  // louvre grilles high on the south wall near the entrance end (photo fab44_5161)
  const FW = flankFrame(1, REC);
  const louvre = col.geo('street.louvre', L3('street louvres'));
  for (const t of [T1 - 2.2, T1 - 1.4]) {
    const c = (u, v) => fpt(FW, u, Y0 + v, 0.012);
    louvre.quad(c(t - 0.3, 1.5), c(t + 0.3, 1.5), c(t + 0.3, 2.75), c(t - 0.3, 2.75), FW.N);
  }
}

// ---------------------------------------------------------------------------------------
// Entrance ends: flat soffit over the forecourt, charcoal casing of the end columns (the south
// one is the wayfinding pier), mural placeholder on the end of the south entrance-facet wall,
// spotlights aimed at it
function entranceEnds(col) {
  const dark = col.geo('street.charcoal', L3('street dark metal'));
  const text = col.geo('street.signs', L3('walk lettering'));
  const soffit = col.geo('street.soffit', L3('walk soffit'));
  // (edge and top carry no LEVEL, like the white volume above: in the plan of LEVEL 3 they fade
  // with the upper storeys and the plan looks down on the forecourt)
  const fasciaG = col.geo('facade.ribbedWhite', { part: 'forecourt soffit edge' });
  const topG = col.geo('roof.perimeterBand', { part: 'forecourt soffit top' });
  const colHalf = SPEC.facade.columns.section_m / 2;
  const half = colHalf + 0.014;
  for (const sg of [1, -1]) {
    // The columns of this end where eave.js builds them: on the column line of the entrance
    // facet, square to that facet (the surveyed points of core COLUMNS lie up to 0.24 m off it).
    const fc = FACETS.find((f) => f.sg === sg);
    const N3 = [fc.N[0], 0, fc.N[1]]; // out of the facet = toward the arriving visitor
    const cols = columnsOf(fc)
      .map((a) => fc.pa(a, S_COL, 0))
      .sort((p, q) => Math.abs(q[0]) - Math.abs(p[0])); // nearest the flank first
    const F = flankFrame(sg);
    const H = flankH(sg);
    const flank = (p) => toF([Math.abs(p[0]), p[2]]);

    // Flat white soffit over the forecourt (photos fab44_5161, miho_03, video frame aC5_f5): from
    // the facet wall out past the end column, from the plane of the ribbed flank wedge to the
    // second column. A shallow box under the dark soffit of the LEVEL 5 band; the end column
    // passes through it. Its depth along the facet is not known: one column bay is modelled.
    const t1 = flank(cols[0])[0] + colHalf + A.forecourt.beyondColumn;
    const nOut = -0.12;
    const nIn = flank(cols[1])[1];
    hpoly(soffit, H, [[TW, nIn], [t1, nIn], [t1, nOut], [TW, nOut]], YF, { down: true });
    const tBay = T_FLANK - S_BAY; // face of the LEVEL 5 band above
    hpoly(topG, H, [[tBay, nIn], [t1, nIn], [t1, nOut], [tBay, nOut]], Y_BAY0);
    obox(fasciaG, F, TW, t1, YF, Y_BAY0, nIn, nOut, 'ltu');
    // the walk's own soffit is lower: a white bulkhead closes the step over the mouth of the walk
    const c = (y, n) => fpt(F, TW, y, n);
    soffit.quad(c(YS, -REC), c(YS, -0.52), c(YF, -0.52), c(YF, -REC), F.U);

    // Wayfinding pier (photo miho_03, video frames aC5_f1 and aC5_f5): not a pier of its own but
    // the last column of the facade row, 8.8 m in front of the facet wall, cased in charcoal from
    // the paving (a 4 cm strip of concrete shows at its foot) up to the forecourt soffit. The
    // south one carries the lettering on the face toward the entrance, in the half of the face
    // next to the deck edge.
    const Fc = frame(cols[0], [fc.E[0], 0, fc.E[1]], N3);
    obox(dark, Fc, -half, half, Y0 + 0.04, YF, -half, half, 'tu');
    if (sg === 1) {
      const edge = dot(Fc.U, F.N) > 0 ? 1 : -1; // the side of the deck edge along the facet
      letterQuad(text, fpt(Fc, edge * 0.19, Y0 + 1.95, half), Fc.N, 0.62, 0.52, signCell('pier', 0.62, 0.52));
    }
  }

  // mural: 3.6 m wide, from the 0.65 m plinth up to the forecourt soffit (3.3 m), on the wall that
  // faces the entrance deck
  const F = flankFrame(1);
  const along = F.U;
  const W = 3.6;
  const Hm = YF - 0.03 - (Y0 + PL);
  const nC = -2.9 - W / 2;
  const M = frame(fpt(F, T1, Y0 + PL, nC), cross(UP, along), along);
  obox(dark, M, -W / 2 - 0.03, W / 2 + 0.03, -0.03, Hm + 0.03, 0.05, 0.075, 'b');
  const c = (r, v) => fpt(M, r, v, 0.079);
  col.geo('street.mural', L3('mural placeholder')).quad(c(-W / 2, 0), c(W / 2, 0), c(W / 2, Hm), c(-W / 2, Hm), along, { uv: [[0, 0], [1, 0], [1, 1], [0, 1]] });
  // concrete plinth under it, a little proud of the wall kerb
  obox(col.geo('street.plinth', L3('wall plinth')), M, -W / 2 - 0.03, W / 2 + 0.03, -PL, -0.03, 0.05, 0.075, 'bu');
  const spot = col.geo('street.fittingDark', L3('walk soffit fittings'));
  // black spotlights on the forecourt soffit, aimed at the picture
  for (const r of [-1.2, 0, 1.2]) cyl(spot, fpt(M, r, 0, 1.5), 0.06, YF - 0.2, YF, 8);
}

// ---------------------------------------------------------------------------------------
/** Procedural surfaces: attached once to the registry materials. */
function dress() {
  const set = (id, make, after) => {
    const m = material(id);
    if (m.map) return;
    const t = make();
    if (!t) return;
    m.map = t;
    m.userData.canvasAtlas = true; // procedural: keep it out of the texture manifest
    if (after) after(m, t);
    m.needsUpdate = true;
  };
  const pav = paverTexture();
  set('street.paver', () => pav);
  set('street.paverBand', () => pav);
  set('street.wallPanel', () => wallPanelTexture(A.wall.panelW));
  set('street.plinth', () => plinthTexture(1.8, PL), (m, t) => t.offset.set(0, -((Y0 / PL) % 1)));
  set('street.soffit', () => soffitTexture(2.5, REC / 3));
  set('street.screenGrid', () => screenGridTexture(A.screen.color, 0.1, GRID_H / 5));
  set('street.shutter', () => slatTexture(0.09));
  set('street.louvre', () => slatTexture(0.045));
  set('street.mural', muralTexture, (m, t) => {
    m.color.set('#ffffff');
    m.emissiveMap = t; // the night wash of the spotlights shows the picture, not a flat tint
  });
  finishSignAtlas(material('street.signs'));
}

export function buildArenaStreet(col, { detail = true } = {}) {
  floors(col);
  screens(col, detail);
  soffits(col, detail);
  walls(col, detail);
  entranceEnds(col);
  dress();
}

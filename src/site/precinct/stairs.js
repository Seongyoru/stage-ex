// Big Steps, the North / South / West / East Gate stairs and slopes, and the brick lift towers.
import { prism, box } from '../../core/geom.js';
import { M, E } from './mats.js';
import { Tris, dist2, frame, lbox, lineHit, offsetPolyline, stairBand, stairProfile, toW, unit2, Bag, band } from './kit.js';
import {
  DECK_FL, EGATE, FACET_L, H, HF, HILTON, HSTAIR, JOG_T, LIFT_E, LIFT_N, LIFT_S, LIFT_W, NGATE, NORTH_WALK, PLAZA_RING, PROW, SOUTH, STEPS, WEST, WGATE, Y_DECK, Y_PLAZA, NORTH, EAST, northWalkZ,
} from './layout.js';
import { SLAB, KERB, FASCIA } from './decks.js';

/** Rail along a stair: plan line from top nosing point `p` going along unit `d`, using a profile. */
function stairRail(rails, p, d, profile, opts = {}) {
  rails.run(profile.pts.map(([s, y]) => [p[0] + d[0] * s, y, p[1] + d[1] * s]), { h: 0.95, ...opts });
}

export function buildStairs(bag, rails, ctx) {
  bigSteps(bag, rails);
  northGate(bag, rails);
  southGate(bag, rails);
  westGate(bag, rails);
  eastGate(bag, rails);
  liftTowers(bag, ctx);
}

// --- Big Steps: reddish-brown, 15 risers with a mid landing, two legs with a mitred bend -------
function bigSteps(bag, rails) {
  const prof = { yTop: Y_DECK, n: STEPS.n, r: STEPS.r, t: STEPS.t, landings: STEPS.landings };
  const s = stairBand(STEPS.top, STEPS.normals, { ...prof, nosing: 0.06 });
  const stone = M('precinct.bigSteps');
  bag.add(stone, s.treads, 3);
  bag.add(stone, s.risers, 3);
  bag.add(M('precinct.bigStepsNosing'), s.nosings, 3);
  // warm LED line under each nosing (night)
  const led = new Tris();
  for (const { line, y } of s.lines) {
    for (let i = 0; i < line.length - 1; i++) {
      const n = STEPS.normals[i];
      const a = [line[i][0] + n[0] * 0.006, line[i][1] + n[1] * 0.006];
      const b = [line[i + 1][0] + n[0] * 0.006, line[i + 1][1] + n[1] * 0.006];
      led.quad([a[0], y - 0.045, a[1]], [b[0], y - 0.045, b[1]], [b[0], y - 0.02, b[1]], [a[0], y - 0.02, a[1]], [n[0], 0, n[1]]);
    }
  }
  const ledGeom = led.build();
  bag.add(E('precinct.stepLight'), ledGeom, 3);
  // closure under the steps (seen from the yard)
  const foot = offsetPolyline(STEPS.top, STEPS.normals, STEPS.depth);
  bag.add(M('precinct.deckSoffit'), prism([...STEPS.top, ...foot.slice().reverse()], Y_PLAZA - SLAB, Y_PLAZA - SLAB + 0.02, { top: false, sides: false }), 1);

  // cheek wall at the north end with the red zig-zag rail on top (see furniture.js for the rail)
  const w = new Tris();
  const p0 = STEPS.top[0];
  const pp = stairProfile(prof);
  // The cheek rides on the north edge of the flight, in FRONT of the Arena Deck's retaining
  // wall (decks.js), so the zig-zag rail on it stands clear of the deck slab.
  const x = p0[0] + 0.4;
  for (let i = 0; i < pp.pts.length - 1; i++) {
    const [s0, y0] = pp.pts[i];
    const [s1, y1] = pp.pts[i + 1];
    for (const [xa, nx] of [[x, 1], [x - 0.4, -1]]) {
      w.quad([xa, Y_PLAZA - 0.3, p0[1] + s0], [xa, Y_PLAZA - 0.3, p0[1] + s1], [xa, y1 + 0.25, p0[1] + s1], [xa, y0 + 0.25, p0[1] + s0], [nx, 0, 0]);
    }
    w.quad([x, y0 + 0.25, p0[1] + s0], [x, y1 + 0.25, p0[1] + s1], [x - 0.4, y1 + 0.25, p0[1] + s1], [x - 0.4, y0 + 0.25, p0[1] + s0], [0, 1, 0]);
  }
  // close both ends of the cheek (the foot end is seen from the plaza)
  for (const [k, nz] of [[0, -1], [pp.pts.length - 1, 1]]) {
    const [s, y] = pp.pts[k];
    w.quad([x - 0.4, Y_PLAZA - 0.3, p0[1] + s], [x, Y_PLAZA - 0.3, p0[1] + s], [x, y + 0.25, p0[1] + s], [x - 0.4, y + 0.25, p0[1] + s], [0, 0, nz]);
  }
  bag.add(M('precinct.concrete'), w.build(), 3);

  // black handrails across the wide flight (photos T6, B8): one every ~10 m on leg 1, one on leg 2
  for (const xr of [11, 21, 31, 41]) stairRail(rails, [xr, STEPS.zTop], [0, 1], pp, { level: 3, handrail: true, post: 1.2, sink: STEPS.r });
  const m2 = [(STEPS.top[1][0] + STEPS.top[2][0]) / 2, (STEPS.top[1][1] + STEPS.top[2][1]) / 2];
  stairRail(rails, m2, WEST, pp, { level: 3, handrail: true, post: 1.2, sink: STEPS.r });
  // south end of leg 2: cheek wall
  const e = STEPS.top[2];
  const c = new Tris();
  for (let i = 0; i < pp.pts.length - 1; i++) {
    const [s0, y0] = pp.pts[i];
    const [s1, y1] = pp.pts[i + 1];
    const a = [e[0] + WEST[0] * s0, e[1] + WEST[1] * s0];
    const b = [e[0] + WEST[0] * s1, e[1] + WEST[1] * s1];
    const a2 = [a[0] + SOUTH[0] * 0.35, a[1] + SOUTH[1] * 0.35];
    const b2 = [b[0] + SOUTH[0] * 0.35, b[1] + SOUTH[1] * 0.35];
    c.quad([a2[0], Y_PLAZA - 0.3, a2[1]], [b2[0], Y_PLAZA - 0.3, b2[1]], [b2[0], y1 + 0.25, b2[1]], [a2[0], y0 + 0.25, a2[1]], [SOUTH[0], 0, SOUTH[1]]);
    c.quad([a[0], y0 + 0.25, a[1]], [b[0], y1 + 0.25, b[1]], [b2[0], y1 + 0.25, b2[1]], [a2[0], y0 + 0.25, a2[1]], [0, 1, 0]);
    c.quad([a[0], Y_PLAZA - 0.3, a[1]], [b[0], Y_PLAZA - 0.3, b[1]], [b[0], y1 + 0.25, b[1]], [a[0], y0 + 0.25, a[1]], [NORTH[0], 0, NORTH[1]]);
  }
  {
    const [s1, y1] = pp.pts[pp.pts.length - 1];
    const b = [e[0] + WEST[0] * s1, e[1] + WEST[1] * s1];
    const b2 = [b[0] + SOUTH[0] * 0.35, b[1] + SOUTH[1] * 0.35];
    c.quad([b[0], Y_PLAZA - 0.3, b[1]], [b2[0], Y_PLAZA - 0.3, b2[1]], [b2[0], y1 + 0.25, b2[1]], [b[0], y1 + 0.25, b[1]], [WEST[0], 0, WEST[1]]);
  }
  // ... and its head end: the deck's wall (decks.js) stands on the other side of the edge line and
  // only touches this cheek along a corner, so the end was open to the plaza
  {
    const e2 = [e[0] + SOUTH[0] * 0.35, e[1] + SOUTH[1] * 0.35];
    const y0 = pp.pts[0][1];
    c.quad([e[0], Y_PLAZA - 0.3, e[1]], [e2[0], Y_PLAZA - 0.3, e2[1]], [e2[0], y0 + 0.25, e2[1]], [e[0], y0 + 0.25, e[1]], [EAST[0], 0, EAST[1]]);
  }
  bag.add(M('precinct.concrete'), c.build(), 3);
  // Railing down this cheek (the edge of the flight is up to 2.3 m above the plaza). It starts on
  // the end of the railing of the deck's wall, so the two read as one.
  const head = toW(HF, -0.1, STEPS.southB + 0.18);
  rails.run(
    [[head[0], Y_DECK + KERB, head[1]], ...pp.pts.map(([q, y]) => [e[0] + WEST[0] * q + SOUTH[0] * 0.175, y + 0.25, e[1] + WEST[1] * q + SOUTH[1] * 0.175])],
    { h: 0.9, level: 3 },
  );
}

// --- North Gate: pale granite stair from the plaza level down to the street -------------------
function northGate(bag, rails) {
  const g = NGATE;
  const prof = { yTop: Y_PLAZA, n: g.n, r: g.r, t: g.t, landings: { 16: g.landing } };
  // the treads run into the face of the brick wall of the plaza (0.28 m behind the edge line;
  // their ends beside the upper steps are inside the edge beam)
  const xr = g.xBrick;
  const s = stairBand([[g.x0, g.zTop], [xr, g.zTop]], [[0, 1]], { ...prof, nosing: 0.05 });
  const granite = M('precinct.granite');
  bag.add(granite, s.treads);
  bag.add(granite, s.risers);
  bag.add(M('precinct.graniteNosing'), s.nosings);
  const pp = stairProfile(prof);
  // left stringer: white concrete wall with railing; right side: brick wall of the plaza
  const w = new Tris();
  // (the stringer starts where its top, 0.3 m above the pitch line, is level with the top of the
  // notch's side wall: the first 0.43 m stood up to 0.15 m out of that wall, under its railing)
  const dStart = (0.3 - KERB) / (g.r / g.t);
  const side = (x0, x1) => {
    for (let i = 0; i < pp.pts.length - 1; i++) {
      const [s0, y0] = i === 0 ? [dStart, Y_PLAZA - (g.r / g.t) * dStart] : pp.pts[i];
      const [s1, y1] = pp.pts[i + 1];
      const za = g.zTop + s0;
      const zb = g.zTop + s1;
      w.quad([x0, 0, za], [x0, 0, zb], [x0, y1 + 0.3, zb], [x0, y0 + 0.3, za], [-1, 0, 0]);
      w.quad([x1, 0, za], [x1, 0, zb], [x1, y1 + 0.3, zb], [x1, y0 + 0.3, za], [1, 0, 0]);
      w.quad([x0, y0 + 0.3, za], [x0, y1 + 0.3, zb], [x1, y1 + 0.3, zb], [x1, y0 + 0.3, za], [0, 1, 0]);
    }
    const zf = g.zTop + pp.pts[pp.pts.length - 1][0];
    w.quad([x0, 0, zf], [x1, 0, zf], [x1, 0.3, zf], [x0, 0.3, zf], [0, 0, 1]);
  };
  side(g.x0 - 0.4, g.x0);
  bag.add(M('precinct.concrete'), w.build());
  // Landing notch at the stair head (plaza level, x from the north end of the Big Steps to the
  // stair): kerb walls toward the garden and beside the upper steps. The wall toward the garden
  // ends at the stair (it used to stand 0.2 m on the treads).
  const yK = Y_PLAZA + KERB;
  const zN = g.zNotch;
  const zSide = zN + 0.4; // where the stringer comes out of the wall beside the upper steps
  bag.add(M('precinct.concrete'), box((STEPS.xNorth - 0.2 + g.x0) / 2, yK / 2, zN + 0.17, g.x0 - STEPS.xNorth + 0.2, yK, 0.35));
  bag.add(M('precinct.concrete'), box(g.x0 - 0.2, yK / 2, (g.zTop + zSide) / 2, 0.4, yK, zSide - g.zTop));
  // One level railing round the notch: from the first post of the ramp's parapet rail (the ramp
  // leaves the notch through its house-left side, not through this wall) along the garden side
  // and back along the stair side to the stair head.
  rails.run(
    [
      [STEPS.xNorth + 0.03, yK, zN + 0.02],
      [STEPS.xNorth + 0.03, yK, zN + 0.17],
      [g.x0 - 0.2, yK, zN + 0.17],
      [g.x0 - 0.2, yK, g.zTop],
    ],
    { h: 1.0 },
  );
  // the raked railing of the stringer starts where the stringer comes out of that wall
  const dSide = zSide - g.zTop;
  rails.run([[dSide, Y_PLAZA - (g.r / g.t) * dSide], ...pp.pts.slice(1)].map(([d, y]) => [g.x0 - 0.2, y + 0.3, g.zTop + d]), { h: 0.8 });
  // central and intermediate handrails (photo B8 shows four lines); their posts reach one riser
  // below the pitch line, so each one ends in a tread
  for (const x of [g.x0 + 3.2, g.x0 + 6.4, g.x0 + 9.6, g.x0 + 12.8]) rails.run(pp.pts.map(([d, y]) => [x, y, g.zTop + d]), { h: 0.95, handrail: true, post: 1.3, sink: g.r });
  rails.run(pp.pts.map(([d, y]) => [g.x1 - 0.25, y, g.zTop + d]), { h: 0.95, handrail: true, post: 1.3, sink: g.r });
  // solid base under the flights (toilets are behind the white wall at ground level)
  const zf = g.zTop + pp.depth;
  bag.add(M('precinct.concrete'), box((g.x0 + xr) / 2, 0.02, (g.zTop + zf) / 2, xr - g.x0, 0.04, zf - g.zTop), 1);
  // door of the men's toilets in the stringer wall (official precinct map; the women's are on
  // the other side of the stair, see NGATE.wcDoor in layout.js)
  bag.add(M('precinct.darkMetal'), box(g.wcDoor.x, 1.1, g.wcDoor.z, 0.06, 2.2, 1.4), 1);

  // Pale granite forecourt with a dark diagonal joint grid between the stair foot and the public
  // sidewalk. Its outline follows what is built round it: the stair wall and foot, the face of
  // the brick wall under the plaza edge as far as that wall goes, square across from its end to
  // the sidewalk, and back along the sidewalk's back edge (NORTH_WALK; it used to be a quadrangle
  // of round numbers that reached under the plaza, under the sidewalk and onto the carriageway).
  const fx0 = g.x0 - 6;
  const fx1 = g.x1 + 9; // (origin of the joint grid only)
  const fz0 = zf;
  const iq = PLAZA_RING.findIndex((p) => Math.abs(p[0] - g.x1) < 1e-6 && Math.abs(p[1] - 141.0) < 1e-6);
  const q1 = PLAZA_RING[iq];
  const q2 = PLAZA_RING[iq - 1]; // where the brick wall ends and the glazed front begins
  const qd = unit2(q1, q2);
  const back = g.brickBack + 0.03; // (3 cm into the brick)
  const wallEnd = [q2[0] + qd[1] * back, q2[1] - qd[0] * back];
  const across = walkFoot(wallEnd);
  const ring = [[fx0, fz0 - 6], [g.x0 - 0.4, fz0 - 6], [g.x0 - 0.4, fz0], [xr, fz0], wallEnd, ...walkEdge(fx0, across[0]).reverse()];
  bag.add(M('precinct.forecourt'), prism(ring, 0.05, 0.09, { bottom: false }), 1);
  const grid = new Tris();
  const clip = (p, d) => {
    // crossings with the forecourt ring
    const ts = [];
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % ring.length];
      const ex = b[0] - a[0];
      const ez = b[1] - a[1];
      const den = d[0] * ez - d[1] * ex;
      if (Math.abs(den) < 1e-9) continue;
      const t = ((a[0] - p[0]) * ez - (a[1] - p[1]) * ex) / den;
      const u = ((a[0] - p[0]) * d[1] - (a[1] - p[1]) * d[0]) / den;
      if (u >= 0 && u < 1) ts.push(t);
    }
    ts.sort((x, y) => x - y);
    for (let i = 0; i + 1 < ts.length; i += 2) {
      const a = [p[0] + d[0] * ts[i], p[1] + d[1] * ts[i]];
      const b = [p[0] + d[0] * ts[i + 1], p[1] + d[1] * ts[i + 1]];
      const nx = -d[1] * 0.035;
      const nz = d[0] * 0.035;
      grid.quad([a[0] + nx, 0.094, a[1] + nz], [b[0] + nx, 0.094, b[1] + nz], [b[0] - nx, 0.094, b[1] - nz], [a[0] - nx, 0.094, a[1] - nz], [0, 1, 0]);
    }
  };
  const d1 = [Math.SQRT1_2, Math.SQRT1_2];
  const d2 = [Math.SQRT1_2, -Math.SQRT1_2];
  for (let k = -40; k <= 40; k++) {
    clip([(fx0 + fx1) / 2 + k * 1.2 * Math.SQRT2, fz0], d1);
    clip([(fx0 + fx1) / 2 + k * 1.2 * Math.SQRT2, fz0], d2);
  }
  bag.add(M('precinct.forecourtGrid'), grid.build(), 1);

  // garden between the podium wall and the sidewalk (house-left of the stair). A paved spur
  // runs through it from the forecourt up to the door of the men's toilets: the official
  // precinct map draws a ground-level strip through the planting that meets the stair wall at
  // their leader dot. Its line here (straight from the door to the forecourt) is this model's.
  const gz0 = 127.3; // the bed starts clear of the landing notch wall
  const gz1 = fz0 - 6.2; // its edge toward the forecourt beside the stair
  const xw = g.x0 - 0.4; // face of the stringer wall
  const xb = g.x0 - 0.5; // edge of the bed along that wall
  const half = 0.95;
  const aim = [fx0 + 1.4, fz0 - 6];
  const len = Math.hypot(aim[0] - xw, aim[1] - g.wcDoor.z);
  const pd = [(aim[0] - xw) / len, (aim[1] - g.wcDoor.z) / len]; // along the spur, away from the door
  const pn = [pd[1], -pd[0]]; // toward the stair foot
  const lo = [xw - pn[0] * half, g.wcDoor.z - pn[1] * half]; // a point on the edge away from the stair foot
  const hi = [xw + pn[0] * half, g.wcDoor.z + pn[1] * half]; // a point on the edge toward it
  const atX = (p, x) => [x, p[1] + (pd[1] * (x - p[0])) / pd[0]];
  const atZ = (p, z) => [p[0] + (pd[0] * (z - p[1])) / pd[1], z];
  // (both edges of the spur meet the stair wall beyond the start of the bed)
  const spur = [atX(lo, xw), atX(hi, xw), atZ(hi, fz0 - 6), atZ(lo, fz0 - 6)];
  bag.add(M('precinct.forecourt'), prism(spur, 0.05, 0.09, { bottom: false }), 1);
  // Toward the street the bed ends at the back of the public sidewalk (it used to be drawn by
  // hand and covered the sidewalk and a corner of the carriageway); toward the building it runs
  // along the ramp's parapet to the wall under the deck at the jog.
  const off = 0.2 + g.rampW + 0.7;
  const jog = FACET_L.at(JOG_T - 0.4, off);
  const knee = FACET_L.at(-36.2, off);
  const west = walkHit(jog, FACET_L.n);
  const bed = [[xb, gz0], atX(lo, xb), atZ(lo, gz1), [fx0 - 0.2, gz1], ...walkEdge(west[0], fx0 - 0.2).reverse(), jog, [knee[0] + 0.2, 127.5]];
  const planting = M('precinct.planting');
  bag.add(planting, prism(bed, 0.05, 0.38, { bottom: false }), 1);
  // the corner of the bed between the spur, the stair wall and the forecourt
  bag.add(planting, prism([atX(hi, xb), [xb, gz1], atZ(hi, gz1)], 0.05, 0.38, { bottom: false }), 1);
}
/** Where the line p + s·d crosses the back edge of the public sidewalk (NORTH_WALK). */
function walkHit(p, d) {
  for (let i = 0; i < NORTH_WALK.length - 1; i++) {
    const a = NORTH_WALK[i];
    const b = NORTH_WALK[i + 1];
    const h = lineHit(p, d, a, [b[0] - a[0], b[1] - a[1]]);
    if (h[0] >= a[0] - 1e-6 && h[0] <= b[0] + 1e-6) return h;
  }
  throw new Error('walkHit: the line does not reach the North Gate sidewalk');
}
/** The point of NORTH_WALK nearest to p. */
function walkFoot(p) {
  let best = null;
  let dBest = Infinity;
  for (let i = 0; i < NORTH_WALK.length - 1; i++) {
    const a = NORTH_WALK[i];
    const b = NORTH_WALK[i + 1];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz)));
    const q = [a[0] + dx * t, a[1] + dz * t];
    const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (d < dBest) {
      dBest = d;
      best = q;
    }
  }
  return best;
}
/**
 * The back edge of the public sidewalk from x = xa to x = xb (xa < xb), pushed `lap` m toward
 * the street so that what ends there runs a little under (or over) the raised sidewalk.
 */
function walkEdge(xa, xb, lap = 0.03) {
  const out = [[xa, northWalkZ(xa) + lap]];
  for (const [x, z] of NORTH_WALK) if (x > xa + 1e-6 && x < xb - 1e-6) out.push([x, z + lap]);
  out.push([xb, northWalkZ(xb) + lap]);
  return out;
}

// --- South Gate: stair in front of the hotel's portal, switchback slope, small stair to the Arena Deck ---
function southGate(bag, rails) {
  const L = new Bag();
  const granite = M('precinct.granite');
  const a0 = 28.5;
  const a1 = 44.0;
  const bTop = -35.3;
  const n = 32;
  const r = Y_PLAZA / n;
  const prof = { yTop: Y_PLAZA, n, r, t: 0.3, landings: { 16: 2.0 } };
  const top = [toW(HF, a0, bTop), toW(HF, a1, bTop)];
  const s = stairBand(top, [SOUTH], { ...prof, nosing: 0.05 });
  bag.add(granite, s.treads);
  bag.add(granite, s.risers);
  bag.add(M('precinct.graniteNosing'), s.nosings);
  const pp = stairProfile(prof);
  for (const a of [a0 + 0.2, a0 + 3.9, a0 + 7.75, a0 + 11.6, a1 - 0.2]) {
    const p = toW(HF, a, bTop);
    rails.run(pp.pts.map(([d, y]) => [p[0] + SOUTH[0] * d, y, p[1] + SOUTH[1] * d]), { h: 0.95, handrail: true, post: 1.3, sink: r });
  }
  // cheek walls
  const cheek = (a) => {
    const w = new Tris();
    for (let i = 0; i < pp.pts.length - 1; i++) {
      const [s0, y0] = pp.pts[i];
      const [s1, y1] = pp.pts[i + 1];
      for (const da of [0, 0.35]) {
        const p = toW(HF, a + da, bTop - s0);
        const q = toW(HF, a + da, bTop - s1);
        w.quad([p[0], 0, p[1]], [q[0], 0, q[1]], [q[0], y1 + 0.2, q[1]], [p[0], y0 + 0.2, p[1]], [da ? WEST[0] : EAST[0], 0, da ? WEST[1] : EAST[1]]);
      }
      const p = toW(HF, a, bTop - s0);
      const q = toW(HF, a, bTop - s1);
      const p2 = toW(HF, a + 0.35, bTop - s0);
      const q2 = toW(HF, a + 0.35, bTop - s1);
      w.quad([p[0], y0 + 0.2, p[1]], [q[0], y1 + 0.2, q[1]], [q2[0], y1 + 0.2, q2[1]], [p2[0], y0 + 0.2, p2[1]], [0, 1, 0]);
    }
    bag.add(M('precinct.concrete'), w.build());
  };
  cheek(a0 - 0.35);
  cheek(a1);

  // switchback slope south of the hotel's east block (two runs at about 1:11)
  const ramp = new Tris();
  const walls = M('precinct.concrete');
  const APRON = 0.09; // top of the paving at the foot of the gate
  // Each lane: its edges b0 (outer, south) and b1, and its profile [a, y]. The lower lane is down
  // on the paving at the foot of the gate by a = 26 and runs level from there to the flank of the
  // stair; on that stretch (`open`: from this point of the profile on) it has no outer wall.
  const lanes = [
    { b0: -41.3, b1: -38.9, prof: [[26.0, Y_PLAZA], [1.0, Y_PLAZA / 2]] },
    { b0: -44.2, b1: -41.8, prof: [[1.0, Y_PLAZA / 2], [26.0, APRON], [28.5, APRON]], open: 1 },
  ];
  for (const ln of lanes) {
    const p = (a, b, y) => {
      const q = toW(HF, a, b);
      return [q[0], y, q[1]];
    };
    const sides = [[ln.b0, -0.25], [ln.b1, 0.25]];
    const walled = (db, k) => !(db < 0 && ln.open !== undefined && k >= ln.open);
    const w = new Tris();
    for (let k = 0; k < ln.prof.length - 1; k++) {
      const [aF, yF] = ln.prof[k];
      const [aT, yT] = ln.prof[k + 1];
      ramp.quad(p(aF, ln.b0, yF), p(aT, ln.b0, yT), p(aT, ln.b1, yT), p(aF, ln.b1, yF), [0, 1, 0]);
      // side walls down to the ground with a low upstand: outer face, top, and the face toward the
      // lane (without it the ground beside the slope showed through under the top)
      for (const [b, db] of sides) {
        if (!walled(db, k)) continue;
        const out = db < 0 ? SOUTH : NORTH;
        w.quad(p(aF, b + db, 0), p(aT, b + db, 0), p(aT, b + db, yT + 0.15), p(aF, b + db, yF + 0.15), [out[0], 0, out[1]]);
        w.quad(p(aF, b, yF + 0.15), p(aT, b, yT + 0.15), p(aT, b + db, yT + 0.15), p(aF, b + db, yF + 0.15), [0, 1, 0]);
        w.quad(p(aF, b, yF), p(aT, b, yT), p(aT, b, yT + 0.15), p(aF, b, yF + 0.15), [-out[0], 0, -out[1]]);
      }
    }
    // rails on both walls, and the end of the outer wall where the lower lane opens
    for (const [b, db] of sides) {
      const pts = ln.prof.filter((q, k) => k === 0 || walled(db, k - 1));
      rails.run(pts.map(([a, y]) => p(a, b + db / 2, y + 0.15)), { h: 0.95 });
      if (pts.length < ln.prof.length) {
        const [a, y] = pts[pts.length - 1];
        w.quad(p(a, b, 0), p(a, b + db, 0), p(a, b + db, y + 0.15), p(a, b, y + 0.15), [WEST[0], 0, WEST[1]]);
      }
    }
    bag.add(walls, w.build());
  }
  bag.add(M('precinct.paver'), ramp.build());
  // Paving at the foot of the gate. The lower flights and the lower lane stand outside the surveyed
  // site outline, where the precinct has no ground of its own: they stood in the vacant lot and on the
  // public footpaths that meet under the stair. (APRON: above those paths, below the first tread.)
  bag.add(M('precinct.groundPaving'), prism([toW(HF, 24.0, lanes[1].b0), toW(HF, a1 + 1.0, lanes[1].b0), toW(HF, a1 + 1.0, bTop - 14.8), toW(HF, 24.0, bTop - 14.8)], 0, APRON, { bottom: false }));
  // The terrace beside the stair's upper flight and the top landing of the slope ended in the open
  // above the flight and above the lower lane: a kerb on both, and one railing along them that
  // carries on the railing of the upper lane's outer wall.
  // (the kerb's face stands 5 mm behind the face of the cheek wall, which it meets at the stair head)
  L.add(walls, lbox(a0 - 0.25, a0 - 0.005, Y_PLAZA, Y_PLAZA + 0.15, lanes[0].b0, bTop - 0.1));
  L.add(walls, lbox(26.0, a0, 0, Y_PLAZA + 0.15, lanes[0].b0 - 0.25, lanes[0].b0));
  rails.run([toW(HF, 26.0, lanes[0].b0 - 0.125), toW(HF, a0 - 0.125, lanes[0].b0 - 0.125), toW(HF, a0 - 0.125, bTop - 0.15)].map((q) => [q[0], Y_PLAZA + 0.15, q[1]]), { h: 0.95 });
  // Under that kerb the terrace's edge was open to the space below the plaza: the cheek wall of the
  // stair follows the flight down, and nothing stood between its top and the paving.
  {
    const fall = (Y_PLAZA - pp.pts[1][1]) / pp.pts[1][0]; // of the upper flight, per metre of run
    const sEnd = bTop + 38.7; // where the slope's top landing takes over
    const at = (s, y) => {
      const q = toW(HF, a0, bTop - s);
      return [q[0], y, q[1]];
    };
    bag.add(walls, new Tris().triN(at(0.2 / fall, Y_PLAZA), at(sEnd, Y_PLAZA + 0.2 - sEnd * fall), at(sEnd, Y_PLAZA), [WEST[0], 0, WEST[1]]).build());
  }
  // turning landing at the east end and the top landing beside the terrace
  L.add(M('precinct.paver'), lbox(-1.6, 1.0, Y_PLAZA / 2 - 0.3, Y_PLAZA / 2, -44.2, -38.9));
  L.add(walls, lbox(-1.85, -1.6, 0, Y_PLAZA / 2 + 0.15, -44.45, -38.65));
  L.add(walls, lbox(-1.85, 1.0, 0, Y_PLAZA / 2 + 0.15, -44.45, -44.2));
  L.add(M('precinct.paver'), lbox(26.0, 28.5, Y_PLAZA - 0.3, Y_PLAZA, -41.3, -38.7));
  L.add(walls, lbox(26.0, 28.5, 0, Y_PLAZA - 0.3, -41.3, -38.7));
  rails.run([toW(HF, -1.72, -44.3), toW(HF, -1.72, -38.8)].map((p) => [p[0], Y_PLAZA / 2 + 0.15, p[1]]), { h: 0.95 });

  // small stair from the south terrace (+5.0) up to the Arena Deck at the hotel's south-east corner
  {
    const n2 = 15;
    // (14 treads of 0.30 m: the flight ends on the terrace edge at a = 4.2)
    const prof2 = { yTop: Y_DECK, n: n2, r: (Y_DECK - Y_PLAZA) / n2, t: 0.3 };
    const topLine = [toW(HF, 0.0, HSTAIR.b1), toW(HF, 0.0, HSTAIR.b0)];
    const st = stairBand(topLine, [WEST], { ...prof2, nosing: 0.04 });
    bag.add(granite, st.treads, 3);
    bag.add(granite, st.risers, 3);
    const pp2 = stairProfile(prof2);
    // plain handrail on the hotel side
    {
      const p = toW(HF, 0, HSTAIR.b1 - HSTAIR.railIn);
      rails.run(pp2.pts.map(([d, y]) => [p[0] + WEST[0] * d, y, p[1] + WEST[1] * d]), { h: 0.95, handrail: true, post: 1.2, level: 3, sink: prof2.r });
    }
    // The flight was treads and risers only: open at both flanks and from below, with a bare
    // handrail above the slope. Cheek walls 0.3 m wide now stand on both flanks, from the plate under
    // the flight to a kerb's height above the pitch line. The south one faces the slope (a drop of up
    // to 4.8 m) and carries a baluster railing from the deck's railing to the terrace's; the north
    // one fills the slot along the hotel's wall. A wall closes the head end under the deck's edge.
    const yB = Y_PLAZA - SLAB;
    const run = pp2.pts[pp2.pts.length - 1][0];
    const P3 = (a, b, y) => {
      const q = toW(HF, a, b);
      return [q[0], y, q[1]];
    };
    const ck = new Tris();
    const bS2 = HSTAIR.b0 - 0.3;
    const bN2 = HSTAIR.b1 + 0.3;
    for (const [bIn, bOut] of [[HSTAIR.b0, bS2], [HSTAIR.b1, bN2]]) {
      const out = bOut < bIn ? SOUTH : NORTH;
      ck.quad(P3(0, bOut, yB), P3(run, bOut, yB), P3(run, bOut, Y_PLAZA + KERB), P3(0, bOut, Y_DECK + KERB), [out[0], 0, out[1]]);
      ck.quad(P3(0, bIn, yB), P3(run, bIn, yB), P3(run, bIn, Y_PLAZA + KERB), P3(0, bIn, Y_DECK + KERB), [-out[0], 0, -out[1]]);
      ck.quad(P3(0, bIn, Y_DECK + KERB), P3(run, bIn, Y_PLAZA + KERB), P3(run, bOut, Y_PLAZA + KERB), P3(0, bOut, Y_DECK + KERB), [0, 1, 0]);
      ck.quad(P3(run, bIn, yB), P3(run, bOut, yB), P3(run, bOut, Y_PLAZA + KERB), P3(run, bIn, Y_PLAZA + KERB), [WEST[0], 0, WEST[1]]);
    }
    ck.quad(P3(0, bS2, yB), P3(0, bN2, yB), P3(0, bN2, Y_DECK - FASCIA), P3(0, bS2, Y_DECK - FASCIA), [EAST[0], 0, EAST[1]]);
    bag.add(M('precinct.concrete'), ck.build(), 3);
    rails.run([P3(0, HSTAIR.b0 - 0.15, Y_DECK + KERB), P3(run, HSTAIR.b0 - 0.15, Y_PLAZA + KERB)], { h: 1.0, level: 3 });
    L.add(M('precinct.deckSoffit'), lbox(0, 4.2, Y_PLAZA - SLAB, Y_PLAZA - SLAB + 0.02, -38.7, -HILTON.eastBlockDepth), 1);
  }
  bag.absorb(L, HF);
}

// --- West Gate: stairs down to the street beside the landing of the city footbridge -------------
function westGate(bag, rails) {
  const granite = M('precinct.granite');
  // stair along the north face of K Tower, descending west (OSM way 1211706029, 29.8 m)
  const n = 32;
  const r = Y_PLAZA / n;
  const prof = { yTop: Y_PLAZA, n, r, t: 0.32, landings: { 11: 1.8, 22: 1.8 } };
  const { aTop, bS, bN } = WGATE;
  const top = [toW(HF, aTop, bS), toW(HF, aTop, bN)];
  const s = stairBand(top, [WEST], { ...prof, nosing: 0.05 });
  bag.add(granite, s.treads);
  bag.add(granite, s.risers);
  bag.add(M('precinct.graniteNosing'), s.nosings);
  const pp = stairProfile(prof);
  // (the tower-side railing stands clear of the stone bases of the tower's piers, 0.3 m deep)
  for (const b of [bS + 0.45, (bS + bN) / 2, bN - 0.15]) {
    const p = toW(HF, aTop, b);
    rails.run(pp.pts.map(([d, y]) => [p[0] + WEST[0] * d, y, p[1] + WEST[1] * d]), { h: 0.95, handrail: b === (bS + bN) / 2, post: 1.3, sink: r });
  }
  // solid white flank on the street side
  const w = new Tris();
  for (let i = 0; i < pp.pts.length - 1; i++) {
    const [s0, y0] = pp.pts[i];
    const [s1, y1] = pp.pts[i + 1];
    const p = toW(HF, aTop + s0, bN);
    const q = toW(HF, aTop + s1, bN);
    w.quad([p[0], 0, p[1]], [q[0], 0, q[1]], [q[0], y1, q[1]], [p[0], y0, p[1]], [NORTH[0], 0, NORTH[1]]);
  }
  bag.add(M('precinct.podiumWall'), w.build(), 1);
  // landing between the plaza edge and the stair head. It stops at the plaza edge: laid over the
  // plaza's own paving, two floors at one height flicker.
  const wg = toW(HF, 89.1, 3.4);
  const wgIn = toW(HF, 84.3, 12.5);
  const iw = PLAZA_RING.findIndex((q) => dist2(q, wg) < 0.05);
  const towerSide = [PLAZA_RING[(iw + 1) % PLAZA_RING.length], PLAZA_RING[(iw + PLAZA_RING.length - 1) % PLAZA_RING.length]].find((q) => dist2(q, wgIn) > 0.05);
  const edge = unit2(wg, towerSide);
  // (its side stands 1 cm in front of the top riser of the stair, not in its plane)
  const lip = (q) => [q[0] + WEST[0] * 0.01, q[1] + WEST[1] * 0.01];
  bag.add(M('precinct.paver'), prism([lineHit(wg, edge, top[0], WEST), lip(top[0]), lip(top[1]), lineHit(wg, edge, top[1], WEST)], Y_PLAZA - 0.3, Y_PLAZA));

  // second stair on the north side of the footbridge, down to the perimeter road (OSM way 1211707833)
  const e = unit2(wg, wgIn);
  const out = [e[1], -e[0]][0] * WEST[0] + [e[1], -e[0]][1] * WEST[1] > 0 ? [e[1], -e[0]] : [-e[1], e[0]];
  const t0 = [wg[0] + e[0] * WGATE.stair2[0], wg[1] + e[1] * WGATE.stair2[0]];
  const t1 = [wg[0] + e[0] * WGATE.stair2[1], wg[1] + e[1] * WGATE.stair2[1]];
  const prof2 = { yTop: Y_PLAZA, n, r, t: 0.3, landings: { 11: 1.6, 22: 1.6 } };
  const s2 = stairBand([t0, t1], [out], { ...prof2, nosing: 0.05 });
  bag.add(granite, s2.treads);
  bag.add(granite, s2.risers);
  bag.add(M('precinct.graniteNosing'), s2.nosings);
  const pp2 = stairProfile(prof2);
  const w2 = new Tris();
  for (const [q, sgn] of [[t0, -1], [t1, 1]]) {
    rails.run(pp2.pts.map(([d, y]) => [q[0] + out[0] * d - e[0] * sgn * WGATE.railIn, y, q[1] + out[1] * d - e[1] * sgn * WGATE.railIn]), { h: 0.95, sink: r });
    for (let i = 0; i < pp2.pts.length - 1; i++) {
      const [s0, y0] = pp2.pts[i];
      const [s1, y1] = pp2.pts[i + 1];
      const A = [q[0] + out[0] * s0, q[1] + out[1] * s0];
      const B = [q[0] + out[0] * s1, q[1] + out[1] * s1];
      w2.quad([A[0], 0, A[1]], [B[0], 0, B[1]], [B[0], y1, B[1]], [A[0], y0, A[1]], [e[0] * sgn, 0, e[1] * sgn]);
    }
  }
  bag.add(M('precinct.podiumWall'), w2.build(), 1);
  // Paving under the foot of this stair. The foot stands on the site outline, where the precinct's
  // ground paving stops 0.3 m short of the public sidewalk: bare ground showed in between. (1 cm
  // under the ground paving, so inside the outline it stays out of sight.)
  {
    const run2 = pp2.pts[pp2.pts.length - 1][0];
    const wid = dist2(t0, t1);
    const at = (u, v) => [t0[0] + e[0] * u + out[0] * v, t0[1] + e[1] * u + out[1] * v];
    bag.add(M('precinct.groundPaving'), prism([at(-1.4, run2 - 1.0), at(wid + 0.6, run2 - 1.0), at(wid + 0.6, run2 + 1.6), at(-1.4, run2 + 1.6)], 0, 0.04, { bottom: false, sides: false }), 1);
  }
}

// --- East Gate: stair along the outside of the deck prow down to the street -----------------------
function eastGate(bag, rails) {
  const granite = M('precinct.granite');
  // runs from the East Gate end of the deck toward the stage end, along the flank (OSM way 1211706837)
  const end = PROW[PROW.length - 1];
  const d = unit2(end, DECK_FL); // toward the building
  const along = [d[1], -d[0]]; // toward the stage end (rotate)
  const dir = along[1] < 0 ? along : [-along[0], -along[1]];
  const n = 44;
  const prof = { yTop: Y_DECK, n, r: Y_DECK / n, t: 0.3, landings: { 15: 1.6, 30: 1.6 } };
  const [a, b] = EGATE.head.map((s) => [end[0] + d[0] * s, end[1] + d[1] * s]);
  const s = stairBand([a, b], [dir], { ...prof, nosing: 0.05 });
  bag.add(granite, s.treads, 3);
  bag.add(granite, s.risers, 3);
  const pp = stairProfile(prof);
  for (const p of [a, b]) rails.run(pp.pts.map(([q, y]) => [p[0] + dir[0] * q, y, p[1] + dir[1] * q]), { h: 0.95, sink: prof.r });
  const w = new Tris();
  for (const p of [a, b]) {
    for (let i = 0; i < pp.pts.length - 1; i++) {
      const [s0, y0] = pp.pts[i];
      const [s1, y1] = pp.pts[i + 1];
      const P0 = [p[0] + dir[0] * s0, p[1] + dir[1] * s0];
      const P1 = [p[0] + dir[0] * s1, p[1] + dir[1] * s1];
      w.quad([P0[0], 0, P0[1]], [P1[0], 0, P1[1]], [P1[0], y1, P1[1]], [P0[0], y0, P0[1]], p === a ? [-d[0], 0, -d[1]] : [d[0], 0, d[1]]);
    }
  }
  bag.add(M('precinct.podiumWall'), w.build(), 1);
}

// --- brick lift towers ---------------------------------------------------------------------------
function liftTowers(bag, ctx) {
  const brick = M('precinct.brick');
  const dark = M('precinct.darkMetal');
  const glass = M('precinct.liftGlass');
  // North lift (OSM node 11225961510): plain brick box, 7 x 5 m, ground to +12.6
  {
    const f = frame(FACET_L.c[0], FACET_L.c[1], FACET_L.d[0], FACET_L.d[1]); // b = −offset
    const L = new Bag();
    const t0 = LIFT_N.t;
    const t1 = LIFT_N.t + LIFT_N.len;
    const b0 = -LIFT_N.off1;
    const b1 = -LIFT_N.off0;
    L.add(brick, lbox(t0, t1, 0, LIFT_N.top, b0, b1));
    L.add(dark, lbox(t0 - 0.12, t1 + 0.12, LIFT_N.top, LIFT_N.top + 0.18, b0 - 0.12, b1 + 0.12));
    // lift doors toward the deck (inner side) and a canopy; ground-level door toward the garden
    L.add(dark, lbox(t0 + 2.3, t0 + 4.7, Y_DECK, Y_DECK + 2.3, b1, b1 + 0.06), 3);
    L.add(dark, lbox(t0 + 1.9, t0 + 5.1, Y_DECK + 2.5, Y_DECK + 2.62, b1, b1 + 1.4), 3);
    L.add(glass, lbox(t0 + 2.5, t0 + 3.4, Y_DECK + 0.1, Y_DECK + 2.15, b1 + 0.06, b1 + 0.09), 3);
    L.add(glass, lbox(t0 + 3.6, t0 + 4.5, Y_DECK + 0.1, Y_DECK + 2.15, b1 + 0.06, b1 + 0.09), 3);
    L.add(dark, lbox(t0 + 2.3, t0 + 4.7, 0, 2.5, b0 - 0.06, b0), 1);
    L.add(dark, lbox(t0 + 1.6, t0 + 5.4, 2.6, 2.75, b0 - 1.6, b0), 1);
    // warm wash on the brick at night
    L.add(E('precinct.liftGlow'), lbox(t0 + 0.6, t1 - 0.6, 0.6, 0.72, b0 - 0.12, b0 - 0.04), 1);
    bag.absorb(L, f);
  }
  // small brick lift pavilions with a dark pyramid roof and glazed doors: West, South, East
  const small = (x, z, rotY, yBase, level) => {
    const f = frame(x, z, Math.cos(rotY), -Math.sin(rotY));
    const L = new Bag();
    const top = yBase + 4.4;
    L.add(brick, lbox(-1.7, 1.7, 0, top, -1.7, 1.7));
    L.add(M('precinct.stoneBase'), lbox(-1.8, 1.8, top, top + 0.25, -1.8, 1.8));
    L.add(glass, lbox(-0.9, 0.9, yBase + 0.05, yBase + 2.4, 1.7, 1.74), level);
    L.add(dark, lbox(-1.05, 1.05, yBase + 2.4, yBase + 2.6, 1.7, 1.78), level);
    L.add(dark, lbox(-0.9, 0.9, 0.05, 2.4, -1.74, -1.7), 1);
    bag.absorb(L, f);
    // pyramid roof
    const o = [toW(f, -1.95, -1.95), toW(f, 1.95, -1.95), toW(f, 1.95, 1.95), toW(f, -1.95, 1.95)];
    const c = toW(f, 0, 0);
    const i = o.map(() => c);
    bag.add(M('hilton.mansard'), band(o, top + 0.25, i, top + 1.5));
  };
  const w = toW(HF, LIFT_W.a, LIFT_W.b);
  small(w[0], w[1], HF.rotY + Math.PI, Y_PLAZA);
  const sC = toW(HF, (LIFT_S.a0 + LIFT_S.a1) / 2, (LIFT_S.b0 + LIFT_S.b1) / 2);
  small(sC[0], sC[1], HF.rotY, Y_PLAZA);
  const fe = Math.atan2(-(DECK_FL[1] - PROW[PROW.length - 1][1]), DECK_FL[0] - PROW[PROW.length - 1][0]);
  small(LIFT_E[0], LIFT_E[1], fe, Y_DECK, 3);
}

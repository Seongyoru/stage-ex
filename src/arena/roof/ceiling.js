// The ceiling surface (underside of the roof build-up) and the closures between the truss zone
// and the hall walls. Along the flanks the roof lid of arena/exterior is narrower than the hall
// (layout.js, lidY): there the closure wall ends under the perimeter band, and a soffit and an
// inclined plate parallel to the roof skirt carry it up to the edge of the ceiling.
import { FLANK_NORMAL } from '../../core/envelope.js';
import {
  Z0,
  PANEL,
  STAGE_CLOSURE_Z,
  REAR_CLOSURE_Z,
  SHOULDER_Z,
  SIN_W,
  COS_W,
  ceilingY,
  bottomY,
  trussBottomY,
  hallW,
  crownHalf,
  lidEdge,
  lidY,
  lidPlaneX,
} from './layout.js';

const SLAB = 0.12; // thin concrete panel under the double folded-plate roof
const WALL_T = 0.2;
const DROP = 0.6; // closures start this far below the bottom-chord plane
const DROP_REAR = 1.3; // behind the last rows of the Upper Stand they come down further

/**
 * Stations of the ceiling mesh: every half panel, plus the shoulder and both ends. Just behind
 * the shoulder the rear diagonal turns in under the roof lid: closely spaced stations there.
 */
function ceilingStations() {
  const zs = [STAGE_CLOSURE_Z, REAR_CLOSURE_Z, SHOULDER_Z];
  for (let j = 0; Z0 + (j * PANEL) / 2 < REAR_CLOSURE_Z; j++) zs.push(Z0 + (j * PANEL) / 2);
  for (let d = 0.2; d < 1.5; d += 0.2) zs.push(SHOULDER_Z + d);
  return [...new Set(zs.map((z) => +z.toFixed(4)))].sort((a, b) => a - b);
}

/** Half width of the ceiling at station z: the hall, or what the roof lid leaves at ceiling level. */
function ceilW(z) {
  const y = ceilingY(lidEdge(z), z) + SLAB;
  return Math.min(hallW(z), lidPlaneX(z, y, -1), lidPlaneX(z, y, 1));
}

/** Five ribs across the hall at station z: edge, crown edge, axis, crown edge, edge. */
function ribs(z) {
  const w = ceilW(z);
  const c = Math.min(crownHalf(z), w);
  return [-w, -c, 0, c, w];
}

export function buildCeiling(buf) {
  const zs = ceilingStations();
  for (let i = 0; i < zs.length - 1; i++) {
    const za = zs[i];
    const zb = zs[i + 1];
    const ra = ribs(za);
    const rb = ribs(zb);
    for (let k = 0; k < 4; k++) {
      if (ra[k + 1] - ra[k] < 1e-4 && rb[k + 1] - rb[k] < 1e-4) continue;
      const corners = [
        [ra[k], za],
        [ra[k + 1], za],
        [rb[k + 1], zb],
        [rb[k], zb],
      ];
      const yb = corners.map(([x, z]) => ceilingY(x, z));
      const yt = yb.map((y) => y + SLAB);
      buf.slab(corners, yb, yt, { sides: false });
    }
  }
}

export function buildClosures(buf) {
  const zs = ceilingStations();
  // (the side walls always overlap the top of the hall walls, also where the bottom-chord plane
  // is lifted over the top rows of the Upper Stand wings)
  const low = (x, z, rear = false) => (rear ? bottomY(x, z) - DROP_REAR : Math.min(bottomY(x, z) - DROP, trussBottomY(z) - 0.35));
  const high = (x, z) => ceilingY(x, z) + SLAB;
  // soffit under the band and inclined plate from there to the edge of the ceiling, at station z
  // on side s, for a closure wall that ends at level t
  const fold = (z, s, t) => {
    const w = hallW(z);
    const c = ceilW(z);
    return { xo: s * (w + 0.05), xb: s * Math.min(w + 0.05, lidPlaneX(z, t, s)), xc: s * c, yc: high(s * c, z) };
  };
  // side walls and rear diagonals, both sides
  for (const s of [-1, 1]) {
    for (let i = 0; i < zs.length - 1; i++) {
      const za = zs[i];
      const zb = zs[i + 1];
      const side = zb <= SHOULDER_Z + 1e-3;
      // outward normal: flank normal on the side walls, wing-facet normal on the rear diagonals
      const nx = (side ? FLANK_NORMAL[0] : SIN_W) * s;
      const nz = side ? FLANK_NORMAL[1] : COS_W;
      const a = [s * hallW(za), za];
      const b = [s * hallW(zb), zb];
      const ao = [a[0] + nx * WALL_T, a[1] + nz * WALL_T];
      const bo = [b[0] + nx * WALL_T, b[1] + nz * WALL_T];
      const ia = s * (hallW(za) - 0.3);
      const ib = s * (hallW(zb) - 0.3);
      const la = low(ia, za, !side);
      const lb = low(ib, zb, !side);
      const ha = high(a[0], za);
      const hb = high(b[0], zb);
      // the wall stays under the roof lid of arena/exterior (under the perimeter band on the flanks)
      const ta = Math.min(ha, lidY(ao[0], ao[1]), lidY(ao[0], za));
      const tb = Math.min(hb, lidY(bo[0], bo[1]), lidY(bo[0], zb));
      if (ta > la || tb > lb) buf.slab([a, b, bo, ao], [la, lb, lb, la], [Math.max(ta, la), Math.max(tb, lb), Math.max(tb, lb), Math.max(ta, la)]);
      if (ta > ha - 1e-3 && tb > hb - 1e-3) continue;
      const A = fold(za, s, ta);
      const B = fold(zb, s, tb);
      buf.slab([[A.xb, za], [B.xb, zb], [B.xo, zb], [A.xo, za]], [ta - SLAB, tb - SLAB, tb - SLAB, ta - SLAB], [ta, tb, tb, ta]);
      buf.slab([[A.xc, za], [B.xc, zb], [B.xb, zb], [A.xb, za]], [A.yc - WALL_T, B.yc - WALL_T, tb - WALL_T, ta - WALL_T], [A.yc, B.yc, tb, ta]);
    }
  }
  // stage end and rear centre
  for (const [z, dir] of [
    [STAGE_CLOSURE_Z, -1],
    [REAR_CLOSURE_Z, 1],
  ]) {
    const r = ribs(z);
    const zi = z - dir * 0.3;
    const w = hallW(z);
    const narrow = w - r[4] > 1e-3; // the roof lid is narrower than the hall here: the ends follow the fold of the side closures
    const cl = (x) => Math.max(-hallW(zi) + 0.3, Math.min(hallW(zi) - 0.3, x));
    const rr = dir > 0;
    const piece = (x0, x1, t0, t1) => {
      const corners = [
        [x0, z],
        [x1, z],
        [x1, z + dir * WALL_T],
        [x0, z + dir * WALL_T],
      ];
      buf.slab(corners, [low(cl(x0), zi, rr), low(cl(x1), zi, rr), low(cl(x1), zi, rr), low(cl(x0), zi, rr)], [t0, t1, t1, t0]);
    };
    for (let k = 0; k < 4; k++) {
      if (r[k + 1] - r[k] < 1e-4) continue;
      const x0 = r[k] - (k === 0 && !narrow ? WALL_T : 0);
      const x1 = r[k + 1] + (k === 3 && !narrow ? WALL_T : 0);
      piece(x0, x1, high(r[k], z), high(r[k + 1], z));
    }
    if (!narrow) continue;
    for (const s of [-1, 1]) {
      const xo = s * (w + WALL_T);
      const t = Math.min(high(s * w, z), lidY(xo, z), lidY(xo, z + dir * WALL_T));
      const F = fold(z, s, t);
      piece(F.xc, F.xb, F.yc, t);
      piece(F.xb, xo, t, t);
    }
  }
}

// Trees: surveyed positions (OpenStreetMap natural=tree, 300 m around the arena) plus the
// procedural street and park trees baked by tools/bake-ground.mjs. Three low-poly species,
// instanced: 0 zelkova-like street tree (vase crown), 1 round evergreen, 2 conifer.
import * as THREE from 'three';
import { metricUV, merge } from '../../core/geom.js';
import { GROUND } from '../data/ground-data.js';
import { DISC, liftAt, rng, discR, Y, unflat, densify, pointInRing, distToSeg } from './util.js';
import { TDECK } from '../precinct/layout.js';

const SITE = 'site';

function blob(rand, rx, ry, rz, cy, detail, jitter) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position;
  // jitter per unique direction so that the faceted crown stays closed
  const seen = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    let s = seen.get(k);
    if (s === undefined) seen.set(k, (s = 1 + (rand() - 0.5) * jitter));
    // flatten the underside a little
    const y = p.getY(i);
    const f = y < -0.3 ? 0.82 : 1;
    p.setXYZ(i, p.getX(i) * rx * s * f, y * ry * s + cy, p.getZ(i) * rz * s * f);
  }
  return metricUV(g);
}
function trunk(r0, r1, h, sides = 6) {
  const g = new THREE.CylinderGeometry(r1, r0, h, sides, 1, true);
  g.translate(0, h / 2, 0);
  return metricUV(g);
}
function cone(r, h, y0, sides = 8) {
  const g = new THREE.ConeGeometry(r, h, sides, 1, false);
  g.translate(0, y0 + h / 2, 0);
  return metricUV(g);
}

// Surveyed trees stand at the real kerb, and the modelled carriageways are a little wider than the
// real ones: about one tree in eight stood in the asphalt, up to 0.8 m from the kerb. A trunk that
// touches a carriageway or its kerb stone is moved straight away from the road's centre line to
// BEHIND the edge of the carriageway (onto the sidewalk, the median or the verge). A tree that
// cannot be freed that way (inside a junction) is left out.
const TOUCH = 0.2; // trunk centre closer than this to the edge of a carriageway: on the asphalt or the kerb stone
const BEHIND = 0.6;
function carriageways() {
  const site = unflat(GROUND.site);
  const segs = [];
  for (const r of GROUND.roads) {
    const p = densify(unflat(r.pts), 3);
    for (let k = 0; k < p.length - 1; k++) {
      // (no carriageway is built inside the site: see roads.js)
      if (pointInRing((p[k][0] + p[k + 1][0]) / 2, (p[k][1] + p[k + 1][1]) / 2, site)) continue;
      segs.push([p[k][0], p[k][1], p[k + 1][0] - p[k][0], p[k + 1][1] - p[k][1], r.w / 2]);
    }
  }
  return segs;
}
/** [x, z] clear of every carriageway, or null. */
function offTheRoad(segs, x, z) {
  for (let pass = 0; pass < 4; pass++) {
    let worst = null;
    for (const [ax, az, dx, dz, half] of segs) {
      if (Math.abs(x - ax) > 40 || Math.abs(z - az) > 40) continue;
      const l2 = dx * dx + dz * dz;
      const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
      const px = ax + t * dx;
      const pz = az + t * dz;
      const dist = Math.hypot(x - px, z - pz);
      if (dist - half < TOUCH && (!worst || dist - half < worst.dist - worst.half)) worst = { px, pz, dist, half };
    }
    if (!worst) return [x, z];
    if (worst.dist < 1e-6) return null;
    const k = (worst.half + BEHIND) / worst.dist;
    x = worst.px + (x - worst.px) * k;
    z = worst.pz + (z - worst.pz) * k;
  }
  return null;
}
// Footbridges pass 5 to 6 m above the street, lower than the trees are tall: a surveyed tree whose
// trunk stands under one would grow through its deck, so it is left out. (The skywalks of this module
// and the city footbridge to the West Gate, which the precinct builds.)
const UNDER = 0.5; // margin beside the deck
function footbridges() {
  const out = GROUND.skywalks.map((s) => ({ pts: unflat(s.pts), half: s.w / 2 }));
  out.push({ pts: TDECK.line, half: TDECK.width / 2 + 0.3 });
  return out;
}
const underBridge = (decks, x, z) => decks.some(({ pts, half }) => pts.some((p, k) => k > 0 && distToSeg(x, z, pts[k - 1], p) < half + UNDER));
/** The trees that are built: [x, z, species, scale]. */
export function treeSites() {
  const t = GROUND.trees;
  const segs = carriageways();
  const decks = footbridges();
  const out = [];
  for (let i = 0; i < t.length; i += 4) {
    if (discR(t[i], t[i + 1]) > DISC.radius - 2.5) continue;
    const p = offTheRoad(segs, t[i], t[i + 1]);
    if (p && !underBridge(decks, p[0], p[1])) out.push([p[0], p[1], t[i + 2], t[i + 3]]);
  }
  return out;
}

export function buildTrees(M, quality = 'high') {
  const group = new THREE.Group();
  group.name = 'trees';
  const rand = rng(8151);
  const detail = quality === 'low' ? 0 : 1;
  const species = [
    {
      name: 'zelkova',
      trunk: trunk(0.17, 0.1, 3.0),
      crown: merge([blob(rand, 2.1, 1.9, 2.1, 4.6, detail, 0.3), blob(rand, 1.5, 1.3, 1.5, 5.9, 0, 0.25)]),
      material: M.crownA,
      tint: ['#6C9A45', '#7BA650', '#5F8E3F', '#84A84E'],
    },
    {
      name: 'evergreen',
      trunk: trunk(0.2, 0.13, 2.2),
      crown: blob(rand, 2.5, 2.1, 2.5, 3.9, detail, 0.28),
      material: M.crownB,
      tint: ['#467A3A', '#3F6F35', '#52853F'],
    },
    {
      name: 'conifer',
      trunk: trunk(0.16, 0.1, 1.5),
      crown: merge([cone(1.55, 3.6, 1.2), cone(1.05, 3.0, 3.6)]),
      material: M.crownC,
      tint: ['#33603C', '#2C5636', '#3B6A42'],
    },
  ];
  const lists = [[], [], []];
  for (const [x, z, k, s] of treeSites()) lists[k].push([x, z, s]);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const col = new THREE.Color();
  species.forEach((sp, k) => {
    const list = lists[k];
    if (!list.length) return;
    const trunks = new THREE.InstancedMesh(sp.trunk, M.trunk, list.length);
    const crowns = new THREE.InstancedMesh(sp.crown, sp.material, list.length);
    list.forEach(([x, z, s], i) => {
      const lift = liftAt(x, z);
      q.setFromAxisAngle(up, rand() * Math.PI * 2);
      pos.set(x, lift > 0 ? lift + Y.walk : 0, z);
      const sy = s * (0.9 + rand() * 0.25);
      scl.set(s, sy, s);
      m4.compose(pos, q, scl);
      trunks.setMatrixAt(i, m4);
      crowns.setMatrixAt(i, m4);
      col.set(sp.tint[Math.floor(rand() * sp.tint.length)]);
      col.offsetHSL(0, (rand() - 0.5) * 0.06, (rand() - 0.5) * 0.05);
      // instance colours multiply the material colour: express the tint relative to it
      const base = sp.material.color;
      crowns.setColorAt(i, new THREE.Color(col.r / Math.max(base.r, 1e-3), col.g / Math.max(base.g, 1e-3), col.b / Math.max(base.b, 1e-3)));
    });
    for (const [m, name] of [[trunks, `tree trunks (${sp.name})`], [crowns, `tree crowns (${sp.name})`]]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.name = name;
      m.userData.layer = SITE;
      m.castShadow = true;
      m.receiveShadow = true;
      group.add(m);
    }
  });
  return group;
}

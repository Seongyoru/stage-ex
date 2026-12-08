// Music Terrace precinct around K-Arena Yokohama: Arena Deck (+7.27, LEVEL 3), lower plaza
// (+5.0), Big Steps, gates, slopes and lift towers, the sky-bridge to the hotel, the
// Takashima Suisaisen Deck footbridge, Hilton Yokohama, K Tower Yokohama, the low-rise
// annex, the tents and the outdoor furniture.
//
// Facts: research/00-consolidated.md §2.3, §2.4, §3.2, §9.1, §10; research/exterior-site.md
// §7, §8; research/geo-data.md §3, §6; research/model-spec.json (site, neighbours, props).
// Layout constants (all in the WORLD frame) live in ./precinct/layout.js.
import * as THREE from 'three';
import { Bag, Railings, LAYER } from './precinct/kit.js';
import { M, E, EMISSIVE_IDS } from './precinct/mats.js';
import { buildDecks } from './precinct/decks.js';
import { buildStairs } from './precinct/stairs.js';
import { buildHilton } from './precinct/hilton.js';
import { buildKTower } from './precinct/ktower.js';
import { buildAnnex } from './precinct/annex.js';
import { buildBridges } from './precinct/bridges.js';
import { buildTents } from './precinct/tents.js';
import { buildFurniture, PROP_SLOTS as SLOTS } from './precinct/furniture.js';
import { ARENA_STREET, STREET_FACILITY_DOORS, doorPlace, streetDoor } from '../core/arenaStreet.js';
import { EAST, H, HILTON, KTOWER, NGATE, NORTH, P, PAVILION, WEST, Y_PLAZA } from './precinct/layout.js';

/**
 * Positions of the simple stand-in props, so generated 3D props can replace them later:
 * [{ type, x, y, z, rotY }] in world metres (y = the surface the prop stands on).
 */
export const PROP_SLOTS = SLOTS;

/**
 * Where the public facilities of the precinct are, for the facility markers of the app (same
 * shape as group.userData.info.facilities of arena/structure): a point at floor level and the
 * plan direction the facility faces.
 *
 * Modelled places:
 *  - the men's toilets under the North Gate stair (this module; the women's, on the other side
 *    of the stair, are `modelled: false`);
 *  - the three outdoor locker rooms and the outdoor toilets of "Arena Street", the deck-level
 *    walk along both flanks and round the stage end (built by arena/exterior from
 *    core/arenaStreet.js). Each marker stands on a door of that table: STREET_FACILITY_DOORS
 *    names the door (the middle door of each locker room, the toilet doorway), doorPlace()
 *    gives the middle of the door on the wall face and the direction it faces. Which facility
 *    is on which stretch of the walk, and in which order, is the official precinct map
 *    (k-arena.com/shopguide, terrace_map_sp.png); the stations along the walk are read off that
 *    diagram and are good to about 3 m. `view: 'stand'` = the viewpoint is a standpoint on the
 *    walk at eye height, `stand` metres [in front of the door, toward the viewer's left] with
 *    `along` pointing to the viewer's left, `aim` = the point looked at, metres along `along`
 *    from the middle of the door (the open door leaf with its lettering lies flat on the wall
 *    to the viewer's right of a locker doorway). The standpoint is between the wall and the
 *    screen of the walk: 4.3 m clear on the flanks, 3.2 m at the stage end.
 * Not modelled (`modelled: false`): the shop block beside Music Terrace Plaza, which is here
 * only as massing. Its two positions are read from the same map (terrace_map_pc.png): which
 * side of the block each place opens to, and how far along it.
 */
export const FACILITY_ANCHORS = Object.freeze(
  (() => {
    const r2 = (v) => Math.round(v * 100) / 100;
    const r4 = (v) => Math.round(v * 10000) / 10000;
    const out = [
      // the toilets under the North Gate stair: one marker per leader dot of the official map
      // (layout.js NGATE.wcDoor…). Men: the door in the house-left wall of the stair, seen from the
      // paved spur in the garden. Women: on the house-right side under the plaza deck, which the
      // model does not have; its viewpoint is above the foot of the stair, looking at that side.
      { id: 'wc-north-gate-m', level: 1, position: [r2(NGATE.wcDoor.x), 0, r2(NGATE.wcDoor.z)], facing: [-1, 0], along: [0, 1], view: 'orbit', stand: [7.5, 5.5], up: 2.4 },
      { id: 'wc-north-gate-w', level: 1, position: [r2(NGATE.wcDoorW.x), 0, r2(NGATE.wcDoorW.z)], facing: [1, 0], along: [0, 1], modelled: false, view: 'orbit', stand: [-10, 18], up: 11 },
    ];
    // Arena Street: one marker per facility, on its door
    // look / lookTall = [height looked at, vertical field of view] on a wide / an upright screen.
    // The camera cannot step back on the walk, and the card of the selected place lies over the
    // bottom of a wide screen and the top of an upright one (where the app already moves the
    // middle of the picture down by half the card): the camera looks down a little so that the
    // ring on the floor and the marker both show, and an upright screen gets a wider field so
    // that the doorway with its open leaf (or the toilet doorway with its board) fits across.
    const STREET_VIEW = {
      // flanks: 3.6 m in front of the wall face = 0.7 m inside the kerb of the walk
      'locker-out-S': { stand: [3.6, -0.55], aim: -0.55, look: [0.8, 72], lookTall: [1.0, 86] },
      'locker-out-E': { stand: [3.6, -0.55], aim: -0.55, look: [0.8, 72], lookTall: [1.0, 86] },
      // stage end: the walk is 3.2 m wide there, so the standpoint is off to the side of the
      // doorway, in front of the far end of its open leaf
      'locker-out-SE': { stand: [2.7, -1.8], aim: -0.3, look: [0.8, 76], lookTall: [1.1, 88] },
      // the pictogram board hangs to the viewer's right of the recessed doorway
      'wc-out-S': { stand: [3.6, -0.6], aim: -0.6, look: [0.8, 72], lookTall: [0.8, 100] },
    };
    for (const [id, doorId] of Object.entries(STREET_FACILITY_DOORS)) {
      const { p, facing } = doorPlace(streetDoor(doorId));
      out.push({ id, level: 3, position: [r2(p[0]), ARENA_STREET.y, r2(p[1])], facing: facing.map(r4), along: [r4(-facing[1]), r4(facing[0])], view: 'stand', plan: true, ...STREET_VIEW[id] });
    }
    // shop block on the west side of Music Terrace Plaza (map no. 3 = K-Arena Shop; here the west
    // part of the hotel podium, 46.8-62.4 m along its north face, 27.8 m deep). On the map the
    // shop fills the north half of the block and its entrance arrow is on the side of the plaza
    // (the passage under the hotel), 0.23-0.30 of the block's depth from its north end; the two
    // toilet rooms lie south of the shop and their outlines are open toward Tower Street, at
    // 0.56-0.72 of the depth. The map is a diagram: good to about 3 m along the faces.
    //  - shop: 7.3 m from the north face, in front of the pier between its two bays
    //  - toilets: middle of the third bay of the west face (13.9-20.8 m from the north face)
    const [sx, sz] = H(HILTON.passage[1] - 0.8, -7.3);
    // (the viewpoint stays in the passage: south of the screen wall that closes its north end,
    // and clear of the tree columns, the nearest of which stands 7 m east and 5.7 m south of the point)
    out.push({ id: 'shop-k-arena', level: null, position: [r2(sx), Y_PLAZA, r2(sz)], facing: EAST.map(r2), along: NORTH.map(r2), modelled: false, view: 'orbit', stand: [12, -1.5], up: 3.2 });
    const [tx, tz] = H(HILTON.len + 0.4, -17.35);
    out.push({ id: 'wc-out-shop', level: null, position: [r2(tx), Y_PLAZA, r2(tz)], facing: WEST.map(r2), along: NORTH.map(r2), modelled: false, view: 'orbit', stand: [5.4, 11], up: 4.2 });
    return out.map((a) => Object.freeze(a));
  })(),
);

/**
 * The solid neighbours, for the markers of the app: a place that stands behind one of these is
 * not marked through it (the app does the same with the arena itself). Convex plan rings in
 * world XZ with a height range in metres. The pilotis passage under the hotel (Music Terrace
 * Plaza) is open: the hotel above it starts at its soffit.
 */
export const OCCLUDERS = Object.freeze(
  (() => {
    const r2 = (v) => Math.round(v * 100) / 100;
    const box = (f, a0, a1, b0, b1, y0, y1) => Object.freeze({ ring: [f(a0, b0), f(a1, b0), f(a1, b1), f(a0, b1)].map(([x, z]) => [r2(x), r2(z)]), y0, y1 });
    const h = HILTON;
    const t = h.tower;
    return [
      box(H, h.passage[1], h.len, -h.depth, 0, 0, h.yMansard), // hotel podium, west part (shop block)
      box(H, 0, h.eastBlockLen, -h.eastBlockDepth, 0, 0, h.yMansard), // hotel podium, east part
      box(H, t.a0, t.a1, t.b0, t.b1, 13.9, h.top), // hotel from the soffit of the passage up
      box(H, KTOWER.a0, KTOWER.a1, KTOWER.b0, KTOWER.b1, 0, KTOWER.top), // office tower
      box(P, PAVILION.se.a0, PAVILION.se.a1, PAVILION.se.b0, PAVILION.se.b1, 0, PAVILION.yTop), // entrance pavilion
      box(P, PAVILION.nw.a0, PAVILION.nw.a1, PAVILION.nw.b0, PAVILION.nw.b1, 0, PAVILION.yTop),
    ];
  })(),
);

// Meshes of these emissive ids only exist when the lights are on.
const NIGHT_ONLY = new Set([
  'precinct.stepLight', 'precinct.tentGlow', 'precinct.liftGlow', 'hilton.windowLit', 'hilton.windowLitDim', 'hilton.crownLight', 'hilton.pierLight',
  'hilton.podiumGlow', 'ktower.windowLit', 'ktower.windowLitDim', 'ktower.crownLight', 'ktower.cornerLight', 'ktower.baseGlow', 'annex.glow', 'tdeck.light',
]);

export function build(ctx = {}) {
  const group = new THREE.Group();
  group.name = 'precinct';
  group.userData.layer = LAYER;
  const quality = ctx.quality || 'high';
  const c = { ...ctx, quality };

  const bag = new Bag();
  const rails = new Railings({ balusters: quality !== 'low' });
  buildDecks(bag, rails, c);
  buildStairs(bag, rails, c);
  buildBridges(bag, rails, c);
  buildTents(bag, rails, c);
  buildHilton(bag, c);
  buildKTower(bag, c);
  buildAnnex(bag, c);
  const extra = buildFurniture(bag, rails, c);

  const meshes = bag.flush(group, { prefix: 'precinct ', hidden: (id) => NIGHT_ONLY.has(id) });
  rails.flush(group, M('precinct.railing'));
  for (const o of extra) group.add(o);

  const nightOnly = [];
  group.traverse((o) => {
    if (!o.isMesh) return;
    const id = o.material && o.material.name;
    if (NIGHT_ONLY.has(id)) {
      o.visible = false;
      nightOnly.push(o);
    }
  });
  group.userData.nightOnly = nightOnly;
  group.userData.night = null;
  return group;
}

const _c = new THREE.Color();
const _d = new THREE.Color();

/** Night mode: lit windows, crown outlines, lanterns, step lights; the outdoor vision cycles slowly. */
export function update(group, state = {}) {
  const night = !!state.night;
  if (group.userData.night !== night) {
    group.userData.night = night;
    for (const o of group.userData.nightOnly || []) o.visible = night;
    for (const id of EMISSIVE_IDS) {
      const m = E(id);
      m.color.set(night ? m.userData.night : m.userData.day);
    }
  }
  // 500-inch outdoor vision without a picture (Node, tests): slow colour drift so the LED reads as "on"
  const vision = E('precinct.vision');
  if (!vision.map) {
    const t = (state.time || 0) * 0.05;
    _c.setHSL((0.72 + 0.12 * Math.sin(t * 2.1)) % 1, 0.65, night ? 0.62 : 0.5);
    _d.set(night ? vision.userData.night : vision.userData.day);
    vision.color.copy(_d).lerp(_c, 0.6);
  }
}

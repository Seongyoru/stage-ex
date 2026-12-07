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
import { EAST, H, NGATE, NORTH, SOUTH, Y_PLAZA } from './precinct/layout.js';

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
 *  - the toilets under the North Gate stair (this module);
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
 * only as massing. Its two positions are read from the same map.
 */
export const FACILITY_ANCHORS = Object.freeze(
  (() => {
    const r2 = (v) => Math.round(v * 100) / 100;
    const r4 = (v) => Math.round(v * 10000) / 10000;
    const out = [
      { id: 'wc-north-gate', level: 1, position: [r2(NGATE.wcDoor.x), 0, r2(NGATE.wcDoor.z)], facing: [-1, 0], along: [0, 1], view: 'orbit', stand: [9, 3], up: 2.2 },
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
    // shop block on the west side of Music Terrace Plaza (map no. 3; here the west part of the
    // hotel podium, 46.8-62.4 m along its north face): the shop at its corner toward the square,
    // the toilets of the map in its south part
    const [sx, sz] = H(48.5, 0.4);
    out.push({ id: 'shop-k-arena', level: null, position: [r2(sx), Y_PLAZA, r2(sz)], facing: NORTH.map(r2), along: EAST.map(r2), modelled: false, view: 'orbit', stand: [14, 10], up: 4 });
    const [tx, tz] = H(54.6, -28.2);
    out.push({ id: 'wc-out-shop', level: null, position: [r2(tx), Y_PLAZA, r2(tz)], facing: SOUTH.map(r2), along: EAST.map(r2), modelled: false, view: 'orbit', stand: [28, 6], up: 9 });
    return out.map((a) => Object.freeze(a));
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

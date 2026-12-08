import { tr } from './i18n.js';
// Facility layer: markers for the coin lockers, toilets and kiosks of a venue.
//
// What a facility is (name, official facts, sources) comes from the venue's data module
// (src/data/k-arena-facilities.js describes the shape). Where it is comes from the 3D
// model itself: the model modules publish one anchor per facility
//   arena/structure   group.userData.info.facilities
//   site/precinct     export FACILITY_ANCHORS
//   { id, level, position: [x, y, z], facing: [nx, nz], along: [tx, tz], stand?, view?, up?, aim?, look?, lookTall?, plan?, modelled? }
// position = a point on the public face at floor level; `modelled: false` marks a place the
// model does not have (its position was read from an official map). A data item may also
// carry its own `pos` / `facing`.
// view: 'orbit' = an orbit pose `up` metres above the floor, 'stand' = a standpoint at eye height
// (default: 'stand' for places inside the building, 'orbit' for places outdoors); stand = where
// the camera goes, metres [along `facing`, along `along`] from the position; aim = metres along
// `along` by which a standpoint looks past the position; look / lookTall = [height of the point
// looked at above the floor, vertical field of view] of a standpoint on a wide / on an upright
// screen (default [1.45, 72] on both); plan: true = a place outdoors that is
// part of the plan of its building LEVEL (it can be shown in the floor selector, and from outside
// its marker shows through the model like those of the places inside).
//
// The markers are HTML like the labels (labels.js): projected every time the camera moves,
// drawn over the model, decluttered greedily. They are buttons: a click selects the place.
import * as THREE from 'three';
import { icon } from './dom.js';

/** Height of the marker above the floor of its facility (m). */
const RISE = { locker: 2.5, toilet: 2.7, kiosk: 3.1 };
const KIND_ICON = { locker: 'locker', cloak: 'cloak', toilet: 'toilet', accessible: 'access', nursing: 'nursing', kiosk: 'kiosk' };
const EYE = 1.6;
/** Distance in front of a place (m, along its `facing`) of the point tested for being behind the arena. */
const FRONT = 3;
/** A place in the open precinct is not marked from further away than FLAT_FROM (m) when the line of sight to it rises less than FLAT_SLOPE (sine: about 10°). */
const FLAT_FROM = 70;
const FLAT_SLOPE = 0.17;

export function facilityIcon(def) {
  return KIND_ICON[def.kind] || def.cat;
}

/** Ring on the floor in front of the selected place: shows it in the 3D picture. */
function makeBeacon() {
  const g = new THREE.Group();
  g.name = 'app.facilityBeacon';
  g.userData.appOwned = true;
  const mat = new THREE.MeshBasicMaterial({ color: '#dcff73', fog: false, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
  mat.userData.appOwned = true;
  for (const [r0, r1] of [[0.5, 0.6], [0.16, 0.24]]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 40), mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.035;
    ring.userData.appOwned = true;
    ring.castShadow = false;
    ring.receiveShadow = false;
    ring.renderOrder = 5;
    g.add(ring);
  }
  g.visible = false;
  return g;
}

export class Facilities {
  /**
   * @param {HTMLElement} root    overlay element for the markers
   * @param {THREE.Camera} camera
   * @param {object|null} data    the venue's facility data, or null (no layer)
   */
  constructor(root, camera, data) {
    this.root = root;
    this.camera = camera;
    this.data = data || null;
    this.items = [];
    this.byId = new Map();
    this.show = {};
    this.selected = null;
    this.resolved = false;
    /** level: only this building LEVEL (floor selector); cut: a section is active; storey: the LEVEL a seated viewer is on. */
    this.context = { level: null, cut: false, storey: null, inside: 0 };
    this.pinned = new Set();
    this.clipPlane = null;
    /** Optional (from: Vector3, to: Vector3) => boolean: true when an outdoor place lies behind the building. */
    this.behind = null;
    /** Optional (from: Vector3, to: Vector3) => boolean: true when a solid neighbour of the building stands in the line of sight. */
    this.blocked = null;
    this.onPick = null;
    this.dirty = true;
    /** Screen boxes of the markers shown, for the label layer to keep clear of. */
    this.boxes = [];
    this.beacon = makeBeacon();
    this._v = new THREE.Vector3();
    for (const def of this.data?.items || []) {
      if (def.official === false) continue; // kept in the data for reference, never shown
      const it = { def, pos: null, top: new THREE.Vector3(), front: new THREE.Vector3(), facing: [0, 1], along: [1, 0], stand: null, view: null, up: null, aim: 0, look: null, lookTall: null, plan: false, modelled: true, el: null, shown: false, w: 0, h: 0 };
      this.items.push(it);
      this.byId.set(def.id, it);
    }
  }

  get enabled() {
    return this.items.length > 0;
  }

  /** Take the positions from the built model modules (Map id → build result). */
  resolve(modules) {
    const anchors = new Map();
    for (const m of modules.values()) {
      if (m.status !== 'ok') continue;
      for (const a of [...(m.mod.FACILITY_ANCHORS || []), ...(m.group.userData.info?.facilities || [])]) anchors.set(a.id, a);
    }
    for (const it of this.items) {
      const d = it.def;
      const a = Array.isArray(d.pos) ? { position: d.pos, facing: d.facing, along: d.along, stand: d.stand, view: d.view, up: d.up, aim: d.aim, look: d.look, lookTall: d.lookTall, plan: d.plan, modelled: d.modelled } : anchors.get(d.anchor || d.id);
      if (!a || !Array.isArray(a.position) || !a.position.every(Number.isFinite)) {
        it.pos = null;
        continue;
      }
      it.pos = new THREE.Vector3(...a.position);
      it.facing = a.facing || [0, 1];
      it.along = a.along || [-it.facing[1], it.facing[0]];
      it.stand = a.stand || null;
      it.view = a.view || null;
      it.up = a.up ?? null;
      it.aim = a.aim || 0;
      it.look = a.look || null;
      it.lookTall = a.lookTall || null;
      it.modelled = a.modelled !== false;
      // the plan of a building LEVEL shows what is inside, and what the anchor says belongs to it
      it.plan = it.modelled && d.level !== null && (!!d.indoor || a.plan === true);
      it.top.copy(it.pos);
      it.top.y += RISE[d.cat] ?? 2.6;
      // the open space in front of the place: what `behind` is asked about (see update()). A door
      // of Arena Street stands 2.5 m inside the outline of the roof; a line of sight along that
      // walk must not count as a line through the building.
      it.front.set(it.top.x + it.facing[0] * FRONT, it.top.y, it.top.z + it.facing[1] * FRONT);
      if (!it.el) it.el = this._element(it);
      it.el.classList.toggle('fac-approx', !it.modelled);
    }
    // floor height of every building LEVEL that has a facility (to tell which storey a viewer is on)
    this.floors = [];
    for (const it of this.items) {
      if (!it.pos || !it.def.indoor || it.def.level === null) continue;
      const f = this.floors.find((x) => x.level === it.def.level);
      if (!f) this.floors.push({ level: it.def.level, y: it.pos.y });
      else f.y = Math.min(f.y, it.pos.y);
    }
    this.floors.sort((a, b) => a.y - b.y);
    this.resolved = true;
    this.select(this.selected);
    this.dirty = true;
  }

  _element(it) {
    const d = it.def;
    const el = document.createElement('button');
    el.type = 'button';
    el.tabIndex = -1; // the list in the panel is the keyboard way in
    el.className = `fac fac-${d.cat}`;
    el.append(icon(facilityIcon(d), 14));
    const text = d.kind === 'cloak' ? 'Shop' : d.cat === 'toilet' ? '' : d.label || (d.cat === 'locker' ? tr('소·중·대') : '');
    if (text) {
      const b = document.createElement('b');
      b.textContent = text;
      el.append(b);
    }
    el.title = `${d.name} · ${d.where}`;
    el.setAttribute('aria-label', el.title);
    el.addEventListener('click', () => this.onPick?.(d.id));
    el.style.display = 'none';
    this.root.append(el);
    return el;
  }

  get(id) {
    return this.byId.get(id) || null;
  }

  /** Categories that are switched on: { locker: true, … }. */
  setShow(show) {
    this.show = show || {};
    this.dirty = true;
  }

  setContext(ctx) {
    Object.assign(this.context, ctx);
    this.dirty = true;
  }

  /** Markers that stay when the viewer is inside on another storey (the nearest places of a seat). */
  setPinned(ids) {
    this.pinned = new Set(ids || []);
    this.dirty = true;
  }

  select(id) {
    const prev = this.byId.get(this.selected);
    if (prev?.el) {
      prev.el.classList.remove('sel');
      prev.w = 0;
    }
    this.selected = id || null;
    const it = this.byId.get(this.selected);
    if (it?.el) {
      it.el.classList.add('sel');
      it.w = 0;
    }
    if (it?.pos) {
      this.beacon.position.set(it.pos.x + it.facing[0] * 0.8, it.pos.y, it.pos.z + it.facing[1] * 0.8);
      this.beacon.visible = it.modelled;
    } else this.beacon.visible = false;
    this.dirty = true;
  }

  // --- views -------------------------------------------------------------------------------
  /**
   * Camera pose that shows a facility: inside the building a standpoint at eye height in
   * front of it, outdoors an orbit pose above the people in front of it, unless the anchor
   * asks for a standpoint there too (`view: 'stand'`: a door on a narrow walk).
   */
  viewOf(it) {
    const P = it.pos;
    const [nx, nz] = it.facing;
    const [tx, tz] = it.along;
    const orbit = it.view ? it.view === 'orbit' : !it.def.indoor;
    const [back, side] = it.stand || (orbit ? [22, 6] : [5, 2]);
    const x = P.x + nx * back + tx * side;
    const z = P.z + nz * back + tz * side;
    if (orbit) return { kind: 'orbit', pos: [x, P.y + (it.up ?? 12), z], target: [P.x, P.y + 1.5, P.z], fov: 45, inside: false };
    const ax = tx * it.aim;
    const az = tz * it.aim;
    // An anchor on a narrow walk can say how high to look and how wide: there the camera cannot
    // step back, and the card of the selected place covers the bottom of a wide screen and the
    // top of an upright one, where the horizontal field of view is also much narrower.
    // (the shape of the screen is read from the overlay: on the first pose of a page that opens
    // on a place the camera does not have its aspect yet)
    const box = this.root;
    const aspect = box?.clientWidth && box.clientHeight ? box.clientWidth / box.clientHeight : this.camera.aspect;
    const [h, fov] = (aspect < 0.8 ? it.lookTall : it.look) || [1.45, 72];
    return { kind: 'look', pos: [x, P.y + EYE, z], target: [P.x + ax - nx * 0.6, P.y + h, P.z + az - nz * 0.6], fov, inside: !!it.def.indoor };
  }

  /** Orbit pose that looks down on a facility in the plan of its level. */
  planOf(it) {
    const P = it.pos;
    return { kind: 'orbit', pos: [P.x * 0.92, P.y + 78, P.z + 22], target: [P.x, P.y, P.z], fov: 42, inside: false };
  }

  // --- nearest to a seat ---------------------------------------------------------------------
  /**
   * The nearest toilet, kiosk and locker bank inside the building for a seat. Basis: places on
   * the seat's own LEVEL first; if that LEVEL has none, those on the LEVEL whose floor is
   * nearest in height (fewest stairs). Among them the one at the shortest straight-line
   * distance from the seat (not a walking route).
   *   → [{ cat, who: 'women' | 'men' | null, it, dist, sameLevel }]
   */
  nearest(seat) {
    if (!seat || !this.data) return [];
    const level = this.data.seatLevel ? this.data.seatLevel(seat) : seat.tier;
    const floorY = (lv) => this.data.levelY?.[lv] ?? this.floors?.find((f) => f.level === lv)?.y ?? seat.y;
    const y0 = floorY(level);
    const from = this._v.set(seat.x, seat.y, seat.z).clone();
    const pick = (test) => {
      const cand = this.items.filter((it) => it.pos && it.modelled && it.def.indoor && test(it.def));
      let gap = Infinity;
      for (const it of cand) gap = Math.min(gap, Math.abs(floorY(it.def.level) - y0));
      let best = null;
      for (const it of cand) {
        if (Math.abs(floorY(it.def.level) - y0) > gap + 0.1) continue;
        const dist = from.distanceTo(it.pos);
        if (!best || dist < best.dist) best = { it, dist, sameLevel: it.def.level === level };
      }
      return best;
    };
    const out = [];
    const women = pick((d) => d.kind === 'toilet' && d.stalls?.women);
    const men = pick((d) => d.kind === 'toilet' && d.stalls?.men);
    if (women && men && women.it === men.it) out.push({ cat: 'toilet', who: null, ...women });
    else {
      if (women) out.push({ cat: 'toilet', who: 'women', ...women });
      if (men) out.push({ cat: 'toilet', who: 'men', ...men });
    }
    const kiosk = pick((d) => d.kind === 'kiosk');
    if (kiosk) out.push({ cat: 'kiosk', who: null, ...kiosk });
    const locker = pick((d) => d.kind === 'locker');
    if (locker) out.push({ cat: 'locker', who: null, ...locker });
    return out;
  }

  // --- markers -----------------------------------------------------------------------------------
  _hide(it) {
    if (it.shown) {
      it.shown = false;
      it.el.style.display = 'none';
    }
  }

  /** Re-project and declutter. Call when the camera moved or something here changed. */
  update(width, height) {
    this.dirty = false;
    this.boxes = [];
    if (!this.resolved) return;
    const cam = this.camera;
    const c = this.context;
    const inside = c.inside > 0.5;
    // the storey an indoor viewer is on: the seat's LEVEL, else the highest floor under the eye
    let storey = c.storey;
    if (inside && storey === null) for (const f of this.floors || []) if (f.y <= cam.position.y - 0.8) storey = f.level;
    const reach = inside ? (c.storey !== null ? 170 : 75) : 1600;
    // a selected place outdoors, seen from outside: the markers of the places inside would
    // show through the roof all round it
    const outdoorPick = !inside && c.level === null && this.byId.get(this.selected)?.def.indoor === false;
    const cand = [];
    for (const it of this.items) {
      if (!it.el) continue;
      const d = it.def;
      const sel = d.id === this.selected;
      const pinned = this.pinned.has(d.id);
      let ok = !!it.pos && (sel || !!this.show[d.cat]);
      // floor selector: a marker of another LEVEL must not float over the isolated floor
      if (ok && c.level !== null && d.level !== c.level) ok = false;
      // section: nothing on the side that was cut away
      if (ok && c.cut && this.clipPlane && this.clipPlane.distanceToPoint(it.top) < -1.5) ok = false;
      // inside the building: only what is inside, on the storey the viewer is on
      if (ok && inside && !sel && c.level === null) ok = d.indoor && (pinned || d.level === storey);
      if (ok && outdoorPick && !sel && d.indoor) ok = false;
      // from outside: places inside show through the model, places outdoors on its far side do not
      // (not in the floor selector: there the other floors are faded and the plan is what counts).
      // The doors of Arena Street count as places of the building here, like in its LEVEL plan
      // (it.plan): they stand 2.5 m inside the outline of the roof, under the upper volume, so
      // from the air and in a cutaway every line of sight to them runs through the building and
      // the far-side test hid all of them in the overview, aerial, front and section views.
      // Only in the close view of a selected place outdoors are they tested like the rest: there
      // the markers of the places inside are off too, and a door of the far flank would float on
      // the wall in front of the viewer.
      if (ok && !inside && !sel && !d.indoor && (!it.plan || outdoorPick) && c.level === null && this.behind?.(cam.position, it.front)) ok = false;
      // nothing is marked through a neighbouring building (the hotel, the office tower): a marker
      // seen through one of them reads as a place on its wall. The test is at the marker itself,
      // not at the open space in front of the place: a door in a wall of such a building is
      // marked from the side of that wall only, or round the corner it would sit on the next wall.
      if (ok && !inside && !sel && this.blocked?.(cam.position, it.top)) ok = false;
      // a place in the open precinct seen from far away at a flat angle: decks, stairs and trees
      // stand in between (the tests above only know the big volumes), and its marker would hang
      // on whatever is in front. Such a place is marked from the air, or from nearby.
      if (ok && !inside && !sel && !d.indoor && !it.plan && c.level === null) {
        const far = cam.position.distanceTo(it.top);
        if (far > FLAT_FROM && cam.position.y - it.top.y < far * FLAT_SLOPE) ok = false;
      }
      if (!ok) {
        this._hide(it);
        continue;
      }
      const dist = cam.position.distanceTo(it.top);
      this._v.copy(it.top).project(cam);
      if ((!sel && !pinned && dist > reach) || this._v.z > 1 || this._v.z < -1 || Math.abs(this._v.x) > 1.04 || Math.abs(this._v.y) > 1.04) {
        this._hide(it);
        continue;
      }
      cand.push({ it, dist, sel, open: !inside && !d.indoor, x: (this._v.x * 0.5 + 0.5) * width, y: (-this._v.y * 0.5 + 0.5) * height });
    }
    // order of placing: the selected place, then (for a viewer outside) the few places in the open
    // air before the many that show through the model, then the nearer first. Without the second
    // rule the doors of Arena Street, on the far flanks in most views from the air, lost their
    // place to the markers of the rooms inside and were lifted off their doors or dropped.
    cand.sort((a, b) => Number(b.sel) - Number(a.sel) || Number(b.open) - Number(a.open) || a.dist - b.dist);
    const placed = this.boxes;
    for (const cnd of cand) {
      const it = cnd.it;
      if (!it.w) {
        // measure once (needs to be displayed)
        it.el.style.display = '';
        it.el.style.visibility = 'hidden';
        it.w = it.el.offsetWidth || 30;
        it.h = it.el.offsetHeight || 22;
        it.el.style.visibility = '';
        if (!it.shown) it.el.style.display = 'none';
      }
      const x0 = cnd.x - it.w / 2 - 2;
      const y0 = cnd.y - it.h - 9;
      const x1 = x0 + it.w + 4;
      const y1 = y0 + it.h + 6;
      // a marker that would cover a nearer one is stacked above it (up to three steps) rather
      // than dropped: two places side by side, such as a toilet block next to a kiosk, both show
      let hit = false;
      let lift = 0;
      if (!cnd.sel) {
        for (let k = 0; k <= 3; k += 1) {
          lift = k * (it.h + 5);
          hit = false;
          for (const p of placed) {
            if (x0 < p[2] && x1 > p[0] && y0 - lift < p[3] && y1 - lift > p[1]) {
              hit = true;
              break;
            }
          }
          if (!hit) break;
        }
      }
      if (hit) {
        this._hide(it);
        continue;
      }
      placed.push([x0, y0 - lift, x1, y1 - lift]);
      if (!it.shown) {
        it.shown = true;
        it.el.style.display = '';
      }
      it.el.classList.toggle('fac-lift', lift > 0);
      it.el.style.transform = `translate3d(${Math.round(cnd.x - it.w / 2)}px, ${Math.round(cnd.y - it.h - 7 - lift)}px, 0)`;
    }
  }
}

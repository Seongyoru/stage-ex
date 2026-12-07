// First-person walking with collision (three-mesh-bvh).
//
// Collider: the static meshes of the bowl, structure, hall, precinct, ground and exterior
// layers, merged into one position-only geometry with a bounds tree. Seats are not part of
// it. The facade (outer walls, glazing, entrance door screens, colonnade) stops the walker
// but is left out of the sight tests of blocked(). The moving doors use their own hinge collision.
//
// Controller: a capsule that covers the body ABOVE step height handles walls, rails and
// ceilings; the feet follow the floor found by rays cast down from step height, so
// stairs and seating rows (risers up to 0.5 m) are walked without getting stuck.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';

export const COLLIDER_LAYERS = new Set(['bowl', 'structure', 'hall', 'precinct', 'ground', 'exterior']);
/** Layers that are solid for the walker only: label occlusion and seat sightlines ignore them. */
const WALK_ONLY_LAYERS = new Set(['exterior']);

const EYE = 1.6;
const RADIUS = 0.3;
export { RADIUS as WALK_RADIUS };
const HEIGHT = 1.72;
const STEP = 0.56; // highest riser that can be walked up
const GRAVITY = 22;
const WALK = 3.2;
const RUN = 8.5;
const FLY = 14;
const MAX_INSTANCED_TRIS = 400000;

/**
 * Merge the given mesh records into one collider geometry (world space) with a BVH.
 * Returns { geometry, bvh, triangles, sightVertices } or null when nothing collides; the
 * vertices from `sightVertices` on belong to the walk-only layers.
 */
export function buildCollider(records) {
  let total = 0;
  let sight = 0;
  const parts = [];
  for (const r of records) {
    const o = r.obj;
    const g = o.geometry;
    const pos = g?.attributes?.position;
    if (!pos || o.userData.noCollide) continue;
    const walkOnly = WALK_ONLY_LAYERS.has(r.tags?.layer);
    let tris = (g.index ? g.index.count : pos.count) / 3;
    if (o.isInstancedMesh) {
      if (tris * o.count > MAX_INSTANCED_TRIS) continue;
      tris *= o.count;
    }
    parts.push({ o, g, tris, walkOnly });
    total += tris;
    if (!walkOnly) sight += tris;
  }
  if (total === 0) return null;
  parts.sort((a, b) => a.walkOnly - b.walkOnly); // walk-only triangles last (the sort is stable)
  const out = new Float32Array(Math.round(total) * 9);
  let k = 0;
  const v = new THREE.Vector3();
  const m = new THREE.Matrix4();
  const im = new THREE.Matrix4();
  const emit = (g, matrix) => {
    const pos = g.attributes.position;
    const idx = g.index;
    const n = idx ? idx.count : pos.count;
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(matrix);
      out[k++] = v.x;
      out[k++] = v.y;
      out[k++] = v.z;
    }
  };
  for (const { o, g } of parts) {
    o.updateWorldMatrix(true, false);
    if (o.isInstancedMesh) {
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, im);
        m.multiplyMatrices(o.matrixWorld, im);
        emit(g, m);
      }
    } else emit(g, o.matrixWorld);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(out, 3));
  const bvh = new MeshBVH(geometry);
  geometry.boundsTree = bvh;
  return { geometry, bvh, triangles: Math.round(total), sightVertices: Math.round(sight) * 3 };
}

export class Walker {
  /**
   * @param {import('./rig.js').CameraRig} rig
   */
  constructor(rig) {
    this.rig = rig;
    this.active = false;
    this.collider = null;
    this.pos = new THREE.Vector3(); // feet
    this.vy = 0;
    this.grounded = false;
    this.fly = false;
    this.keys = new Set();
    this.joy = new THREE.Vector2(); // touch joystick: x = strafe, y = forward
    this.spawn = new THREE.Vector3();
    this.moving = false;
    this._seg = new THREE.Line3();
    this._box = new THREE.Box3();
    this._tri = new THREE.Vector3();
    this._cap = new THREE.Vector3();
    this._nrm = new THREE.Vector3();
    this._ray = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
    this._fwd = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._move = new THREE.Vector3();

    const isTyping = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '');
    addEventListener('keydown', (e) => {
      if (!this.active || isTyping(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      const c = e.code;
      if (/^(Key[WASDQEFC]|Arrow(Up|Down|Left|Right)|Space|Shift(Left|Right))$/.test(c)) {
        this.keys.add(c);
        if (c === 'KeyF' && !e.repeat) this.toggleFly();
        if (c === 'Space' && this.grounded && !this.fly) this.vy = 6.2;
        if (c.startsWith('Arrow') || c === 'Space') e.preventDefault();
      }
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
  }

  toggleFly(on = !this.fly) {
    this.fly = on;
    this.vy = 0;
    this.onFlyChange?.(this.fly);
  }

  setCollider(collider) {
    this.collider = collider;
  }

  /** True when the collider blocks the straight line between two points (with some slack at the end). */
  blocked(from, to, slack = 1.2) {
    if (!this.collider) return false;
    const ray = (this._sight ||= new THREE.Ray());
    ray.origin.copy(from);
    ray.direction.copy(to).sub(from);
    const dist = ray.direction.length();
    if (dist <= slack) return false;
    ray.direction.multiplyScalar(1 / dist);
    // the BVH reorders the index of the merged soup: a hit's first vertex tells which layer it is from
    const { bvh, geometry, sightVertices } = this.collider;
    let near = 0.05;
    for (let i = 0; i < 48; i++) {
      const hit = bvh.raycastFirst(ray, THREE.DoubleSide, near, dist - slack);
      if (!hit) return false;
      if (!geometry.index || geometry.index.getX(hit.faceIndex * 3) < sightVertices) return true;
      near = hit.distance + 0.002; // a facade triangle: look on behind it
    }
    return false;
  }

  /** Height of the walkable floor under (x, z), searching from yTop downward; null when none. */
  floorBelow(x, yTop, z, maxDrop = 60) {
    if (!this.collider) return null;
    this._ray.origin.set(x, yTop, z);
    const hit = this.collider.bvh.raycastFirst(this._ray, THREE.DoubleSide, 0, maxDrop);
    return hit ? hit.point.y : null;
  }

  /**
   * Floor for the feet: as floorBelow, but a face steeper than 50° is a wall, not a floor (the rear
   * wall above LEVEL 6 leans outward at 23° from the vertical and would otherwise be climbed like a
   * stair, as would the raking braces of the foyer). `this._steep` tells that such a face was met.
   */
  _floor(x, yTop, z, maxDrop) {
    this._ray.origin.set(x, yTop, z);
    const hit = this.collider.bvh.raycastFirst(this._ray, THREE.DoubleSide, 0, maxDrop);
    this._steep = !!hit && Math.abs(hit.face.normal.y) < 0.643;
    return hit && !this._steep ? hit.point.y : null;
  }

  /** Put the walker at a start point; its feet snap to the floor found below. */
  start(pos, faceXZ) {
    this.active = true;
    this.fly = false;
    this.vy = 0;
    this.keys.clear();
    const y = this.floorBelow(pos[0], pos[1] + 1.2, pos[2], 8);
    this.pos.set(pos[0], y !== null && Math.abs(y - pos[1]) < 4 ? y : pos[1], pos[2]);
    this.spawn.copy(this.pos);
    this.grounded = y !== null;
    this._face = faceXZ;
    return this.eye();
  }

  stop() {
    this.active = false;
    this.moving = false;
    this.keys.clear();
    this.joy.set(0, 0);
    this.lift = 0;
  }

  startFlight(eye) {
    this.stop();
    this.pos.fromArray(eye);
    this.pos.y -= EYE;
    this.grounded = false;
    this.vy = 0;
    this.fly = this.active = true;
    this._face = null;
  }

  eye(target = new THREE.Vector3()) {
    return target.set(this.pos.x, this.pos.y + EYE, this.pos.z);
  }

  _collide() {
    // capsule above step height
    const seg = this._seg;
    seg.start.set(this.pos.x, this.pos.y + STEP + RADIUS, this.pos.z);
    seg.end.set(this.pos.x, this.pos.y + HEIGHT - RADIUS, this.pos.z);
    const box = this._box;
    box.makeEmpty().expandByPoint(seg.start).expandByPoint(seg.end);
    box.min.addScalar(-RADIUS);
    box.max.addScalar(RADIUS);
    const sx = seg.start.x;
    const sz = seg.start.z;
    let down = 0;
    this.collider.bvh.shapecast({
      intersectsBounds: (b) => b.intersectsBox(box),
      intersectsTriangle: (tri) => {
        const d = tri.closestPointToSegment(seg, this._tri, this._cap);
        if (d < RADIUS) {
          const depth = RADIUS - d;
          const dir = this._cap.sub(this._tri).normalize();
          // only a surface overhead counts as a push downward (see below)
          if (dir.y < 0 && Math.abs(tri.getNormal(this._nrm).y) > 0.5) down += dir.y * depth;
          seg.start.addScaledVector(dir, depth);
          seg.end.addScaledVector(dir, depth);
        }
      },
    });
    const dx = seg.start.x - sx;
    const dz = seg.start.z - sz;
    this.pos.x += dx;
    this.pos.z += dz;
    // A ceiling pushes down; wall contacts neither lift nor lower the walker. (A wall is two
    // triangles: next to their shared diagonal the nearest point of the other triangle lies on
    // that diagonal, above the capsule, and its push pointed down the wall. That used to sink
    // the feet by up to 9 cm in a run. So a push counts as downward only from a surface that is
    // itself closer to level than to upright.)
    if (down < 0) {
      this.pos.y += down;
      if (this.vy > 0) this.vy = 0;
    }
  }

  _ground(dt) {
    // highest floor within step reach under the feet (centre + 4 rays around it)
    const top = this.pos.y + STEP;
    let best = null;
    const offs = [
      [0, 0],
      [RADIUS * 0.7, 0],
      [-RADIUS * 0.7, 0],
      [0, RADIUS * 0.7],
      [0, -RADIUS * 0.7],
    ];
    for (let i = 0; i < offs.length; i++) {
      const y = this._floor(this.pos.x + offs[i][0], top, this.pos.z + offs[i][1], STEP + 0.55);
      if (y !== null && (best === null || y > best)) best = y;
      if (i === 0 && y === null && !this.grounded && !this._steep) break; // falling: one ray is enough
    }
    if (best !== null && this.vy <= 0.01 && best >= this.pos.y - 0.52) {
      // on the floor: follow it (smoothly on stairs)
      const k = 1 - Math.exp(-dt * 22);
      this.pos.y += (best - this.pos.y) * k;
      if (Math.abs(best - this.pos.y) < 0.005) this.pos.y = best;
      this.vy = 0;
      this.grounded = true;
    } else {
      this.grounded = false;
      this.vy -= GRAVITY * dt;
      const before = this.pos.y;
      this.pos.y += this.vy * dt;
      // do not tunnel through a floor while falling
      if (this.vy < 0) {
        const y = this._floor(this.pos.x, before + 0.2, this.pos.z, before - this.pos.y + 0.25);
        if (y !== null && y >= this.pos.y) {
          this.pos.y = y;
          this.vy = 0;
          this.grounded = true;
        }
      }
      if (this.pos.y < -40) {
        this.pos.copy(this.spawn);
        this.vy = 0;
      }
    }
  }

  /** Advance the walker and move the camera. Returns true when it moved. */
  update(dt) {
    if (!this.active) return false;
    const look = this.rig.look;
    if (this._face) {
      look.setDirection(new THREE.Vector3(this._face[0], 0, this._face[1]));
      this._face = null;
    }
    const K = this.keys;
    let f = this.joy.y;
    let s = this.joy.x;
    if (K.has('KeyW') || K.has('ArrowUp')) f += 1;
    if (K.has('KeyS') || K.has('ArrowDown')) f -= 1;
    if (K.has('KeyD') || K.has('ArrowRight')) s += 1;
    if (K.has('KeyA') || K.has('ArrowLeft')) s -= 1;
    const run = K.has('ShiftLeft') || K.has('ShiftRight');
    const len = Math.hypot(f, s);
    if (len > 1) {
      f /= len;
      s /= len;
    }
    const before = this._move.copy(this.pos);
    const yaw = look.yaw;
    this._fwd.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    this._right.set(Math.cos(yaw), 0, -Math.sin(yaw));

    if (this.fly || !this.collider) {
      const speed = FLY * (run ? 3 : 1);
      look.getDirection(this._fwd);
      this.pos.addScaledVector(this._fwd, f * speed * dt).addScaledVector(this._right, s * speed * dt);
      if (K.has('Space') || (this.fly && K.has('KeyE'))) this.pos.y += speed * 0.7 * dt;
      if (K.has('KeyC') || K.has('KeyQ')) this.pos.y -= speed * 0.7 * dt;
      if (this.lift) this.pos.y += this.lift * speed * 0.7 * dt;
      this.vy = 0;
    } else {
      const speed = run ? RUN : WALK;
      const steps = Math.max(1, Math.min(6, Math.ceil((speed * dt) / (RADIUS * 0.5))));
      const h = dt / steps;
      for (let i = 0; i < steps; i++) {
        const x = this.pos.x, z = this.pos.z;
        this.pos.addScaledVector(this._fwd, f * speed * h).addScaledVector(this._right, s * speed * h);
        this._collide();
        if ((x !== this.pos.x || z !== this.pos.z) && this.doors?.blocks(this.pos, RADIUS)) {
          this.pos.x = x;
          this.pos.z = z;
        }
        this._ground(h);
      }
    }
    this.eye(this.rig.camera.position);
    const moved = before.distanceToSquared(this.pos) > 1e-10;
    this.moving = moved;
    if (moved) this.rig.moved = true;
    return moved;
  }
}

// The town itself. One unit is one micrometre. Buildings are the real organelles,
// roughly to scale; machines too small to see (porters, pumps, parcels) are drawn bigger.
import * as T from '../vendor/three.js';
import { mergeGeometries } from '../vendor/three.js';
import { stain, dye, DYE, shared } from './render.js';

/** Same town every visit. */
export function dice(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const V = (x, y, z) => new T.Vector3(x, y, z);
const TAU = Math.PI * 2, UP = V(0, 1, 0);
export const edge = a => 12 * (1 + 0.075 * Math.sin(2 * a + 0.6) + 0.045 * Math.sin(3 * a + 2) + 0.022 * Math.sin(5 * a));
export const LIB = V(-2.2, 0, -2.4), LIB_R = 3.9, HUB = V(2.9, 0.95, 1.9);

const m4 = new T.Matrix4(), q4 = new T.Quaternion(), one = V(1, 1, 1);
const place = (p, q = q4.identity(), s = one) => new T.Matrix4().compose(p, q, typeof s === 'number' ? V(s, s, s) : s);
const facing = dir => new T.Quaternion().setFromUnitVectors(UP, dir.clone().normalize());
const yaw = a => new T.Quaternion().setFromAxisAngle(UP, a);
function many(geo, mat, list, color) {
  const m = new T.InstancedMesh(geo, mat, list.length); m.frustumCulled = false;
  list.forEach((x, i) => m.setMatrixAt(i, x));
  if (color) list.forEach((_, i) => m.setColorAt(i, color(i)));
  return m;
}
export { V, place, facing, yaw, many };

/** A wall that follows a path on the ground: used for the factory streets. */
function ribbonWall(path, thick, height, wob) {
  const n = path.length, pos = [], idx = [];
  for (let i = 0; i < n; i++) {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)], nx = -(b.z - a.z), nz = b.x - a.x, l = Math.hypot(nx, nz) || 1;
    const h = height * (1 + wob * Math.sin(i * 0.33) * 0.5 + wob * Math.sin(i * 0.13 + 1)) * Math.min(1, 0.55 + Math.min(i, n - 1 - i) * 0.09);
    const X = nx / l * thick / 2, Z = nz / l * thick / 2, p = path[i];
    pos.push(p.x + X, 0, p.z + Z, p.x + X, h, p.z + Z, p.x - X, h, p.z - Z, p.x - X, 0, p.z - Z);
    if (i) for (let k = 0; k < 3; k++) { const o = (i - 1) * 4 + k; idx.push(o, o + 4, o + 1, o + 1, o + 4, o + 5); }
  }
  const e = (n - 1) * 4; idx.push(0, 1, 2, 0, 2, 3, e, e + 2, e + 1, e, e + 3, e + 2);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const f = g.toNonIndexed(); f.computeVertexNormals(); f.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(f.attributes.position.count * 2), 2)); return f;
}
const at = (g, m) => g.clone().applyMatrix4(m);
const merge = list => mergeGeometries(list.map(g => g.index ? g.toNonIndexed() : g));

export class TownView {
  constructor(seed = 7) {
    const R = this.rand = dice(seed), g = this.root = new T.Group(), body = this.body = new T.Group(); g.add(body);
    this.power = Object.fromEntries(['protein', 'copying', 'salt', 'calcium', 'stations', 'ground', 'roads', 'recycling'].map(k => [k, { value: 1 }]));
    this.places = {}; this.pickables = [];
    this.ground(R); this.wall(R); this.library(R); this.factories(R); this.stations(R); this.sorting(R); this.roads(R); this.yards(R); this.sea(R); this.batteries(R); this.tangles(R);
  }
  /** Register something you can tap. */
  reg(id, mesh, at, look) {
    const p = this.places[id] ??= { id, at, look, mats: new Set() };
    mesh.traverse(o => { if (o.material?.userData?.stain) p.mats.add(o.material); if (o.isMesh) { o.userData.place = id; this.pickables.push(o); } });
    this.body.add(mesh); return mesh;
  }
  outline(k = 0, n = 220) { return Array.from({ length: n }, (_, i) => { const a = i / n * TAU, r = edge(a) + k; return V(Math.cos(a) * r, 0, Math.sin(a) * r); }); }
  ground() {
    const sh = new T.Shape(this.outline().map(p => new T.Vector2(p.x, -p.z)));
    const g = new T.ExtrudeGeometry(sh, { depth: 0.5, bevelEnabled: false, curveSegments: 1 }); g.rotateX(-Math.PI / 2); g.translate(0, -0.5, 0);
    this.body.add(new T.Mesh(g, stain(DYE.eosin, { power: this.power.ground, glow: 0x0a0406 })));
    // Paler squares and lanes: the crowded jelly between buildings.
    const R = this.rand, spots = [];
    for (let i = 0; i < 150; i++) { const a = R() * TAU, r = Math.sqrt(R()) * 0.94 * edge(a); spots.push(place(V(Math.cos(a) * r, 0.006 + i * 0.00004, Math.sin(a) * r), yaw(R() * 6), V(0.35 + R() * 1.1, 1, 0.25 + R() * 0.7))); }
    const disc = new T.CircleGeometry(1, 20); disc.rotateX(-Math.PI / 2);
    this.body.add(many(disc, stain(DYE.eosinPale, { power: this.power.ground, ink: 0 }), spots));
  }
  wall() {
    // Two rows of heads with tails between: the wall is two molecules thick.
    const head = new T.IcosahedronGeometry(0.155, 1), heads = [], tails = [], tail = new T.CylinderGeometry(0.035, 0.035, 0.42, 5);
    const pts = []; const N = 4000; let L = 0, prev = null;
    for (let i = 0; i <= N; i++) { const a = i / N * TAU, r = edge(a), p = V(Math.cos(a) * r, 0, Math.sin(a) * r); if (prev) L += p.distanceTo(prev); pts.push([L, p, a]); prev = p; }
    const n = Math.round(L / 0.3); let j = 0; this.gates = [];
    const gateEvery = Math.round(n / 16);
    for (let i = 0; i < n; i++) {
      const s = i / n * L; while (pts[j][0] < s) j++;
      const p = pts[j][1], q = pts[(j + 8) % N][1], d = q.clone().sub(p).normalize(), out = V(-d.z, 0, d.x).multiplyScalar(-1); if (out.dot(p) < 0) out.negate();
      if (i % gateEvery < 4) { if (i % gateEvery === 1) this.gates.push({ p: p.clone().addScaledVector(d, 0.15), out, a: pts[j][2] }); continue; }
      for (let k = 0; k < 4; k++) {
        const y = -0.36 + k * 0.3; heads.push(place(p.clone().addScaledVector(out, 0.30).setY(y)), place(p.clone().addScaledVector(out, -0.30).setY(y)));
        if (k === 3) tails.push(place(p.clone().setY(y), facing(out)));
      }
    }
    const w = new T.Group();
    w.add(many(head, stain(DYE.malachite, { power: this.power.ground, glow: 0x06140f }), heads), many(tail, stain(DYE.picric, { power: this.power.ground }), tails));
    this.reg('wall', w, V(0, 0.4, edge(1.2)), 7);
    // Gatehouses: sixteen pumps, each a turning drum with a lit window.
    const drum = merge([at(new T.CapsuleGeometry(0.34, 0.8, 5, 14), place(V(-0.27, 0.1, 0))), at(new T.CapsuleGeometry(0.34, 0.8, 5, 14), place(V(0.27, 0.1, 0)))]);
    const win = new T.SphereGeometry(0.13, 10, 8), gw = [], gd = [];
    for (const k of this.gates) { const q = yaw(Math.atan2(k.out.x, k.out.z)); k.q = q; gd.push(place(k.p, q)); for (const x of [-0.27, 0.27]) gw.push(place(k.p.clone().add(V(x, 0.72, -0.2).applyQuaternion(q)))); }
    const gg = new T.Group(); this.drums = many(drum, stain(DYE.methylene, { power: this.power.salt, glow: 0x08121e }), gd);
    gg.add(this.drums, many(win, stain(DYE.picric, { power: this.power.salt, window: true }), gw));
    const f = this.gates.reduce((a, b) => b.p.z + b.p.x * 0.4 > a.p.z + a.p.x * 0.4 ? b : a); this.reg('gates', gg, f.p.clone().setY(0.6), 5);
  }
  library(R) {
    const g = new T.Group(), P = this.power.copying, r = LIB_R, cut = 1.9, start = 0.35; // the open slice faces the visitor
    const out = stain(DYE.haematoxylin, { power: P, glow: 0x0c0f40 }), inn = stain(DYE.violetPale, { power: P, side: T.BackSide, glow: 0x04051a }), rim = stain(DYE.violetDeep, { power: P, side: T.DoubleSide });
    // Sphere angles: x = -cos(phi) sin(theta), z = sin(phi) sin(theta).
    const p0 = Math.PI - (start + cut), len = TAU - cut, a0 = p0 + cut;
    const sc = V(1, 0.86, 1), shell = (rad, m) => { const s = new T.Mesh(new T.SphereGeometry(rad, 64, 24, a0, len, 0, Math.PI / 2), m); s.scale.copy(sc); return s; };
    g.add(shell(r, out), shell(r - 0.28, inn));
    for (const a of [a0, a0 + len]) { const ring = new T.Mesh(new T.RingGeometry(r - 0.28, r, 40, 1, 0, Math.PI / 2), rim); ring.scale.copy(sc); ring.rotation.y = a - Math.PI; ring.scale.x = 1; g.add(ring); }
    const floor = new T.Mesh(new T.CircleGeometry(r - 0.1, 64), stain(0xd9cbf2, { power: P })); floor.rotation.x = -Math.PI / 2; floor.position.y = 0.03; g.add(floor);
    // Pores: the counters where copies are handed out.
    const pore = new T.TorusGeometry(0.17, 0.065, 6, 14), dot = new T.CircleGeometry(0.13, 12), pr = [], pd = [];
    for (let i = 0; i < 150; i++) {
      const y = 0.06 + 0.92 * (i + 0.5) / 150, a = i * 2.39996, s = Math.sqrt(1 - y * y), phi = Math.atan2(Math.sin(a), -Math.cos(a)); let f = ((phi - a0) % TAU + TAU) % TAU; if (f > len - 0.09 || f < 0.09) continue;
      const n = V(Math.cos(a) * s, y, Math.sin(a) * s), p = V(n.x * r, n.y * r * sc.y, n.z * r), nn = V(n.x, n.y / sc.y, n.z).normalize(), q = new T.Quaternion().setFromUnitVectors(V(0, 0, 1), nn);
      pr.push(place(p.clone().addScaledVector(nn, 0.02), q)); pd.push(place(p.clone().addScaledVector(nn, 0.045), q));
    }
    g.add(many(pore, stain(DYE.violetPale, { power: P }), pr), many(dot, stain(DYE.picric, { power: P, window: true }), pd));
    this.pores = pd.map(m => V().setFromMatrixPosition(m).add(LIB));
    // Forty-six books: every chromosome is one coiled thread, kept in its own spot.
    const tints = [0x6f4bb8, 0x9a7ad6, 0x3f6fd0, 0x7aa6ea, 0xc24a8c, 0xe07fb0, 0x4a2d8a], byTint = tints.map(() => []);
    this.books = [];
    for (let i = 0; i < 46; i++) {
      let c; for (let t = 0; t < 60; t++) { const a = R() * TAU, y = 0.35 + R() * 2.2, rr = Math.sqrt(Math.max(0, 1 - (y / (r * 0.8)) ** 2)) * (r - 0.95) * Math.sqrt(R()); c = V(Math.cos(a) * rr, y, Math.sin(a) * rr); if (this.books.every(b => b.distanceTo(c) > 0.78 - t * 0.006)) break; }
      this.books.push(c); const pts = [], sz = 0.42 - i * 0.0035, ax = V(R() - 0.5, R() - 0.5, R() - 0.5).normalize(), qq = facing(ax);
      for (let k = 0; k <= 26; k++) { const t = k / 26, a = t * TAU * 3.2; pts.push(V(Math.cos(a) * sz * (0.55 + 0.4 * Math.sin(t * 9)), (t - 0.5) * sz * 2, Math.sin(a) * sz * (0.55 + 0.4 * Math.cos(t * 7))).applyQuaternion(qq).add(c).setY(Math.max(0.14, pts.length ? 0 : 0) || 0.14)); const v = pts.at(-1); v.y = Math.max(0.14, c.y + V(Math.cos(a) * sz * 0.8, (t - 0.5) * sz * 2, Math.sin(a) * sz * 0.8).applyQuaternion(qq).y); }
      byTint[(i >> 1) % tints.length].push(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 60, 0.095, 6));
    }
    byTint.forEach((l, i) => g.add(new T.Mesh(merge(l), stain(tints[i], { power: P, glow: 0x3355ff, id: 90 + i * 11 }))));
    // The nucleolus, where ribosomes are built.
    const nu = new T.Mesh(new T.IcosahedronGeometry(0.85, 3), stain(DYE.carmine, { power: P, jelly: 0.02, glow: 0x101a55 })); nu.position.set(0.5, 0.95, 0.7); g.add(nu);
    g.position.copy(LIB); this.reg('library', g, LIB.clone().add(V(0.8, 1.4, 1.2)), 11);
  }
  factories(R) {
    const g = new T.Group(), P = this.power.protein, walls = [], dots = [];
    const arcs = [[4.75, -0.9, 1.0], [4.75, 2.5, 4.9], [5.45, -0.75, 0.75], [5.45, 1.75, 2.35], [5.5, 2.65, 4.75], [6.15, -0.5, 0.55], [6.2, 2.8, 4.5], [6.85, -0.2, 0.3], [6.9, 3.05, 4.15]];
    for (const [r, a, b] of arcs) {
      const n = Math.round((b - a) * r / 0.16), path = [];
      for (let i = 0; i <= n; i++) { const t = a + (b - a) * i / n, rr = r + 0.13 * Math.sin(t * 9 + r * 4); path.push(V(LIB.x + Math.cos(t) * rr, 0, LIB.z + Math.sin(t) * rr)); }
      if (path.some(p => Math.hypot(p.x, p.z) > edge(Math.atan2(p.z, p.x)) - 0.7)) { const keep = path.filter(p => Math.hypot(p.x, p.z) < edge(Math.atan2(p.z, p.x)) - 0.8); path.length = 0; path.push(...keep); }
      if (path.length < 6) continue;
      walls.push(ribbonWall(path, 0.2, 1.05, 0.22));
      for (let i = 2; i < path.length - 2; i++) for (let k = 0; k < 5; k++) { if (R() < 0.3) continue; const p = path[i], d = path[i + 1].clone().sub(p).normalize(), side = k % 2 ? 1 : -1; dots.push(place(V(p.x - d.z * 0.14 * side, 0.12 + R() * 0.72, p.z + d.x * 0.14 * side).addScaledVector(d, R() * 0.16), undefined, 0.85 + R() * 0.3)); }
    }
    g.add(new T.Mesh(merge(walls), stain(DYE.methylenePale, { power: P, glow: 0x0a2a14, side: T.DoubleSide })), many(new T.IcosahedronGeometry(0.075, 1), stain(DYE.eosinDeep, { power: P }), dots));
    this.mills = dots.filter((_, i) => i % 40 === 0).map(m => V().setFromMatrixPosition(m).setY(0.9));
    this.reg('factories', g, V(LIB.x + 5.4, 0.6, LIB.z + 0.6), 6);
  }
  free(p, r, taken) {
    if (Math.hypot(p.x, p.z) > edge(Math.atan2(p.z, p.x)) - 0.75 - r) return false;
    const d = Math.hypot(p.x - LIB.x, p.z - LIB.z), a = Math.atan2(p.z - LIB.z, p.x - LIB.x);
    if (d < LIB_R + 0.3 + r) return false; const w = (a + TAU) % TAU;
    if (d < 7.2 + r && (w > 2.4 && w < 5.0 || a > -1 && a < 1.1)) return false;
    if (d < 5.7 + r && w > 1.7 && w < 2.4) return false;
    if (Math.hypot(p.x - HUB.x, p.z - HUB.z) < 1.1 + r) return false;
    if (Math.hypot(p.x - 0.2, p.z - 4.4) < 1.9 + r) return false;
    return taken.every(t => Math.hypot(t.x - p.x, t.z - p.z) > t.r + r);
  }
  stations(R) {
    const g = new T.Group(), P = this.power.stations, tak = this.taken = []; this.plants = [];
    const shells = [], opens = [], folds = [], floors = [], wins = [];
    for (let tries = 0; tries < 4000 && this.plants.length < 30; tries++) {
      const a = R() * TAU, r = Math.sqrt(R()) * 12, p = V(Math.cos(a) * r, 0.44, Math.sin(a) * r), len = 1.1 + R() * 1.1;
      if (!this.free(p, 0.55 + len * 0.3, tak)) continue; tak.push({ x: p.x, z: p.z, r: 0.5 + len * 0.3 });
      // Stations lie along the roads, which run out from the hub.
      const rot = -Math.atan2(p.z - HUB.z, p.x - HUB.x) + (R() - 0.5) * 0.5, q = yaw(rot), rad = 0.42 + R() * 0.08; this.plants.push({ p, q, len, rad });
      const base = place(p, q), lie = new T.Matrix4().makeRotationZ(Math.PI / 2), open = this.plants.length % 3 !== 1;
      if (!open) {
        shells.push(at(new T.CapsuleGeometry(rad, len, 8, 20), base.clone().multiply(lie)));
        for (let x = -len / 2; x <= len / 2 + 0.01; x += 0.3) for (const s of [-1, 1]) wins.push(base.clone().multiply(place(V(x, rad * 0.62, s * rad * 0.79), new T.Quaternion().setFromUnitVectors(V(0, 0, 1), V(0, 0.62, s * 0.79)))));
      } else {
        // Roof off: folded walls inside, thousands of turbines on each fold.
        const prof = []; for (let i = 0; i <= 8; i++) { const t = i / 8 * Math.PI / 2; prof.push(new T.Vector2(Math.max(1e-4, Math.sin(t) * rad), -len / 2 - Math.cos(t) * rad)); } for (let i = 8; i >= 0; i--) { const t = i / 8 * Math.PI / 2; prof.push(new T.Vector2(Math.max(1e-4, Math.sin(t) * rad), len / 2 + Math.cos(t) * rad)); }
        const half = (k, flip) => { const l = new T.LatheGeometry(prof.map(v => new T.Vector2(v.x * k, v.y * (1 - (1 - k) * 0.35))), 18, -0.32, Math.PI + 0.64); return at(l, base.clone().multiply(new T.Matrix4().makeRotationZ(-Math.PI / 2))); };
        opens.push(half(1), half(0.88));
        const fl = new T.PlaneGeometry(len + rad * 1.2, rad * 1.6); fl.rotateX(-Math.PI / 2); floors.push(at(fl, base.clone().multiply(place(V(0, -rad * 0.45, 0)))));
        let k = 0; for (let x = -len / 2 - rad * 0.4; x <= len / 2 + rad * 0.45; x += 0.21, k++) folds.push(at(new T.BoxGeometry(0.075, rad * 1.02, rad * 1.35), base.clone().multiply(place(V(x, -rad * 0.02, (k % 2 ? 1 : -1) * rad * 0.2)))));
      }
    }
    const red = stain(DYE.congo, { power: P, glow: 0xff3a10 }), pale = stain(DYE.saffron, { power: P, glow: 0x401004 });
    g.add(new T.Mesh(merge(shells), red), new T.Mesh(merge(opens), stain(DYE.congo, { power: P, side: T.DoubleSide, glow: 0xc02a0c })), new T.Mesh(merge(folds), pale), new T.Mesh(merge(floors), stain(DYE.picric, { power: P, window: true })), many(new T.CircleGeometry(0.075, 10), stain(DYE.picric, { power: P, window: true }), wins));
    const f = this.plants.filter((p, i) => (i + 1) % 3 !== 1).reduce((a, b) => b.p.z + b.p.x * 0.3 - Math.abs(b.p.x - 4) > a.p.z + a.p.x * 0.3 - Math.abs(a.p.x - 4) ? b : a); this.star = f; this.reg('stations', g, f.p.clone(), 3.6);
  }
  sorting(R) {
    // Golgi: a stack of flat bags, bent like a saddle, parcels budding from the rims.
    const g = new T.Group(), P = this.power.ground, c = V(0.2, 0, 4.4), gold = [0xc9871a, 0xdb9c22, 0xe9b233, 0xf3c750, 0xf9da7d], buds = [];
    gold.forEach((col, i) => {
      const s = new T.TorusGeometry(2.2, 0.32, 10, 34, 1.15 - i * 0.05); s.rotateZ(Math.PI / 2 - (1.15 - i * 0.05) / 2); s.translate(0, -2.2, 0); s.scale(1, 1, 0.42); s.rotateX(-Math.PI / 2); s.scale(1, 1.6, 1);
      const m = new T.Mesh(s, stain(col, { power: P, glow: 0x3a2a06 })); m.position.set(0, 0.5, -0.75 + i * 0.36); g.add(m);
      for (let k = 0; k < 5; k++) buds.push(place(V((R() < 0.5 ? -1 : 1) * (1.25 + R() * 0.25), 0.3 + R() * 0.5, -0.45 + i * 0.36 + R() * 0.3), undefined, 0.7 + R() * 0.6));
    });
    g.add(many(new T.IcosahedronGeometry(0.15, 2), stain(DYE.picric, { power: P }), buds));
    g.position.copy(c); g.rotation.y = 0.35; this.reg('sorting', g, c.clone().setY(0.5), 5);
  }
  roads(R) {
    const g = new T.Group(), P = this.power.roads; this.lanes = []; const tubes = [], pylons = [], N = 38;
    for (let i = 0; i < N; i++) {
      const a = i / N * TAU + (R() - 0.5) * 0.06, r = edge(a) - 0.75, end = V(Math.cos(a) * r, 0.45, Math.sin(a) * r), pts = [];
      for (let k = 0; k <= 14; k++) {
        const t = k / 14, p = HUB.clone().lerp(end, t); const dx = p.x - LIB.x, dz = p.z - LIB.z, d = Math.hypot(dx, dz);
        const want = LIB_R + 0.5; if (d < want) { p.x = LIB.x + dx / (d || 1) * want; p.z = LIB.z + dz / (d || 1) * want; }
        const over = d < 7.6 ? 1 - Math.max(0, d - 6.6) : 0; p.y = 0.98 + 0.55 * Math.max(0, over) - 0.12 * t; pts.push(p);
      }
      const curve = new T.CatmullRomCurve3(pts); const len = curve.getLength(); if (len < 3) continue;
      const frames = Math.round(len * 5), table = curve.getSpacedPoints(frames); this.lanes.push({ len, table, frames });
      tubes.push(new T.TubeGeometry(curve, Math.round(len * 3), 0.062, 7));
      for (let s = 1.2; s < len - 0.3; s += 1.35) { const p = curve.getPointAt(s / len); pylons.push(place(V(p.x, p.y / 2 - 0.02, p.z), undefined, V(1, p.y, 1))); }
    }
    g.add(new T.Mesh(merge(tubes), stain(DYE.malachitePale, { power: P, glow: 0x18a03a })), many(new T.CylinderGeometry(0.022, 0.035, 1, 5), stain(DYE.malachite, { power: P }), pylons));
    // Centrosome: two short barrels at right angles.
    const bar = []; for (const [q, o] of [[facing(V(1, 0.15, 0.2)), V(0.28, 0.12, 0)], [facing(V(-0.1, 1, 0.1)), V(-0.3, 0.1, 0.05)]]) for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; bar.push(place(V(Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2).applyQuaternion(q).add(o).add(HUB), q)); }
    g.add(many(new T.CylinderGeometry(0.06, 0.06, 0.62, 6), stain(DYE.malachite, { power: P, glow: 0x1c803a }), bar));
    this.reg('roads', g, HUB.clone(), 4);
    this.porters(R);
  }
  porters(R) {
    const n = this.nPorters = 84, P = this.power.roads, g = this.crew = new T.Group();
    const cols = [DYE.picric, DYE.white, DYE.methylene, DYE.eosinDeep], C = cols.map(dye);
    this.p = Array.from({ length: n }, (_, i) => ({ lane: Math.floor(R() * this.lanes.length), s: 1.6 + R() * 9, out: R() < 0.55, v: 0.6 + R() * 0.5, size: 0.6 + R() * 0.6, c: Math.floor(R() * 4), ph: R() * 6 }));
    const mk = (geo, m, k = n) => { const o = new T.InstancedMesh(geo, m, k); o.frustumCulled = false; o.instanceMatrix.setUsage(T.DynamicDrawUsage); g.add(o); return o; };
    this.load = mk(new T.IcosahedronGeometry(0.2, 2), stain(DYE.white, { power: P, glow: 0x223300 })); this.p.forEach((p, i) => this.load.setColorAt(i, C[p.c]));
    this.stalk = mk(new T.CylinderGeometry(0.016, 0.016, 1, 5), stain(DYE.ink, { power: full1 }));
    this.feet = mk(new T.SphereGeometry(0.052, 8, 6), stain(DYE.ink, { power: full1 }), n * 2);
    this.body.add(g); this.stepPorters(0);
  }
  lanePoint(l, s, out, up = 0) {
    const L = this.lanes[l], f = Math.max(0, Math.min(L.frames - 0.001, s / L.len * L.frames)), i = Math.floor(f); out.copy(L.table[i]).lerp(L.table[Math.min(L.frames, i + 1)], f - i); out.y += up; return out;
  }
  stepPorters(dt) {
    const a = this._a ??= V(), b = this._b ??= V(), c = this._c ??= V(), s1 = this._s ??= V(1, 1, 1);
    for (let i = 0; i < this.nPorters; i++) {
      const p = this.p[i], L = this.lanes[p.lane]; const run = this.power.roads.value;
      p.s += dt * p.v * (p.out ? 1 : -1) * run; p.ph += dt * p.v * run * 5.2;
      if (p.s > L.len - 0.1 || p.s < 1.5) { p.lane = Math.floor(this.rand() * this.lanes.length); const M = this.lanes[p.lane]; p.out = !p.out; p.s = p.out ? 1.55 : M.len - 0.15; }
      const stride = 0.13, u = Math.sin(p.ph), w = Math.cos(p.ph);
      this.lanePoint(p.lane, p.s + u * stride / 2, a, 0.075 + Math.max(0, w) * 0.05); this.lanePoint(p.lane, p.s - u * stride / 2, b, 0.075 + Math.max(0, -w) * 0.05);
      const h = 0.34 + p.size * 0.12; this.lanePoint(p.lane, p.s, c, h + 0.09 + Math.abs(u) * 0.02);
      m4.makeTranslation(a.x, a.y, a.z); this.feet.setMatrixAt(i * 2, m4); m4.makeTranslation(b.x, b.y, b.z); this.feet.setMatrixAt(i * 2 + 1, m4);
      m4.compose(c, q4.identity(), s1.setScalar(p.size)); this.load.setMatrixAt(i, m4);
      a.lerp(b, 0.5); m4.compose(b.copy(a).lerp(c, 0.5), q4.setFromUnitVectors(UP, c.sub(a).normalize()), s1.set(1, h - 0.05, 1)); this.stalk.setMatrixAt(i, m4);
    }
    for (const o of [this.feet, this.load, this.stalk]) o.instanceMatrix.needsUpdate = true;
  }
  yards(R) {
    const put = (n, r) => { const l = []; for (let t = 0; t < 3000 && l.length < n; t++) { const a = R() * TAU, d = Math.sqrt(R()) * 12, p = V(Math.cos(a) * d, 0, Math.sin(a) * d); if (this.free(p, r, this.taken)) { this.taken.push({ x: p.x, z: p.z, r }); l.push(p); } } return l; };
    const ly = new T.Group(), P = this.power.recycling, ls = put(17, 0.42), junk = [];
    ls.forEach(p => { for (let k = 0; k < 7; k++) junk.push(place(p.clone().add(V((R() - 0.5) * 0.42, 0.42 + R() * 0.12, (R() - 0.5) * 0.42)), facing(V(R() - 0.5, R() - 0.5, R() - 0.5)), 0.6 + R() * 0.6)); });
    const bowl = new T.SphereGeometry(0.42, 20, 12, 0, TAU, Math.PI * 0.36, Math.PI * 0.64);
    ly.add(many(bowl, stain(0x7a2f86, { power: P, side: T.DoubleSide, glow: 0x2a0838 }), ls.map(p => place(p.clone().setY(0.38), undefined, 0.85 + R() * 0.3))), many(new T.BoxGeometry(0.13, 0.13, 0.13), stain(0xd58fe0, { power: P }), junk));
    const f = ls.reduce((a, b) => b.z > a.z ? b : a); this.bins = ls; this.reg('recycling', ly, f.clone().setY(0.4), 3.2);
    // Proteasomes: small striped barrels that shred single proteins.
    const sh = [], ring = new T.TorusGeometry(0.105, 0.05, 6, 12); ring.rotateX(Math.PI / 2);
    for (const p of put(26, 0.16)) for (let k = 0; k < 4; k++) sh.push(place(p.clone().setY(0.06 + k * 0.095)));
    const sg = new T.Group(); sg.add(many(ring, stain(0xffffff, { power: P }), sh, i => dye([DYE.malachite, DYE.malachitePale, DYE.malachitePale, DYE.malachite][i % 4]))); this.reg('shredders', sg, V(), 3);
    // Free kitchens: strings of ribosomes on one copy.
    const pl = []; for (const p of put(34, 0.28)) { const a = R() * 6; for (let k = 0; k < 6; k++) pl.push(place(p.clone().add(V(Math.cos(a + k * 0.75) * 0.24, 0.09 + k * 0.012, Math.sin(a + k * 0.75) * 0.24)))); }
    const pg = new T.Group(); pg.add(many(new T.IcosahedronGeometry(0.095, 1), stain(DYE.eosinDeep, { power: this.power.protein }), pl)); this.reg('factories', pg, V(), 3);
    // Fuel tanks.
    const lg = new T.Group(); lg.add(many(new T.IcosahedronGeometry(0.33, 3), stain(DYE.paper, { power: this.power.ground, glow: 0x101010 }), put(9, 0.36).map(p => place(p.clone().setY(0.3), undefined, 0.7 + R() * 0.6)))); this.reg('tanks', lg, V(), 3);
    // The mast (primary cilium).
    const top = V(5.6, 0, -8.3), curve = new T.CatmullRomCurve3([top, top.clone().add(V(0.2, 1.7, -0.2)), top.clone().add(V(0.9, 3.4, -0.5)), top.clone().add(V(2, 4.8, -0.6))]);
    const mg = new T.Group(); mg.add(new T.Mesh(new T.TubeGeometry(curve, 30, 0.13, 8), stain(DYE.malachitePale, { power: this.power.calcium, glow: 0x0e6024 }))); const cap = new T.Mesh(new T.SphereGeometry(0.24, 14, 12), stain(DYE.picric, { power: this.power.calcium, window: true })); cap.position.copy(curve.getPoint(1)); mg.add(cap); this.reg('mast', mg, top.clone().setY(2.4), 6);
  }
  sea(R) {
    // The drop of salty water the town sits in, on a glass slide.
    const g = this.world = new T.Group(); this.root.add(g);
    const drop = k => this.outline(k, 200), poly = (pts, d, y, m) => { const e = new T.ExtrudeGeometry(new T.Shape(pts.map(p => new T.Vector2(p.x, -p.z))), { depth: d, bevelEnabled: false }); e.rotateX(-Math.PI / 2); const o = new T.Mesh(e, m); o.position.y = y; g.add(o); return o; };
    poly(drop(3.4), 0.12, -0.66, stain(DYE.sea, { glow: 0 }));
    // Waterlines, as on old harbour charts.
    const line = stain(0xf0aebb, { ink: 0, flat: 1 });
    [0.75, 1.25, 1.85, 2.6].forEach((k, i) => { const w = 0.05 - i * 0.008, a = drop(k), b = drop(k + w), s = new T.Shape(a.map(p => new T.Vector2(p.x, -p.z))); s.holes.push(new T.Path(b.map(p => new T.Vector2(p.x, -p.z)))); const s2 = new T.Shape(b.map(p => new T.Vector2(p.x, -p.z))); s2.holes.push(new T.Path(a.map(p => new T.Vector2(p.x, -p.z)))); const e = new T.ShapeGeometry(s2); e.rotateX(-Math.PI / 2); const m = new T.Mesh(e, line); m.position.y = -0.535; g.add(m); });
    // The glass slide, its label and the sticky edge of the label.
    const slab = (w, h, r) => { const q = new T.Shape(); q.moveTo(-w + r, -h); q.lineTo(w - r, -h); q.quadraticCurveTo(w, -h, w, -h + r); q.lineTo(w, h - r); q.quadraticCurveTo(w, h, w - r, h); q.lineTo(-w + r, h); q.quadraticCurveTo(-w, h, -w, h - r); q.lineTo(-w, -h + r); q.quadraticCurveTo(-w, -h, -w + r, -h); return q; };
    const sl = new T.ExtrudeGeometry(slab(46, 24, 0.8), { depth: 0.9, bevelEnabled: false }); sl.rotateX(-Math.PI / 2);
    const glass = new T.Mesh(sl, [stain(DYE.glass, { glow: 0 }), stain(DYE.glassEdge, { glow: 0 })]); glass.position.set(-13, -1.57, 0); g.add(glass);
    const cube = new T.BoxGeometry(0.17, 0.17, 0.17), out = [], inn = this.saltIn = [];
    for (let i = 0; i < 300; i++) { const a = R() * TAU, r = edge(a) + 0.75 + R() * 2.4; out.push(place(V(Math.cos(a) * r, -0.45, Math.sin(a) * r), yaw(R() * 6))); }
    g.add(many(cube, stain(DYE.white, { glow: 0 }), out));
    for (let i = 0; i < 260; i++) { const a = R() * TAU, r = edge(a) * Math.sqrt(0.25 + R() * 0.68), p = V(Math.cos(a) * r, 0.1, Math.sin(a) * r); if (Math.hypot(p.x - LIB.x, p.z - LIB.z) < LIB_R + 0.3) continue; inn.push(place(p, yaw(R() * 6))); }
    this.saltMesh = many(new T.BoxGeometry(0.27, 0.27, 0.27), stain(DYE.white), inn); this.saltMesh.count = 14; this.body.add(this.saltMesh);
    const hex = new T.CylinderGeometry(0.2, 0.2, 0.12, 6), sug = []; for (let i = 0; i < 70; i++) { const a = R() * TAU, r = edge(a) + 0.9 + R() * 2.2; sug.push(place(V(Math.cos(a) * r, -0.46, Math.sin(a) * r), yaw(R() * 6))); }
    this.sugar = many(hex, stain(DYE.eosinDeep, { glow: 0 }), sug); g.add(this.sugar);
  }
  batteries(R) {
    // Charged batteries (ATP) hop from the stations to whoever needs them.
    const geo = merge([new T.CylinderGeometry(0.07, 0.07, 0.17, 8), at(new T.CylinderGeometry(0.035, 0.035, 0.05, 6), place(V(0, 0.11, 0)))]);
    this.nB = 130; this.bat = new T.InstancedMesh(geo, stain(DYE.picric, { glow: 0x554400 }), this.nB); this.bat.frustumCulled = false; this.body.add(this.bat);
    this.homes = [...this.gates.map(g => g.p.clone().setY(0.6)), ...this.mills, ...this.mills, V(0.2, 0.6, 4.4), V(0.4, 0.6, 4.2), LIB.clone().add(V(1.5, 1, 2)), LIB.clone().add(V(2.2, 0.8, 1.5)), ...this.bins];
    this.b = Array.from({ length: this.nB }, () => ({ t: R(), v: 0.25 + R() * 0.2, a: this.plants[Math.floor(R() * this.plants.length)].p, b: this.homes[Math.floor(R() * this.homes.length)] }));
  }
  stepBatteries(dt) {
    const s = this._s ??= V(1, 1, 1), p = this._bp ??= V(), n = this.nB * this.power.stations.value;
    this.b.forEach((b, i) => {
      b.t += dt * b.v; if (b.t > 1) { b.t = 0; b.a = this.plants[Math.floor(this.rand() * this.plants.length)].p; b.b = this.homes[Math.floor(this.rand() * this.homes.length)]; b.off = i > n; }
      const t = b.t, d = b.a.distanceTo(b.b); p.lerpVectors(b.a, b.b, t); p.y += Math.sin(t * Math.PI) * (0.6 + d * 0.13); s.setScalar(b.off ? 0.0001 : Math.min(1, t * 8, (1 - t) * 8)); q4.setFromAxisAngle(_ax, t * 9 + i); m4.compose(p, q4, s); this.bat.setMatrixAt(i, m4);
    }); this.bat.instanceMatrix.needsUpdate = true;
  }
  tangles(R) {
    // Crumpled proteins: what heat leaves lying about.
    const pts = Array.from({ length: 9 }, () => V(R() - 0.5, R() * 0.8, R() - 0.5).multiplyScalar(0.62)), l = [];
    for (let i = 0; i < 160; i++) { const a = R() * TAU, r = Math.sqrt(R()) * 0.9 * edge(a), p = V(Math.cos(a) * r, 0, Math.sin(a) * r); if (Math.hypot(p.x - LIB.x, p.z - LIB.z) > LIB_R + 0.2) l.push(place(p, yaw(R() * 6), 0.7 + R() * 0.7)); }
    this.junkMesh = many(new T.TubeGeometry(new T.CatmullRomCurve3(pts, true), 40, 0.05, 5), stain(0x8b7f95), l); this.junkMesh.count = 2; this.body.add(this.junkMesh);
  }
  /** Show an engine reading. */
  show(o, dt) {
    const P = this.power, k = 1 - Math.exp(-dt * 7), go = (n, v) => { P[n].value += (v - P[n].value) * k; };
    go('protein', o.protein); go('copying', o.copying); go('salt', o.salt); go('calcium', o.calcium); go('stations', o.stations); go('roads', o.roads ?? 1);
    go('ground', 0.12 + 0.88 * (o.power ?? 1)); go('recycling', o.recyclingLit ?? 0.9);
    const sw = Math.min(1.22, Math.cbrt(o.swell ?? 1)); this.body.scale.x += (sw - this.body.scale.x) * k; this.body.scale.z = this.body.scale.x;
    if (o.crumpled !== undefined) this.junkMesh.count = Math.round(Math.min(this.junkMesh.instanceMatrix.count, 1 + 34 * Math.max(0, o.crumpled - 0.035)));
    this.saltMesh.count = Math.round(Math.min(this.saltIn.length, 14 + Math.max(0, (o.sodium ?? 20) - 20) * 2.4));
  }
  tick(dt) { this.stepPorters(dt); this.stepBatteries(dt); this.pickSmooth(dt); }
  pick(id) { this.picked = id; }
  pickSmooth(dt) { for (const p of Object.values(this.places)) for (const m of p.mats) { const u = m.uniforms.uPick, t = this.picked === p.id ? 1 : 0; u.value += (t - u.value) * Math.min(1, dt * 10); } }
}
const full1 = { value: 1 }, _ax = V(0.3, 0.5, 0.8).normalize();

// Close-up sets: things far too small to see from the town.
import * as T from '../vendor/three.js';
import { mergeGeometries } from '../vendor/three.js';
import { stain, dye, DYE } from './render.js';
import { V, place, facing, yaw, many, dice } from './town.js';
const TAU = Math.PI * 2;
/** Something that arrives late, overshoots a little and settles. */
export class Spring {
  constructor(x = 0, k = 90, c = 11) { this.x = this.to = x; this.v = 0; this.k = k; this.c = c; }
  tick(dt) { for (let t = Math.min(dt, 0.1); t > 0; t -= 0.008) { const h = Math.min(t, 0.008); this.v += (this.k * (this.to - this.x) - this.c * this.v) * h; this.x += this.v * h; } return this.x; }
  snap(x) { this.x = this.to = x; this.v = 0; }
}
export class Spring3 {
  constructor(p, k, c) { this.s = [new Spring(p.x, k, c), new Spring(p.y, k, c), new Spring(p.z, k, c)]; }
  to(p) { this.s[0].to = p.x; this.s[1].to = p.y; this.s[2].to = p.z; return this; }
  snap(p) { this.s[0].snap(p.x); this.s[1].snap(p.y); this.s[2].snap(p.z); return this; }
  tick(dt, out) { out.set(this.s[0].tick(dt), this.s[1].tick(dt), this.s[2].tick(dt)); }
}
const rbox = (w, h, d, r = 0.15) => { const s = new T.Shape(); s.moveTo(-w / 2 + r, -h / 2); s.lineTo(w / 2 - r, -h / 2); s.absarc(w / 2 - r, -h / 2 + r, r, -Math.PI / 2, 0); s.lineTo(w / 2, h / 2 - r); s.absarc(w / 2 - r, h / 2 - r, r, 0, Math.PI / 2); s.lineTo(-w / 2 + r, h / 2); s.absarc(-w / 2 + r, h / 2 - r, r, Math.PI / 2, Math.PI); s.lineTo(-w / 2, -h / 2 + r); s.absarc(-w / 2 + r, -h / 2 + r, r, Math.PI, Math.PI * 1.5); const g = new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 6 }); g.translate(0, 0, -d / 2); return g; };

/** The town's main switch: a big brass-and-glass knife switch. */
export class Lever {
  constructor() {
    const g = this.root = new T.Group();
    const base = rbox(3.4, 6.6, 0.55, 0.5); base.rotateX(-Math.PI / 2); g.add(new T.Mesh(base, stain(DYE.violetDeep)));
    const brass = stain(0xe9b233), jaw = [];
    for (const z of [-2.2, 1.7]) for (const x of [-0.75, 0.75]) for (const o of [-0.16, 0.16]) { const j = new T.BoxGeometry(0.12, 1.1, 0.7); j.translate(x + o, 0.8, z); jaw.push(j); }
    g.add(new T.Mesh(mergeGeometries(jaw), brass));
    const arm = this.arm = new T.Group(); arm.position.set(0, 0.85, 1.7); g.add(arm);
    const bl = []; for (const x of [-0.75, 0.75]) { const b = new T.BoxGeometry(0.18, 0.5, 4.5); b.translate(x, 0, -2.1); bl.push(b); }
    const bar = new T.BoxGeometry(1.9, 0.4, 0.35); bar.translate(0, 0, -4.3); bl.push(bar); arm.add(new T.Mesh(mergeGeometries(bl), brass));
    const h = new T.CapsuleGeometry(0.42, 1.7, 8, 20); h.rotateX(Math.PI / 2); h.translate(0, 0, -5.7); arm.add(new T.Mesh(h, stain(DYE.congo)));
    this.s = new Spring(1, 120, 13); this.hit = []; g.traverse(o => { if (o.isMesh) { o.userData.lever = true; this.hit.push(o); } });
  }
  tick(dt) { const x = this.s.tick(dt); this.arm.rotation.x = (1 - x) * 1.95 + 0.04; return x; }
}

/* ---------- Copying a recipe ---------- */
export const LETTER = { A: { c: DYE.picric, pair: 'U', k: 0 }, U: { c: DYE.methylene, pair: 'A', k: 1 }, G: { c: DYE.malachite, pair: 'C', k: 2 }, C: { c: DYE.eosinDeep, pair: 'G', k: 3 } };
/** A letter block. Its lip fits only its partner: point into notch, round into cup. */
function letterGeo(l, up) {
  const s = new T.Shape(), w = 0.46, h = 0.75, k = LETTER[l].k, y = up ? h : -h, dir = up ? 1 : -1;
  s.moveTo(-w, 0); s.lineTo(w, 0); s.lineTo(w, y * 0.62);
  const e = y * 0.62;
  if (k === 0) { s.lineTo(0.3, e); s.lineTo(0, e + dir * 0.36); s.lineTo(-0.3, e); }
  if (k === 1) { s.lineTo(0.31, e); s.lineTo(0, e - dir * 0.37); s.lineTo(-0.31, e); }
  if (k === 2) { s.lineTo(0.28, e); for (let a = 0; a <= 12; a++) s.lineTo(Math.cos(a / 12 * Math.PI) * 0.28, e + dir * Math.sin(a / 12 * Math.PI) * 0.34); }
  if (k === 3) { s.lineTo(0.29, e); for (let a = 0; a <= 12; a++) s.lineTo(Math.cos(a / 12 * Math.PI) * 0.29, e - dir * Math.sin(a / 12 * Math.PI) * 0.35); }
  s.lineTo(-w, e); s.lineTo(-w, 0);
  const g = new T.ExtrudeGeometry(s, { depth: 0.7, bevelEnabled: false }); g.translate(0, 0, -0.35); return g;
}
const CODON = { AUG: 0xc9871a, GGU: DYE.malachite, CCU: DYE.congo, GCU: DYE.methylene };
export class PrintSet {
  constructor() {
    const g = this.root = new T.Group(); this.anim = [];
    this.copy = 'AUGGGUCCUGCU'; this.n = this.copy.length; this.made = 0; this.x0 = -(this.n - 1) / 2;
    const desk = new T.Mesh(new T.PlaneGeometry(200, 200), stain(0xd9cbf2)); desk.position.z = -1.6; g.add(desk);
    this.mats = Object.fromEntries(Object.keys(LETTER).map(l => [l, stain(LETTER[l].c)]));
    [...this.copy].forEach((l, i) => { const m = new T.Mesh(letterGeo(LETTER[l].pair, true), this.mats[LETTER[l].pair]); m.position.set(this.x0 + i, -0.9, 0); g.add(m); });
    const rail = new T.Mesh(rbox(this.n + 0.5, 0.34, 1, 0.16), stain(DYE.haematoxylin)); rail.position.set(0, -1.07, 0); g.add(rail);
    // The four blocks to choose from.
    this.tray = 'AUGC'.split('').map((l, i) => { const m = new T.Mesh(letterGeo(l, false), this.mats[l]); m.position.set((i - 1.5) * 1.75, -2.75, 0.4); m.scale.setScalar(1.25); m.userData.letter = l; m.userData.sp = new Spring(1, 160, 9); g.add(m); return m; });
    // The marker over the next empty place.
    this.mark = new T.Mesh(new T.ConeGeometry(0.2, 0.36, 4), stain(DYE.ink)); this.mark.rotation.x = Math.PI; g.add(this.mark);
    // The ribosome: two lobes that clamp around the copy.
    const rb = this.rib = new T.Group(); const a = new T.Mesh(new T.IcosahedronGeometry(1.75, 4), stain(DYE.eosinDeep, { jelly: 0.05 })); a.scale.set(1.15, 0.95, 0.8); a.position.y = 1.65; const b = new T.Mesh(new T.IcosahedronGeometry(1.35, 4), stain(DYE.eosin, { jelly: 0.05 })); b.scale.set(1.3, 0.62, 0.8); b.position.y = -0.95; rb.add(a, b); rb.position.set(-16, 0.3, -0.9); g.add(rb); this.ribX = new Spring(-16, 30, 9);
    this.strand = []; this.beads = []; this.t = 0; this.lift = new Spring(0, 40, 9);
    this.back = new T.Mesh(rbox(this.n + 0.3, 0.26, 0.9, 0.12), stain(DYE.white)); this.back.scale.x = 0.0001; g.add(this.back); this.backS = new Spring(0, 60, 11);
  }
  get next() { return this.copy[this.made]; }
  tap(l) {
    if (this.made >= this.n) return false; const tr = this.tray.find(m => m.userData.letter === l);
    if (l !== this.next) { tr.userData.wrong = 0.5; return false; }
    const m = new T.Mesh(tr.geometry, this.mats[l]); m.userData.p = new Spring3(tr.position, 130, 14).to(V(this.x0 + this.made, 0.72, 0)); m.userData.i = this.made; m.scale.setScalar(1.25); this.root.add(m); this.strand.push(m); tr.userData.sp.v = -7; this.made++; return true;
  }
  /** Send the copy out and read it three letters at a time. */
  read() { this.reading = 0; this.lift.to = 1; }
  tick(dt) {
    this.t += dt; const L = this.lift.tick(dt) * 1.2, x = this.ribX.tick(dt); this.rib.position.x = x; this.rib.position.y = 0.3 + L;
    this.backS.to = this.made; this.back.scale.x = Math.max(0.0001, this.backS.tick(dt) / this.n); this.back.position.set(this.x0 - 0.5 + this.back.scale.x * this.n / 2, 0.86 + L, 0);
    for (const m of this.strand) { m.userData.p.tick(dt, m.position); m.position.y += L; m.scale.setScalar(m.scale.x + (1 - m.scale.x) * Math.min(1, dt * 8)); }
    for (const m of this.tray) { const u = m.userData; u.wrong = Math.max(0, (u.wrong || 0) - dt); m.rotation.z = Math.sin(this.t * 40) * u.wrong * 0.5; m.scale.setScalar(1.25 * u.sp.tick(dt)); m.position.y = -2.75 - (this.lift.x) * 4; }
    this.mark.visible = this.made < this.n; this.mark.position.set(this.x0 + this.made, 1.25 + Math.sin(this.t * 4) * 0.12, 0); this.mark.rotation.y = this.t * 2;
    if (this.reading !== undefined && this.lift.x > 0.8) {
      this.reading += dt * 0.62; const c = Math.min(4, Math.floor(this.reading)); this.ribX.to = this.reading < 4.2 ? this.x0 + 1 + Math.min(3, Math.max(0, c)) * 3 : 17;
      while (this.beads.length < c) { const k = this.copy.slice(this.beads.length * 3, this.beads.length * 3 + 3), b = new T.Mesh(new T.IcosahedronGeometry(0.52, 3), stain(CODON[k])); b.userData.p = new Spring3(V(x, 3.4, -0.5), 60, 8); this.root.add(b); this.beads.push(b); }
      this.beads.forEach((b, i) => { const j = this.beads.length - 1 - i, lead = this.reading > 4.4; b.userData.p.to(lead ? V((i - 1.5) * 1.02, 4.1 + Math.sin(this.t * 3 + i) * 0.12, 0.6) : V(x - 0.2 - j * 0.85, 4.15 + Math.sin(this.t * 2 + i) * 0.1 + j * 0.12, 0.3)); b.userData.p.tick(dt, b.position); });
      if (this.reading > 6) this.done = true;
    }
  }
}

/* ---------- Folding a chain: the HP lattice model (Lau & Dill 1989) ---------- */
export const CHAIN = 'HPHPPHHPPH';
const DIR = [[1, 0], [0, 1], [-1, 0], [0, -1]];
export function walk(turns) { let d = 0, x = 0, y = 0; const p = [[0, 0], [1, 0]]; x = 1; for (const t of turns) { d = (d + t + 4) % 4; x += DIR[d][0]; y += DIR[d][1]; p.push([x, y]); } return p; }
export const clash = p => new Set(p.map(String)).size < p.length;
export function touches(p, seq = CHAIN) { let n = 0; for (let i = 0; i < p.length; i++) for (let j = i + 3; j < p.length; j++) if (seq[i] === 'H' && seq[j] === 'H' && Math.abs(p[i][0] - p[j][0]) + Math.abs(p[i][1] - p[j][1]) === 1) n++; return n; }
/** Try every possible fold; there are few enough to be certain. */
export function best(seq = CHAIN) { let top = 0, turns = null; const n = seq.length - 2, t = new Array(n).fill(0); (function go(i) { if (i === n) { const p = walk(t); if (!clash(p)) { const c = touches(p, seq); if (c > top) { top = c; turns = [...t]; } } return; } for (const k of [0, 1, -1]) { t[i] = k; go(i + 1); } })(0); return { top, turns }; }
export class FoldSet {
  constructor() {
    const g = this.root = new T.Group(); this.turns = new Array(CHAIN.length - 2).fill(0); this.goal = best(); this.heat = 0; this.t = 0;
    const bg = new T.Mesh(new T.PlaneGeometry(200, 200), stain(DYE.eosinPale)); bg.position.z = -1.4; g.add(bg);
    this.peg = many(new T.CircleGeometry(0.09, 12), stain(DYE.eosin, { ink: 0 }), Array.from({ length: 17 * 13 }, (_, i) => place(V((i % 17 - 8) * 1.25, (Math.floor(i / 17) - 6) * 1.25, -1.38)))); g.add(this.peg);
    this.H = stain(DYE.picric); this.P = stain(DYE.methylenePale);
    this.balls = [...CHAIN].map((c, i) => { const m = new T.Mesh(new T.IcosahedronGeometry(0.5, 4), c === 'H' ? this.H : this.P); m.userData.bead = i; m.userData.p = new Spring3(V((i - 4.5) * 1.25, 0, 0), 120, 12); g.add(m); return m; });
    this.rods = CHAIN.slice(1).split('').map(() => { const m = new T.Mesh(new T.CylinderGeometry(0.15, 0.15, 1, 10), stain(DYE.ink)); g.add(m); return m; });
    this.links = Array.from({ length: 6 }, () => { const m = new T.Mesh(new T.TorusGeometry(0.62, 0.085, 8, 30), stain(DYE.congo)); m.visible = false; g.add(m); return m; });
    // The helper: a barrel that swallows a crumpled chain and lets it try again.
    const h = this.helper = new T.Group(), rg = new T.TorusGeometry(2.7, 0.62, 12, 40); for (let i = 0; i < 4; i++) { const r = new T.Mesh(rg, stain(i % 2 ? DYE.malachitePale : DYE.malachite)); r.position.z = i * 0.95 - 1; h.add(r); } h.position.set(0, 24, 0); g.add(h); this.hy = new Spring(24, 26, 8);
    this.lay();
  }
  lay() { const p = this.pos = walk(this.turns), cx = (Math.min(...p.map(q => q[0])) + Math.max(...p.map(q => q[0]))) / 2, cy = (Math.min(...p.map(q => q[1])) + Math.max(...p.map(q => q[1]))) / 2; this.balls.forEach((b, i) => b.userData.p.to(V((p[i][0] - cx) * 1.25, (p[i][1] - cy) * 1.25, 0))); this.n = touches(p); }
  /** Bend at a bead: everything after it swings a quarter turn. */
  bend(i) {
    if (i < 1 || i > CHAIN.length - 2) { this.balls[i].userData.no = 0.4; return false; }
    for (const s of [1, -1, 2]) { const t = [...this.turns], v = t[i - 1] + (s === 2 ? 0 : s); if (s === 2) break; t[i - 1] = v > 1 ? -1 : v < -1 ? 1 : v; if (!clash(walk(t))) { this.turns = t; this.lay(); return true; } }
    this.balls[i].userData.no = 0.4; return false;
  }
  set(turns) { this.turns = [...turns]; this.lay(); }
  get solved() { return this.n >= this.goal.top; }
  tick(dt) {
    this.t += dt; const j = this.heat * 0.32;
    this.balls.forEach((b, i) => { const u = b.userData; u.p.tick(dt, b.position); u.no = Math.max(0, (u.no || 0) - dt); b.position.x += Math.sin(this.t * 31 + i * 2) * j + Math.sin(this.t * 60) * u.no * 0.3; b.position.y += Math.cos(this.t * 27 + i * 3) * j; });
    this.rods.forEach((r, i) => { const a = this.balls[i].position, b = this.balls[i + 1].position; r.position.lerpVectors(a, b, 0.5); r.quaternion.copy(facing(b.clone().sub(a))); r.scale.y = a.distanceTo(b); });
    let k = 0; const p = this.pos, vis = this.heat < 0.3; for (let a = 0; a < p.length; a++) for (let b = a + 3; b < p.length; b++) if (vis && k < 6 && CHAIN[a] === 'H' && CHAIN[b] === 'H' && Math.abs(p[a][0] - p[b][0]) + Math.abs(p[a][1] - p[b][1]) === 1) { const m = this.links[k++]; m.visible = true; m.position.lerpVectors(this.balls[a].position, this.balls[b].position, 0.5); m.position.z = 0.42; m.scale.setScalar(0.36 + 0.03 * Math.sin(this.t * 5)); }
    for (; k < 6; k++) this.links[k].visible = false;
    this.helper.position.y = this.hy.tick(dt); this.helper.rotation.z = this.t * 0.4;
  }
}

/* ---------- One town becomes two ---------- */
export class SplitSet {
  constructor() {
    const g = this.root = new T.Group(), R = dice(4); this.N = 8; this.t = 0; this.pinch = new Spring(0, 5, 4.6); this.apart = new Spring(0, 6, 5); this.pull = new Spring(0, 7, 5);
    const bg = new T.Mesh(new T.PlaneGeometry(300, 300), stain(DYE.sea)); bg.position.z = -1.6; g.add(bg);
    this.nb = 150; this.headGeo = new T.IcosahedronGeometry(0.23, 1); this.heads = new T.InstancedMesh(this.headGeo, stain(DYE.malachite), this.nb * 2); this.heads.frustumCulled = false; g.add(this.heads);
    const f = this.floor = new T.BufferGeometry(); f.setAttribute('position', new T.BufferAttribute(new Float32Array((this.nb + 2) * 2 * 3), 3)); f.setAttribute('normal', new T.BufferAttribute(new Float32Array((this.nb + 2) * 2 * 3).map((_, i) => i % 3 === 2 ? 1 : 0), 3)); f.setAttribute('uv', new T.BufferAttribute(new Float32Array((this.nb + 2) * 4), 2));
    const idx = []; for (const o of [0, this.nb + 2]) for (let i = 0; i < this.nb; i++) idx.push(o, o + 1 + i, o + 2 + i); f.setIndex(idx); const fm = new T.Mesh(f, stain(DYE.eosin)); fm.frustumCulled = false; g.add(fm);
    this.poles = [-1, 1].map(s => { const p = new T.Group(); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, c = new T.Mesh(this._cy ??= new T.CylinderGeometry(0.09, 0.09, 0.8, 6), this._cm ??= stain(DYE.malachite)); c.rotation.x = Math.PI / 2; c.position.set(Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0); p.add(c); } p.position.set(s * 6.2, 0, 0.2); g.add(p); return p; });
    const tints = [0x6f4bb8, 0x3f6fd0, 0xc24a8c, 0x7aa6ea, 0x9a7ad6, 0xe07fb0, 0x4a2d8a, 0x5b8ee0], order = [3, 6, 0, 5, 2, 7, 1, 4];
    this.xs = order.map((slot, i) => {
      const len = 0.62 + R() * 0.2, half = s => { const c = new T.CatmullRomCurve3([V(s * 0.34, len, 0), V(s * 0.13, len * 0.35, 0), V(s * 0.1, 0, 0), V(s * 0.13, -len * 0.35, 0), V(s * 0.34, -len, 0)]); const m = new T.Mesh(new T.TubeGeometry(c, 20, 0.15, 8), stain(tints[i], { id: 60 + i })); m.userData.x = i; const e = new T.SphereGeometry(0.15, 10, 8); for (const y of [len, -len]) { const q = new T.Mesh(e, m.material); q.position.set(s * 0.34, y, 0); q.userData.x = i; m.add(q); } return m; };
      const l = half(-1), r = half(1); g.add(l, r); const from = V((R() - 0.5) * 6, (R() - 0.5) * 7, 0.3), y = (slot - 3.5) * 1.18;
      const rope = [-1, 1].map(() => { const m = new T.Mesh(new T.CylinderGeometry(0.055, 0.055, 1, 6), stain(DYE.white)); m.visible = false; g.add(m); return m; });
      return { l, r, rope, home: V(0, y, 0.3), sp: new Spring3(from, 40, 8), from, on: false, rot: new Spring(R() * 3 - 1.5, 40, 7) };
    });
    for (let k = 0; k < 40; k++) for (const a of this.xs) for (const b of this.xs) if (a !== b) { const d = a.from.clone().sub(b.from), l = d.length() || 1; if (l < 1.9) { d.multiplyScalar((1.9 - l) / l / 2); a.from.add(d); b.from.sub(d); a.from.clampLength(0, 4.6); b.from.clampLength(0, 4.6); } } this.xs.forEach(x => x.sp.snap(x.from));
    this.homes = [-1, 1].map(() => { const h = new T.Mesh(new T.CircleGeometry(3.1, 48), stain(DYE.violetPale)); h.position.z = -1; h.scale.setScalar(0.001); g.add(h); return h; });
    this.tick(0);
  }
  hook(i) { const x = this.xs[i]; if (x.on) return false; x.on = true; x.sp.to(x.home); x.rot.to = 0; return true; }
  get left() { return this.xs.filter(x => !x.on).length; }
  go() { this.pull.to = 1; }
  tick(dt) {
    this.t += dt; const u = this.pull.tick(dt); if (u > 0.75) this.pinch.to = 1; const p = Math.min(0.9995, Math.max(0, this.pinch.tick(dt))); if (p > 0.985) { this.cut = true; this.apart.to = 1; } const ap = this.apart.tick(dt);
    // Cassini ovals: one smooth curve that pinches from a circle into two loops.
    const B = 7.6, pos = this.floor.attributes.position, m = new T.Matrix4(), push = [], b2 = B * B, a = B * p, a2 = a * a, px = 6.2 + ap * 1.0;
    for (let i = 0; i < this.nb; i++) { const th = i / this.nb * TAU, r = Math.sqrt(a2 * Math.cos(2 * th) + Math.sqrt(Math.max(0, b2 * b2 - a2 * a2 * Math.sin(2 * th) ** 2))); const x = Math.cos(th) * r, y = Math.sin(th) * r; 
      // Once cut, each loop rounds up into its own town.
      const sd = Math.cos(th) >= 0 ? 1 : -1, ph = 2 * (sd > 0 ? Math.atan2(Math.sin(th), Math.cos(th)) : Math.atan2(Math.sin(th), -Math.cos(th))), tx = sd * (px + Math.cos(ph) * 5.2), ty = Math.sin(ph) * 5.2, k = Math.min(1, Math.max(0, ap)); push.push(x + (tx - x) * k, y + (ty - y) * k, sd); }
    const wob = i => 1 + 0.012 * Math.sin(this.t * 2 + i * 0.5);
    for (const o of [0, 1]) { const s = o ? 1 : -1, off = o * (this.nb + 2); pos.setXYZ(off, s * px * Math.min(1, ap * 1.2), 0, -1.2); for (let i = 0; i <= this.nb; i++) { const j = i % this.nb; let x = push[j * 3], y = push[j * 3 + 1]; if (push[j * 3 + 2] !== s) { const e = s > 0 ? (j < this.nb / 2 ? Math.floor(this.nb / 4) : Math.ceil(this.nb * 0.75)) : (j < this.nb / 4 + 1 ? Math.ceil(this.nb / 4) : Math.floor(this.nb * 0.75)); x = push[e * 3] * Math.min(1, ap * 4); y = push[e * 3 + 1]; } pos.setXYZ(off + 1 + i, x * wob(j), y * wob(j), -1.2); } } pos.needsUpdate = true;
    for (let i = 0; i < this.nb; i++) { const x = push[i * 3] * wob(i), y = push[i * 3 + 1] * wob(i), l = Math.hypot(x, y) || 1; m.makeTranslation(x + x / l * 0.24, y + y / l * 0.24, -0.6); this.heads.setMatrixAt(i * 2, m); m.makeTranslation(x - x / l * 0.24, y - y / l * 0.24, -0.6); this.heads.setMatrixAt(i * 2 + 1, m); } this.heads.instanceMatrix.needsUpdate = true;
    this.poles[0].position.x = -px; this.poles[1].position.x = px;
    const c = V(0, 0, 0); for (const [i, x] of this.xs.entries()) { x.sp.tick(dt, c); if (!x.on) { c.x += Math.sin(this.t * 1.3 + i) * 0.12; c.y += Math.cos(this.t * 1.1 + i * 2) * 0.12; } const z = x.rot.tick(dt), sh = u * (px - 1.5 + ap * 1.5), squeeze = 1 - 0.62 * u; x.l.position.set(c.x - sh, c.y * squeeze, 0.3); x.r.position.set(c.x + sh, c.y * squeeze, 0.3); x.l.rotation.z = z; x.r.rotation.z = z;
      x.rope.forEach((r, k) => { r.visible = x.on && u < 0.97; if (!r.visible) return; const e = this.poles[k].position, h = (k ? x.r : x.l).position, d = V(h.x + (k ? 0.1 : -0.1) - e.x, h.y - e.y, 0); r.position.set(e.x + d.x / 2, e.y + d.y / 2, 0); r.scale.y = Math.max(0.01, d.length()); r.quaternion.copy(facing(d)); }); }
    this.homes.forEach((h, i) => { h.position.x = (i ? 1 : -1) * px; h.scale.setScalar(Math.max(0.001, ap)); });
    if (ap > 0.9) this.done = true;
  }
}

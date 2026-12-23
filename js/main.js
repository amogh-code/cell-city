import * as T from '../vendor/three.js';
import { Press, shared, stain, DYE } from './render.js';
import { TownView, V, HUB, LIB } from './town.js';
import { Lever, PrintSet, FoldSet, SplitSet, Spring, Spring3, CHAIN } from './stage.js';
import { Town, Clock, districtPower, supply, ATP_FULL, ATP_QUICK, period } from './engine.js';

const $ = s => document.querySelector(s), calm = matchMedia('(prefers-reduced-motion: reduce)').matches, query = new URLSearchParams(location.search);
const canvas = $('#view'), press = new Press(canvas), scene = new T.Scene(), camera = new T.PerspectiveCamera(26, 1, 1, 260);
const view = new TownView(), lever = new Lever(); scene.add(view.root); view.root.add(lever.root);
const stage = new T.Group(); scene.add(stage);
const FULL = { power: 1, protein: 1, copying: 1, salt: 1, calcium: 1, stations: 1, roads: 1, swell: 1, sodium: 20, crumpled: 0.039 };
let reading = { ...FULL }, W = 1, H = 1, realNames = false;

/* ---------- Names ---------- */
export const PLACES = {
  library: ['Library', 'Nucleus', '46 books. Only copies ever leave.'],
  factories: ['Factory streets', 'Ribosomes and ER', 'About 10,000,000 machines, five links a second each.'],
  stations: ['Power stations', 'Mitochondria', '30 batteries from every sugar.'],
  gates: ['Salt pumps', 'Sodium pumps', 'Three salts out, two potassiums in, one battery.'],
  sorting: ['Sorting office', 'Golgi', 'Reads the address on every parcel.'],
  roads: ['High roads', 'Microtubules', 'Porters take a hundred tiny steps a second.'],
  recycling: ['Recycling yard', 'Lysosome', 'Runs three times harder when food stops.'],
  shredders: ['Shredder', 'Proteasome', 'Eats one broken protein at a time.'],
  wall: ['Town wall', 'Cell membrane', 'Just two molecules thick.'],
  tanks: ['Fuel tanks', 'Lipid droplets', 'Fat, saved for later.'],
  mast: ['Mast', 'Primary cilium', 'Listens to the neighbours.'],
};
const nameOf = id => PLACES[id][realNames ? 1 : 0];

/* ---------- Words on screen ---------- */
const pop = (el, t) => { el.textContent = t; el.classList.remove('in'); void el.offsetWidth; el.classList.add('in'); };
const say = (t, h = '') => { if (press.scope) return; if ($('#say').textContent !== t) pop($('#say'), t); if ($('#hint').textContent !== h) pop($('#hint'), h); };
const panel = $('#panel');
function el(tag, props = {}, ...kids) { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; }
const pinBox = $('#pins'); let pins = [];
/** A sign planted in the town. at() gives its spot. */
function pin(text, at, { go, off, cls = '' } = {}) { const e = el(go ? 'button' : 'div', { className: 'pin ' + (go ? 'go ' : '') + cls }); e.innerHTML = text; if (go) e.onclick = go; pinBox.append(e); const p = { e, at, off }; pins.push(p); return p; }
const clearPins = () => { pins.forEach(p => p.e.remove()); pins = []; };
const _p = V();
function layPins() {
  const spots = pins.map(p => { _p.copy(p.at()).project(camera); return { p, x: (_p.x + 1) / 2 * W, y: (1 - _p.y) / 2 * H, w: p.e.offsetWidth, h: p.e.offsetHeight }; }).sort((a, b) => a.y - b.y);
  spots.forEach((s, i) => { s.x = Math.max(s.w / 2 + 8, Math.min(W - s.w / 2 - 8, s.x)); s.y = Math.max(s.h + 30, s.y); });
  for (let i = spots.length - 2; i >= 0; i--) for (let j = i + 1; j < spots.length; j++) { const a = spots[i], b = spots[j]; if (Math.abs(a.x - b.x) < (a.w + b.w) / 2 + 4 && Math.abs(a.y - b.y) < a.h + 4) a.y = b.y - b.h - 5; }
  for (const s of spots) { s.x = Math.max(s.w / 2 + 8, Math.min(W - s.w / 2 - 8, s.x)); s.p.e.style.transform = `translate(${(s.x - s.w / 2).toFixed(1)}px,${(s.y - s.h - 22).toFixed(1)}px)`; if (s.p.off) s.p.e.classList.toggle('off', s.p.off()); }
}

/* ---------- Camera: heavy, so it lags and settles ---------- */
const cam = { t: new Spring3(V(0, 0, 0), 34, 11), az: new Spring(0.0, 34, 11), el: new Spring(0.85, 34, 11), r: new Spring(17, 34, 11), look: V(0, 0, 0), flat: false, user: 0 };
const AIM = V();
function fly(at, r, el = 0.85, az = 0) { cam.t.to(at); cam.r.to = r; cam.el.to = el; cam.az.to = az; if (calm || query.has('still')) { cam.t.snap(at); cam.r.snap(r); cam.el.snap(el); cam.az.snap(az); } }
function aimCamera(dt) {
  cam.t.tick(dt, AIM); const r = Math.max(0.8, cam.r.tick(dt)), el = Math.max(0.05, Math.min(1.5, cam.el.tick(dt))), az = cam.az.tick(dt), tall = W < H;
  // r is the radius that must stay visible, whatever the shape of the screen.
  const half = camera.fov * Math.PI / 360, d = r / Math.sin(half) / Math.min(1, camera.aspect * (tall ? 1.02 : 1.1));
  camera.position.set(AIM.x + Math.sin(az) * Math.cos(el) * d, AIM.y + Math.sin(el) * d, AIM.z + Math.cos(az) * Math.cos(el) * d);
  camera.lookAt(AIM); camera.userData.dist = d; camera.near = Math.max(0.5, d * 0.25); camera.far = d * 3 + 60; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  press.aim(AIM, Math.min(27, r * 1.7 + 3));
}
const wide = () => W >= H;
const home = () => { if (wide()) fly(V(3.0, 0, 0.9), 13.6, 0.86, -0.12); else fly(V(0, 0, 3.4), 16.6, 0.98, -0.1); lever.root.position.set(...(wide() ? [18.6, -0.35, 2.5] : [1.5, -0.35, 18.6])); lever.root.rotation.y = wide() ? -0.12 : -0.35; lever.root.scale.setScalar(wide() ? 1 : 0.95); };

/* ---------- Running the show ---------- */
const wait = s => new Promise((ok, no) => { waits.push({ t: s, ok, no }); }); let waits = [];
const quit = () => { const w = waits; waits = []; w.forEach(x => x.no('stop')); };
const until = async f => { while (!f()) await wait(0.05); };
let act = null, set = null, playing = false; const doneSet = new Set();
function showSet(s) { if (set) stage.remove(set.root); set = s; view.root.visible = !s; if (s) stage.add(s.root); shared.uLight.value.copy(s ? SETLIGHT : SUN); }
const SUN = shared.uLight.value.clone(), SETLIGHT = V(-0.36, 0.52, 0.77).normalize();
function finish(line, word) { doneSet.add(act.id); drawRack(); say(line, word ? `Its real name: ${word}.` : ''); if (!playing) $('#next').hidden = false; }
function open(id) {
  quit(); act?.exit?.(); clearPins(); panel.replaceChildren(); $('#card').hidden = true; $('#next').hidden = true; view.pick(null); showSet(null); reading = { ...FULL }; view.root.traverse(o => { if (o.isInstancedMesh && o === view.junkMesh) o.count = 2; });
  if (press.scope) toggleScope(false); act = ACTS.find(a => a.id === id); document.body.className = { print: 'lilac', fold: 'rose', split: 'shell' }[id] ?? ''; act.enter(); drawRack(); window.Amogh?.tuck?.(!['power'].includes(id));
}
const following = () => { const i = ACTS.findIndex(a => a.id === act.id); i >= 6 ? $('#end').showModal() : open(ACTS[i + 1].id); };
$('#next').onclick = following;

const btn = (t, f, cls = '') => el('button', { textContent: t, onclick: f, className: cls });
const flyers = [];
/** Throw a small thing across the town. */
function toss(mesh, from, to, time, high, done) { view.body.add(mesh); flyers.push({ mesh, from: from.clone(), to: to.clone(), time, high, t: 0, done }); }
const batGeo = new T.CylinderGeometry(0.08, 0.08, 0.2, 8), batMat = stain(DYE.picric), sugarGeo = new T.CylinderGeometry(0.34, 0.34, 0.2, 6), sugarMat = stain(DYE.eosinDeep), sourMat = stain(DYE.malachitePale);
function stepFlyers(dt) { for (let i = flyers.length - 1; i >= 0; i--) { const f = flyers[i]; f.t += dt / f.time; const t = Math.min(1, f.t); f.mesh.position.lerpVectors(f.from, f.to, t); f.mesh.position.y += Math.sin(t * Math.PI) * f.high; f.mesh.rotation.set(t * 7, t * 5, 0); if (t >= 1) { view.body.remove(f.mesh); flyers.splice(i, 1); f.done?.(); } } }

const ICON = {
  power: '<path class="f" style="--c:#ffd84a" d="M19 3 8 19h7l-2 12 12-17h-8z"/>',
  sugar: '<path class="f" style="--c:#d9507a" d="M17 4 28 10.500v13L17 30 6 23.500v-13z"/>',
  print: '<path class="f" style="--c:#2a6fc9" d="M4 26V14l5-7 5 7v12z"/><path class="f" style="--c:#1f9a7e" d="M20 26V14a5 5 0 0 1 10 0v12z"/>',
  deliver: '<circle class="f" style="--c:#ffd84a" cx="17" cy="11" r="8"/><path d="M17 19v5l-6 6M17 24l6 6"/>',
  fold: '<path d="M6 8h11v9H6v11h14"/><circle class="f" style="--c:#ffd84a" cx="6" cy="8" r="4"/><circle class="f" style="--c:#9cc6f0" cx="17" cy="17" r="4"/><circle class="f" style="--c:#ffd84a" cx="6" cy="28" r="4"/>',
  clock: '<circle class="f" style="--c:#fffdf6" cx="17" cy="17" r="13"/><path d="M17 9v8l6 4"/>',
  split: '<path class="f" style="--c:#f39ab0" d="M17 13c-3-5-14-5-14 4s11 9 14 4c3 5 14 5 14-4s-11-9-14-4z"/>',
};
function drawRack() {
  const r = $('#rack'); if (!r.children.length) ACTS.slice(0, 7).forEach(a => { const b = el('button', { title: a.label, onclick: () => { stopDemo(); open(a.id); } }); b.setAttribute('aria-label', a.label); b.innerHTML = `<svg viewBox="0 0 34 34">${ICON[a.id]}</svg>`; r.append(b); });
  [...r.children].forEach((b, i) => { b.setAttribute('aria-current', act?.id === ACTS[i].id); b.classList.toggle('done', doneSet.has(ACTS[i].id)); });
}

/* ---------- 1. Power ---------- */
const powerAct = {
  id: 'power', label: 'Cut the power',
  enter() {
    home(); lever.s.snap(1); this.set(1); this.low = false; say('Cut the power.', 'This town is one of your skin cells.');
    for (const [id, d, at] of [['factories', 'protein', V(LIB.x - 5.6, 1.2, LIB.z + 0.4)], ['library', 'copying', LIB.clone().setY(3.6)], ['gates', 'salt', view.places.gates.at], ['mast', 'calcium', V(7.6, 4.9, -8.9)]]) { const p = pin('', () => at, { off: () => view.power[d].value < 0.45, cls: 'gone' }); p.name = id === 'mast' ? ['Signals', 'Calcium pumps'] : id === 'factories' ? ['Makers', 'Ribosomes'] : id === 'library' ? ['Copiers', 'RNA making'] : ['Salt pumps', 'Sodium pumps']; } this.names();
    this.pin = pin('Pull me', () => lever.root.position.clone().add(V(0, 3, -4)), {});
  },
  names() { pins.forEach(p => p.name && (p.e.textContent = p.name[realNames ? 1 : 0])); },
  set(v) { lever.s.to = v; $('#power').value = v * 100; },
  tick() {
    const p = Math.max(0, Math.min(1, lever.s.x)); for (const k of ['protein', 'copying', 'salt', 'calcium']) reading[k] = districtPower(k, p); reading.power = p; reading.stations = p; reading.roads = 0.15 + 0.85 * p;
    if (p < 0.97) { pins.forEach(q => q.e.classList.remove('gone')); if (this.pin) { this.pin.e.remove(); pins = pins.filter(q => q !== this.pin); this.pin = null; } }
    const dark = ['protein', 'copying', 'salt', 'calcium'].filter(k => districtPower(k, p) < 0.45).length;
    if (p < 0.97 && !this.low) say(dark === 0 ? 'Keep pulling.' : dark === 2 ? 'Makers go first.' : dark === 3 ? 'Then the pumps.' : 'Lights out.', '');
    if (dark === 4 && !this.low) { this.low = true; setTimeout(() => act === this && finish('It has a plan for power cuts.', 'ATP, the battery every cell runs on'), 900); }
  },
  async auto() { await wait(1.6); for (let v = 1; v > 0.3; v -= 0.01) { this.set(v); await wait(0.075); } await wait(3); for (let v = 0.3; v < 1; v += 0.03) { this.set(v); await wait(0.04); } this.set(1); await wait(1); },
};

/* ---------- 2. Sugar ---------- */
const sugarAct = {
  id: 'sugar', label: 'Feed it sugar', air: true, n: 0,
  enter() {
    const s = view.star.p; fly(s.clone().add(V(0.6, 0.3, 1.6)), wide() ? 4.4 : 4.8, 0.72, 0.15); this.n = 0; this.air = true; this.full = this.quick = 0; this.busy = 0;
    say('Feed it.', 'Drop in one sugar.'); this.bar = el('div', { className: 'count' }, ...Array.from({ length: 60 }, () => el('i')));
    this.airB = btn('Air on', () => { this.air = !this.air; this.airB.textContent = this.air ? 'Air on' : 'Air off'; this.airB.setAttribute('aria-pressed', !this.air); }); this.airB.hidden = true;
    panel.append(btn('Sugar', () => this.feed(), 'big'), this.airB, this.bar);
  },
  feed() {
    if (this.busy > 2) return; this.busy++; const s = view.star.p, from = s.clone().add(V(1.5, 0.4, 6)), air = this.air, mid = air ? s.clone().setY(0.5) : s.clone().add(V(2.1, 0.3, 1.2));
    toss(new T.Mesh(sugarGeo, sugarMat), from, mid, 0.9, 2.2, () => {
      const k = air ? ATP_FULL : ATP_QUICK; for (let i = 0; i < k; i++) { const a = i / k * 6.28, to = mid.clone().add(V(Math.cos(a) * (1.3 + i % 3 * 0.5), 0.1, Math.sin(a) * (1.1 + i % 3 * 0.4))); setTimeout(() => toss(new T.Mesh(batGeo, batMat), mid, to, 0.7 + i % 5 * 0.06, 1.8, () => { this.n++; [...this.bar.children].slice(0, this.n).forEach(e => e.classList.add('on')); }), i * 28); }
      if (!air) for (const x of [-0.5, 0.6]) toss(new T.Mesh(sugarGeo, sourMat), mid, mid.clone().add(V(x * 3, 0, 1.5)), 1.4, 1, null);
      this.busy--; air ? this.full++ : this.quick++;
      if (air) { say('30 batteries.', 'One sugar, burnt slowly with air.'); if (this.full === 1) setTimeout(() => { if (act !== this) return; this.airB.hidden = false; say('Now hold its breath.', 'Turn the air off. Feed it again.'); }, 2400); }
      else { say('Only 2.', 'No air, quick burn, sour leftovers.'); if (this.full && this.quick === 1) setTimeout(() => act === this && finish('Air is worth 15 times.', 'glycolysis without air, mitochondria with it'), 2600); }
    });
  },
  tick() { reading.stations = this.air ? 1 : 0.04; },
  async auto() { await wait(1); this.feed(); await wait(4.4); this.airB.click(); await wait(0.6); this.feed(); await wait(5.4); },
};

/* ---------- 3. Copy a recipe ---------- */
const printAct = {
  id: 'print', label: 'Copy a recipe',
  enter() { this.s = new PrintSet(); showSet(this.s); fly(V(0, 0.5, 0), wide() ? 5.4 : 6.9, 0.16, 0.12); this.read = false; say('Copy the recipe.', 'Tap the block that fits.'); },
  hit(o) { if (o.userData.letter) this.tap(o.userData.letter); },
  tap(l) { this.s.tap(l); if (this.s.made === this.s.n && !this.read) { this.read = true; say('Now cook it.', 'Three letters call for one bead.'); setTimeout(() => act === this && this.s.read(), 900); } },
  tick() { if (this.s.done && !this.fin) { this.fin = true; finish('A gene became a protein.', 'transcription, then translation'); } if (!this.s.done) this.fin = false; },
  async auto() { await wait(1.2); while (this.s.made < this.s.n) { this.tap(this.s.next); await wait(0.3); } await until(() => this.s.done); await wait(2.6); },
};

/* ---------- 4. Deliver ---------- */
const deliverAct = {
  id: 'deliver', label: 'Deliver a parcel',
  jobs: [['wall', 'Skin glue, for outside', 0x1f9a7e], ['recycling', 'Stomach acid for the yard', 0x7a2f86], ['library', 'A note for the library', 0x5b3b9c]],
  enter() {
    this.i = 0; this.walk = null; const far = view.lanes.map((l, i) => [i, l.table.at(-1)]).sort((a, b) => (b[1].x + b[1].z * 0.8) - (a[1].x + a[1].z * 0.8))[0][0]; const bin = view.places.recycling.at;
    const lib = LIB.clone().add(V(2.6, 0.9, 2.6)); this.near = view.lanes.map((l, i) => [i, Math.min(...l.table.map(p => p.distanceTo(bin)))]).sort((a, b) => a[1] - b[1])[0][0];
    this.spots = { wall: view.lanes[far].table.at(-1).clone().add(V(0, 0.2, 0)), recycling: bin.clone().setY(0.8), library: lib }; this.lane = { wall: far, recycling: this.near };
    this.box = new T.Mesh(new T.IcosahedronGeometry(0.42, 3), stain(DYE.white)); this.legs = [0, 1].map(() => new T.Mesh(new T.SphereGeometry(0.11, 10, 8), stain(DYE.ink))); this.rod = new T.Mesh(new T.CylinderGeometry(0.035, 0.035, 1, 6), stain(DYE.ink)); this.g = new T.Group(); this.g.add(this.box, ...this.legs, this.rod); view.body.add(this.g);
    this.load();
  },
  load() {
    clearPins(); const [id, line, col] = this.jobs[this.i]; this.box.material = stain(col); this.at = view.places.sorting.at.clone().add(V(0.6, 0.5, 0.9)); this.pose(this.at, 0); say('Where does it go?', `${line}. Match the colour.`); fly(V(2.2, 0, 4), wide() ? 7.2 : 8, 0.8, 0.02);
    for (const [k, , c] of this.jobs) { const p = pin(`<span style="color:#${c.toString(16).padStart(6, '0')}">●</span> ${nameOf(k)}`, () => this.spots[k], { go: () => this.send(k) }); p.id = k; }
  },
  pose(p, t) { const s = 0.3, u = Math.sin(t), w = Math.cos(t), d = this.dir ?? V(1, 0, 0); this.legs[0].position.copy(p).addScaledVector(d, u * s / 2).add(V(0, 0.1 + Math.max(0, w) * 0.13, 0)); this.legs[1].position.copy(p).addScaledVector(d, -u * s / 2).add(V(0, 0.1 + Math.max(0, -w) * 0.13, 0)); this.box.position.copy(p).add(V(0, 1.05 + Math.abs(u) * 0.05, 0)); this.rod.position.copy(p).add(V(0, 0.42, 0)); this.rod.scale.y = 0.62; },
  send(k) {
    if (this.walk) return; const id = this.jobs[this.i][0]; if (k !== id) { const p = pins.find(q => q.id === k); p.e.classList.add('off'); say('Wrong door.', 'Look at the parcel, then the dots.'); return; }
    const a = this.at, hub = HUB.clone().add(V(-0.3, 0.1, 0.9)), pts = [a.clone(), a.clone().lerp(hub, 0.5).setY(1), hub]; if (id === 'library') pts.splice(1, 2, V(0.9, 1.0, 2.6), V(0.9, 1.05, 1.2), this.spots.library); else { const L = view.lanes[this.lane[id]].table, end = id === 'recycling' ? L.reduce((b, p, i) => p.distanceTo(this.spots.recycling) < L[b].distanceTo(this.spots.recycling) ? i : b, 0) : L.length - 1; for (let i = 3; i <= end; i += 3) pts.push(L[i].clone()); }
    clearPins(); this.walk = new T.CatmullRomCurve3(pts); this.len = this.walk.getLength(); this.s = 0; say(id === 'library' ? 'Walking in.' : 'Walking out.', 'Every step burns one battery.');
  },
  tick(dt) {
    if (!this.walk) return; this.s += dt * 2.3; const t = Math.min(1, this.s / this.len), p = this.walk.getPointAt(t); this.dir = this.walk.getTangentAt(t); this.pose(p, this.s * 8); cam.t.to(p.clone().add(V(0, 0.4, 0))); cam.r.to = 2.2; cam.el.to = 0.42; cam.az.to = Math.atan2(this.dir.x, this.dir.z) + (this.dir.z > 0 ? 0.6 : Math.PI + 0.6); if (cam.az.to > Math.PI) cam.az.to -= Math.PI * 2;
    if (t >= 1) { this.walk = null; this.i++; if (this.i < this.jobs.length) this.load(); else { fly(V(0, 0, 0.6), 12.5, 0.9, 0.1); finish('Parcels never drift. They are carried.', 'kinesin walks out, dynein walks in'); } }
  },
  exit() { view.body.remove(this.g); this.walk = null; },
  async auto() { for (let i = 0; i < 2; i++) { await wait(1.8); this.send(this.jobs[this.i][0]); await until(() => !this.walk); } await wait(0.5); },
};

/* ---------- 5. Fold ---------- */
const foldAct = {
  id: 'fold', label: 'Fold a protein',
  enter() { this.s = new FoldSet(); showSet(this.s); this.step = 0; fly(V(0, 0, 0), wide() ? 6.4 : 7.2, 0.1, 0.1); say('Hide the greasy beads.', 'Tap a bead to bend. Make 4 yellows touch.'); this.num = el('b', { className: 'num' }); panel.append(this.num); this.count(); },
  count() { this.num.textContent = `${this.s.n} of ${this.s.goal.top}`; },
  hit(o) { if (o.userData.bead !== undefined) this.bend(o.userData.bead); },
  bend(i) { if (this.step) return; this.s.bend(i); this.count(); if (this.s.solved) this.won(); },
  won() { this.step = 1; say('It folds itself.', 'Grease hates water. That is the whole trick.'); panel.append(btn('Fever', () => this.fever(), 'big')); },
  async fever() {
    if (this.step !== 1) return; this.step = 2; panel.replaceChildren(); say('42 degrees.', 'It shakes loose and crumples.');
    try { const s = this.s; for (let h = 0; h < 1; h += 0.05) { s.heat = h; await wait(0.03); } s.set([1, -1, 1, -1, -1, 1, 1, 0]); await wait(0.6); s.set([0, 1, 0, -1, 1, -1, 1, -1]); await wait(1.4); say('Send in a helper.', ''); s.hy.to = 0; await wait(1.5); s.heat = 0.3; s.set(s.goal.turns); await wait(1); s.heat = 0; await wait(0.5); s.hy.to = 24; await wait(1.2); this.end = true; finish('Fever makes helpers.', 'chaperones, or heat shock proteins'); } catch { /* left the lesson */ }
  },
  async auto() { await wait(1.2); const g = this.s.goal.turns; for (let i = 1; i <= g.length; i++) { this.s.set([...g.slice(0, i), ...this.s.turns.slice(i)]); this.count(); await wait(0.32); } this.won(); await wait(2); this.end = false; this.fever(); await until(() => this.end); await wait(2); },
};

/* ---------- 6. The town clock ---------- */
const clockAct = {
  id: 'clock', label: 'Set the clock',
  enter() {
    this.d = 0.6; this.c = this.fresh(); this.t = 0; this.tr = []; this.hold = 0; this.won = false; fly(V(0, 0, 0.4), wide() ? 13 : 17, 0.95, 0.1); if (wide()) cam.t.to(V(-5.5, 0, 0.4));
    say('Make a day.', 'The library writes a note that says stop. How slow should it be?');
    this.cv = el('canvas', { id: 'dial', width: 840, height: 840 }); this.in = el('input', { type: 'range', min: 40, max: 170, value: 60, oninput: e => { this.set(e.target.value / 100); } }); this.in.setAttribute('aria-label', 'How slow the note is');
    const box = el('div', { style: 'display:grid;justify-items:center;gap:4px' }, this.cv, el('label', { className: 'lv' }, 'Note speed: quick to slow', this.in)); panel.append(box); if (wide()) panel.style.cssText = 'left:auto;right:3vw;transform:none;bottom:112px'; this.lap = 0;
  },
  exit() { panel.style.cssText = ''; },
  fresh() { const c = new Clock(1); for (let i = 0; i < 6000; i++) c.step(0.05); return c; },
  set(d) { this.d = d; this.in.value = d * 100; this.tr = []; this.hold = 0; },
  get period() { return 23.8 * this.d; },
  tick(dt) {
    const n = Math.max(1, Math.round(dt * 14 / 0.05)); this.c.delay = this.d; for (let i = 0; i < n; i++) { this.c.step(0.05); this.t += 0.05; if (i % 3 === 0) this.tr.push([this.t, this.c.note]); } while (this.tr.length > 2600) this.tr.shift();
    const lit = Math.max(0.12, Math.min(1, 1.15 - this.c.note * 0.62)); reading.protein = reading.copying = lit; reading.power = 0.35 + 0.65 * lit; this.draw();
    if (Math.abs(this.period - 24) < 0.5) { this.hold += dt; if (this.hold > 3.4 && !this.won) { this.won = true; finish('24 hours, from one slow note.', 'the circadian clock, in nearly every cell'); } }
    else if (!this.won) { const p = this.period; if (this.tr.length > 300) say(`A ${p.toFixed(0)} hour day.`, p < 24 ? 'Too quick. The laps slide round.' : 'Too slow. The laps slide round.'); }
  },
  draw() {
    const x = this.cv.getContext('2d'), R = 420; x.clearRect(0, 0, 840, 840); x.save(); x.translate(R, R); const ink = '#2b1747';
    x.fillStyle = '#fffdf6'; x.strokeStyle = ink; x.lineWidth = 8; x.beginPath(); x.arc(0, 0, 405, 0, 7); x.fill(); x.stroke(); x.fillStyle = '#d9cbf2'; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, 400, 0, Math.PI); x.fill();
    for (let h = 0; h < 24; h++) { const a = h / 24 * 6.283 - Math.PI / 2; x.lineWidth = h % 6 ? 4 : 9; x.beginPath(); x.moveTo(Math.cos(a) * 398, Math.sin(a) * 398); x.lineTo(Math.cos(a) * (h % 6 ? 375 : 355), Math.sin(a) * (h % 6 ? 375 : 355)); x.stroke(); }
    const rr = v => 70 + Math.min(1.75, v) * 150, P = ([t, v]) => { const a = t / 24 * 6.283 - Math.PI / 2; return [Math.cos(a) * rr(v), Math.sin(a) * rr(v)]; };
    const L = this.tr.length; x.lineWidth = 9; x.lineJoin = x.lineCap = 'round'; for (let i = 0; i < L - 1; i += 60) { x.globalAlpha = 0.18 + 0.82 * i / L; x.strokeStyle = '#d9507a'; x.beginPath(); for (let k = i; k <= Math.min(L - 1, i + 60); k++) { const q = P(this.tr[k]); k === i ? x.moveTo(...q) : x.lineTo(...q); } x.stroke(); } x.globalAlpha = 1;
    if (L) { const q = P(this.tr[L - 1]); x.fillStyle = '#ffd84a'; x.strokeStyle = ink; x.lineWidth = 7; x.beginPath(); x.arc(...q, 21, 0, 7); x.fill(); x.stroke(); } x.restore();
  },
  async auto() { await wait(3.2); for (let d = 0.6; d < 1.008; d += 0.012) { this.set(d); await wait(0.05); } this.set(1.008); await wait(6.5); },
};

/* ---------- 7. Split ---------- */
const splitAct = {
  id: 'split', label: 'Split the town',
  enter() { this.s = new SplitSet(); showSet(this.s); this.go = this.fin = false; fly(V(0, 0, 0), wide() ? 10.4 : 11.5, 0.1, 0); say('Now make two.', 'Tie down every book. 8 of the 46 are shown.'); this.b = btn('Pull', () => this.pull(), 'big'); panel.append(this.b); },
  hit(o) { if (o.userData.x !== undefined && this.s.hook(o.userData.x)) { const n = this.s.left; say(n ? `${n} loose.` : 'All tied. Pull.', ''); } },
  pull() { if (this.go) return; const n = this.s.left; if (n) { say('It refuses.', `${n} still loose. A town never splits early.`); return; } this.go = true; this.b.hidden = true; this.s.go(); say('Pull.', ''); },
  tick() { if (this.s.done && !this.fin) { this.fin = true; fly(V(0, 0, 0), wide() ? 12 : 15.5, 0.1, 0); finish('You did this today. Billions of times.', 'mitosis'); } },
  async auto() { await wait(1.4); for (let i = 0; i < 7; i++) { this.hit({ userData: { x: i } }); await wait(0.28); } this.pull(); await wait(2); this.hit({ userData: { x: 7 } }); await wait(1); this.pull(); await until(() => this.fin); await wait(3); },
};

/* ---------- Free play ---------- */
let town = null;
const freeAct = {
  id: 'free', label: 'Run the town',
  enter() {
    fly(V(0, 0, 2.4), wide() ? 14.2 : 17.5, 0.9, 0.1); town = new Town(); say('Run the town.', 'One second here is half an hour there.');
    const L = town.levers, sl = (n, k, a, b, v, st = 0.01) => { const i = el('input', { type: 'range', min: a, max: b, step: st, value: v, oninput: e => { L[k] = +e.target.value; } }); return el('label', { className: 'lv' }, n, i); };
    panel.append(sl('Air', 'oxygen', 0, 1, 1), sl('Food', 'food', 0, 1, 1), sl('Heat', 'heat', 37, 43, 37, 0.1), sl('Sun', 'sun', 0, 1, 0)); this.k = 0; this.read = pin('', () => V(0, 0.5, -11.5), {});
    this.bits = [['gates', o => `Salt inside ${o.sodium.toFixed(0)}`, o => o.sodium > 40], ['library', o => o.damage > 0.08 ? 'Torn books. Inspector on duty' : 'Books in order', o => o.damage > 0.08], ['recycling', o => `Recycling ${(o.recycling / 1.5).toFixed(1)}×`, () => false], ['stations', o => `Stations ${Math.round(o.stations * 100)}%`, o => o.stations < 0.5]].map(([id, t, w]) => ({ p: pin('', () => id === 'library' ? LIB.clone().setY(3.5) : view.places[id].at, {}), t, w }));
  },
  tick(dt) {
    town.step(Math.min(0.05, dt * 0.5)); Object.assign(reading, town.out); reading.recyclingLit = 0.55 + 0.15 * town.out.recycling; const o = town.out; this.k += dt; if (this.k < 0.25) return; this.k = 0;
    this.bits.forEach(b => { b.p.e.textContent = b.t(o); b.p.e.classList.toggle('off', b.w(o)); }); const h = town.t; this.read.e.textContent = `Day ${1 + Math.floor(h / 24)}, ${String(Math.floor(h % 24)).padStart(2, '0')}:00`;
    const t = o.swell > 1.3 ? ['It is flooding.', 'No power, no pumps. Salt and water pour in.'] : o.damage > 0.08 && o.p53 > 0.5 ? ['The inspector is checking.', 'A pulse every few hours, until the books are mended.'] : o.crumpled > 0.4 ? ['Too hot. Things crumple.', `Helpers up ${(o.helpers / 0.94).toFixed(1)}×.`] : o.power < 0.7 ? ['Power cut.', 'Makers stop so the pumps can run.'] : town.larder < 0.4 ? ['Eating itself, on purpose.', 'Old parts become food.'] : ['Run the town.', 'Move one thing. Watch what follows.']; say(...t);
  },
};

/* ---------- Find the fault ---------- */
const FAULTS = {
  gates: { sign: ['The streets are filling with salt.', 'Power is fine.'], f: t => { t.faults.gates = 0; }, why: 'Pumps stopped. Salt drifts in, water follows.' },
  stations: { sign: ['Everything is dim.', 'Plenty of sugar, plenty of air.'], f: t => { t.faults.stations = 0; }, why: 'Only quick burning was left: 2 batteries, not 30.' },
  roads: { sign: ['Parcels are piling up at the sorting office.', 'Lights are all on.'], f: t => { t.faults.roads = 0; }, why: 'No roads, no porters.' },
  library: { sign: ['Factories are fading, slowly.', 'They have power. They have no orders.'], f: t => { t.faults.library = 0.06; }, why: 'No new copies, so nothing to build.' },
  recycling: { sign: ['Crumpled junk on every street.', 'And it is not hot.'], f: t => { t.faults.recycling = 0; }, why: 'Nobody was clearing up.' },
};
const mysteryAct = {
  id: 'mystery', label: 'Find the fault', score: 0,
  enter() { this.order = Object.keys(FAULTS).sort(() => Math.random() - 0.5); this.i = this.score = 0; wide() ? fly(V(-3.2, 0, 1.2), 13.4, 0.9, 0.1) : fly(V(0, 0, 0.6), 17, 0.9, 0.1); this.next(); },
  next() { clearPins(); panel.replaceChildren(); this.id = this.order[this.i]; this.lock = false; town = new Town(); FAULTS[this.id].f(town); this.a = 0; reading = { ...FULL }; const [s, h] = FAULTS[this.id].sign; say(s, `${h} Tap what broke.`); for (const k of Object.keys(FAULTS)) pin(nameOf(k), () => k === 'library' ? LIB.clone().setY(3.4) : view.places[k].at, { go: () => this.guess(k) }).id = k; },
  guess(k) { if (this.lock) return; if (k !== this.id) { pins.find(p => p.id === k)?.e.classList.add('off'); this.miss = true; say('Not that.', FAULTS[this.id].sign[0]); return; } this.lock = true; if (!this.miss) this.score++; this.miss = false; say(`${nameOf(k)}. Yes.`, FAULTS[k].why); this.i++; panel.append(btn(this.i < this.order.length ? 'Next fault' : `${this.score} of 5 first time`, () => this.i < this.order.length ? this.next() : open('free'), 'big')); },
  place(k) { if (FAULTS[k]) this.guess(k); },
  tick(dt) {
    this.a = this.lock ? Math.max(0, this.a - dt * 0.6) : Math.min(1, this.a + dt * 0.12); if (!this.lock) town.step(Math.min(0.05, dt * 0.5)); const a = this.a, o = town.out; Object.assign(reading, FULL);
    // The broken building keeps its own lights on: you have to reason, not look for the dark one.
    if (this.id === 'gates') { reading.sodium = 20 + 110 * a; reading.swell = 1 + 0.7 * a; }
    if (this.id === 'stations') { for (const k of ['protein', 'copying', 'salt', 'calcium']) reading[k] = 1 - a + a * districtPower(k, o.power + 0.25); reading.power = 1 - 0.5 * a; }
    if (this.id === 'roads') reading.roads = 1 - a * 0.999;
    if (this.id === 'library') reading.protein = 1 - 0.9 * a;
    if (this.id === 'recycling') reading.crumpled = 0.039 + 4.4 * a;
    pile(this.id === 'roads' ? a : 0);
  },
  exit() { pile(0); },
};
const heap = new T.InstancedMesh(new T.IcosahedronGeometry(0.24, 2), stain(DYE.white), 70); heap.count = 0; heap.frustumCulled = false; view.body.add(heap);
{ const m = new T.Matrix4(); for (let i = 0; i < 70; i++) { const a = i * 2.4, r = 0.22 * Math.sqrt(i); m.makeTranslation(0.9 + Math.cos(a) * r, 0.25 + Math.max(0, 1.5 - r) * 0.55 * ((i * 7) % 5) / 5, 5.6 + Math.sin(a) * r * 0.7); heap.setMatrixAt(i, m); } }
const pile = a => { heap.count = Math.round(a * 70); };

const ACTS = [powerAct, sugarAct, printAct, deliverAct, foldAct, clockAct, splitAct, freeAct, mysteryAct];

/* ---------- Watch it run by itself ---------- */
async function demo() {
  playing = true; $('#demo').textContent = 'Stop'; const mine = demo.run = {};
  try { for (const a of ACTS.slice(0, 7)) { open(a.id); if (demo.run !== mine) return; await a.auto(); if (demo.run !== mine) return; } stopDemo(); $('#end').showModal(); } catch (e) { if (e !== 'stop') throw e; }
}
function stopDemo() { if (!playing) return; playing = false; demo.run = null; $('#demo').textContent = 'Watch'; quit(); if (doneSet.has(act.id) && act.id !== 'power') $('#next').hidden = false; }
$('#demo').onclick = () => playing ? (stopDemo()) : demo();
$('#free').onclick = () => { $('#end').close(); open('free'); }; $('#mystery').onclick = () => { $('#end').close(); open('mystery'); };

/* ---------- Tools ---------- */
function toggleScope(on) { press.setScope(on, scene); lever.root.visible = !on; $('#scope').setAttribute('aria-pressed', on); document.body.classList.toggle('scope', on); }
$('#scope').onclick = () => { const on = !press.scope; if (on && set) { stopDemo(); open('power'); } if (on) { fly(V(0, 0, 0), wide() ? 12.6 : 13.5, 1.45, 0); say('What a scientist sees.', 'Blue books, green roads, orange power stations.'); clearPins(); } toggleScope(on); if (!on) open(act.id); };
$('#names').onclick = e => { realNames = !realNames; e.target.setAttribute('aria-pressed', realNames); e.target.textContent = realNames ? 'Town names' : 'Real names'; powerAct.names(); pins.forEach(p => { if (p.id && PLACES[p.id] && act === mysteryAct) p.e.textContent = nameOf(p.id); }); if (!$('#card').hidden) card(view.picked); };
$('#power').oninput = e => { if (act !== powerAct) open('power'); lever.s.to = e.target.value / 100; };
function card(id) { const c = $('#card'); if (!id) { c.hidden = true; view.pick(null); return; } view.pick(id); c.hidden = true; void c.offsetWidth; c.hidden = false; const [a, b, t] = PLACES[id]; c.replaceChildren(el('b', { textContent: realNames ? b : a }), el('i', { textContent: realNames ? a : b }), el('p', { textContent: t })); }

/* ---------- Hands ---------- */
const ray = new T.Raycaster(), ptr = new Map(); let down = null, pinch = 0, hover = 0;
function hitAt(x, y) { ray.setFromCamera({ x: x / W * 2 - 1, y: 1 - y / H * 2 }, camera); const list = set ? set.root.children : [...(lever.root.visible && act === powerAct ? lever.hit : []), ...view.pickables]; return ray.intersectObjects(list, !!set).find(h => !set || h.object.userData.letter || h.object.userData.bead !== undefined || h.object.userData.x !== undefined)?.object; }
canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); const o = hitAt(e.clientX, e.clientY); down = { x: e.clientX, y: e.clientY, o, moved: 0, lever: o?.userData.lever, v: lever.s.to }; if (down.lever || !o) canvas.classList.add('hold'); if (playing) stopDemo(); });
canvas.addEventListener('pointermove', e => {
  if (!ptr.has(e.pointerId)) { if (e.pointerType === 'mouse' && e.timeStamp - hover > 90) { hover = e.timeStamp; const o = hitAt(e.clientX, e.clientY); canvas.classList.toggle('tap', !!o); } return; }
  const [x, y] = ptr.get(e.pointerId), dx = e.clientX - x, dy = e.clientY - y; ptr.set(e.pointerId, [e.clientX, e.clientY]);
  if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(pinch / d); pinch = d; down && (down.moved = 99); return; }
  if (!down) return; down.moved += Math.abs(dx) + Math.abs(dy);
  if (down.lever) { powerAct.set(Math.max(0, Math.min(1, down.v - (e.clientY - down.y) / (H * 0.3)))); return; }
  if (down.moved > 6 && !set) { cam.az.to -= dx / W * 3.4; cam.el.to = Math.max(0.2, Math.min(1.45, cam.el.to + dy / H * 2)); }
});
const up = e => { ptr.delete(e.pointerId); pinch = 0; canvas.classList.remove('hold'); if (down && down.moved < 8) { const o = down.o; if (down.lever) powerAct.set(lever.s.to > 0.5 ? 0.12 : 1); else if (set) { if (o) act.hit?.(o); } else if (act.place && o?.userData.place) act.place(o.userData.place); else card(o?.userData.place); } if (!ptr.size) down = null; };
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', e => { ptr.delete(e.pointerId); down = null; pinch = 0; });
const zoom = k => { cam.r.to = Math.max(1.6, Math.min(26, cam.r.to * k)); };
canvas.addEventListener('wheel', e => { e.preventDefault(); if (!set) zoom(Math.exp(e.deltaY * 0.0012)); }, { passive: false });
addEventListener('keydown', e => { if (e.target.matches('input')) return; const k = e.key.toUpperCase(); if (act === printAct && 'AUGC'.includes(k) && k.length === 1) printAct.tap(k); if (act === foldAct && k >= '1' && k <= '9') foldAct.bend(+k); if (act === splitAct && k >= '1' && k <= '8') splitAct.hit({ userData: { x: +k - 1 } }); if (k === 'ESCAPE') card(null); });

/* ---------- Frame ---------- */
let scale = Math.min(devicePixelRatio || 1, 2), slow = 0, last = 0;
function resize() { W = innerWidth; H = innerHeight; camera.aspect = W / H; press.size(W, H, scale); if (act === powerAct) home(); }
addEventListener('resize', resize);
function frame(dt) {
  shared.uTime.value += calm ? dt * 0.3 : dt; for (let i = waits.length - 1; i >= 0; i--) if ((waits[i].t -= dt) <= 0) waits.splice(i, 1)[0].ok();
  lever.root.visible = !press.scope && act === powerAct; lever.tick(dt); act?.tick?.(dt); set?.tick(dt); if (!set) { view.show(reading, dt); view.tick(dt); stepFlyers(dt); } aimCamera(dt); layPins(); press.render(scene, camera);
}
function loop(now) {
  const real = (now - last) / 1000 || 0.016; last = now; frame(Math.min(0.05, real));
  // Slow machine? Draw fewer pixels rather than fewer frames.
  slow = slow * 0.95 + real * 0.05; if (slow > 0.034 && scale > 0.7 && now > 3000) { scale *= 0.85; slow = 0.016; resize(); }
  requestAnimationFrame(loop);
}
resize(); open('power'); drawRack();
if (query.has('still')) document.documentElement.classList.add('still'), window.cell = { frame, open, get act() { return act; }, ACTS, demo, view, press, cam, card, skip(s, d = 0.04) { for (let t = 0; t < s; t += d) { shared.uTime.value += d; for (let i = waits.length - 1; i >= 0; i--) if ((waits[i].t -= d) <= 0) waits.splice(i, 1)[0].ok(); lever.tick(d); act?.tick?.(d); set?.tick(d); if (!set) { view.show(reading, d); view.tick(d); stepFlyers(d); } aimCamera(d); } } };
else requestAnimationFrame(t => { last = t; loop(t); });
if (query.has('demo')) demo();

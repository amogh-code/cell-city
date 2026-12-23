// The town's bookkeeping. Every block below is a published model or a published
// measurement; sources.html lists them. No rendering in this file.

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/** One Runge-Kutta 4 step. f(state, out) writes derivatives. */
export function rk4(y, h, f) {
  const n = y.length, k1 = new Float64Array(n), k2 = new Float64Array(n),
    k3 = new Float64Array(n), k4 = new Float64Array(n), t = new Float64Array(n);
  f(y, k1);
  for (let i = 0; i < n; i++) t[i] = y[i] + h / 2 * k1[i];
  f(t, k2);
  for (let i = 0; i < n; i++) t[i] = y[i] + h / 2 * k2[i];
  f(t, k3);
  for (let i = 0; i < n; i++) t[i] = y[i] + h * k3[i];
  f(t, k4);
  for (let i = 0; i < n; i++) y[i] += h / 6 * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
}

/* ---------- Power: who goes dark first ----------
   Buttgereit & Brand 1995 slowed respiration by 30 % and measured what each
   customer did. `left` is what remained. We draw a power curve through that
   point and through full power; anything past it is extrapolation. */
export const DISTRICTS = {
  protein: { share: 0.34, left: 0.40 },
  copying: { share: 0.25, left: 0.40 },
  salt:    { share: 0.16, left: 0.55 },
  calcium: { share: 0.17, left: 0.70 },
};
export const OTHER_SHARE = 0.08;
export const ATP_PER_SECOND = 1e9;
for (const d of Object.values(DISTRICTS)) d.n = Math.log(d.left) / Math.log(0.7);
export const districtPower = (id, power) => Math.pow(clamp(power, 0, 1), DISTRICTS[id].n);

/** ATP made per second from sugar. Burnt fully: about 30 per sugar. Quick: 2. */
export const ATP_FULL = 30, ATP_QUICK = 2;
export function supply({ sugar, oxygen, stations = 1 }) {
  // Power stations only starve once oxygen is almost gone.
  const o = oxygen / (oxygen + 0.03) * 1.03;
  const full = sugar * clamp(o, 0, 1) * stations;
  // With the stations down, quick burning speeds up (Pasteur effect), up to 3x.
  const quick = sugar * (1 + 2 * (1 - full / Math.max(sugar, 1e-9)));
  return { full, quick, power: clamp((full * ATP_FULL + quick * ATP_QUICK) / (ATP_FULL + ATP_QUICK), 0, 1),
    waste: 2 * quick };
}

/* ---------- Salt and flood: pump-leak model, Kay & Blaustein 2019 ---------- */
const F = 96485, RTF = 26.73; // C/mol, mV at 37 C
export class Harbour {
  constructor() {
    this.Nao = 147; this.Ko = 3; this.Clo = 150;           // mM
    this.g = { Na: 0.01, K: 0.3, Cl: 0.2 };                // mS/cm2
    this.A = 4 * Math.PI * 25e-8;                          // cm2, radius 5 um
    this.X = 2.6e-14; this.z = -1; this.P = 0.5;           // mol, charge, uC/cm2/s
    this.w = 4 / 3 * Math.PI * 125e-15;                    // litre
    this.na = 0.015 * this.w; this.k = 0.13 * this.w;
    this.cl = this.na + this.k + this.z * this.X;
    if (this.cl < 0) { this.k -= this.cl * 1.1; this.cl = this.na + this.k + this.z * this.X; }
    this.V = -70;
    for (let i = 0; i < 40000; i++) this.step(10, 1);
    this.w0 = this.w;
  }
  step(dt, pump) {
    const { g, A } = this, p = this.P * pump;
    // Water is fast: volume always balances the sea (300 mOsm).
    this.w = (this.na + this.k + this.cl + this.X) / 0.300;
    const na = this.na / this.w * 1e3, k = this.k / this.w * 1e3, cl = this.cl / this.w * 1e3;
    const eNa = RTF * Math.log(this.Nao / na), eK = RTF * Math.log(this.Ko / k), eCl = -RTF * Math.log(this.Clo / cl);
    // Charge is fast too: voltage is whatever makes the currents cancel.
    this.V = (g.Na * eNa + g.K * eK + g.Cl * eCl - p) / (g.Na + g.K + g.Cl);
    const s = A * 1e-6 / F * dt; // uA/cm2 -> mol
    this.na -= s * (g.Na * (this.V - eNa) + 3 * p);
    this.k -= s * (g.K * (this.V - eK) - 2 * p);
    this.cl = Math.max(1e-18, this.na + this.k + this.z * this.X);
  }
  get swell() { return this.w / this.w0; }
  get sodium() { return this.na / this.w * 1e3; }
}

/* ---------- Town clock: Becker-Weimann et al. 2004 (hours, nM) ---------- */
export class Clock {
  constructor(delay = 1) {
    this.y = Float64Array.from([0.2, 0, 1.1, 0.8, 1, 1, 1.05]);
    this.delay = delay;
  }
  step(h) {
    const d = this.delay;
    rk4(this.y, h, (y, o) => {
      const per = 9 * (y[6] + 0.01) / (1 * (1 + (y[2] / 0.56) ** 8) + y[6] + 0.01);
      const bmal = 3.6 * y[2] ** 3 / (2.16 ** 3 + y[2] ** 3);
      const s = 1 / d; // the note's whole round trip, stretched or squeezed
      o[0] = s * (per - 0.12 * y[0]);
      o[1] = s * (0.3 * y[0] ** 2 + 0.02 * y[2] - (0.24 + 0.05) * y[1]);
      o[2] = s * (0.24 * y[1] - (0.02 + 0.12) * y[2]);
      o[3] = s * (bmal - 0.75 * y[3]);
      o[4] = s * (0.24 * y[3] + 0.06 * y[5] - (0.45 + 0.06) * y[4]);
      o[5] = s * (0.45 * y[4] + 0.003 * y[6] - (0.06 + 0.09 + 0.12) * y[5]);
      o[6] = s * (0.09 * y[5] - (0.003 + 0.09) * y[6]);
    });
  }
  get note() { return this.y[2]; }
}

/* ---------- Growth permit: Gerard & Goldbeter 2011 skeleton (hours, uM) ---------- */
export class Cycle {
  constructor() { this.y = Float64Array.from([0.01, 0.01, 0.01, 0.01, 0.01, 0.01]); this.GF = 1; }
  step(h) {
    const GF = this.GF;
    rk4(this.y, h, ([md, e2f, me, ma, mb, cdc], o) => {
      o[0] = 0.175 * GF / (0.1 + GF) - 0.245 * md / (0.1 + md);
      o[1] = 0.805 * (3 - e2f) / (0.01 + 3 - e2f) * (md + me) - 0.7 * e2f / (0.01 + e2f) * ma;
      o[2] = 0.21 * e2f - 0.35 * ma * me / (0.1 + me);
      o[3] = 0.175 * e2f - 0.245 * cdc * ma / (0.1 + ma);
      o[4] = 0.21 * ma - 0.28 * cdc * mb / (0.005 + mb);
      o[5] = 0.21 * mb * (5 - cdc) / (1 + 5 - cdc) - 0.35 * cdc / (1 + cdc);
    });
  }
}

/* ---------- Inspector: p53 and Mdm2, Geva-Zatorsky et al. 2006, model 4 (hours) ---------- */
export class Inspector {
  constructor() { this.y = Float64Array.from([0, 0.1, 0.8]); this.on = 1; }
  step(h) {
    rk4(this.y, h, ([x, y0, y], o) => {
      const q = Math.max(x, 0);
      o[0] = 0.9 * this.on - 1.7 * y * q / (q + 1e-4);
      o[1] = 1.1 * q * this.on - 0.8 * y0;
      o[2] = 0.8 * y0 - 0.8 * y;
    });
    if (this.y[0] < 0) this.y[0] = 0;
  }
  get p53() { return this.y[0]; }
}

/* ---------- Heat: Sivery, Courtade & Thommen 2016, HeLa (hours, uM) ---------- */
const L2 = Math.LN2;
export const unfolding = T => T < 37 ? 1 - 0.4 : (1 - 0.4 * Math.exp(37 - T)) * 1.4 ** (T - 37);
export class Folding {
  constructor() {
    // native, crumpled, crumpled:helper, alarm, helper, alarm:helper
    this.y = Float64Array.from([4500, 1.4e-3, 0.038, 8.36e-3, 0.871, 0.029]);
    this.T = 37;
  }
  step(h) {
    const kd = 1.68 * unfolding(this.T);
    // The binding steps are fast (827 per uM per hour), so sub-step.
    const n = Math.max(1, Math.ceil(h / 0.0008)), dt = h / n;
    for (let i = 0; i < n; i++) rk4(this.y, dt, ([p, z, yz, x, y, xy], o) => {
      const fix = 11.89 * yz / (0.411 + yz), grab = 827.58 * y * z, un = kd * p / 4500,
        hold = 61.4 * x * y - 15.29 * xy, x3 = Math.max(x, 0) ** 3;
      o[0] = 0.069 * (4500 - p) - un + fix;
      o[1] = un - grab - L2 / 3.18 * z;
      o[2] = grab - fix - L2 / 30 * yz;
      o[3] = 3.41e-3 - L2 / 6.62 * x - hold;
      o[4] = 7.51e-12 + 1.33 * x3 / (0.02485 ** 3 + x3) - L2 / 13.33 * y - hold - grab + fix;
      o[5] = hold - L2 / 7.94 * xy;
    });
  }
  get crumpled() { return this.y[1] + this.y[2]; }
  get helpers() { return this.y[4] + this.y[2] + this.y[5]; }
}

/* ---------- Pantry: what the town eats when food stops ----------
   Recycling runs at 1.5 % of protein an hour when fed, 4.5 % when starved
   (rat liver, Mortimore & colleagues). */
export const recycling = food => 1.5 + 3 * (1 - clamp(food, 0, 1));

/** Everything together, for free play. Time in hours. */
export class Town {
  constructor() {
    this.levers = { oxygen: 1, sugar: 1, food: 1, heat: 37, sun: 0 };
    this.faults = { gates: 1, stations: 1, helpers: 1, roads: 1, recycling: 1, library: 1 };
    this.harbour = new Harbour(); this.clock = new Clock(); this.cycle = new Cycle();
    this.folding = new Folding(); this.inspector = new Inspector();
    for (let t = 0; t < 240; t += 0.05) this.clock.step(0.05);
    this.t = 0; this.power = 1; this.larder = 1; this.damage = 0;
    this.out = {}; this.read();
  }
  step(h) {
    const L = this.levers, f = this.faults;
    this.larder = clamp(this.larder + h * ((L.food - this.larder) / 3), 0, 1);
    const s = supply({ sugar: L.sugar, oxygen: L.oxygen, stations: f.stations });
    // Stock turns over in seconds, so at this pace it simply follows supply.
    this.power += (s.power - this.power) * (1 - Math.exp(-h * 60));
    this.waste = s.waste;
    for (let left = h * 3600; left > 0; left -= 10)
      this.harbour.step(Math.min(10, left), districtPower('salt', this.power) * f.gates);
    this.clock.step(h);
    this.folding.T = L.heat;
    if (f.helpers < 1) this.folding.y[4] *= Math.exp(-h * 2);
    this.folding.step(h);
    // Sun makes breaks; the library's menders clear them with a ~2 h half-time.
    this.damage = clamp(this.damage + h * (L.sun * 1.5 - 0.35 * this.damage * f.library), 0, 1);
    this.inspector.on = this.damage > 0.08 ? 1 : 0.12;
    this.inspector.step(h);
    if (this.damage < 0.08 && L.food > 0.4 && this.power > 0.7) this.cycle.step(h);
    this.t += h;
    this.read();
  }
  read() {
    const p = this.power, f = this.faults, o = this.out;
    o.power = p;
    o.protein = districtPower('protein', p) * (0.35 + 0.65 * this.larder) * f.library ** 0.5;
    o.copying = districtPower('copying', p) * f.library;
    o.salt = districtPower('salt', p) * f.gates;
    o.calcium = districtPower('calcium', p);
    o.stations = clamp(supply({ sugar: this.levers.sugar, oxygen: this.levers.oxygen, stations: f.stations }).full, 0, 1);
    o.swell = this.harbour.swell; o.sodium = this.harbour.sodium;
    o.crumpled = this.folding.crumpled; o.helpers = this.folding.helpers;
    o.recycling = recycling(this.larder) * f.recycling;
    o.clock = this.clock.note; o.p53 = this.inspector.p53; o.damage = this.damage;
    o.roads = f.roads * (0.25 + 0.75 * p); o.waste = this.waste ?? 2;
    return o;
  }
}

/** Period between peaks of a sampled signal. */
export function period(step, get, { dt = 0.05, settle = 300, run = 300 } = {}) {
  for (let t = 0; t < settle; t += dt) step(dt);
  const peaks = []; let a = get(), b = get();
  for (let t = 0; t < run; t += dt) {
    step(dt); const c = get();
    if (b > a && b >= c) peaks.push(t);
    a = b; b = c;
  }
  return { peaks, period: peaks.length > 1 ? (peaks.at(-1) - peaks[0]) / (peaks.length - 1) : NaN };
}

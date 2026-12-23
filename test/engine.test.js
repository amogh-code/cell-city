import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/engine.js';
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m}: got ${a}, expected ${b} +/- ${tol}`);

test('power cuts reach the districts in the measured order', () => {
  const at = id => E.districtPower(id, 0.7);
  near(at('protein'), 0.40, 1e-9, 'protein'); near(at('salt'), 0.55, 1e-9, 'salt'); near(at('calcium'), 0.70, 1e-9, 'calcium');
  for (const p of [0.9, 0.5, 0.2]) assert.ok(E.districtPower('protein', p) < E.districtPower('salt', p) && E.districtPower('salt', p) < E.districtPower('calcium', p));
});
test('without oxygen only quick burning is left', () => {
  const s = E.supply({ sugar: 1, oxygen: 0 }); assert.equal(s.full, 0); near(s.power, 6 / 32, 1e-9, 'power');
  near(E.supply({ sugar: 1, oxygen: 1 }).power, 1, 0.001, 'normal');
});
test('town clock runs at the published 23.8 h', () => {
  const c = new E.Clock(); near(E.period(h => c.step(h), () => c.note).period, 23.8, 0.3, 'period');
});
test('growth permit cycles about once a day, and stops without growth factor', () => {
  const c = new E.Cycle(); const r = E.period(h => c.step(h), () => c.y[4]); console.log('  cycle period', r.period.toFixed(1));
  assert.ok(r.period > 18 && r.period < 30, r.period);
  const top = m => { let p = 0; for (let i = 0; i < 6000; i++) { m.step(0.05); if (i > 3000) p = Math.max(p, m.y[4]); } return p; };
  const quiet = new E.Cycle(); quiet.GF = 0; assert.ok(top(quiet) < 0.1 * top(new E.Cycle()), 'quiet without growth factor');
});
test('inspector pulses every 4 to 7 hours', () => {
  const c = new E.Inspector(); const r = E.period(h => c.step(h), () => c.p53, { dt: 0.002, settle: 60, run: 100 });
  console.log('  p53 period', r.period.toFixed(2)); assert.ok(r.period > 4 && r.period < 7, r.period);
});
test('heat model holds its published resting state at 37 C and answers heat', () => {
  const f = new E.Folding(); for (let i = 0; i < 400; i++) f.step(0.1);
  near(f.y[4], 0.871, 0.05, 'free helpers'); near(f.y[2], 0.038, 0.005, 'busy helpers');
  const rest = f.crumpled; f.T = 42; let peak = 0; for (let i = 0; i < 40; i++) { f.step(0.1); peak = Math.max(peak, f.crumpled); }
  console.log('  42 C: crumpled x', (peak / rest).toFixed(1), 'helpers', f.helpers.toFixed(2)); assert.ok(peak > 4 * rest && f.helpers > 1.2);
});
test('pumps keep the town dry; without them it swells', () => {
  const h = new E.Harbour(); console.log('  rest V', h.V.toFixed(0), 'Na', h.sodium.toFixed(1));
  const w = h.swell; for (let i = 0; i < 360; i++) h.step(10, 1); near(h.swell, w, 0.005, 'steady');
  for (let i = 0; i < 2160; i++) h.step(10, 0); console.log('  6 h without pumps: volume x', h.swell.toFixed(2), 'Na', h.sodium.toFixed(0)); assert.ok(h.swell > 1.1);
});
test('independent measurements balance: protein making', () => {
  // 1e10 proteins of ~400 aa, renewed over half-life 46 h and doubled every 24 h, at ~5 ATP per link
  const perS = 1e10 * (Math.LN2 / (46 * 3600) + Math.LN2 / (24 * 3600));
  near(perS * 400 * 5 / 1e9, 0.34, 0.12, 'share of power'); near(perS * 400 / 5.6 / 1e7, 1, 0.3, 'ribosomes needed / counted');
});
test('whole town stays steady when nothing is touched', () => {
  const t = new E.Town(); for (let i = 0; i < 480; i++) t.step(0.1);
  near(t.out.power, 1, 0.01, 'power'); near(t.out.swell, 1, 0.01, 'volume'); assert.ok(Number.isFinite(t.out.clock));
});

const test = require('node:test'), assert = require('node:assert');
const DATA = require('../js/data.js'), Sim = require('../js/sim.js');
const seed = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const fresh = (o, s = 7) => { Sim.setRng(seed(s)); return Sim.create(o); };

test('Stammdaten sind plausibel', () => {
  assert.equal(new Set(DATA.airports.map(a => a.code)).size, DATA.airports.length);
  for (const a of DATA.airports) assert.ok(Math.abs(a.lat) < 80 && Math.abs(a.lon) <= 180 && a.size >= 1 && a.rwy > 1000, a.code);
  for (const r of DATA.rivals) assert.ok(DATA.byCode[r.hub]);
});
test('Entfernung und Großkreis', () => {
  assert.ok(Math.abs(Sim.dist('FRA', 'JFK') - 6200) < 60);
  const m = Sim.greatCircle('FRA', 'JFK', 1); assert.ok(Math.abs(m.lat - 40.64) < 0.01);
});
test('Mittags steht die Sonne hoch, nachts nicht', () => {
  const t = 171 * Sim.DAY + 720;
  assert.ok(Sim.sunAlt(t, 50, 0) > 0.8); assert.ok(Sim.sunAlt(t, 0, 180) < -0.8);
});
test('Reichweite und Landebahn werden geprüft', () => {
  const S = fresh(), r = Sim.openRoute(S, 'FRA', 'SIN').route;
  assert.equal(Sim.assign(S, S.fleet[0].id, r.id).ok, false);
  assert.match(Sim.canFly(DATA.byType.A388, 'LCY', 'FRA'), /kurz/);
});
test('Flugbetrieb: Flugzeug pendelt und verdient Geld', () => {
  const S = fresh(), r = Sim.openRoute(S, 'FRA', 'MAD').route;
  assert.ok(Sim.assign(S, S.fleet[0].id, r.id).ok);
  Sim.step(S, 10 * Sim.DAY);
  assert.ok(r.flights > 50); assert.ok(r.rev > r.cost); assert.ok(S.goals.includes('fly1'));
});
test('Umsetzen auf fremde Strecke löst Leerflug aus', () => {
  const S = fresh(), r = Sim.openRoute(S, 'BCN', 'LIS').route, p = S.fleet[0];
  Sim.assign(S, p.id, r.id); Sim.step(S, 2 * Sim.DAY);
  assert.ok([p.from, p.to].every(c => ['BCN', 'LIS'].includes(c)));
});
test('Kasse stimmt mit dem Tagesbuch überein', () => {
  const S = fresh(), r = Sim.openRoute(S, 'FRA', 'LHR').route; Sim.assign(S, S.fleet[0].id, r.id);
  Sim.step(S, Sim.DAY - S.t % Sim.DAY);
  const c = S.cash; Sim.step(S, Sim.DAY); assert.ok(Math.abs(S.cash - c - Sim.dayProfit(S.days.at(-1))) < 1);
});
test('Teurere Tickets senken die Nachfrage', () => {
  const S = fresh(); assert.ok(Sim.demand(S, 'FRA', 'LHR', [1.5, 1, 1])[0] < Sim.demand(S, 'FRA', 'LHR')[0] * 0.6);
});
test('Speichern und Laden, defekte Stände werden abgelehnt', () => {
  const S = fresh(); Sim.openRoute(S, 'FRA', 'LHR');
  assert.deepEqual(Sim.load(JSON.stringify(S)).routes, S.routes);
  assert.throws(() => Sim.load('{"v":1}')); assert.throws(() => Sim.load(JSON.stringify({ ...S, color: '<img>' })));
});
test('Wer dauerhaft im Minus ist, geht insolvent', () => {
  const S = fresh(); S.cash = -1e6; Sim.step(S, 40 * Sim.DAY); assert.ok(S.over);
});

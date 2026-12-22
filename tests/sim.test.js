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

test('Kennzeichen sind eindeutig', () => {
  const S = fresh(); S.cash = 1e12; for (let i = 0; i < 300; i++) Sim.acquire(S, 'AT76', 'lease');
  assert.equal(new Set(S.fleet.map(p => p.reg)).size, 301);
});
test('Slots begrenzen den Verkehr und lassen sich kaufen', () => {
  const S = fresh(); S.cash = 1e12; const r = Sim.openRoute(S, 'FRA', 'INN').route; let n = 0;
  while (Sim.acquire(S, 'AT76', 'lease', { route: r.id }).ok) n++;
  assert.ok(n > 0 && n < 10); assert.ok(Sim.slotsUsed(S, 'INN') <= Sim.slotCap(S, 'INN'));
  Sim.buySlots(S, 'INN'); assert.ok(Sim.acquire(S, 'AT76', 'lease', { route: r.id }).ok);
});
test('Frachter fliegen Tonnen statt Gäste und verdienen Geld', () => {
  const S = fresh(); S.cash = 1e9; const r = Sim.openRoute(S, 'FRA', 'HKG').route; assert.ok(r);
  Sim.closeRoute(S, r.id); const q = Sim.openRoute(S, 'FRA', 'DXB').route, p = Sim.acquire(S, 'B77F', 'lease', { route: q.id }).plane; Sim.step(S, 20 * Sim.DAY);
  assert.ok(q.tons > 100); assert.equal(q.pax, 0); assert.ok(p.earned > 0);
});
test('Prognose zieht vorhandene Flugzeuge ab', () => {
  const S = fresh(); S.cash = 1e9; const r = Sim.openRoute(S, 'FRA', 'LHR').route, T = DATA.byType.A21N, one = Sim.estimate(S, 'FRA', 'LHR', T, { route: r }).profit;
  Sim.acquire(S, 'A21N', 'lease', { route: r.id }); assert.ok(Sim.estimate(S, 'FRA', 'LHR', T, { route: r }).profit < one);
});
test('Entwicklung wirkt nach Abschluss', () => {
  const S = fresh(); S.cash = 1e8; assert.ok(Sim.research(S, 'winglet').ok); assert.equal(Sim.research(S, 'app').ok, false);
  Sim.step(S, 11 * Sim.DAY); assert.ok(Sim.has(S, 'winglet')); assert.equal(S.lab, null);
});
test('Auftrag wird erfüllt und bezahlt', () => {
  const S = fresh(); const r = Sim.openRoute(S, 'FRA', 'MAD').route; Sim.assign(S, S.fleet[0].id, r.id);
  S.jobs = [{ id: 1, kind: 'pax', a: 'MAD', b: 'FRA', need: 500, done: 0, days: 10, pay: 1e6, who: 'x', until: S.t + 10 * Sim.DAY }];
  Sim.step(S, 5 * Sim.DAY); assert.equal(S.jobsDone, 1); assert.equal(S.jobs.length, 0);
});
test('Partner und Übernahme', () => {
  const S = fresh(); S.cash = 5e9; S.rep = 70; const d = Sim.demand(S, 'FRA', 'CPH')[0];
  assert.ok(Sim.partner(S, 'Nordwind Air').ok); assert.ok(Sim.demand(S, 'FRA', 'CPH')[0] > d);
  assert.ok(Sim.takeover(S, 'Nordwind Air').ok); assert.equal(S.rivals.length, 14); assert.equal(S.partners.length, 0); assert.equal(S.fleet.length, 9); Sim.step(S, 5 * Sim.DAY);
});
test('Alte Spielstände ohne neue Felder laden und laufen weiter', () => {
  const S = fresh(); const r = Sim.openRoute(S, 'FRA', 'MAD').route; Sim.assign(S, S.fleet[0].id, r.id); Sim.step(S, 2 * Sim.DAY);
  for (const k of ['slots', 'tech', 'lab', 'wage', 'morale', 'hedge', 'partners', 'offers', 'jobs', 'jobsDone', 'taken', 'punct']) delete S[k];
  for (const q of S.routes) delete q.cw; delete S.total.tons; delete S.today.tons;
  const L = Sim.load(JSON.stringify(S)); Sim.step(L, 30 * Sim.DAY); assert.ok(Number.isFinite(L.cash) && Number.isFinite(L.rep) && Number.isFinite(L.total.tons));
});
test('Dauerlauf: keine ungültigen Zahlen, Slots eingehalten', () => {
  for (const s of [3, 11, 29]) {
    const S = fresh({ hub: 'HKG' }, s); S.cash = 2e9;
    for (const [b, t] of [['FRA', 'A359'], ['SIN', 'A20N'], ['HNL', 'B789'], ['PPT', 'A35K'], ['SYD', 'B77W'], ['PVG', 'B73F'], ['NRT', 'x']]) { if (t === 'x') continue; const r = Sim.openRoute(S, 'HKG', b).route; assert.ok(Sim.acquire(S, t, 'buy', { route: r.id }).ok, b); }
    for (let i = 0; i < 200; i++) Sim.step(S, Sim.DAY + 7);
    const walk = o => { for (const v of Object.values(o)) if (typeof v === 'number') assert.ok(Number.isFinite(v)); else if (v && typeof v === 'object') walk(v); }; walk(S); Sim.load(JSON.stringify(S));
  }
});
test('Streckenfinder, Auto-Einsatz und Hinweise', () => {
  const S = fresh(); const sg = Sim.suggest(S, 'FRA', 5); assert.equal(sg.length, 5); assert.ok(sg[0].profit >= sg[4].profit); assert.ok(sg.every(x => x.to !== 'FRA'));
  Sim.openRoute(S, 'FRA', 'MAD'); assert.ok(Sim.advice(S).some(a => a.act === 'auto'));
  const m = Sim.autoAssign(S); assert.equal(m.length, 1); assert.equal(S.fleet[0].route, S.routes[0].id); assert.ok(!Sim.advice(S).some(a => a.act === 'auto'));
  const pl = Sim.routePlan(S, S.routes[0]); assert.ok(pl.rot > 1 && pl.cap > 0 && pl.next);
});

test('Charter, Aktien, Hub und Entscheidungen', () => {
  const S = fresh(); const p = S.fleet[0]; p.phase = 'idle'; assert.ok(Sim.charter(S, p.id, 3).ok); assert.equal(Sim.sell(S, p.id).ok, false);
  const c = S.cash; Sim.step(S, Sim.DAY - S.t % Sim.DAY + 1); assert.ok(S.days.at(-1).charter > 0); Sim.step(S, 4 * Sim.DAY); assert.equal(p.phase, 'idle');
  assert.ok(Sim.trade(S, 0.3).ok); assert.equal(Sim.trade(S, 0.3).ok, false); assert.ok(Sim.trade(S, -0.3).ok); assert.equal(S.shares, 0);
  assert.equal(Sim.setHub(S, 'MUC').ok, false); S.stations.MUC = 2; S.cash = 1e8; assert.ok(Sim.setHub(S, 'MUC').ok); assert.equal(S.hub, 'MUC');
  S.decision = { id: 'lohn', text: 'x', a: 'a', b: 'b' }; const w = S.wage; assert.ok(Sim.decide(S, 'a').ok); assert.ok(S.wage > w); assert.equal(S.decision, null);
  for (const d of Sim.DECISIONS) { S.decision = { id: d.id }; S.cash = 1e8; assert.ok(Sim.decide(S, 'a').ok, d.id); S.decision = { id: d.id }; assert.ok(Sim.decide(S, 'b').ok, d.id); }
});

test('Allianzen: Beitritt, Gründung, Einladung, Nachrüsten alter Stände', () => {
  const S = fresh(); assert.equal(S.rivals.length, 15); S.cash = 1e9; S.rep = 80; for (const b of ['MAD', 'LHR', 'IST']) Sim.openRoute(S, 'FRA', b);
  const d = Sim.demand(S, 'FRA', 'LHR')[0]; assert.ok(Sim.joinAlliance(S, 'Sky Union').ok); assert.ok(Sim.demand(S, 'FRA', 'LHR')[0] > d); assert.equal(Sim.rivalCount(S, 'FRA', 'LHR', true) <= Sim.rivalCount(S, 'FRA', 'LHR'), true);
  assert.equal(Sim.foundAlliance(S, 'Meine').ok, false); assert.ok(Sim.leaveAlliance(S).ok); assert.ok(Sim.foundAlliance(S, 'Meine').ok);
  let yes = 0; for (const r of S.rivals.filter(r => !r.alliance)) if (Sim.invite(S, r.name).yes) yes++; assert.ok(yes >= 1);
  const old = JSON.parse(JSON.stringify(S)); old.rivals = old.rivals.slice(0, 5); delete old.alliance; delete old.gone; const L = Sim.load(old); assert.equal(L.rivals.length, 15); assert.ok(L.rivals.every(r => r.routes.length));
  Sim.step(S, 10 * Sim.DAY); assert.ok(S.days.at(-1).admin > 0);
});

test('Freie Namen mit Sonderzeichen überstehen Speichern und Laden', () => {
  const S = fresh(); S.cash = 1e9; S.rep = 80; S.fleet[0].nick = 'Max & "Moritz" <3'; assert.ok(Sim.foundAlliance(S, 'Air & Co').ok); S.rivals[0].alliance = 'Air & Co';
  const L = Sim.load(JSON.stringify(S)); assert.equal(L.fleet[0].nick, S.fleet[0].nick); assert.equal(L.alliance, 'Air & Co');
  S.fleet[0].reg = '<img>'; assert.throws(() => Sim.load(JSON.stringify(S)));
});
test('Kein Gewinn ohne Risiko: Charter, Gebrauchthandel, Übernahme', () => {
  for (const T of DATA.types) assert.ok(Sim.charterRate({ type: T.id, age: 0 }) < Sim.leaseDay(T), T.id);
  const S = fresh(); S.cash = 1e11; S.decision = { id: 'haendler' }; Sim.decide(S, 'a');
  while (S.used.length) { const pr = S.used[0].price; assert.ok(Sim.valueOf(Sim.buyUsed(S, 0).plane) < pr); }
  for (const r of [...S.rivals]) { const n = S.fleet.length, c = Sim.takeCost(r); assert.ok(Sim.takeover(S, r.name).ok); const got = S.fleet.slice(n); assert.ok(got.length > 0); assert.ok(got.reduce((s, p) => s + Sim.valueOf(p), 0) < c, r.name); }
});
test('Streckenergebnis enthält das Leasing, Dividende erst nach allen Kosten', () => {
  const S = fresh(), r = Sim.openRoute(S, 'FRA', 'MAD').route, p = S.fleet[0]; S.shares = 0.4; S.loan = 1e7; Sim.assign(S, p.id, r.id); Sim.step(S, Sim.DAY - S.t % Sim.DAY);
  const e = p.earned; Sim.step(S, Sim.DAY); assert.ok(Math.abs(r.hist.at(-1) - (p.earned - e - Sim.leaseDay(Sim.ty(p)))) < 2);
  Sim.step(S, 5 * Sim.DAY); const d = S.days.at(-1), before = Sim.dayProfit(d) + d.dividend; assert.ok(d.dividend > 0 && d.bonus === 0); assert.ok(Math.abs(d.dividend - before * 0.4) < 1);
});
test('Lange Leerflüge brauchen Tankstopps', () => {
  const S = fresh(); S.cash = 1e9; const r = Sim.openRoute(S, 'SYD', 'BNE').route, p = Sim.acquire(S, 'AT76', 'lease', { route: r.id }).plane;
  while (p.phase !== 'fly') Sim.step(S, 5); assert.equal(p.stops, Math.ceil(Sim.dist('FRA', p.to) / 1500) - 1); assert.ok(p.t1 - p.t0 > Sim.blockTime(Sim.ty(p), 'FRA', p.to) + 500);
  Sim.step(S, 5 * Sim.DAY); assert.equal(p.stops, 0);
});
test('Allianzmitglieder zählen als Partner, Konkurrenten wachsen maßvoll', () => {
  const S = fresh(); S.alliance = 'Horizon'; assert.ok(Sim.GOALS.find(g => g.id === 'ally').val(S) >= 1); S.cash = 1e12;
  const avg = () => S.rivals.reduce((s, r) => s + r.value, 0) / S.rivals.length, a = avg(); Sim.step(S, 5 * 365 * Sim.DAY); assert.ok(avg() > a && avg() < a * 4, String(avg() / a));
});

test('Bestellte Flugzeuge lassen sich einsetzen, erneutes Zuweisen ändert nichts', () => {
  const S = fresh(); S.cash = 1e9; const r = Sim.openRoute(S, 'FRA', 'JFK').route, p = Sim.acquire(S, 'A359', 'lease').plane; Sim.autoAssign(S); assert.equal(p.phase, 'order'); assert.equal(p.route, r.id);
  Sim.step(S, Sim.DAY); assert.ok(p.flights > 0); p.held = true; assert.ok(Sim.assign(S, p.id, r.id).ok); assert.equal(p.held, true);
});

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

test('Umsteiger: Zubringer füllen die Langstrecke, nur mit Station, nicht bei Direktflug', () => {
  const S = fresh(); S.cash = 1e9; Sim.openRoute(S, 'FRA', 'JFK');
  const alone = Sim.demand(S, 'FRA', 'JFK'); assert.ok(Sim.transfers(S, 'FRA', 'JFK') < 1);
  for (const b of ['MAD', 'IST', 'CPH', 'ATH', 'WAW', 'VIE']) Sim.openRoute(S, 'FRA', b);
  const fed = Sim.demand(S, 'FRA', 'JFK'), direct = Sim.demand(S, 'FRA', 'JFK', [1, 1, 1], { direct: true });
  assert.ok(fed[0] > alone[0] * 1.15 && fed[0] < alone[0] * 2); assert.ok(Math.abs(direct[0] - alone[0]) < alone[0] * 0.2);
  assert.ok(Sim.transfers(S, 'FRA', 'MAD') > 0); // MAD–CPH, MAD–WAW über FRA
  const t1 = Sim.transfers(S, 'FRA', 'JFK'); S.stations.FRA = 3; assert.ok(Sim.transfers(S, 'FRA', 'JFK') > t1 * 1.5); S.stations.FRA = 1;
  Sim.openRoute(S, 'MAD', 'JFK'); assert.ok(Sim.transfers(S, 'FRA', 'JFK') < t1); // MAD-Gäste fliegen jetzt direkt
  delete S.stations.FRA; assert.equal(Sim.transfers(S, 'FRA', 'JFK'), 0);
  for (const r of S.routes) assert.ok(Math.abs(Sim.transfers(S, r.a, r.b) - Sim.transfers(S, r.b, r.a)) < 1e-9);
});
test('Konkurrenzdruck je Klasse hängt vom Stil der Airline ab', () => {
  const S = fresh(); S.rivals.forEach(r => { r.routes = []; });
  const free = Sim.demand(S, 'FRA', 'LHR'); S.rivals[0].routes = [['FRA', 'LHR']];
  S.rivals[0].style = 'Billig'; const cheap = Sim.demand(S, 'FRA', 'LHR'); S.rivals[0].style = 'Premium'; const prem = Sim.demand(S, 'FRA', 'LHR');
  assert.ok(cheap[0] < prem[0] && cheap[1] > prem[1]); assert.ok(cheap[0] < free[0] && prem[1] < free[1]);
  assert.deepEqual(Sim.pressure(S, 'FRA', 'LHR'), [0.8, 1.3, 1.5]); assert.equal(Sim.rivalsOn(S, 'FRA', 'LHR').length, 1);
  S.partners.push(S.rivals[0].name); assert.deepEqual(Sim.pressure(S, 'FRA', 'LHR'), [0, 0, 0]);
});
test('Wochentage: Freitag voll, Sonntag ohne Geschäftsreisende, Wochenmittel 1', () => {
  const f = Array.from({ length: 7 }, (_, d) => Sim.weekday(d * Sim.DAY).f), sun = Sim.weekday(4 * Sim.DAY); // 1.1.2026 ist ein Donnerstag
  assert.equal(sun.name, 'Montag'); assert.equal(Sim.weekday(0).name, 'Donnerstag');
  for (const c of [0, 1]) assert.ok(Math.abs(f.reduce((s, x) => s + x[c], 0) / 7 - 1) < 1e-9);
  const by = n => f[(n + 3) % 7]; assert.ok(by(5)[0] > by(2)[0] && by(0)[1] < by(1)[1]);
  const S = fresh(), r = Sim.openRoute(S, 'FRA', 'MAD').route; Sim.assign(S, S.fleet[0].id, r.id); Sim.step(S, 14 * Sim.DAY);
  assert.ok(r.hist.length >= 7 && new Set(r.hist.slice(-7)).size > 1);
});
test('Flottenvielfalt kostet, gleiche Typen nicht', () => {
  const S = fresh(); S.cash = 1e10; assert.equal(Sim.typeCost(S), 0);
  Sim.acquire(S, 'A20N', 'buy'); assert.equal(Sim.typeCost(S), 0); Sim.acquire(S, 'B38M', 'buy'); Sim.acquire(S, 'AT76', 'buy');
  assert.equal(Sim.fleetTypes(S), 3); assert.equal(Sim.typeCost(S), 2 * (2000 + 400));
  Sim.step(S, Sim.DAY - S.t % Sim.DAY + 1); const d = S.days.at(-1); assert.ok(d.admin >= Sim.typeCost(S));
});

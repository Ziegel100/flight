// Reine Simulationslogik ohne DOM. Zeit in Minuten (UTC) seit dem 1.1.2026.
const Sim = (() => {
  const D = typeof DATA !== 'undefined' ? DATA : require('./data.js');
  const DAY = 1440, EPOCH = Date.UTC(2026, 0, 1);
  const rad = Math.PI / 180;
  let rng = Math.random;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pick = a => a[Math.floor(rng() * a.length)];
  const date = t => new Date(EPOCH + t * 6e4);
  const ap = c => D.byCode[c], ty = p => D.byType[p.type];

  // ---------- Geografie ----------
  const distCache = {};
  function dist(a, b) {
    const k = a < b ? a + b : b + a;
    if (distCache[k]) return distCache[k];
    return distCache[k] = distLL(ap(a), ap(b));
  }
  function distLL(p, q) {
    const s = Math.sin((q.lat - p.lat) * rad / 2) ** 2 + Math.cos(p.lat * rad) * Math.cos(q.lat * rad) * Math.sin((q.lon - p.lon) * rad / 2) ** 2;
    return 12742 * Math.asin(Math.min(1, Math.sqrt(s)));
  }
  function greatCircle(a, b, f) { // Punkt auf dem Großkreis bei Anteil f
    const A = ap(a), B = ap(b), d = dist(a, b) / 6371 || 1e-9;
    const p = Math.sin((1 - f) * d) / Math.sin(d), q = Math.sin(f * d) / Math.sin(d);
    const ca = Math.cos(A.lat * rad), cb = Math.cos(B.lat * rad);
    const x = p * ca * Math.cos(A.lon * rad) + q * cb * Math.cos(B.lon * rad);
    const y = p * ca * Math.sin(A.lon * rad) + q * cb * Math.sin(B.lon * rad);
    const z = p * Math.sin(A.lat * rad) + q * Math.sin(B.lat * rad);
    return { lat: Math.atan2(z, Math.hypot(x, y)) / rad, lon: Math.atan2(y, x) / rad };
  }
  function sun(t) { // Subsolarer Punkt
    const d = date(t), doy = (d - Date.UTC(d.getUTCFullYear(), 0, 1)) / 864e5;
    const h = d.getUTCHours() + d.getUTCMinutes() / 60;
    return { lat: -23.44 * Math.cos(2 * Math.PI * (doy + 10) / 365.25), lon: (12 - h) * 15 };
  }
  function sunAlt(t, lat, lon) { // Sinus der Sonnenhöhe
    const s = sun(t);
    return Math.sin(lat * rad) * Math.sin(s.lat * rad) + Math.cos(lat * rad) * Math.cos(s.lat * rad) * Math.cos((lon - s.lon) * rad);
  }

  // ---------- Markt ----------
  const fare = (km, cls) => (37 + 0.051 * km) * [1, 2.9, 5.2][cls];
  function market(a, b) { // Passagiere pro Tag und Richtung, alle Airlines
    const d = dist(a, b), A = ap(a), B = ap(b);
    let f = d < 700 ? 0.25 + 0.75 * clamp((d - 100) / 600, 0, 1) : d < 2200 ? 1 : Math.max(0.24, 1 - (d - 2200) / 11500);
    if (A.country === B.country && d > 400) f *= 1.15;
    return 9 * A.size * B.size * f;
  }
  const split = km => km < 1500 ? [0.9, 0.1, 0] : km < 4500 ? [0.86, 0.125, 0.015] : [0.8, 0.165, 0.035];
  // Verbündete: Partner und Mitglieder der eigenen Allianz zählen nicht als Konkurrenz und bringen Umsteiger
  const ally = (S, r) => S.partners.includes(r.name) || (!!S.alliance && r.alliance === S.alliance);
  const onRoute = (r, a, b) => r.routes.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
  const rivalCount = (S, a, b, foes) => S.rivals.reduce((n, r) => n + (!(foes && ally(S, r)) && onRoute(r, a, b)), 0);
  const rivalsOn = (S, a, b) => S.rivals.filter(r => !ally(S, r) && onRoute(r, a, b));
  // Konkurrenzdruck je Klasse: Billigairlines drücken Economy, Premiumairlines Business und First
  const PRESS = { Billig: [1.3, 0.6, 0.4], Premium: [0.8, 1.3, 1.5], Langstrecke: [1, 1.1, 1.1], Regional: [1, 0.9, 0.7] };
  function pressure(S, a, b) {
    const c = [0, 0, 0];
    for (const r of rivalsOn(S, a, b)) { const w = PRESS[r.style] || [1, 1, 1]; for (let k = 0; k < 3; k++) c[k] += w[k]; }
    return c;
  }
  const has = (S, id) => S.tech.includes(id);
  const partnerFactor = (S, a, b) => Math.min(1.3, S.rivals.reduce((f, r) => ally(S, r) ? f * (r.routes.some(q => q.includes(a) || q.includes(b)) ? 1.09 : 1.015) : f, 1));
  const stationLvl = (S, c) => S.stations[c] || 0;
  const network = (S, c) => S.routes.reduce((n, r) => n + (r.a === c || r.b === c), 0);
  function season(t, a) { // Ferienziele im Sommer, Fernziele im Winter
    const m = date(t).getUTCMonth(), north = ap(a).lat > 34;
    return north ? 1 + 0.12 * Math.cos((m - 6.5) / 6 * Math.PI) : 1 - 0.1 * Math.cos((m - 6.5) / 6 * Math.PI);
  }
  // Wochentag: Montag bis Donnerstag reisen Geschäftsleute, Freitag und Sonntag Urlauber; Mittelwert über die Woche ist 1
  const WEEK = [[1.05, 0.6, 'Sonntag', 'Rückreisetag, kaum Geschäftsreisende'], [1, 1.2, 'Montag', 'viele Geschäftsreisende'], [0.9, 1.15, 'Dienstag', 'ruhiger Tag in der Economy'], [0.9, 1.15, 'Mittwoch', 'ruhiger Tag in der Economy'], [1, 1.2, 'Donnerstag', 'viele Geschäftsreisende'], [1.15, 1.1, 'Freitag', 'stärkster Reisetag'], [1, 0.6, 'Samstag', 'Urlauber, kaum Geschäftsreisende']];
  function weekday(t) { const [eco, biz, name, text] = WEEK[date(t).getUTCDay()]; return { f: [eco, biz, biz], name, text }; }
  const quality = S => (0.45 + S.rep / 90) * (0.88 + 0.08 * S.service);
  // Umsteiger je Tag und Richtung: Gäste zwischen x und dem anderen Ende, die an deiner Station umsteigen, weil du x nicht direkt anbindest.
  // Sie sitzen auf beiden Teilstrecken, deshalb rechnet jede Strecke die Umsteiger an ihren beiden Enden.
  const HUBF = [0, 0.7, 1, 1.35];
  function transfers(S, a, b) {
    const key = (x, y) => x < y ? x + y : y + x, direct = new Set(S.routes.map(r => key(r.a, r.b)));
    let n = 0;
    for (const [h, o] of [[a, b], [b, a]]) {
      const f = HUBF[stationLvl(S, h)]; if (!f) continue;
      for (const r of S.routes) {
        const x = r.a === h ? r.b : r.b === h ? r.a : null; if (!x || x === o || direct.has(key(x, o))) continue;
        const d = dist(x, o); if (d < 600) continue;
        const detour = (dist(x, h) + dist(h, o)) / d; if (detour > 1.5) continue;
        n += market(x, o) * 0.06 * f * (1.5 - detour) / 0.5;
      }
    }
    return n * quality(S);
  }
  function demand(S, a, b, price = [1, 1, 1], o = {}) { // erwartete Passagiere/Tag je Klasse, eine Richtung; o.direct lässt Umsteiger weg
    const km = dist(a, b), M = market(a, b), sp = split(km), pr = pressure(S, a, b);
    const comp = pr.map(x => 0.35 + 0.55 * x), pf = partnerFactor(S, a, b) * (has(S, 'app') ? 1.06 : 1), tr = o.direct ? 0 : transfers(S, a, b);
    const hub = 1 + 0.012 * Math.min(12, Math.max(0, network(S, a) + network(S, b) - 2));
    const st = 1 + 0.07 * (stationLvl(S, a) + stationLvl(S, b));
    let ev = 1;
    for (const e of S.events) if (e.kind === 'boom' && (e.ap === a || e.ap === b)) ev *= e.f;
    const camp = S.campaign > S.t ? 1.18 : 1;
    const q = quality(S);
    return [0, 1, 2].map(c => {
      const p = price[c], att = q * p ** -[2.2, 1.3, 1][c];
      return (M * (att / (att + comp[c])) + tr) * sp[c] * p ** -[1.1, 0.7, 0.5][c] * hub * st * ev * camp * pf * (c && has(S, 'miles') ? 1.15 : 1) * (season(S.t, a) + season(S.t, b)) / 2 * S.mode.demand;
    });
  }

  // Fracht in Tonnen pro Tag und Richtung; Asien und die Golfregion exportieren mehr
  function cargoDemand(S, a, b) {
    const d = dist(a, b), A = ap(a), B = ap(b), exp = p => p.lon > 95 && p.lat > 0 ? 1.5 : p.lon > 45 && p.lon < 60 ? 1.25 : 1;
    let ev = 1; for (const e of S.events) if (e.kind === 'boom' && (e.ap === a || e.ap === b)) ev *= 1.2;
    return 0.95 * A.size * B.size * clamp(d / 2600, 0.15, 1.15) * exp(A) * (0.75 + S.rep / 200) * ev * (has(S, 'hubcargo') ? 1.3 : 1) * partnerFactor(S, a, b) * S.mode.demand;
  }
  const cargoRate = km => 200 + 0.175 * km; // $ je Tonne

  // ---------- Slots ----------
  const rotations = (S, T, a, b) => DAY / (blockTime(T, a, b) + blockTime(T, b, a) + turnTime(S, T, a) + turnTime(S, T, b)) * 0.96;
  const slotCap = (S, c) => 5 + ap(c).size * 3 + [0, 8, 24, 60][stationLvl(S, c)] + (S.slots[c] || 0);
  function slotsUsed(S, c, except) {
    let n = 0; for (const p of S.fleet) { if (!p.route || p.id === except) continue; const r = S.routes.find(x => x.id === p.route); if (r && (r.a === c || r.b === c)) n += rotations(S, ty(p), r.a, r.b); }
    return n;
  }
  function noSlot(S, T, a, b, except) { // leer, wenn genug Startzeiten frei sind
    const n = rotations(S, T, a, b);
    for (const c of [a, b]) if (slotsUsed(S, c, except) + n > slotCap(S, c)) return `In ${c} fehlen Slots`;
    return '';
  }
  const slotPrice = (S, c) => ap(c).size * 7e5 * (1 + (S.slots[c] || 0) / 20);
  function buySlots(S, c) {
    const pr = slotPrice(S, c); if (S.cash < pr) return fail(`Dafür fehlen ${money(pr - S.cash)}.`);
    S.cash -= pr; S.today.admin += pr; S.slots[c] = (S.slots[c] || 0) + 10; return { ok: true };
  }

  // ---------- Flugkosten ----------
  function wind(a, b) { // Jetstream: ostwärts schneller
    const A = ap(a), B = ap(b), mid = greatCircle(a, b, 0.5);
    let dl = B.lon - A.lon; if (dl > 180) dl -= 360; if (dl < -180) dl += 360;
    const jet = Math.max(0, 1 - Math.abs(Math.abs(mid.lat) - 45) / 25);
    return 1 + 0.09 * jet * clamp(dl / 60, -1, 1);
  }
  const blockTime = (T, a, b) => 22 + dist(a, b) / (T.speed * wind(a, b)) * 60;
  const turnTime = (S, T, c) => T.turn * (1 - 0.08 * stationLvl(S, c)) * (has(S, 'board') ? 0.85 : 1);
  const fuelPrice = S => (S.hedge ? S.hedge.price : S.fuel) * (1 + (has(S, 'green') ? 0.8 : 1.6) * S.saf);
  function flightCost(S, T, a, b, pax, wear = 1) {
    const km = dist(a, b), h = blockTime(T, a, b) / 60, w = wind(a, b);
    return {
      fuel: (T.burn * km / w * (0.86 + 0.14 * Math.min(1, pax / T.seats)) + T.seats * 2.6) * fuelPrice(S) * (has(S, 'winglet') ? 0.95 : 1),
      crew: h * (T.load ? 420 + T.seats * 1.1 : 300 + T.seats * 4.6) * S.wage * (has(S, 'train') ? 0.92 : 1),
      fees: T.seats * 5.5 + (ap(a).size + ap(b).size) * 22 + pax * 7,
      maint: h * (180 + T.seats * 3.6) * wear,
      service: pax * (2 + h * 1.3) * [0.4, 1, 2.1][S.service - 1],
    };
  }
  const sum = o => Object.values(o).reduce((a, b) => a + b, 0);
  const leaseDay = T => T.price * 1e6 * 0.0095 / 30;
  function defaultSeats(T, km = 1000) {
    const biz = T.seats < 80 ? 0 : Math.round(T.seats * (km > 4500 ? 0.09 : 0.06)), first = km > 6000 && T.seats > 380 ? Math.round(T.seats * 0.012) : 0;
    return makeSeats(T, biz, first);
  }
  const makeSeats = (T, biz, first) => T.load ? [0, 0, 0] : [Math.max(0, Math.floor(T.seats - biz * D.cost.bizUnits - first * D.cost.firstUnits)), biz, first];
  function canFly(T, a, b) {
    if (dist(a, b) > T.range) return 'Reichweite reicht nicht';
    if (ap(a).rwy < T.rwy) return `Landebahn ${a} zu kurz`;
    if (ap(b).rwy < T.rwy) return `Landebahn ${b} zu kurz`;
    return '';
  }
  // Tagesprognose für ein zusätzliches Flugzeug; bereits eingesetzte Kapazität wird abgezogen
  function estimate(S, a, b, T, o = {}) {
    const price = o.price || [1, 1, 1], km = dist(a, b), seats = o.seats || defaultSeats(T, km), rot = rotations(S, T, a, b), r = o.route;
    const dem = demand(S, a, b, r ? r.price : price); let tons = [cargoDemand(S, a, b), cargoDemand(S, b, a)];
    if (r) for (const p of S.fleet) if (p.route === r.id && p.id !== o.except) { const n = rotations(S, ty(p), a, b); for (let c = 0; c < 3; c++) dem[c] = Math.max(0, dem[c] - p.seats[c] * n); tons = tons.map(t => Math.max(0, t - (ty(p).load || 0) * n)); }
    let rev = 0, pax = 0;
    for (let c = 0; c < 3; c++) { const p = Math.min(dem[c], seats[c] * rot); pax += p; rev += 2 * p * fare(km, c) * (r ? r.price : price)[c] * yieldF(S); }
    const per = pax / rot, haul = tons.map(t => T.load ? Math.min(t, T.load * rot) : 0);
    const cost = rot * (sum(flightCost(S, T, a, b, per)) + sum(flightCost(S, T, b, a, per)));
    const cargo = T.load ? (haul[0] + haul[1]) * cargoRate(km) : rot * 2 * cargoRev(S, T, km);
    const lease = o.owned ? 0 : leaseDay(T);
    return { rot, pax: pax * 2, load: T.load ? (haul[0] + haul[1]) / (2 * T.load * rot) : per / Math.max(1, seats[0] + seats[1] + seats[2]), rev: rev + cargo, cost: cost + lease, profit: rev + cargo - cost - lease, dem };
  }
  const yieldF = S => has(S, 'yield') ? 1.03 : 1;
  // Preis je Klasse mit dem höchsten Erlös bei der eingesetzten Kapazität
  function bestPrice(S, r) {
    const km = dist(r.a, r.b), cap = [0, 0, 0]; for (const p of S.fleet) if (p.route === r.id) { const n = rotations(S, ty(p), r.a, r.b); p.seats.forEach((s, c) => { cap[c] += s * n; }); }
    const out = [1, 1, 1], best = [0, 0, 0];
    for (let v = 60; v <= 180; v += 5) { const x = v / 100, d = demand(S, r.a, r.b, [x, x, x]); for (let c = 0; c < 3; c++) { const g = Math.min(d[c], cap[c]) * (fare(km, c) * x - 12); if (g > best[c]) { best[c] = g; out[c] = x; } } }
    return out;
  }
  const cargoRev = (S, T, km) => T.load ? 0 : T.seats * (0.9 + km * 0.0021) * (T.seats > 300 ? 1.5 : 0.7) * (has(S, 'hubcargo') ? 1.3 : 1);

  // ---------- Spielstand ----------
  const MODES = {
    leicht: { name: 'Leicht', cash: 60e6, demand: 1.2 },
    normal: { name: 'Normal', cash: 30e6, demand: 1 },
    schwer: { name: 'Schwer', cash: 14e6, demand: 0.85 },
    sandkasten: { name: 'Sandkasten', cash: 1e9, demand: 1.1 },
  };
  function create({ name = 'Meine Airline', hub = 'FRA', color = '#e4002b', mode = 'normal' } = {}) {
    const S = {
      v: 1, name, hub, color, mode: MODES[mode], t: DAY * 90 + 6 * 60, seq: 1, cash: MODES[mode].cash, loan: 0, rep: 50, service: 2, saf: 0, check: 55,
      campaign: 0, fuel: 0.78, stations: { [hub]: 1 }, routes: [], fleet: [], events: [], weather: [], news: [], days: [], today: blank(), goals: [],
      total: { pax: 0, flights: 0, km: 0, co2: 0, ontime: 0, tons: 0 }, rivals: [], used: [], debtDays: 0, over: false, ...extra(),
    };
    S.rivals = D.rivals.map(r => ({ name: r.name, color: r.color, hub: r.hub, routes: [], value: r.start * 60e6, alliance: r.alliance, style: r.style }));
    S.rivals.forEach((r, i) => { for (let k = 0; k < D.rivals[i].start; k++) growRival(S, r); });
    for (let i = 0; i < 9; i++) spawnWeather(S, true);
    refreshUsed(S); refreshOffers(S);
    const p = addPlane(S, 'A20N', { leased: true, age: 2 });
    p.phase = 'idle'; p.at = hub;
    news(S, `${name} startet den Betrieb in ${ap(hub).city}. Ein geleaster A320neo steht bereit.`, 'good');
    return S;
  }
  // Felder, die ältere Spielstände noch nicht haben
  const extra = () => ({ slots: {}, tech: [], lab: null, wage: 1, morale: 70, hedge: null, partners: [], offers: [], jobs: [], jobsDone: 0, taken: 0, punct: 0.85, shares: 0, awards: 0, decision: null, alliance: null, gone: [] });
  const blank = () => ({ tickets: 0, cargo: 0, bonus: 0, fuel: 0, crew: 0, fees: 0, maint: 0, service: 0, lease: 0, admin: 0, interest: 0, marketing: 0, pax: 0, flights: 0, ontime: 0, tons: 0, charter: 0, dividend: 0 });
  const INCOME = ['tickets', 'cargo', 'bonus', 'charter'], COSTS = ['fuel', 'crew', 'fees', 'maint', 'service', 'lease', 'admin', 'interest', 'marketing', 'dividend'];
  const dayProfit = d => INCOME.reduce((s, k) => s + d[k], 0) - COSTS.reduce((s, k) => s + d[k], 0);
  function book(S, k, v) { S.today[k] += v; S.cash += INCOME.includes(k) ? v : -v; }
  function news(S, text, tone = '') { S.news.unshift({ t: S.t, text, tone }); if (S.news.length > 60) S.news.pop(); }

  // ---------- Flotte ----------
  function addPlane(S, type, o = {}) {
    const id = S.seq++, T = D.byType[type];
    const L = n => String.fromCharCode(65 + Math.floor(n) % 26), k = id * 7919 + 4321; // eindeutig für 17.576 Flugzeuge
    const p = {
      id, type, reg: 'SK-' + L(k / 676) + L(k / 26) + L(k), leased: !!o.leased, age: o.age || 0, cond: o.cond || 100, seats: o.seats || defaultSeats(T, o.km),
      route: o.route || null, phase: 'order', at: S.hub, from: S.hub, to: S.hub, t0: S.t, t1: S.t + (o.wait ?? 720), pax: [0, 0, 0], delay: 0, hours: 0, flights: 0, earned: 0, last: 0, pend: null,
    };
    S.fleet.push(p); return p;
  }
  const valueOf = p => p.leased ? 0 : ty(p).price * 1e6 * 0.88 * 0.94 ** p.age * (0.7 + 0.3 * p.cond / 100);
  function acquire(S, type, how, o = {}) {
    const T = D.byType[type], pr = how === 'lease' ? leaseDay(T) * 30 : T.price * 1e6;
    if (S.cash < pr) return fail(`Dafür fehlen ${money(pr - S.cash)}.`);
    const q = o.route && S.routes.find(x => x.id === o.route), why = q && (canFly(T, q.a, q.b) || noSlot(S, T, q.a, q.b)); if (why) return fail(why + '.');
    S.cash -= pr;
    if (how === 'lease') S.today.lease += pr;
    const p = addPlane(S, type, { ...o, leased: how === 'lease', wait: how === 'lease' ? 360 : 1440 });
    news(S, `${T.name} (${p.reg}) ${how === 'lease' ? 'geleast' : 'bestellt'}, Lieferung nach ${S.hub}.`);
    return { ok: true, plane: p };
  }
  function buyUsed(S, i) {
    const u = S.used[i]; if (!u) return fail('Angebot nicht mehr verfügbar.');
    if (S.cash < u.price) return fail(`Dafür fehlen ${money(u.price - S.cash)}.`);
    S.cash -= u.price; S.used.splice(i, 1);
    const p = addPlane(S, u.type, { age: u.age, cond: u.cond, wait: 360 });
    news(S, `Gebrauchte ${D.byType[u.type].name} (${p.reg}) gekauft.`);
    return { ok: true, plane: p };
  }
  function sell(S, id) {
    const p = S.fleet.find(x => x.id === id); if (!p) return fail('Flugzeug nicht gefunden.');
    if (p.phase === 'fly') return fail('Erst nach der Landung möglich.');
    if (p.phase === 'order') return fail('Das Flugzeug ist noch nicht ausgeliefert.');
    if (p.phase === 'charter') return fail('Das Flugzeug ist verchartert.');
    const v = valueOf(p); S.cash += v; S.fleet = S.fleet.filter(x => x !== p);
    news(S, p.leased ? `${p.reg} an den Leasinggeber zurückgegeben.` : `${p.reg} für ${money(v)} verkauft.`);
    return { ok: true };
  }
  function assign(S, id, routeId) {
    const p = S.fleet.find(x => x.id === id); if (!p) return fail('Flugzeug nicht gefunden.');
    if (routeId) {
      const r = S.routes.find(x => x.id === routeId); if (!r) return fail('Strecke nicht gefunden.');
      const why = canFly(ty(p), r.a, r.b) || (p.route === routeId ? '' : noSlot(S, ty(p), r.a, r.b, id)); if (why) return fail(why + '.');
    }
    p.route = routeId || null; p.held = false;
    if (p.phase === 'idle' && p.route) { p.phase = 'turn'; p.t0 = S.t; p.t1 = S.t + 15; }
    else if (p.phase === 'turn' && !p.route) p.phase = 'idle';
    return { ok: true };
  }
  function refit(S, id, biz, first) {
    const p = S.fleet.find(x => x.id === id), T = ty(p), s = makeSeats(T, biz, first);
    if (T.load) return fail('Frachter haben keine Kabine.');
    const c = refitCost(p, s); if (S.cash < c) return fail('Nicht genug Geld für den Umbau.');
    if (p.phase === 'order') { p.seats = s; return { ok: true }; }
    S.cash -= c; S.today.maint += c; p.pend = s;
    if (p.phase === 'idle' || p.phase === 'turn') enterShop(S, p, S.t);
    return { ok: true };
  }
  const refitCost = (p, s) => 6000 * Math.abs(s[0] - p.seats[0]) * 0.2 + 22000 * Math.abs(s[1] - p.seats[1]) + 60000 * Math.abs(s[2] - p.seats[2]);
  const charterRate = T => leaseDay(T) * 1.4 + T.seats * 25;
  function charter(S, id, days = 7) { // freies Flugzeug an andere vermieten
    const p = S.fleet.find(x => x.id === id); if (!p) return fail('Flugzeug nicht gefunden.');
    if (p.phase !== 'idle' || p.route) return fail('Nur freie Flugzeuge am Boden lassen sich verchartern.');
    p.phase = 'charter'; p.t0 = S.t; p.t1 = S.t + days * DAY; news(S, `${p.reg} für ${days} Tage verchartert.`); return { ok: true };
  }
  function service(S, id) {
    const p = S.fleet.find(x => x.id === id);
    if (p.phase !== 'idle' && p.phase !== 'turn') return fail('Wartung geht nur am Boden.');
    enterShop(S, p, S.t); return { ok: true };
  }
  function enterShop(S, p, t) {
    const T = ty(p);
    book(S, 'maint', T.price * 1e6 * 0.0011 * (100 - p.cond) / 45 * (1 + p.age * 0.05));
    p.phase = 'shop'; p.t0 = t; p.t1 = t + 480 + T.seats * 1.2;
  }

  // ---------- Strecken ----------
  const routeCost = (a, b) => (ap(a).size + ap(b).size) * 45000;
  function openRoute(S, a, b) {
    if (a === b) return fail('Start und Ziel sind gleich.');
    if (S.routes.some(r => (r.a === a && r.b === b) || (r.a === b && r.b === a))) return fail('Diese Strecke fliegst du bereits.');
    const c = routeCost(a, b); if (S.cash < c) return fail(`Dafür fehlen ${money(c - S.cash)}.`);
    S.cash -= c; S.today.admin += c;
    const r = { id: S.seq++, a, b, price: [1, 1, 1], wait: [[0, 0, 0], [0, 0, 0]], cw: [0, 0], last: S.t, pax: 0, seats: 0, rev: 0, cost: 0, flights: 0, hist: [], day: 0 };
    const d = demand(S, a, b); r.wait = [d.map(x => x * 0.3), d.map(x => x * 0.3)]; r.cw = [cargoDemand(S, a, b) * 0.3, cargoDemand(S, b, a) * 0.3];
    S.routes.push(r); news(S, `Neue Strecke: ${ap(a).city} – ${ap(b).city} (${Math.round(dist(a, b))} km).`, 'good');
    return { ok: true, route: r };
  }
  function closeRoute(S, id) {
    for (const p of S.fleet) if (p.route === id) assign(S, p.id, null);
    S.routes = S.routes.filter(r => r.id !== id); return { ok: true };
  }
  function upgradeStation(S, c) {
    const l = stationLvl(S, c); if (l >= 3) return fail('Bereits voll ausgebaut.');
    const pr = D.stationPrice[l + 1]; if (S.cash < pr) return fail(`Dafür fehlen ${money(pr - S.cash)}.`);
    S.cash -= pr; S.today.admin += pr; S.stations[c] = l + 1;
    news(S, `${ap(c).city}: ${D.stationNames[l + 1]} eröffnet.`, 'good'); return { ok: true };
  }
  function campaign(S) {
    const c = campaignCost(S); if (S.campaign > S.t) return fail('Es läuft schon eine Kampagne.');
    if (S.cash < c) return fail('Nicht genug Geld.');
    book(S, 'marketing', c); S.campaign = S.t + 30 * DAY; news(S, 'Werbekampagne gestartet: 30 Tage lang mehr Buchungen.', 'good'); return { ok: true };
  }
  const campaignCost = S => 400000 + 160000 * S.routes.length;
  const creditLimit = S => Math.round((20e6 + worth(S) * 0.5) / 1e6) * 1e6;
  function borrow(S, v) {
    if (v > 0 && S.loan + v > creditLimit(S)) return fail('Kreditrahmen ausgeschöpft.');
    if (v < 0) { v = -Math.min(-v, S.loan); if (S.cash < -v) return fail('Nicht genug Geld für die Tilgung.'); }
    S.loan += v; S.cash += v; return { ok: true };
  }
  const sharePrice = (S, pct, sell) => Math.max(1e6, worth(S)) * pct * (sell ? 0.9 : 1.1);
  function trade(S, pct) { // pct > 0 verkauft Anteile, pct < 0 kauft zurück
    if (pct > 0 && S.shares + pct > 0.49 + 1e-9) return fail('Mehr als 49 % kannst du nicht abgeben.');
    if (pct < 0 && S.shares + pct < -1e-9) return fail('So viele Anteile sind nicht verkauft.');
    const v = sharePrice(S, Math.abs(pct), pct > 0); if (pct < 0 && S.cash < v) return fail(`Dafür fehlen ${money(v - S.cash)}.`);
    S.cash += pct > 0 ? v : -v; S.shares = Math.round((S.shares + pct) * 100) / 100; news(S, pct > 0 ? `${Math.round(pct * 100)} % der Anteile für ${money(v)} verkauft.` : `${Math.round(-pct * 100)} % der Anteile für ${money(v)} zurückgekauft.`); return { ok: true };
  }
  function setHub(S, c) {
    if (c === S.hub) return fail('Das ist schon dein Heimatflughafen.'); if (stationLvl(S, c) < 2) return fail('Dafür brauchst du dort mindestens eine Station mit Lounge.');
    if (S.cash < 5e6) return fail('Der Umzug kostet 5 Mio. $.'); S.cash -= 5e6; S.today.admin += 5e6; S.hub = c; news(S, `Neuer Heimatflughafen: ${ap(c).city}. Neue Flugzeuge werden ab jetzt hierher geliefert.`, 'good'); return { ok: true };
  }
  // Entscheidungen mit zwei Antworten; nur die Kennung wird gespeichert
  const DECISIONS = [
    { id: 'kampagne', text: S => `Ein Reiseveranstalter bietet eine gemeinsame Kampagne in ${ap(S.hub).city} an: 10 Tage lang 25 % mehr Nachfrage für 2 Mio. $.`, a: ['Mitmachen (2 Mio. $)', S => { if (S.cash < 2e6) return 'Dafür fehlt das Geld.'; book(S, 'marketing', 2e6); S.events.push({ kind: 'boom', ap: S.hub, f: 1.25, until: S.t + 10 * DAY, name: 'Kampagne' }); return 'Die Kampagne läuft.'; }], b: ['Ablehnen', () => 'Du lehnst ab.'] },
    { id: 'lohn', text: () => 'Die Gewerkschaft fordert 5 % mehr Lohn für alle Crews.', a: ['Zustimmen', S => { S.wage = Math.round((S.wage + 0.05) * 100) / 100; S.morale = Math.min(100, S.morale + 10); return 'Die Crews freuen sich.'; }], b: ['Ablehnen', S => { S.morale -= 12; return 'Die Stimmung sinkt deutlich.'; }] },
    { id: 'doku', text: () => 'Ein Fernsehsender will eine Dokumentation über deine Airline drehen und auch hinter die Kulissen schauen.', a: ['Zulassen', S => { const good = S.punct > 0.8 && S.morale > 55; S.rep = clamp(S.rep + (good ? 5 : -5), 0, 100); return good ? 'Die Doku zeigt eine pünktliche Airline mit zufriedenen Crews: Ruf +5.' : 'Die Doku zeigt Verspätungen und genervte Crews: Ruf −5.'; }], b: ['Ablehnen', () => 'Kein Kamerateam an Bord.'] },
    { id: 'umwelt', text: () => 'Umweltschützer demonstrieren vor deiner Zentrale und fordern mindestens 10 % nachhaltigen Treibstoff.', a: ['Zusagen', S => { S.saf = Math.max(S.saf, 0.1); S.rep = Math.min(100, S.rep + 5); return 'Die Presse lobt dich: Ruf +5. Der Treibstoff wird teurer.'; }], b: ['Aussitzen', S => { S.rep = Math.max(0, S.rep - 3); return 'Die Proteste gehen weiter: Ruf −3.'; }] },
    { id: 'sponsor', text: () => 'Ein Fußballverein sucht einen Trikotsponsor: 3 Mio. $ für 60 Tage Werbewirkung.', a: ['Sponsern (3 Mio. $)', S => { if (S.cash < 3e6) return 'Dafür fehlt das Geld.'; book(S, 'marketing', 3e6); S.campaign = Math.max(S.campaign, S.t) + 60 * DAY; return 'Dein Logo läuft jetzt über den Rasen.'; }], b: ['Ablehnen', () => 'Kein Sponsoring.'] },
    { id: 'slots', text: S => `Die Luftfahrtbehörde bietet dir 20 Slots in ${ap(S.hub).city} für 3 Mio. $ an.`, a: ['Kaufen (3 Mio. $)', S => { if (S.cash < 3e6) return 'Dafür fehlt das Geld.'; S.cash -= 3e6; S.today.admin += 3e6; S.slots[S.hub] = (S.slots[S.hub] || 0) + 20; return '20 weitere Slots gehören dir.'; }], b: ['Ablehnen', () => 'Die Slots gehen an die Konkurrenz.'] },
    { id: 'haendler', text: () => 'Ein Flugzeughändler muss schnell verkaufen und bietet seine Maschinen 30 % günstiger an.', a: ['Angebote ansehen', S => { refreshUsed(S); for (const u of S.used) u.price = Math.round(u.price * 0.7 / 1e5) * 1e5; return 'Die Schnäppchen stehen unter „Kaufen“ bei Gebraucht.'; }], b: ['Kein Interesse', () => 'Du verzichtest.'] },
  ];
  function decide(S, choice) {
    const d = S.decision && DECISIONS.find(x => x.id === S.decision.id); if (!d) { S.decision = null; return fail('Keine Entscheidung offen.'); }
    const msg = d[choice][1](S); S.decision = null; news(S, `Entscheidung: ${msg}`); return { ok: true, msg };
  }
  const worth = S => S.cash - S.loan + S.fleet.reduce((s, p) => s + valueOf(p), 0) + S.routes.length * 4e5;
  // Flottenvielfalt: jeder weitere Flugzeugtyp braucht eigene Schulungen und Ersatzteile
  const fleetTypes = S => new Set(S.fleet.map(p => p.type)).size;
  const typeCost = S => Math.max(0, fleetTypes(S) - 1) * (2000 + 100 * S.fleet.length);
  const fail = msg => ({ ok: false, msg });

  // ---------- Wetter ----------
  const WX = { storm: 'Sturmtief', snow: 'Schneesturm', thunder: 'Gewitterfront', fog: 'Nebelfeld' };
  function spawnWeather(S, old) {
    const m = date(S.t).getUTCMonth(), winterN = m < 3 || m > 9, k = rng();
    let kind, lat;
    if (k < 0.4) { kind = 'storm'; lat = (rng() < 0.7 ? 1 : -1) * (38 + rng() * 24); }
    else if (k < 0.75) { kind = 'thunder'; lat = -22 + rng() * 60; }
    else if (k < 0.88) { kind = 'fog'; lat = 35 + rng() * 22; }
    else { kind = 'snow'; lat = winterN ? 45 + rng() * 22 : -48 + rng() * 6; }
    const life = (2 + rng() * 4) * DAY;
    S.weather.push({ kind, lat, lon: rng() * 360 - 180, r: kind === 'storm' ? 6 + rng() * 5 : 3 + rng() * 4, v: (Math.abs(lat) > 30 ? 1 : -1) * (3 + rng() * 6), t0: S.t - (old ? rng() * life * 0.5 : 0), t1: S.t + life });
  }
  function weatherAt(S, lat, lon) {
    for (const w of S.weather) {
      let dl = Math.abs(w.lon - lon); if (dl > 180) dl = 360 - dl;
      if (Math.hypot(dl * Math.cos(lat * rad), w.lat - lat) < w.r * 0.8) return w;
    }
    return null;
  }

  // ---------- Konkurrenz und Markt ----------
  function growRival(S, r) {
    if (r.routes.length >= 34) return;
    const from = rng() < 0.75 || !r.routes.length ? r.hub : pick(r.routes)[1];
    for (let i = 0; i < 20; i++) {
      const b = pick(D.airports).code, d = dist(from, b);
      if (b === from || d < 300 || d > 13500 || rng() > ap(b).size / 9 || rng() < d / 14000) continue;
      if (r.routes.some(x => x.includes(from) && x.includes(b))) continue;
      r.routes.push([from, b]); return [from, b];
    }
  }
  function refreshUsed(S) {
    S.used = Array.from({ length: 5 }, () => {
      const T = pick(D.types), age = 3 + Math.floor(rng() * 14), cond = Math.round(60 + rng() * 35);
      return { type: T.id, age, cond, price: Math.round(T.price * 0.86 * 0.94 ** age * (0.7 + 0.3 * cond / 100) * (0.9 + rng() * 0.2) * 10) * 1e5 };
    });
  }
  const BOOMS = ['Fußball-Finale', 'Weltmesse', 'Musikfestival', 'Filmfestspiele', 'Ferienbeginn', 'Tech-Kongress'];
  function randomEvent(S) {
    const near = S.routes.length && rng() < 0.7 ? pick(S.routes) : null;
    const A = near ? ap(rng() < 0.5 ? near.a : near.b) : pick(D.airports), k = rng();
    if (k < 0.45) { const n = pick(BOOMS), days = 4 + Math.floor(rng() * 7); S.events.push({ kind: 'boom', ap: A.code, f: 1.5, until: S.t + days * DAY, name: n }); news(S, `${n} in ${A.city}: ${days} Tage lang 50 % mehr Nachfrage.`, 'good'); }
    else if (k < 0.7) { S.events.push({ kind: 'strike', ap: A.code, until: S.t + DAY * (0.5 + rng()), name: 'Streik' }); news(S, `Streik am Flughafen ${A.city}: Abflüge verspäten sich deutlich.`, 'bad'); }
    else if (k < 0.85) { S.fuel = clamp(S.fuel * 1.22, 0.5, 1.5); news(S, 'Ölpreis zieht an: Kerosin wird 22 % teurer.', 'bad'); }
    else { S.fuel = clamp(S.fuel * 0.84, 0.5, 1.5); news(S, 'Ölpreis fällt: Kerosin wird 16 % billiger.', 'good'); }
  }

  // ---------- Entwicklung, Treibstoff, Aufträge, Partner ----------
  function research(S, id) {
    const P = D.projects.find(x => x.id === id);
    if (S.lab) return fail('Es läuft schon ein Projekt.'); if (has(S, id)) return fail('Schon entwickelt.');
    if (S.cash < P.cost) return fail(`Dafür fehlen ${money(P.cost - S.cash)}.`);
    S.cash -= P.cost; S.today.admin += P.cost; S.lab = { id, from: S.t, until: S.t + P.days * DAY }; news(S, `Entwicklung gestartet: ${P.name}.`); return { ok: true };
  }
  const hedgePrice = S => S.fuel * 1.03;
  function hedge(S) { if (S.hedge) return fail('Der Festpreis läuft noch.'); S.hedge = { price: hedgePrice(S), until: S.t + 60 * DAY }; news(S, `Kerosin für 60 Tage zum Festpreis gesichert.`); return { ok: true }; }

  const jobText = j => j.kind === 'pax' ? `${j.need.toLocaleString('de-DE')} Gäste zwischen ${ap(j.a).city} und ${ap(j.b).city}` : `${j.need.toLocaleString('de-DE')} t Fracht zwischen ${ap(j.a).city} und ${ap(j.b).city}`;
  const CLIENTS = { pax: ['Reiseveranstalter', 'Fußballverband', 'Kreuzfahrtreederei', 'Messegesellschaft', 'Filmstudio', 'Pilgerreisen'], cargo: ['Blumengroßhandel', 'Autohersteller', 'Hilfsorganisation', 'Elektronikkonzern', 'Pharmafirma', 'Onlinehändler'] };
  function refreshOffers(S) {
    const cargo = S.fleet.some(p => ty(p).load), maxR = Math.max(6000, ...S.fleet.map(p => ty(p).range));
    S.offers = [];
    for (let i = 0; i < 60 && S.offers.length < 4; i++) {
      const old = S.offers.length < 2 && S.routes.length ? pick(S.routes) : null, a = old ? old.a : S.hub, b = old ? old.b : pick(D.airports).code, kind = rng() < (cargo ? 0.4 : 0.15) ? 'cargo' : 'pax';
      if (a === b || dist(a, b) < 300 || dist(a, b) > maxR || S.offers.some(o => o.b === b) || S.jobs.some(o => o.b === b && o.a === a)) continue;
      const days = 8 + Math.floor(rng() * 13), day2 = kind === 'pax' ? market(a, b) * 0.55 : cargoDemand(S, a, b) * 1.2;
      const need = kind === 'pax' ? Math.max(300, Math.round(Math.min(day2, 420) * days * (0.35 + rng() * 0.35) / 50) * 50) : Math.max(40, Math.round(Math.min(day2, 90) * days * (0.35 + rng() * 0.3) / 10) * 10);
      const km = dist(a, b), pay = Math.round((kind === 'pax' ? need * fare(km, 0) * 0.5 : need * cargoRate(km) * 0.6) / 5e4 + 6) * 5e4;
      S.offers.push({ id: S.seq++, kind, a, b, need, done: 0, days, pay, who: pick(CLIENTS[kind]), until: S.t + 7 * DAY });
    }
  }
  function acceptJob(S, id) {
    const j = S.offers.find(x => x.id === id); if (!j) return fail('Das Angebot ist abgelaufen.'); if (S.jobs.length >= 3) return fail('Mehr als drei Aufträge gleichzeitig gehen nicht.');
    S.offers = S.offers.filter(x => x !== j); S.jobs.push({ ...j, until: S.t + j.days * DAY }); news(S, `Auftrag angenommen: ${jobText(j)}.`); return { ok: true };
  }
  function jobProgress(S, p, pax, tons) {
    for (const j of S.jobs) if ((p.from === j.a && p.to === j.b) || (p.from === j.b && p.to === j.a)) j.done += j.kind === 'pax' ? pax : tons;
    for (const j of S.jobs) if (j.done >= j.need) { book(S, 'bonus', j.pay); S.jobsDone++; S.rep = Math.min(100, S.rep + 1); news(S, `Auftrag erfüllt: ${jobText(j)}. Zahlung ${money(j.pay)}.`, 'goal'); }
    S.jobs = S.jobs.filter(j => j.done < j.need);
  }
  const partnerCost = r => Math.round(r.value * 0.015 / 1e5) * 1e5, takeCost = r => Math.round(r.value * 1.4 / 1e6) * 1e6;
  function partner(S, name) {
    const r = S.rivals.find(x => x.name === name); if (!r) return fail('Airline nicht gefunden.');
    if (S.partners.includes(name)) { S.partners = S.partners.filter(x => x !== name); news(S, `Partnerschaft mit ${name} beendet.`); return { ok: true }; }
    if (S.alliance) return fail('In einer Allianz gibt es keine einzelnen Partner mehr.'); if (S.partners.length >= 2) return fail('Mehr als zwei Partner gehen nicht.'); if (S.rep < 60) return fail('Dafür brauchst du einen Ruf von 60.');
    const c = partnerCost(r); if (S.cash < c) return fail(`Dafür fehlen ${money(c - S.cash)}.`);
    book(S, 'marketing', c); S.partners.push(name); news(S, `${name} ist jetzt dein Partner. Ihr verkauft gegenseitig Tickets.`, 'good'); return { ok: true };
  }
  function takeover(S, name) {
    const r = S.rivals.find(x => x.name === name); if (!r) return fail('Airline nicht gefunden.');
    const c = takeCost(r); if (S.cash < c) return fail(`Dafür fehlen ${money(c - S.cash)}.`);
    S.cash -= c; S.rivals = S.rivals.filter(x => x !== r); S.gone.push(name); S.partners = S.partners.filter(x => x !== name); S.taken++;
    S.stations[r.hub] = Math.max(2, stationLvl(S, r.hub)); S.slots[r.hub] = (S.slots[r.hub] || 0) + 20;
    for (const t of ['A20N', 'A20N', 'B38M', 'A21N', 'A339', 'B789', 'A359', 'B77W']) { const p = addPlane(S, t, { age: 4, cond: 80, wait: 60 }); p.at = p.from = p.to = r.hub; }
    news(S, `${name} gehört jetzt dir: 8 Flugzeuge und eine Station in ${ap(r.hub).city}.`, 'good'); return { ok: true };
  }
  // ---------- Beratung ----------
  // Beste Ziele ab einem Flughafen: je Ziel der Typ mit dem höchsten Tagesgewinn
  function suggest(S, from, n = 8, o = {}) {
    const out = [];
    for (const B of D.airports) {
      if (B.code === from || S.routes.some(r => [r.a, r.b].includes(from) && [r.a, r.b].includes(B.code))) continue;
      let best = null;
      for (const T of D.types) {
        if (T.load || canFly(T, from, B.code) || noSlot(S, T, from, B.code) || (o.idle && o.idle.type !== T.id)) continue;
        const e = estimate(S, from, B.code, T, { owned: !!o.idle && !o.idle.leased, seats: o.idle?.seats });
        if (!best || e.profit > best.e.profit) best = { T, e };
      }
      if (best) out.push({ to: B.code, type: best.T.id, profit: best.e.profit, load: best.e.load, km: dist(from, B.code), rivals: rivalCount(S, from, B.code, true) });
    }
    return out.sort((a, b) => b.profit - a.profit).slice(0, n);
  }
  // Freie Flugzeuge auf die Strecken setzen, auf denen sie am meisten verdienen; ab dem Standort, Leerflüge eingerechnet
  function autoAssign(S) {
    const moved = [];
    for (const p of S.fleet.filter(p => !p.route && p.phase !== 'order').sort((a, b) => ty(b).seats - ty(a).seats)) {
      let best = null;
      for (const r of S.routes) {
        const T = ty(p); if (canFly(T, r.a, r.b) || noSlot(S, T, r.a, r.b, p.id)) continue;
        const e = estimate(S, r.a, r.b, T, { route: r, owned: !p.leased, seats: p.seats }), ferry = Math.min(dist(p.at, r.a), dist(p.at, r.b)) * T.burn * fuelPrice(S) * (p.at === r.a || p.at === r.b ? 0 : 1);
        const v = e.profit * 7 - ferry; if (v > 0 && (!best || v > best.v)) best = { r, v };
      }
      if (best && assign(S, p.id, best.r.id).ok) moved.push([p, best.r]);
    }
    return moved;
  }
  // Hinweise auf Probleme und Chancen, wichtigste zuerst
  function advice(S) {
    const a = [], idle = S.fleet.filter(p => p.phase === 'idle');
    if (S.cash < 0) a.push({ kind: 'bad', text: `Konto im Minus, Insolvenz in ${30 - S.debtDays} Tagen`, view: 'finance' });
    if (idle.length) a.push({ kind: 'warn', text: `${idle.length} Flugzeug${idle.length > 1 ? 'e stehen' : ' steht'} ohne Einsatz herum: einsetzen oder verchartern`, view: 'fleet', act: 'auto' });
    const bad = S.routes.filter(r => r.hist.length >= 3 && r.hist.slice(-3).every(v => v < 0) && S.fleet.some(p => p.route === r.id));
    for (const r of bad.slice(0, 2)) a.push({ kind: 'warn', text: `${r.a} – ${r.b} verliert seit 3 Tagen Geld`, route: r.id });
    const empty = S.routes.filter(r => !S.fleet.some(p => p.route === r.id)); if (empty.length) a.push({ kind: 'warn', text: `${empty.length} Strecke${empty.length > 1 ? 'n' : ''} ohne Flugzeug`, route: empty[0].id });
    for (const r of S.routes) { const full = r.hist.length && r.seats && r.pax / r.seats > 0.93 && S.fleet.filter(p => p.route === r.id).length; if (full) { a.push({ kind: 'tip', text: `${r.a} – ${r.b} ist fast immer voll: Preise erhöhen oder Flugzeug dazu`, route: r.id }); break; } }
    const worn = S.fleet.filter(p => p.cond < S.check + 5 && p.phase !== 'shop'); if (worn.length) a.push({ kind: 'tip', text: `${worn.length} Flugzeug${worn.length > 1 ? 'e gehen' : ' geht'} bald in die Wartung`, view: 'fleet' });
    for (const j of S.jobs) if (j.until - S.t < 2 * DAY && j.done < j.need) a.push({ kind: 'warn', text: `Auftrag ${j.a} – ${j.b} läuft in ${Math.max(1, Math.round((j.until - S.t) / 60))} Stunden ab`, view: 'jobs' });
    if (S.cash > 3e7 && !S.lab && S.tech.length < D.projects.length) a.push({ kind: 'tip', text: 'Geld für ein Entwicklungsprojekt ist da', view: 'tech' });
    if (S.cash > 2e7 && S.routes.length < 12) { const best = suggest(S, S.hub, 1)[0]; if (best && best.profit > 3e4) a.push({ kind: 'tip', text: `Lohnendes Ziel ab ${S.hub}: ${ap(best.to).city}, etwa ${money(best.profit)} am Tag`, plan: [S.hub, best.to] }); }
    if (S.loan && S.cash > S.loan * 3) a.push({ kind: 'tip', text: 'Du könntest deinen Kredit tilgen', view: 'finance' });
    return a.slice(0, 5);
  }
  // Auslastung und Erweiterungsempfehlung für eine Strecke
  function routePlan(S, r) {
    const ps = S.fleet.filter(p => p.route === r.id), dem = demand(S, r.a, r.b, r.price), cap = [0, 0, 0], km = dist(r.a, r.b);
    let rot = 0; for (const p of ps) { const n = rotations(S, ty(p), r.a, r.b); rot += n; p.seats.forEach((s, c) => { cap[c] += s * n; }); }
    const demAll = dem[0] + dem[1] + dem[2], capAll = cap[0] + cap[1] + cap[2], ratio = capAll ? demAll / capAll : Infinity;
    const T = ps.length ? ty(ps[0]) : null, more = T ? Math.max(0, Math.floor((demAll * 0.95 - capAll) / (T.seats * rotations(S, T, r.a, r.b)))) : 0;
    const exp = T ? estimate(S, r.a, r.b, T, { route: r, owned: !ps[0].leased, seats: ps[0].seats }) : null;
    return { rot, dem: demAll, cap: capAll, ratio, more, next: exp, fare: [0, 1, 2].map(c => fare(km, c) * r.price[c]), cost: ps.length ? sum(flightCost(S, ty(ps[0]), r.a, r.b, capAll / Math.max(1, rot))) : 0 };
  }

  // ---------- Allianzen und Marktgeschehen ----------
  const allianceOf = n => D.alliances.find(a => a.name === n);
  const members = (S, n) => S.rivals.filter(r => r.alliance === n);
  const allianceFee = S => 15000 + 5000 * members(S, S.alliance).length;
  const joinCost = (S, n) => 4e6 + 2e6 * members(S, n).length;
  function joinAlliance(S, n) {
    const A = allianceOf(n); if (!A && !S.rivals.some(r => r.alliance === n)) return fail('Allianz nicht gefunden.');
    if (S.alliance) return fail('Verlass zuerst deine Allianz.'); if (S.rep < (A?.rep ?? 50)) return fail(`Dafür brauchst du einen Ruf von ${A?.rep ?? 50}.`);
    if (S.routes.length < 3) return fail('Dafür brauchst du mindestens drei Strecken.'); const c = joinCost(S, n); if (S.cash < c) return fail(`Dafür fehlen ${money(c - S.cash)}.`);
    S.cash -= c; S.today.admin += c; S.alliance = n; S.partners = []; news(S, `${S.name} ist jetzt Mitglied von ${n}.`, 'good'); return { ok: true };
  }
  function leaveAlliance(S) { if (!S.alliance) return fail('Du bist in keiner Allianz.'); news(S, `${S.name} verlässt ${S.alliance}.`); S.alliance = null; return { ok: true }; }
  function foundAlliance(S, n) {
    n = String(n || '').trim().slice(0, 24); if (!n) return fail('Die Allianz braucht einen Namen.'); if (S.alliance) return fail('Verlass zuerst deine Allianz.');
    if (allianceOf(n) || S.rivals.some(r => r.alliance === n)) return fail('Diesen Namen gibt es schon.'); if (S.rep < 70) return fail('Dafür brauchst du einen Ruf von 70.');
    if (S.cash < 25e6) return fail('Die Gründung kostet 25 Mio. $.'); S.cash -= 25e6; S.today.admin += 25e6; S.alliance = n; S.own = n; S.partners = []; news(S, `Allianz ${n} gegründet. Lade jetzt Airlines ein.`, 'good'); return { ok: true };
  }
  const inviteCost = r => Math.round(r.value * 0.004 / 1e5) * 1e5;
  function invite(S, name) { // nur in die eigene Allianz; unabhängige Airlines sagen eher zu
    const r = S.rivals.find(x => x.name === name); if (!r) return fail('Airline nicht gefunden.'); if (!S.alliance || S.own !== S.alliance) return fail('Einladen geht nur in eine selbst gegründete Allianz.');
    if (r.alliance === S.alliance) return fail('Schon Mitglied.'); const c = inviteCost(r); if (S.cash < c) return fail(`Dafür fehlen ${money(c - S.cash)}.`);
    book(S, 'marketing', c); const p = (r.alliance ? 0.25 : 0.6) + (worth(S) > r.value ? 0.3 : 0) + (S.rep - 60) / 200;
    if (rng() < p) { r.alliance = S.alliance; news(S, `${name} tritt ${S.alliance} bei.`, 'good'); return { ok: true, yes: true }; }
    news(S, `${name} lehnt die Einladung ab.`); return { ok: true, yes: false };
  }
  function rivalFate(S) { // Pleiten und Fusionen
    for (const r of S.rivals) if (r.value < 1.5e8 && rng() < 0.03) { S.rivals = S.rivals.filter(x => x !== r); S.gone.push(r.name); S.partners = S.partners.filter(x => x !== r.name); news(S, `${r.name} ist insolvent und stellt den Betrieb ein.`, 'bad'); return; }
    if (S.rivals.length > 6 && rng() < 0.0015) {
      const [a, b] = [...S.rivals].sort(() => rng() - 0.5).slice(0, 2); if (ally(S, a) !== ally(S, b)) return;
      a.value += b.value * 0.9; for (const q of b.routes) if (!a.routes.some(x => x.includes(q[0]) && x.includes(q[1]))) a.routes.push(q);
      S.rivals = S.rivals.filter(x => x !== b); S.gone.push(b.name); S.partners = S.partners.filter(x => x !== b.name); news(S, `${a.name} übernimmt ${b.name}.`, 'bad');
    }
  }
  const fleetGuess = r => Math.round(r.routes.length * 1.3 + r.value / 1.2e8);

  // ---------- Ziele ----------
  const GOALS = [
    { id: 'route1', text: 'Eröffne deine erste Strecke', cash: 250000, val: S => S.routes.length, max: 1 },
    { id: 'fly1', text: 'Führe deinen ersten Flug durch', cash: 250000, val: S => S.total.flights, max: 1 },
    { id: 'fleet3', text: 'Betreibe 3 Flugzeuge', cash: 1e6, val: S => S.fleet.length, max: 3 },
    { id: 'pax10', text: 'Befördere 10.000 Passagiere', cash: 1e6, val: S => S.total.pax, max: 1e4 },
    { id: 'route5', text: 'Betreibe 5 Strecken', cash: 1.5e6, val: S => S.routes.length, max: 5 },
    { id: 'long', text: 'Fliege eine Langstrecke über 6.000 km', cash: 2.5e6, val: S => S.routes.filter(r => r.flights && dist(r.a, r.b) > 6000).length, max: 1 },
    { id: 'day250', text: 'Verdiene 250.000 $ an einem Tag', cash: 2e6, val: S => Math.max(0, ...S.days.slice(-1).map(dayProfit)), max: 2.5e5 },
    { id: 'fleet10', text: 'Betreibe 10 Flugzeuge', cash: 4e6, val: S => S.fleet.length, max: 10 },
    { id: 'rep75', text: 'Erreiche einen Ruf von 75', cash: 3e6, val: S => S.rep, max: 75 },
    { id: 'cont', text: 'Fliege Ziele in 15 Ländern an', cash: 5e6, val: S => new Set(S.routes.flatMap(r => [ap(r.a).country, ap(r.b).country])).size, max: 15 },
    { id: 'pax1m', text: 'Befördere 1 Million Passagiere', cash: 1e7, val: S => S.total.pax, max: 1e6 },
    { id: 'jumbo', text: 'Nimm einen Jumbo in Betrieb', cash: 5e6, val: S => S.fleet.filter(p => ty(p).cat === 'Jumbo' && p.flights).length, max: 1 },
    { id: 'job1', text: 'Erfülle einen Auftrag', cash: 1e6, val: S => S.jobsDone, max: 1 },
    { id: 'freight', text: 'Befördere 5.000 Tonnen mit Frachtern', cash: 3e6, val: S => S.total.tons, max: 5000 },
    { id: 'tech5', text: 'Schließe 5 Entwicklungen ab', cash: 5e6, val: S => S.tech.length, max: 5 },
    { id: 'ally', text: 'Gewinne einen Partner', cash: 3e6, val: S => S.partners.length, max: 1 },
    { id: 'fleet50', text: 'Betreibe 50 Flugzeuge', cash: 2e7, val: S => S.fleet.length, max: 50 },
    { id: 'take', text: 'Übernimm eine andere Airline', cash: 2.5e7, val: S => S.taken, max: 1 },
    { id: 'ally2', text: 'Tritt einer Allianz bei oder gründe eine', cash: 4e6, val: S => S.alliance ? 1 : 0, max: 1 },
    { id: 'year', text: 'Werde Airline des Jahres', cash: 1e7, val: S => S.awards, max: 1 },
    { id: 'first', text: 'Werde die wertvollste Airline der Welt', cash: 2.5e7, val: S => S.rivals.every(r => r.value < worth(S)) ? 1 : 0, max: 1 },
  ];
  function checkGoals(S) {
    for (const g of GOALS) if (!S.goals.includes(g.id) && g.val(S) >= g.max) { S.goals.push(g.id); book(S, 'bonus', g.cash); news(S, `Ziel erreicht: ${g.text}. Prämie ${money(g.cash)}.`, 'goal'); }
  }

  // ---------- Ablauf ----------
  function accrue(S, r) {
    const dt = (S.t - r.last) / DAY; if (dt <= 0) return; r.last = S.t;
    const d = demand(S, r.a, r.b, r.price), wf = weekday(S.t).f;
    [[r.a, r.b], [r.b, r.a]].forEach(([x, y], i) => { const t = cargoDemand(S, x, y); r.cw[i] = Math.min(t * 1.5, r.cw[i] + t * dt); });
    for (const w of r.wait) for (let c = 0; c < 3; c++) w[c] = Math.min(d[c] * wf[c] * 1.1, w[c] + d[c] * wf[c] * dt);
  }
  function depart(S, p) {
    const T = ty(p), r = S.routes.find(x => x.id === p.route);
    if (!r) { p.route = null; p.phase = 'idle'; return; }
    if (p.pend || p.cond < S.check) { enterShop(S, p, p.t1); return; }
    const ferry = p.at !== r.a && p.at !== r.b;
    const to = ferry ? (dist(p.at, r.a) < dist(p.at, r.b) ? r.a : r.b) : p.at === r.a ? r.b : r.a;
    if (!p.held) { // einmalige Verspätungsprüfung vor dem Start
      const A = ap(p.at), wx = weatherAt(S, A.lat, A.lon) || weatherAt(S, ap(to).lat, ap(to).lon);
      let dl = 0; p.why = '';
      if (wx) { dl += (20 + rng() * 80) * (has(S, 'allwx') ? 0.5 : 1); p.why = WX[wx.kind]; }
      if (S.events.some(e => e.kind === 'strike' && e.ap === p.at)) { dl += 90 + rng() * 150; p.why = 'Streik'; }
      if (rng() < ((100 - p.cond) / 900 + p.age / 900) * (has(S, 'predict') ? 0.5 : 1)) { dl += 40 + rng() * 160; p.why = 'Technik'; }
      if (rng() < (60 - S.morale) / 400) { dl += 20 + rng() * 60; p.why = 'Crew fehlt'; }
      p.held = true; p.delay = Math.round(dl);
      if (dl) { p.t1 += dl; return; }
    }
    p.held = false; p.from = p.at; p.to = to; p.phase = 'fly'; p.ferry = ferry;
    accrue(S, r);
    const w = r.wait[p.at === r.a ? 0 : 1], km = dist(p.from, to);
    p.pax = ferry ? [0, 0, 0] : p.seats.map((s, c) => { const n = Math.floor(Math.min(s, w[c] * (0.9 + rng() * 0.1))); w[c] -= n; return n; });
    const pax = p.pax[0] + p.pax[1] + p.pax[2];
    const cost = flightCost(S, T, p.from, to, pax, 1 + p.age * 0.04);
    const dir = p.from === r.a ? 0 : 1, tons = ferry || !T.load ? 0 : Math.min(T.load, r.cw[dir]); r.cw[dir] -= tons; p.tons = tons;
    const tick = p.pax.reduce((s, n, c) => s + n * fare(km, c) * r.price[c], 0) * yieldF(S), cargo = ferry ? 0 : T.load ? tons * cargoRate(km) : cargoRev(S, T, km) * (0.8 + rng() * 0.4);
    for (const k in cost) book(S, k, cost[k]);
    book(S, 'tickets', tick); book(S, 'cargo', cargo);
    p.last = tick + cargo - sum(cost); p.earned += p.last;
    r.pax += pax; r.seats += p.seats[0] + p.seats[1] + p.seats[2]; r.rev += tick + cargo; r.cost += sum(cost); r.flights++; r.day += p.last;
    if (ferry) { r.flights--; r.seats -= p.seats[0] + p.seats[1] + p.seats[2]; }
    p.t0 = p.t1; p.t1 = p.t0 + blockTime(T, p.from, to);
    S.today.pax += pax; S.today.flights++; S.today.tons += tons; S.total.tons += tons; r.tons = (r.tons || 0) + tons; r.cap = (r.cap || 0) + (ferry ? 0 : T.load || 0);
    if (!ferry) jobProgress(S, p, pax, tons);
    S.total.co2 += T.burn * km * 3.16 / 1000 * (1 - 0.8 * S.saf);
    if (p.delay < 15) S.total.ontime++;
    if (p.delay < 15) S.today.ontime++;
    S.total.pax += pax; S.total.flights++; S.total.km += km;
  }
  function advance(S, p) {
    for (let guard = 0; guard < 40 && p.phase !== 'idle' && p.t1 <= S.t; guard++) {
      if (p.phase === 'order') { p.phase = p.route ? 'turn' : 'idle'; p.t0 = p.t1; p.t1 += 30; news(S, `${ty(p).name} ${p.reg} ist in ${p.at} eingetroffen.`, 'good'); }
      else if (p.phase === 'fly') {
        const h = (p.t1 - p.t0) / 60; p.hours += h; p.flights++; p.at = p.to; p.cond = Math.max(5, p.cond - (h * 0.075 + 0.09) * (has(S, 'predict') ? 0.7 : 1)); p.pax = [0, 0, 0]; p.tons = 0; p.delay = 0;
        if (p.pend) enterShop(S, p, p.t1);
        else if (!p.route) p.phase = 'idle';
        else { p.phase = 'turn'; p.t0 = p.t1; p.t1 += turnTime(S, ty(p), p.at); }
      }
      else if (p.phase === 'shop') { p.cond = Math.max(p.cond, 100 - p.age * 0.6); if (p.pend) { p.seats = p.pend; p.pend = null; } p.phase = p.route ? 'turn' : 'idle'; p.t0 = p.t1; p.t1 += 30; }
      else if (p.phase === 'charter') { p.phase = p.route ? 'turn' : 'idle'; p.t0 = p.t1; p.t1 += 30; news(S, `${p.reg} ist aus dem Charter zurück.`); }
      else if (p.phase === 'turn') depart(S, p);
    }
  }
  function endOfDay(S) {
    if (S.today.flights) S.punct = S.punct * 0.9 + S.today.ontime / S.today.flights * 0.1;
    for (const p of S.fleet) { if (p.leased && p.phase !== 'order') book(S, 'lease', leaseDay(ty(p))); if (p.phase === 'charter') book(S, 'charter', charterRate(ty(p))); p.age += 1 / 365; }
    if (S.shares) book(S, 'dividend', Math.max(0, dayProfit(S.today)) * S.shares);
    book(S, 'admin', 2500 + S.fleet.length * (900 + S.fleet.length * 45) + typeCost(S) + Object.values(S.stations).reduce((s, l) => s + [0, 900, 4500, 16000][l], 0));
    book(S, 'interest', S.loan * 0.07 / 365);
    for (const r of S.routes) { r.hist.push(Math.round(r.day)); if (r.hist.length > 30) r.hist.shift(); r.day = 0; }
    checkGoals(S);
    S.days.push({ ...S.today, t: S.t, cash: S.cash, fp: S.fuel }); if (S.days.length > 365) S.days.shift(); S.today = blank();
    const target = clamp(22 + S.service * 11 + S.punct * 28 + S.saf * 24 + (S.campaign > S.t ? 5 : 0) + Math.max(...Object.values(S.stations)) * 3
      - (S.fleet.length ? S.fleet.reduce((s, p) => s + p.age, 0) / S.fleet.length * 0.8 : 0), 5, 100);
    S.rep += (target + (S.morale - 70) * 0.12 - S.rep) * 0.03;
    S.morale += (clamp(70 + (S.wage - 1) * 170 + (has(S, 'train') ? 8 : 0), 0, 100) - S.morale) * 0.06;
    if (S.fleet.length > 2 && S.morale < 45 && rng() < 0.06) { S.events.push({ kind: 'strike', ap: S.hub, until: S.t + DAY, name: 'Streik deiner Crews' }); S.morale += 12; news(S, 'Deine Crews streiken einen Tag lang. Höhere Löhne heben die Stimmung.', 'bad'); }
    if (S.lab && S.lab.until <= S.t) { S.tech.push(S.lab.id); news(S, `Projekt fertig: ${D.projects.find(x => x.id === S.lab.id).name}.`, 'good'); S.lab = null; }
    if (S.hedge && S.hedge.until <= S.t) { S.hedge = null; news(S, 'Dein Festpreis für Kerosin ist ausgelaufen.'); }
    if (has(S, 'yield')) for (const r of S.routes) if (r.auto !== false) r.price = bestPrice(S, r);
    for (const j of S.jobs) if (j.until <= S.t) { S.rep = Math.max(0, S.rep - 2); news(S, `Auftrag geplatzt: ${jobText(j)}. Dein Ruf leidet.`, 'bad'); }
    S.jobs = S.jobs.filter(j => j.until > S.t); S.offers = S.offers.filter(j => j.until > S.t);
    S.fuel = clamp(S.fuel + (0.78 - S.fuel) * 0.03 + (rng() - 0.5) * 0.03, 0.45, 1.6);
    S.events = S.events.filter(e => e.until > S.t);
    if (rng() < 0.13) randomEvent(S);
    if (!S.decision && S.routes.length && rng() < 0.04) { const d = pick(DECISIONS.filter(x => x.id !== S.lastDecision)); S.decision = { id: d.id, text: d.text(S), a: d.a[0], b: d.b[0] }; S.lastDecision = d.id; }
    if (S.t % DAY === 0 && date(S.t).getUTCMonth() === 0 && date(S.t).getUTCDate() === 1) { // Airline des Jahres
      const top = [{ name: S.name, value: worth(S), me: 1 }, ...S.rivals].sort((a, b) => b.value - a.value)[0];
      if (top.me) { S.awards++; book(S, 'bonus', 5e6); S.rep = Math.min(100, S.rep + 5); news(S, 'Airline des Jahres! Prämie 5 Mio. $ und Ruf +5.', 'goal'); } else news(S, `${top.name} ist Airline des Jahres.`);
    }
    for (const r of S.rivals) {
      const shared = r.routes.filter(q => S.routes.some(x => q.includes(x.a) && q.includes(x.b))).length, grow = { Billig: 0.03, Regional: 0.02, Premium: 0.02, Langstrecke: 0.025 }[r.style] || 0.02;
      r.value *= 1 + (rng() - 0.38) * 0.006 - (ally(S, r) ? 0 : shared * 0.0004) + (r.alliance ? 0.0002 : 0);
      if (rng() < grow - 0.02) growRival(S, r);
      if (S.routes.length > 4 && !ally(S, r) && rng() < 0.006 && r.routes.length < 40) { // Angriff auf eine lukrative Strecke
        const q = pick(S.routes);
        if (!r.routes.some(x => x.includes(q.a) && x.includes(q.b))) { r.routes.push([q.a, q.b]); r.value += 6e6; news(S, `${r.name} fliegt jetzt auch ${q.a} – ${q.b} und greift dich an.`, 'bad'); }
      }
      if (rng() < 0.02) { const x = growRival(S, r); if (x) { r.value += 6e6; if (!ally(S, r) && S.routes.some(q => [q.a, q.b].includes(x[0]) && [q.a, q.b].includes(x[1]))) news(S, `${r.name} fliegt jetzt auch ${x[0]} – ${x[1]} und greift dich an.`, 'bad'); } }
    }
    rivalFate(S);
    if (S.alliance) book(S, 'admin', allianceFee(S));
    if (date(S.t).getUTCDay() === 1) { refreshUsed(S); refreshOffers(S); }
    S.debtDays = S.cash < 0 ? S.debtDays + 1 : 0;
    if (S.debtDays === 1) news(S, 'Konto im Minus! Nach 30 Tagen im Minus ist die Airline insolvent.', 'bad');
    if (S.debtDays > 30) S.over = true;
  }
  function step(S, minutes) {
    while (minutes > 0 && !S.over) {
      const toDay = DAY - S.t % DAY, dt = Math.min(minutes, 5, toDay); minutes -= dt;
      S.t += dt;
      for (const w of S.weather) { w.lon += w.v * dt / DAY; if (w.lon > 180) w.lon -= 360; if (w.lon < -180) w.lon += 360; }
      if (S.weather.some(w => w.t1 < S.t)) { S.weather = S.weather.filter(w => w.t1 >= S.t); while (S.weather.length < 9) spawnWeather(S); }
      for (const p of S.fleet) advance(S, p);
      if (dt === toDay) endOfDay(S);
      else if (Math.floor(S.t / 60) !== Math.floor((S.t - dt) / 60)) checkGoals(S);
    }
  }

  // ---------- Anzeigehilfen ----------
  function progress(S, p) { return p.phase === 'fly' ? clamp((S.t - p.t0) / (p.t1 - p.t0), 0, 1) : 0; }
  function altitude(f, km) { // Anteil der Reiseflughöhe 0–1
    const c = clamp(260 / km, 0.08, 0.38); return clamp(Math.min(f, 1 - f) / c, 0, 1);
  }
  function money(v) {
    const a = Math.abs(v), s = v < 0 ? '−' : '', f = (x, d) => x.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
    return s + (a >= 1e9 ? f(a / 1e9, 2) + ' Mrd. $' : a >= 1e6 ? f(a / 1e6, a >= 1e8 ? 0 : 1) + ' Mio. $' : a >= 1e4 ? f(a / 1e3, 0) + ' Tsd. $' : f(a, 0) + ' $');
  }
  function load(json) { // geprüftes Laden mit Ergänzung alter Spielstände; wirft bei unbrauchbaren Daten
    const bad = () => { throw Error('Ungültiger Spielstand'); };
    const S = JSON.parse(typeof json === 'string' ? json : JSON.stringify(json), (k, v) => { if (typeof v === 'string' && k !== 'name' && k !== 'text' && /[<>"&]/.test(v)) bad(); return v; });
    const num = (...v) => v.every(Number.isFinite), arr = (...v) => v.every(Array.isArray);
    if (!S || S.v !== 1 || !arr(S.fleet, S.routes, S.rivals, S.events, S.weather, S.news, S.days, S.goals, S.used) || !num(S.cash, S.t, S.seq, S.loan, S.rep, S.fuel) || !ap(S.hub) || !/^#[0-9a-f]{6}$/i.test(S.color) || !S.mode || !S.today || !S.total || !S.stations) bad();
    if (S.fleet.some(p => !ty(p) || !ap(p.at) || !ap(p.from) || !ap(p.to) || !num(p.id, p.t0, p.t1, p.cond, p.age) || !arr(p.seats, p.pax))) bad();
    if (S.routes.some(r => !ap(r.a) || !ap(r.b) || !num(r.id) || !arr(r.price, r.wait, r.hist)) || S.rivals.some(r => !/^#[0-9a-f]{6}$/i.test(r.color) || !r.routes.every(q => ap(q[0]) && ap(q[1])))) bad();
    for (const [k, v] of Object.entries(extra())) S[k] ??= v;
    S.total.tons ??= 0; for (const d of [S.today, ...S.days]) for (const [k, v] of Object.entries(blank())) d[k] ??= v;
    for (const r of S.routes) r.cw ??= [0, 0];
    const seen = new Set(); for (const p of S.fleet) { while (seen.has(p.reg)) p.reg = p.reg.slice(0, 5) + String.fromCharCode(65 + (p.reg.charCodeAt(5) - 64) % 26); seen.add(p.reg); }
    for (const d of D.rivals) { // Airlines nachrüsten, die der Spielstand noch nicht kennt
      const r = S.rivals.find(x => x.name === d.name); if (r) { r.alliance ??= d.alliance; r.style ??= d.style; continue; }
      if (S.gone.includes(d.name)) continue; const n = { name: d.name, color: d.color, hub: d.hub, routes: [], value: d.start * 60e6, alliance: d.alliance, style: d.style }; S.rivals.push(n); for (let k = 0; k < d.start; k++) growRival(S, n);
    }
    if (!S.offers.length) refreshOffers(S);
    return S;
  }
  return {
    DAY, MODES, GOALS, WX, INCOME, COSTS, setRng: f => { rng = f; }, clamp, date, ap, ty, dist, greatCircle, sun, sunAlt, fare, market, demand, transfers, weekday, rivalCount, rivalsOn, pressure, fleetTypes, typeCost, wind, blockTime, turnTime, leaseDay, defaultSeats, makeSeats, canFly, estimate,
    create, acquire, buyUsed, sell, assign, refit, refitCost, service, openRoute, closeRoute, routeCost, upgradeStation, campaign, campaignCost, borrow, creditLimit, worth, valueOf, weatherAt, step, dayProfit, progress, altitude, money, load, network, stationLvl, fuelPrice, cargoDemand, cargoRate, slotCap, slotsUsed, slotPrice, buySlots, noSlot, bestPrice, has, research, hedge, hedgePrice, jobText, acceptJob, partner, partnerCost, takeover, takeCost, ally, allianceOf, members, allianceFee, joinCost, joinAlliance, leaveAlliance, foundAlliance, invite, inviteCost, fleetGuess, suggest, autoAssign, advice, routePlan, charter, charterRate, trade, sharePrice, setHub, decide, DECISIONS,
  };
})();
if (typeof module !== 'undefined') module.exports = Sim;

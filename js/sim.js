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
  const fare = (km, cls) => (38 + 0.056 * km) * [1, 2.9, 5.2][cls];
  function market(a, b) { // Passagiere pro Tag und Richtung, alle Airlines
    const d = dist(a, b), A = ap(a), B = ap(b);
    let f = d < 700 ? 0.25 + 0.75 * clamp((d - 100) / 600, 0, 1) : d < 2200 ? 1 : Math.max(0.24, 1 - (d - 2200) / 11500);
    if (A.country === B.country && d > 400) f *= 1.15;
    return 9 * A.size * B.size * f;
  }
  const split = km => km < 1500 ? [0.9, 0.1, 0] : km < 4500 ? [0.86, 0.125, 0.015] : [0.8, 0.165, 0.035];
  const rivalCount = (S, a, b) => S.rivals.reduce((n, r) => n + r.routes.some(([x, y]) => (x === a && y === b) || (x === b && y === a)), 0);
  const stationLvl = (S, c) => S.stations[c] || 0;
  const network = (S, c) => S.routes.reduce((n, r) => n + (r.a === c || r.b === c), 0);
  function season(t, a) { // Ferienziele im Sommer, Fernziele im Winter
    const m = date(t).getUTCMonth(), north = ap(a).lat > 34;
    return north ? 1 + 0.12 * Math.cos((m - 6.5) / 6 * Math.PI) : 1 - 0.1 * Math.cos((m - 6.5) / 6 * Math.PI);
  }
  function demand(S, a, b, price = [1, 1, 1]) { // erwartete Passagiere/Tag je Klasse, eine Richtung
    const km = dist(a, b), M = market(a, b), sp = split(km);
    const comp = 0.35 + 0.55 * rivalCount(S, a, b);
    const hub = 1 + 0.035 * Math.min(12, network(S, a) - 1 + network(S, b) - 1 < 0 ? 0 : network(S, a) + network(S, b) - 2);
    const st = 1 + 0.07 * (stationLvl(S, a) + stationLvl(S, b));
    let ev = 1;
    for (const e of S.events) if (e.kind === 'boom' && (e.ap === a || e.ap === b)) ev *= e.f;
    const camp = S.campaign > S.t ? 1.18 : 1;
    const q = (0.45 + S.rep / 90) * (0.88 + 0.08 * S.service);
    return [0, 1, 2].map(c => {
      const p = price[c], att = q * p ** -[2.2, 1.3, 1][c];
      return M * sp[c] * (att / (att + comp)) * p ** -[1.1, 0.7, 0.5][c] * hub * st * ev * camp * (season(S.t, a) + season(S.t, b)) / 2 * S.mode.demand;
    });
  }

  // ---------- Flugkosten ----------
  function wind(a, b) { // Jetstream: ostwärts schneller
    const A = ap(a), B = ap(b), mid = greatCircle(a, b, 0.5);
    let dl = B.lon - A.lon; if (dl > 180) dl -= 360; if (dl < -180) dl += 360;
    const jet = Math.max(0, 1 - Math.abs(Math.abs(mid.lat) - 45) / 25);
    return 1 + 0.09 * jet * clamp(dl / 60, -1, 1);
  }
  const blockTime = (T, a, b) => 22 + dist(a, b) / (T.speed * wind(a, b)) * 60;
  const turnTime = (S, T, c) => T.turn * (1 - 0.08 * stationLvl(S, c));
  const fuelPrice = S => S.fuel * (1 + 1.6 * S.saf);
  function flightCost(S, T, a, b, pax, wear = 1) {
    const km = dist(a, b), h = blockTime(T, a, b) / 60, w = wind(a, b);
    return {
      fuel: (T.burn * km / w * (0.86 + 0.14 * pax / T.seats) + T.seats * 2.6) * fuelPrice(S),
      crew: h * (300 + T.seats * 4.6),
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
  const makeSeats = (T, biz, first) => [Math.max(0, Math.floor(T.seats - biz * D.cost.bizUnits - first * D.cost.firstUnits)), biz, first];
  function canFly(T, a, b) {
    if (dist(a, b) > T.range) return 'Reichweite reicht nicht';
    if (ap(a).rwy < T.rwy) return `Landebahn ${a} zu kurz`;
    if (ap(b).rwy < T.rwy) return `Landebahn ${b} zu kurz`;
    return '';
  }
  // Tagesprognose für n Flugzeuge eines Typs auf einer Strecke
  function estimate(S, a, b, T, o = {}) {
    const price = o.price || [1, 1, 1], seats = o.seats || defaultSeats(T, dist(a, b)), n = o.n || 1;
    const cyc = blockTime(T, a, b) + blockTime(T, b, a) + turnTime(S, T, a) + turnTime(S, T, b);
    const rot = DAY / cyc * n * 0.96, dem = demand(S, a, b, price), km = dist(a, b);
    let rev = 0, pax = 0;
    for (let c = 0; c < 3; c++) { const p = Math.min(dem[c], seats[c] * rot); pax += p; rev += 2 * p * fare(km, c) * price[c]; }
    const per = pax / rot;
    const cost = rot * (sum(flightCost(S, T, a, b, per)) + sum(flightCost(S, T, b, a, per)));
    const cargo = rot * 2 * cargoRev(T, km);
    const lease = o.owned ? 0 : leaseDay(T) * n;
    return { rot, pax: pax * 2, load: per / Math.max(1, seats[0] + seats[1] + seats[2]), rev: rev + cargo, cost: cost + lease, profit: rev + cargo - cost - lease, dem };
  }
  const cargoRev = (T, km) => T.seats * (0.9 + km * 0.0021) * (T.seats > 300 ? 1.5 : 0.7);

  // ---------- Spielstand ----------
  const MODES = {
    leicht: { name: 'Leicht', cash: 60e6, demand: 1.2 },
    normal: { name: 'Normal', cash: 30e6, demand: 1 },
    schwer: { name: 'Schwer', cash: 14e6, demand: 0.85 },
  };
  function create({ name = 'Meine Airline', hub = 'FRA', color = '#e4002b', mode = 'normal' } = {}) {
    const S = {
      v: 1, name, hub, color, mode: MODES[mode], t: DAY * 90 + 6 * 60, seq: 1, cash: MODES[mode].cash, loan: 0, rep: 50, service: 2, saf: 0, check: 55,
      campaign: 0, fuel: 0.78, stations: { [hub]: 1 }, routes: [], fleet: [], events: [], weather: [], news: [], days: [], today: blank(), goals: [],
      total: { pax: 0, flights: 0, km: 0, co2: 0, ontime: 0 }, rivals: [], used: [], debtDays: 0, over: false,
    };
    S.rivals = D.rivals.map(r => ({ name: r.name, color: r.color, hub: r.hub, routes: [], value: r.start * 60e6 }));
    S.rivals.forEach((r, i) => { for (let k = 0; k < D.rivals[i].start; k++) growRival(S, r); });
    for (let i = 0; i < 9; i++) spawnWeather(S, true);
    refreshUsed(S);
    const p = addPlane(S, 'A20N', { leased: true, age: 2 });
    p.phase = 'idle'; p.at = hub;
    news(S, `${name} startet den Betrieb in ${ap(hub).city}. Ein geleaster A320neo steht bereit.`, 'good');
    return S;
  }
  const blank = () => ({ tickets: 0, cargo: 0, bonus: 0, fuel: 0, crew: 0, fees: 0, maint: 0, service: 0, lease: 0, admin: 0, interest: 0, marketing: 0, pax: 0, flights: 0, ontime: 0 });
  const INCOME = ['tickets', 'cargo', 'bonus'], COSTS = ['fuel', 'crew', 'fees', 'maint', 'service', 'lease', 'admin', 'interest', 'marketing'];
  const dayProfit = d => INCOME.reduce((s, k) => s + d[k], 0) - COSTS.reduce((s, k) => s + d[k], 0);
  function book(S, k, v) { S.today[k] += v; S.cash += INCOME.includes(k) ? v : -v; }
  function news(S, text, tone = '') { S.news.unshift({ t: S.t, text, tone }); if (S.news.length > 60) S.news.pop(); }

  // ---------- Flotte ----------
  function addPlane(S, type, o = {}) {
    const id = S.seq++, T = D.byType[type];
    const L = n => String.fromCharCode(65 + n % 26);
    const p = {
      id, type, reg: 'SK-' + L(id * 7 + 3) + L(id * 11 + 5) + L(id), leased: !!o.leased, age: o.age || 0, cond: o.cond || 100, seats: o.seats || defaultSeats(T, o.km),
      route: o.route || null, phase: 'order', at: S.hub, from: S.hub, to: S.hub, t0: S.t, t1: S.t + (o.wait ?? 720), pax: [0, 0, 0], delay: 0, hours: 0, flights: 0, earned: 0, last: 0, pend: null,
    };
    S.fleet.push(p); return p;
  }
  const valueOf = p => p.leased ? 0 : ty(p).price * 1e6 * 0.88 * 0.94 ** p.age * (0.7 + 0.3 * p.cond / 100);
  function acquire(S, type, how, o = {}) {
    const T = D.byType[type], pr = how === 'lease' ? leaseDay(T) * 30 : T.price * 1e6;
    if (S.cash < pr) return fail(`Dafür fehlen ${money(pr - S.cash)}.`);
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
    const v = valueOf(p); S.cash += v; S.fleet = S.fleet.filter(x => x !== p);
    news(S, p.leased ? `${p.reg} an den Leasinggeber zurückgegeben.` : `${p.reg} für ${money(v)} verkauft.`);
    return { ok: true };
  }
  function assign(S, id, routeId) {
    const p = S.fleet.find(x => x.id === id); if (!p) return fail('Flugzeug nicht gefunden.');
    if (routeId) {
      const r = S.routes.find(x => x.id === routeId); if (!r) return fail('Strecke nicht gefunden.');
      const why = canFly(ty(p), r.a, r.b); if (why) return fail(why + '.');
    }
    p.route = routeId || null;
    if (p.phase === 'idle' && p.route) { p.phase = 'turn'; p.t0 = S.t; p.t1 = S.t + 15; }
    else if (p.phase === 'turn' && !p.route) p.phase = 'idle';
    return { ok: true };
  }
  function refit(S, id, biz, first) {
    const p = S.fleet.find(x => x.id === id), T = ty(p), s = makeSeats(T, biz, first);
    const c = refitCost(p, s); if (S.cash < c) return fail('Nicht genug Geld für den Umbau.');
    if (p.phase === 'order') { p.seats = s; return { ok: true }; }
    S.cash -= c; S.today.maint += c; p.pend = s;
    if (p.phase === 'idle' || p.phase === 'turn') enterShop(S, p, S.t);
    return { ok: true };
  }
  const refitCost = (p, s) => 6000 * Math.abs(s[0] - p.seats[0]) * 0.2 + 22000 * Math.abs(s[1] - p.seats[1]) + 60000 * Math.abs(s[2] - p.seats[2]);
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
    const r = { id: S.seq++, a, b, price: [1, 1, 1], wait: [[0, 0, 0], [0, 0, 0]], last: S.t, pax: 0, seats: 0, rev: 0, cost: 0, flights: 0, hist: [], day: 0 };
    const d = demand(S, a, b); r.wait = [d.map(x => x * 0.3), d.map(x => x * 0.3)];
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
  const worth = S => S.cash - S.loan + S.fleet.reduce((s, p) => s + valueOf(p), 0) + S.routes.length * 4e5;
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
    { id: 'first', text: 'Werde die wertvollste Airline der Welt', cash: 2.5e7, val: S => S.rivals.filter(r => r.value < worth(S)).length, max: 5 },
  ];
  function checkGoals(S) {
    for (const g of GOALS) if (!S.goals.includes(g.id) && g.val(S) >= g.max) { S.goals.push(g.id); book(S, 'bonus', g.cash); news(S, `Ziel erreicht: ${g.text}. Prämie ${money(g.cash)}.`, 'goal'); }
  }

  // ---------- Ablauf ----------
  function accrue(S, r) {
    const dt = (S.t - r.last) / DAY; if (dt <= 0) return; r.last = S.t;
    const d = demand(S, r.a, r.b, r.price);
    for (const w of r.wait) for (let c = 0; c < 3; c++) w[c] = Math.min(d[c] * 1.1, w[c] + d[c] * dt);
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
      if (wx) { dl += (20 + rng() * 80); p.why = WX[wx.kind]; }
      if (S.events.some(e => e.kind === 'strike' && e.ap === p.at)) { dl += 90 + rng() * 150; p.why = 'Streik'; }
      if (rng() < (100 - p.cond) / 900 + p.age / 900) { dl += 40 + rng() * 160; p.why = 'Technik'; }
      p.held = true; p.delay = Math.round(dl);
      if (dl) { p.t1 += dl; return; }
    }
    p.held = false; p.from = p.at; p.to = to; p.phase = 'fly'; p.ferry = ferry;
    accrue(S, r);
    const w = r.wait[p.at === r.a ? 0 : 1], km = dist(p.from, to);
    p.pax = ferry ? [0, 0, 0] : p.seats.map((s, c) => { const n = Math.floor(Math.min(s, w[c] * (0.9 + rng() * 0.1))); w[c] -= n; return n; });
    const pax = p.pax[0] + p.pax[1] + p.pax[2];
    const cost = flightCost(S, T, p.from, to, pax, 1 + p.age * 0.04);
    const tick = p.pax.reduce((s, n, c) => s + n * fare(km, c) * r.price[c], 0), cargo = ferry ? 0 : cargoRev(T, km) * (0.8 + rng() * 0.4);
    for (const k in cost) book(S, k, cost[k]);
    book(S, 'tickets', tick); book(S, 'cargo', cargo);
    p.last = tick + cargo - sum(cost); p.earned += p.last;
    r.pax += pax; r.seats += p.seats[0] + p.seats[1] + p.seats[2]; r.rev += tick + cargo; r.cost += sum(cost); r.flights++; r.day += p.last;
    if (ferry) { r.flights--; r.seats -= p.seats[0] + p.seats[1] + p.seats[2]; }
    p.t0 = p.t1; p.t1 = p.t0 + blockTime(T, p.from, to);
    S.today.pax += pax; S.today.flights++;
    S.total.co2 += T.burn * km * 3.16 / 1000 * (1 - 0.8 * S.saf);
    if (p.delay < 15) S.total.ontime++;
    if (p.delay < 15) S.today.ontime++;
    S.total.pax += pax; S.total.flights++; S.total.km += km;
  }
  function advance(S, p) {
    for (let guard = 0; guard < 40 && p.phase !== 'idle' && p.t1 <= S.t; guard++) {
      if (p.phase === 'order') { p.phase = p.route ? 'turn' : 'idle'; p.t0 = p.t1; p.t1 += 30; news(S, `${ty(p).name} ${p.reg} ist in ${p.at} eingetroffen.`, 'good'); }
      else if (p.phase === 'fly') {
        const h = (p.t1 - p.t0) / 60; p.hours += h; p.flights++; p.at = p.to; p.cond = Math.max(5, p.cond - h * 0.075 - 0.09); p.pax = [0, 0, 0]; p.delay = 0;
        if (p.pend) enterShop(S, p, p.t1);
        else if (!p.route) p.phase = 'idle';
        else { p.phase = 'turn'; p.t0 = p.t1; p.t1 += turnTime(S, ty(p), p.at); }
      }
      else if (p.phase === 'shop') { p.cond = Math.max(p.cond, 100 - p.age * 0.6); if (p.pend) { p.seats = p.pend; p.pend = null; } p.phase = p.route ? 'turn' : 'idle'; p.t0 = p.t1; p.t1 += 30; }
      else if (p.phase === 'turn') depart(S, p);
    }
  }
  function endOfDay(S) {
    if (S.today.flights) S.punct = (S.punct ?? 0.85) * 0.9 + S.today.ontime / S.today.flights * 0.1;
    for (const p of S.fleet) { if (p.leased && p.phase !== 'order') book(S, 'lease', leaseDay(ty(p))); p.age += 1 / 365; }
    book(S, 'admin', 2500 + S.fleet.length * (900 + S.fleet.length * 45) + Object.values(S.stations).reduce((s, l) => s + [0, 900, 4500, 16000][l], 0));
    book(S, 'interest', S.loan * 0.07 / 365);
    for (const r of S.routes) { r.hist.push(Math.round(r.day)); if (r.hist.length > 30) r.hist.shift(); r.day = 0; }
    checkGoals(S);
    S.days.push({ ...S.today, t: S.t, cash: S.cash }); if (S.days.length > 365) S.days.shift(); S.today = blank();
    const target = clamp(22 + S.service * 11 + (S.punct ?? 0.85) * 28 + S.saf * 24 + (S.campaign > S.t ? 5 : 0) + Math.max(...Object.values(S.stations)) * 3
      - (S.fleet.length ? S.fleet.reduce((s, p) => s + p.age, 0) / S.fleet.length * 0.8 : 0), 5, 100);
    S.rep += (target - S.rep) * 0.03;
    S.fuel = clamp(S.fuel + (0.78 - S.fuel) * 0.03 + (rng() - 0.5) * 0.03, 0.45, 1.6);
    S.events = S.events.filter(e => e.until > S.t);
    if (rng() < 0.13) randomEvent(S);
    for (const r of S.rivals) {
      r.value *= 1 + (rng() - 0.38) * 0.006;
      if (S.routes.length > 4 && rng() < 0.006 && r.routes.length < 40) { // Angriff auf eine lukrative Strecke
        const q = pick(S.routes);
        if (!r.routes.some(x => x.includes(q.a) && x.includes(q.b))) { r.routes.push([q.a, q.b]); r.value += 6e6; news(S, `${r.name} fliegt jetzt auch ${q.a} – ${q.b} und greift dich an.`, 'bad'); }
      }
      if (rng() < 0.02) { const x = growRival(S, r); if (x) { r.value += 6e6; if (S.routes.some(q => [q.a, q.b].includes(x[0]) && [q.a, q.b].includes(x[1]))) news(S, `${r.name} fliegt jetzt auch ${x[0]} – ${x[1]} und greift dich an.`, 'bad'); } }
    }
    if (date(S.t).getUTCDay() === 1) refreshUsed(S);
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
  function load(json) { // geprüftes Laden; wirft bei unbrauchbaren Daten
    const S = typeof json === 'string' ? JSON.parse(json, (k, v) => { if (typeof v === 'string' && k !== 'name' && k !== 'text' && /[<>"&]/.test(v)) throw Error('Ungültiger Spielstand'); return v; }) : json;
    if (!S || S.v !== 1 || !Array.isArray(S.fleet) || !Array.isArray(S.routes) || !Number.isFinite(S.cash) || !Number.isFinite(S.t) || !ap(S.hub) || !/^#[0-9a-f]{6}$/i.test(S.color)
      || S.fleet.some(p => !ty(p) || !ap(p.at) || !ap(p.from) || !ap(p.to)) || S.routes.some(r => !ap(r.a) || !ap(r.b))) throw Error('Ungültiger Spielstand');
    return S;
  }
  return {
    DAY, MODES, GOALS, WX, INCOME, COSTS, setRng: f => { rng = f; }, clamp, date, ap, ty, dist, greatCircle, sun, sunAlt, fare, market, demand, rivalCount, wind, blockTime, turnTime, leaseDay, defaultSeats, makeSeats, canFly, estimate,
    create, acquire, buyUsed, sell, assign, refit, refitCost, service, openRoute, closeRoute, routeCost, upgradeStation, campaign, campaignCost, borrow, creditLimit, worth, valueOf, weatherAt, step, dayProfit, progress, altitude, money, load, network, stationLvl, fuelPrice,
  };
})();
if (typeof module !== 'undefined') module.exports = Sim;

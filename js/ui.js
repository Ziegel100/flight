// Oberfläche: verbindet Simulation, Karte und Ansichten. Aktionen laufen über data-act.
{
  const $ = id => document.getElementById(id), KEY = 'airline-sim-v1';
  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const M = Sim.money, int = v => Math.round(v).toLocaleString('de-DE'), pc = v => Math.round(v * 100) + ' %';
  const signed = v => `<span class="${v < 0 ? 'bad' : 'good'}">${v > 0 ? '+' : ''}${M(v)}</span>`;
  const eur = v => v.toFixed(2).replace('.', ',') + ' $';
  const two = n => String(Math.floor(n)).padStart(2, '0');
  const hhmm = t => { const d = Sim.date(t); return two(d.getUTCHours()) + ':' + two(d.getUTCMinutes()); };
  const day = t => Sim.date(t).toLocaleDateString('de-DE', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const dur = m => m >= 2880 ? `${Math.round(m / 1440)} Tagen` : `${Math.floor(m / 60)} h ${two(m % 60)} min`;
  const COLORS = ['#e4002b', '#0057b8', '#00857c', '#6a2c91', '#f26a00', '#1d2a44', '#d6006d', '#2e7d32'];
  const now = () => performance.now(); let adviceT = -1e9, adv = [];
  const SPEEDS = [0, 2, 10, 40, 120], calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  let S = null, view = 'map', sel = null, plan = null, speed = 1, tab = 'aussen', filter = 'Alle', range = 60, draft = null, scroll = 0, clock = 0, sort = 'profit', fleetF = 'Alle', boardF = 'ab',  lastDay = -1, arm = null, lastNews = null, planeId = null, playing = false;
  const map = FlightMap($('map'), { state: () => S, picking: () => plan && !plan.b, click: onMap });

  const P = { map: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 5v13M15 8v13', routes: 'M5 19a3 3 0 1 1 2.6-4.5l8.9-5A3 3 0 1 1 18 11l-9.4 5.4A3 3 0 0 1 5 19z', fleet: 'M21 15v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V8l-8 5v2l8-2.5V18l-2 1.5V21l3.5-1 3.5 1v-1.5L13 18v-5.500z', shop: 'M4 4h2l1 3h14l-2.500 8H8.500L6 6H4zM9 17a2 2 0 1 1 0 4 2 2 0 0 1 0-4m8 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4', airports: 'M9 2h6l2 5h-2v14H9V7H7zM2 21v-7h5v7zm15 0v-7h5v7z', finance: 'M3 21V11h4v10zm7 0V4h4v17zm7 0v-7h4v7z', company: 'M4 21V3h10v5h6v13h-6v-4h-3v4zM7 6v2h2V6zm0 4v2h2v-2zm0 4v2h2v-2zm9-3v2h2v-2z', board: 'M3 4h18v16H3zm2 3v3h9V7zm11 0v3h3V7zM5 12v2h9v-2zm11 0v2h3v-2zM5 16v2h9v-2zm11 0v2h3v-2z', jobs: 'M9 3h6v3h6v14H3V6h6zm2 2v1h2V5zM5 11h5v2h4v-2h5V8H5z', tech: 'M12 2a7 7 0 0 1 4 12.700V17H8v-2.300A7 7 0 0 1 12 2zM8 18.500h8V20H8zM10 21h4v1h-4z', goals: 'M7 3h10v2h4v3a5 5 0 0 1-4.500 5A5 5 0 0 1 13 15.900V18h4v3H7v-3h4v-2.100A5 5 0 0 1 7.500 13 5 5 0 0 1 3 8V5h4z' };
  const NAV = [['map', 'Karte'], ['routes', 'Strecken'], ['fleet', 'Flotte'], ['shop', 'Kaufen'], ['airports', 'Flughäfen'], ['board', 'Flugplan'], ['jobs', 'Aufträge'], ['tech', 'Entwicklung'], ['finance', 'Finanzen'], ['company', 'Firma'], ['goals', 'Ziele']];
  const ico = k => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${P[k]}" ${k === 'map' ? 'fill="none" stroke="currentColor" stroke-width="2"' : ''}/></svg>`;

  // ---------- Rahmen ----------
  function chrome() {
    $('nav').innerHTML = NAV.map(([k, n]) => `<button data-act="view" data-arg="${k}" ${view === k || (k === 'fleet' && view === 'plane') ? 'aria-current="page"' : ''}>${ico(k)}${n}</button>`).join('');
    const bars = n => Array.from({ length: n }, (_, i) => `<path d="M${i * 9} 0l9 7.500-9 7.500z"/>`).join('');
    $('speed').innerHTML = SPEEDS.map((_, i) => `<button data-act="speed" data-arg="${i}" aria-pressed="${speed === i}" aria-label="${i ? 'Tempo ' + i : 'Pause'}">${i ? `<svg viewBox="0 0 ${i * 9} 15">${bars(i)}</svg>` : '<svg viewBox="0 0 12 15"><path d="M0 0h4v15H0zM8 0h4v15H8z"/></svg>'}</button>`).join('');
    $('layers').innerHTML = [['night', 'Nacht'], ['weather', 'Wetter'], ['rivals', 'Konkurrenz'], ['profit', 'Gewinn']].map(([k, n]) => `<button data-act="layer" data-arg="${k}" aria-pressed="${map.layers[k]}">${n}</button>`).join('');
    document.documentElement.style.setProperty('--tail', S.color); $('airline').textContent = S.name;
  }
  const put = (id, h) => { const e = $(id); if (e._h !== h) e.innerHTML = e._h = h; };
  function live() {
    put('cash', `<span class="${S.cash < 0 ? 'bad' : ''}">${M(S.cash)}</span>`); put('yday', S.days.length ? signed(Sim.dayProfit(S.days.at(-1))) : '–'); put('rep', Math.round(S.rep) + ' / 100');
    put('date', day(S.t)); put('time', hhmm(S.t) + ' UTC');
    const g = Sim.GOALS.find(x => !S.goals.includes(x.id)), v = g ? Sim.clamp(g.val(S) / g.max, 0, 1) : 1;
    put('goal', g ? `<small>Nächstes Ziel, Prämie ${M(g.cash)}</small>${g.text}<span class="bar" style="display:block"><i style="width:${v * 100}%"></i></span>` : 'Alle Ziele erreicht');
    if (now() - adviceT > 3000) { adviceT = now(); adv = Sim.advice(S); } put('advice', adv.map((a, i) => `<button class="h-${a.kind}" data-act="advice" data-arg="${i}">${a.text}</button>`).join(''));
    const n = S.news[0]; if (n) { put('tick', `${hhmm(n.t)}  ${esc(n.text)}`); if (lastNews && n !== lastNews) { const fresh = []; for (const q of S.news) { if (q === lastNews) break; if (q.tone === 'goal' || q.tone === 'bad') fresh.push(q); } for (const q of fresh.slice(0, 3).reverse()) toast(q.text, q.tone); } lastNews = n; }
    $('banner').hidden = !(plan && !plan.b); if (plan && !plan.b) put('banner', `<span>Ziel ab ${plan.a || S.hub} antippen</span><button data-act="cancelplan">Abbrechen</button>`);
    $('planbtn').hidden = !!plan;
    for (const e of document.querySelectorAll('[data-live]')) { const [k, id] = e.dataset.live.split(':'), h = LIVE[k]?.(id); if (h !== undefined && e._h !== h) e.innerHTML = e._h = h; }
  }
  const byId = id => S.fleet.find(p => p.id === +id), route = id => S.routes.find(r => r.id === +id);
  function status(p) {
    if (p.phase === 'fly') return `${p.ferry ? 'Leerflug' : 'Fliegt'} ${p.from} → ${p.to}, noch ${dur(p.t1 - S.t)}`;
    if (p.phase === 'turn') return p.held && p.delay ? `Verspätet in ${p.at}: ${p.why}, ${dur(Math.max(0, p.t1 - S.t))}` : `Boarding in ${p.at}`;
    return { idle: `Ohne Einsatz in ${p.at}`, charter: `Verchartert, zurück in ${dur(Math.max(0, p.t1 - S.t))}`, shop: `Wartung in ${p.at}, noch ${dur(Math.max(0, p.t1 - S.t))}`, order: `Lieferung in ${dur(Math.max(0, p.t1 - S.t))}` }[p.phase];
  }
  const LIVE = {
    status: id => byId(id) && status(byId(id)),
    strip: id => { const p = byId(id); if (!p) return; const f = Sim.progress(S, p), T = Sim.ty(p), fly = p.phase === 'fly', a = fly ? p.from : p.at, b = fly ? p.to : (route(p.route) ? (route(p.route).a === p.at ? route(p.route).b : route(p.route).a) : '–'), alt = fly ? Sim.altitude(f, Sim.dist(p.from, p.to)) : 0;
      return `<span class="sign">${a}</span><span class="track"><i style="width:${f * 100}%"></i><svg viewBox="0 0 24 24" style="left:${f * 100}%"><path transform="rotate(90 12 12)" d="${P.fleet}"/></svg></span><span class="sign">${b}</span><p><span>${status(p)}</span>${fly ? `<span>Höhe ${int(Math.round(alt * (T.eng === 'prop' ? 73 : 113)) * 100)} m</span><span>${int(260 + (T.speed - 260) * Math.min(1, alt * 1.2))} km/h</span><span>${T.load ? int(p.tons || 0) + ' t Fracht' : int(p.pax[0] + p.pax[1] + p.pax[2]) + ' Passagiere'}</span><span>Ergebnis ${M(p.last)}</span>` : ''}</p>`; },
    load: id => { const r = route(id); return r && ([r.seats ? pc(r.pax / r.seats) : '', r.cap ? `Fracht ${pc(r.tons / r.cap)}` : ''].filter(Boolean).join(', ') || '–'); },
    cw: id => { const r = route(id); return r && `${int(r.cw[0])} t in ${r.a}, ${int(r.cw[1])} t in ${r.b}`; },
    board: () => boardRows(),
    wait: id => { const r = route(id); return r && `${int(r.wait[0].reduce((a, b) => a + b))} in ${r.a}, ${int(r.wait[1].reduce((a, b) => a + b))} in ${r.b}`; },
  };
  // Abflugtafel: nächste Flüge der eigenen Flotte
  function boardRows() {
    const ab = boardF === 'ab', rows = [];
    for (const p of S.fleet) { const r = route(p.route), next = r && (p.at === r.a ? r.b : p.at === r.b ? r.a : null);
      if (ab && p.phase === 'turn' && next) rows.push([p.t1, p, p.at, next, p.held && p.delay ? `+${p.delay} min ${p.why}` : p.t1 - S.t < 12 ? 'Letzter Aufruf' : 'Boarding', p.held && p.delay]);
      if (ab && p.phase === 'fly' && S.t - p.t0 < 40) rows.push([p.t0, p, p.from, p.to, 'Gestartet']);
      if (!ab && p.phase === 'fly') rows.push([p.t1, p, p.from, p.to, p.t1 - S.t < 25 ? 'Landeanflug' : 'Unterwegs']);
    }
    return rows.sort((a, b) => a[0] - b[0]).slice(0, 24).map(([t, p, a, b, st, late]) => `<tr data-act="plane" data-arg="${p.id}"><td>${hhmm(t)}</td><td>SK ${100 + (p.route || p.id) % 900}</td><td>${Sim.ap(a).city}</td><td>${Sim.ap(b).city}</td><td>${p.reg}</td><td class="${late ? 'late' : ''}">${st}</td></tr>`).join('') || '<tr><td colspan="6">Zurzeit keine Flüge.</td></tr>';
  }
  function toast(t, tone = '') { const d = document.createElement('div'); d.className = tone; d.textContent = t; $('toasts').append(d); while ($('toasts').children.length > 3) $('toasts').firstChild.remove(); setTimeout(() => d.remove(), 4200); }
  const done = (r, msg) => { if (!r.ok) toast(r.msg, 'bad'); else if (msg) toast(msg); render(); return r.ok; };

  // ---------- Kartenblatt ----------
  function onMap(h) {
    if (plan && !plan.b) {
      if (h?.kind !== 'airport') return;
      if (!plan.a) plan.a = S.hub; if (h.id !== plan.a) { const ex = S.routes.find(r => [r.a, r.b].includes(plan.a) && [r.a, r.b].includes(h.id)); if (ex) { plan = null; sel = { kind: 'route', id: ex.id }; } else { plan.b = h.id; setTimeout(() => map.frame(plan.a, plan.b)); } }
      return render();
    }
    plan = null; sel = h; if (h?.kind === 'plane') { const p = byId(h.id); if (p?.phase === 'fly') map.follow(p); } render();
  }
  const seatsTxt = s => `${s[0]} Eco` + (s[1] ? `, ${s[1]} Business` : '') + (s[2] ? `, ${s[2]} First` : '');
  const transfersOf = (a, b, d, price) => d[0] + d[1] + d[2] - Sim.demand(S, a, b, price, { direct: true }).reduce((x, y) => x + y, 0); // Umsteiger je Richtung
  const rivalsTxt = (a, b) => Sim.rivalsOn(S, a, b).map(r => `${r.name} (${r.style})`).join(', ') || 'keine';
  const apOpts = v => [...DATA.airports].sort((a, b) => a.city.localeCompare(b.city, 'de')).map(a => `<option value="${a.code}" ${a.code === v ? 'selected' : ''}>${a.city} (${a.code})</option>`).join('');
  const thumb = t => `<canvas data-plane="${t}" aria-hidden="true"></canvas>`;
  function options(a, b, routeId) { // passende Flugzeuge: freie zuerst, dann die besten Leasingtypen
    const rt = routeId ? route(routeId) : null, key = routeId || '', idle = S.fleet.filter(p => !p.route && !Sim.canFly(Sim.ty(p), a, b));
    const able = DATA.types.filter(T => !Sim.canFly(T, a, b)), open = able.filter(T => !Sim.noSlot(S, T, a, b)), all = open.map(T => ({ T, e: Sim.estimate(S, a, b, T, { route: rt }) })).sort((x, y) => y.e.profit - x.e.profit), best = all.slice(0, 4), fr = all.find(x => x.T.load);
    if (fr && !best.includes(fr)) best.push(fr);
    const full = able.length && !open.length ? Sim.noSlot(S, able[0], a, b) : '', where = full.slice(3, 6);
    return (idle.length ? '<h2>Freie Flugzeuge</h2>' + idle.slice(0, 6).map(p => { const e = Sim.estimate(S, a, b, Sim.ty(p), { owned: !p.leased, seats: p.seats, route: rt }), no = Sim.noSlot(S, Sim.ty(p), a, b); return `<button class="opt" data-act="deploy" data-arg="${p.id}|${key}" ${no ? 'disabled' : ''}>${thumb(p.type)}<span><b>${p.reg} einsetzen</b>${Sim.ty(p).name}<br>${no || `etwa ${signed(e.profit)} am Tag`}</span></button>`; }).join('') : '')
      + `<h2>${rt && S.fleet.some(p => p.route === rt.id) ? 'Weiteres Flugzeug leasen' : 'Flugzeug leasen'}</h2>` + (best.map(({ T, e }) => `<button class="opt" data-act="leasefor" data-arg="${T.id}|${key}">${thumb(T.id)}<span><b>${T.name}</b>${T.load ? T.load + ' t Fracht' : T.seats + ' Sitze'}, Anzahlung ${M(Sim.leaseDay(T) * 30)}<br>etwa ${signed(e.profit)} am Tag, ${pc(e.load)} voll</span></button>`).join('')
        || (full ? `<p>${full}. Kauf dort zehn weitere oder bau deine Station aus.</p><button class="primary" style="margin-bottom:10px" data-act="slots" data-arg="${where}">10 Slots in ${where} für ${M(Sim.slotPrice(S, where))}</button>` : '<p>Kein Typ schafft diese Strecke: zu weit oder Landebahn zu kurz.</p>'));
  }
  const hist = r => r.hist.length < 2 ? '' : (mx => `<div class="spark" aria-label="Ergebnis der letzten ${r.hist.length} Tage">${r.hist.map(v => `<i style="height:${Math.abs(v) / mx * 100}%;${v < 0 ? 'background:var(--neg);align-self:start' : ''}" title="${M(v)}"></i>`).join('')}</div>`)(Math.max(1, ...r.hist.map(Math.abs)));
  function verdict(r, pl) { // Einschätzung in einem Satz
    if (!pl.cap) return '<p class="hint warn">Kein Flugzeug im Einsatz: Die Strecke verdient nichts.</p>';
    if (pl.ratio > 1.4 && pl.more) return `<p class="hint tip">Die Nachfrage reicht für ${pl.more} weitere${pl.more > 1 ? '' : 's'} Flugzeug${pl.more > 1 ? 'e' : ''} dieses Typs${pl.next ? `, das nächste brächte etwa ${signed(pl.next.profit)} am Tag` : ''}.</p>`;
    if (pl.ratio > 1.4) return '<p class="hint tip">Die Flüge sind voll: Höhere Preise bringen mehr Gewinn.</p>';
    if (pl.ratio < 0.6) return `<p class="hint warn">Zu viele Sitze für ${int(pl.dem * 2)} Gäste am Tag: Preise senken, ein Flugzeug abziehen oder einen kleineren Typ einsetzen.</p>`;
    return '<p class="hint">Kapazität und Nachfrage passen zusammen.</p>';
  }
  function sheetHtml() {
    const x = '<button class="close" data-act="closesheet" aria-label="Schließen">×</button>';
    if (plan && !plan.b) { // Streckenfinder: beste Ziele ab dem Startflughafen
      const from = plan.a || S.hub, list = Sim.suggest(S, from, 8);
      return `${x}<span class="sign big">ab ${from}</span><h1>Beste Ziele</h1><p class="mut">Nach Tagesgewinn mit dem passendsten Flugzeugtyp, Leasing eingerechnet. Oder tippe ein Ziel auf der Karte an.</p><label for="pa">Von</label><select id="pa" data-change="plana">${apOpts(from)}</select>
      ${list.map(q => `<button class="opt" data-act="pickto" data-arg="${q.to}">${thumb(q.type)}<span><b>${Sim.ap(q.to).city} (${q.to})</b>${DATA.byType[q.type].name}, ${int(q.km)} km, ${q.rivals ? q.rivals + ' Konkurrent' + (q.rivals > 1 ? 'en' : '') : 'keine Konkurrenz'}<br>etwa ${signed(q.profit)} am Tag, ${pc(q.load)} voll</span></button>`).join('') || '<p>Von hier aus lohnt sich gerade nichts. Fehlen Slots, kannst du sie am Flughafen kaufen.</p>'}`;
    }
    if (plan?.b) {
      const { a, b } = plan, km = Sim.dist(a, b), d = Sim.demand(S, a, b), tr = transfersOf(a, b, d), n = Sim.rivalCount(S, a, b, true), t = [Sim.cargoDemand(S, a, b), Sim.cargoDemand(S, b, a)];
      return `${x}<span class="sign big">${a} – ${b}</span><h1>Neue Strecke</h1><label for="pa">Von</label><select id="pa" data-change="plana">${apOpts(a)}</select><label for="pb">Nach</label><select id="pb" data-change="planb">${apOpts(b)}</select>
      <dl><dt>Entfernung</dt><dd>${int(km)} km</dd><dt>Erwartete Gäste je Richtung</dt><dd>${int(d[0] + d[1] + d[2])} am Tag${tr >= 1 ? `, davon ${int(tr)} Umsteiger` : ''}</dd><dt>Fracht hin / zurück</dt><dd>${int(t[0])} / ${int(t[1])} t am Tag</dd><dt>Konkurrenz</dt><dd>${rivalsTxt(a, b)}</dd><dt>Ticketpreis Eco</dt><dd>${int(Sim.fare(km, 0))} $</dd><dt>Einmalige Eröffnung</dt><dd>${M(Sim.routeCost(a, b))}</dd></dl>
      ${options(a, b)}<button data-act="openonly">Nur Strecke eröffnen</button>`;
    }
    if (!sel) return '';
    if (sel.kind === 'airport') {
      const A = Sim.ap(sel.id), wx = Sim.weatherAt(S, A.lat, A.lon), l = Sim.stationLvl(S, A.code), rs = S.routes.filter(r => r.a === A.code || r.b === A.code), ev = S.events.filter(e => e.ap === A.code);
      return `${x}<span class="sign big">${A.code}</span><h1>${A.city}</h1><p class="mut">${A.name}, ${A.country}</p><canvas class="scene" data-scene="airport" data-arg="${A.code}"></canvas>
      ${ev.map(e => `<p class="${e.kind === 'boom' ? 'good' : 'bad'}"><b>${e.name}</b> bis ${day(e.until)}</p>`).join('')}
      <dl><dt>Größe</dt><dd>${A.size} / 10</dd><dt>Landebahn</dt><dd>${int(A.rwy)} m</dd><dt>Wetter</dt><dd>${wx ? Sim.WX[wx.kind] : 'ruhig'}</dd><dt>Deine Station</dt><dd>${DATA.stationNames[l]}</dd><dt>Slots belegt</dt><dd>${int(Sim.slotsUsed(S, A.code))} von ${int(Sim.slotCap(S, A.code))} am Tag</dd></dl>
      <div class="row"><button class="primary grow" data-act="planfrom" data-arg="${A.code}">Strecke ab ${A.code}</button>${l < 3 ? `<button class="grow" data-act="station" data-arg="${A.code}">${DATA.stationNames[l + 1]} bauen (${M(DATA.stationPrice[l + 1])})</button>` : ''}<button class="grow" data-act="slots" data-arg="${A.code}">10 Slots (${M(Sim.slotPrice(S, A.code))})</button>${l >= 2 && A.code !== S.hub ? `<button class="grow" data-act="sethub" data-arg="${A.code}">Heimatflughafen hierher (5 Mio. $)</button>` : ''}</div>
      <p class="mut" style="margin-top:8px">Jede Ausbaustufe bringt 7 % mehr Gäste, 8 % kürzere Bodenzeiten und mehr Slots. Ein Slot erlaubt einen Start am Tag. Mit Station steigen hier Gäste zwischen deinen Strecken um, mit Lounge und Terminal deutlich mehr.</p>${rs.length ? '<h2>Deine Strecken</h2>' + rs.map(r => `<button style="width:100%;margin-bottom:6px;text-align:left" data-act="selroute" data-arg="${r.id}">${r.a} – ${r.b}</button>`).join('') : ''}`;
    }
    if (sel.kind === 'route') {
      const r = route(sel.id); if (!r) return ''; const pl = Sim.routePlan(S, r), km = Sim.dist(r.a, r.b), d = Sim.demand(S, r.a, r.b, r.price), tr = transfersOf(r.a, r.b, d, r.price), ps = S.fleet.filter(p => p.route === r.id), last = r.hist.slice(-7), wd = Sim.weekday(S.t);
      return `${x}<span class="sign big">${r.a} – ${r.b}</span><h1>${Sim.ap(r.a).city} – ${Sim.ap(r.b).city}</h1><p class="mut">${int(km)} km. Konkurrenz: ${rivalsTxt(r.a, r.b)}. Heute ${wd.name}: ${wd.text}.</p>
      ${hist(r)}
      <dl><dt>Ergebnis je Tag (7 Tage)</dt><dd>${last.length ? signed(last.reduce((a, b) => a + b, 0) / last.length) : '–'}</dd><dt>Nachfrage je Tag</dt><dd>${int(pl.dem * 2)} Gäste${tr >= 1 ? `, davon ${int(tr * 2)} Umsteiger` : ''}</dd><dt>Sitze je Tag</dt><dd>${int(pl.cap * 2)}${pl.rot ? `, ${pl.rot.toFixed(1).replace('.', ',')} Umläufe` : ''}</dd><dt>Auslastung</dt><dd data-live="load:${r.id}"></dd><dt>Gäste warten</dt><dd data-live="wait:${r.id}"></dd><dt>Fracht wartet</dt><dd data-live="cw:${r.id}"></dd></dl>
      <h2>Ticketpreise</h2>${['Economy', 'Business', 'First'].map((c, i) => d[i] < 0.05 ? '' : `<label for="pr${i}">${c} <span class="val" id="pv${i}">${int(Sim.fare(km, i) * r.price[i])} $, ${int(d[i])} Gäste/Tag</span></label><input type="range" id="pr${i}" min="60" max="180" step="5" value="${Math.round(r.price[i] * 100)}" data-input="price" data-arg="${r.id}|${i}">`).join('')}
      ${verdict(r, pl)}
      ${ps.some(p => p.seats[0]) ? `<button data-act="best" data-arg="${r.id}">Beste Preise setzen</button>` : ''}${Sim.has(S, 'yield') ? `<label><input type="checkbox" id="auto" data-change="auto" data-arg="${r.id}" ${r.auto !== false ? 'checked' : ''}> Preise jede Nacht automatisch anpassen</label>` : ''}
      <h2>Flugzeuge</h2>${ps.map(p => `<button class="opt" data-act="plane" data-arg="${p.id}">${thumb(p.type)}<span><b>${p.reg}, ${Sim.ty(p).name}</b><span data-live="status:${p.id}"></span></span></button>`).join('') || '<p class="bad">Noch kein Flugzeug im Einsatz.</p>'}
      ${options(r.a, r.b, r.id)}<button class="danger" data-act="closeroute" data-arg="${r.id}">${arm === 'cr' + r.id ? 'Wirklich einstellen?' : 'Strecke einstellen'}</button>`;
    }
    if (sel.kind === 'rival') {
      const r = S.rivals.find(q => q.name === sel.id); if (!r) return ''; const al = Sim.ally(S, r), hubs = {}; for (const q of r.routes) for (const c of q) hubs[c] = (hubs[c] || 0) + 1;
      const tops = Object.entries(hubs).sort((a, b) => b[1] - a[1]).slice(0, 4), shared = r.routes.filter(q => S.routes.some(x => q.includes(x.a) && q.includes(x.b)));
      return `${x}<span class="sign big" style="background:${r.color}">${esc(r.name)}</span><h1>${Sim.ap(r.hub).city}</h1><p class="mut">${r.style}airline${r.alliance ? `, Mitglied von ${esc(r.alliance)}` : ', ohne Allianz'}${al ? ', mit dir verbündet' : ''}</p>
      <dl><dt>Firmenwert</dt><dd>${M(r.value)}</dd><dt>Strecken</dt><dd>${r.routes.length}</dd><dt>Flotte etwa</dt><dd>${Sim.fleetGuess(r)}</dd><dt>Gemeinsame Strecken</dt><dd>${shared.length}</dd><dt>Drehkreuze</dt><dd>${tops.map(([c, n]) => `${c} (${n})`).join(', ')}</dd></dl>
      <div class="row">${S.alliance ? '' : `<button data-act="partner" data-arg="${r.name}" ${!al && (S.rep < 60 || S.partners.length >= 2) ? 'disabled' : ''}>${al ? (arm === 'pa' + r.name ? 'Wirklich beenden?' : 'Partnerschaft beenden') : `Partner werden (${M(Sim.partnerCost(r))})`}</button>`}${S.alliance && S.own === S.alliance && r.alliance !== S.alliance ? `<button data-act="invite" data-arg="${r.name}">In ${esc(S.alliance)} einladen (${M(Sim.inviteCost(r))})</button>` : ''}<button data-act="take" data-arg="${r.name}" ${S.cash < Sim.takeCost(r) ? 'disabled' : ''}>${arm === 'ta' + r.name ? 'Wirklich kaufen?' : `Übernehmen (${M(Sim.takeCost(r))})`}</button></div>
      ${shared.length ? `<h2>Kämpft mit dir um</h2>${shared.map(q => `<span class="sign" style="margin:0 6px 6px 0">${q[0]} – ${q[1]}</span>`).join('')}` : ''}<h2>Streckennetz</h2><p class="mut">${r.routes.slice(0, 30).map(q => `${q[0]}–${q[1]}`).join(', ')}${r.routes.length > 30 ? ` und ${r.routes.length - 30} weitere` : ''}</p>`;
    }
    const p = byId(sel.id); if (!p) return '';
    return `${x}<span class="sign big">${p.reg}</span><h1>${Sim.ty(p).name}</h1><p class="mut" data-live="status:${p.id}"></p><canvas class="scene" data-scene="aussen" data-arg="${p.id}"></canvas>
    <dl><dt>${Sim.ty(p).load ? 'Nutzlast' : 'Sitze'}</dt><dd>${Sim.ty(p).load ? Sim.ty(p).load + ' t' : seatsTxt(p.seats)}</dd><dt>Letzter Flug</dt><dd>${signed(p.last)}</dd><dt>Zustand</dt><dd>${Math.round(p.cond)} %</dd></dl><button class="primary" style="width:100%" data-act="plane" data-arg="${p.id}">Cockpit, Kabine und Technik</button>`;
  }

  // ---------- Vollansichten ----------
  function tipFor(p) { // beste Strecke für ein freies Flugzeug
    const T = Sim.ty(p); let best = null;
    for (const r of S.routes) { if (Sim.canFly(T, r.a, r.b) || Sim.noSlot(S, T, r.a, r.b, p.id)) continue; const e = Sim.estimate(S, r.a, r.b, T, { route: r, owned: !p.leased, seats: p.seats }); if (!best || e.profit > best.e.profit) best = { r, e }; }
    const sg = T.load ? null : Sim.suggest(S, p.at, 1, { idle: p })[0];
    if (best && best.e.profit > 0 && (!sg || best.e.profit >= sg.profit)) return `<p class="hint tip">Am meisten verdient es auf ${best.r.a} – ${best.r.b}: etwa ${signed(best.e.profit)} am Tag. <button data-act="deploy" data-arg="${p.id}|${best.r.id}" style="min-height:36px;padding:3px 10px">Einsetzen</button></p>`;
    if (sg && sg.profit > 0) return `<p class="hint tip">Keine passende Strecke. Lohnend wäre ${p.at} – ${sg.to}, etwa ${signed(sg.profit)} am Tag. <button data-act="planjob" data-arg="${p.at}|${sg.to}" style="min-height:36px;padding:3px 10px">Strecke planen</button></p>`;
    return '<p class="hint warn">Dieses Flugzeug verdient zurzeit auf keiner deiner Strecken Geld.</p>';
  }
  const head = (t, s, extra = '') => `<div class="head"><div><h1>${t}</h1>${s ? `<p>${s}</p>` : ''}</div>${extra}</div>`;
  const VIEWS = {
    routes() {
      return head('Strecken', S.routes.length ? `${S.routes.length} Strecke${S.routes.length === 1 ? '' : 'n'}. Antippen öffnet Preise und Flugzeuge auf der Karte.` : 'Du hast noch keine Strecke. Leg auf der Karte die erste an.', '<div class="row">' + (S.routes.length ? '<button data-act="best" data-arg="all">Alle Preise optimieren</button>' : '') + '<button class="primary" data-act="startplan">Neue Strecke</button></div>')
        + (S.routes.length > 2 ? `<div class="tabs" style="margin-bottom:12px">${[['profit', 'Nach Ergebnis'], ['load', 'Nach Auslastung'], ['km', 'Nach Entfernung'], ['name', 'Nach Ziel']].map(([k, n]) => `<button data-act="sort" data-arg="${k}" aria-pressed="${sort === k}">${n}</button>`).join('')}</div>` : '')
        + (S.routes.length ? `<div class="scroll"><table><thead><tr><th>Strecke</th><th>Städte</th><th class="r">km</th><th class="r">Flugzeuge</th><th class="r">Auslastung</th><th class="r">Konkurrenz</th><th class="r">Ergebnis gestern</th></tr></thead><tbody>${[...S.routes].sort({ profit: (a, b) => (b.hist.at(-1) || 0) - (a.hist.at(-1) || 0), load: (a, b) => (b.seats ? b.pax / b.seats : 0) - (a.seats ? a.pax / a.seats : 0), km: (a, b) => Sim.dist(b.a, b.b) - Sim.dist(a.a, a.b), name: (a, b) => Sim.ap(a.b).city.localeCompare(Sim.ap(b.b).city, 'de') }[sort]).map(r => `<tr data-act="selroute" data-arg="${r.id}" tabindex="0"><td><span class="sign">${r.a} – ${r.b}</span></td><td>${Sim.ap(r.a).city} – ${Sim.ap(r.b).city}</td><td class="r">${int(Sim.dist(r.a, r.b))}</td><td class="r">${S.fleet.filter(p => p.route === r.id).length}</td><td class="r" data-live="load:${r.id}"></td><td class="r">${Sim.rivalCount(S, r.a, r.b, true)}</td><td class="r">${r.hist.length ? signed(r.hist.at(-1)) : '–'}</td></tr>`).join('')}</tbody></table></div>` : '');
    },
    fleet() {
      const idle = S.fleet.filter(p => p.phase === 'idle' || (p.phase === 'order' && !p.route)).length, F = { Alle: () => 1, 'Ohne Einsatz': p => !p.route && p.phase !== 'charter', Passagiere: p => !Sim.ty(p).load, Fracht: p => Sim.ty(p).load, Wartung: p => p.phase === 'shop' || p.cond < 60 }, list = S.fleet.filter(F[fleetF]);
      return head('Flotte', `${S.fleet.length} Flugzeug${S.fleet.length === 1 ? '' : 'e'}${idle ? `, davon ${idle} ohne Einsatz` : ''}${Sim.fleetTypes(S) > 1 ? `, ${Sim.fleetTypes(S)} Typen (Schulung und Ersatzteile ${M(Sim.typeCost(S))} am Tag)` : ''}. Antippen zeigt Außenansicht, Cockpit und Kabine.`, `<div class="row">${idle ? '<button data-act="auto">Freie Flugzeuge einsetzen</button>' : ''}<button class="primary" data-act="view" data-arg="shop">Flugzeug beschaffen</button></div>`)
        + (S.fleet.length > 3 ? `<div class="tabs" style="margin-bottom:14px">${Object.keys(F).map(k => `<button data-act="fleetf" data-arg="${k}" aria-pressed="${fleetF === k}">${k}</button>`).join('')}</div>` : '') + (list.length ? '' : '<p>Kein Flugzeug in dieser Auswahl.</p>')
        + `<div class="cards">${list.map(p => `<button class="card" data-act="plane" data-arg="${p.id}">${thumb(p.type)}<h2>${p.nick ? esc(p.nick) : p.reg}</h2><span>${p.nick ? p.reg + ', ' : ''}${Sim.ty(p).name}, ${p.leased ? 'geleast' : 'Eigentum'}</span><span class="mut" data-live="status:${p.id}"></span><span>Zustand ${Math.round(p.cond)} %, verdient ${signed(p.earned)}</span></button>`).join('')}</div>`;
    },
    plane() {
      const p = byId(planeId); if (!p) { view = 'fleet'; return VIEWS.fleet(); } const T = Sim.ty(p); draft ??= { id: p.id, biz: (p.pend || p.seats)[1], first: (p.pend || p.seats)[2] };
      const s = Sim.makeSeats(T, draft.biz, draft.first), same = s.join() === p.seats.join();
      return head(p.nick ? esc(p.nick) : p.reg, `${p.nick ? p.reg + ', ' : ''}${T.name}, ${p.leased ? 'geleast' : 'Eigentum'}, ${p.age.toFixed(1).replace('.', ',')} Jahre alt`, `<div class="tabs">${[['aussen', 'Außenansicht'], ['cockpit', 'Cockpit'], ['kabine', T.load ? 'Frachtraum' : 'Kabine']].map(([k, n]) => `<button data-act="tab" data-arg="${k}" aria-pressed="${tab === k}">${n}</button>`).join('')}</div>`)
        + `<div class="view"><canvas class="scene" data-scene="${tab}" data-arg="${p.id}"></canvas><div class="strip" data-live="strip:${p.id}"></div></div>
        <div class="two"><div><h2>Einsatz</h2><label for="asg" style="margin-top:0">Strecke</label><select id="asg" data-change="assign" data-arg="${p.id}"><option value="">Ohne Einsatz</option>${S.routes.map(r => { const w = Sim.canFly(T, r.a, r.b); return `<option value="${r.id}" ${p.route === r.id ? 'selected' : ''} ${w ? 'disabled' : ''}>${r.a} – ${r.b}${w ? ' (' + w + ')' : ''}</option>`; }).join('')}</select>
        ${p.route ? '' : tipFor(p)}
        <dl><dt>Flüge</dt><dd>${int(p.flights)}</dd><dt>Flugstunden</dt><dd>${int(p.hours)}</dd><dt>Verdient</dt><dd>${signed(p.earned)}</dd><dt>Zustand</dt><dd>${Math.round(p.cond)} %</dd><dt>Reichweite</dt><dd>${int(T.range)} km</dd><dt>${p.leased ? 'Leasing am Tag' : 'Restwert'}</dt><dd>${M(p.leased ? Sim.leaseDay(T) : Sim.valueOf(p))}</dd></dl>
        <label for="nick">Taufname</label><input type="text" id="nick" maxlength="24" placeholder="zum Beispiel Spirit of ${Sim.ap(S.hub).city}" value="${esc(p.nick || '')}" data-change="nick" data-arg="${p.id}" style="margin-bottom:12px">
        <div class="row">${p.phase === 'idle' && !p.route ? `<button data-act="charter" data-arg="${p.id}">7 Tage verchartern, ${M(Sim.charterRate(T))} am Tag</button>` : ''}<button data-act="service" data-arg="${p.id}" ${['idle', 'turn'].includes(p.phase) ? '' : 'disabled'}>Jetzt warten</button><button data-act="showmap" data-arg="${p.id}">Auf der Karte</button><button class="danger" data-act="sell" data-arg="${p.id}">${arm === 'sell' + p.id ? 'Wirklich?' : p.leased ? 'Leasing beenden' : 'Verkaufen'}</button></div></div>
        ${T.load ? `<div><h2>Fracht</h2><dl><dt>Nutzlast</dt><dd>${T.load} t</dd><dt>Gerade an Bord</dt><dd>${int(p.tons || 0)} t</dd></dl><p class="mut">Frachter lohnen sich vor allem auf langen Strecken. Flughäfen in Ostasien und am Golf schicken besonders viel Fracht.</p></div></div>` : `<div><h2>Kabine umbauen</h2><label for="biz" style="margin-top:0">Business <span class="val" id="bizv">${draft.biz} Sitze</span></label><input type="range" id="biz" min="0" max="${Math.floor(T.seats * 0.2)}" value="${draft.biz}" data-input="cab" data-arg="biz"><label for="fst">First <span class="val" id="fstv">${draft.first} Sitze</span></label><input type="range" id="fst" min="0" max="${T.seats > 300 ? Math.floor(T.seats * 0.04) : 0}" value="${draft.first}" data-input="cab" data-arg="first" ${T.seats > 300 ? '' : 'disabled'}>
        <p id="cabsum"><b>${seatsTxt(s)}</b><br>Umbau ${M(Sim.refitCost(p, s))}, dauert etwa einen halben Tag.</p><p class="mut">Businesssitze brauchen den Platz von gut zwei Ecositzen, Firstsitze den von vier. Beide lohnen sich vor allem auf langen Strecken. Die Kabinenansicht zeigt deinen Entwurf sofort.</p><button class="primary" id="refit" data-act="refit" data-arg="${p.id}" ${same ? 'disabled' : ''}>Umbauen</button>${p.pend ? '<p style="margin-top:8px">Ein Umbau ist nach der Landung eingeplant.</p>' : ''}</div></div>`}`;
    },
    shop() {
      const cats = ['Alle', ...new Set(DATA.types.map(t => t.cat)), 'Gebraucht'];
      const spec = T => `<dl><dt>${T.load ? 'Nutzlast' : 'Sitze'}</dt><dd>${T.load ? T.load + ' t' : T.seats}</dd><dt>Reichweite</dt><dd>${int(T.range)} km</dd><dt>Tempo</dt><dd>${T.speed} km/h</dd><dt>Verbrauch je ${T.load ? 'Tonne' : 'Sitz'}</dt><dd>${(T.burn / (T.load || T.seats) * 100).toFixed(2).replace('.', ',')} kg / 100 km</dd><dt>Landebahn</dt><dd>ab ${int(T.rwy)} m</dd></dl>`;
      return head('Flugzeuge beschaffen', `Neue Maschinen werden nach ${Sim.ap(S.hub).city} geliefert: geleast in 6 Stunden, gekauft nach einem Tag. Auf der Karte siehst du beim Planen, welcher Typ zu einer Strecke passt.`, `<div class="tabs">${cats.map(c => `<button data-act="filter" data-arg="${c}" aria-pressed="${filter === c}">${c}</button>`).join('')}</div>`)
        + `<div class="cards">${filter === 'Gebraucht' ? S.used.map((u, i) => { const T = DATA.byType[u.type]; return `<div class="card">${thumb(T.id)}<h2>${T.name}</h2><span>${u.age} Jahre alt, Zustand ${u.cond} %</span>${spec(T)}<div class="row"><button class="primary grow" data-act="used" data-arg="${i}" ${S.cash < u.price ? 'disabled' : ''}>Kaufen für ${M(u.price)}</button></div></div>`; }).join('') || '<p>Gerade keine Angebote. Montags kommen neue.</p>'
          : DATA.types.filter(T => filter === 'Alle' || T.cat === filter).map(T => `<div class="card">${thumb(T.id)}<h2>${T.name}</h2>${spec(T)}<div class="row"><button class="primary grow" data-act="lease" data-arg="${T.id}" ${S.cash < Sim.leaseDay(T) * 30 ? 'disabled' : ''}>Leasen<br><small>${M(Sim.leaseDay(T))} am Tag</small></button><button class="grow" style="background:#fff" data-act="buy" data-arg="${T.id}" ${S.cash < T.price * 1e6 ? 'disabled' : ''}>Kaufen<br><small>${M(T.price * 1e6)}</small></button></div></div>`).join('')}</div>${filter === 'Gebraucht' ? '' : '<p class="mut" style="margin-top:14px">Beim Leasing zahlst du zusätzlich eine Monatsrate als Anzahlung.</p>'}`;
    },
    airports() {
      return head('Flughäfen', `Dein Heimatflughafen ist ${Sim.ap(S.hub).city}. Größere Flughäfen bringen mehr Gäste, kosten aber mehr Gebühren.`)
        + `<label for="q" style="margin-top:0">Suchen</label><input type="text" id="q" placeholder="Stadt, Land oder Code" data-input="search" style="max-width:360px;margin-bottom:14px"><div class="scroll"><table id="aplist"><thead><tr><th>Code</th><th>Stadt</th><th>Land</th><th class="r">Größe</th><th class="r">Landebahn</th><th>Station</th><th class="r">Strecken</th></tr></thead><tbody>${[...DATA.airports].sort((a, b) => Sim.network(S, b.code) - Sim.network(S, a.code) || b.size - a.size).map(a => `<tr data-act="selap" data-arg="${a.code}" tabindex="0"><td><span class="sign">${a.code}</span></td><td>${a.city}</td><td>${a.country}</td><td class="r">${a.size}</td><td class="r">${int(a.rwy)} m</td><td>${S.stations[a.code] ? DATA.stationNames[S.stations[a.code]] : '–'}</td><td class="r">${Sim.network(S, a.code) || '–'}</td></tr>`).join('')}</tbody></table></div>`;
    },
    board() {
      return head('Flugplan', 'Die nächsten Flüge deiner Flotte, alle Zeiten in UTC. Antippen öffnet das Flugzeug.', `<div class="tabs"><button data-act="boardf" data-arg="ab" aria-pressed="${boardF === 'ab'}">Abflug</button><button data-act="boardf" data-arg="an" aria-pressed="${boardF === 'an'}">Ankunft</button></div>`)
        + '<div class="board scroll"><table><thead><tr><th>Zeit</th><th>Flug</th><th>Von</th><th>Nach</th><th>Flugzeug</th><th>Status</th></tr></thead><tbody data-live="board:1"></tbody></table></div>';
    },
    jobs() {
      const left = t => { const d = (t - S.t) / Sim.DAY; return d >= 1 ? `noch ${Math.floor(d)} Tag${d >= 2 ? 'e' : ''}` : `noch ${Math.max(1, Math.round(d * 24))} Std.`; }, has = j => S.routes.some(r => (r.a === j.a && r.b === j.b) || (r.a === j.b && r.b === j.a));
      const act = j => has(j) ? '<span class="good">Du fliegst diese Strecke bereits.</span>' : `<button data-act="planjob" data-arg="${j.a}|${j.b}">Strecke planen</button>`;
      return head('Aufträge', `${S.jobsDone} erfüllt. Es zählen alle Gäste oder Tonnen, die du in beide Richtungen beförderst. Ein geplatzter Auftrag kostet 2 Punkte Ruf.`)
        + (S.jobs.length ? `<h2>Läuft</h2><div class="cards" style="margin-bottom:28px">${S.jobs.map(j => `<div class="card"><span class="sign" style="align-self:start">${j.a} – ${j.b}</span><h2>${Sim.jobText(j)}</h2><span>${j.who}, ${left(j.until)}, ${M(j.pay)}</span><span class="bar" style="height:12px"><i style="width:${j.done / j.need * 100}%"></i></span><span class="num">${int(j.done)} von ${int(j.need)}${j.kind === 'cargo' ? ' t' : ''}</span><div class="row">${act(j)}</div></div>`).join('')}</div>` : '')
        + `<h2>Angebote</h2>${S.offers.length ? `<div class="cards">${S.offers.map(j => `<div class="card"><span class="sign" style="align-self:start">${j.a} – ${j.b}</span><h2>${Sim.jobText(j)}</h2><span>${j.who}, ${j.days} Tage Zeit${j.kind === 'cargo' ? ', nur mit Frachter' : ''}</span><b style="font-size:24px">${M(j.pay)}</b>${has(j) ? act(j) : ''}<div class="row"><button class="primary grow" data-act="job" data-arg="${j.id}" ${S.jobs.length >= 3 ? 'disabled' : ''}>Annehmen</button></div></div>`).join('')}</div>` : '<p>Gerade keine Angebote. Montags kommen neue.</p>'}`;
    },
    tech() {
      const L = S.lab;
      return head('Entwicklung', `${S.tech.length} von ${DATA.projects.length} Projekten fertig. Die Wirkung gilt dauerhaft für die ganze Airline, es läuft immer nur ein Projekt.`)
        + `<div class="cards">${DATA.projects.map(P => { const ok = Sim.has(S, P.id), on = L?.id === P.id; return `<div class="card ${ok ? 'done' : ''}"><h2>${ok ? '✓ ' : ''}${P.name}</h2><span>${P.text}</span><div class="row">${ok ? '<b>In Betrieb</b>' : on ? `<span class="grow"><span class="bar" style="display:block;height:12px"><i style="width:${(S.t - L.from) / (L.until - L.from) * 100}%"></i></span>fertig am ${day(L.until)}</span>` : `<button class="${L ? '' : 'primary'} grow" data-act="research" data-arg="${P.id}" ${L || S.cash < P.cost ? 'disabled' : ''}>${M(P.cost)}, ${P.days} Tage</button>`}</div></div>`; }).join('')}</div>`;
    },
    finance() {
      const d = S.days.at(-1), w = S.days.slice(-7), avg = w.length ? w.reduce((s, x) => s + Sim.dayProfit(x), 0) / w.length : 0;
      const N = { fuel: 'Kerosin', crew: 'Crew', fees: 'Gebühren', maint: 'Wartung', service: 'Bordservice', lease: 'Leasing', admin: 'Verwaltung', interest: 'Zinsen', marketing: 'Werbung', dividend: 'Dividende' };
      const months = []; for (const x of S.days) { const k = Sim.date(x.t - 1).toLocaleDateString('de-DE', { timeZone: 'UTC', month: 'long', year: 'numeric' }), m = months.find(q => q.k === k) || months[months.push({ k, pax: 0, flights: 0, profit: 0, days: 0 }) - 1]; m.pax += x.pax; m.flights += x.flights; m.profit += Sim.dayProfit(x); m.days++; }
      const cs = d ? Sim.COSTS.map(k => [N[k], d[k]]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]) : [], mx = cs[0]?.[1] || 1;
      return head(!d ? 'Finanzen' : avg >= 0 ? `Du verdienst ${M(avg)} am Tag` : `Du verlierst ${M(-avg)} am Tag`, d ? 'Durchschnitt der letzten sieben Tage, Käufe von Flugzeugen nicht eingerechnet.' : 'Nach dem ersten Betriebstag erscheinen hier deine Zahlen.', `<div class="tabs">${[30, 60, 365].map(n => `<button data-act="range" data-arg="${n}" aria-pressed="${range === n}">${n} Tage</button>`).join('')}</div>`)
        + `<div class="kpis num"><div><b>${M(S.cash)}</b><span>Kasse</span></div><div><b>${M(Sim.worth(S))}</b><span>Firmenwert</span></div><div><b>${M(S.loan)}</b><span>Kredit</span></div><div><b>${(Sim.fuelPrice(S)).toFixed(2).replace('.', ',')} $</b><span>Kerosin je kg</span></div></div>`
        + (S.days.length > 1 ? '<div class="two"><div><h2>Kasse</h2><div class="chart" data-chart="cash"></div></div><div><h2>Tagesergebnis</h2><div class="chart" data-chart="profit"></div></div>' + `<div><h2>Kerosinpreis je kg</h2><div class="chart" data-chart="fuel"></div></div><div><h2>Kerosin absichern</h2>${S.hedge ? `<p>Festpreis ${eur(S.hedge.price)} bis ${day(S.hedge.until)}. Der Marktpreis liegt bei ${eur(S.fuel)}.</p>` : `<p>Du sicherst dir für 60 Tage ${eur(Sim.hedgePrice(S))} je kg, 3 % über dem Marktpreis. Das lohnt sich, wenn der Preis steigt, und kostet, wenn er fällt.</p>`}<button class="primary" data-act="hedge" ${S.hedge ? 'disabled' : ''}>Festpreis sichern</button></div>` : '<div class="two">')
        + `<div><h2>Einnahmen gestern</h2>${d ? `<dl><dt>Tickets (${int(d.pax)} Gäste)</dt><dd>${M(d.tickets)}</dd><dt>Fracht</dt><dd>${M(d.cargo)}</dd>${d.charter ? `<dt>Charter</dt><dd>${M(d.charter)}</dd>` : ''}${d.bonus ? `<dt>Zielprämien</dt><dd>${M(d.bonus)}</dd>` : ''}</dl>` : '<p class="mut">Noch keine Daten.</p>'}
        <h2 style="margin-top:22px">Aktien</h2><p>${S.shares ? `${Math.round(S.shares * 100)} % der Anteile gehören Investoren, die täglich ihren Anteil am Gewinn bekommen.` : 'Verkaufe Anteile für schnelles Geld. Investoren bekommen dann täglich ihren Anteil am Gewinn.'} Rückkauf kostet 20 % mehr.</p><div class="row"><button data-act="trade" data-arg="0.1" ${S.shares >= 0.49 ? 'disabled' : ''}>10 % verkaufen für ${M(Sim.sharePrice(S, 0.1, true))}</button><button data-act="trade" data-arg="-0.1" ${S.shares < 0.1 ? 'disabled' : ''}>10 % zurückkaufen für ${M(Sim.sharePrice(S, 0.1, false))}</button></div>
        <h2 style="margin-top:22px">Kredit</h2><p>7 % Zinsen im Jahr, Rahmen ${M(Sim.creditLimit(S))}.</p><div class="row"><button data-act="loan" data-arg="5e6">5 Mio. $ leihen</button><button data-act="loan" data-arg="25e6">25 Mio. $ leihen</button><button data-act="loan" data-arg="-5e6" ${S.loan ? '' : 'disabled'}>5 Mio. $ tilgen</button></div></div>
        <div><h2>Kosten gestern</h2><div class="costs">${cs.map(([n, v]) => `<div><span>${n}</span><i style="width:${v / mx * 100}%"></i><b>${M(v)}</b></div>`).join('') || '<p class="mut">Noch keine Daten.</p>'}</div>${months.length ? `<h2 style="margin-top:22px">Monate</h2><div class="scroll"><table><thead><tr><th>Monat</th><th class="r">Flüge</th><th class="r">Gäste</th><th class="r">Ergebnis</th></tr></thead><tbody>${months.slice(-8).reverse().map(m => `<tr><td>${m.k}${m.days < 28 ? ` (${m.days} Tage)` : ''}</td><td class="r">${int(m.flights)}</td><td class="r">${int(m.pax)}</td><td class="r">${signed(m.profit)}</td></tr>`).join('')}</tbody></table></div>` : ''}</div></div>`;
    },
    company() {
      const on = S.campaign > S.t;
      const help = [['Geld verdienen', 'Teste beim Planen mehrere Ziele. Unter 600 km verlierst du Gäste an die Bahn, zwischen 1.000 und 3.000 km läuft es mit A320 und 737 am besten, darüber mit Großraumjets.'], ['Slots', 'Jeder Flughafen erlaubt dir nur eine bestimmte Zahl Starts am Tag. Mehr bekommst du durch Slotkauf, den Ausbau deiner Station oder größere Flugzeuge.'], ['Preise', 'Sind deine Flüge immer voll, sind die Tickets zu billig. „Beste Preise setzen“ rechnet das für dich aus.'], ['Drehkreuz', 'Gäste steigen an deinen Stationen zwischen deinen Strecken um, wenn der Umweg klein ist und du das Ziel nicht direkt anbindest. Viele Zubringer füllen so die Langstrecke; Lounge und Terminal verstärken das.'], ['Konkurrenz', 'Billigairlines drücken deine Economy, Premiumairlines Business und First. Verbündete zählen nicht. Montag bis Donnerstag reisen Geschäftsleute, Freitag und Sonntag Urlauber.'], ['Flotte', 'Jeder weitere Flugzeugtyp kostet täglich Schulung und Ersatzteile. Wenige Typen sind billiger als viele.'], ['Allianzen und Partner', 'Unter „Ziele“ trittst du einer Allianz bei oder gründest ab Ruf 70 eine eigene und lädst Airlines ein. Ohne Allianz gehen bis zu zwei Partnerschaften. Konkurrenten lassen sich ab genug Geld auch komplett übernehmen.'], ['Freie Flugzeuge', 'Unter „Flotte“ setzt ein Klick alle freien Flugzeuge dort ein, wo sie am meisten verdienen. Jedes Flugzeug schlägt dir auch selbst seine beste Strecke vor.'], ['Freie Flugzeuge verchartern', 'Ein Flugzeug ohne Strecke kann für sieben Tage an andere vermietet werden und verdient dann etwas mehr als seine Leasingrate.'], ['Aktien', 'Unter „Finanzen“ kannst du bis zu 49 % der Anteile verkaufen. Das bringt sofort Geld, kostet aber jeden Tag einen Teil des Gewinns.'], ['Tasten', 'Leertaste Pause, 1 bis 4 Tempo, Esc zurück zur Karte.']];
      return head(esc(S.name), `${int(S.total.flights)} Flüge, ${int(S.total.pax)} Passagiere, ${int(S.total.tons)} t Fracht, ${int(S.total.co2)} t CO₂ seit Gründung. Pünktlichkeit ${pc(S.punct ?? 0.85)}.${S.awards ? ` ${S.awards}× Airline des Jahres.` : ''}`)
        + `<div class="two"><div><h2>Betrieb</h2><label for="srv">Bordservice <span class="val" id="srvv">${['Einfach', 'Normal', 'Premium'][S.service - 1]}</span></label><input type="range" id="srv" min="1" max="3" value="${S.service}" data-input="srv"><p class="mut">Besserer Service hebt den Ruf und die Nachfrage, kostet aber je Gast.</p>
        <label for="saf">Nachhaltiger Treibstoff <span class="val" id="safv">${pc(S.saf)}</span></label><input type="range" id="saf" min="0" max="50" step="5" value="${S.saf * 100}" data-input="saf"><p class="mut">Senkt den CO₂-Ausstoß und hebt den Ruf. Bei 50 % kostet Treibstoff 80 % mehr.</p>
        <label for="wage">Löhne <span class="val" id="wagev">${pc(S.wage)}, Stimmung ${Math.round(S.morale)} / 100</span></label><input type="range" id="wage" min="80" max="125" step="5" value="${S.wage * 100}" data-input="wage"><p class="mut">Zufriedene Crews heben den Ruf. Unter 45 drohen Streiks, unter 60 fehlen manchmal Crews.</p>
        <label for="chk">Wartung ab Zustand <span class="val" id="chkv">${S.check} %</span></label><input type="range" id="chk" min="30" max="85" step="5" value="${S.check}" data-input="chk"><p class="mut">Früh warten kostet Zeit, spät warten bringt Pannen und Verspätungen.</p>
        <h2 style="margin-top:22px">Werbung</h2><p>30 Tage lang 18 % mehr Nachfrage.</p><button class="primary" data-act="campaign" ${on ? 'disabled' : ''}>${on ? 'Läuft bis ' + day(S.campaign) : `Kampagne starten für ${M(Sim.campaignCost(S))}`}</button></div>
        <div><h2>Auftritt</h2><label for="nm">Name der Airline</label><input type="text" id="nm" maxlength="24" value="${esc(S.name)}" data-change="name"><label>Farbe</label><div class="sw">${COLORS.map((c, i) => `<label><input type="radio" name="col" value="${c}" aria-label="Farbe ${i + 1}" data-change="color" ${c === S.color ? 'checked' : ''}><i style="background:${c}"></i></label>`).join('')}</div><div class="card" style="margin-top:14px">${thumb('A20N')}</div>
        <h2 style="margin-top:26px">Spielstand</h2><p>Das Spiel speichert automatisch in diesem Browser. Für ein anderes Gerät kopierst du den Spielstand als Text.</p><div class="row"><button data-act="export">Kopieren</button><button data-act="import">Einfügen</button><button class="danger" data-act="newgame">${arm === 'new' ? 'Wirklich neu anfangen?' : 'Neues Spiel'}</button></div><div id="io" hidden><label for="iot">Spielstand</label><textarea id="iot" rows="4"></textarea><button data-act="doimport" id="iob" style="margin-top:6px">Laden</button></div></div></div><h2 style="margin-top:34px">So geht’s</h2><dl class="help">${help.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`;
    },
    goals() {
      const rank = [{ name: S.name, color: S.color, value: Sim.worth(S), me: 1, n: S.routes.length, alliance: S.alliance }, ...S.rivals.map(r => ({ ...r, n: r.routes.length }))].sort((a, b) => b.value - a.value), mx = Math.max(1, rank[0].value);
      const names = [...new Set([...DATA.alliances.map(a => a.name), ...S.rivals.map(r => r.alliance), S.alliance].filter(Boolean))];
      const alli = names.map(n => { const A = Sim.allianceOf(n), m = Sim.members(S, n), mine = S.alliance === n, val = m.reduce((s, r) => s + r.value, 0) + (mine ? Sim.worth(S) : 0); return { n, A, m, mine, val, own: S.own === n }; }).sort((a, b) => b.val - a.val);
      const allianceHtml = `<h2 style="margin-top:26px">Allianzen</h2><p class="mut">Mitglieder zählen nicht als Konkurrenz, bringen Umsteiger und greifen deine Strecken nicht an. Dafür zahlst du einen Tagesbeitrag.${S.alliance ? ` Du bist in ${esc(S.alliance)}, Beitrag ${M(Sim.allianceFee(S))} am Tag.` : ''}</p>
        ${alli.map(a => `<div class="card" style="margin-bottom:10px"><div class="row"><span class="sign" style="background:${a.A?.color || S.color};color:#fff">${esc(a.n)}</span><b>${M(a.val)}</b>${a.mine ? '<span class="good">Deine Allianz</span>' : ''}</div><span>${a.A ? a.A.text : 'Von dir gegründet.'} ${a.A ? `Ruf ab ${a.A.rep}.` : ''}</span><span>${a.m.map(r => `<button class="lnk" data-act="rival" data-arg="${r.name}">${esc(r.name)}</button>`).join(', ') || 'noch ohne Mitglieder'}</span><div class="row">${a.mine ? `<button class="danger" data-act="leavealliance">${arm === 'leave' ? 'Wirklich austreten?' : 'Austreten'}</button>` : S.alliance ? '' : `<button class="primary" data-act="join" data-arg="${a.n}" ${S.rep < (a.A?.rep ?? 50) || S.routes.length < 3 ? 'disabled' : ''}>Beitreten (${M(Sim.joinCost(S, a.n))})</button>`}</div></div>`).join('')}
        ${S.alliance ? '' : `<div class="row" style="margin-top:8px"><input type="text" id="aln" maxlength="24" placeholder="Name deiner Allianz" style="max-width:260px"><button data-act="found" ${S.rep < 70 || S.cash < 25e6 ? 'disabled' : ''}>Gründen (25 Mio. $, Ruf 70)</button></div>`}`;
      return head(`Platz ${rank.findIndex(r => r.me) + 1} von ${rank.length}`, 'Gemessen am Firmenwert: Kasse und Flugzeuge minus Kredit. Jede Airline lässt sich antippen: Dann siehst du ihr Netz auf der Karte und kannst Partnerschaft, Einladung oder Übernahme anbieten.')
        + `<div class="two"><div><h2>Rangliste</h2>${rank.map((r, i) => `<div style="padding:8px 0"><b>${i + 1}. ${r.me ? esc(r.name) : `<button class="lnk" data-act="rival" data-arg="${r.name}">${esc(r.name)}</button>`}</b>${r.alliance ? `<small class="mut"> ${esc(r.alliance)}</small>` : ''} <span style="float:right" class="num">${M(r.value)}, ${r.n} Strecken</span><span class="bar" style="display:block;height:12px"><i style="width:${Math.max(0, r.value) / mx * 100}%;background:${r.me ? 'var(--ink)' : '#8fb0b5'}"></i></span></div>`).join('')}
        ${allianceHtml}<h2 style="margin-top:26px">Ziele</h2>${Sim.GOALS.map(g => { const ok = S.goals.includes(g.id), v = Math.min(g.val(S), g.max); return `<div style="padding:7px 0"><b>${ok ? '✓ ' : ''}${g.text}</b> <span style="float:right" class="mut num">${ok ? 'erreicht' : g.max > 1 ? `${int(v)} / ${int(g.max)}` : M(g.cash)}</span><span class="bar" style="display:block"><i style="width:${ok ? 100 : Sim.clamp(v / g.max, 0, 1) * 100}%"></i></span></div>`; }).join('')}</div>
        <div class="news"><h2>Meldungen</h2>${S.news.slice(0, 30).map(n => `<p><small>${day(n.t)}, ${hhmm(n.t)}</small><span class="${n.tone === 'bad' ? 'bad' : ''}">${esc(n.text)}</span></p>`).join('')}</div></div>`;
    },
  };

  function render() {
    const act = document.activeElement?.id, pan = $('panel'), sh = $('sheet'); chrome();
    const isMap = view === 'map', html = isMap ? sheetHtml() : '';
    if (isMap && sel && !html) sel = null;
    if (isMap && plan && !plan.b) adviceT = -1e9;
    pan.hidden = isMap; if (isMap) pan.innerHTML = ''; else { const y = pan._v === view ? pan.scrollTop : 0; pan.innerHTML = `<div class="wrap">${VIEWS[view]()}</div>`; pan.scrollTop = y; } pan._v = view;
    const k = JSON.stringify([plan, sel]), y = sh._k === k ? sh.scrollTop : 0; sh.hidden = !html; sh.innerHTML = html; sh.scrollTop = y; sh._k = k;
    $('nav').querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    $('stage').classList.toggle('sheeted', !!html); const nar = innerWidth <= 760; map.setInset(html && !nar ? 380 : 0, html && nar ? $('stage').clientHeight * 0.6 : 0);
    for (const c of document.querySelectorAll('canvas[data-plane]')) Scene.portrait(c, DATA.byType[c.dataset.plane], S.color, S.name);
    for (const c of document.querySelectorAll('[data-chart]')) chart(c);
    if (act) $(act)?.focus({ preventScroll: true }); live();
  }

  // ---------- Diagramme ----------
  function chart(box) {
    const kind = box.dataset.chart, ds = S.days.slice(-range), W = box.clientWidth, H = 210, L = 84, B = 24, T = 10; if (!W) return;
    const area = kind !== 'profit', F = kind === 'fuel' ? eur : M, val = d => kind === 'cash' ? d.cash : kind === 'fuel' ? d.fp ?? S.fuel : Sim.dayProfit(d), vs = ds.map(val); let lo = Math.min(0, ...vs), hi = Math.max(0, ...vs); if (hi === lo) hi = lo + 1;
    const raw = (hi - lo) / 3, mag = 10 ** Math.floor(Math.log10(raw)), st = [1, 2, 5, 10].map(x => x * mag).find(x => x >= raw); lo = Math.floor(lo / st) * st; hi = Math.ceil(hi / st) * st;
    const n = ds.length, X = i => L + (W - L - 8) * (area ? i / Math.max(1, n - 1) : (i + 0.5) / n), Y = v => T + (H - T - B) * (hi - v) / (hi - lo);
    let g = ''; for (let v = lo; v <= hi + st / 2; v += st) g += `<line x1="${L}" x2="${W}" y1="${Y(v)}" y2="${Y(v)}" stroke="${Math.abs(v) < st / 9 ? '#7d9498' : '#dfe7e8'}"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${F(Math.abs(v) < st / 9 ? 0 : v)}</text>`;
    const sd = t => Sim.date(t - 1).toLocaleDateString('de-DE', { timeZone: 'UTC', day: 'numeric', month: 'short' }), bw = Math.max(1, Math.min(22, (W - L - 8) / n - 2));
    if (area) { const p = vs.map((v, i) => `${X(i)},${Y(v)}`).join(' '); g += `<polygon points="${X(0)},${Y(0)} ${p} ${X(n - 1)},${Y(0)}" fill="#2a78d6" opacity=".14"/><polyline points="${p}" fill="none" stroke="#2a78d6" stroke-width="2"/>`; }
    else vs.forEach((v, i) => { const y0 = Y(0), y1 = Y(v), h = Math.max(1, Math.abs(y1 - y0)), r = Math.min(4, bw / 2, h), s = v < 0 ? -1 : 1; g += `<path d="M${X(i) - bw / 2} ${y0}V${y0 - s * (h - r)}q0 ${-s * r} ${r} ${-s * r}h${bw - 2 * r}q${r} 0 ${r} ${s * r}V${y0}z" fill="${v < 0 ? '#d9483b' : '#2a78d6'}"/>`; });
    g += `<text x="${L}" y="${H - 5}">${sd(ds[0].t)}</text><text x="${W - 4}" y="${H - 5}" text-anchor="end">${sd(ds[n - 1].t)}</text><line class="cur" y1="${T}" y2="${H - B}" stroke="#0c2a30" visibility="hidden"/>`;
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${{ cash: 'Kassenstand', profit: 'Tagesergebnis', fuel: 'Kerosinpreis' }[kind]}, zuletzt ${F(vs.at(-1))}">${g}</svg><div class="tip" hidden></div>`;
    const tip = box.querySelector('.tip'), cur = box.querySelector('.cur');
    box.onpointermove = e => { const x = e.clientX - box.getBoundingClientRect().left; let i = area ? Math.round((x - L) / (W - L - 8) * (n - 1)) : Math.floor((x - L) / (W - L - 8) * n); i = Sim.clamp(i, 0, n - 1); tip.hidden = false; tip.textContent = `${sd(ds[i].t)}: ${F(vs[i])}`; tip.style.left = Sim.clamp(X(i), 95, W - 95) + 'px'; cur.setAttribute('x1', X(i)); cur.setAttribute('x2', X(i)); cur.setAttribute('visibility', 'visible'); };
    box.onpointerleave = () => { tip.hidden = true; cur.setAttribute('visibility', 'hidden'); };
  }

  // ---------- Aktionen ----------
  function go(v) { view = v; if (v !== 'plane') draft = null; plan = null; }
  const twice = (k, f) => { if (arm === k) { arm = null; f(); } else { arm = k; render(); setTimeout(() => { if (arm === k) { arm = null; if (playing) render(); } }, 3500); } };
  function getRoute(key) { // vorhandene Strecke oder die geplante eröffnen
    if (key) return route(key); const r = Sim.openRoute(S, plan.a, plan.b); if (!r.ok) { toast(r.msg, 'bad'); return null; } plan = null; sel = { kind: 'route', id: r.route.id }; return r.route;
  }
  const ACT = {
    view: v => { go(v); if (v === 'map') sel = null; render(); }, speed: v => { speed = +v; chrome(); }, zoom: v => map.zoom(+v), home: () => map.focus(S.hub, 3600), layer: k => { map.layers[k] = !map.layers[k]; chrome(); },
    closesheet: () => { plan = sel = null; render(); }, cancelplan: () => { plan = null; render(); },
    startplan: () => { go('map'); sel = null; plan = { a: S.hub }; render(); }, planfrom: a => { sel = null; plan = { a }; render(); },
    selroute: id => { go('map'); sel = { kind: 'route', id: +id }; const r = route(id); render(); map.frame(r.a, r.b); }, selap: c => { go('map'); sel = { kind: 'airport', id: c }; render(); map.focus(c, 4200); },
    openonly: () => { if (getRoute()) render(); },
    deploy: arg => { const [id, k] = arg.split('|'), r = getRoute(k); if (r) done(Sim.assign(S, +id, r.id), `${byId(id).reg} fliegt jetzt ${r.a} – ${r.b}.`); },
    leasefor: arg => { const [t, k] = arg.split('|'), T = DATA.byType[t], need = Sim.leaseDay(T) * 30 + (k ? 0 : Sim.routeCost(plan.a, plan.b)); if (S.cash < need) return toast(`Dafür fehlen ${M(need - S.cash)}.`, 'bad'); const r = getRoute(k); if (r) done(Sim.acquire(S, t, 'lease', { route: r.id, km: Sim.dist(r.a, r.b) }), `${T.name} kommt in 6 Stunden und startet automatisch.`); },
    closeroute: id => twice('cr' + id, () => { done(Sim.closeRoute(S, +id), 'Strecke eingestellt.'); }), station: c => done(Sim.upgradeStation(S, c)),
    plane: id => { go('plane'); planeId = +id; draft = null; render(); }, tab: t => { tab = t; render(); }, filter: f => { filter = f; render(); }, range: n => { range = +n; render(); },
    showmap: id => { const p = byId(id); go('map'); sel = { kind: 'plane', id: p.id }; render(); p.phase === 'fly' ? map.follow(p) : map.focus(p.at, 4200); },
    lease: t => done(Sim.acquire(S, t, 'lease'), `${DATA.byType[t].name} geleast, Lieferung in 6 Stunden.`), buy: t => done(Sim.acquire(S, t, 'buy'), `${DATA.byType[t].name} gekauft, Lieferung morgen.`), used: i => done(Sim.buyUsed(S, +i), 'Gebrauchtes Flugzeug gekauft.'),
    sell: id => twice('sell' + id, () => { done(Sim.sell(S, +id)); }), service: id => done(Sim.service(S, +id), 'Das Flugzeug geht in die Wartung.'),
    refit: id => { const r = Sim.refit(S, +id, draft.biz, draft.first); draft = null; done(r, 'Umbau beauftragt.'); },
    campaign: () => done(Sim.campaign(S)), loan: v => done(Sim.borrow(S, +v)),
    export: () => { const t = JSON.stringify(S), show = () => { $('io').hidden = false; $('iob').hidden = true; $('iot').value = t; $('iot').select(); }; navigator.clipboard?.writeText(t).then(() => toast('Spielstand kopiert.'), show) ?? show(); },
    import: () => { $('io').hidden = false; $('iob').hidden = false; $('iot').value = ''; $('iot').focus(); },
    doimport: () => { try { S = Sim.load($('iot').value); save(); go('map'); sel = null; map.jump(S.hub, 3000); render(); toast('Spielstand geladen.'); } catch { toast('Dieser Text ist kein gültiger Spielstand.', 'bad'); } },
    slots: c => done(Sim.buySlots(S, c), `10 weitere Slots in ${c}.`), sort: k => { sort = k; render(); }, fleetf: k => { fleetF = k; render(); }, boardf: k => { boardF = k; render(); },
    best: id => { const l = id === 'all' ? S.routes.filter(r => S.fleet.some(p => p.route === r.id && p.seats[0])) : [route(id)]; for (const r of l) r.price = Sim.bestPrice(S, r); toast(l.length === 1 ? 'Preise angepasst.' : `Preise auf ${l.length} Strecken angepasst.`); render(); },
    job: id => done(Sim.acceptJob(S, +id), 'Auftrag angenommen.'), planjob: arg => { const [a, b] = arg.split('|'); go('map'); sel = null; plan = { a, b }; render(); map.frame(a, b); },
    research: id => done(Sim.research(S, id), 'Entwicklung gestartet.'), hedge: () => done(Sim.hedge(S), 'Festpreis gesichert.'),
    partner: n => S.partners.includes(n) ? twice('pa' + n, () => { done(Sim.partner(S, n)); }) : done(Sim.partner(S, n), `${n} ist jetzt dein Partner.`), take: n => twice('ta' + n, () => { done(Sim.takeover(S, n), `${n} gehört jetzt dir.`); }),
    rival: n => { go('map'); sel = { kind: 'rival', id: n }; render(); const r = S.rivals.find(q => q.name === n); if (r) map.focus(r.hub, 1400); },
    join: n => done(Sim.joinAlliance(S, n), `Willkommen bei ${n}.`), leavealliance: () => twice('leave', () => { done(Sim.leaveAlliance(S)); }), found: () => done(Sim.foundAlliance(S, $('aln')?.value), 'Allianz gegründet. Lade Airlines über die Rangliste ein.'),
    invite: n => { const r = Sim.invite(S, n); done(r, r.ok ? (r.yes ? `${n} nimmt die Einladung an.` : `${n} lehnt ab.`) : ''); },
    charter: id => done(Sim.charter(S, +id), 'Das Flugzeug ist für 7 Tage verchartert.'), trade: v => done(Sim.trade(S, +v)), sethub: c => done(Sim.setHub(S, c)),
    decide: k => { const r = Sim.decide(S, k); $('dialog').hidden = true; $('dialog').innerHTML = ''; if (r.ok) toast(r.msg); render(); },
    auto: () => { const m = Sim.autoAssign(S); toast(m.length ? `${m.length} Flugzeug${m.length > 1 ? 'e' : ''} eingesetzt: ${m.map(([p, r]) => `${p.reg} auf ${r.a} – ${r.b}`).join(', ')}` : 'Kein freies Flugzeug passt auf eine deiner Strecken.', m.length ? '' : 'bad'); render(); },
    advice: i => { const a = adv[+i]; if (!a) return; if (a.act === 'auto') return ACT.auto(); if (a.plan) return ACT.planjob(a.plan.join('|')); if (a.route) return ACT.selroute(a.route); ACT.view(a.view); },
    pickto: b => { plan = { a: plan?.a || S.hub, b }; render(); map.frame(plan.a, b); },
    newgame: () => twice('new', () => newGame()),
  };
  document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) ACT[b.dataset.act](b.dataset.arg); });
  const label = (id, t) => { $(id).textContent = t; };
  document.addEventListener('input', e => {
    const el = e.target, v = +el.value; switch (el.dataset.input) {
      case 'price': { const [id, c] = el.dataset.arg.split('|'), r = route(id); r.price[c] = v / 100; label('pv' + c, `${int(Sim.fare(Sim.dist(r.a, r.b), c) * r.price[c])} $, ${int(Sim.demand(S, r.a, r.b, r.price)[c])} Gäste/Tag`); break; }
      case 'cab': { const p = byId(planeId); draft[el.dataset.arg] = v; const s = Sim.makeSeats(Sim.ty(p), draft.biz, draft.first); label('bizv', draft.biz + ' Sitze'); label('fstv', draft.first + ' Sitze'); $('cabsum').innerHTML = `<b>${seatsTxt(s)}</b><br>Umbau ${M(Sim.refitCost(p, s))}, dauert etwa einen halben Tag.`; $('refit').disabled = s.join() === p.seats.join(); break; }
      case 'wage': S.wage = v / 100; label('wagev', `${v} %, Stimmung ${Math.round(S.morale)} / 100`); break; case 'srv': S.service = v; label('srvv', ['Einfach', 'Normal', 'Premium'][v - 1]); break; case 'saf': S.saf = v / 100; label('safv', v + ' %'); break; case 'chk': S.check = v; label('chkv', v + ' %'); break;
      case 'search': { const q = el.value.trim().toLowerCase(); for (const r of $('aplist').tBodies[0].rows) r.hidden = !(r.textContent + DATA.byCode[r.dataset.arg].name).toLowerCase().includes(q); }
    }
  });
  document.addEventListener('change', e => {
    const el = e.target; switch (el.dataset.change) {
      case 'plana': case 'planb': { const n = { ...plan, [el.dataset.change[4]]: el.value }; if (n.a === n.b) toast('Start und Ziel sind gleich.', 'bad'); else { plan = n; n.b ? map.frame(n.a, n.b) : map.focus(n.a, 3000); } render(); break; }
      case 'assign': done(Sim.assign(S, +el.dataset.arg, +el.value || null), el.value ? 'Einsatz geändert.' : 'Das Flugzeug parkt nach der Landung.'); break;
      case 'auto': route(el.dataset.arg).auto = el.checked; break; case 'nick': byId(el.dataset.arg).nick = el.value.trim(); break; // kein Neuzeichnen: sonst geht der Klick verloren, der das Feld verlässt
      case 'name': S.name = el.value.trim() || S.name; $('airline').textContent = S.name; break; case 'color': S.color = el.value; render();
    }
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.matches?.('tr[data-act]')) return e.target.click();
    if (!playing || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input[type=text],textarea,select')) return;
    if (e.key === ' ' && !e.target.closest('button,input')) { e.preventDefault(); ACT.speed(speed ? 0 : ACT.last || 1); }
    else if (/^[0-4]$/.test(e.key)) ACT.speed(+e.key); else if (e.key === 'Escape') { if (view !== 'map') ACT.view('map'); else ACT.closesheet(); }
    if (speed) ACT.last = speed;
  });
  addEventListener('resize', () => playing && render());


  // ---------- Neues Spiel und Speichern ----------
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* Speicher gesperrt: Spiel läuft weiter */ } }
  function newGame() {
    playing = false; go('map'); sel = null; S = Sim.create({}); map.jump('FRA', 2600); render(); const d = $('dialog'), hubs = DATA.airports.filter(a => a.size >= 4);
    d.hidden = false; d.innerHTML = `<form><canvas id="intro"></canvas><div class="in"><h1>Gründe deine Airline</h1><label for="gn">Name</label><input type="text" id="gn" maxlength="24" value="Aero Germania"><label for="gh">Heimatflughafen</label><select id="gh">${hubs.sort((a, b) => a.city.localeCompare(b.city, 'de')).map(a => `<option value="${a.code}" ${a.code === 'FRA' ? 'selected' : ''}>${a.city} (${a.code}), Größe ${a.size}</option>`).join('')}</select>
      <label>Farbe</label><div class="sw">${COLORS.map((c, i) => `<label><input type="radio" name="gc" value="${c}" aria-label="Farbe ${i + 1}" ${i ? '' : 'checked'}><i style="background:${c}"></i></label>`).join('')}</div>
      <label>Schwierigkeit</label><div class="sw">${Object.entries(Sim.MODES).map(([k, m]) => `<label><input type="radio" name="gm" value="${k}" ${k === 'normal' ? 'checked' : ''}><span>${m.name}, ${M(m.cash)}</span></label>`).join('')}</div>
      <button class="primary" style="width:100%;margin-top:20px;font-size:18px">Betrieb starten</button></div></form>`;
    const f = d.querySelector('form'); f.oninput = () => { S.name = $('gn').value || 'Airline'; S.color = f.gc.value; };
    f.onsubmit = e => { e.preventDefault(); S = Sim.create({ name: $('gn').value.trim() || 'Meine Airline', hub: $('gh').value, color: f.gc.value, mode: f.gm.value }); d.hidden = true; d.innerHTML = ''; begin(); toast('Leg zuerst eine Strecke an: unten auf „Neue Strecke“.'); save(); };
  }
  function begin() { playing = true; lastNews = S.news[0]; lastDay = Math.floor(S.t / Sim.DAY); map.jump(S.hub, 3000); speed = 1; render(); }
  function askDecision() { // offene Entscheidung anzeigen, Spiel hält an
    const d = S.decision, box = $('dialog'); if (!box.hidden) return; speed = 0; chrome();
    box.hidden = false; box.innerHTML = `<form><div class="in"><span class="sign">Entscheidung</span><h1 style="margin-top:8px">${esc(d.text)}</h1><div class="row" style="margin-top:18px"><button type="button" class="primary grow" data-act="decide" data-arg="a">${esc(d.a)}</button><button type="button" class="grow" data-act="decide" data-arg="b">${esc(d.b)}</button></div></div></form>`;
    box.querySelector('form').onsubmit = e => e.preventDefault();
  }
  function gameOver() { playing = false; const d = $('dialog'); d.hidden = false; d.innerHTML = `<form><div class="in"><h1>${esc(S.name)} ist insolvent</h1><p style="margin-top:12px">Das Konto war 30 Tage im Minus. Du hast ${int(S.total.pax)} Passagiere auf ${int(S.total.flights)} Flügen befördert.</p><button class="primary">Neu gründen</button></div></form>`; try { localStorage.removeItem(KEY); } catch { /* egal */ } d.querySelector('form').onsubmit = e => { e.preventDefault(); newGame(); }; }

  // ---------- Bildschleife ----------
  let prev = performance.now(), liveT = 0;
  const land = (a, b) => map.isLand(a, b);
  function scenes() {
    const still = calm || !speed;
    for (const c of document.querySelectorAll('canvas[data-scene]')) {
      const k = c.dataset.scene; if (k === 'airport') { Scene.airport(c, S, c.dataset.arg, clock, land, still); continue; }
      const p = byId(c.dataset.arg); if (!p) continue; const env = Scene.flightEnv(S, p, clock, scroll, land, still);
      k === 'aussen' ? Scene.exterior(c, S, p, env) : k === 'cockpit' ? Scene.cockpit(c, S, p, env) : Scene.cabin(c, S, p, env, draft ? Sim.makeSeats(Sim.ty(p), draft.biz, draft.first) : p.seats);
    }
    if ($('intro')) { const p = S.fleet[0], env = { fly: true, f: 0.5, km: 3000, alt: 0.7, lat: 48, lon: 11, t: S.t, sun: 0.5, land: true, wx: null, city: 0, clock, scroll, still: calm }; Scene.exterior($('intro'), S, p, env); }
  }
  function frame(now) {
    const dt = Math.min(0.1, (now - prev) / 1000); prev = now;
    if (playing && speed) { Sim.step(S, dt * SPEEDS[speed]); if (S.over) gameOver(); else if (S.decision) askDecision(); }
    const p = view === 'plane' ? byId(planeId) : sel?.kind === 'plane' ? byId(sel.id) : null, intro = !playing && $('intro');
    if (!calm && (speed || intro)) { clock += dt; if (intro || p?.phase === 'fly') scroll += dt * 420; }
    if (view === 'map') map.draw(S, { sel, plan, anim: !calm && speed > 0 }, dt);
    scenes();
    if (now - liveT > 250) { liveT = now; live(); const d = Math.floor(S.t / Sim.DAY); if (playing && d !== lastDay) { lastDay = d; save(); const a = document.activeElement; if (!pressing && !(a && /INPUT|SELECT|TEXTAREA/.test(a.tagName) && a.closest('#panel,#sheet')) && $('io')?.hidden !== false) render(); } }
    requestAnimationFrame(frame);
  }
  let pressing = false; addEventListener('pointerdown', () => { pressing = true; }, true); for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => { setTimeout(() => { pressing = false; }, 60); }, true);
  addEventListener('pagehide', () => playing && save()); document.addEventListener('visibilitychange', () => document.hidden && playing && save());
  function start(d) {
    let raw = d?.save; try { raw ||= localStorage.getItem(KEY); } catch { /* gesperrt */ }
    try { if (raw) { S = Sim.load(raw); begin(); } } catch { S = null; }
    if (!S) newGame(); requestAnimationFrame(frame);
  }
  window.claude?.hot?.snapshot?.(() => playing ? { save: JSON.stringify(S) } : {});
  window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data);
  document.fonts?.ready.then(() => S && render());
}

// Stammdaten: Flughäfen, Flugzeugtypen, Konkurrenten, Ziele.
const DATA = (() => {
  // Code|Name|Stadt|Land|Breite|Länge|Größe 1–10|längste Bahn (m)
  const airports = `
FRA|Frankfurt am Main|Frankfurt|Deutschland|50.03|8.57|9|4000
MUC|Franz Josef Strauß|München|Deutschland|48.35|11.79|8|4000
BER|Berlin Brandenburg|Berlin|Deutschland|52.36|13.50|7|4000
HAM|Helmut Schmidt|Hamburg|Deutschland|53.63|9.99|6|3666
DUS|Düsseldorf|Düsseldorf|Deutschland|51.29|6.77|6|3000
CGN|Köln/Bonn|Köln|Deutschland|50.87|7.14|4|3815
STR|Stuttgart|Stuttgart|Deutschland|48.69|9.22|4|3345
HAJ|Hannover|Hannover|Deutschland|52.46|9.69|3|3800
LEJ|Leipzig/Halle|Leipzig|Deutschland|51.42|12.24|3|3600
NUE|Albrecht Dürer|Nürnberg|Deutschland|49.50|11.08|3|2700
VIE|Schwechat|Wien|Österreich|48.11|16.57|7|3600
SZG|W. A. Mozart|Salzburg|Österreich|47.79|13.00|2|2750
INN|Innsbruck|Innsbruck|Österreich|47.26|11.34|2|2000
ZRH|Zürich|Zürich|Schweiz|47.46|8.55|7|3700
GVA|Genf|Genf|Schweiz|46.24|6.11|5|3900
LHR|Heathrow|London|Großbritannien|51.47|-0.45|10|3902
LCY|London City|London|Großbritannien|51.51|0.05|4|1508
MAN|Manchester|Manchester|Großbritannien|53.35|-2.28|6|3050
EDI|Edinburgh|Edinburgh|Großbritannien|55.95|-3.37|4|2556
DUB|Dublin|Dublin|Irland|53.42|-6.27|6|3110
CDG|Charles de Gaulle|Paris|Frankreich|49.01|2.55|10|4200
NCE|Côte d’Azur|Nizza|Frankreich|43.66|7.22|5|2960
LYS|Saint-Exupéry|Lyon|Frankreich|45.73|5.08|4|4000
AMS|Schiphol|Amsterdam|Niederlande|52.31|4.76|9|3800
BRU|Zaventem|Brüssel|Belgien|50.90|4.48|6|3638
MAD|Barajas|Madrid|Spanien|40.47|-3.57|9|4100
BCN|El Prat|Barcelona|Spanien|41.30|2.08|8|3350
PMI|Son Sant Joan|Palma|Spanien|39.55|2.74|6|3270
AGP|Costa del Sol|Málaga|Spanien|36.67|-4.50|5|3200
TFS|Teneriffa Süd|Teneriffa|Spanien|28.04|-16.57|4|3200
LIS|Humberto Delgado|Lissabon|Portugal|38.77|-9.13|7|3705
OPO|Francisco Sá Carneiro|Porto|Portugal|41.24|-8.68|4|3480
FCO|Fiumicino|Rom|Italien|41.80|12.25|8|3900
MXP|Malpensa|Mailand|Italien|45.63|8.72|7|3920
VCE|Marco Polo|Venedig|Italien|45.51|12.35|4|3300
NAP|Capodichino|Neapel|Italien|40.88|14.29|4|2628
CTA|Fontanarossa|Catania|Italien|37.47|15.07|3|2436
ATH|Eleftherios Venizelos|Athen|Griechenland|37.94|23.94|6|4000
HER|Nikos Kazantzakis|Heraklion|Griechenland|35.34|25.18|3|2714
CPH|Kastrup|Kopenhagen|Dänemark|55.62|12.66|6|3600
ARN|Arlanda|Stockholm|Schweden|59.65|17.92|6|3301
OSL|Gardermoen|Oslo|Norwegen|60.19|11.10|6|3600
TOS|Langnes|Tromsø|Norwegen|69.68|18.92|2|2447
HEL|Vantaa|Helsinki|Finnland|60.32|24.96|5|3500
KEF|Keflavík|Reykjavík|Island|63.99|-22.62|4|3065
WAW|Chopin|Warschau|Polen|52.17|20.97|6|3690
KRK|Johannes Paul II.|Krakau|Polen|50.08|19.78|4|2550
PRG|Václav Havel|Prag|Tschechien|50.10|14.26|5|3715
BUD|Ferenc Liszt|Budapest|Ungarn|47.44|19.26|5|3707
OTP|Henri Coandă|Bukarest|Rumänien|44.57|26.09|5|3500
SOF|Wassil Lewski|Sofia|Bulgarien|42.70|23.41|3|3600
ZAG|Franjo Tuđman|Zagreb|Kroatien|45.74|16.07|3|3252
IST|Istanbul|Istanbul|Türkei|41.26|28.74|10|4100
AYT|Antalya|Antalya|Türkei|36.90|30.80|6|3400
RIX|Riga|Riga|Lettland|56.92|23.97|3|3200
TBS|Schota Rustaweli|Tiflis|Georgien|41.67|44.95|3|3000
CAI|Kairo|Kairo|Ägypten|30.12|31.41|6|4000
HRG|Hurghada|Hurghada|Ägypten|27.18|33.80|3|4000
CMN|Mohammed V|Casablanca|Marokko|33.37|-7.59|5|3720
RAK|Menara|Marrakesch|Marokko|31.61|-8.04|3|3100
ALG|Houari Boumediene|Algier|Algerien|36.69|3.22|4|3500
LOS|Murtala Muhammed|Lagos|Nigeria|6.58|3.32|5|3900
ACC|Kotoka|Accra|Ghana|5.61|-0.17|3|3403
DSS|Blaise Diagne|Dakar|Senegal|14.67|-17.07|3|3500
ADD|Bole|Addis Abeba|Äthiopien|8.98|38.80|5|3800
NBO|Jomo Kenyatta|Nairobi|Kenia|-1.32|36.93|5|4117
JNB|O. R. Tambo|Johannesburg|Südafrika|-26.14|28.25|7|4418
CPT|Kapstadt|Kapstadt|Südafrika|-33.97|18.60|5|3201
MRU|Sir Seewoosagur Ramgoolam|Mauritius|Mauritius|-20.43|57.68|3|3370
DXB|Dubai International|Dubai|VAE|25.25|55.36|10|4447
DOH|Hamad|Doha|Katar|25.27|51.61|8|4850
RUH|König Chalid|Riad|Saudi-Arabien|24.96|46.70|6|4205
TLV|Ben Gurion|Tel Aviv|Israel|32.01|34.89|5|4062
DEL|Indira Gandhi|Delhi|Indien|28.57|77.10|9|4430
BOM|Chhatrapati Shivaji|Mumbai|Indien|19.09|72.87|8|3448
BLR|Kempegowda|Bengaluru|Indien|13.20|77.71|6|4000
CMB|Bandaranaike|Colombo|Sri Lanka|7.18|79.88|3|3350
MLE|Velana|Malé|Malediven|4.19|73.53|3|3400
BKK|Suvarnabhumi|Bangkok|Thailand|13.69|100.75|8|4000
HKT|Phuket|Phuket|Thailand|8.11|98.32|4|3000
SIN|Changi|Singapur|Singapur|1.36|103.99|9|4000
KUL|Kuala Lumpur|Kuala Lumpur|Malaysia|2.75|101.71|7|4124
CGK|Soekarno-Hatta|Jakarta|Indonesien|-6.13|106.66|8|3660
DPS|Ngurah Rai|Denpasar|Indonesien|-8.75|115.17|5|3000
MNL|Ninoy Aquino|Manila|Philippinen|14.51|121.02|7|3737
SGN|Tan Son Nhat|Ho-Chi-Minh-Stadt|Vietnam|10.82|106.65|6|3800
HAN|Noi Bai|Hanoi|Vietnam|21.22|105.81|5|3800
HKG|Chek Lap Kok|Hongkong|China|22.31|113.91|9|3800
CAN|Baiyun|Guangzhou|China|23.39|113.30|8|3800
PVG|Pudong|Shanghai|China|31.14|121.81|9|4000
PEK|Capital|Peking|China|40.08|116.58|9|3810
CTU|Tianfu|Chengdu|China|30.31|104.44|7|4000
TPE|Taoyuan|Taipeh|Taiwan|25.08|121.23|7|3660
ICN|Incheon|Seoul|Südkorea|37.46|126.44|9|4000
HND|Haneda|Tokio|Japan|35.55|139.78|10|3360
KIX|Kansai|Osaka|Japan|34.43|135.24|6|4000
CTS|New Chitose|Sapporo|Japan|42.78|141.69|4|3000
ALA|Almaty|Almaty|Kasachstan|43.35|77.04|4|4500
TAS|Islom Karimov|Taschkent|Usbekistan|41.26|69.28|3|4000
SYD|Kingsford Smith|Sydney|Australien|-33.95|151.18|8|3962
MEL|Tullamarine|Melbourne|Australien|-37.67|144.84|7|3657
BNE|Brisbane|Brisbane|Australien|-27.38|153.12|5|3560
PER|Perth|Perth|Australien|-31.94|115.97|5|3444
AKL|Auckland|Auckland|Neuseeland|-37.01|174.79|5|3635
NAN|Nadi|Nadi|Fidschi|-17.76|177.44|2|3206
PPT|Faa’a|Papeete|Fr.-Polynesien|-17.56|-149.61|2|3420
HNL|Daniel K. Inouye|Honolulu|USA|21.32|-157.92|5|3753
ATL|Hartsfield-Jackson|Atlanta|USA|33.64|-84.43|10|3776
JFK|John F. Kennedy|New York|USA|40.64|-73.78|10|4423
BOS|Logan|Boston|USA|42.36|-71.01|6|3073
IAD|Dulles|Washington|USA|38.95|-77.46|6|3505
MIA|Miami|Miami|USA|25.79|-80.29|8|3962
MCO|Orlando|Orlando|USA|28.43|-81.31|6|3659
ORD|O’Hare|Chicago|USA|41.98|-87.90|9|3962
DFW|Dallas/Fort Worth|Dallas|USA|32.90|-97.04|9|4085
DEN|Denver|Denver|USA|39.86|-104.67|8|4877
LAS|Harry Reid|Las Vegas|USA|36.08|-115.15|7|4424
SEA|Seattle-Tacoma|Seattle|USA|47.45|-122.31|7|3627
SFO|San Francisco|San Francisco|USA|37.62|-122.38|8|3618
LAX|Los Angeles|Los Angeles|USA|33.94|-118.41|10|3939
ANC|Ted Stevens|Anchorage|USA|61.17|-149.99|3|3780
YYZ|Pearson|Toronto|Kanada|43.68|-79.63|8|3389
YUL|Trudeau|Montreal|Kanada|45.47|-73.74|5|3353
YVR|Vancouver|Vancouver|Kanada|49.19|-123.18|6|3505
MEX|Benito Juárez|Mexiko-Stadt|Mexiko|19.44|-99.07|7|3963
CUN|Cancún|Cancún|Mexiko|21.04|-86.87|6|3500
HAV|José Martí|Havanna|Kuba|22.99|-82.41|3|4000
PUJ|Punta Cana|Punta Cana|Dom. Republik|18.57|-68.36|4|3110
PTY|Tocumen|Panama-Stadt|Panama|9.07|-79.38|5|3050
BOG|El Dorado|Bogotá|Kolumbien|4.70|-74.15|6|3800
UIO|Mariscal Sucre|Quito|Ecuador|-0.13|-78.36|3|4098
LIM|Jorge Chávez|Lima|Peru|-12.02|-77.11|5|3507
SCL|Arturo Merino Benítez|Santiago|Chile|-33.39|-70.79|6|3800
EZE|Ezeiza|Buenos Aires|Argentinien|-34.82|-58.54|6|3300
GRU|Guarulhos|São Paulo|Brasilien|-23.43|-46.47|8|3700
GIG|Galeão|Rio de Janeiro|Brasilien|-22.81|-43.25|5|4000`.trim().split('\n').map(l => {
    const [code, name, city, country, lat, lon, size, rwy] = l.split('|');
    return { code, name, city, country, lat: +lat, lon: +lon, size: +size, rwy: +rwy };
  });

  // seats = reine Economy-Bestuhlung; burn = kg/km; price in Mio. $; ab = Sitze pro Reihe
  // len/dia (m) und eng steuern die Zeichnung der Seitenansicht.
  const types = [
    { id: 'AT76', name: 'ATR 72-600', cat: 'Regional', seats: 72, range: 1500, speed: 510, burn: 1.35, price: 14, rwy: 1300, turn: 30, ab: 4, len: 27, dia: 2.9, eng: 'prop' },
    { id: 'DH8D', name: 'Dash 8-400', cat: 'Regional', seats: 82, range: 2000, speed: 660, burn: 1.7, price: 17, rwy: 1400, turn: 30, ab: 4, len: 33, dia: 2.7, eng: 'prop' },
    { id: 'CRJ9', name: 'CRJ900', cat: 'Regional', seats: 90, range: 2850, speed: 830, burn: 2.1, price: 21, rwy: 1900, turn: 35, ab: 4, len: 36, dia: 2.7, eng: 'tail' },
    { id: 'E290', name: 'Embraer E190-E2', cat: 'Regional', seats: 110, range: 5200, speed: 840, burn: 2.0, price: 30, rwy: 1450, turn: 35, ab: 4, len: 36, dia: 3.2, eng: 'wing' },
    { id: 'BCS3', name: 'Airbus A220-300', cat: 'Kurzstrecke', seats: 145, range: 6200, speed: 850, burn: 2.2, price: 41, rwy: 1500, turn: 40, ab: 5, len: 38.7, dia: 3.7, eng: 'wing' },
    { id: 'A20N', name: 'Airbus A320neo', cat: 'Kurzstrecke', seats: 186, range: 6300, speed: 850, burn: 2.6, price: 52, rwy: 1950, turn: 45, ab: 6, len: 37.6, dia: 4.1, eng: 'wing' },
    { id: 'B38M', name: 'Boeing 737-8', cat: 'Kurzstrecke', seats: 189, range: 6500, speed: 850, burn: 2.65, price: 51, rwy: 2300, turn: 45, ab: 6, len: 39.5, dia: 4.0, eng: 'wing' },
    { id: 'A21N', name: 'Airbus A321XLR', cat: 'Kurzstrecke', seats: 232, range: 8700, speed: 850, burn: 3.15, price: 68, rwy: 2400, turn: 50, ab: 6, len: 44.5, dia: 4.1, eng: 'wing' },
    { id: 'A339', name: 'Airbus A330-900', cat: 'Langstrecke', seats: 400, range: 13300, speed: 890, burn: 5.6, price: 118, rwy: 2700, turn: 85, ab: 8, len: 63.7, dia: 5.6, eng: 'wing' },
    { id: 'B789', name: 'Boeing 787-9', cat: 'Langstrecke', seats: 390, range: 14000, speed: 910, burn: 5.3, price: 122, rwy: 2800, turn: 80, ab: 9, len: 62.8, dia: 5.8, eng: 'wing' },
    { id: 'A359', name: 'Airbus A350-900', cat: 'Langstrecke', seats: 420, range: 15300, speed: 910, burn: 5.7, price: 138, rwy: 2600, turn: 85, ab: 9, len: 66.8, dia: 6.0, eng: 'wing' },
    { id: 'A35K', name: 'Airbus A350-1000', cat: 'Langstrecke', seats: 480, range: 16100, speed: 910, burn: 6.5, price: 158, rwy: 2750, turn: 95, ab: 9, len: 73.8, dia: 6.0, eng: 'wing' },
    { id: 'B77W', name: 'Boeing 777-300ER', cat: 'Langstrecke', seats: 500, range: 13600, speed: 905, burn: 7.8, price: 145, rwy: 3050, turn: 95, ab: 10, len: 73.9, dia: 6.2, eng: 'wing' },
    { id: 'B748', name: 'Boeing 747-8', cat: 'Jumbo', seats: 600, range: 14300, speed: 915, burn: 9.8, price: 165, rwy: 3100, turn: 110, ab: 10, len: 76.3, dia: 6.5, eng: 'quad', hump: 1 },
    { id: 'A388', name: 'Airbus A380-800', cat: 'Jumbo', seats: 850, range: 14800, speed: 905, burn: 12.2, price: 215, rwy: 2900, turn: 130, ab: 10, len: 72.7, dia: 8.4, eng: 'quad', deck: 1 },
    // Frachter: load = Nutzlast in Tonnen, seats dient nur als Größenmaß für Betriebskosten
    { id: 'AT7F', name: 'ATR 72-600F', cat: 'Fracht', seats: 60, load: 9, range: 1700, speed: 510, burn: 1.35, price: 13, rwy: 1300, turn: 45, ab: 4, len: 27, dia: 2.9, eng: 'prop' },
    { id: 'B73F', name: 'Boeing 737-800BCF', cat: 'Fracht', seats: 120, load: 23, range: 3900, speed: 840, burn: 2.7, price: 34, rwy: 2300, turn: 60, ab: 6, len: 39.5, dia: 4.0, eng: 'wing' },
    { id: 'A33F', name: 'Airbus A330-200F', cat: 'Fracht', seats: 230, load: 68, range: 7400, speed: 870, burn: 5.8, price: 88, rwy: 2700, turn: 100, ab: 8, len: 58.8, dia: 5.6, eng: 'wing' },
    { id: 'B77F', name: 'Boeing 777F', cat: 'Fracht', seats: 290, load: 102, range: 9200, speed: 900, burn: 7.3, price: 128, rwy: 2900, turn: 115, ab: 10, len: 63.7, dia: 6.2, eng: 'wing' },
    { id: 'B74F', name: 'Boeing 747-8F', cat: 'Fracht', seats: 370, load: 134, range: 8100, speed: 905, burn: 9.4, price: 150, rwy: 3100, turn: 130, ab: 10, len: 76.3, dia: 6.5, eng: 'quad', hump: 1 },
  ];

  // Entwicklungsprojekte: Kosten, Dauer in Tagen, Wirkung (in sim.js ausgewertet)
  const projects = [
    { id: 'winglet', name: 'Winglets', text: 'Alle Flugzeuge verbrauchen 5 % weniger Kerosin.', cost: 3e6, days: 10 },
    { id: 'board', name: 'Schnelleres Boarding', text: 'Bodenzeiten sinken um 15 %.', cost: 4e6, days: 12 },
    { id: 'app', name: 'Buchungs-App', text: '6 % mehr Gäste auf allen Strecken.', cost: 6e6, days: 15 },
    { id: 'miles', name: 'Vielfliegerprogramm', text: '15 % mehr Business- und First-Gäste.', cost: 9e6, days: 18 },
    { id: 'predict', name: 'Vorausschauende Wartung', text: '30 % weniger Verschleiß, halb so viele Pannen.', cost: 12e6, days: 20 },
    { id: 'allwx', name: 'Allwetterlandung', text: 'Wetterverspätungen sind nur noch halb so lang.', cost: 15e6, days: 20 },
    { id: 'yield', name: 'Preisautomatik', text: 'Ticketpreise passen sich jede Nacht selbst an, außerdem 3 % mehr Erlös.', cost: 20e6, days: 25 },
    { id: 'train', name: 'Trainingszentrum', text: 'Crewkosten sinken um 8 %, die Stimmung steigt.', cost: 26e6, days: 25 },
    { id: 'hubcargo', name: 'Frachtzentrum', text: '30 % mehr Fracht, auch im Bauch der Passagierflugzeuge.', cost: 32e6, days: 28 },
    { id: 'green', name: 'Eigene Treibstoffanlage', text: 'Nachhaltiger Treibstoff kostet nur noch den halben Aufpreis.', cost: 45e6, days: 35 },
  ];

  // Konkurrenten: start = Strecken zu Beginn, style bestimmt das Wachstum, alliance die Allianz
  const rivals = [
    { name: 'Nordwind Air', color: '#6fb7ff', hub: 'CPH', start: 8, style: 'Regional', alliance: 'Global Wings' },
    { name: 'Albion Jet', color: '#e08cff', hub: 'LHR', start: 11, style: 'Premium', alliance: 'Sky Union' },
    { name: 'Falcon Gulf', color: '#ffb27a', hub: 'DXB', start: 12, style: 'Langstrecke', alliance: 'Global Wings' },
    { name: 'Liberty Skies', color: '#ff8f8f', hub: 'JFK', start: 13, style: 'Premium', alliance: 'Sky Union' },
    { name: 'Sakura Wings', color: '#ffb8d9', hub: 'HND', start: 10, style: 'Premium', alliance: 'Horizon' },
    { name: 'Gallia Air', color: '#8fd3ff', hub: 'CDG', start: 12, style: 'Langstrecke', alliance: 'Horizon' },
    { name: 'Sol Ibérico', color: '#ffd166', hub: 'MAD', start: 9, style: 'Billig', alliance: 'Horizon' },
    { name: 'Jade Pacific', color: '#7fe0c0', hub: 'HKG', start: 11, style: 'Langstrecke', alliance: 'Sky Union' },
    { name: 'Pacific Star', color: '#c5b3ff', hub: 'LAX', start: 11, style: 'Billig', alliance: 'Global Wings' },
    { name: 'Lion Orient', color: '#ffe08a', hub: 'SIN', start: 9, style: 'Premium', alliance: 'Horizon' },
    { name: 'Indus Air', color: '#ffa8c2', hub: 'DEL', start: 8, style: 'Billig', alliance: 'Global Wings' },
    { name: 'Maple Jet', color: '#ff9c9c', hub: 'YYZ', start: 7, style: 'Regional', alliance: 'Sky Union' },
    { name: 'Bosporus Air', color: '#b6e36a', hub: 'IST', start: 10, style: 'Langstrecke', alliance: null },
    { name: 'Condor del Sur', color: '#f6c28b', hub: 'GRU', start: 7, style: 'Regional', alliance: null },
    { name: 'Baobab Air', color: '#a8e6a1', hub: 'JNB', start: 5, style: 'Regional', alliance: null },
  ];
  const alliances = [
    { name: 'Sky Union', color: '#4f8cff', text: 'Starke Nordatlantik- und Asienverbindungen, hohe Ansprüche an den Ruf.', rep: 65 },
    { name: 'Horizon', color: '#d84fa0', text: 'Europas und Asiens Premiumairlines, große Drehkreuze.', rep: 60 },
    { name: 'Global Wings', color: '#f0a030', text: 'Golf, Nordamerika und Indien, nimmt auch junge Airlines auf.', rep: 50 },
  ];

  const cost = { bizUnits: 2.2, firstUnits: 4 };
  const stationNames = ['Keine Station', 'Schalter', 'Station mit Lounge', 'Eigenes Terminal'];
  const stationPrice = [0, 1.5e6, 9e6, 45e6];
  const byCode = Object.fromEntries(airports.map(a => [a.code, a]));
  const byType = Object.fromEntries(types.map(t => [t.id, t]));
  return { airports, types, rivals, alliances, projects, cost, stationNames, stationPrice, byCode, byType };
})();
if (typeof module !== 'undefined') module.exports = DATA;

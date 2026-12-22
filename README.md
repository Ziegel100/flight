# Airline Simulator

2D-Airline-Simulator im Browser. `index.html` öffnen, fertig: kein Build, keine Abhängigkeiten.

## Spielen

1. Airline gründen: Name, Heimatflughafen, Farbe, Schwierigkeit.
2. **Neue Strecke** wählen und das Ziel auf der Karte antippen.
3. Freies Flugzeug einsetzen oder ein passendes leasen. Die Prognose zeigt Gewinn und Auslastung.
4. Flugzeug antippen für Außenansicht, Cockpit und Kabine.

Tasten: Leertaste Pause, `1`–`4` Tempo, `Esc` zurück zur Karte.

## Was simuliert wird

- Flughäfen und Flugzeugtypen mit Reichweite, Landebahnbedarf, Verbrauch und Kabine
- Nachfrage nach Entfernung, Flughafengröße, Preis, Ruf, Saison, Konkurrenz und Drehkreuz
- Tag und Nacht nach Sonnenstand, Jetstream, Stürme, Schnee, Nebel, Gewitter, Verspätungen
- Wartung, Umbau, Leasing, Gebrauchtmarkt, Kredite, Werbung, nachhaltiger Treibstoff
- Fünf Konkurrenten, Ereignisse, Ziele und Rangliste

Preise und Nachfrage sind für das Spiel ausbalanciert und keine echten Marktdaten.

## Aufbau

| Datei | Inhalt |
| --- | --- |
| `js/data.js` | Flughäfen, Flugzeugtypen, Konkurrenten |
| `js/sim.js` | Simulation ohne DOM |
| `js/map.js` | Weltkarte |
| `js/scene.js` | Außenansicht, Cockpit, Kabine, Vorfeld |
| `js/ui.js` | Oberfläche, Speichern |
| `js/world.js` | Küsten und Grenzen, erzeugt von `tools/build-world.js` aus Natural Earth |

Tests: `node --test tests/*.js`

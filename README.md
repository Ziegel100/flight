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
- Nachfrage nach Entfernung, Flughafengröße, Preis, Ruf, Saison und Wochentag; Konkurrenzdruck je Klasse nach Stil der Airline (Billig drückt Economy, Premium drückt Business und First)
- Umsteiger: Gäste wechseln an deinen Stationen zwischen deinen Strecken, wenn der Umweg klein ist und es keinen Direktflug gibt; Lounge und Terminal verstärken das
- Tag und Nacht nach Sonnenstand, Jetstream, Stürme, Schnee, Nebel, Gewitter, Verspätungen
- Wartung, Umbau, Leasing, Gebrauchtmarkt, Kredite, Werbung, nachhaltiger Treibstoff, Kosten je weiterem Flugzeugtyp
- Frachtflugzeuge, Slots je Flughafen, Aufträge mit Frist, Entwicklungsprojekte, Löhne und Stimmung, Kerosin zum Festpreis
- Entscheidungen mit Folgen, Charter freier Flugzeuge, Aktienverkauf, Hub verlegen, Monatsbericht, Airline des Jahres, Sandkasten-Modus
- Streckenfinder, automatischer Einsatz freier Flugzeuge und Hinweise auf Probleme direkt auf der Karte
- 15 Konkurrenten mit Drehkreuzen und Strategien, die wachsen, pleitegehen oder fusionieren; drei Allianzen zum Beitreten, eigene Allianz mit Einladungen, Partnerschaften und Übernahmen
- Ereignisse, Ziele und Rangliste

Preise und Nachfrage sind für das Spiel ausbalanciert und keine echten Marktdaten.

## Aufbau

| Datei | Inhalt |
| --- | --- |
| `js/data.js` | Flughäfen, Flugzeugtypen, Konkurrenten |
| `js/sim.js` | Simulation ohne DOM |
| `js/map.js` | Weltkarte |
| `js/scene.js` | Außenansicht, Cockpit, Kabine, Vorfeld |
| `js/ui.js` | Oberfläche, Speichern |
| `js/world.js` | Küsten, Grenzen, Seen, Flüsse, Namen, erzeugt von `tools/build-world.js` aus Natural Earth |
| `assets/` | Relief, Meerestiefen, Stadtlichter, erzeugt von `tools/build-terrain.py` aus NASA- und Natural-Earth-Daten |

Tests: `node --test tests/*.js`

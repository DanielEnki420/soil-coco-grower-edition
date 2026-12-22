# Tests – Soil & Coco Grower Edition

Die App braucht nur einen Browser. Die Tests brauchen Node.js (22 oder neuer) und `@playwright/test` 1.65.2 als Entwicklungsabhängigkeit, mit Lockfile.

```bash
npm ci
npx playwright install chromium   # einmalig
npm test                 # alle Node-Tests
npm run test:browser     # Playwright: Desktop-Chromium + Pixel-7-Emulation
npm run test:mutation    # Mutationstests (~4 Min.)
npm run check:secrets    # Secret-Scan inkl. Git-Historie
```

## Was geprüft wird

| Datei | Art | Prüft |
|---|---|---|
| `tests/coco-belege.js` | Daten/Regression | 33 Marken, 386 Zeilen, 32 Stichwerte gegen Herstellerschemata; eingebettete Kopie aktuell |
| `tests/einheit-zustand.js` | Unit | Laden und Prüfen des Zustands, Migration (Substratnamen, Schlüssel), Sicherung beschädigter Daten, Schreibfehler, Dünge-Erinnerung, Diagrammwerte, Gemini-Fehlerklassen und Schwärzen |
| `tests/tagebuch-zeit.js` | Unit | Uhrzeit neuer Tagebucheinträge in Ortszeit (Winter, Sommer, kurz nach Mitternacht) |
| `tests/daten-struktur.js` | Daten | Struktur, doppelte Einträge (nur bei überlappenden Wochen), Längen von ml/weeks, Markup in Texten |
| `tests/syntax-pruefung.js` | Syntax/Sicherheit | Skriptblöcke parsebar, CSP vorhanden, kein `localStorage.clear()`, kein `?key=` |
| `tests/geheimnis-scan.js` | Secret-Scan | Muster echter Zugangsdaten (`--historie`: alle Commits) |
| `tests/browser/*.spec.js` | Browser/Sicherheit | XSS-Nutzlasten in Tagebuch, Zustand und Chat; Gemini (gemockt); Intervalle; withFeed; Diagramm; Validierung; Speicher voll, gesperrt oder beschädigt |
| `tests/mutation/` | Mutation | 20 eingebaute Fehler |
| `tests/mutation-klassifizierung.js` | Regression | Bewertung des Mutations-Runners (nur echte Testfehlschläge zählen) |

Für die Regeln gilt dasselbe wie bei der DWC-Edition:
- isolierte Kontexte,
- nur der gefälschte Schlüssel `AIzaTEST_…`,
- Google gemockt, alle anderen externen Anfragen abgebrochen,
- Playwright-Uhr für Zeitüberschreitungen,
- keine übersprungenen Tests, kein `continue-on-error`.

## Mutationstests

Ergebnis vom 4.12.2026 (zweiter Durchgang mit verschärftem Runner): **20 von 20 gefunden, 0 überlebt, 0 nicht auswertbar.**

**Was als „gefunden“ zählt:** Eine Mutation gilt nur dann als gefunden, wenn eine Prüfung tatsächlich lief und mit einem echten Testfehlschlag endete:
- **Node-Test:** Exit-Code 1 und eine `FEHLER`- oder `FEHLGESCHLAGEN`-Zeile in der Ausgabe.
- **Playwright:** Laut JSON-Bericht wurde mindestens ein Test ausgeführt und mindestens einer ist fehlgeschlagen, ohne globalen Fehler.

Getrennt ausgewiesen werden und **nie** als gefunden zählen:
- Zeitüberschreitung, Prozesssignal, Startfehler,
- Absturz (ein anderer Exit ohne Testbefund),
- Infrastrukturfehler (Bericht fehlt, Webserver startet nicht),
- nicht ausgeführte Tests (Filter ohne Treffer, nur übersprungene Tests).

Vor den Mutationen läuft jede Prüfung einmal gegen den unveränderten Code (Kontrolllauf). Ist sie dort nicht grün, bricht der Runner ab. Die Regeln selbst prüft `tests/mutation-klassifizierung.js` (34 Fälle, teils mit echten Kindprozessen).


| ID | Eingebauter Fehler | Gefunden von |
|---|---|---|
| S01 | Tagebuch per `innerHTML` | Browser |
| S02 | Chat per `innerHTML` | Browser |
| S03 | Schlüssel als `?key=` | Browser |
| S04 | Schlüssel wieder im Zustand | Unit |
| S05 | Speicherfehler als Erfolg | Unit |
| S06 | Alte Init-Reihenfolge (Intervalle überschrieben) | Browser |
| S07 | Bereichsprüfung entfernt | Browser |
| S08 | Substratprüfung entfernt | Unit |
| S09 | Tagebuch-Filter entfernt | Unit |
| S10 | withFeed wirkungslos | Browser |
| S11 | Diagramm wieder mit den ältesten 20 Einträgen | Browser |
| S12 | Referenzwert verfälscht | `coco-belege.js` |
| S13 | Beschädigter Zustand ohne Sicherung | Unit |
| S14 | Anzeige nach dem Speichern nicht aktualisiert | Browser |
| S15 | Zeitlimit entfernt | Browser |
| S16 | CSP entfernt | `syntax-pruefung.js` |
| S17 | `localStorage.clear()` | `syntax-pruefung.js` |
| S18 | Echter Schlüssel im Code | `geheimnis-scan.js` |
| S19 | Löschen meldet ungeprüften Erfolg | Unit |
| S20 | Sicherung beschädigter Zustände behält API-Schlüssel | Unit |

## Datenqualität

`coco-brands.js` wird im privaten Grower-Repo erzeugt und hier eingebettet.

- **Strukturell gültig:** alle 33 Marken und 386 Zeilen in `coco-brands.js`, davon 11 mit fester Angabe statt Menge. In `index.html` sind davon 31 Marken eingebettet, ohne die Hydro-Linien (`node tools/coco-marken-einbetten.js --pruefen`).
- **Datierte Herstellerquelle:** alle 33 Marken.
- **Gegen den Beleg gerechnet:** 32 Stichwerte.
- **Widersprüche:** keine gefunden.

Die Belege selbst (Hersteller-PDFs) liegen nicht in diesem Repo. „Quelle“ bedeutet Herstellerschema, nicht wissenschaftliche Validierung.

## Getestete Umgebungen

- Chromium (Playwright 1.65.2): Desktop und Pixel-7-Emulation.
- Lokal unter macOS sowie als Datei (`file://`).
- **Nicht getestet:** Safari/WebKit, Firefox und echte Geräte.

## GitHub Actions

`.github/workflows/ci.yml` wie bei der DWC-Edition:
- nur Leserechte,
- per SHA gepinnte Actions,
- Mutationstests als zweiter Job.

Die Zahlen oben stammen aus lokalen Läufen. Ein GitHub-Lauf steht aus, bis der Branch gepusht ist.

## GitHub Pages

`tests/`, `docs/`, `package.json` und `.github/` werden mit ausgeliefert. Sie enthalten keine Geheimnisse und werden von der App nicht geladen.

# Changelog – Soil & Coco Grower Edition

Ältere Versionen (bis v1.4) sind in der Git-Historie beschrieben.

## 23.12.2026 – Uhrzeit im Tagebuch

- **Tagebuch:** Einträge tragen jetzt die Ortszeit des Geräts. Vorher stand dort die Weltzeit (UTC), in Deutschland also eine Stunde zu früh, im Sommer zwei. Bereits gespeicherte Einträge bleiben unverändert.

## [Unveröffentlicht] – Qualitäts- und Sicherheitshärtung (Dez. 2026)

Branch `fix/quality-security-hardening`. Keine neuen Funktionen, **keine geänderten Düngermengen oder fachlichen Empfehlungen**.

### Nachbesserung nach unabhängiger Gegenprüfung
- **Löschen und Migration des Schlüssels:** Fehler werden nicht mehr verschluckt. „Gelöscht“ erscheint nur, wenn der Schlüssel nachweislich aus `sessionStorage` und dem dauerhaften Speicher entfernt ist. Sonst kommt eine Warnung mit dem Hinweis, die Website-Daten zu löschen. Eine gescheiterte Migration wird gemeldet statt als Erfolg angezeigt.
- **Sicherungskopien** beschädigter Daten enthalten keinen API-Schlüssel mehr. `AIza…`-Schlüssel werden geschwärzt.
- **Mutations-Runner:** Nur echte Testfehlschläge zählen als „gefunden“. Zeitüberschreitung, Signal, Startfehler, Absturz, Infrastrukturfehler und nicht ausgeführte Tests werden getrennt ausgewiesen, und vor den Mutationen läuft ein Kontrolllauf. Dazu kommen Regressionstests für den Runner und für fehlschlagende `removeItem`-Aufrufe.

### Sicherheit
- **Stored XSS im Tagebuch behoben:** Einträge, Notizen und Statusleisten wurden per `innerHTML` eingefügt. Jetzt werden sie als DOM mit `textContent` aufgebaut.
- **Chat:** Eigene Fragen und KI-Antworten werden als Text eingefügt. Jede Anfrage hat einen eigenen Platzhalter, damit eine Antwort nicht in die falsche Nachricht gerät.
- **Gemini-Schlüssel:**
  - Nicht mehr im gespeicherten Zustand (`scge-state.apiKey`), nur noch in `sessionStorage`.
  - Nur im Header `x-goog-api-key`, nicht mehr als `?key=` in der URL.
  - Neuer Knopf „Schlüssel löschen“.
  - Ein alter Schlüssel wird einmal in die Sitzung übernommen. Der Zustand wird danach sofort ohne ihn gespeichert.
- **Gemini-Anfragen:**
  - `res.ok` wird jetzt geprüft.
  - Zeitlimit von 60 s.
  - Verständliche Meldungen für ungültigen Schlüssel, Rate-Limit, Serverfehler, Zeitüberschreitung, Netzwerkfehler und kaputte Antworten.
  - In Meldungen wird der Schlüssel geschwärzt.
- **Content-Security-Policy**, `referrer: no-referrer`, `rel="noopener noreferrer"`.

### Datenschutz und Datenverlust
- **Beschädigter Zustand** wird einmal unter `scge-state__sicherung_<Zeit>` gesichert statt überschrieben, mit Meldung und Kopierknopf. Scheitert die Sicherung, wird nicht mehr gespeichert.
- **Speicherfehler** (voll oder gesperrt) werden sichtbar gemeldet. Neue Tagebucheinträge gehen dabei nicht verloren, die Eingaben bleiben stehen.
- Geladene Felder werden einzeln geprüft: Substrat, Sprache, Zähler, Datum, Intervalle, Tagebuch. Alte Substratnamen („Erde“, „Coco“, „Coco/Erde Mix“) werden übernommen, unbekannte Felder bleiben erhalten.
- Ein Hinweistext behauptete „Alles läuft lokal, kein Server“, obwohl der Chat Google anfragt. Er ist korrigiert.

### Korrektheit
- **Gespeicherte Gieß- und Düngeintervalle** wurden bei jedem Laden mit den Standardwerten überschrieben. Das ist behoben.
- **„+ Nährstoffe“ und „Nur Wasser“** wirkten gleich. Jetzt merkt sich die App die letzte Düngung, und die Erinnerung richtet sich danach. Für alte Zustände ohne diese Angabe wird sie aus Zähler und Intervall abgeleitet.
- **Diagramm:** Es zeigte die ältesten 20 Einträge in umgekehrter Reihenfolge und ließ 0-Werte weg. Jetzt zeigt es die neuesten 20 Einträge chronologisch, 0 inklusive.
- **Messwerte** werden gegen die Grenzen der Eingabefelder geprüft. Ungültige Werte werden abgelehnt, die Eingaben bleiben stehen.

### Spürbare Verhaltensänderung
- Der Gemini-Schlüssel muss **nach einem Browser-Neustart neu eingegeben** werden. Begründung: siehe [SECURITY.md](SECURITY.md).

### Tests und Werkzeuge (neu, nur Entwicklung)
- Playwright-Browsertests (Chromium Desktop und Pixel-7-Emulation), Unit-Tests für Zustand, Erinnerung, Diagramm und Gemini-Hilfen, Datenstrukturprüfung, Secret-Scan inklusive Historie, Syntax- und Sicherheitsregeln, Mutationstests.
- GitHub-Actions-Workflow.
- Details: [docs/TESTING.md](docs/TESTING.md).

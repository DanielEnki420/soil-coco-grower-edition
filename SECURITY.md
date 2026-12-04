# Sicherheit / Security

## Sicherheitslücken melden

Bitte **kein öffentliches Issue** für Sicherheitslücken. Nutze auf GitHub „Report a vulnerability“ (Security → Advisories) oder schreib an [github.com/DanielEnki420](https://github.com/DanielEnki420).

Please report vulnerabilities privately via GitHub's "Report a vulnerability", not in a public issue.

## Wie die App aufgebaut ist

- Eine HTML-Datei ohne Server. Chart.js wird lokal mitgeliefert, nicht über ein CDN geladen.
- Der Zustand liegt in `localStorage` unter `scge-state`.
- Die Content-Security-Policy erlaubt Verbindungen nur zur Gemini API und zum optionalen Statistik-Server (nach Opt-in).
- Tagebuch, Notizen und KI-Antworten werden als Text eingefügt, nie als HTML.

## Gemini-Schlüssel (Bring Your Own Key) – was die App kann und was nicht

**Was sie tut:**
- Sie speichert den Schlüssel nur für die laufende Browser-Sitzung (`sessionStorage`, Schlüssel `scge_gemini_key_sitzung`), nie im gespeicherten Zustand.
- Sie schickt ihn nur im Header `x-goog-api-key`, nie in der URL.
- Fehlermeldungen schwärzen ihn.
- „Schlüssel löschen“ entfernt ihn sofort und prüft danach, dass er wirklich weg ist. Gelingt das nicht (z. B. gesperrter Speicher), warnt die App, statt Erfolg zu melden.
- Sicherungskopien beschädigter Daten werden ohne API-Schlüssel abgelegt.
- Ein Schlüssel aus einer älteren Version (`apiKey` im Zustand) wird einmal übernommen. Danach wird der Zustand ohne ihn gespeichert. Andere Daten bleiben unverändert.

**Was sie nicht kann:**
- Ein Schlüssel, den der Browser selbst benutzt, lässt sich **nicht vollständig geheim halten**. Lesen können ihn:
  - jeder mit Zugriff auf den Browser oder seine Entwicklerwerkzeuge,
  - Browser-Erweiterungen,
  - Schadcode auf derselben Herkunft.
- Alle Projekte unter `danielenki420.github.io` teilen sich **eine Herkunft (Origin)** und damit den Browserspeicher. Eine XSS-Lücke in einem anderen dieser Projekte könnte den Sitzungsschlüssel lesen.
- Empfehlung: einen eigenen, möglichst eingeschränkten Schlüssel aus Google AI Studio verwenden und ihn bei Verdacht widerrufen.

## Was an Google geht

Nur bei Nutzung des KI-Chats sendet der Browser direkt an Google:
- deine Frage,
- das gewählte Substrat, Phase und Woche,
- die pH-/EC-Zielbereiche,
- die Antwortsprache.

Nicht gesendet werden Tagebuch, Messwerte und frühere Chat-Nachrichten. Das prüft ein Browsertest.

## Bekannte Grenzen

- `'unsafe-inline'` ist in der CSP nötig (Inline-Skripte und -Handler).
- Das optionale Statistik-Skript wird ohne Subresource Integrity geladen (eigener Server, nur nach Opt-in).
- Die Hersteller-PDFs, auf denen die Coco-Daten beruhen, liegen in einem privaten Repo. Öffentlich prüfbar sind hier nur die Struktur und die 32 Stichwerte (`tests/coco-belege.js`).
- Getestet wurde nur mit Chromium (Desktop und Pixel-7-Emulation).

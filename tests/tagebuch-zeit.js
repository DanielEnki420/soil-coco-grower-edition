#!/usr/bin/env node
// Uhrzeit im Tagebuch ist die Ortszeit des Geraets, nicht UTC (23.12.2026).
// Vorher standen Eintraege in Deutschland eine Stunde zu frueh (im Sommer
// zwei), kurz nach Mitternacht sogar am Vortag. Fuehrt das echte
// addLogEntry() aus index.html mit fester Uhr aus.
process.env.TZ = 'Europe/Berlin';
const fs = require('fs'), path = require('path');
const WURZEL = process.env.APP_ROOT || path.join(__dirname, '..');
const html = fs.readFileSync(path.join(WURZEL, 'index.html'), 'utf8');
const fehler = [];
const fn = html.match(/\nfunction addLogEntry\([\s\S]*?\n}/);
const felder = html.match(/\nconst LOG_FELDER = [^\n]*/);
if (!fn || !felder) { console.error('FEHLER: addLogEntry() oder LOG_FELDER fehlt'); process.exit(1); }

const FAELLE = [
    ['2026-12-23T10:05:00Z', '2026-12-23 11:05', 'Winterzeit'],
    ['2027-07-05T10:05:00Z', '2027-07-05 12:05', 'Sommerzeit'],
    ['2026-12-31T23:30:00Z', '2027-01-01 00:30', 'kurz nach Mitternacht'],
];
for (const [utc, soll, fall] of FAELLE) {
    class Uhr extends Date { constructor(...a) { if (a.length) super(...a); else super(utc); } }
    const werte = { 'log-note': { value: 'Test' }, 'phase-select': { value: 'grow' }, 'week-select': { value: '1' } };
    const document = { getElementById: id => werte[id] || (werte[id] = { value: '', min: '0', max: '14', focus() {} }) };
    const state = { substrate: 'coco', logs: [] };
    const leer = () => {};
    const addLogEntry = new Function('Date', 'document', 'state', 'saveState', 'renderLog', 'updateChart', 'track', 'meldung', 'nTr',
        felder[0] + fn[0] + '\nreturn addLogEntry;')(Uhr, document, state, () => true, leer, leer, leer, leer, k => k);
    addLogEntry();
    const ist = state.logs[0] && state.logs[0].date;
    if (ist !== soll) fehler.push(`${fall}: ${ist} statt ${soll}`);
}

if (fehler.length) { console.error('FEHLER:\n  - ' + fehler.join('\n  - ')); process.exit(1); }
console.log(`OK — Tagebuch schreibt die Ortszeit (${FAELLE.length} Faelle).`);

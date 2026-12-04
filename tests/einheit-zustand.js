#!/usr/bin/env node
// Unit-Tests fuer Zustand, Giess-Erinnerung, Diagrammwerte und Gemini-Hilfen
// (Dez. 2026). Die Funktionen werden direkt aus index.html gelesen.
const fs = require('fs'), path = require('path');
const WURZEL = process.env.APP_ROOT || path.join(__dirname, '..');
const html = fs.readFileSync(path.join(WURZEL, 'index.html'), 'utf8');
const fehler = [];
const ok = (bed, text) => { if (!bed) fehler.push(text); };

const FN = ['lsHolen', 'meldung', 'ohneSchluessel', 'stateSichern', 'alterSchluesselGespeichert', 'chartWert', 'feedIntervall', 'letzteDuengung', 'loadState', 'saveState',
            'schluesselSchwaerzen', 'geminiFehlerText', 'geminiKeySetzen', 'geminiKeyHolen'];
const KONST = ['STATE_KEY', 'SICHERUNG', 'ALTE_SUBSTRATE', 'optionen', 'GEMINI_SITZUNG'];
function quelle() {
    const t = [];
    for (const n of FN) {
        const m = html.match(new RegExp('\\nfunction ' + n + '\\([\\s\\S]*?\\n}'));
        if (!m) fehler.push(n + '() fehlt'); else t.push(m[0]);
    }
    for (const k of KONST) {
        const m = html.match(new RegExp('\\nconst ' + k + ' = [^\\n]*'));
        if (!m) fehler.push(k + ' fehlt'); else t.push(m[0]);
    }
    return t.join('\n');
}
const CODE = quelle();

function speicher() {
    const m = new Map();
    return { _m: m, get length() { return m.size; }, key: i => [...m.keys()][i] ?? null,
             getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
}
function app(ls, felder = {}, session = speicher()) {
    const box = { hidden: true, texte: [], replaceChildren() { this.texte = []; }, appendChild(e) { if (e.textContent) this.texte.push(e.textContent); } };
    const sel = (werte, wert) => ({ value: String(wert), options: werte.map(v => ({ value: String(v) })) });
    const dom = { 'speicher-meldung': box, 'water-interval': sel([1, 2, 3, 4, 7], felder.water ?? 2), 'feed-interval': sel([1, 2, 3], felder.feed ?? 2) };
    const document = { getElementById: id => dom[id] || null, createElement: () => ({ textContent: '', setAttribute() {}, addEventListener() {} }) };
    const window = { localStorage: ls };
    const state = { substrate: 'soil', lang: 'de', wateringCount: 0, lastWatered: null, waterInterval: 2, feedInterval: 2, logs: [] };
    const i18n = { de: {}, en: {}, it: {}, es: {} };
    const nTr = (k, v) => k + (v ? JSON.stringify(v) : '');
    const f = new Function('window', 'document', 'navigator', 'sessionStorage', 'state', 'i18n', 'nTr',
        'let stateGesperrt = false; let geminiKeyFluechtig = ""; let geminiKeyMigriert = false;\n' + CODE +
        '\nreturn { ' + FN.join(', ') + ', gesperrt: () => stateGesperrt, migriert: () => geminiKeyMigriert };')(
        window, document, {}, session, state, i18n, nTr);
    return { f, state, box, session, dom };
}

if (!fehler.length) {
    // chartWert: Zahlen inkl. 0, alles andere null
    const { f } = app(speicher());
    ok(f.chartWert(0) === 0 && f.chartWert('6.2') === 6.2 && f.chartWert(null) === null && f.chartWert('') === null && f.chartWert('<x>') === null, 'chartWert');

    // Naehrstoff-Erinnerung
    {
        const a = app(speicher(), { feed: 2 });
        a.state.wateringCount = 5; delete a.state.lastFeedCount;
        ok(a.f.letzteDuengung() === 4, 'Altzustand: letzte Duengung bei 5 Guessen/Intervall 2 = 4');
        a.state.lastFeedCount = 9;
        ok(a.f.letzteDuengung() === 5, 'lastFeedCount groesser als wateringCount wird begrenzt');
        a.state.lastFeedCount = 3;
        ok(a.f.letzteDuengung() === 3, 'lastFeedCount wird benutzt');
    }

    // loadState: gueltig, Migration, Typpruefung, kaputt
    {
        const ls = speicher();
        ls.setItem('scge-state', JSON.stringify({ substrate: 'Coco', lang: 'it', wateringCount: '4', lastWatered: '2026-11-30T08:00:00Z',
            waterInterval: 7, feedInterval: 3, logs: [{ id: 1 }, null, 'x'], apiKey: ' AIzaTEST_x ', neu: 1 }));
        const a = app(ls);
        a.f.loadState();
        ok(a.state.substrate === 'coco', 'altes Substrat "Coco" -> coco');
        ok(a.state.lang === 'it' && a.state.wateringCount === 4 && a.state.waterInterval === 7 && a.state.feedInterval === 3, 'gueltige Felder uebernommen');
        ok(a.state.logs.length === 1 && a.state.neu === 1, 'unbrauchbare Logeintraege verworfen, unbekannte Felder behalten');
        ok(!('apiKey' in a.state) && a.f.migriert() && a.f.geminiKeyHolen() === 'AIzaTEST_x', 'apiKey in die Sitzung migriert');
        ok([...ls._m.keys()].filter(k => k.startsWith('scge-state__sicherung_')).length === 1, 'Original vor Bereinigung gesichert');
        ok(a.f.saveState() === true && !ls.getItem('scge-state').includes('AIzaTEST'), 'gespeicherter Zustand ohne Schluessel');
    }
    {
        const ls = speicher();
        ls.setItem('scge-state', JSON.stringify({ substrate: 'lava', lang: 'xx', wateringCount: -1, lastWatered: 'gestern', waterInterval: 5, feedInterval: 0, lastFeedCount: 1.5 }));
        const a = app(ls);
        a.f.loadState();
        ok(a.state.substrate === 'soil' && a.state.lang === 'de' && a.state.wateringCount === 0 && a.state.lastWatered === null &&
           a.state.waterInterval === 2 && a.state.feedInterval === 2 && !('lastFeedCount' in a.state), 'ungueltige Felder -> Standard');
    }
    for (const roh of ['{kaputt', '[1]', 'null', '7']) {
        const ls = speicher(); ls.setItem('scge-state', roh);
        const a = app(ls);
        a.f.loadState();
        a.f.loadState();
        const s = [...ls._m.entries()].filter(([k]) => k.startsWith('scge-state__sicherung_'));
        ok(s.length === 1 && s[0][1] === roh, `kaputter Zustand ${roh}: ${s.length} Sicherungen`);
        ok(!a.box.hidden, `kaputter Zustand ${roh}: keine Meldung`);
    }
    // saveState: Schreibfehler und Sperre
    {
        const ls = speicher(); ls.setItem = () => { throw new Error('Quota'); };
        const a = app(ls);
        ok(a.f.saveState() === false && a.box.texte.includes('store_full'), 'Schreibfehler nicht gemeldet');
    }
    {
        const ls = speicher(); ls._m.set('scge-state', '{kaputt');
        const orig = ls.setItem; ls.setItem = () => { throw new Error('Quota'); };
        const a = app(ls);
        a.f.loadState();
        ls.setItem = orig;
        ok(a.f.gesperrt() && a.f.saveState() === false && ls.getItem('scge-state') === '{kaputt', 'ohne Sicherung ueberschrieben');
    }
    // Schluessel loeschen: Erfolg nur, wenn er nachweislich weg ist
    {
        const k = 'AIzaTEST_fake_key_0000000000000000000000';
        const a = app(speicher());
        a.f.geminiKeySetzen(k);
        ok(a.f.geminiKeySetzen('') === true && a.session.getItem('scge_gemini_key_sitzung') === null, 'normales Loeschen');
        for (const [art, rm] of [['wirft', () => { throw new Error('SecurityError'); }], ['stumm', () => {}]]) {
            const ss = speicher(); const b = app(speicher(), {}, ss);
            b.f.geminiKeySetzen(k); ss.removeItem = rm;
            ok(b.f.geminiKeySetzen('') === false, `removeItem ${art}: trotzdem Erfolg`);
        }
        const ls = speicher(); const c = app(ls);
        ok(c.f.alterSchluesselGespeichert() === false, 'leerer Speicher: kein alter Schluessel');
        ls.setItem('scge-state', JSON.stringify({ apiKey: k, logs: [] }));
        ok(c.f.alterSchluesselGespeichert() === true, 'alter Schluessel im Zustand nicht erkannt');
        ls.setItem('scge-state', JSON.stringify({ apiKey: '', logs: [] }));
        ok(c.f.alterSchluesselGespeichert() === false, 'leerer apiKey gilt nicht als Schluessel');
        ok(app(null).f.alterSchluesselGespeichert() === true, 'gesperrter Speicher gilt als nicht geprueft');
    }
    // Sicherungen beschaedigter Zustaende enthalten keinen alten Schluessel
    {
        const k = 'AIzaTEST_fake_key_0000000000000000000000';
        for (const roh of [JSON.stringify({ apiKey: k, logs: [{ id: 1 }, null] }), `{"apiKey":"${k}","logs":[kaputt`, `{"apiKey": "nicht-AIza-format", kaputt`]) {
            const ls = speicher(); ls.setItem('scge-state', roh);
            const a = app(ls);
            a.f.loadState();
            const s = [...ls._m.entries()].filter(([x]) => x.startsWith('scge-state__sicherung_'));
            ok(s.length === 1 && !s[0][1].includes(k) && !s[0][1].includes('nicht-AIza-format'), `Sicherung mit Schluessel: ${s[0] && s[0][1]}`);
        }
    }
    // Gemini-Hilfen
    {
        const k = 'AIzaTEST_fake_key_0000000000000000000000';
        ok(!f.schluesselSchwaerzen(`x ${k} AIzaSyABCDEFGHIJKLMNOP`, k).includes('AIza'), 'Schwaerzen');
        ok(f.geminiFehlerText(400, { error: { message: 'API key not valid' } }, k) === 'ai_err_key', '400 key');
        ok(f.geminiFehlerText(403, null, k) === 'ai_err_key' && f.geminiFehlerText(429, null, k) === 'ai_err_rate', '403/429');
        ok(f.geminiFehlerText(502, null, k).startsWith('ai_err_server'), '502');
        ok(!f.geminiFehlerText(404, { error: { message: k } }, k).includes(k), '404 ohne Schluessel');
    }
}

if (fehler.length) { console.error('FEHLER:\n  - ' + fehler.join('\n  - ')); process.exit(1); }
console.log('OK — Zustand, Giess-Erinnerung, Diagrammwerte, Gemini-Hilfen.');

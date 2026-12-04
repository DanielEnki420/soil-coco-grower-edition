// Gemini-Integration: Schluessel-Lebenszyklus, Datenfluss, Fehlerbehandlung.
// Nur gefaelschte Schluessel und gemockte Antworten; nichts geht an Google.
const { test, expect, STATE, ladeMit, alleSpeicherwerte, zustand, FAKE_KEY, antwort } = require('./helpers');

async function keySetzen(page, key = FAKE_KEY) {
    await page.fill('#gemini-key', key);
    await page.evaluate(() => saveApiKey());
}
async function fragen(page, frage = 'Wie oft giessen?') {
    await page.fill('#chat-input', frage);
    await page.evaluate(() => { sendChat(); });   // nicht warten (Zeitlimit-Test)
}
const letzteKi = page => page.locator('#chat-window .chat-msg.ai .content').last();

test('Schluessel nie in localStorage, nie in der URL, nie in der Konsole; nur im Header', async ({ page, netz, protokoll }) => {
    netz.gemini.handler = antwort('Alle 2 Tage');
    await ladeMit(page);
    await keySetzen(page);
    await fragen(page);
    await expect(letzteKi(page)).toHaveText('Alle 2 Tage');
    const sp = await alleSpeicherwerte(page);
    for (const v of Object.values(sp.local)) expect(v).not.toContain(FAKE_KEY);
    for (const a of netz.gemini.anfragen) {
        expect(a.url).not.toContain(FAKE_KEY);
        expect(a.url).not.toMatch(/[?&]key=/);
        expect(a.headers['x-goog-api-key']).toBe(FAKE_KEY);
        expect(a.body || '').not.toContain(FAKE_KEY);
    }
    for (const m of protokoll.konsole) expect(m.text).not.toContain(FAKE_KEY);
});

test('Schluessel gilt fuer die Sitzung: nach Reload noch nutzbar, in neuem Kontext nicht vorhanden', async ({ page, browser, netz }) => {
    netz.gemini.handler = antwort('ok');
    await ladeMit(page);
    await keySetzen(page);
    await page.reload();
    await fragen(page);
    await expect(letzteKi(page)).toHaveText('ok');
    const ctx = await browser.newContext();
    const p2 = await ctx.newPage();
    await p2.route(u => !u.toString().startsWith('http://127.0.0.1'), r => r.abort());
    await p2.goto(page.url());
    expect(JSON.stringify(await alleSpeicherwerte(p2))).not.toContain(FAKE_KEY);
    await ctx.close();
});

test('Schluessel kann ausdruecklich geloescht werden', async ({ page, netz }) => {
    netz.gemini.handler = antwort('ok');
    await ladeMit(page, { scge_neu_gesehen: '1.4' });   // Neuigkeiten-Dialog wuerde den Klick abfangen
    await keySetzen(page);
    await page.click('#gemini-key-loeschen');
    await expect(page.locator('#chat-window')).toContainText('API Key gelöscht');
    expect(JSON.stringify(await alleSpeicherwerte(page))).not.toContain(FAKE_KEY);
    expect(await page.inputValue('#gemini-key')).toBe('');
    await fragen(page);
    await expect(letzteKi(page)).toContainText(/API Key/);
    expect(netz.gemini.anfragen.length).toBe(0);
});

// Speicherzugriffe fuer einen Schluessel stoeren, erst nachdem die Fixtures geladen sind.
// art: 'wirft' / 'stumm' fuer removeItem, 'schreibfehler' fuer setItem.
const stoeren = (page, schluessel, art) => page.addInitScript(([k, a]) => {
    const rm = Storage.prototype.removeItem, set = Storage.prototype.setItem;
    const aktiv = () => sessionStorage.getItem('__fixture_geladen') === '1';
    Storage.prototype.removeItem = function (x) {
        if (x === k && aktiv() && a !== 'schreibfehler') { if (a === 'wirft') throw new DOMException('blockiert', 'SecurityError'); return; }
        return rm.call(this, x);
    };
    Storage.prototype.setItem = function (x, v) {
        if (x === k && aktiv() && a === 'schreibfehler') throw new DOMException('voll', 'QuotaExceededError');
        return set.call(this, x, v);
    };
}, [schluessel, art]);

for (const art of ['wirft', 'stumm']) {
    test(`Loeschen: removeItem ${art} -> kein Erfolg gemeldet, sondern Warnung`, async ({ page, netz }) => {
        netz.gemini.handler = antwort('ok');
        await stoeren(page, 'scge_gemini_key_sitzung', art);
        await ladeMit(page, { scge_neu_gesehen: '1.4' });
        await keySetzen(page);
        await page.click('#gemini-key-loeschen');
        await expect(letzteKi(page)).toContainText('nicht sicher gelöscht');
        await expect(page.locator('#chat-window')).not.toContainText('API Key gelöscht');
    });
}

test('Migration: laesst sich der Zustand nicht ohne Schluessel speichern, wird gewarnt statt Erfolg gemeldet', async ({ page, netz }) => {
    netz.gemini.handler = antwort('ok');
    await stoeren(page, STATE, 'schreibfehler');
    await ladeMit(page, { [STATE]: JSON.stringify({ substrate: 'coco', logs: [], apiKey: FAKE_KEY }), scge_neu_gesehen: '1.4' });
    await expect(page.locator('#chat-window')).toContainText('noch dauerhaft im Browser');
    await expect(page.locator('#chat-window')).not.toContainText('Er wurde dort entfernt');
    // ausdrueckliches Loeschen meldet ebenfalls keinen Erfolg, solange der Schluessel im Zustand steht
    await page.click('#gemini-key-loeschen');
    await expect(letzteKi(page)).toContainText('nicht sicher gelöscht');
    expect((await alleSpeicherwerte(page)).local[STATE]).toContain(FAKE_KEY);
});

test('Sicherung eines beschaedigten Zustands enthaelt keinen alten API-Schluessel', async ({ page }) => {
    const roh = JSON.stringify({ substrate: 'coco', logs: [{ id: 1, note: 'ok' }, null, 'x'], apiKey: FAKE_KEY });
    await ladeMit(page, { [STATE]: roh, scge_neu_gesehen: '1.4' });
    const sp = await alleSpeicherwerte(page);
    const sich = Object.entries(sp.local).filter(([k]) => k.startsWith(STATE + '__sicherung_'));
    expect(sich.length).toBe(1);
    expect(sich[0][1]).not.toContain(FAKE_KEY);
    expect(JSON.stringify(sp.local)).not.toContain(FAKE_KEY);
});

test('Migration: apiKey im gespeicherten Zustand wird entfernt, alles andere bleibt', async ({ page, netz }) => {
    netz.gemini.handler = antwort('migriert');
    const alt = { substrate: 'coco', lang: 'en', wateringCount: 7, lastWatered: '2026-11-30T08:00:00.000Z', waterInterval: 3, feedInterval: 3,
                  logs: [{ id: 1, date: '2026-11-30 08:00', ph: 6.1, ec: 1.2, temp: 22, rpH: null, note: 'alt', phase: 'grow', week: '2', substrate: 'coco' }],
                  apiKey: FAKE_KEY, zukunftsfeld: { x: 1 } };
    await ladeMit(page, { [STATE]: JSON.stringify(alt), 'dwc_notes_v2': '[]' });
    const z = await zustand(page);
    expect(z.apiKey).toBeUndefined();
    expect(JSON.stringify(await alleSpeicherwerte(page).then(s => s.local))).not.toContain(FAKE_KEY);
    for (const k of ['substrate', 'lang', 'wateringCount', 'lastWatered', 'waterInterval', 'feedInterval', 'logs', 'zukunftsfeld']) expect(z[k]).toEqual(alt[k]);
    expect((await alleSpeicherwerte(page)).local['dwc_notes_v2']).toBe('[]');
    await fragen(page);
    await expect(letzteKi(page)).toHaveText('migriert');
    expect(netz.gemini.anfragen.at(-1).headers['x-goog-api-key']).toBe(FAKE_KEY);
});

for (const [status, muster] of [[400, /key|chiave|clave/i], [403, /key|chiave|clave/i], [429, /429/], [500, /500/]]) {
    test(`API-Fehler ${status} wird verstaendlich gemeldet und gibt den Schluessel nicht preis`, async ({ page, netz }) => {
        netz.gemini.handler = route => route.fulfill({ status, contentType: 'application/json',
            body: JSON.stringify({ error: { code: status, message: `API key ${FAKE_KEY} not valid. <img src=x onerror=window.__xss=1>` } }) });
        await ladeMit(page);
        await keySetzen(page);
        await fragen(page);
        await expect(letzteKi(page)).toContainText(muster);
        expect(await page.locator('#chat-window').innerText()).not.toContain(FAKE_KEY);
        expect(await page.evaluate(() => window.__xss)).toBeUndefined();
    });
}

test('Netzwerkunterbrechung wird gemeldet', async ({ page, netz }) => {
    netz.gemini.handler = route => route.abort('internetdisconnected');
    await ladeMit(page);
    await keySetzen(page);
    await fragen(page);
    await expect(letzteKi(page)).not.toHaveText('...');
    await expect(letzteKi(page)).toContainText('❌');
});

test('Zeitueberschreitung: haengende Anfrage wird abgebrochen und gemeldet', async ({ page, netz }) => {
    netz.gemini.handler = () => new Promise(() => {});
    await page.clock.install();
    await ladeMit(page);
    await keySetzen(page);
    await fragen(page);
    await page.clock.runFor(61000);
    await expect(letzteKi(page)).toContainText('60');
});

test('Kaputte Antwort fuehrt zu einer Meldung statt zu einem Absturz', async ({ page, netz, protokoll }) => {
    netz.gemini.handler = route => route.fulfill({ status: 200, contentType: 'application/json', body: '{kaputt' });
    await ladeMit(page);
    await keySetzen(page);
    await fragen(page);
    await expect(letzteKi(page)).not.toHaveText('...');
    expect(protokoll.fehler).toEqual([]);
});

test('An Gemini gehen nur Frage und dokumentierte Kontextwerte, keine Tagebuchnotizen', async ({ page, netz }) => {
    netz.gemini.handler = antwort('ok');
    await ladeMit(page, { [STATE]: JSON.stringify({ logs: [{ id: 1, date: '2026-01-01 10:00', note: 'GEHEIME-NOTIZ' }] }) });
    await keySetzen(page);
    await fragen(page, 'FRAGE-123');
    await expect(letzteKi(page)).toHaveText('ok');
    const a = netz.gemini.anfragen[0];
    expect(a.body).toContain('FRAGE-123');
    expect(a.body).not.toContain('GEHEIME-NOTIZ');
    expect(a.url).toMatch(/^https:\/\/generativelanguage\.googleapis\.com\/v1beta\/models\/[a-z0-9.\-]+:generateContent$/);
});

test('Ohne KI-Nutzung geht keine Anfrage nach aussen; Statistik ist standardmaessig aus', async ({ page, netz }) => {
    await ladeMit(page);
    await page.fill('#log-note', 'lokal');
    await page.evaluate(() => addLogEntry());
    await page.evaluate(() => logWatering(true));
    await page.reload();
    expect(netz.extern.map(e => e.url)).toEqual([]);
});

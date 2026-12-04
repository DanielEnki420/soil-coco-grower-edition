// Sicherheits-Regressionstests: XSS / HTML-Injection.
// Geprueft wird, ob eingeschleuster Code lief (window.__xss), ob Markup
// entstanden ist und ob der Text unveraendert sichtbar bleibt.
const { test, expect, STATE, ladeMit, FAKE_KEY, antwort } = require('./helpers');

const NUTZLAST = [
    '<img src=x onerror="window.__xss=(window.__xss||0)+1">',
    '<svg onload="window.__xss=(window.__xss||0)+1"></svg>',
    '"><script>window.__xss=(window.__xss||0)+1</script>',
    '<a href="javascript:window.__xss=1" id="boese">klick</a>',
];
const NORMAL = 'Blätter gelb 🌱 <3 & pH > 6 "ok" – Ünïcödé\nzweite Zeile';

async function keinXss(page) {
    await page.waitForTimeout(150);
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
}
async function eintrag(page, note) {
    await page.fill('#log-note', note);
    await page.evaluate(() => addLogEntry());
}

test('Tagebuch: Notiz wird als Text gespeichert und angezeigt (kein Stored XSS)', async ({ page }) => {
    await ladeMit(page);
    for (const p of NUTZLAST) await eintrag(page, p);
    await keinXss(page);
    const liste = page.locator('#log-entries');
    for (const p of NUTZLAST) await expect(liste).toContainText(p);
    expect(await liste.locator('img, svg, script, a#boese').count()).toBe(0);
    await page.reload();
    await keinXss(page);
    for (const p of NUTZLAST) await expect(page.locator('#log-entries')).toContainText(p);
    expect(await page.locator('#log-entries img, #log-entries svg, #log-entries script').count()).toBe(0);
});

test('Tagebuch: Sonderzeichen, Unicode und Zeilenumbrueche bleiben erhalten', async ({ page }) => {
    await ladeMit(page);
    await eintrag(page, NORMAL);
    const text = await page.locator('#log-entries .log-note').first().evaluate(e => e.innerText);
    expect(text).toBe(NORMAL);
});

test('Manipulierter gespeicherter Zustand (Datum, Woche, Phase, Werte, Substrat) fuehrt keinen Code aus', async ({ page, protokoll }) => {
    const logs = [
        { id: 1, date: NUTZLAST[0], ph: '<svg onload=window.__xss=1>', ec: 1, temp: null, rpH: null, note: 'datum-angriff', phase: '<img src=x onerror=window.__xss=1>', week: NUTZLAST[1], substrate: NUTZLAST[2] },
        { id: 2, date: '2026-01-01 10:00', note: 42 },
        'kein Objekt', null,
    ];
    await ladeMit(page, { [STATE]: JSON.stringify({ substrate: 'soil', lang: 'de', logs }) });
    await keinXss(page);
    await expect(page.locator('#log-entries')).toContainText('datum-angriff');
    expect(await page.locator('#log-entries img, #log-entries svg, #log-entries script').count()).toBe(0);
    expect(protokoll.fehler).toEqual([]);
});

test('Chat: eigene Frage und KI-Antwort werden als Text behandelt', async ({ page, netz }) => {
    netz.gemini.handler = antwort('Antwort ' + NUTZLAST.join(' '));
    await ladeMit(page, {}, {});
    await page.fill('#gemini-key', FAKE_KEY);
    await page.evaluate(() => saveApiKey());
    await page.fill('#chat-input', 'Frage ' + NUTZLAST[0]);
    await page.evaluate(() => { sendChat(); });
    await expect(page.locator('#chat-window .chat-msg.ai .content').last()).toContainText(NUTZLAST[0]);
    await expect(page.locator('#chat-window .chat-msg.user .content').last()).toContainText(NUTZLAST[0]);
    await keinXss(page);
    expect(await page.locator('#chat-window img, #chat-window svg, #chat-window script, #chat-window a#boese').count()).toBe(0);
});

test('Chat: Antwort, die nicht "..." ersetzt, wird ebenfalls als Text eingefuegt', async ({ page, netz }) => {
    // Zwei Fragen kurz hintereinander: die zweite Antwort landet im else-Zweig
    netz.gemini.handler = antwort(NUTZLAST[0]);
    await ladeMit(page);
    await page.fill('#gemini-key', FAKE_KEY);
    await page.evaluate(() => saveApiKey());
    await page.fill('#chat-input', 'eins');
    await page.evaluate(() => { sendChat(); });
    await page.fill('#chat-input', 'zwei');
    await page.evaluate(() => { sendChat(); });
    await expect(page.locator('#chat-window .chat-msg.ai .content', { hasText: 'onerror' })).toHaveCount(2);
    await keinXss(page);
    expect(await page.locator('#chat-window img').count()).toBe(0);
});

test('URL-Parameter und Fragment werden nicht in die Seite uebernommen', async ({ page }) => {
    const p = encodeURIComponent('<img src=x onerror="window.__xss=1">');
    await page.goto(`/index.html?q=${p}&lang=${p}&key=${p}#${p}`);
    await keinXss(page);
    expect(await page.locator('body img[src="x"]').count()).toBe(0);
});

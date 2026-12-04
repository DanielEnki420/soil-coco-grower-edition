// Persistenz, Einstellungen, Giessprotokoll (withFeed), Diagramm, Validierung.
const { test, expect, STATE, ladeMit, alleSpeicherwerte, zustand } = require('./helpers');

const VOLL = () => {
    const orig = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
        if (this === window.localStorage && !String(k).startsWith('__')) throw new DOMException('Quota exceeded', 'QuotaExceededError');
        return orig.call(this, k, v);
    };
};

test('Gespeicherte Intervalle werden beim Laden NICHT mit Standardwerten ueberschrieben', async ({ page }) => {
    await ladeMit(page);
    await page.selectOption('#water-interval', '4');
    await page.selectOption('#feed-interval', '3');
    expect((await zustand(page)).waterInterval).toBe(4);
    await page.reload();
    expect(await page.inputValue('#water-interval')).toBe('4');
    expect(await page.inputValue('#feed-interval')).toBe('3');
    const z = await zustand(page);
    expect(z.waterInterval).toBe(4);
    expect(z.feedInterval).toBe(3);
});

test('Substrat, Sprache und Tagebuch ueberstehen einen Reload', async ({ page }) => {
    await ladeMit(page);
    await page.evaluate(() => { setSubstrate('coco'); applyLang('it'); });
    await page.fill('#log-note', 'Reload-Test');
    await page.evaluate(() => addLogEntry());
    await page.reload();
    await expect(page.locator('.sub-btn.active')).toHaveAttribute('data-sub', 'coco');
    await expect(page.locator('.lang-btn.active')).toHaveAttribute('data-lang', 'it');
    await expect(page.locator('#log-entries')).toContainText('Reload-Test');
});

test('withFeed: "Nur Wasser" und "+ Naehrstoffe" wirken unterschiedlich auf die Naehrstoff-Erinnerung', async ({ page }) => {
    await ladeMit(page);
    await page.selectOption('#feed-interval', '2');
    await page.evaluate(() => logWatering(true));      // Guss 1 mit Duenger
    let z = await zustand(page);
    expect(z.wateringCount).toBe(1);
    expect(z.lastFeedCount).toBe(1);
    await expect(page.locator('#feed-next-display')).toContainText('3');   // naechste Duengung beim 3. Guss
    await page.evaluate(() => logWatering(false));     // Guss 2 nur Wasser
    z = await zustand(page);
    expect(z.wateringCount).toBe(2);
    expect(z.lastFeedCount).toBe(1);                   // Wasser setzt die Duengung nicht zurueck
    await expect(page.locator('#feed-next-display')).toHaveText(/Jetzt|Now|Adesso|Ahora/);
    await page.evaluate(() => logWatering(false));     // Guss 3 trotzdem nur Wasser -> weiter faellig
    await expect(page.locator('#feed-next-display')).toHaveText(/Jetzt|Now|Adesso|Ahora/);
    await page.evaluate(() => logWatering(true));      // Guss 4 mit Duenger
    expect((await zustand(page)).lastFeedCount).toBe(4);
    await expect(page.locator('#feed-next-display')).toContainText('6');
});

test('withFeed: alter Zustand ohne lastFeedCount wird sinnvoll uebernommen', async ({ page }) => {
    await ladeMit(page, { [STATE]: JSON.stringify({ wateringCount: 5, lastWatered: new Date().toISOString(), feedInterval: 2, waterInterval: 2 }) });
    const z = await zustand(page);
    expect(z.wateringCount).toBe(5);
    await expect(page.locator('#feed-next-display')).toHaveText(/Jetzt|beim 6/);   // altes Schema: Duengung bei 2, 4 -> 6
});

test('Diagramm zeigt die neuesten 20 Eintraege in zeitlicher Reihenfolge (alt -> neu), auch 0-Werte', async ({ page }) => {
    const logs = [];
    for (let i = 25; i >= 1; i--) logs.push({ id: i, date: `2026-11-${String(i).padStart(2, '0')} 10:00`, ph: 6 + i / 100, ec: i === 25 ? 0 : 1, temp: 20, note: '' });
    await ladeMit(page, { [STATE]: JSON.stringify({ logs }) });   // gespeichert: neueste zuerst
    const d = await page.evaluate(() => ({ labels: growChart.data.labels, ph: growChart.data.datasets[0].data, ec: growChart.data.datasets[1].data }));
    expect(d.labels.length).toBe(20);
    expect(d.labels[0]).toBe('11-06 10:00');
    expect(d.labels[19]).toBe('11-25 10:00');
    expect(d.ph[19]).toBeCloseTo(6.25, 5);
    expect(d.ec[19]).toBe(0);                 // 0 ist ein Messwert, keine Luecke
    // neuer Eintrag erscheint rechts
    await page.fill('#log-ph', '5.5');
    await page.fill('#log-note', 'neu');
    await page.evaluate(() => addLogEntry());
    const ph = await page.evaluate(() => growChart.data.datasets[0].data);
    expect(ph.at(-1)).toBe(5.5);
});

test('Ungueltige Messwerte werden abgelehnt; Eingaben bleiben stehen', async ({ page }) => {
    await ladeMit(page);
    for (const [feld, wert] of [['#log-ph', '15'], ['#log-ph', '-1'], ['#log-ec', '99'], ['#log-temp', '-40'], ['#log-rpH', '20']]) {
        await page.fill('#log-ph', ''); await page.fill('#log-ec', ''); await page.fill('#log-temp', ''); await page.fill('#log-rpH', '');
        await page.fill(feld, wert);
        await page.fill('#log-note', 'mit falschem Wert');
        await page.evaluate(() => addLogEntry());
        expect(await page.inputValue('#log-note')).toBe('mit falschem Wert');
        expect(await page.inputValue(feld)).toBe(wert);
        await expect(page.locator('#speicher-meldung')).toBeVisible();
    }
    expect(((await zustand(page)) || { logs: [] }).logs.length).toBe(0);
});

test('Leerer Eintrag (keine Werte, keine Notiz) wird nicht gespeichert', async ({ page }) => {
    await ladeMit(page);
    await page.evaluate(() => addLogEntry());
    expect(((await zustand(page)) || { logs: [] }).logs.length).toBe(0);
});

test('Speicher voll: sichtbare Meldung, Eintrag nicht verloren (Eingabe bleibt)', async ({ page, protokoll }) => {
    await page.addInitScript(VOLL);
    await page.goto('/index.html');
    await page.fill('#log-note', 'darf nicht verloren gehen');
    await page.fill('#log-ph', '6.2');
    await page.evaluate(() => addLogEntry());
    await expect(page.locator('#speicher-meldung')).toBeVisible();
    expect(await page.inputValue('#log-note')).toBe('darf nicht verloren gehen');
    expect(await page.inputValue('#log-ph')).toBe('6.2');
    expect(await page.locator('#log-entries .log-entry').count()).toBe(0);   // nichts vortaeuschen
    expect(protokoll.fehler).toEqual([]);
});

test('Speicher gesperrt: Rechner funktioniert, Hinweis sichtbar', async ({ page, protokoll }) => {
    await page.addInitScript(() => {
        Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('denied', 'SecurityError'); } });
    });
    await page.goto('/index.html');
    await expect(page.locator('#nutrient-table tbody tr').first()).toBeVisible();
    await expect(page.locator('#speicher-meldung')).toBeVisible();
    expect(protokoll.fehler).toEqual([]);
});

for (const roh of ['{"substrate":"coco","logs":[{"id":1', '[1,2,3]', 'null', '"text"']) {
    test(`Beschaedigter Zustand (${roh}) wird gesichert statt ueberschrieben`, async ({ page, protokoll }) => {
        await ladeMit(page, { [STATE]: roh });
        await expect(page.locator('#speicher-meldung')).toBeVisible();
        await page.fill('#log-note', 'weiterarbeiten');
        await page.evaluate(() => addLogEntry());
        const sp = await alleSpeicherwerte(page);
        const sich = Object.entries(sp.local).filter(([k]) => k.startsWith(STATE + '__sicherung_'));
        expect(sich.length).toBe(1);
        expect(sich[0][1]).toBe(roh);
        await page.reload();
        expect(Object.keys((await alleSpeicherwerte(page)).local).filter(k => k.startsWith(STATE + '__sicherung_')).length).toBe(1);
        expect(protokoll.fehler).toEqual([]);
    });
}

test('Felder mit falschem Typ werden verworfen, gueltige bleiben', async ({ page, protokoll }) => {
    await ladeMit(page, { [STATE]: JSON.stringify({ substrate: 'lava', lang: 'xx', wateringCount: -3, lastWatered: 'gestern',
        waterInterval: 99, feedInterval: 'x', logs: 'kein array' }) });
    expect(protokoll.fehler).toEqual([]);
    await expect(page.locator('.sub-btn.active')).toHaveAttribute('data-sub', 'soil');
    expect(await page.inputValue('#water-interval')).toBe('2');
    await expect(page.locator('#nutrient-table tbody tr').first()).toBeVisible();
    expect(await page.locator('body').innerText()).not.toMatch(/NaN|Invalid Date|undefined/);
});

test('Laden eines gueltigen Zustands schreibt nichts um', async ({ page }) => {
    const roh = JSON.stringify({ substrate: 'mix', lang: 'es', wateringCount: 3, lastWatered: '2026-11-30T08:00:00.000Z', lastFeedCount: 2,
        waterInterval: 7, feedInterval: 1, logs: [] });
    await ladeMit(page, { [STATE]: roh });
    expect(JSON.parse((await alleSpeicherwerte(page)).local[STATE])).toEqual(JSON.parse(roh));
    await expect(page.locator('#speicher-meldung')).toBeHidden();
});

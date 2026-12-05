// Laden, Konsolenfehler, Rechner, Darstellung (Desktop und Mobil laufen als
// eigene Playwright-Projekte, siehe playwright.config.js).
const { test, expect, ladeMit } = require('./helpers');

test('laedt ohne JavaScript-Fehler und ohne externe Anfragen', async ({ page, netz, protokoll }) => {
    await ladeMit(page);
    await page.waitForTimeout(800);
    expect(protokoll.fehler).toEqual([]);
    expect(protokoll.konsole.filter(m => m.typ === 'error').map(m => m.text)).toEqual([]);
    expect(netz.extern.map(e => e.url)).toEqual([]);
});

test('kein waagrechtes Scrollen der Seite', async ({ page }) => {
    await ladeMit(page, { scge_neu_gesehen: '1.4' });
    const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    expect(sw).toBeLessThanOrEqual(iw + 1);
});

test('Diagramm wird gezeichnet', async ({ page }) => {
    await ladeMit(page, { 'scge-state': JSON.stringify({ logs: [
        { id: 2, date: '2026-11-02 10:00', ph: 6.3, ec: 1.4, temp: 22, note: '' },
        { id: 1, date: '2026-11-01 10:00', ph: 6.1, ec: 1.2, temp: 21, note: '' }] }) });
    const box = await page.locator('#grow-chart').boundingBox();
    expect(box.width).toBeGreaterThan(100);
    expect(box.height).toBeGreaterThan(50);
    // Canvas enthaelt tatsaechlich Pixel (nicht leer)
    const gefuellt = await page.evaluate(() => {
        const c = document.getElementById('grow-chart'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n;
    });
    expect(gefuellt).toBeGreaterThan(500);
});

test('Rechner: Mengen skalieren mit dem Volumen', async ({ page }) => {
    await ladeMit(page);
    await page.selectOption('#phase-select', 'grow');
    await page.fill('#volume', '10');
    const a = await page.locator('#nutrient-table td.amount').allTextContents();
    await page.fill('#volume', '20');
    const b = await page.locator('#nutrient-table td.amount').allTextContents();
    expect(a.length).toBeGreaterThan(0);
    const z = s => parseFloat(s.replace(/\./g, '').replace(',', '.'));
    a.forEach((w, i) => expect(z(b[i])).toBeCloseTo(z(w) * 2, 1));
});

test('ungueltige Volumen- und Messwerte erzeugen kein NaN/Infinity', async ({ page }) => {
    await ladeMit(page);
    for (const v of ['', '-10', '1e308', '0']) {
        await page.fill('#volume', v);
        expect(await page.locator('#nutrient-table').innerText()).not.toMatch(/NaN|Infinity|undefined/);
    }
    for (const id of ['#ph', '#ec', '#temp', '#runoff-ph', '#runoff-ec']) if (await page.locator(id).count()) await page.fill(id, '-3');
    expect(await page.locator('#status-bar').innerText()).not.toMatch(/NaN|undefined/);
});

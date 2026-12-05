// Konfiguration fuer tests/daten-struktur.js (Soil & Coco Grower Edition).
// Prueft die Datei coco-brands.js UND den in index.html eingebetteten Block -
// beide muessen strukturell gueltig sein (Gleichheit prueft tests/coco-belege.js).
module.exports = {
    titel: 'Datenstruktur coco-brands.js (Soil & Coco Grower Edition)',
    quellen: [
        { datei: 'coco-brands.js', anfang: 'const COCO_MARKEN = ', ende: '\nif (typeof module' },
        { datei: 'index.html', anfang: 'const COCO_MARKEN = ', ende: '\n// ▲▲▲ Ende coco-brands.js' },
    ],
    pruefen(daten, f) {
        const M = daten['coco-brands.js'];
        if (!M) return [];
        let zeilen = 0, mitQuelle = 0, festText = 0;
        for (const [mk, m] of Object.entries(M)) {
            if (typeof m.name !== 'string' || !m.name.trim()) f(`${mk}: name fehlt`);
            if (m.quelle && typeof m.quelle === 'object' && m.quelle.de) mitQuelle++;
            for (const ph of ['grow', 'bloom']) {
                // Gleicher Name in mehreren Zeilen ist erlaubt (z. B. erst Blattspray,
                // spaeter Giesswasser) - aber nicht in derselben Woche.
                const belegt = new Map();
                for (const p of m[ph] || []) {
                    zeilen++;
                    if (p.fest) festText++;
                    const wochen = belegt.get(p.product) || new Set();
                    for (const w of p.weeks || []) {
                        if (wochen.has(w)) f(`${mk}/${ph}: Produkt "${p.product}" in Woche ${w} doppelt`);
                        wochen.add(w);
                    }
                    belegt.set(p.product, wochen);
                    if (Array.isArray(p.ml) && Array.isArray(p.weeks) && p.ml.length !== p.weeks.length)
                        f(`${mk}/${ph}/${p.product}: ${p.weeks.length} Wochen, aber ${p.ml.length} Mengen`);
                }
            }
        }
        return [
            `${Object.keys(M).length} Marken, ${zeilen} Produktzeilen (davon ${festText} mit fester Angabe statt Menge)`,
            `Marken mit datierter Herstellerquelle: ${mitQuelle} von ${Object.keys(M).length}`,
            `Quelle = Herstellerschema; keine wissenschaftliche Validierung. Belege liegen im privaten Grower-Repo (docs/hersteller-schemata/), nicht hier.`,
        ];
    },
};

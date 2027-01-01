// Avvio dell'app (30/12/2026): index.html vero in Chromium, senza accesso.
//   - i file dell'Inserimento (type="dopo/inserimento") non si scaricano per aprire l'app, poi si
//     caricano da soli una volta sola e nell'ordine di index.html;
//   - aprendo Inserimento prima che ci siano si caricano subito, con la bozza salvata nelle righe;
//   - se la rete manca: avviso, e la volta dopo si riprova solo quello che manca.
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const fs = require('fs');
const path = require('path');
const { RADICE } = require('./lib/pagine');
const { controlla, uguale, chiudi } = require('./lib/verifica');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const TIPI = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const DOPO = [...fs.readFileSync(path.join(RADICE, 'index.html'), 'utf8').matchAll(/<script type="dopo\/inserimento" src="([^"?]+)/g)].map(m => m[1]);

async function apri(browser, { rotto } = {}) {
  const contesto = await browser.newContext({ serviceWorkers: 'block' });
  const stato = { richiesti: [], errori: [], rotto };
  await contesto.route('**/*', (r) => {
    const url = new URL(r.request().url());
    if (url.hostname !== 'prova.local') return r.abort();
    const nome = decodeURIComponent(url.pathname).slice(1);
    if (DOPO.includes(nome)) { stato.richiesti.push(nome); if (stato.rotto === nome) return r.abort(); }
    const f = path.join(RADICE, nome);
    if (!f.startsWith(RADICE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: '' });
    return r.fulfill({ contentType: TIPI[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  const pg = await contesto.newPage();
  pg.on('pageerror', (e) => stato.errori.push(String(e.message || e).slice(0, 200)));
  await pg.goto('http://prova.local/index.html', { waitUntil: 'load' });
  return { pg, stato, contesto };
}
const pronto = (pg) => pg.waitForFunction(() => typeof _dopoAvviato !== 'undefined' && _dopoAvviato, null, { timeout: 12000 });

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  controlla(`${DOPO.length} file segnati per dopo`, DOPO.length > 5, DOPO);

  await Promise.all([
    (async () => {
      const { pg, stato } = await apri(browser);
      uguale('per aprire l\'app non si scarica l\'Inserimento', stato.richiesti, []);
      await pronto(pg);
      await pg.evaluate(() => caricaInserimento());
      uguale('poi si carica da solo, ogni file una volta e in ordine', stato.richiesti, DOPO);
      controlla('le righe vuote ci sono', await pg.evaluate(() => document.querySelectorAll('#entryTableBody tr').length > 0));
      uguale('nessun errore JavaScript', stato.errori, []);
    })(),
    (async () => {
      const { pg, stato } = await apri(browser);
      await pg.evaluate(() => { addEventListener('unhandledrejection', e => { throw e.reason; }); prefEntryDraftSet(JSON.stringify([{ name: 'PAL 185', qty: 2 }])); apriDettaglioWidget('inserimento', null); });
      await pronto(pg);
      controlla('Inserimento aperto subito: file caricati e bozza nelle righe', await pg.evaluate(() => [...document.querySelectorAll('#entryTableBody input')].some(i => i.value === 'PAL 185')) && stato.richiesti.length === DOPO.length);
      uguale('nessun errore JavaScript aprendolo subito', stato.errori, []);
    })(),
    (async () => {
      const { pg, stato } = await apri(browser, { rotto: 'ui/entry.ui.js' });
      const prima = await pg.evaluate(async () => { window.__avvisi = []; window.mostraAvviso = (t) => __avvisi.push(t); return [await caricaInserimento(), __avvisi.length]; });
      uguale('rete assente: lo dice', prima, [false, 1]);
      await pg.waitForFunction((n) => _dopoCaricati.size === n - 1, DOPO.length, { timeout: 5000 });
      stato.rotto = null; stato.richiesti.length = 0;
      uguale('riprovando funziona', await pg.evaluate(() => caricaInserimento()), true);
      uguale('e riscarica solo il file mancante', stato.richiesti, ['ui/entry.ui.js']);
    })(),
  ]);
  await browser.close();
  chiudi();
})().catch((e) => { console.log('CRASH', e.stack); process.exit(1); });

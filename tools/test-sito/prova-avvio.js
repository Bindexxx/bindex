// Avvio dell'app (30/12/2026): index.html vero in Chromium.
//   - i file dell'Inserimento (type="dopo/inserimento") non si scaricano per aprire l'app, poi si
//     caricano da soli una volta sola e nell'ordine di index.html;
//   - aprendo Inserimento prima che ci siano si caricano subito, con la bozza salvata nelle righe;
//   - se la rete manca: avviso, e la volta dopo si riprova solo quello che manca.
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const fs = require('fs');
const path = require('path');
const { RADICE } = require('./lib/pagine');
const { IO, lancia, apriSito } = require('./lib/sito-finto');
const { controlla, uguale, chiudi } = require('./lib/verifica');

const DOPO = [...fs.readFileSync(path.join(RADICE, 'index.html'), 'utf8').matchAll(/<script type="dopo\/inserimento" src="([^"?]+)/g)].map(m => m[1]);
const pronto = (pg) => pg.waitForFunction((n) => _dopoCaricati.size === n, DOPO.length, { timeout: 12000 });

(async () => {
  const browser = await lancia();
  controlla(`${DOPO.length} file segnati per dopo`, DOPO.length > 5, DOPO);

  async function apri(opzioni = {}) {
    const stato = { richiesti: [], rotto: null };
    const conta = (r) => {
      const nome = new URL(r.request().url()).pathname.slice(1);
      stato.richiesti.push(nome);
      return stato.rotto === nome ? r.abort() : r.fallback();
    };
    return { ...await apriSito(browser, 'index.html', { ...opzioni, prepara: (cx) => cx.route((url) => DOPO.includes(url.pathname.slice(1)), conta) }), stato };
  }

  await Promise.all([
    (async () => {
      const { pg, stato, errori } = await apri();
      uguale('per aprire l\'app non si scarica l\'Inserimento', stato.richiesti, []);
      await pronto(pg);
      uguale('poi si carica da solo, ogni file una volta e in ordine', stato.richiesti, DOPO);
      uguale('nessun errore JavaScript', errori, []);
    })(),
    (async () => {
      const { pg, stato, errori } = await apri({ dentro: true });
      await pg.evaluate((id) => { addEventListener('unhandledrejection', e => { throw e.reason; }); prefEntryDraftSet(id, JSON.stringify({ carte: [{ name: 'PAL 185', qty: 2 }] })); return apriDettaglioWidget('inserimento', null); }, IO.id);
      await pg.waitForSelector('#entryTableBody input').catch(() => {});
      uguale('Inserimento aperto subito: file caricati, bozza nelle righe e una vuota in fondo', [stato.richiesti.length, await pg.evaluate(() => insRighe().map(insLeggiRiga).map(r => [r.name, r.qty]))], [DOPO.length, [['PAL 185', 2], ['', 1]]]);
      uguale('nessun errore JavaScript aprendolo subito', errori, []);
    })(),
    (async () => {
      const { pg, stato } = await apri();
      stato.rotto = 'ui/entry.ui.js';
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

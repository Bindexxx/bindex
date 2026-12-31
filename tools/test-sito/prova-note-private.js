// Note private (sql/205, 30/12/2026): le vede solo chi le ha scritte.
// binder-pubblico.html, wishlist.html e scaffali-pubblico.html veri in Chromium, con un Supabase finto
// che manda ancora le note come il DB di prima: nell'elenco e nella scheda aperta non devono comparire.
// Reverse holo e prima edizione, che prima stavano nelle note, si leggono dal link Cardmarket.
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { RADICE } = require('./lib/pagine');
const { controlla, uguale, chiudi } = require('./lib/verifica');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const TIPI = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const U = '00000000-0000-0000-0000-00000000000a', B = '00000000-0000-0000-0000-0000000000b1', C = '00000000-0000-0000-0000-0000000000c1';
const NOTA = 'comprata a 3 euro da un amico';
const LINK = 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Base-Set/Pikachu?language=5';

const CARTA = { id: C, nome: 'Pikachu', codice: 'BS 58', lingua: 'IT', condizione: 'NM', qty: 2, prezzo: 5, prezzo_obiettivo: null, note: NOTA, url: LINK + '&isReverseHolo=Y&isFirstEd=Y', immagine: null, riservato: 0 };
const SEALED = { id: C, nome: 'Pikachu Box', codice: null, set_espansione: '151', lingua: 'IT', integrita_packaging: 'sigillato_integro', integrita_minima: 'sigillato_integro', qty: 1, prezzo: 50, prezzo_obiettivo: null, note: NOTA, immagine: null, riservato: 0 };
const INFO = (tipo) => [{ nome: 'Prova', tipo, location_valore: null, layout: '3x3', colore: null, owner_id: U, nickname: 'Uno' }];
const CASI = [
  ['binder pubblico', 'binder-pubblico.html?binder=' + B, { leggi_binder_pubblico_info: INFO('location'), leggi_binder_pubblico: [CARTA] }, 'apriFlipCard', true],
  ['binder Scambio', 'binder-pubblico.html?binder=' + B, { leggi_binder_pubblico_info: INFO('scambio'), leggi_binder_pubblico: [CARTA] }, 'apriFlipCard', true],
  ['wishlist condivisa', 'wishlist.html?u=' + U, { leggi_binder_id_owner: B, leggi_binder_pubblico_info: INFO('wishlist'), leggi_wishlist_condivisa: [CARTA], leggi_wishlist_sealed_condivisa: [SEALED] }, 'apriFlipCard', true],
  ['scaffale pubblico', 'scaffali-pubblico.html?scaffale=' + B, { leggi_scaffale_pubblico_info: INFO('libero'), leggi_scaffale_pubblico: [SEALED] }, 'apriImmagineIngrandita', false],
  ['scaffale Scambio', 'scaffali-pubblico.html?scaffale=' + B, { leggi_scaffale_pubblico_info: INFO('scambio'), leggi_scaffale_pubblico: [SEALED] }, 'apriImmagineIngrandita', false],
];

async function provaPagina(browser, [nome, indirizzo, risposte, apri, varianti]) {
  const contesto = await browser.newContext({ serviceWorkers: 'block' });
  const errori = [];
  await contesto.route('**/*', (r) => {
    const url = new URL(r.request().url());
    if (url.hostname.endsWith('supabase.co')) {
      const f = url.pathname.split('/').pop();
      const dati = f in risposte ? risposte[f] : url.pathname.includes('/rpc/') ? null : [];
      return r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(dati) });
    }
    if (url.hostname !== 'prova.local') return r.abort();
    const f = path.join(RADICE, decodeURIComponent(url.pathname));
    if (!f.startsWith(RADICE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: '' });
    return r.fulfill({ contentType: TIPI[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  const pg = await contesto.newPage();
  pg.on('pageerror', (e) => errori.push(String(e.message || e).slice(0, 200)));
  await pg.goto('http://prova.local/' + indirizzo);
  await pg.waitForFunction(() => typeof carte !== 'undefined' && carte.length === 1, null, { timeout: 10000 });
  const elenco = await pg.evaluate(async (apri) => {
    renderLista();
    if (typeof caricaCatalogoSealed === 'function') await caricaCatalogoSealed();
    const html = document.body.innerHTML;
    await window[apri](carte[0].id);
    return html;
  }, apri);
  const scheda = await pg.evaluate(() => document.getElementById('immagineModal').textContent);
  const html = elenco + await pg.evaluate(() => document.body.innerHTML);
  if (process.env.SCATTI) await pg.screenshot({ path: path.join(process.env.SCATTI, `note-${nome.replace(/ /g, '-')}.png`) });
  await contesto.close();
  controlla(`${nome}: la carta c'è, nell'elenco e nella scheda`, elenco.includes('Pikachu') && scheda.includes('Pikachu'), scheda.trim().slice(0, 150));
  controlla(`${nome}: la nota non si vede da nessuna parte`, !html.includes(NOTA));
  if (varianti) controlla(`${nome}: reverse holo e prima edizione si vedono lo stesso`, elenco.includes('✨ Reverse holo · Prima edizione') && scheda.includes('✨ Reverse holo · Prima edizione'), scheda.trim().slice(0, 150));
  uguale(`${nome}: nessun errore JavaScript`, errori, []);
}

(async () => {
  const c = vm.createContext({ URL, document: { createElement: () => ({}), addEventListener() {} } });
  vm.runInContext(fs.readFileSync(path.join(RADICE, 'utils/comuni.js'), 'utf8'), c);
  uguale('varianti dal link', [LINK, LINK + '&isReverseHolo=Y', LINK + '&isFirstEd=Y', LINK + '&isReverseHolo=N', '#', null].map(x => c.variantiDaLink(x)), ['', 'Reverse holo', 'Prima edizione', '', '', '']);

  const index = fs.readFileSync(path.join(RADICE, 'index.html'), 'utf8');
  uguale('campi Note: c\'è scritto che le vedi solo tu', ['editNote', 'editSealedNote', 'editWsNote'].filter(id => !new RegExp(`<label for="${id}">Note <span[^>]*>— le vedi solo tu</span></label>\\s*<input type="text" id="${id}"[ >]`).test(index)), []);

  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  for (const caso of CASI) await provaPagina(browser, caso);
  await browser.close();
  chiudi();
})().catch((e) => { console.log('CRASH', e.stack); process.exit(1); });

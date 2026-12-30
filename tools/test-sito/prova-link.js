// Link delle pagine pubbliche (31/12/2026): l'identificativo nell'indirizzo si controlla prima di usarlo e un
// messaggio d'errore si vede sempre come testo. binder-pubblico.html, scaffali-pubblico.html e wishlist.html veri
// in Chromium con Supabase finto. In più le foto reali (sql/206): si aprono anche con un apostrofo nel percorso.
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { RADICE } = require('./lib/pagine');
const { controlla, uguale, chiudi } = require('./lib/verifica');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const TIPI = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const BUONO = '00000000-0000-0000-0000-0000000000B1';
const TESTO = 'finto <b id="intruso">grassetto</b>';
const INFO = [{ nome: 'Prova', tipo: 'extra', layout: '3x3', owner_id: BUONO }];
const PAGINE = [['wishlist.html', 'u'], ['binder-pubblico.html', 'binder'], ['scaffali-pubblico.html', 'scaffale']];

const CARTA = { id: BUONO, nome: 'Pikachu', codice: 'BS 58', lingua: 'IT', condizione: 'NM', qty: 1, prezzo: 5, prezzo_obiettivo: null, url: null, immagine: null, riservato: 0 };
const FOTO = { carta_id: BUONO, tipo: 'fronte', etichetta: null, storage_path: `${BUONO}/l'altra foto.jpg`, creato_il: '2026-12-31T10:00:00Z' };

// risposte = { funzione: righe } per le funzioni che devono riuscire; le altre rispondono con un errore.
async function pagina(browser, indirizzo, risposte) {
  const contesto = await browser.newContext({ serviceWorkers: 'block' });
  const chiamate = [], errori = [];
  await contesto.route('**/*', (r) => {
    const url = new URL(r.request().url());
    if (url.hostname.endsWith('supabase.co')) {
      const f = url.pathname.split('/').pop();
      const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers: h, body: '' });
      chiamate.push(f);
      if (f in risposte) return r.fulfill({ contentType: 'application/json', headers: h, body: JSON.stringify(risposte[f]) });
      // Un errore del DB ripete quello che ha ricevuto: qui dentro c'è dell'HTML.
      return r.fulfill({ status: 400, contentType: 'application/json', headers: h, body: JSON.stringify({ code: '22P02', message: TESTO }) });
    }
    if (url.hostname !== 'prova.local') return r.abort();
    const f = path.join(RADICE, decodeURIComponent(url.pathname));
    if (!f.startsWith(RADICE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: '' });
    return r.fulfill({ contentType: TIPI[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  const pg = await contesto.newPage();
  pg.on('pageerror', (e) => errori.push(String(e.message || e).slice(0, 200)));
  await pg.goto('http://prova.local/' + indirizzo);
  return { pg, contesto, chiamate, errori };
}

async function apri(browser, nome, parametro, valore) {
  const { pg, contesto, chiamate, errori } = await pagina(browser, `${nome}?${parametro}=${encodeURIComponent(valore)}`, { leggi_binder_pubblico_info: INFO, leggi_scaffale_pubblico_info: INFO });
  await pg.waitForFunction(() => document.querySelector('#listaContainer .stato-errore'), null, { timeout: 10000 }).catch(() => {});
  const esito = await pg.evaluate(async () => {
    if (typeof caricaCatalogoSealed === 'function') await caricaCatalogoSealed();
    const sealed = document.getElementById('listaContainerSealed');
    return { testo: document.getElementById('listaContainer').textContent.trim(), sealed: sealed ? sealed.textContent.trim() : null, intruso: !!document.getElementById('intruso') };
  });
  await contesto.close();
  return { ...esito, chiamate, errori };
}

async function provaFoto(browser) {
  const { pg, contesto, errori } = await pagina(browser, 'binder-pubblico.html?binder=' + BUONO, { leggi_binder_pubblico_info: INFO, leggi_binder_pubblico: [CARTA], leggi_foto_carte: [FOTO] });
  await pg.waitForFunction(() => typeof carte !== 'undefined' && carte.length === 1, null, { timeout: 10000 });
  await pg.evaluate(() => apriFlipCard(carte[0].id));
  await pg.locator('.fr-mini').first().waitFor({ state: 'attached', timeout: 10000 });
  const aperta = await pg.evaluate(() => { document.querySelector('.fr-mini').click(); const i = document.querySelector('#frVisore img'); return i && decodeURIComponent(i.src); });
  await contesto.close();
  controlla('foto reale con un apostrofo nel percorso: si apre la foto giusta', !!aperta && aperta.endsWith('/foto-carte/' + FOTO.storage_path), aperta);
  uguale('foto reale: nessun errore JavaScript', errori, []);
}

(async () => {
  const c = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(RADICE, 'utils/comuni.js'), 'utf8'), c);
  uguale('eUuid: solo identificativi interi', [BUONO, BUONO.toLowerCase(), BUONO.slice(1), BUONO + 'a', ' ' + BUONO, TESTO, '', null].map(x => c.eUuid(x)), [true, true, false, false, false, false, false, false]);

  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  await Promise.all([provaFoto(browser), ...PAGINE.map(async ([nome, parametro]) => {
    const [storpio, corto, errore] = await Promise.all([TESTO, BUONO.slice(0, 20), BUONO].map(v => apri(browser, nome, parametro, v)));
    uguale(`${nome}: indirizzo storpiato, "Link non valido" e nessuna lettura dal DB`, [/^Link non valido/.test(storpio.testo), storpio.intruso, storpio.chiamate], [true, false, []]);
    uguale(`${nome}: indirizzo tagliato, idem`, [/^Link non valido/.test(corto.testo), corto.chiamate], [true, []]);
    controlla(`${nome}: il messaggio d'errore si vede come testo`, errore.testo.includes(TESTO) && !errore.intruso && (errore.sealed === null || errore.sealed.includes(TESTO)), errore);
    uguale(`${nome}: nessun errore JavaScript`, [...storpio.errori, ...corto.errori, ...errore.errori], []);
  })]);
  await browser.close();
  chiudi();
})().catch((e) => { console.log('CRASH', e.stack); process.exit(1); });

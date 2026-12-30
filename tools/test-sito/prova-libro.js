// Il raccoglitore che si sfoglia (ui/binder-libro.ui.js, 30/12/2026) è uno solo per l'app e per le
// pagine pubbliche: qui si apre in Chromium in index.html, binder-pubblico.html e wishlist.html, su
// PC e telefono, e si prova quello che cambia da una pagina all'altra.
// DISEGNO=file scrive il disegno di ogni pagina: serve a confrontare due versioni (BINDEX_SITO).
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const fs = require('fs');
const path = require('path');
const { RADICE } = require('./lib/pagine');
const { controlla, chiudi } = require('./lib/verifica');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const TIPI = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const SCHERMI = { pc: { width: 1280, height: 860 }, telefono: { width: 390, height: 844 } };

// Dentro la pagina: 20 carte, layout 3x3 → 3 pagine.
function disegna({ pagina, tipo }) {
  const riga = (i) => ({ id: 'c' + i, name: `Carta "${i}" <b>`, code: 'SVI ' + i, qty: i % 3 + (tipo === 'scambio' ? 0 : 1), qtyDisponibile: i % 3 + 1, quantitaOfferta: i % 4, price: i, prezzoObiettivo: i, createdAt: new Date(2026, 0, i + 1).toISOString(), immagine: null });
  const lista = Array.from({ length: 20 }, (_, i) => riga(i));
  let wrap = document.getElementById('binderLibroWrap');
  for (let e = wrap; e && e !== document.body; e = e.parentElement) if (getComputedStyle(e).display === 'none') e.style.setProperty('display', 'block', 'important');
  if (pagina === 'index.html') {
    _bindersElenco = [{ id: 'b1', nome: 'Il <i>mio', tipo, layout: '3x3' }];
    _binderAttivo = 'b1'; _binderLayout = '3x3'; _carteBinderAttivoCache = lista;
  } else {
    carte = lista; _binderInfo = { nome: 'Il <i>mio', tipo, layout: '3x3', colore: '#336699' };
    _copertinaRisolta = false;
    if (pagina === 'binder-pubblico.html') { _libroSelezionabile = tipo === 'scambio'; _libroPrezzoObiettivo = tipo === 'wishlist'; }
  }
  renderBinderLibro();
}
const leggi = () => ({ html: document.getElementById('binderLibroWrap').innerHTML, pagine: [...document.querySelectorAll('.libro-pagina-numero')].map(x => x.textContent),
  modo: _libro.modo, k: _libro.k, misure: [_libro.pw, _libro.ph], b: !!document.querySelector('#binderLibroWrap b, #binderLibroWrap .libro-copertina i:not([class])') });

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  const disegni = {};
  const casi = [['index.html', 'extra'], ['index.html', 'scambio'], ['index.html', 'location'], ['binder-pubblico.html', 'scambio'], ['binder-pubblico.html', 'location'], ['wishlist.html', 'wishlist']];
  await Promise.all(Object.entries(SCHERMI).map(async ([schermo, viewport]) => {
    const contesto = await browser.newContext({ viewport, serviceWorkers: 'block' });
    await contesto.route('**/*', (r) => {
      const url = new URL(r.request().url());
      if (url.hostname !== 'prova.local') return r.abort();
      const f = path.join(RADICE, decodeURIComponent(url.pathname));
      if (!f.startsWith(RADICE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: '' });
      return r.fulfill({ contentType: TIPI[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
    });
    for (const [pagina, tipo] of casi) {
      const nome = `${pagina} (${tipo}, ${schermo})`;
      const pg = await contesto.newPage();
      const errori = [];
      pg.on('pageerror', (e) => errori.push(String(e.message || e).slice(0, 200)));
      await pg.goto('http://prova.local/' + pagina, { waitUntil: 'load' });
      await pg.waitForTimeout(300);
      await pg.evaluate(disegna, { pagina, tipo });
      const copertina = await pg.evaluate(leggi);
      // Avanti fino in fondo e indietro di uno, aspettando la fine di ogni giro.
      const passi = [];
      const gira = async (fn) => { await pg.evaluate((n) => window[n](), fn); await pg.waitForFunction(() => !_libro.animando, null, { timeout: 5000 }); passi.push(await pg.evaluate(leggi)); };
      while (await pg.evaluate(() => _libroPuoAvanti())) await gira('binderPaginaAvanti');
      const fondo = passi.at(-1);
      await gira('binderPaginaIndietro');
      disegni[nome] = [copertina, ...passi];
      // L'app parte dalla copertina, le pagine pubbliche dalla prima pagina.
      const inizio = pagina === 'index.html' ? 0 : 1;
      controlla(`${nome}: si sfoglia fino all'ultima pagina e indietro`, copertina.k === inizio && fondo && fondo.k === inizio + passi.length - 1 && passi.at(-1).k === fondo.k - 1 && fondo.pagine.includes('3'), passi.map(p => p.k));
      controlla(`${nome}: nomi mostrati come testo`, !passi.some(p => p.b) && !copertina.b);
      const tutto = passi.map(p => p.html).join('');
      const ha = (c) => tutto.includes(c);
      const attesi = pagina === 'index.html'
        ? { 'binder-slot-remove-btn': tipo === 'extra', 'binder-slot-scambio-badge': tipo === 'scambio', '×2': tipo !== 'scambio' }
        : { 'binder-slot-remove-btn': false, 'binder-slot-scambio-badge': false, '×2': tipo === 'location' };
      controlla(`${nome}: sulle carte c'è solo quello che serve lì`, Object.entries(attesi).every(([c, v]) => ha(c) === v), Object.keys(attesi).map(c => [c, ha(c)]));
      controlla(`${nome}: nessun errore JavaScript`, errori.length === 0, errori);
      await pg.close();
    }
  }));
  if (process.env.DISEGNO) fs.writeFileSync(process.env.DISEGNO, JSON.stringify(disegni, Object.keys(disegni).sort().concat(['html', 'pagine', 'modo', 'k', 'misure', 'b']), 1));
  await browser.close();
  chiudi();
})().catch((e) => { console.log('CRASH', e.stack); process.exit(1); });

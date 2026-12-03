// Pagine aperte (come le app aperte del telefono; sul PC barra delle applicazioni e Visualizzazione
// attività come Windows) e avviso "carte da sistemare" nella tendina (30/11/2026, audit dei click B2 e
// B3-1): index.html vero in Chromium da un server locale, Supabase finto.
//   PC (1280×860):
//   - barra in basso centrata: il tasto pokéball fa da Start (sta nel primo posto), poi ▢ e le pagine
//     aperte nell'ordine in cui sono state aperte, lineetta sotto quella attiva; dentro lo schermo anche
//     in home; un clic cambia pagina senza cambiare l'ordine; sulla pagina attiva torna alla home;
//   - passando sopra un'icona l'anteprima con la miniatura; la ✕ toglie la pagina;
//   - ▢ apre la Visualizzazione attività: finestre con miniatura, quella aperta evidenziata; clic ci
//     porta, ✕ chiude, frecce + Invio, Esc e clic nel vuoto chiudono; la barra resta visibile sopra;
//   - le miniature non hanno id doppi né name (i radio veri restano com'erano).
//   Telefono (390×844, dito vero):
//   - ◁ e ▢ ai lati del tasto, come Android; ◁ solo a pagina aperta: pagina prima, poi "home";
//   - ▢ apre le app recenti: schede grandi in fila, quella aperta al centro; un tocco ci porta;
//     trascinandola in su si chiude; chiusa quella aperta, uscendo si torna alla home; "Chiudi tutte";
//     Esc, indietro e il tasto pokéball chiudono la vista; ◁ ● ▢ restano visibili sopra;
//   - tasti nello schermo, allineati e cliccabili; il piede di Inserimento non ci finisce sotto.
//   Per tutti e due: solo le pagine aperte; al massimo 6 (esce quella visitata meno di recente);
//   restano dopo il ricarico e sono di quell'utente.
//   Avviso (ui/queue-correzioni.ui.js): con carte da sistemare una notifica nella tendina, una sola,
//   non ripetuta ricaricando, aggiornata con una carta nuova; toccandola si apre Inserimento su "Carte
//   con problemi"; a zero carte la notifica non letta sparisce.
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { RADICE } = require('./lib/pagine');
const { controlla, uguale, chiudi } = require('./lib/verifica');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const CHIAVE_SESSIONE = 'sb-xpfibrzsffurdlypxnrw-auth-token';
const TIPI = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webp': 'image/webp',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.mp3': 'audio/mpeg', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json' };
const RETE_BLOCCATA = /Failed to load resource|net::ERR_|WebSocket|ERR_BLOCKED|status of 40[0134]/i;

function server() {
  return new Promise((ok) => {
    const s = http.createServer((req, res) => {
      let p = decodeURIComponent(req.url.split('?')[0]);
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(RADICE, p);
      if (!f.startsWith(RADICE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'Content-Type': TIPI[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(res);
    }).listen(0, '127.0.0.1', () => ok(s));
  });
}

const IO = { id: 'u-io', email: 'io@test.local', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} };
const SESSIONE = { access_token: 'at', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'rt', user: IO };
const CORREZIONI = [];
const riga = (id, nome) => ({ id, owner_id: IO.id, nome, tipo: 'carta', errore_msg: 'Nessun risultato su Cardmarket', opzioni_disambiguazione: [], creato_il: new Date().toISOString() });

// sito pronto: home coi widget e niente sopra il tasto in basso
const PRONTO = () => {
  const p = document.getElementById('cardsyncPanel');
  const t = document.getElementById('btnFisicoTelefono');
  if (!t || (p && p.style.display === 'block') || document.querySelectorAll('.widget-tile').length === 0) return false;
  const r = t.getBoundingClientRect();
  const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return !!(e && e.closest('#btnFisicoTelefono'));
};

function supabaseFinto() {
  return async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const json = (status, corpo, extra) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', ...(extra || {}) }, body: JSON.stringify(corpo) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (url.pathname === '/auth/v1/user') return json(200, IO);
    if (url.pathname.startsWith('/auth/v1/')) return json(401, { code: 401, msg: 'Supabase finto' });
    if (url.pathname === '/rest/v1/correzioni_manuali_carte') {
      const n = CORREZIONI.length;
      return json(200, req.method() === 'HEAD' ? [] : CORREZIONI, { 'content-range': n ? `0-${n - 1}/${n}` : '*/0' });
    }
    if (url.pathname.startsWith('/rest/v1/rpc/')) return json(200, null);
    if (url.pathname.startsWith('/rest/v1/')) return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'content-range': '*/0' }, body: '[]' });
    return json(404, { error: 'not_found' });
  };
}


const STATO = () => {
  const vis = (el) => !!(el && !el.hidden && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
  const ind = document.getElementById('paIndietro');
  const barra = document.getElementById('paBarra');
  const vista = document.getElementById('paRecentiVista') ? 'recenti' : (document.getElementById('paAttivitaVista') ? 'attivita' : null);
  return {
    modo: document.body.classList.contains('pa-telefono') ? 'telefono' : (document.body.classList.contains('pa-pc') ? 'pc' : null),
    aperta: document.body.classList.contains('phone-detail-open') ? (document.querySelector('.container .view-section.active') || {}).id : null,
    indietro: vis(ind) ? ind.getAttribute('aria-label') : null,
    recenti: vis(document.getElementById('paRecenti')),
    barra: vis(barra) ? [...barra.querySelectorAll('.pa-barra-app')].map(b => b.dataset.tab) : null,
    attiva: barra ? (barra.querySelector('.pa-barra-app.pa-attiva') || {}).dataset?.tab || null : null,
    vista,
    schede: [...document.querySelectorAll('.pa-app, .pa-finestra')].map(e => e.dataset.tab),
    schedaAttiva: (document.querySelector('.pa-app.pa-attiva, .pa-finestra.pa-attiva') || {}).dataset?.tab || null,
  };
};

async function contesto(browser, base, vp, tocco) {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: vp, hasTouch: !!tocco, isMobile: !!tocco });
  await ctx.route(/\.supabase\.co\//, supabaseFinto());
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => (/\.supabase\.co\//.test(r.request().url()) ? r.fallback() : r.abort()));
  await ctx.routeWebSocket(/supabase\.co/, (ws) => ws.close());
  const pg = await ctx.newPage();
  const errori = [];
  pg.on('pageerror', (e) => { errori.push(String(e.message || e).slice(0, 200)); if (process.env.DEBUG) console.log('PAGEERR', e.message); });
  pg.on('console', (m) => { if (m.type() === 'error' && !RETE_BLOCCATA.test(m.text())) errori.push('console: ' + m.text().slice(0, 200)); });
  await pg.goto(`${base}/releases/latest-version.txt`);
  await pg.evaluate(({ chiave, sessione }) => {
    localStorage.clear();
    localStorage.setItem('cardsyncMantieniAccesso', 'si');
    localStorage.setItem('cardsyncBenvenutoVisto', 'true');
    localStorage.setItem(chiave, JSON.stringify(sessione));
  }, { chiave: CHIAVE_SESSIONE, sessione: SESSIONE });
  const entra = async () => {
    await pg.goto(`${base}/index.html`, { waitUntil: 'load' });
    await pg.waitForFunction(PRONTO, null, { timeout: 15000 });
    await pg.waitForTimeout(2600);                    // la schermata "Continua come …" (2 s) se c'è
    await pg.waitForFunction(PRONTO, null, { timeout: 15000 });
  };
  const stato = () => pg.evaluate(STATO);
  const recenti = () => pg.evaluate(() => (prefPagineRecentiGet('u-io') || []).map(x => x.tab));
  const apriDallaHome = async (tab) => {
    await pg.evaluate(async (tab) => {
      if (document.body.classList.contains('phone-detail-open')) { chiudiDettaglioWidget(); await new Promise(r => setTimeout(r, 450)); }
      await apriDettaglioWidget(tab, null);
    }, tab);
    await pg.waitForTimeout(350);
  };
  const aHome = async () => { await pg.evaluate(() => { if (document.body.classList.contains('phone-detail-open')) chiudiDettaglioWidget(); }); await pg.waitForTimeout(550); };
  const centro = (sel) => pg.evaluate((sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; }, sel);
  const scatta = async (nome) => { if (process.env.SCATTI) await pg.screenshot({ path: path.join(process.env.SCATTI, nome) }); };
  return { ctx, pg, errori, entra, stato, recenti, apriDallaHome, aHome, centro, scatta };
}

(async () => {
  const s = await server();
  const base = `http://127.0.0.1:${s.address().port}`;
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  console.log(`\nSito provato: ${RADICE}\n`);

  // ════════════ PC ════════════
  CORREZIONI.push(riga('k1', 'Pikachu ex SSP 238'), riga('k2', 'Tynamo xBLK 030'));
  const P = await contesto(browser, base, { width: 1280, height: 860 });
  const { pg } = P;
  await P.entra();

  let st = await P.stato();
  uguale('PC, utente nuovo: barra in basso con solo Start e ▢', [st.modo, st.barra, st.indietro, st.recenti], ['pc', [], null, false]);
  const startAPosto = () => pg.evaluate(() => {
    const t = document.getElementById('btnFisicoTelefono').getBoundingClientRect();
    const s = document.querySelector('#paBarra .pa-barra-start').getBoundingClientRect();
    const b = document.getElementById('paBarra').getBoundingClientRect();
    const e = document.elementFromPoint(t.left + t.width / 2, t.top + t.height / 2);
    return {
      alCentro: Math.abs((t.left + t.right) / 2 - (s.left + s.right) / 2) < 2 && Math.abs((t.top + t.bottom) / 2 - (b.top + b.bottom) / 2) < 2,
      dentro: b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight,
      centrata: Math.abs((b.left + b.right) / 2 - innerWidth / 2) < 30,
      cliccabile: !!(e && e.closest('#btnFisicoTelefono')),
    };
  });
  uguale('…in home: il tasto pokéball sta al primo posto della barra, barra centrata e dentro lo schermo', await startAPosto(), { alCentro: true, dentro: true, centrata: true, cliccabile: true });
  await P.scatta('pagine-pc-home-vuota.png');

  await pg.click('#paBarra .pa-barra-tv');
  await pg.waitForTimeout(250);
  st = await P.stato();
  controlla('▢ senza pagine aperte: "Nessuna pagina aperta"', st.vista === 'attivita' && await pg.evaluate(() => /Nessuna pagina aperta/.test(document.getElementById('paAttivitaVista').textContent)), st);
  await pg.mouse.click(640, 300);
  await pg.waitForTimeout(200);
  uguale('…clic nel vuoto: si chiude', (await P.stato()).vista, null);

  for (const t of ['visualizzazione', 'inserimento', 'prezzi']) await P.apriDallaHome(t);
  uguale('si ricordano solo le pagine aperte, dalla più vecchia alla più recente', await P.recenti(), ['visualizzazione', 'inserimento', 'prezzi']);
  st = await P.stato();
  uguale('barra: le 3 pagine in quell\'ordine, lineetta sotto Prezzi', [st.barra, st.attiva], [['visualizzazione', 'inserimento', 'prezzi'], 'prezzi']);
  uguale('…a pagina aperta il tasto è ancora al primo posto, barra dentro lo schermo', await startAPosto(), { alCentro: true, dentro: true, centrata: true, cliccabile: true });

  await pg.click('#paBarra .pa-barra-app[data-tab="visualizzazione"]');
  await pg.waitForTimeout(400);
  st = await P.stato();
  uguale('clic su Collezione nella barra: si va lì, l\'ordine resta', [st.aperta, st.attiva, await P.recenti()], ['visualizzazione', 'visualizzazione', ['visualizzazione', 'inserimento', 'prezzi']]);
  await pg.click('#paBarra .pa-barra-app[data-tab="visualizzazione"]');
  await pg.waitForTimeout(600);
  uguale('clic sull\'icona della pagina aperta: torna alla home (come "riduci a icona")', (await P.stato()).aperta, null);
  await pg.click('#paBarra .pa-barra-app[data-tab="inserimento"]');
  await pg.waitForTimeout(500);
  uguale('…e dalla home un clic riapre Inserimento', (await P.stato()).aperta, 'inserimento');

  // anteprima passandoci sopra
  await pg.waitForTimeout(700);
  uguale('dopo il clic, restando sull\'icona, nessuna anteprima', await pg.evaluate(() => !!document.getElementById('paAnteprima')), false);
  await pg.mouse.move(640, 300);
  await pg.waitForTimeout(300);
  const icona = await P.centro('#paBarra .pa-barra-app[data-tab="prezzi"]');
  await pg.mouse.move(icona.x, icona.y);
  await pg.waitForTimeout(150);
  const presto = await pg.evaluate(() => !!document.getElementById('paAnteprima'));
  await pg.waitForTimeout(600);
  const ant = await pg.evaluate(() => { const p = document.getElementById('paAnteprima'); return p ? { nome: p.querySelector('.pa-anteprima-nome').textContent, mini: !!p.querySelector('.pa-mini-foglio'), dentro: (() => { const r = p.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0; })() } : null; });
  uguale('passando sopra Prezzi: non subito, poi l\'anteprima con la miniatura', [presto, ant], [false, { nome: 'Controllo prezzi', mini: true, dentro: true }]);
  await P.scatta('pagine-pc-anteprima.png');
  await pg.click('#paAnteprima');
  await pg.waitForTimeout(400);
  uguale('clic sull\'anteprima: si va su Prezzi', [(await P.stato()).aperta, await pg.evaluate(() => !!document.getElementById('paAnteprima'))], ['prezzi', false]);
  await pg.mouse.move(640, 300);
  await pg.waitForTimeout(300);
  uguale('…togliendo il mouse l\'anteprima non c\'è', await pg.evaluate(() => !!document.getElementById('paAnteprima')), false);

  for (const t of ['binder', 'sealed', 'richieste']) await P.apriDallaHome(t);
  uguale('6 pagine aperte', await P.recenti(), ['visualizzazione', 'inserimento', 'prezzi', 'binder', 'sealed', 'richieste']);
  const radioPrima = await pg.evaluate(() => [...document.querySelectorAll('input[type="radio"]:checked')].filter(e => !e.closest('#paAttivitaVista')).map(e => e.name + '=' + e.value).sort().join('|'));

  // Visualizzazione attività
  await pg.click('#paBarra .pa-barra-tv');
  await pg.waitForTimeout(400);
  st = await P.stato();
  uguale('▢: Visualizzazione attività con le 6 pagine, Scambi (aperta) evidenziata', [st.vista, st.schede, st.schedaAttiva], ['attivita', ['visualizzazione', 'inserimento', 'prezzi', 'binder', 'sealed', 'richieste'], 'richieste']);
  const vistaInfo = await pg.evaluate(() => {
    const v = document.getElementById('paAttivitaVista');
    const ids = [...v.querySelectorAll('[id]')].map(e => e.id);
    const doppi = ids.filter(id => document.querySelectorAll('#' + CSS.escape(id)).length > 1 && !document.querySelector('.view-section#' + CSS.escape(id)));
    const f = [...v.querySelectorAll('.pa-finestra')].map(e => e.getBoundingClientRect());
    let acc = 0; for (let i = 0; i < f.length; i++) for (let j = i + 1; j < f.length; j++) { const a = f[i], b = f[j]; if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) acc++; }
    const barra = document.getElementById('paBarra').getBoundingClientRect();
    const e = document.elementFromPoint(barra.left + 70, (barra.top + barra.bottom) / 2);
    return {
      miniature: v.querySelectorAll('.pa-mini-foglio').length,
      senzaName: v.querySelectorAll('[name]').length === 0,
      doppi: doppi.length,
      dentro: f.every(r => r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= barra.top),
      accavallate: acc,
      barraSopra: !!(e && e.closest('#paBarra')),
    };
  });
  uguale('…miniature vere, nessun name né id doppio, finestre dentro e sopra la barra, barra ancora usabile', vistaInfo, { miniature: 6, senzaName: true, doppi: 0, dentro: true, accavallate: 0, barraSopra: true });
  const radioDopo = await pg.evaluate(() => [...document.querySelectorAll('input[type="radio"]:checked')].filter(e => !e.closest('#paAttivitaVista')).map(e => e.name + '=' + e.value).sort().join('|'));
  uguale('…i radio veri restano com\'erano', radioDopo, radioPrima);
  await P.scatta('pagine-pc-attivita.png');
  await pg.keyboard.press('ArrowLeft');
  await pg.keyboard.press('ArrowLeft');
  await pg.keyboard.press('Enter');
  await pg.waitForTimeout(400);
  st = await P.stato();
  uguale('frecce + Invio: si apre Binders, vista chiusa, ordine uguale', [st.aperta, st.vista, await P.recenti()], ['binder', null, ['visualizzazione', 'inserimento', 'prezzi', 'binder', 'sealed', 'richieste']]);

  await pg.click('#paBarra .pa-barra-tv');
  await pg.waitForTimeout(300);
  await pg.hover('.pa-finestra[data-tab="sealed"]');
  await pg.click('.pa-finestra[data-tab="sealed"] .pa-chiudi');
  await pg.waitForTimeout(250);
  st = await P.stato();
  uguale('✕ su Sealed: la finestra sparisce, la vista resta', [st.vista, st.schede], ['attivita', ['visualizzazione', 'inserimento', 'prezzi', 'binder', 'richieste']]);
  uguale('indietro: il primo livello da chiudere è la vista', await pg.evaluate(() => _indLivelloInCima() === paChiudiPanoramica), true);
  await pg.keyboard.press('Escape');
  await pg.waitForTimeout(250);
  st = await P.stato();
  uguale('Esc: chiude la vista, la pagina resta', [st.vista, st.aperta], [null, 'binder']);
  await pg.click('#paBarra .pa-barra-tv');
  await pg.waitForTimeout(300);
  const tasto = await P.centro('#btnFisicoTelefono');
  await pg.mouse.click(tasto.x, tasto.y);
  await pg.waitForTimeout(600);
  st = await P.stato();
  uguale('tasto pokéball con la vista aperta: chiude la vista e torna alla home', [st.vista, st.aperta], [null, null]);

  // la settima pagina
  await pg.evaluate(async () => { await _paVai({ tab: 'visualizzazione' }); });
  await pg.waitForTimeout(300);
  await P.apriDallaHome('sealed');
  await P.apriDallaHome('wishlist');
  uguale('la settima: esce Inserimento (visitata meno di recente), non Collezione', await P.recenti(), ['visualizzazione', 'prezzi', 'binder', 'richieste', 'sealed', 'wishlist']);
  await P.aHome();
  await P.entra();
  st = await P.stato();
  uguale('dopo il ricarico la barra le ha ancora', st.barra, ['visualizzazione', 'prezzi', 'binder', 'richieste', 'sealed', 'wishlist']);
  uguale('sono di questo utente (un altro sullo stesso browser non le vede)', await pg.evaluate(() => [prefPagineRecentiGet('u-io').length, prefPagineRecentiGet('u-bill')]), [6, null]);
  await pg.click('#paBarra .pa-barra-tv');
  await pg.waitForTimeout(300);
  const fredde = await pg.evaluate(() => [document.querySelectorAll('#paAttivitaVista .pa-mini-vuota').length, document.querySelectorAll('#paAttivitaVista .pa-mini-foglio').length]);
  uguale('dopo il ricarico, pagine non ancora riaperte: pokéball grande al posto della miniatura', fredde, [6, 0]);
  await pg.click('.pa-chiudi-tutte');
  await pg.waitForTimeout(300);
  st = await P.stato();
  uguale('"Chiudi tutte": elenco vuoto, barra senza pagine', [await P.recenti(), st.barra, st.vista], [[], [], null]);

  // piede di Inserimento sopra la barra
  await P.apriDallaHome('inserimento');
  const piedePc = await pg.evaluate(async () => {
    const p = document.querySelector('#inserimento .ins-piede');
    const lungo = document.createElement('div'); lungo.style.height = '1600px';
    p.parentElement.insertBefore(lungo, p);
    await new Promise(r => setTimeout(r, 200));
    const rp = p.getBoundingClientRect();
    const sotto = ['paBarra', 'btnFisicoTelefono'].filter(id => { const r = document.getElementById(id).getBoundingClientRect(); return r.left < rp.right && rp.left < r.right && r.top < rp.bottom && rp.top < r.bottom; });
    lungo.remove();
    return sotto;
  });
  uguale('PC, Inserimento con tante righe: il piede (Salva) non finisce sotto la barra', piedePc, []);
  await P.aHome();

  // ── avviso nella tendina
  const avvisi = () => pg.evaluate(() => CSBar.getNotifications().filter(n => n.target === '#problemi').map(n => ({ titolo: n.title, testo: n.text, letta: n.read })));
  const a1 = await avvisi();
  uguale('2 carte da sistemare: una notifica nella tendina', a1.map(a => [a.titolo, a.letta]), [['2 carte da sistemare', false]]);
  controlla('…dice che l\'estensione non le ha trovate', /2 carte che l'estensione non ha trovato su Cardmarket/.test(a1[0] && a1[0].testo), a1);
  const pallino = await pg.evaluate(() => CSBar.getUnreadCount());
  controlla('…e conta nel numero rosso della tendina', pallino >= 1, pallino);

  await P.entra();
  const a2 = await avvisi();
  uguale('ricaricando: sempre una sola notifica', a2.length, 1);

  CORREZIONI.push(riga('k3', 'Victini xBLK 012'));
  await pg.evaluate(() => _controllaCarteDaSistemare());
  const a3 = await avvisi();
  uguale('una carta nuova: una notifica sola, col numero giusto', a3.map(a => a.titolo), ['3 carte da sistemare']);
  controlla('…col nome della carta nuova', /Victini xBLK 012: l'estensione non l'ha trovata/.test(a3[0] && a3[0].testo), a3);

  const idAvviso = await pg.evaluate(() => CSBar.getNotifications().find(n => n.target === '#problemi').id);
  if (process.env.SCATTI) {
    await pg.waitForTimeout(300);
    await pg.screenshot({ path: path.join(process.env.SCATTI, 'avviso-pallino.png') });
  }
  await pg.evaluate(() => { CSBar.open(); });
  await pg.waitForTimeout(400);
  if (process.env.SCATTI) await pg.screenshot({ path: path.join(process.env.SCATTI, 'avviso-tendina.png') });
  await pg.click(`.csb-notif[data-notif="${idAvviso}"]`);
  await pg.waitForTimeout(1200);
  const dopoTocco = await pg.evaluate(() => ({
    aperta: (document.querySelector('.container .view-section.active') || {}).id,
    pannello: document.getElementById('pannelloCarteProblemi').style.display,
    vede: (() => { const r = document.getElementById('pannelloCarteProblemi').getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; })(),
  }));
  uguale('toccando la notifica: Inserimento, "Carte con problemi" in vista', dopoTocco, { aperta: 'inserimento', pannello: 'block', vede: true });

  CORREZIONI.length = 0;
  CORREZIONI.push(riga('k9', 'Altra'));
  await pg.evaluate(() => _controllaCarteDaSistemare());
  CORREZIONI.length = 0;
  await pg.evaluate(() => _controllaCarteDaSistemare());
  const a4 = await avvisi();
  controlla('a zero carte la notifica non letta sparisce', a4.every(a => a.letta), a4);


  controlla('PC: nessun errore nella pagina', P.errori.length === 0, P.errori);
  await P.ctx.close();

  // ════════════ Telefono (dito vero) ════════════
  const T = await contesto(browser, base, { width: 390, height: 844 }, true);
  const tel = T.pg;
  await T.entra();
  const cdp = await T.ctx.newCDPSession(tel);
  const dito = async (da, a, passi = 8) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: da.x, y: da.y }] });
    for (let i = 1; i <= passi; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: da.x + (a.x - da.x) * i / passi, y: da.y + (a.y - da.y) * i / passi }] });
      await tel.waitForTimeout(16);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await tel.waitForTimeout(350);
  };

  st = await T.stato();
  uguale('telefono, in home: ▢ sì, ◁ no, niente barra', [st.modo, st.recenti, st.indietro, st.barra], ['telefono', true, null, null]);
  for (const t of ['visualizzazione', 'inserimento', 'prezzi']) await T.apriDallaHome(t);
  st = await T.stato();
  uguale('su Prezzi: ◁ porta a Inserisci', [st.aperta, st.indietro, st.recenti], ['prezzi', 'Indietro: Inserisci', true]);
  const tasti = await tel.evaluate(() => {
    const q = ['paIndietro', 'btnFisicoTelefono', 'paRecenti'].map(id => document.getElementById(id).getBoundingClientRect());
    const sopra = (id) => { const r = document.getElementById(id).getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!(e && e.closest('#' + id)); };
    return {
      dentro: q.every(r => r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight),
      ordinati: q[0].right < q[1].left && q[1].right < q[2].left,
      allineati: Math.abs((q[0].top + q[0].bottom) / 2 - (q[1].top + q[1].bottom) / 2) < 3 && Math.abs((q[2].top + q[2].bottom) / 2 - (q[1].top + q[1].bottom) / 2) < 3,
      cliccabili: sopra('paIndietro') && sopra('paRecenti') && sopra('btnFisicoTelefono'),
    };
  });
  uguale('◁ ● ▢: nello schermo, in fila, allineati e cliccabili', tasti, { dentro: true, ordinati: true, allineati: true, cliccabili: true });
  await T.scatta('pagine-tel-pagina.png');
  await tel.tap('#paIndietro');
  await tel.waitForTimeout(400);
  st = await T.stato();
  uguale('tocco su ◁: Inserimento, poi ◁ porta a Collezione; l\'ordine resta', [st.aperta, st.indietro, await T.recenti()], ['inserimento', 'Indietro: Collezione', ['visualizzazione', 'inserimento', 'prezzi']]);
  await tel.tap('#paIndietro');
  await tel.waitForTimeout(400);
  uguale('su Collezione (la più vecchia) ◁ dice "Torna alla home"', (await T.stato()).indietro, 'Torna alla home');
  await tel.tap('#paIndietro');
  await tel.waitForTimeout(600);
  st = await T.stato();
  uguale('…e ci torna: home, ◁ sparito', [st.aperta, st.indietro], [null, null]);

  await T.apriDallaHome('inserimento');
  uguale('Inserimento riaperto dalla home diventa la più recente', await T.recenti(), ['visualizzazione', 'prezzi', 'inserimento']);
  await tel.tap('#paRecenti');
  await tel.waitForTimeout(400);
  st = await T.stato();
  uguale('▢: app recenti con le 3 pagine, Inserimento (aperta) evidenziata', [st.vista, st.schede, st.schedaAttiva], ['recenti', ['visualizzazione', 'prezzi', 'inserimento'], 'inserimento']);
  const fila = await tel.evaluate(() => {
    const a = document.querySelector('.pa-app.pa-attiva .pa-app-schermo').getBoundingClientRect();
    const t = document.getElementById('paRecenti').getBoundingClientRect();
    const e = document.elementFromPoint(t.left + t.width / 2, t.top + t.height / 2);
    return {
      alCentro: Math.abs((a.left + a.right) / 2 - innerWidth / 2) < 3,
      sopraITasti: a.bottom < t.top,
      miniature: document.querySelectorAll('#paRecentiVista .pa-mini-foglio').length,
      tastiUsabili: !!(e && e.closest('#paRecenti')),
    };
  });
  uguale('…la scheda aperta è al centro, sopra ◁ ● ▢ che restano usabili; miniature vere', fila, { alCentro: true, sopraITasti: true, miniature: 3, tastiUsabili: true });
  await T.scatta('pagine-tel-recenti.png');
  const sc0 = await tel.evaluate(() => document.querySelector('.pa-recenti-fila').scrollLeft);
  const cA = await T.centro('.pa-app.pa-attiva .pa-app-schermo');
  await dito({ x: cA.x + 60, y: cA.y }, { x: cA.x + 260, y: cA.y });
  await tel.waitForTimeout(400);
  const sc1 = await tel.evaluate(() => document.querySelector('.pa-recenti-fila').scrollLeft);
  controlla('scorrendo di lato col dito si vedono le altre schede', sc1 < sc0 - 50, { sc0, sc1 });
  const cP = await T.centro('.pa-app[data-tab="prezzi"] .pa-app-schermo');
  await tel.tap('.pa-app[data-tab="prezzi"] .pa-app-schermo', { position: { x: cP.w / 2, y: 60 } }).catch(async () => { await tel.evaluate(() => document.querySelector('.pa-app[data-tab="prezzi"]').click()); });
  await tel.waitForTimeout(450);
  st = await T.stato();
  uguale('tocco su Prezzi: si va lì, vista chiusa, ordine uguale', [st.aperta, st.vista, await T.recenti()], ['prezzi', null, ['visualizzazione', 'prezzi', 'inserimento']]);

  await tel.tap('#paRecenti');
  await tel.waitForTimeout(400);
  await tel.evaluate(() => document.querySelector('.pa-app[data-tab="visualizzazione"]').scrollIntoView({ inline: 'center' }));
  await tel.waitForTimeout(300);
  const cV = await T.centro('.pa-app[data-tab="visualizzazione"] .pa-app-schermo');
  await dito({ x: cV.x, y: cV.y + 40 }, { x: cV.x + 4, y: cV.y - 220 });
  await tel.waitForTimeout(300);
  st = await T.stato();
  uguale('trascinando in su Collezione: la scheda si chiude, la vista resta', [st.vista, st.schede, await T.recenti()], ['recenti', ['prezzi', 'inserimento'], ['prezzi', 'inserimento']]);
  await tel.evaluate(() => document.querySelector('.pa-app[data-tab="prezzi"]').scrollIntoView({ inline: 'center' }));
  await tel.waitForTimeout(300);
  const cQ = await T.centro('.pa-app[data-tab="prezzi"] .pa-app-schermo');
  await dito({ x: cQ.x, y: cQ.y + 40 }, { x: cQ.x, y: cQ.y - 40 });
  uguale('trascinando poco: la scheda torna al suo posto', (await T.stato()).schede, ['prezzi', 'inserimento']);
  await dito({ x: cQ.x, y: cQ.y + 40 }, { x: cQ.x, y: cQ.y - 220 });
  await tel.waitForTimeout(300);
  st = await T.stato();
  uguale('chiusa anche Prezzi (quella aperta)', [st.schede, await T.recenti()], [['inserimento'], ['inserimento']]);
  await tel.mouse.click(195, 40).catch(() => {});
  await tel.evaluate(() => { const v = document.getElementById('paRecentiVista'); if (v) v.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  await tel.waitForTimeout(600);
  st = await T.stato();
  uguale('…uscendo dalla vista si torna alla home, come sul telefono', [st.vista, st.aperta], [null, null]);

  await T.apriDallaHome('visualizzazione');
  await tel.tap('#paRecenti');
  await tel.waitForTimeout(300);
  uguale('indietro con la vista aperta: chiude la vista', await tel.evaluate(() => _indLivelloInCima() === paChiudiPanoramica), true);
  await tel.tap('#paRecenti');
  await tel.waitForTimeout(250);
  st = await T.stato();
  uguale('▢ di nuovo: chiude la vista, la pagina resta', [st.vista, st.aperta], [null, 'visualizzazione']);
  await tel.tap('#paRecenti');
  await tel.waitForTimeout(250);
  await tel.tap('.pa-chiudi-tutte');
  await tel.waitForTimeout(600);
  st = await T.stato();
  uguale('"Chiudi tutte": elenco vuoto e home', [await T.recenti(), st.aperta, st.vista], [[], null, null]);

  // piede di Inserimento
  await T.apriDallaHome('inserimento');
  const piedeTel = await tel.evaluate(async () => {
    const p = document.querySelector('#inserimento .ins-piede');
    const lungo = document.createElement('div'); lungo.style.height = '1600px';
    p.parentElement.insertBefore(lungo, p);
    await new Promise(r => setTimeout(r, 200));
    const rp = p.getBoundingClientRect();
    const sotto = ['paIndietro', 'paRecenti', 'btnFisicoTelefono'].filter(id => { const r = document.getElementById(id).getBoundingClientRect(); return r.width && r.left < rp.right && rp.left < r.right && r.top < rp.bottom && rp.top < r.bottom; });
    lungo.remove();
    return sotto;
  });
  uguale('telefono, Inserimento con tante righe: il piede (Salva) non finisce sotto ◁ ● ▢', piedeTel, []);
  await T.aHome();
  await T.scatta('pagine-tel-home.png');
  controlla('telefono: nessun errore', T.errori.length === 0, T.errori);
  await T.ctx.close();

  await browser.close();
  s.close();
  chiudi();
})().catch((e) => { console.log('CRASH', e.stack); process.exit(1); });

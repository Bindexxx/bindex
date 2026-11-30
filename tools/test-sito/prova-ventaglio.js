// Ventaglio dal tasto e avviso "carte da sistemare" nella tendina (30/11/2026, audit dei click
// B2-3 e B3-1): index.html vero in Chromium da un server locale, Supabase finto.
//   Ventaglio (ui/ventaglio.ui.js):
//   - tieni premuto il tasto in basso → le pokéball della home a ventaglio (+ Cerca); lasci il dito
//     su una → la pagina si apre subito, senza animazione di cattura;
//   - a pagina aperta la sua pokéball è accesa; lasciando sul tasto il ventaglio resta aperto e il
//     click che segue non chiude la pagina; poi un tocco su un'altra → si cambia pagina;
//   - tasto destro apre il ventaglio; Esc e "indietro" chiudono il ventaglio e non la pagina;
//   - un click semplice fa come prima (niente doppio click: rallenterebbe ogni click).
//   Avviso (ui/queue-correzioni.ui.js):
//   - con carte da sistemare arriva una notifica nella tendina ("2 carte da sistemare"), una sola;
//   - ricaricando la pagina non si ripete; una carta nuova → una notifica col numero giusto;
//   - toccandola si apre Inserimento su "Carte con problemi"; a zero carte la notifica non letta sparisce.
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

(async () => {
  const s = await server();
  const base = `http://127.0.0.1:${s.address().port}`;
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  console.log(`\nSito provato: ${RADICE}\n`);
  const contesto = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 860 } });
  await contesto.route(/\.supabase\.co\//, supabaseFinto());
  await contesto.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => (/\.supabase\.co\//.test(r.request().url()) ? r.fallback() : r.abort()));
  await contesto.routeWebSocket(/supabase\.co/, (ws) => ws.close());
  const pg = await contesto.newPage();
  const errori = [];
  pg.on("pageerror", (e) => { errori.push(String(e.message || e).slice(0, 200)); if (process.env.DEBUG) console.log("PAGEERR", e.message); });
  pg.on('console', (m) => { if (m.type() === 'error' && !RETE_BLOCCATA.test(m.text())) errori.push('console: ' + m.text().slice(0, 200)); });

  CORREZIONI.push(riga('k1', 'Pikachu ex SSP 238'), riga('k2', 'Tynamo xBLK 030'));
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
  await entra();

  const centroTasto = () => pg.evaluate(() => { const r = document.getElementById('btnFisicoTelefono').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  const centroVoce = (sel) => pg.evaluate((sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, sel);
  const stato = () => pg.evaluate(() => ({
    ventaglio: !!document.getElementById('ventaglio'),
    voci: [...document.querySelectorAll('#ventaglio .vtg-voce .vtg-nome')].map(e => e.textContent),
    accesa: document.querySelector('#ventaglio .vtg-accesa .vtg-nome')?.textContent || null,
    aperta: document.body.classList.contains('phone-detail-open') ? (document.querySelector('.container .view-section.active') || {}).id : null,
  }));

  // ── 1. tieni premuto dalla home, lasci su Controllo prezzi
  let t = await centroTasto();
  await pg.mouse.move(t.x, t.y);
  await pg.mouse.down();
  await pg.waitForSelector('#ventaglio', { timeout: 2000 }).catch(() => {});
  await pg.waitForTimeout(400);
  const s1 = await stato();
  uguale('tieni premuto: ventaglio con i widget della home + Cerca', s1.voci, ['Collezione', 'Inserisci', 'Prezzi', 'Binders', 'Sealed', 'Cerca']);
  controlla('…dalla home nessuna accesa', s1.ventaglio && s1.accesa === null, s1);
  const vPrezzi = await centroVoce('#ventaglio .vtg-voce:nth-of-type(3)');
  await pg.mouse.move(vPrezzi.x, vPrezzi.y, { steps: 6 });
  const t0 = Date.now();
  await pg.mouse.up();
  await pg.waitForFunction(() => document.body.classList.contains('phone-detail-open'), null, { timeout: 3000 });
  const ms = Date.now() - t0;
  const s2 = await stato();
  uguale('lasciato su Prezzi: si apre Controllo prezzi', s2.aperta, 'prezzi');
  controlla('…subito, senza animazione di cattura (< 1 s)', ms < 1000 && !s2.ventaglio, { ms, ...s2 });

  // ── 2. a pagina aperta: accesa, lasciato sul tasto resta aperto e la pagina non si chiude
  t = await centroTasto();
  await pg.mouse.move(t.x, t.y);
  await pg.mouse.down();
  await pg.waitForTimeout(550);
  await pg.mouse.up();
  await pg.waitForTimeout(250);
  const s3 = await stato();
  controlla('a pagina aperta: la sua pokéball è accesa', s3.accesa === 'Prezzi', s3);
  controlla('lasciato sul tasto: ventaglio ancora aperto e pagina ancora aperta', s3.ventaglio && s3.aperta === 'prezzi', s3);
  const vColl = await centroVoce('#ventaglio .vtg-voce:nth-of-type(1)');
  await pg.mouse.click(vColl.x, vColl.y);
  await pg.waitForTimeout(500);
  const s4 = await stato();
  uguale('un tocco su Collezione: si passa lì', [s4.aperta, s4.ventaglio], ['visualizzazione', false]);

  // ── 3. tasto destro, Esc e indietro chiudono solo il ventaglio
  t = await centroTasto();
  await pg.mouse.click(t.x, t.y, { button: 'right' });
  await pg.waitForTimeout(200);
  const s5 = await stato();
  controlla('tasto destro: ventaglio', s5.ventaglio, s5);
  await pg.keyboard.press('Escape');
  await pg.waitForTimeout(200);
  const s6 = await stato();
  uguale('Esc: chiude il ventaglio, la pagina resta', [s6.ventaglio, s6.aperta], [false, 'visualizzazione']);
  await pg.mouse.click(t.x, t.y, { button: 'right' });
  await pg.waitForTimeout(150);
  const indietro = await pg.evaluate(() => { const f = _indLivelloInCima(); return f === chiudiVentaglio; });
  uguale('indietro: il primo livello da chiudere è il ventaglio', indietro, true);
  await pg.evaluate(() => chiudiVentaglio());

  // ── 4. click semplice come prima, doppio click apre il ventaglio
  t = await centroTasto();
  await pg.mouse.click(t.x, t.y);
  await pg.waitForTimeout(700);
  const s7 = await stato();
  uguale('click semplice a pagina aperta: torna alla home', [s7.aperta, s7.ventaglio], [null, false]);
  t = await centroTasto();
  await pg.mouse.click(t.x, t.y, { button: 'right' });
  await pg.waitForTimeout(300);
  const s8 = await stato();
  controlla('dalla home, tasto destro: ventaglio aperto', s8.ventaglio && s8.aperta === null, s8);
  await pg.mouse.click(30, 30);
  await pg.waitForTimeout(200);
  controlla('tocco fuori: si chiude', !(await stato()).ventaglio, await stato());
  await pg.evaluate(() => { if (document.body.classList.contains('phone-detail-open')) chiudiDettaglioWidget(); });
  await pg.waitForTimeout(500);

  // ── 5. avviso nella tendina
  const avvisi = () => pg.evaluate(() => CSBar.getNotifications().filter(n => n.target === '#problemi').map(n => ({ titolo: n.title, testo: n.text, letta: n.read })));
  const a1 = await avvisi();
  uguale('2 carte da sistemare: una notifica nella tendina', a1.map(a => [a.titolo, a.letta]), [['2 carte da sistemare', false]]);
  controlla('…dice che l\'estensione non le ha trovate', /2 carte che l'estensione non ha trovato su Cardmarket/.test(a1[0] && a1[0].testo), a1);
  const pallino = await pg.evaluate(() => CSBar.getUnreadCount());
  controlla('…e conta nel numero rosso della tendina', pallino >= 1, pallino);

  await entra();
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

  // ── 6. tanti widget, su PC e su telefono: le sfere stanno nello schermo e non si accavallano
  const disposizione = (quanti, foto) => pg.evaluate(async ({ quanti, foto }) => {
    _layoutWidget.forEach((w, i) => { w.visibile = i < quanti; });
    apriVentaglio(false);
    await new Promise(r => setTimeout(r, 500));
    const r = [...document.querySelectorAll('#ventaglio .vtg-sfera, #ventaglio .vtg-nome')].map(e => e.getBoundingClientRect());
    const fuori = r.filter(q => q.left < 0 || q.top < 0 || q.right > innerWidth || q.bottom > innerHeight).length;
    let accavallate = 0;
    for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) {
      const a = r[i], b = r[j];
      if (a.left < b.right - 2 && b.left < a.right - 2 && a.top < b.bottom - 2 && b.top < a.bottom - 2) accavallate++;
    }
    const n = document.querySelectorAll('#ventaglio .vtg-voce').length;
    if (!foto) chiudiVentaglio();
    return { n, fuori, accavallate };
  }, { quanti, foto: !!foto });
  const scatto = async (nome) => { if (process.env.SCATTI) await pg.screenshot({ path: path.join(process.env.SCATTI, nome) }); await pg.evaluate(() => chiudiVentaglio()); };
  await disposizione(5, true); await scatto('ventaglio-pc-5.png');
  const pcTanti = await disposizione(99, true); await scatto('ventaglio-pc-tutti.png');
  controlla(`PC, tutti i widget (${pcTanti.n}): dentro lo schermo, nessuna sfera o nome accavallato`, pcTanti.n > 20 && pcTanti.fuori === 0 && pcTanti.accavallate === 0, pcTanti);
  await pg.setViewportSize({ width: 390, height: 844 });
  await pg.waitForTimeout(400);
  const telTanti = await disposizione(99, true); await scatto('ventaglio-tel-tutti.png');
  controlla(`telefono 390×844, tutti i widget (${telTanti.n}): dentro lo schermo, nessuna sfera o nome accavallato`, telTanti.fuori === 0 && telTanti.accavallate === 0, telTanti);
  const telPochi = await disposizione(5, true); await scatto('ventaglio-tel-5.png');
  controlla('telefono, pochi widget: dentro e senza accavallarsi (sfere e nomi)', telPochi.fuori === 0 && telPochi.accavallate === 0, telPochi);

  // ── 7. telefono vero (touch): tieni premuto col dito, scorri su Prezzi, lascia
  const ctxTel = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await ctxTel.route(/\.supabase\.co\//, supabaseFinto());
  await ctxTel.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => (/\.supabase\.co\//.test(r.request().url()) ? r.fallback() : r.abort()));
  await ctxTel.routeWebSocket(/supabase\.co/, (ws) => ws.close());
  const tel = await ctxTel.newPage();
  const erroriTel = [];
  tel.on('pageerror', (e) => erroriTel.push(String(e.message || e).slice(0, 200)));
  await tel.goto(`${base}/releases/latest-version.txt`);
  await tel.evaluate(({ chiave, sessione }) => {
    localStorage.clear();
    localStorage.setItem('cardsyncMantieniAccesso', 'si');
    localStorage.setItem('cardsyncBenvenutoVisto', 'true');
    localStorage.setItem(chiave, JSON.stringify(sessione));
  }, { chiave: CHIAVE_SESSIONE, sessione: SESSIONE });
  await tel.goto(`${base}/index.html`, { waitUntil: 'load' });
  await tel.waitForFunction(PRONTO, null, { timeout: 15000 });
  await tel.waitForTimeout(2600);
  await tel.waitForFunction(PRONTO, null, { timeout: 15000 });
  const cdp = await ctxTel.newCDPSession(tel);
  const tt = await tel.evaluate(() => { const r = document.getElementById('btnFisicoTelefono').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: tt.x, y: tt.y }] });
  await tel.waitForTimeout(600);
  const voceTel = await tel.evaluate(() => { const v = [...document.querySelectorAll('#ventaglio .vtg-voce')].find(b => /Prezzi/i.test(b.textContent)); if (!v) return null; const r = v.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  controlla('telefono: tenendo premuto col dito si apre il ventaglio', !!voceTel, voceTel);
  if (voceTel) {
    for (let i = 1; i <= 6; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: tt.x + (voceTel.x - tt.x) * i / 6, y: tt.y + (voceTel.y - tt.y) * i / 6 }] });
      await tel.waitForTimeout(30);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await tel.waitForTimeout(700);
    const fine = await tel.evaluate(() => ({ ventaglio: !!document.getElementById('ventaglio'), aperta: document.body.classList.contains('phone-detail-open') ? (document.querySelector('.container .view-section.active') || {}).id : null }));
    uguale('…scorri sul Prezzi e lasci: si apre Controllo prezzi', fine, { ventaglio: false, aperta: 'prezzi' });
  }
  controlla('telefono: nessun errore', erroriTel.length === 0, erroriTel);
  await ctxTel.close();

  controlla('nessun errore nella pagina', errori.length === 0, errori);
  await browser.close();
  s.close();
  chiudi();
})().catch((e) => { console.log('CRASH', e.stack); process.exit(1); });

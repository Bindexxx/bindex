// Ultime pagine (frecce ‹ › e ventaglio dal tasto) e avviso "carte da sistemare" nella tendina
// (30/11/2026, audit dei click B2-3 rivisto e B3-1): index.html vero in Chromium da un server locale,
// Supabase finto.
//   Ultime pagine (ui/ventaglio.ui.js):
//   - utente nuovo: niente frecce, il ventaglio dice che lì compariranno le pagine aperte;
//   - si ricordano le pagine aperte (solo quelle aperte), dalla più vecchia alla più recente;
//   - a pagina aperta ‹ e › ai lati del tasto con la pokéball della pagina dove portano; toccandole o
//     con Alt+←/→ si va alla pagina prima/dopo senza cambiare l'ordine; Alt+→ in un campo di testo no;
//   - tieni premuto il tasto → le pagine a ventaglio, quella aperta accesa; lasci sul tasto e resta
//     aperto, un tocco su una → si va lì (ordine uguale); lasci il dito su una → si apre subito;
//   - tasto destro apre il ventaglio; Esc e "indietro" chiudono il ventaglio e non la pagina; un click
//     semplice fa come prima; a pagina chiusa le frecce spariscono;
//   - al massimo 6: con la settima esce quella visitata meno di recente; restano dopo il ricarico e
//     sono di quell'utente;
//   - su PC e telefono sfere, nomi e frecce stanno nello schermo e non si accavallano; col dito.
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
  const stato = () => pg.evaluate(() => {
    const freccia = (id) => { const e = document.getElementById(id); return e && !e.hidden && getComputedStyle(e).visibility !== 'hidden' ? (e.getAttribute('aria-label') || '') : null; };
    return {
      ventaglio: !!document.getElementById('ventaglio'),
      voci: [...document.querySelectorAll('#ventaglio .vtg-voce .vtg-nome')].map(e => e.textContent),
      accesa: document.querySelector('#ventaglio .vtg-accesa .vtg-nome')?.textContent || null,
      vuoto: !!document.querySelector('#ventaglio .vtg-vuoto'),
      aperta: document.body.classList.contains('phone-detail-open') ? (document.querySelector('.container .view-section.active') || {}).id : null,
      indietro: freccia('vtgIndietro'),
      avanti: freccia('vtgAvanti'),
    };
  });
  const recenti = () => pg.evaluate(() => (prefPagineRecentiGet('u-io') || []).map(x => x.tab));
  const apriDallaHome = async (tab) => {
    await pg.evaluate(async (tab) => {
      if (document.body.classList.contains('phone-detail-open')) { chiudiDettaglioWidget(); await new Promise(r => setTimeout(r, 450)); }
      await apriDettaglioWidget(tab, null);
    }, tab);
    await pg.waitForTimeout(350);
  };

  // ── 1. utente nuovo: niente frecce, ventaglio vuoto che spiega
  let t = await centroTasto();
  await pg.mouse.click(t.x, t.y, { button: 'right' });
  await pg.waitForTimeout(250);
  const s0 = await stato();
  controlla('utente nuovo: il ventaglio non ha pagine e dice che compariranno lì', s0.ventaglio && s0.voci.length === 0 && s0.vuoto, s0);
  await pg.keyboard.press('Escape');
  await pg.waitForTimeout(150);

  // ── 2. si ricordano solo le pagine aperte; frecce a pagina aperta
  await apriDallaHome('visualizzazione');
  const s1 = await stato();
  uguale('una sola pagina aperta: niente frecce', [s1.aperta, s1.indietro, s1.avanti], ['visualizzazione', null, null]);
  await apriDallaHome('inserimento');
  await apriDallaHome('prezzi');
  uguale('le pagine aperte, dalla più vecchia alla più recente', await recenti(), ['visualizzazione', 'inserimento', 'prezzi']);
  const s2 = await stato();
  uguale('su Prezzi: ‹ porta a Inserisci, › non c\'è', [s2.indietro, s2.avanti], ['Indietro: Inserisci', null]);
  const palle = await pg.evaluate(() => document.querySelectorAll('#vtgIndietro .vtg-freccia-palla svg').length);
  uguale('…con la pokéball della pagina dove porta', palle, 1);

  // ── 3. frecce e Alt+←/→: ci si sposta senza cambiare l'ordine
  const fr = await centroVoce('#vtgIndietro');
  await pg.mouse.click(fr.x, fr.y);
  await pg.waitForTimeout(400);
  const s3 = await stato();
  uguale('tocco su ‹: Inserimento, con ‹ Collezione e › Prezzi', [s3.aperta, s3.indietro, s3.avanti], ['inserimento', 'Indietro: Collezione', 'Avanti: Prezzi']);
  await pg.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
  await pg.keyboard.press('Alt+ArrowLeft');
  await pg.waitForTimeout(400);
  const s4 = await stato();
  uguale('Alt+←: Collezione, ‹ sparisce', [s4.aperta, s4.indietro, s4.avanti], ['visualizzazione', null, 'Avanti: Inserisci']);
  await pg.keyboard.press('Alt+ArrowRight');
  await pg.waitForTimeout(400);
  uguale('Alt+→: di nuovo Inserimento', (await stato()).aperta, 'inserimento');
  uguale('…l\'ordine non è cambiato', await recenti(), ['visualizzazione', 'inserimento', 'prezzi']);
  const campo = await pg.evaluate(() => { const c = [...document.querySelectorAll('#inserimento input[type="text"], #inserimento input:not([type])')].find(e => e.offsetParent); if (!c) return false; c.focus(); return true; });
  if (campo) {
    await pg.keyboard.press('Alt+ArrowRight');
    await pg.waitForTimeout(300);
    uguale('Alt+→ dentro un campo di testo: resta su Inserimento', (await stato()).aperta, 'inserimento');
    await pg.evaluate(() => document.activeElement.blur());
  }

  // ── 4. tieni premuto: le pagine a ventaglio, quella aperta accesa
  t = await centroTasto();
  await pg.mouse.move(t.x, t.y);
  await pg.mouse.down();
  await pg.waitForTimeout(550);
  await pg.mouse.up();
  await pg.waitForTimeout(250);
  const s5 = await stato();
  uguale('tieni premuto: le 3 pagine aperte, Inserisci accesa', [s5.voci, s5.accesa], [['Collezione', 'Inserisci', 'Prezzi'], 'Inserisci']);
  controlla('lasciato sul tasto: ventaglio ancora aperto, pagina ancora aperta, frecce nascoste', s5.ventaglio && s5.aperta === 'inserimento' && s5.indietro === null && s5.avanti === null, s5);
  const vPrezzi = await centroVoce('#ventaglio .vtg-voce:nth-of-type(3)');
  await pg.mouse.click(vPrezzi.x, vPrezzi.y);
  await pg.waitForTimeout(450);
  const s6 = await stato();
  uguale('un tocco su Prezzi: si passa lì e il ventaglio si chiude', [s6.aperta, s6.ventaglio], ['prezzi', false]);
  uguale('…l\'ordine non è cambiato', await recenti(), ['visualizzazione', 'inserimento', 'prezzi']);

  // lasci il dito su una: si apre subito
  t = await centroTasto();
  await pg.mouse.move(t.x, t.y);
  await pg.mouse.down();
  await pg.waitForSelector('#ventaglio', { timeout: 2000 }).catch(() => {});
  await pg.waitForTimeout(300);
  const vColl = await centroVoce('#ventaglio .vtg-voce:nth-of-type(1)');
  await pg.mouse.move(vColl.x, vColl.y, { steps: 6 });
  const t0 = Date.now();
  await pg.mouse.up();
  await pg.waitForFunction(() => (document.querySelector('.container .view-section.active') || {}).id === 'visualizzazione', null, { timeout: 3000 }).catch(() => {});
  const ms = Date.now() - t0;
  const s7 = await stato();
  controlla('tenendo premuto e lasciando su Collezione: si apre subito (< 1 s)', s7.aperta === 'visualizzazione' && !s7.ventaglio && ms < 1000, { ms, ...s7 });

  // ── 5. tasto destro, Esc e indietro chiudono solo il ventaglio; click semplice come prima
  t = await centroTasto();
  await pg.mouse.click(t.x, t.y, { button: 'right' });
  await pg.waitForTimeout(200);
  controlla('tasto destro: ventaglio', (await stato()).ventaglio, await stato());
  await pg.keyboard.press('Escape');
  await pg.waitForTimeout(200);
  const s8 = await stato();
  uguale('Esc: chiude il ventaglio, la pagina resta', [s8.ventaglio, s8.aperta], [false, 'visualizzazione']);
  await pg.mouse.click(t.x, t.y, { button: 'right' });
  await pg.waitForTimeout(150);
  uguale('indietro: il primo livello da chiudere è il ventaglio', await pg.evaluate(() => _indLivelloInCima() === chiudiVentaglio), true);
  await pg.evaluate(() => chiudiVentaglio());
  t = await centroTasto();
  await pg.mouse.click(t.x, t.y);
  await pg.waitForTimeout(700);
  const s9 = await stato();
  uguale('click semplice a pagina aperta: torna alla home, frecce sparite', [s9.aperta, s9.ventaglio, s9.indietro, s9.avanti], [null, false, null, null]);
  // (evento finto: quello vero, non usato da Bindex, farebbe "indietro" nel browser)
  const altHome = await pg.evaluate(async () => {
    const e = new KeyboardEvent('keydown', { key: 'ArrowLeft', altKey: true, bubbles: true, cancelable: true });
    document.body.dispatchEvent(e);
    await new Promise(r => setTimeout(r, 300));
    return [e.defaultPrevented, document.body.classList.contains('phone-detail-open')];
  });
  uguale('dalla home Alt+← non apre pagine e resta al browser', altHome, [false, false]);

  // ── 6. al massimo 6; esce quella visitata meno di recente; restano dopo il ricarico
  for (const tab of ['binder', 'sealed', 'richieste']) await apriDallaHome(tab);
  uguale('6 pagine aperte', await recenti(), ['visualizzazione', 'inserimento', 'prezzi', 'binder', 'sealed', 'richieste']);
  await pg.evaluate(async () => { await _vtgVai({ tab: 'visualizzazione' }); });   // la più vecchia, visitata adesso
  await pg.waitForTimeout(300);
  const settima = await pg.evaluate(() => _vtgWidgetDi('wishlist'));
  controlla('(Wishlist ha un widget)', !!settima, settima);
  await apriDallaHome('wishlist');
  uguale('la settima: esce Inserisci (visitata meno di recente), non Collezione', await recenti(), ['visualizzazione', 'prezzi', 'binder', 'sealed', 'richieste', 'wishlist']);
  await pg.evaluate(() => { if (document.body.classList.contains('phone-detail-open')) chiudiDettaglioWidget(); });
  await pg.waitForTimeout(500);
  await entra();
  await pg.evaluate(() => apriVentaglio(false));
  await pg.waitForTimeout(300);
  uguale('dopo il ricarico il ventaglio le ha ancora', (await stato()).voci.length, 6);
  await pg.evaluate(() => chiudiVentaglio());
  uguale('sono di questo utente (un altro sullo stesso browser non le vede)', await pg.evaluate(() => [prefPagineRecentiGet('u-io').length, prefPagineRecentiGet('u-bill')]), [6, null]);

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

  // ── 7. su PC e su telefono: sfere, nomi e frecce nello schermo e senza accavallarsi
  const dentro = () => pg.evaluate(async () => {
    const r = [...document.querySelectorAll('#ventaglio .vtg-sfera, #ventaglio .vtg-nome')].map(e => e.getBoundingClientRect());
    const fuori = r.filter(q => q.left < 0 || q.top < 0 || q.right > innerWidth || q.bottom > innerHeight).length;
    let accavallate = 0;
    for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) {
      const a = r[i], b = r[j];
      if (a.left < b.right - 2 && b.left < a.right - 2 && a.top < b.bottom - 2 && b.top < a.bottom - 2) accavallate++;
    }
    return { n: document.querySelectorAll('#ventaglio .vtg-voce').length, fuori, accavallate };
  });
  const frecceAPosto = () => pg.evaluate(() => {
    const q = ['vtgIndietro', 'btnFisicoTelefono', 'vtgAvanti'].map(id => document.getElementById(id).getBoundingClientRect());
    const fuori = q.filter(r => r.left < 0 || r.right > innerWidth || r.bottom > innerHeight || r.top < 0).length;
    const ordinate = q[0].right <= q[1].left && q[1].right <= q[2].left;
    const allineate = Math.abs((q[0].top + q[0].bottom) / 2 - (q[1].top + q[1].bottom) / 2) < 3;
    const sopra = (id) => { const r = document.getElementById(id).getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!(e && e.closest('#' + id)); };
    return { fuori, ordinate, allineate, cliccabili: sopra('vtgIndietro') && sopra('vtgAvanti') };
  });
  const scatta = async (nome) => { if (process.env.SCATTI) await pg.screenshot({ path: path.join(process.env.SCATTI, nome) }); };
  for (const [dove, vp] of [['PC', { width: 1280, height: 860 }], ['telefono 390×844', { width: 390, height: 844 }]]) {
    await pg.setViewportSize(vp);
    await pg.waitForTimeout(300);
    await pg.evaluate(async () => { await _vtgVai({ tab: 'binder' }); });
    await pg.waitForTimeout(500);
    const f = await frecceAPosto();
    uguale(`${dove}, pagina aperta: frecce nello schermo, ai lati del tasto, allineate e cliccabili`, f, { fuori: 0, ordinate: true, allineate: true, cliccabili: true });
    await scatta(dove === 'PC' ? 'frecce-pc.png' : 'frecce-tel.png');
    await pg.evaluate(() => apriVentaglio(false));
    await pg.waitForTimeout(500);
    const d = await dentro();
    uguale(`${dove}, ventaglio con 6 pagine: dentro lo schermo, niente accavallato`, d, { n: 6, fuori: 0, accavallate: 0 });
    await scatta(dove === 'PC' ? 'ventaglio-pc-6.png' : 'ventaglio-tel-6.png');
    await pg.evaluate(() => chiudiVentaglio());
    await pg.evaluate(async () => { await _vtgVai({ tab: 'inserimento' }); });   // il piede di Inserimento con le frecce
    await pg.waitForTimeout(500);
    const piede = await pg.evaluate(async () => {
      const p = document.querySelector('#inserimento .ins-piede');
      const lungo = document.createElement('div'); lungo.style.height = '1600px';
      p.parentElement.insertBefore(lungo, p);
      await new Promise(r => setTimeout(r, 200));
      const q = (el) => el.getBoundingClientRect();
      const rp = q(p);
      const sotto = ['vtgIndietro', 'vtgAvanti', 'btnFisicoTelefono'].filter(id => { const r = q(document.getElementById(id)); return r.left < rp.right && rp.left < r.right && r.top < rp.bottom && rp.top < r.bottom; });
      lungo.remove();
      return sotto;
    });
    uguale(`${dove}, Inserimento con tante righe: il piede (Salva) non finisce sotto tasto e frecce`, piede, []);
    await scatta(dove === 'PC' ? 'frecce-inserimento-pc.png' : 'frecce-inserimento-tel.png');
  }
  await pg.evaluate(() => { if (document.body.classList.contains('phone-detail-open')) chiudiDettaglioWidget(); });
  await pg.waitForTimeout(500);

  // ── 8. telefono vero (touch): tieni premuto col dito, scorri su Prezzi, lascia; tocco su ‹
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
    localStorage.setItem('cardsyncPagineRecenti_u-io', JSON.stringify([{ tab: 'visualizzazione', w: 'visualizzazione', v: 1 }, { tab: 'prezzi', w: 'prezzi', v: 2 }]));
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
  await tel.tap('#vtgIndietro').catch(() => {});
  await tel.waitForTimeout(600);
  uguale('telefono: tocco sulla freccia ‹ → Collezione', await tel.evaluate(() => (document.querySelector('.container .view-section.active') || {}).id), 'visualizzazione');
  controlla('telefono: nessun errore', erroriTel.length === 0, erroriTel);
  await ctxTel.close();

  controlla('nessun errore nella pagina', errori.length === 0, errori);
  await browser.close();
  s.close();
  chiudi();
})().catch((e) => { console.log('CRASH', e.stack); process.exit(1); });

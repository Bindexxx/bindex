// Disposizione della home per profilo e tipo di dispositivo (sql/168, 30/11/2026): index.html vero in
// Chromium da un server locale, Supabase finto con preferenze_utente in memoria condivisa tra più
// "dispositivi" (contesti con schermo da PC o da telefono). Si prova:
//   - il primo PC che entra manda la sua disposizione; un altro PC dello stesso profilo la riceve
//     (anche se aveva una copia sua) e la home si ridisegna;
//   - il telefono ha la sua, a parte; i PC non la toccano;
//   - un altro profilo sullo stesso PC trova la propria, non quella di chi c'era prima;
//   - una modifica arriva al server, e un PC rimasto aperto la prende tornando sulla scheda;
//   - se non è cambiato niente, tornando sulla scheda non si ridisegna e non si riscrive niente: il database rimette i
//     campi in un ordine suo, e prima bastava quello (1/1/2027);
//   - "Ripristina" torna alla home di base per tutti i PC del profilo;
//   - senza le colonne sul DB (sql/168 non lanciato) tutto come prima, senza errori.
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

const utente = (id, email) => ({ id, email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} });
const sessioneDi = (u) => ({ access_token: 'at-' + u.id, token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'rt-' + u.id, user: u });
const IO = utente('u-io', 'io@test.local');
const BILL = utente('u-bill', 'bill@test.local');

// Le colonne jsonb tengono i campi in un ordine loro: prima i nomi corti, poi in ordine alfabetico.
const comeJsonb = (v) => (Array.isArray(v) ? v.map(comeJsonb) : v && typeof v === 'object'
  ? Object.fromEntries(Object.keys(v).sort((a, b) => a.length - b.length || (a < b ? -1 : 1)).map(k => [k, comeJsonb(v[k])])) : v);

// preferenze_utente in memoria, condivise da tutti i "dispositivi"
const PREF = {};
const COLONNE = ['layout_home_pc', 'layout_home_telefono'];

function supabaseFinto(u, opz, reg) {
  return async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const json = (status, corpo, extra) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', ...(extra || {}) }, body: JSON.stringify(corpo) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    let corpo = null;
    try { corpo = req.postDataJSON(); } catch (_) { /* niente corpo */ }
    if (url.pathname === '/auth/v1/user') return json(200, u);
    if (url.pathname.startsWith('/auth/v1/')) return json(401, { code: 401, msg: 'Supabase finto' });
    if (url.pathname === '/rest/v1/preferenze_utente') {
      const sel = url.searchParams.get('select') || '*';
      if (req.method() === 'GET' && COLONNE.includes(sel)) {
        if (opz.senzaColonne) return json(400, { code: '42703', message: `column preferenze_utente.${sel} does not exist`, details: null, hint: null });
        reg.letture++;
        const owner = (url.searchParams.get('owner_id') || '').replace(/^eq\./, '');
        const riga = PREF[owner] ? { [sel]: PREF[owner][sel] ?? null } : null;
        const oggetto = /vnd\.pgrst\.object/.test(req.headers()['accept'] || '');
        if (oggetto) return riga ? json(200, riga) : json(406, { code: 'PGRST116', message: 'no rows' });
        return json(200, riga ? [riga] : []);
      }
      if (req.method() === 'POST' && corpo) {
        const righe = Array.isArray(corpo) ? corpo : [corpo];
        for (const r of righe) {
          const toccate = Object.keys(r).filter(k => COLONNE.includes(k));
          if (!toccate.length) continue;
          if (opz.senzaColonne) return json(400, { code: 'PGRST204', message: 'column not found' });
          PREF[r.owner_id] = PREF[r.owner_id] || {};
          for (const k of toccate) PREF[r.owner_id][k] = comeJsonb(r[k]);
          reg.scritture.push({ owner: r.owner_id, colonne: toccate });
        }
        return route.fulfill({ status: 201, headers: { 'access-control-allow-origin': '*' }, body: '' });
      }
    }
    if (url.pathname === '/rest/v1/rpc/missioni_valuta') return json(200, { dati: {}, missioni: {}, completate: [], traguardi: [] });
    if (url.pathname.startsWith('/rest/v1/rpc/')) return json(200, null);
    if (url.pathname.startsWith('/rest/v1/')) return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'content-range': '*/0' }, body: '[]' });
    return json(404, { error: 'not_found' });
  };
}

const widget = (id, visibile, extra) => ({ id, instanceId: 'w_' + id, visibile, size: '3x2', mini: false, cartaId: null, pagina: 0, v: 2, ...(extra || {}) });
const visibili = (lista) => (lista || []).filter(w => w.visibile).map(w => w.id).sort();

(async () => {
  const s = await server();
  const base = `http://127.0.0.1:${s.address().port}`;
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  console.log(`\nSito provato: ${RADICE}\n`);
  const tuttiErrori = [];

  async function dispositivo(nome, { u, schermo, locale, opz = {} }) {
    const reg = { letture: 0, scritture: [] };
    const viewport = schermo.w < 600 ? { width: schermo.w, height: schermo.h } : { width: 1280, height: 800 };
    const contesto = await browser.newContext({ serviceWorkers: 'block', viewport, screen: { width: schermo.w, height: schermo.h } });
    await contesto.route(/\.supabase\.co\//, supabaseFinto(u, opz, reg));
    await contesto.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => (/\.supabase\.co\//.test(r.request().url()) ? r.fallback() : r.abort()));
    await contesto.routeWebSocket(/supabase\.co/, (ws) => ws.close());
    const pg = await contesto.newPage();
    const errori = [];
    pg.on('pageerror', (e) => errori.push(String(e.message || e).slice(0, 200)));
    pg.on('console', (m) => { if (m.type() === 'error' && !RETE_BLOCCATA.test(m.text())) errori.push('console: ' + m.text().slice(0, 200)); });
    tuttiErrori.push([nome, errori]);
    await pg.goto(`${base}/releases/latest-version.txt`);
    await pg.evaluate(({ chiave, sessione, locale, uid }) => {
      localStorage.clear();
      localStorage.setItem('cardsyncMantieniAccesso', 'si');
      localStorage.setItem('cardsyncBenvenutoVisto', 'true');
      localStorage.setItem(chiave, JSON.stringify(sessione));
      for (const [k, v] of Object.entries(locale || {})) localStorage.setItem('cardsyncWidgetLayout_' + k, JSON.stringify(v));
    }, { chiave: CHIAVE_SESSIONE, sessione: sessioneDi(u), locale, uid: u.id });
    await pg.goto(`${base}/index.html`, { waitUntil: 'load' });
    await pg.waitForTimeout(2500);
    const stato = () => pg.evaluate((uid) => ({
      tipo: typeof _tipoDispositivoHome === 'function' ? _tipoDispositivoHome() : null,
      visibili: (_layoutWidget || []).filter(w => w.visibile).map(w => w.id).sort(),
      locale: (JSON.parse(localStorage.getItem('cardsyncWidgetLayout_' + uid) || '[]') || []).filter(w => w.visibile).map(w => w.id).sort(),
      tessere: document.querySelectorAll('.widget-tile').length,
    }), u.id);
    return { pg, contesto, reg, stato };
  }

  const PC = { w: 1920, h: 1080 };
  const TEL = { w: 390, h: 844 };
  const DEFAULT = ['binder', 'inserimento', 'prezzi', 'sealed', 'visualizzazione'];

  // 1. primo PC: manda la sua
  const L_A = [widget('visualizzazione', true), widget('prezzi', true), widget('sealed', false)];
  const pc1 = await dispositivo('PC 1', { u: IO, schermo: PC, locale: { [IO.id]: L_A } });
  const s1 = await pc1.stato();
  uguale('PC: riconosciuto come PC', s1.tipo, 'pc');
  uguale('primo PC: la sua disposizione va sul server (PC)', visibili(PREF[IO.id] && PREF[IO.id].layout_home_pc), ['prezzi', 'visualizzazione']);
  controlla('…e il telefono resta vuoto', !PREF[IO.id].layout_home_telefono, PREF[IO.id]);

  // 2. secondo PC dello stesso profilo, con una copia sua diversa: riceve quella del server
  const L_B = [widget('sealed', true), widget('visualizzazione', false)];
  const pc2 = await dispositivo('PC 2', { u: IO, schermo: PC, locale: { [IO.id]: L_B } });
  const s2 = await pc2.stato();
  uguale('secondo PC: home come il primo', s2.visibili, ['prezzi', 'visualizzazione']);
  uguale('…ridisegnata (2 tessere)', s2.tessere, 2);
  uguale('…e la copia del browser aggiornata', s2.locale, ['prezzi', 'visualizzazione']);
  uguale('…senza rimandare la sua copia vecchia', visibili(PREF[IO.id].layout_home_pc), ['prezzi', 'visualizzazione']);

  // 3. telefono: la sua, a parte
  const tel = await dispositivo('telefono', { u: IO, schermo: TEL, locale: {} });
  const s3 = await tel.stato();
  uguale('telefono: riconosciuto come telefono', s3.tipo, 'telefono');
  uguale('telefono: home di base (non quella dei PC)', s3.visibili, DEFAULT);
  uguale('…va sul server come disposizione dei telefoni', visibili(PREF[IO.id].layout_home_telefono), DEFAULT);
  uguale('…e quella dei PC non cambia', visibili(PREF[IO.id].layout_home_pc), ['prezzi', 'visualizzazione']);

  // 4. Bill sul PC 2 (dove il browser ha la copia di Io): trova la sua
  const bill = await dispositivo('Bill sul PC 2', { u: BILL, schermo: PC, locale: { [IO.id]: L_A } });
  const s4 = await bill.stato();
  uguale('Bill sul PC di un altro: la sua home (di base), non quella di Io', s4.visibili, DEFAULT);
  uguale('…salvata come sua', visibili(PREF[BILL.id] && PREF[BILL.id].layout_home_pc), DEFAULT);
  uguale('…e quella di Io non si tocca', visibili(PREF[IO.id].layout_home_pc), ['prezzi', 'visualizzazione']);

  // 5. modifica sul PC 2 → server; il PC 1 la prende tornando sulla scheda
  await pc2.pg.evaluate(() => { _layoutWidget.find(w => w.id === 'binder').visibile = true; _salvaLayoutWidget(); });
  await pc2.pg.waitForTimeout(1500);
  uguale('modifica sul PC 2: arriva al server', visibili(PREF[IO.id].layout_home_pc), ['binder', 'prezzi', 'visualizzazione']);
  await pc1.pg.evaluate(() => { _layoutServerUltimaLettura = 0; document.dispatchEvent(new Event('visibilitychange')); });
  await pc1.pg.waitForTimeout(1500);
  const s5 = await pc1.stato();
  uguale('PC 1 tornando sulla scheda: prende la modifica', s5.visibili, ['binder', 'prezzi', 'visualizzazione']);
  uguale('…e la ridisegna', s5.tessere, 3);
  uguale('il telefono non cambia', visibili(PREF[IO.id].layout_home_telefono), DEFAULT);
  const scritture = pc1.reg.scritture.length;
  const ridisegni = await pc1.pg.evaluate(async () => {
    const vera = renderWidgetHome; let n = 0;
    renderWidgetHome = (...a) => { n++; return vera(...a); };
    await _allineaLayoutServer();
    await new Promise(ok => setTimeout(ok, 300));
    renderWidgetHome = vera;
    return n;
  });
  uguale('niente di cambiato: non si ridisegna e non si riscrive', [ridisegni, pc1.reg.scritture.length - scritture], [0, 0]);

  // 6. Ripristina dal PC 1: home di base per i PC del profilo
  await pc1.pg.evaluate(() => _ripristinaLayoutWidgetPredefinito());
  await pc1.pg.waitForTimeout(500);
  uguale('Ripristina: server dei PC alla home di base', visibili(PREF[IO.id].layout_home_pc), DEFAULT);
  uguale('…telefono intatto', visibili(PREF[IO.id].layout_home_telefono), DEFAULT);

  // 7. DB senza le colonne (sql/168 non lanciato): come prima, dalla copia del browser
  const vecchio = await dispositivo('senza sql/168', { u: IO, schermo: PC, locale: { [IO.id]: L_B }, opz: { senzaColonne: true } });
  const s7 = await vecchio.stato();
  uguale('senza le colonne: la copia del browser, come prima', s7.visibili, ['sealed']);

  for (const d of [pc1, pc2, tel, bill, vecchio]) await d.contesto.close();
  for (const [nome, errori] of tuttiErrori) controlla(`${nome}: nessun errore`, errori.length === 0, errori);
  await browser.close();
  s.close();
  chiudi();
})().catch((e) => { console.log('CRASH', e.stack); process.exit(1); });

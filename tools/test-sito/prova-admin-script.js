// Admin senza script dentro l'HTML (30/12/2026): admin.html vero in Chromium, Supabase finto.
//   - la CSP non fa partire un onclick, un onerror o uno <script> infilati nella pagina;
//   - tutti i comandi passati a data-clic / data-cambia (utils/azioni.js) fanno quello che facevano:
//     Shop (nuovo, filtri, apri, categoria, stato, immagine, salva, ritira, chiudi col ✕ e toccando fuori),
//     Catalogo (conferma, ignora), Lavori in corso (scelta, attiva, interruttore), foto da approvare;
//   - Utenti: nel Registro finiscono i nomi dei dati anagrafici cambiati, non i valori; Hard delete (sql/210)
//     toglie prima i file, a gruppi, e poi l'account; se i file non si tolgono o manca lo script si ferma;
//     aprendo un utente subito dopo un altro si vedono e si cambiano solo i dati del secondo;
//   - la pagina non ha errori e non prova a eseguire niente che la CSP blocca.
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { RADICE } = require('./lib/pagine');
const { controlla, uguale, chiudi } = require('./lib/verifica');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const TIPI = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const ADMIN = { id: 'u-admin', email: 'capo@test.local', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {},
  factors: [{ id: 'f1', factor_type: 'totp', status: 'verified' }] };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const scade = Math.floor(Date.now() / 1000) + 3600;
const SESSIONE = { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: ADMIN.id, aal: 'aal2', exp: scade, amr: [{ method: 'password' }, { method: 'totp' }] })}.${b64('firma')}`,
  token_type: 'bearer', expires_in: 3600, expires_at: scade, refresh_token: 'rt', user: ADMIN };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

const articolo = (id, nome, categoria) => ({ id, chiave: id, nome, categoria, descrizione: '', prezzo: 50, limite_utente: 1, regalabile: false, stato: 'in_vendita', fino_al: null, immagine_path: null, stile: {}, in_vendita_dal: null });
const DB = {
  profiles: [{ id: 'u-admin', username: 'capo', role: 'admin', created_at: '2026-09-01T10:00:00Z' }, { id: 'u-ire', username: 'ire', role: 'user', created_at: '2026-09-01T10:00:00Z' }],
  shop_articoli: [articolo('a1', 'Cornice blu', 'cornici'), articolo('a2', 'Bustina', 'bustine')],
  catalogo_tcgdex: ['s1', 's2'].map(id => ({ tcgdex_id: id, nome_en: 'Set ' + id, nome_it: 'Set ' + id, sigla_proposta: id.toUpperCase(), stato: 'da_confermare', data_uscita: '2026-12-01', carte_totali: 10 })),
  work_in_progress: [{ id: 'w1', target_tipo: 'pagina', target_id: 'home', messaggio: 'x', attivo: true, attivato_il: '2026-12-01T10:00:00Z' }],
  pending_requests: [{ id: 'r1', type: 'photo_upload', status: 'pending', user_id: 'u-ire', payload: { media_id: '00000000-0000-4000-8000-00000000000f' }, created_at: '2026-12-01T10:00:00Z' }],
  user_media: [{ id: '00000000-0000-4000-8000-00000000000f', slot: 'profilo', storage_path: 'u-ire/a.png', user_id: 'u-ire' }],
  activity_log: ['u-ire', 'u-admin'].map(u => ({ user_id: u, action: 'fatto da ' + u, source: 'sito', created_at: '2026-12-01T10:00:00Z' })),
};
const scritte = [];
const registro = [];
let file = [];            // [bucket, percorso] dell'utente ire
let lenta = null;         // promessa: l'attività di ire arriva solo quando si risolve
let storageFermo = false; // le regole dello Storage non lasciano eliminare: risponde senza errore e non toglie niente

async function supabaseFinto(route) {
  const req = route.request();
  const url = new URL(req.url());
  const testate = { 'access-control-allow-origin': '*', 'access-control-expose-headers': '*' };
  const json = (status, corpo) => route.fulfill({ status, contentType: 'application/json', headers: { ...testate, 'content-range': '*/0' }, body: JSON.stringify(corpo) });
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { ...testate, 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
  if (url.pathname === '/auth/v1/user') return json(200, ADMIN);
  if (url.pathname.startsWith('/storage/v1/object/sign/')) {
    if (req.method() === 'POST') return json(200, { signedURL: '/object/sign/user-media/u-ire/a.png?token=t' });
    return route.fulfill({ status: 200, contentType: 'image/png', headers: testate, body: PNG });
  }
  const nome = url.pathname.split('/').pop();
  let corpo = null;
  try { corpo = req.postDataJSON(); } catch (_) { /* immagine */ }
  if (url.pathname.startsWith('/storage/') && req.method() === 'DELETE') {
    const tolti = storageFermo ? [] : corpo.prefixes;
    scritte.push(['via da ' + nome, corpo.prefixes]);
    file = file.filter(([b, p]) => !(b === nome && tolti.includes(p)));
    return json(200, tolti.map(p => ({ name: p })));
  }
  if (url.pathname.startsWith('/storage/')) { scritte.push(['immagine']); return json(200, { Key: 'k' }); }
  if (url.pathname.includes('/rpc/')) {
    if (nome === 'admin_file_utente') {
      if (!file) return json(404, { code: 'PGRST202', message: 'Could not find the function public.admin_file_utente' });
      return json(200, file.slice(0, 2).map(([bucket, percorso]) => ({ bucket, percorso })));
    }
    if (nome === 'log_admin_action') registro.push(corpo); else scritte.push([nome, corpo]);
    return json(200, nome === 'shop_admin_salva' ? 'a1' : nome === 'shop_admin_ritira' ? 1 : null);
  }
  if (req.method() !== 'GET' && req.method() !== 'HEAD') { scritte.push([req.method() + ' ' + nome, corpo, url.searchParams.get('id')]); return json(200, []); }
  if (lenta && nome === 'activity_log' && url.searchParams.get('user_id') === 'eq.u-ire') await lenta;
  let righe = DB[nome] || [];
  for (const [k, v] of url.searchParams) {
    const m = /^eq\.(.*)$/.exec(v);
    if (m) righe = righe.filter(r => String(r[k]) === m[1]);
  }
  if ((req.headers().accept || '').includes('vnd.pgrst.object')) return json(200, righe[0] || null);
  return json(200, req.method() === 'HEAD' ? [] : righe);
}

(async () => {
  const s = http.createServer((req, res) => {
    const f = path.join(RADICE, decodeURIComponent(req.url.split('?')[0]));
    if (!f.startsWith(RADICE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TIPI[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  });
  await new Promise(ok => s.listen(0, '127.0.0.1', ok));
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  const c = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 860 }, locale: 'it-IT', timezoneId: 'Europe/Rome' });
  await c.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => /\.supabase\.co\//.test(r.request().url()) ? supabaseFinto(r) : r.abort());
  await c.addInitScript((sess) => {
    localStorage.setItem('sb-xpfibrzsffurdlypxnrw-auth-token', JSON.stringify(sess));
    window.bloccati = [];
    document.addEventListener('securitypolicyviolation', (e) => window.bloccati.push(e.effectiveDirective));
  }, SESSIONE);
  const pg = await c.newPage();
  pg.setDefaultTimeout(10000);
  const errori = [];
  pg.on('pageerror', (e) => errori.push(e.message));
  pg.on('console', (m) => { if (/azione non registrata/.test(m.text())) errori.push(m.text()); });
  await pg.goto(`http://127.0.0.1:${s.address().port}/admin.html`);
  await pg.waitForSelector('#dash', { state: 'visible', timeout: 15000 });
  const vai = (nome) => pg.click(`.tab-btn[data-tab="${nome}"]`);
  const visibile = (sel) => pg.locator(sel).isVisible();
  const ultima = async (nome) => {
    for (let i = 0; i < 100; i++) {
      const x = scritte.filter(y => y[0] === nome).pop();
      if (x) return x;
      await pg.waitForTimeout(50);
    }
    return null;
  };

  // ---- foto da approvare
  const [foto] = await Promise.all([c.waitForEvent('page'), pg.click('#richieste-list .rq-foto')]);
  await foto.waitForURL(/object\/sign/);
  controlla('la foto da approvare si apre in un\'altra scheda', /token=t/.test(foto.url()), foto.url());
  await foto.close();

  // ---- Shop
  await vai('shop');
  await pg.click('.ash-chip[data-arg="bustine"]');
  uguale('Shop: il filtro lascia solo le bustine', await pg.locator('.ash-tessera b').allTextContents(), ['Bustina']);
  await pg.click('.ash-chip[data-arg="tutto"]');
  await pg.click('[data-clic="admShopNuovo"]');
  controlla('Shop: Nuovo apre il pannello vuoto', await visibile('#shop-admin-pannello') && await pg.inputValue('#ash-nome') === '');
  await pg.click('#ash-nome');
  controlla('Shop: un tocco dentro il pannello non lo chiude', await visibile('#shop-admin-pannello'));
  await pg.click('#shop-admin-pannello .modal-close');
  controlla('Shop: il ✕ chiude', !(await visibile('#shop-admin-pannello')));
  await pg.click('.ash-tessera[data-arg="a1"]');
  uguale('Shop: la tessera apre il suo articolo', await pg.inputValue('#ash-nome'), 'Cornice blu');
  await pg.locator('#shop-admin-pannello-bg').click({ position: { x: 5, y: 5 } });
  controlla('Shop: un tocco fuori chiude', !(await visibile('#shop-admin-pannello')));
  await pg.click('.ash-tessera[data-arg="a1"]');
  await pg.selectOption('#ash-cat', 'bustine');
  controlla('Shop: con le bustine si può regalare', await pg.locator('#ash-regalo').isEnabled());
  await pg.fill('#ash-nome', 'Nome nuovo');
  await pg.click('[data-clic="admShopStato"][data-arg="bozza"]');
  uguale('Shop: cambiare stato tiene quello che hai scritto', [await pg.inputValue('#ash-nome'), await pg.locator('.ash-stati .on').textContent()], ['Nome nuovo', 'Bozza']);
  await pg.setInputFiles('.ash-carica input', { name: 'x.png', mimeType: 'image/png', buffer: PNG });
  await pg.waitForSelector('.ash-p-img span img');
  await pg.click('#ash-salva');
  const salvato = await ultima('shop_admin_salva');
  uguale('Shop: Salva manda articolo e immagine', [salvato && salvato[1].p.nome, salvato && salvato[1].p.categoria, salvato && salvato[1].p.stato, /\.png$/.test(salvato && salvato[1].p.immagine_path), scritte.some(x => x[0] === 'immagine')], ['Nome nuovo', 'bustine', 'bozza', true, true]);
  await pg.waitForFunction(() => document.getElementById('ash-nome').value === 'Cornice blu');
  await pg.click('[data-clic="admShopRitira"]');
  await pg.click('#adm-dialog button:has-text("Ritira")');
  uguale('Shop: Ritira, dopo la conferma', (await ultima('shop_admin_ritira') || [])[1], { p_articolo: 'a1' });
  await pg.waitForFunction(() => /Ritirato/.test(document.getElementById('status-msg').textContent));
  await pg.click('#shop-admin-pannello .modal-close');

  // ---- Catalogo
  await vai('catalogo');
  await pg.click('[data-clic="catalogoConfermaSet"][data-arg="s1"]');
  await pg.click('#adm-dialog button:has-text("Conferma")');
  uguale('Catalogo: Conferma', (await ultima('catalogo_set_conferma') || [])[1], { p_tcgdex_id: 's1', p_sigla: 'S1', p_nome: 'Set s1' });
  await pg.waitForFunction(() => /aggiunto/.test(document.getElementById('status-msg').textContent));
  await pg.click('[data-clic="catalogoIgnoraSet"][data-arg="s2"]');
  await pg.click('#adm-dialog button:has-text("Ignora")');
  uguale('Catalogo: Ignora', (await ultima('catalogo_set_ignora') || [])[1], { p_tcgdex_id: 's2' });

  // ---- Lavori in corso
  await vai('wip');
  await pg.locator('#wip-list .adm-switch').click();
  const spento = await ultima('PATCH work_in_progress');
  uguale('Lavori in corso: l\'interruttore spegne quello giusto', spento && [spento[1], spento[2]], [{ attivo: false }, 'eq.w1']);
  await pg.locator('#wipTargetScelta').selectOption({ index: await pg.locator('#wipTargetScelta option').count() - 1 });
  controlla('Lavori in corso: "altro" mostra il campo da scrivere', await visibile('#wipTargetId'));
  await pg.fill('#wipTargetId', 'prova-x');
  await pg.click('[data-clic="attivaWip"]');
  const attivato = await ultima('POST work_in_progress');
  controlla('Lavori in corso: Attiva', attivato && JSON.stringify(attivato[1]).includes('prova-x'), attivato);

  // ---- Utenti
  await vai('utenti');
  let arriva;
  lenta = new Promise(ok => { arriva = ok; });
  await pg.click('#utenti-list [data-clic="apriUtente"][data-arg="u-ire"]');
  await pg.click('#modal-close');
  await pg.click('#utenti-list [data-clic="apriUtente"][data-arg="u-admin"]');
  await pg.waitForFunction(() => !document.getElementById('chat-minorenne-check').disabled);
  arriva();
  await pg.waitForTimeout(200);
  const attivita = await pg.textContent('#modal-activity-log');
  controlla('Utenti: aperto un altro utente, l\'attività del primo non arriva nella sua finestra', /fatto da u-admin/.test(attivita) && !/u-ire/.test(attivita), attivita);
  await pg.click('#chat-minorenne-check');
  await pg.click('#adm-dialog-ok');
  await pg.waitForFunction(() => /marcato come minorenne/.test(document.getElementById('status-msg').textContent));
  uguale('…e «minorenne» si segna solo su quello che si vede', scritte.filter(x => /chat_restrizioni/.test(x[0])).map(x => x[1]), [{ owner_id: 'u-admin', minorenne: true }]);
  await pg.click('#modal-close');
  await pg.click('#utenti-list [data-clic="apriUtente"][data-arg="u-ire"]');
  await pg.fill('#anag-telefono', '333 1234567');
  await pg.click('[data-act="salva-anagrafica"]');
  await pg.waitForFunction(() => /anagrafici salvati/.test(document.getElementById('status-msg').textContent));
  uguale('Utenti: il telefono si salva, nel Registro resta solo quale dato è cambiato', [(await ultima('PATCH profiles'))[1].telefono, registro.pop()],
    ['333 1234567', { p_action: 'anagrafica_update', p_target: 'u-ire', p_details: { campi: ['telefono'] } }]);
  const cancella = async (attesa) => {
    scritte.length = 0;
    await pg.click('[data-act="hard-delete"]');
    await pg.fill('#adm-dialog-conferma-testo', 'ire');
    await pg.click('#adm-dialog-ok');
    await pg.waitForFunction((r) => new RegExp(r).test(document.getElementById('status-msg').textContent), attesa);
    return scritte.map(x => x[0] + (Array.isArray(x[1]) ? ' ' + x[1].join('+') : ''));
  };
  file = null;
  uguale('Hard delete senza lo script: si ferma e lo dice', await cancella('lancia lo script 210'), []);
  file = [['foto-carte', 'u-ire/c1/a.jpg'], ['foto-carte', 'u-ire/c1/b.jpg'], ['user-media', 'u-ire/avatar.jpg']];
  storageFermo = true;
  uguale('Hard delete: se i file restano, l\'account non si tocca', await cancella('non si eliminano'), ['via da foto-carte u-ire/c1/a.jpg+u-ire/c1/b.jpg']);
  storageFermo = false;
  uguale('Hard delete: prima tutti i file, poi l\'account', await cancella('cancellato definitivamente'),
    ['via da foto-carte u-ire/c1/a.jpg+u-ire/c1/b.jpg', 'via da user-media u-ire/avatar.jpg', 'admin_hard_delete_user']);

  // ---- la CSP
  uguale('usando la pagina la CSP non ha bloccato niente', await pg.evaluate(() => window.bloccati), []);
  uguale('nessun errore nella pagina', errori, []);
  const colpito = await pg.evaluate(async () => {
    const d = document.createElement('div');
    d.innerHTML = '<img src="data:," onerror="window.colpito=1"><b onclick="window.colpito=2">x</b>';
    document.body.append(d);
    d.querySelector('b').click();
    const k = document.createElement('script'); k.textContent = 'window.colpito=3'; document.body.append(k);
    await new Promise(ok => setTimeout(ok, 300));
    return [window.colpito ?? null, window.bloccati.length >= 3];
  });
  uguale('onclick, onerror e <script> infilati nella pagina non partono', colpito, [null, true]);

  await browser.close();
  s.close();
  chiudi();
})().catch((e) => { console.error(e); process.exit(1); });

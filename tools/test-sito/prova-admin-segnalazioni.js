// Admin, scheda Segnalazioni (sql/202, 25/12/2026): admin.html vero in Chromium da un server locale, Supabase
// finto con le tabelle in memoria e le stesse regole della RLS (le conversazioni e i messaggi solo se segnalati).
//   - i Caterpie e le conversazioni segnalate insieme, dalla più nuova; il numero sulla scheda conta solo quelle
//     da gestire e sparisce a zero; "Da gestire" e "Gestite" separano le due liste;
//   - Caterpie: nome di chi segnala, testo com'è scritto (niente HTML eseguito), pagina col suo nome, browser
//     leggibile, schermo, log chiuso che si apre; "Copia" mette negli appunti tutto quello che serve;
//   - errori del sito (sql/220): che cosa, quante volte e dove, senza un nome; "Copia" e "Gestita" come per le altre; se la
//     tabella non c'è ancora il resto si vede lo stesso;
//   - conversazione: chi ha segnalato e con chi parlava; i messaggi si leggono solo toccando "Leggi i messaggi",
//     in ordine, e si richiudono;
//   - "Gestita" scrive sulla tabella giusta, toglie la segnalazione dalla lista, finisce nel Registro in una frase
//     leggibile; "Riapri" la rimette; se il DB non aggiorna niente la segnalazione resta e lo dice;
//   - il nome apre la scheda dell'utente; senza segnalazioni e con un errore del DB lo dice;
//   - telefono (390×844): barra e schede dentro lo schermo.
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome. SCATTI=cartella salva le schermate.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { RADICE } = require('./lib/pagine');
const { controlla, uguale, chiudi } = require('./lib/verifica');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const TIPI = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json' };
function server() {
  return new Promise((ok) => {
    const s = http.createServer((req, res) => {
      const f = path.join(RADICE, decodeURIComponent(req.url.split('?')[0]));
      if (!f.startsWith(RADICE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'Content-Type': TIPI[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(res);
    }).listen(0, '127.0.0.1', () => ok(s));
  });
}

const ADMIN = { id: 'u-admin', email: 'capo@test.local', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {},
  factors: [{ id: 'f1', factor_type: 'totp', status: 'verified' }] };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const scade = Math.floor(Date.now() / 1000) + 3600;
// gettone finto con il secondo fattore (aal2): senza, la pagina chiede il codice
const SESSIONE = { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: ADMIN.id, aal: 'aal2', exp: scade, amr: [{ method: 'password' }, { method: 'totp' }] })}.${b64('firma')}`,
  token_type: 'bearer', expires_in: 3600, expires_at: scade, refresh_token: 'rt', user: ADMIN };
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';

function dati() {
  const profilo = (id, username, role) => ({ id, username, role: role || 'user', created_at: '2026-09-01T10:00:00Z', banned_until: null, deleted_at: null });
  return {
    profiles: [profilo('u-admin', 'capo', 'admin'), profilo('u-ire', 'ire'), profilo('u-fra', 'fra'), profilo('u-bill', 'bill')],
    segnalazioni_bug: [
      { id: 'b1', owner_id: 'u-bill', descrizione: 'Il pulsante <b>Salva</b> non va <img src=x onerror="window.colpito=1">\nseconda riga', pagina: 'inserimento', browser: UA, schermo: '1280x720',
        log_diagnostico: '[2026-12-25T10:00:00Z] (errore, pagina "inserimento") TypeError: x is null', creato_il: '2026-12-25T10:00:00Z', gestita_il: null },
      { id: 'b2', owner_id: 'u-ire', descrizione: 'Il prezzo resta vecchio', pagina: 'prezziagg', browser: IPHONE, schermo: '390x844', log_diagnostico: null, creato_il: '2026-12-23T09:00:00Z', gestita_il: null },
      { id: 'b3', owner_id: 'u-fra', descrizione: 'Già sistemato', pagina: null, browser: null, schermo: null, log_diagnostico: null, creato_il: '2026-12-20T09:00:00Z', gestita_il: '2026-12-21T09:00:00Z' },
    ],
    segnalazioni_chat: [{ id: 'c1', conversazione_id: 'conv1', segnalato_da: 'u-ire', motivo: 'Insiste con lo scambio', creato_il: '2026-12-24T18:00:00Z', gestita_il: null }],
    errori_sito: [
      { id: 'e1', impronta: 'x', messaggio: 'TypeError: <b>x</b> is null <img src=x onerror="window.colpito=1">', dove: 'at apri (/bindex/ui/a.js:12:3)', pagina: 'set', browser: IPHONE, versione: 'abc123', volte: 12,
        creato_il: '2026-12-22T10:00:00Z', ultima_volta: '2026-12-25T11:00:00Z', gestita_il: null },
      { id: 'e2', impronta: 'y', messaggio: 'Database, carte: 57014 tempo scaduto', dove: '', pagina: 'home', browser: UA, versione: 'abc123', volte: 1, creato_il: '2026-12-10T10:00:00Z', ultima_volta: '2026-12-10T10:00:00Z', gestita_il: '2026-12-11T10:00:00Z' },
    ],
    conversazioni: [{ id: 'conv1', owner_a: 'u-fra', owner_b: 'u-ire' }, { id: 'conv2', owner_a: 'u-bill', owner_b: 'u-fra' }],
    messaggi: [
      { id: 'm1', conversazione_id: 'conv1', mittente_id: 'u-fra', testo: 'Mi dai la Umbreon?', creato_il: '2026-12-24T17:00:00Z', richiesta_etichetta: null },
      { id: 'm2', conversazione_id: 'conv1', mittente_id: 'u-ire', testo: 'No <script>window.colpito=1</script>', creato_il: '2026-12-24T17:01:00Z', richiesta_etichetta: null },
      { id: 'm3', conversazione_id: 'conv1', mittente_id: 'u-fra', testo: 'Dai', creato_il: '2026-12-24T17:02:00Z', richiesta_etichetta: 'Umbreon VMAX' },
      { id: 'm4', conversazione_id: 'conv2', mittente_id: 'u-bill', testo: 'cosa privata', creato_il: '2026-12-24T17:03:00Z', richiesta_etichetta: null },
    ],
    admin_audit_log: [],
    activity_log: [{ id: 1, user_id: 'u-fra', source: 'sito', action: '<img src=x onerror="window.colpito=1">', created_at: '2026-12-25T10:00:00Z' }],
  };
}

// PostgREST finto: eq, in, order, limit, HEAD col conteggio, PATCH con ritorno; RLS dell'admin sulle chat
function supabaseFinto(DB, reg) {
  return async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const testate = { 'access-control-allow-origin': '*', 'access-control-expose-headers': '*' };
    const json = (status, corpo, extra) => route.fulfill({ status, contentType: 'application/json', headers: { ...testate, ...(extra || {}) }, body: JSON.stringify(corpo) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { ...testate, 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (url.pathname === '/auth/v1/user') return json(200, ADMIN);
    if (url.pathname.startsWith('/auth/v1/')) return json(401, { code: 401, msg: 'Supabase finto' });
    const corpo = () => { try { return req.postDataJSON(); } catch (_) { return null; } };
    if (url.pathname.startsWith('/rest/v1/rpc/')) {
      const nome = url.pathname.split('/').pop();
      if (nome === 'log_admin_action') {
        const p = corpo();
        DB.admin_audit_log.unshift({ id: DB.admin_audit_log.length + 1, admin_id: ADMIN.id, action: p.p_action, target_user_id: p.p_target, details: p.p_details, created_at: new Date().toISOString() });
      }
      return json(200, null);
    }
    const tabella = url.pathname.split('/').pop();
    reg.richieste.push(req.method() + ' ' + tabella + url.search);
    if (reg.errore === tabella) return json(500, { code: 'XX000', message: 'database in pausa' });
    const segnalate = new Set(DB.segnalazioni_chat.map(s => s.conversazione_id));
    let righe = [...(DB[tabella] || [])];
    if (tabella === 'messaggi') righe = righe.filter(m => segnalate.has(m.conversazione_id));
    if (tabella === 'conversazioni') righe = righe.filter(c => segnalate.has(c.id));
    for (const [k, v] of url.searchParams) {
      if (['select', 'order', 'limit', 'offset'].includes(k)) continue;
      const m = /^(eq|in|is)\.(.*)$/.exec(v);
      if (!m) continue;
      const lista = m[1] === 'in' ? m[2].replace(/^\(|\)$/g, '').split(',').map(x => x.replace(/^"|"$/g, '')) : null;
      righe = righe.filter(r => m[1] === 'eq' ? String(r[k]) === m[2] : m[1] === 'in' ? lista.includes(String(r[k])) : r[k] == null);
    }
    if (req.method() === 'PATCH') {
      if (reg.niente) return json(200, []);
      righe.forEach(r => Object.assign(r, corpo()));
      reg.scritte.push([tabella, righe.map(r => r.id), corpo()]);
      return json(200, righe.map(r => ({ id: r.id })));
    }
    const ordine = /^(\w+)\.(asc|desc)/.exec(url.searchParams.get('order') || '');
    if (ordine) righe.sort((a, b) => String(a[ordine[1]]).localeCompare(String(b[ordine[1]])) * (ordine[2] === 'desc' ? -1 : 1));
    const limite = Number(url.searchParams.get('limit'));
    if (limite) righe = righe.slice(0, limite);
    if ((req.headers()['accept'] || '').includes('vnd.pgrst.object')) return righe.length ? json(200, righe[0]) : json(406, { code: 'PGRST116', message: '0 righe' });
    return json(200, req.method() === 'HEAD' ? [] : righe, { 'content-range': righe.length ? `0-${righe.length - 1}/${righe.length}` : '*/0' });
  };
}

(async () => {
  const s = await server();
  const base = `http://127.0.0.1:${s.address().port}`;
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });

  async function apri(opz = {}) {
    const DB = opz.DB || dati();
    const reg = { richieste: [], scritte: [], errore: opz.errore || null, niente: false, errori: [] };
    const c = await browser.newContext({ serviceWorkers: 'block', viewport: opz.viewport || { width: 1280, height: 860 }, hasTouch: !!opz.tocco, locale: 'it-IT', timezoneId: 'Europe/Rome' });
    await c.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => /\.supabase\.co\//.test(r.request().url()) ? supabaseFinto(DB, reg)(r) : r.abort());
    await c.addInitScript((sess) => {
      localStorage.setItem('sb-xpfibrzsffurdlypxnrw-auth-token', JSON.stringify(sess));
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { window.copiato = t; } } });
    }, SESSIONE);
    const pg = await c.newPage();
    pg.on('pageerror', (e) => reg.errori.push(e.message));
    await pg.goto(base + '/admin.html' + (opz.daNotifica ? '#segnalazioni' : ''));
    await pg.waitForSelector('#dash', { state: 'visible', timeout: 15000 });
    if (!opz.daNotifica) await pg.click('.tab-btn[data-tab="segnalazioni"]');
    await pg.waitForFunction(() => !/Caricamento/.test(document.getElementById('segnalazioni-list').textContent), null, { timeout: 10000 });
    const stato = () => pg.evaluate(() => {
      const n = document.getElementById('count-segnalazioni');
      return {
        numero: n.classList.contains('zero') ? null : n.textContent,
        filtri: [...document.querySelectorAll('#segnalazioni-filtri button')].map(b => b.textContent + (b.classList.contains('on') ? ' *' : '')),
        schede: [...document.querySelectorAll('#segnalazioni-list .rq-card')].map(x => x.dataset.tipo + ' ' + x.dataset.id),
      };
    });
    const scheda = (id) => pg.locator(`#segnalazioni-list .rq-card[data-id="${id}"]`);
    return { c, pg, DB, reg, stato, scheda };
  }
  const scatta = async (p, nome) => { if (process.env.SCATTI) await p.pg.screenshot({ path: path.join(process.env.SCATTI, nome + '.png') }); };

  // ---- PC
  const p = await apri();
  uguale('tutte insieme dalla più nuova, il numero conta quelle da gestire', await p.stato(), { numero: '4', filtri: ['Da gestire 4 *', 'Gestite 2'], schede: ['bug b1', 'chat c1', 'bug b2', 'errore e1'] });

  const testoE1 = await p.scheda('e1').innerText();
  controlla('errore del sito: che cosa, quante volte, pagina e telefono, senza nomi', /⚠️ Errore del sito/.test(testoE1) && /12 volte, l'ultima 25\/12\/2026, 12:00:00/.test(testoE1) && testoE1.includes('TypeError: <b>x</b> is null') && /pagina Set · Safari su iPhone/.test(testoE1) && await p.scheda('e1').locator('.sg-nome').count() === 0, testoE1);
  await p.scheda('e1').locator('[data-azione="copia"]').click();
  const copiatoE1 = await p.pg.evaluate(() => window.copiato || '');
  controlla('errore del sito: si copia tutto', ['visto 12 volte', 'TypeError: <b>x</b> is null', 'Pagina: set', IPHONE, 'abc123', 'at apri (/bindex/ui/a.js:12:3)'].every(x => copiatoE1.includes(x)), copiatoE1);
  await p.scheda('e1').locator('[data-azione="gestita"]').click();
  await p.pg.waitForFunction(() => /segnato gestito un errore del sito/.test(document.getElementById('logadmin-list').textContent));
  uguale('errore del sito: Gestita', [p.reg.scritte[0].slice(0, 2), (await p.stato()).numero], [['errori_sito', ['e1']], '3']);
  p.reg.scritte.length = 0; p.DB.admin_audit_log.length = 0;

  const testoB1 = await p.scheda('b1').innerText();
  controlla('Caterpie: chi segnala, pagina, browser e schermo leggibili', /🐛 Caterpie/.test(testoB1) && /bill · 25\/12\/2026, 11:00:00/.test(testoB1) && /pagina Inserimento · Chrome su Windows · 1280×720/.test(testoB1), testoB1);
  controlla('Caterpie: il testo resta com\'è scritto, a capo compreso', /Il pulsante <b>Salva<\/b> non va <img src=x onerror="window\.colpito=1">\nseconda riga/.test(testoB1), testoB1);
  controlla('Caterpie: pagina e telefono per nome', /pagina Prezzi aggiornati · Safari su iPhone · 390×844/.test(await p.scheda('b2').innerText()), await p.scheda('b2').innerText());
  controlla('Caterpie: log chiuso', !(await p.scheda('b1').locator('.sg-log pre').isVisible()));
  await p.scheda('b1').locator('.sg-log summary').click();
  controlla('Caterpie: il log si apre', /TypeError: x is null/.test(await p.scheda('b1').locator('.sg-log pre').innerText()));
  await p.scheda('b1').locator('[data-azione="copia"]').click();
  const copiato = await p.pg.evaluate(() => window.copiato || '');
  controlla('Copia: chi, pagina, browser intero, descrizione e log', ['Caterpie di bill', 'Inserimento (inserimento)', UA, 'Il pulsante <b>Salva</b>', 'TypeError: x is null'].every(x => copiato.includes(x)), copiato);

  const testoC1 = await p.scheda('c1').innerText();
  controlla('conversazione: chi segnala, con chi, motivo', /💬 Conversazione segnalata/.test(testoC1) && /da ire, con fra · 24\/12\/2026, 19:00:00/.test(testoC1) && /Insiste con lo scambio/.test(testoC1), testoC1);
  controlla('conversazione: i messaggi non si caricano da soli', !p.reg.richieste.some(r => r.startsWith('GET messaggi')) && !(await p.scheda('c1').locator('.sg-messaggi').isVisible()), p.reg.richieste);
  await p.scheda('c1').locator('[data-azione="messaggi"]').click();
  await p.scheda('c1').locator('.sg-messaggi').waitFor({ state: 'visible' });
  const messaggi = await p.scheda('c1').locator('.sg-msg').evaluateAll(xx => xx.map(x => [x.querySelector('b').textContent, x.querySelector('.sg-testo').textContent, x.classList.contains('di-chi-segnala')]));
  uguale('conversazione: messaggi in ordine, testo com\'è, evidenziati quelli di chi segnala', messaggi, [['fra', 'Mi dai la Umbreon?', false], ['ire', 'No <script>window.colpito=1</script>', true], ['fra', 'Dai', false]]);
  controlla('conversazione: la carta di cui si parla', /Umbreon VMAX/.test(await p.scheda('c1').locator('.sg-messaggi').innerText()));
  await scatta(p, 'segnalazioni-pc');
  await p.scheda('c1').locator('[data-azione="messaggi"]').click();
  controlla('conversazione: si richiude', !(await p.scheda('c1').locator('.sg-messaggi').isVisible()) && /Leggi i messaggi/.test(await p.scheda('c1').innerText()));
  controlla('niente HTML eseguito dai testi', !(await p.pg.evaluate(() => window.colpito)) && await p.pg.locator('#segnalazioni-list img, #segnalazioni-list script').count() === 0);

  await p.scheda('c1').locator('.sg-nome').nth(1).click();
  controlla('il nome apre la scheda dell\'utente', await p.pg.locator('#user-modal-backdrop').isVisible() && (await p.pg.locator('#modal-username').innerText()) === 'fra');
  await p.pg.waitForFunction(() => !/Caricamento/.test(document.getElementById('modal-activity-log').textContent));
  controlla('scheda utente: il registro attività mostra il testo com\'è, senza eseguirlo', !(await p.pg.evaluate(() => window.colpito))
    && await p.pg.locator('#modal-activity-log img').count() === 0
    && /<img src=x onerror="window\.colpito=1"> — sito/.test(await p.pg.locator('#modal-activity-log').innerText()), await p.pg.locator('#modal-activity-log').innerHTML());
  await p.pg.click('#modal-close');

  await p.scheda('c1').locator('[data-azione="gestita"]').click();
  await p.pg.waitForFunction(() => document.getElementById('count-segnalazioni').textContent === '2');
  const [tab, ids, corpo] = p.reg.scritte[0];
  controlla('Gestita: tabella e riga giuste, con la data', tab === 'segnalazioni_chat' && ids.join() === 'c1' && !isNaN(Date.parse(corpo.gestita_il)) && Object.keys(corpo).join() === 'gestita_il', p.reg.scritte);
  uguale('Gestita: esce dalla lista e il numero scende', await p.stato(), { numero: '2', filtri: ['Da gestire 2 *', 'Gestite 4'], schede: ['bug b1', 'bug b2'] });
  await p.scheda('b1').locator('[data-azione="gestita"]').click();
  await p.pg.waitForFunction(() => document.getElementById('count-segnalazioni').textContent === '1');
  uguale('Gestita: anche per i Caterpie', p.reg.scritte[1].slice(0, 2), ['segnalazioni_bug', ['b1']]);
  await p.pg.waitForFunction(() => /segnato gestita una segnalazione di bill/.test(document.getElementById('logadmin-list').textContent));
  uguale('nel Registro in una frase', await p.pg.locator('#logadmin-list .name').allTextContents(), ['capo ha segnato gestita una segnalazione di bill', 'capo ha segnato gestita una segnalazione di ire']);

  await p.pg.locator('#segnalazioni-filtri button', { hasText: 'Gestite' }).click();
  uguale('Gestite: le altre, sempre dalla più nuova', await p.stato(), { numero: '1', filtri: ['Da gestire 1', 'Gestite 5 *'], schede: ['bug b1', 'chat c1', 'errore e1', 'bug b3', 'errore e2'] });
  controlla('Gestite: dice quando e senza dati non scrive "null"', /gestita il 21\/12\/2026/.test(await p.scheda('b3').innerText()) && !/null|undefined/.test(await p.scheda('b3').innerText()), await p.scheda('b3').innerText());
  await p.scheda('b1').locator('[data-azione="riapri"]').click();
  await p.pg.waitForFunction(() => document.getElementById('count-segnalazioni').textContent === '2');
  uguale('Riapri: torna da gestire', [p.reg.scritte[2], p.DB.segnalazioni_bug[0].gestita_il], [['segnalazioni_bug', ['b1'], { gestita_il: null }], null]);

  p.reg.niente = true;
  await p.pg.locator('#segnalazioni-filtri button', { hasText: 'Da gestire' }).click();
  await p.scheda('b1').locator('[data-azione="gestita"]').click();
  await p.pg.waitForFunction(() => /non aggiornata/.test(document.getElementById('status-msg').textContent));
  controlla('il DB non aggiorna niente: resta da gestire e lo dice', (await p.stato()).numero === '2' && await p.scheda('b1').locator('[data-azione="gestita"]').isEnabled());
  uguale('PC: nessun errore nella pagina', p.reg.errori, []);
  await p.c.close();

  // ---- niente da leggere, errore del DB
  const vuoto = dati(); vuoto.segnalazioni_bug = []; vuoto.segnalazioni_chat = []; vuoto.errori_sito = [];
  const v = await apri({ DB: vuoto });
  controlla('nessuna segnalazione: lo dice, senza numero', (await v.stato()).numero === null && /Nessuna segnalazione da gestire\./.test(await v.pg.locator('#segnalazioni-list').innerText()));
  controlla('nessuna conversazione segnalata: non le chiede', !v.reg.richieste.some(r => r.startsWith('GET conversazioni')), v.reg.richieste);
  await v.c.close();
  const e = await apri({ errore: 'segnalazioni_chat' });
  controlla('errore del DB: lo dice', /Errore: database in pausa/.test(await e.pg.locator('#segnalazioni-list').innerText()), await e.pg.locator('#segnalazioni-list').innerText());
  await e.c.close();
  const senza = await apri({ errore: 'errori_sito', daNotifica: true });
  controlla('dalla notifica dell\'app si apre già questa scheda', await senza.pg.locator('#segnalazioni-list').isVisible());
  uguale('senza la tabella degli errori le altre ci sono', (await senza.stato()).schede, ['bug b1', 'chat c1', 'bug b2']);
  await senza.c.close();

  // ---- telefono
  const t = await apri({ viewport: { width: 390, height: 844 }, tocco: true });
  await t.scheda('c1').locator('[data-azione="messaggi"]').click();
  await t.scheda('c1').locator('.sg-messaggi').waitFor({ state: 'visible' });
  const misure = await t.pg.evaluate(() => ({
    largo: document.documentElement.scrollWidth,
    tab: [...document.querySelectorAll('.tab-btn')].map(b => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5 && r.width >= 40; }),
    schede: [...document.querySelectorAll('#segnalazioni-list .rq-card, #segnalazioni-list button')].every(x => { const r = x.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 0.5; }),
  }));
  uguale('telefono: barra con 7 schede e segnalazioni dentro lo schermo', [misure.largo <= 390, misure.tab, misure.schede], [true, Array(7).fill(true), true]);
  await scatta(t, 'segnalazioni-telefono');
  await t.pg.setViewportSize({ width: 360, height: 780 });
  const fuori = await t.pg.evaluate(() => [...document.querySelectorAll('.tab-btn')].filter(b => {
    const r = document.createRange(); r.selectNodeContents(b.querySelector('.tab-lbl'));
    return r.getBoundingClientRect().width > b.getBoundingClientRect().width;
  }).map(b => b.dataset.tab));
  uguale('telefono stretto (360): ogni nome della barra sta nel suo spazio', fuori, []);
  uguale('telefono: nessun errore nella pagina', t.reg.errori, []);
  await t.c.close();

  await browser.close();
  s.close();
  chiudi();
})().catch((e) => { console.error(e); process.exit(1); });

// Home lasciata aperta (31/12/2026): quante volte chiede dati al database, e che i dati nuovi arrivino lo stesso.
// index.html vero in Chromium con l'orologio di Playwright (10 minuti in pochi secondi) e Supabase finto.
//   - la home di base e quella con tutte le tessere restano sotto un tetto di chiamate al minuto;
//   - un messaggio, una carta da correggere e un Match nuovi si vedono da soli, senza toccare niente;
//   - tornando da una pagina le tessere si rileggono subito;
//   - una lettura non riuscita si rifà al giro dopo, non dopo 5 minuti;
//   - la coda dell'estensione si riconta solo se c'è qualcosa in corso o di nuovo.
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const fs = require('fs');
const path = require('path');
const { RADICE } = require('./lib/pagine');
const { controlla, uguale, chiudi } = require('./lib/verifica');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const TIPI = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain' };
const IO = '11111111-1111-4111-8111-111111111111', BILL = '33333333-3333-4333-8333-333333333333';
const UTENTE = { id: IO, email: 'io@test.local', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const giorniFa = (g) => new Date(Date.now() - g * 864e5).toISOString();
const uuid = (n) => '22222222-2222-4222-8222-' + String(n).padStart(12, '0');

function datiFinti() {
  return {
    carte: Array.from({ length: 40 }, (_, i) => ({ id: uuid(i + 1), owner_id: IO, nome: 'Carta ' + i, codice: 'PAL ' + (i + 1), lingua: 'IT', condizione: 'NM', qty: 1, prezzo: 2, prezzo_precedente: 2, location: 'Scatola 1', stato: 'collezione', url: 'https://www.cardmarket.com/it/Pokemon/Products/Singles/x/' + i, created_at: giorniFa(1), ultimo_controllo: giorniFa(1) })),
    binders: ['extra', 'scambio', 'wishlist'].map((tipo, i) => ({ id: 'b' + i, owner_id: IO, nome: tipo, tipo, stato_pubblicazione: 'privato', created_at: giorniFa(9) })),
    location: [{ id: 'l1', owner_id: IO, nome: 'Scatola 1' }],
    profiles: [{ id: IO, username: 'io', nickname: 'Io', role: 'user' }],
    preferenze_utente: [{ owner_id: IO }],
    storico_valore_collezione: [{ owner_id: IO, giorno: giorniFa(1).slice(0, 10), valore_totale: 80 }],
    coda_carte: [], correzioni_manuali_carte: [], messaggi: [],
  };
}

const sessione = () => {
  const exp = Math.floor(Date.now() / 1000) + 86400;
  return { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: IO, exp, aal: 'aal1', role: 'authenticated' })}.x`, token_type: 'bearer', expires_in: 86400, expires_at: exp, refresh_token: 'rt', user: UTENTE };
};

// Apre la home; tessere = elenco di widget al posto di quelli di base. Restituisce la pagina, i dati e le chiamate fatte.
async function apri(browser, { dati = datiFinti(), tessere = null } = {}) {
  const contesto = await browser.newContext({ viewport: { width: 1366, height: 800 }, serviceWorkers: 'block' });
  const chiamate = [], errori = [], stato = { rotte: new Set(), match: [] };
  const H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
  await contesto.route('**/*', (r) => {
    const req = r.request(), url = new URL(req.url());
    if (url.hostname.endsWith('supabase.co')) {
      if (req.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: H, body: '' });
      const nome = url.pathname.replace('/rest/v1/', '').replace('rpc/', '');
      const manda = (corpo, status = 200, extra = {}) => r.fulfill({ status, contentType: 'application/json', headers: { ...H, ...extra }, body: req.method() === 'HEAD' ? '' : JSON.stringify(corpo) });
      if (nome === '/auth/v1/user') return manda(UTENTE);
      if (nome.startsWith('/auth/')) return manda({ msg: 'finto' }, 400);
      chiamate.push(nome + (req.method() === 'HEAD' ? ' (conta)' : ''));
      if (stato.rotte.has(nome)) return manda({ code: '57014', message: 'finto errore' }, 500);
      const oggetto = /vnd\.pgrst\.object/.test(req.headers().accept || '');
      const una = (riga) => (riga ? manda(riga) : manda({ code: 'PGRST116', message: 'no rows' }, 406));
      if (dati[nome]) {
        let righe = dati[nome];
        for (const [k, v] of url.searchParams) {
          if (/^eq\./.test(v)) righe = righe.filter(x => !(k in x) || String(x[k]) === v.slice(3));
          else if (/^in\.\(/.test(v)) { const tra = v.slice(4, -1).split(','); righe = righe.filter(x => tra.includes(String(x[k]))); }
          else if (/^gte\./.test(v)) righe = righe.filter(x => String(x[k]) >= v.slice(4));
        }
        const da = +(url.searchParams.get('offset') || 0), quante = +(url.searchParams.get('limit') || 1000);
        const parte = righe.slice(da, da + quante);
        return oggetto ? una(parte[0]) : manda(parte, 200, { 'content-range': `${parte.length ? `${da}-${da + parte.length - 1}` : '*'}/${righe.length}` });
      }
      const fisse = {
        polvere_saldo: 120, trova_match_scambio_wishlist: stato.match,
        bustine_stato: { giornaliera_disponibile: true, saldo_guadagnate: 0 }, leggi_contributi_gruppo: { miei: 3, gruppo: 10 },
        ottieni_nicknames: [{ owner_id: BILL, nickname: 'Bill' }],
        missioni_valuta: { dati: {}, completate: [], traguardi: [], missioni: { oggi: [], settimana: [], mese: [] }, nuove_missioni: [], nuovi_traguardi: [] },
      };
      if (nome in fisse) return manda(oggetto || !['bustine_stato', 'leggi_contributi_gruppo'].includes(nome) ? fisse[nome] : [fisse[nome]]);
      return oggetto ? una(null) : manda([], 200, { 'content-range': '*/0' });
    }
    if (url.hostname !== 'prova.local') return r.abort();
    const f = path.join(RADICE, decodeURIComponent(url.pathname));
    if (!f.startsWith(RADICE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: '' });
    return r.fulfill({ contentType: TIPI[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  const pg = await contesto.newPage();
  pg.on('pageerror', (e) => errori.push(String(e.message || e).slice(0, 200)));
  await pg.addInitScript(([chiave, sess, chiaveHome, tessere]) => {
    localStorage.setItem('cardsyncMantieniAccesso', 'si');
    localStorage.setItem('cardsyncBenvenutoVisto', 'true');
    localStorage.setItem(chiave, sess);
    if (tessere && !localStorage.getItem(chiaveHome)) localStorage.setItem(chiaveHome, JSON.stringify(tessere.map((id, i) => ({ id, instanceId: 'w' + i, visibile: true, size: '3x2', mini: false, cartaId: null, pagina: Math.floor(i / 9), v: 2 }))));
    window.WebSocket = class { constructor() { this.readyState = 0; } send() {} close() {} addEventListener() {} removeEventListener() {} };
  }, ['sb-xpfibrzsffurdlypxnrw-auth-token', JSON.stringify(sessione()), 'cardsyncWidgetLayout_' + IO, tessere]);
  await pg.clock.install();
  await pg.goto('http://prova.local/index.html');
  // Il tempo passa a passi di 5 secondi; dopo ognuno si lascia arrivare quello che la pagina ha chiesto.
  const passa = async (secondi) => {
    for (let s = 0; s < secondi; s += 5) { await pg.clock.fastForward(5000); await new Promise(ok => setTimeout(ok, 60)); }
  };
  await pg.waitForFunction(() => typeof carteReali !== 'undefined' && carteReali.length > 0 && document.querySelector('.widget-tile'), null, { timeout: 15000 });
  await passa(30);
  const tessera = (id) => pg.evaluate((id) => { const w = _layoutWidget.find(x => x.id === id && x.visibile); const el = w && document.querySelector(`[data-widget-id="${w.instanceId}"]`); return el ? el.innerText.replace(/\s+/g, ' ').trim() : null; }, id);
  // Su un computer carico le risposte arrivano dopo: si aspetta che la tessera cambi, senza far passare il tempo della pagina.
  const cambiata = async (id, prima) => { for (let i = 0; i < 60 && (await tessera(id)) === prima; i++) await new Promise(ok => setTimeout(ok, 50)); return tessera(id); };
  const da = () => { const n = chiamate.length; return () => { const g = {}; chiamate.slice(n).forEach(c => { g[c] = (g[c] || 0) + 1; }); return g; }; };
  return { pg, contesto, dati, stato, chiamate, errori, passa, tessera, cambiata, da };
}
const somma = (g) => Object.values(g).reduce((t, n) => t + n, 0);

async function provaTetti(browser) {
  const ids = [...new Set(fs.readdirSync(path.join(RADICE, 'ui')).flatMap(f => [...fs.readFileSync(path.join(RADICE, 'ui', f), 'utf8').matchAll(/^CATALOGO_WIDGET\.([a-z_]+) = \{/gm)].map(m => m[1])))];
  controlla('le tessere si trovano nel codice', ids.length >= 25, ids);
  await Promise.all([['home di base', null, 70], ['tutte le tessere', ids, 125]].map(async ([nome, tessere, tetto]) => {
    const h = await apri(browser, { tessere });
    const dopo = h.da();
    await h.passa(600);
    const g = dopo();
    controlla(`${nome}: in 10 minuti al massimo ${tetto} chiamate`, somma(g) <= tetto && somma(g) > 20, `${somma(g)}: ${JSON.stringify(g)}`);
    if (process.env.CONTI) console.log(nome, somma(g), JSON.stringify(g));
    uguale(`${nome}: nessun errore JavaScript`, h.errori, []);
    await h.contesto.close();
  }));
}

async function provaNovita(browser) {
  const h = await apri(browser, { tessere: ['chat', 'inserimento', 'match', 'binder', 'missioni', 'suggerimento'] });
  uguale('niente di nuovo all\'inizio', [/Nessun messaggio/.test(await h.tessera('chat')), /1 da correggere/.test(await h.tessera('inserimento'))], [true, false]);
  await h.pg.evaluate(() => { window.__avvisi = []; const vera = CSBar.avvisa; CSBar.avvisa = (tipo, x) => { window.__avvisi.push([tipo, x && x.text]); return vera.call(CSBar, tipo, x); }; });

  h.dati.messaggi.push({ id: 'm1', conversazione_id: 'cv1', mittente_id: BILL, creato_il: giorniFa(0), conversazioni: { id: 'cv1' } });
  h.dati.correzioni_manuali_carte.push({ id: 'k1', owner_id: IO, nome: 'Pikachu', creato_il: giorniFa(0) });
  await h.passa(75);
  const avvisi = await h.pg.evaluate(() => window.__avvisi);
  controlla('messaggio nuovo: si vede entro un minuto, col nome di chi scrive', /1 messaggio nuovo/.test(await h.tessera('chat')) && avvisi.some(a => a[0] === 'chat-messaggio' && a[1] === 'Bill: nuovo messaggio'), [await h.tessera('chat'), avvisi]);
  controlla('carta da correggere: si vede entro un minuto', /1 da correggere/.test(await h.tessera('inserimento')) && avvisi.some(a => a[0] === 'carte-da-sistemare'), [await h.tessera('inserimento'), avvisi]);

  h.stato.match.push({ mia_carta_id: uuid(1), altra_wishlist_id: uuid(900), altro_owner_id: BILL, altro_nickname: 'Bill', mio_nome: 'Carta 0', mio_prezzo: 2, altro_prezzo_obiettivo: null });
  await h.passa(330);
  controlla('Match nuovo: si vede entro 5 minuti', (await h.pg.evaluate(() => window.__avvisi)).some(a => a[0] === 'match-trovato' && /Bill/.test(a[1])), await h.pg.evaluate(() => window.__avvisi));

  // Binder nuovo: la home da sola lo rilegge ogni 5 minuti, ma tornando da una pagina si vede subito.
  h.dati.binders.push({ id: 'b9', owner_id: IO, nome: 'Nuovo', tipo: 'personalizzato', stato_pubblicazione: 'privato', created_at: giorniFa(0) });
  const prima = await h.tessera('binder');
  await h.pg.evaluate(() => { apriDettaglioWidget('statistiche', null); });
  await h.passa(70);
  const inPagina = h.da();
  await h.pg.evaluate(() => { chiudiDettaglioWidget(); });
  await h.passa(5);
  controlla('tornando da una pagina le tessere si rileggono subito', (await h.cambiata('binder', prima)) !== prima && inPagina().missioni_completate >= 1, [prima, await h.tessera('binder'), inPagina()]);

  // Lettura non riuscita: si riprova al giro dopo (15 secondi), poi torna ogni 5 minuti.
  h.stato.rotte.add('missioni_completate');
  const sana = await h.tessera('missioni');
  await h.pg.evaluate(() => { renderWidgetHome(); });
  await h.passa(5);
  const guasto = await h.cambiata('missioni', sana);
  h.stato.rotte.clear();
  await h.passa(20);
  const passato = h.da();
  await h.passa(120);
  controlla('lettura non riuscita: si riprova dopo 15 secondi, non dopo 5 minuti', guasto !== (await h.tessera('missioni')) && !passato().missioni_completate, [guasto, await h.tessera('missioni'), passato()]);
  uguale('novità: nessun errore JavaScript', h.errori, []);
  await h.contesto.close();
}

async function provaCoda(browser) {
  const dati = datiFinti();
  const riga = (i, stato, minutiFa) => ({ id: 'q' + i, owner_id: IO, stato, creato_il: new Date(Date.now() - minutiFa * 60000).toISOString(), completato_il: null });
  dati.coda_carte = Array.from({ length: 70 }, (_, i) => riga(i, 'completato', 600 + i / 100));   // un invio grande, finito da ore
  const h = await apri(browser, { dati });
  const ferma = h.da();
  await h.passa(240);
  const g = ferma();
  controlla('coda finita: una lettura al minuto e nessun conteggio', g.coda_carte >= 3 && g.coda_carte <= 5 && !g['coda_carte (conta)'], g);

  dati.coda_carte.unshift(riga(100, 'pending', 0));
  const nuova = h.da();
  await h.passa(75);
  controlla('carta nuova in coda: si vede entro un minuto', /1 in coda/.test(await h.tessera('inserimento')) && nuova()['coda_carte (conta)'] >= 1, [await h.tessera('inserimento'), nuova()]);
  dati.coda_carte[0].stato = 'completato';
  await h.passa(75);
  controlla('presa dall\'estensione: la tessera torna a posto', /tutto inviato/.test(await h.tessera('inserimento')), await h.tessera('inserimento'));
  uguale('coda: nessun errore JavaScript', h.errori, []);
  await h.contesto.close();
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  await Promise.all([provaTetti(browser), provaNovita(browser), provaCoda(browser)]);
  await browser.close();
  chiudi();
})().catch((e) => { console.log('CRASH', e.stack); process.exit(1); });

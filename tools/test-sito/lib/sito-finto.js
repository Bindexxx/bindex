// Le pagine vere del sito in Chromium, lette da questa cartella, con un Supabase finto e il resto della rete chiuso.
//   const { apriSito } = require('./lib/sito-finto');
//   const { pg, errori, chiamate, chiudi } = await apriSito(browser, 'index.html', { dentro: true, risposte: { carte: [...] } });
// dentro   = si entra con l'account IO; senza, le pagine si aprono da ospite. «admin» = anche col codice di sicurezza.
// risposte = tabella o funzione del database → dati, o (url, richiesta) → dati. Quello che manca risponde vuoto.
// guaste   = un Set di tabelle e funzioni: finché ci sono dentro, rispondono con un errore.
// chiamate = [«METODO nome», dati mandati] di ogni richiesta al database, in ordine.
// contesto = opzioni di browser.newContext (viewport, hasTouch…).
// versione = la versione che tools/versiona_file.py scrive nelle pagine pubblicate; senza, la pagina è come nel repo.
// prepara  = (cx) => …, prima di aprire la pagina: altre regole di rete (vincono su quelle di qui).
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const fs = require('fs');
const path = require('path');
const { RADICE } = require('./pagine');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const TIPI = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon' };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
const IO = { id: '00000000-0000-4000-8000-0000000000aa', email: 'io@test.local', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} };
const sessione = () => ({ access_token: 'at', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'rt', user: IO });
const sessioneAdmin = () => {
  const s = sessione(), pezzo = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return { ...s, access_token: [pezzo({ alg: 'HS256', typ: 'JWT' }), pezzo({ sub: IO.id, aal: 'aal2', exp: s.expires_at, amr: [{ method: 'password' }, { method: 'totp' }] }), pezzo('firma')].join('.'),
    user: { ...IO, factors: [{ id: 'f1', factor_type: 'totp', status: 'verified' }] } };
};

// Una carta della Collezione, con i campi che il sito legge.
const carta = (i, altro = {}) => ({ id: `${String(i).padStart(8, '0')}-0000-4000-8000-000000000000`, owner_id: IO.id, nome: `Carta ${i}`, codice: `OBF ${i}`, location: 'Album', location_secondaria: null,
  qty: 1, lingua: 'IT', condizione: 'NM', url: null, stato: 'collezione', prezzo: 100 - i, ultimo_controllo: new Date().toISOString(), created_at: new Date().toISOString(), immagine: null, riservato: 0, ...altro });

// Una tabella tenuta in memoria (db[nome]), da mettere in risposte: filtri eq., neq., in. e cs. (contiene questi dati), inserire (anche sopra una riga uguale), cambiare, cancellare.
// chiave = la chiave primaria, per gli upsert che non dicono su quale colonna.
function tabella(db, nome, chiave = 'id') {
  return (url, req) => {
    const q = [...url.searchParams], righe = db[nome];
    const trovata = (r) => q.every(([k, v]) => {
      const m = /^(eq|neq|in|cs)\.(.*)$/.exec(v);
      if (!m) return true;
      if (m[1] === 'cs') return Object.entries(JSON.parse(m[2])).every(([campo, valore]) => r[k] && r[k][campo] === valore);
      return m[1] === 'in' ? m[2].slice(1, -1).split(',').includes(String(r[k])) : (String(r[k]) === m[2]) === (m[1] === 'eq');
    });
    if (req.method() === 'POST') {
      const modo = req.headers().prefer || '';
      const chiavi = /resolution=/.test(modo) ? (url.searchParams.get('on_conflict') || chiave).split(',') : [];
      return [].concat(req.postDataJSON()).map(r => {
        const uguale = chiavi.length && righe.find(x => chiavi.every(k => x[k] === r[k]));
        if (uguale) return /ignore-duplicates/.test(modo) ? uguale : Object.assign(uguale, r);
        righe.push(r = { id: 'n' + righe.length, creato_il: new Date().toISOString(), ...r });
        return r;
      });
    }
    if (req.method() === 'PATCH') righe.filter(trovata).forEach(r => Object.assign(r, req.postDataJSON()));
    if (req.method() === 'DELETE') db[nome] = righe.filter(r => !trovata(r));
    return db[nome].filter(trovata);
  };
}

const lancia = () => chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });

async function apriSito(browser, indirizzo, { dentro = false, risposte = {}, guaste = new Set(), contesto = {}, versione, prepara } = {}) {
  const cx = await browser.newContext({ serviceWorkers: 'block', reducedMotion: 'reduce', ...contesto });
  const errori = [], chiamate = [];
  await cx.route('**/*', async (r) => {
    const req = r.request(), url = new URL(req.url());
    if (url.hostname.endsWith('supabase.co')) {
      if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
      const nome = url.pathname.split('/').pop(), rpc = url.pathname.includes('/rpc/');
      const mandati = /json/.test(req.headers()['content-type'] || '') ? req.postDataJSON() : null;
      chiamate.push([`${req.method()} ${nome}`, mandati]);
      if (guaste.has(nome)) return r.fulfill({ status: 500, contentType: 'application/json', headers: CORS, body: '{"message":"giù"}' });
      let dati = url.pathname === '/auth/v1/user' ? IO : rpc ? null : [];
      if (nome in risposte) dati = typeof risposte[nome] === 'function' ? await risposte[nome](url, req) : risposte[nome];
      const uno = /vnd\.pgrst\.object/.test(req.headers().accept || '');
      const vuoto = uno && (!dati || (Array.isArray(dati) && !dati.length));
      if (Array.isArray(dati) && Number(url.searchParams.get('offset'))) dati = [];     // le letture a pagine finiscono alla prima
      return r.fulfill({ status: vuoto ? 406 : 200, contentType: 'application/json', headers: { ...CORS, 'content-range': `*/${Array.isArray(dati) ? dati.length : 0}` },
        body: req.method() === 'HEAD' ? '' : JSON.stringify(vuoto ? { code: 'PGRST116', message: 'no rows' } : uno && Array.isArray(dati) ? dati[0] : dati) });
    }
    if (url.hostname !== 'prova.local') return r.abort();
    const f = path.join(RADICE, decodeURIComponent(url.pathname));
    if (!f.startsWith(RADICE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: '' });
    const pubblicata = versione && f.endsWith('.html');
    return r.fulfill({ contentType: TIPI[path.extname(f)] || 'application/octet-stream',
      body: pubblicata ? fs.readFileSync(f, 'utf8').replace('</head>', `<meta name="versione-sito" content="${versione}">\n</head>`) : fs.readFileSync(f) });
  });
  if (prepara) await prepara(cx);
  await cx.routeWebSocket(/supabase\.co/, (ws) => ws.close());
  const pg = await cx.newPage();
  pg.on('pageerror', (e) => errori.push(`${indirizzo.split('?')[0]}: ${String(e.message || e).slice(0, 200)}`));
  await pg.addInitScript((s) => {
    localStorage.setItem('cardsyncMantieniAccesso', 'si');
    localStorage.setItem('cardsyncBenvenutoVisto', 'true');
    if (s) localStorage.setItem('sb-xpfibrzsffurdlypxnrw-auth-token', JSON.stringify(s));
  }, dentro === 'admin' ? sessioneAdmin() : dentro ? sessione() : null);
  await pg.goto('http://prova.local/' + indirizzo, { waitUntil: 'load' });
  return { pg, cx, errori, chiamate, chiudi: () => cx.close() };
}

module.exports = { IO, carta, tabella, lancia, apriSito };

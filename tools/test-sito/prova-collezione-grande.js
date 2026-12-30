// Collezione da 1.200 carte (31/12/2026): index.html vero in Chromium, Supabase finto con le carte in memoria,
// che come quello vero rifiuta gli indirizzi oltre 16 KB (circa 415 id di carte) e dà al massimo 1.000 righe.
//   - selezionare tutto e poi mettere in un contenitore, spostare, eliminare e annullare funziona su tutte;
//     se una richiesta non riesce, il messaggio dice quante erano già fatte;
//   - i prezzi da aggiornare si contano dall'ultimo controllo, anche se il prezzo non è cambiato, e la home, la
//     pagina Prezzi e la missione "Mercato pulito" dicono lo stesso numero, senza leggere lo storico carta per carta.
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const fs = require('fs');
const path = require('path');
const { RADICE } = require('./lib/pagine');
const { controlla, uguale, chiudi } = require('./lib/verifica');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const TIPI = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
const IO = { id: '00000000-0000-4000-8000-0000000000aa', email: 'io@test.local', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} };
const SESSIONE = { access_token: 'at', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'rt', user: IO };
const attesa = (ms) => new Promise(ok => setTimeout(ok, ms));
const giorniFa = (g) => new Date(Date.now() - g * 86400000).toISOString();

// [quante, ultimo controllo, inserita, prezzo]: da aggiornare sono la seconda, la terza e l'ultima.
const GRUPPI = [[700, giorniFa(1), giorniFa(60), 2], [400, giorniFa(10), giorniFa(60), 2], [60, null, giorniFa(20), 1], [30, null, giorniFa(0.1), 1], [10, null, giorniFa(0.1), null]];
const DA_AGGIORNARE = 470;
const carte = GRUPPI.flatMap(([quante, controllo, inserita, prezzo]) => Array.from({ length: quante }, () => [controllo, inserita, prezzo]))
  .map(([ultimo_controllo, created_at, prezzo], i) => ({ id: `${String(i).padStart(8, '0')}-0000-4000-8000-000000000000`, owner_id: IO.id, nome: `Carta ${String(i).padStart(4, '0')}`, codice: `OBF ${i}`,
    location: i % 2 ? 'Album' : 'Scatola', location_secondaria: null, qty: 1, lingua: 'IT', condizione: 'NM', url: null, stato: 'collezione', prezzo, ultimo_controllo, created_at }));
const finto = { carte, cestino: [], troppoLunghi: [], storico: [], rottoDopo: Infinity, scritture: 0 };

// I filtri di PostgREST che usa il sito: eq., lt., lte., is.null, in.(…), or=(a,and(b,or(c,d)))
function filtro(testo) {
  const g = /^(and|or)\((.*)\)$/.exec(testo);
  if (g) {
    const parti = []; let livello = 0, da = 0;
    [...g[2]].forEach((c, i) => { if (c === '(') livello++; if (c === ')') livello--; if (c === ',' && !livello) { parti.push(g[2].slice(da, i)); da = i + 1; } });
    const prove = [...parti, g[2].slice(da)].map(filtro);
    return (r) => (g[1] === 'and' ? prove.every(p => p(r)) : prove.some(p => p(r)));
  }
  const [, colonna, op, valore] = /^(\w+)\.(\w+)\.(.*)$/.exec(testo);
  const v = (r) => (r[colonna] === undefined ? null : r[colonna]);
  if (op === 'is') return (r) => v(r) === null;
  if (op === 'in') { const elenco = new Set(valore.slice(1, -1).split(',').map(x => x.replace(/"/g, ''))); return (r) => elenco.has(String(v(r))); }
  const confronta = (r) => (typeof v(r) === 'number' ? v(r) - Number(valore) : (String(v(r)) < valore ? -1 : String(v(r)) > valore ? 1 : 0));
  return (r) => v(r) !== null && { eq: confronta(r) === 0, lt: confronta(r) < 0, lte: confronta(r) <= 0 }[op];
}
const FUORI = ['select', 'order', 'offset', 'limit'];
const cerca = (righe, q) => { const prove = [...q].filter(([k]) => !FUORI.includes(k)).map(([k, v]) => filtro(k === 'or' ? 'or' + v : `${k}.${v}`)); return righe.filter(r => prove.every(p => p(r))); };

async function supabase(r) {
  const req = r.request(), url = new URL(req.url()), nome = url.pathname.split('/').pop(), q = url.searchParams, metodo = req.method();
  const json = (corpo, status = 200, extra = {}) => r.fulfill({ status, contentType: 'application/json', headers: { ...CORS, ...extra }, body: metodo === 'HEAD' ? '' : JSON.stringify(corpo) });
  if (metodo === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
  if (req.url().length > 16384) { finto.troppoLunghi.push(`${metodo} ${nome}`); return r.fulfill({ status: 414, headers: CORS, body: 'URI Too Long' }); }
  if (url.pathname === '/auth/v1/user') return json(IO);
  if (nome === 'storico_prezzi') { finto.storico.push(q.get('carta_id') || ''); return json([]); }
  if (nome === 'ripristina_dal_cestino') {
    const i = finto.cestino.findIndex(v => v.id === req.postDataJSON().p_id);
    finto.carte.push(finto.cestino.splice(i, 1)[0].riga);
    return json({});
  }
  if (nome === 'cestino') return json(cerca(finto.cestino, q).slice(0, Number(q.get('limit')) || 1000));
  if (nome === 'carte') {
    const righe = cerca(finto.carte, q);
    if (metodo === 'GET' || metodo === 'HEAD') {
      const da = Number(q.get('offset')) || 0;
      return json(righe.slice(da, da + Math.min(1000, Number(q.get('limit')) || 1000)), 200, { 'content-range': `*/${righe.length}` });
    }
    if (++finto.scritture > finto.rottoDopo) return json({ message: 'connessione persa' }, 500);
    if (metodo === 'PATCH') righe.forEach(x => Object.assign(x, req.postDataJSON()));
    if (metodo === 'DELETE') {
      const via = new Set(righe);
      finto.carte = finto.carte.filter(x => !via.has(x));
      righe.forEach(x => finto.cestino.push({ id: 'v' + x.id, tabella: 'carte', oggetto_id: x.id, eliminato_il: new Date().toISOString(), riga: x }));
    }
    return r.fulfill({ status: 204, headers: CORS });
  }
  if (/vnd\.pgrst\.object/.test(req.headers().accept || '')) return json({ code: 'PGRST116', message: 'no rows' }, 406);
  return json(url.pathname.includes('/rpc/') ? null : [], 200, { 'content-range': '*/0' });
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  const contesto = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } });
  await contesto.route('**/*', (r) => {
    const url = new URL(r.request().url());
    if (url.hostname.endsWith('supabase.co')) return supabase(r);
    if (url.hostname !== 'prova.local') return r.abort();
    const f = path.join(RADICE, decodeURIComponent(url.pathname));
    if (!f.startsWith(RADICE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: '' });
    return r.fulfill({ contentType: TIPI[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  await contesto.routeWebSocket(/supabase\.co/, (ws) => ws.close());
  const pg = await contesto.newPage();
  const errori = [];
  pg.on('pageerror', (e) => errori.push(String(e.message || e).slice(0, 200)));
  await pg.addInitScript((s) => {
    localStorage.setItem('cardsyncMantieniAccesso', 'si');
    localStorage.setItem('cardsyncBenvenutoVisto', 'true');
    localStorage.setItem('sb-xpfibrzsffurdlypxnrw-auth-token', JSON.stringify(s));
  }, SESSIONE);
  await pg.goto('http://prova.local/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => carteReali.length === 1200, null, { timeout: 20000 });

  // 1. prezzi da aggiornare
  await pg.evaluate(async () => { await caricaAvvisiHome(); caricaAttivitaRecentiHome(); });
  await attesa(500);
  const prezzi = await pg.evaluate(async (io) => {
    const home = _elencoPrezziScaduti.length;
    await prezziRiepilogo();
    const inizio = new Date(); inizio.setHours(0, 0, 0, 0);
    return {
      home, pagina: Number(/(\d+) cart/.exec(document.getElementById('pzStat').textContent)[1]), conFoto: _elencoPrezziScaduti.every(c => 'immagine' in c),
      missione: (await missioniPrezziScadutiTotale(io)).count, aggiornati: (await missioniPrezziAggiornatiPeriodo(io, 'carte', inizio.toISOString(), new Date().toISOString())).error,
      mai: _elencoPrezziScaduti.filter(c => c.ultimoTesto === 'mai controllata').length,
      ultimi: (await CATALOGO_WIDGET.prezzi_recenti.preview()).dati.lista.map(c => c.nome),
    };
  }, IO.id);
  uguale('prezzi da aggiornare: home, pagina Prezzi e missione dicono lo stesso numero', [prezzi.home, prezzi.pagina, prezzi.missione], [DA_AGGIORNARE, DA_AGGIORNARE, DA_AGGIORNARE]);
  uguale('"mai controllata" solo per chi non ha mai avuto un prezzo', [prezzi.mai, prezzi.conFoto], [10, true]);
  controlla('ultimi prezzi: le carte lette da poco, anche a prezzo invariato', prezzi.ultimi.length === 5 && prezzi.ultimi.every(n => Number(n.slice(6)) >= 1160 && Number(n.slice(6)) < 1190), prezzi.ultimi);
  uguale('lo storico dei prezzi non si legge più carta per carta', [finto.storico.filter(Boolean).length, prezzi.aggiornati], [0, null]);

  // 2. selezione di tutta la Collezione
  await pg.evaluate(() => { window._detti = []; window.mostraAvviso = (t) => { _detti.push(t); return Promise.resolve(); }; window.chiediConferma = async () => true; return apriDettaglioWidget('visualizzazione'); });
  const seleziona = async () => {
    await pg.waitForFunction((n) => document.querySelectorAll('.riga-checkbox').length === n, finto.carte.length, { timeout: 20000 });
    return pg.evaluate(() => { toggleSelezionaTutte(true); return _righeSelezionate().length; });
  };
  uguale('"seleziona tutte" ne prende 1.200', await seleziona(), 1200);
  await pg.evaluate(() => _impostaLocationSecondariaSelezionate(_righeSelezionate(), 'Toploader'));
  uguale('contenitore: su tutte', finto.carte.filter(c => c.location_secondaria === 'Toploader').length, 1200);
  await seleziona();
  await pg.evaluate(() => _spostaLocationSelezionateIn(_righeSelezionate(), 'Cassetto'));
  uguale('sposta: tutte nella nuova location', finto.carte.filter(c => c.location === 'Cassetto').length, 1200);
  await pg.evaluate(() => [...document.querySelectorAll('.avviso-azione')].pop().click());
  await pg.waitForFunction(() => carteReali.length === 1200 && !carteReali.some(c => c.location === 'Cassetto'), null, { timeout: 20000 }).catch(() => {});
  uguale('…e "Annulla" le rimette dov’erano', ['Album', 'Scatola'].map(l => finto.carte.filter(c => c.location === l).length), [600, 600]);

  // 3. a metà la connessione cade
  await seleziona();
  finto.scritture = 0; finto.rottoDopo = 4;
  await pg.evaluate(() => _spostaLocationSelezionateIn(_righeSelezionate(), 'Cassetto'));
  finto.rottoDopo = Infinity;
  const detto = await pg.evaluate(() => _detti.splice(0).join(' '));
  controlla('se una richiesta non riesce: quante erano già spostate, e l’elenco si rilegge', /connessione persa/.test(detto) && /400 carte erano già state spostate/.test(detto) && await pg.evaluate(() => carteReali.filter(c => c.location === 'Cassetto').length) === 400, detto);

  // 4. elimina e annulla
  await seleziona();
  await pg.evaluate(() => eliminaSelezionate());
  uguale('elimina: tutte nel cestino', [finto.carte.length, finto.cestino.length, await pg.evaluate(() => _detti.join(' '))], [0, 1200, '']);
  await pg.evaluate(() => [...document.querySelectorAll('.avviso-azione')].pop()?.click());
  await pg.waitForFunction(() => carteReali.length === 1200, null, { timeout: 40000 }).catch(() => {});
  uguale('…e "Annulla" le rimette tutte', [finto.carte.length, finto.cestino.length, await pg.evaluate(() => [...document.querySelectorAll('.avviso-testo')].pop().textContent)], [1200, 0, 'Eliminazione annullata: 1200 rimesse a posto.']);

  uguale('nessun indirizzo troppo lungo', [...new Set(finto.troppoLunghi)], []);
  uguale('nessun errore JavaScript', errori, []);
  await browser.close();
  chiudi();
})().catch((e) => { console.error(e); process.exit(1); });

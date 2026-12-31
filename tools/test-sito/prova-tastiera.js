// Uso con la tastiera (utils/tastiera.js, 31/12/2026): pagine vere in Chromium, Supabase finto, solo tasti veri.
//   - Home, Collezione e finestra della carta si usano con Tab, Invio, barra spaziatrice ed Esc; dopo un ridisegno il
//     cursore resta sulla stessa voce, una finestra lo tiene finché è aperta e poi lo ridà a chi l'ha aperta;
//   - con il mouse non cambia niente: nessuno sposta il cursore;
//   - le voci delle Impostazioni si aprono con Invio quando lo schermo è stretto;
//   - il binder pubblico si guarda, si gira e si chiude senza mouse.
// Che ogni cosa cliccabile sia raggiungibile lo controlla prova-statica.js.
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
const BINDER = '00000000-0000-4000-8000-0000000000b1';
const carte = Array.from({ length: 8 }, (_, i) => ({ id: `0000000${i}-0000-4000-8000-000000000000`, owner_id: IO.id, nome: `Carta ${i}`, codice: `OBF ${i}`, location: 'Album', location_secondaria: null,
  qty: 1, lingua: 'IT', condizione: 'NM', url: null, stato: 'collezione', prezzo: 10 - i, ultimo_controllo: new Date().toISOString(), created_at: new Date().toISOString(), immagine: null, riservato: 0 }));

async function supabase(r) {
  const req = r.request(), url = new URL(req.url()), nome = url.pathname.split('/').pop();
  const json = (corpo, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: { ...CORS, 'content-range': `*/${corpo && corpo.length || 0}` }, body: req.method() === 'HEAD' ? '' : JSON.stringify(corpo) });
  if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
  if (url.pathname === '/auth/v1/user') return json(IO);
  if (nome === 'carte') return json(Number(url.searchParams.get('offset')) ? [] : carte);
  if (nome === 'leggi_binder_pubblico_info') return json([{ nome: 'Prova', tipo: 'location', location_valore: 'Album', layout: '3x3', colore: null, owner_id: IO.id, nickname: 'Uno' }]);
  if (nome === 'leggi_binder_pubblico') return json(carte);
  if (/vnd\.pgrst\.object/.test(req.headers().accept || '')) return json({ code: 'PGRST116', message: 'no rows' }, 406);
  return json(url.pathname.includes('/rpc/') ? null : []);
}

const errori = [];
async function apri(browser, indirizzo, viewport, pronta) {
  const contesto = await browser.newContext({ serviceWorkers: 'block', viewport, reducedMotion: 'reduce' });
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
  pg.on('pageerror', (e) => errori.push(`${indirizzo.split('?')[0]}: ${String(e.message || e).slice(0, 200)}`));
  await pg.addInitScript((s) => {
    localStorage.setItem('cardsyncMantieniAccesso', 'si');
    localStorage.setItem('cardsyncBenvenutoVisto', 'true');
    if (s) localStorage.setItem('sb-xpfibrzsffurdlypxnrw-auth-token', JSON.stringify(s));
  }, indirizzo.startsWith('index') ? SESSIONE : null);
  await pg.goto('http://prova.local/' + indirizzo, { waitUntil: 'load' });
  await pg.waitForFunction(pronta, null, { timeout: 20000 });

  // Il cursore è qui dentro?
  const su = (selettore) => pg.evaluate(s => !!document.activeElement.closest(s), selettore);
  return {
    pg, su,
    chiudi: () => contesto.close(),
    // Preme Tab finché ci arriva, come farebbe una persona.
    async finoA(selettore, tasto = 'Tab', massimo = 90) {
      for (let i = 0; i < massimo; i++) {
        await pg.keyboard.press(tasto);
        if (await pg.evaluate(s => document.activeElement.matches(s), selettore)) return true;
      }
      return false;
    },
    // Aspetta che il cursore sia dove deve stare.
    arriva: (selettore) => pg.waitForFunction(s => document.activeElement && !!document.activeElement.closest(s), selettore, { timeout: 5000 }).then(() => true, () => false),
    finestra: () => pg.evaluate(() => [...document.querySelectorAll('.modal-overlay, #immagineModal')].filter(e => e.getClientRects().length).map(e => e.id)),
  };
}

const centro = (pg, selettore) => pg.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, selettore);

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });

  // ── app, schermo da PC
  let p = await apri(browser, 'index.html', { width: 1280, height: 800 }, () => typeof carteReali !== 'undefined' && carteReali.length === 8 && !!document.querySelector('.widget-tile[role="link"]'));
  let { pg } = p;
  const TESSERA = await pg.evaluate(() => `[data-widget-id="${_layoutWidget.find(x => x.id === 'visualizzazione').instanceId}"]`);
  controlla('Home: Tab arriva sulla tessera della Collezione', await p.finoA(TESSERA));
  await pg.keyboard.press('Enter');
  controlla('…Invio la apre e il cursore va nella pagina', await p.arriva('#visualizzazione.active'));
  const dietro = [];
  for (let i = 0; i < 40; i++) { await pg.keyboard.press('Tab'); if (await p.su('#phonePagineWrap')) dietro.push(i); }
  uguale('…e non finisce sulle tessere rimaste dietro', dietro, []);

  await pg.evaluate(() => document.querySelector('#visualizzazione').focus());
  controlla('Collezione: Tab arriva sull’intestazione di una colonna', await p.finoA('.coll-tabella th[onclick*="nome"] [role="button"]'));
  const primaCarta = () => pg.evaluate(() => document.querySelector('.coll-tabella tbody .coll-nome').textContent);
  await pg.keyboard.press(' ');
  await pg.waitForTimeout(300);
  uguale('…la barra spaziatrice ordina, lo dice e il cursore resta lì', [await primaCarta(), await p.su('.coll-tabella th[aria-sort] [role="button"]')], ['Carta 0', true]);
  await p.finoA('.coll-tabella tbody tr:nth-child(3) .coll-nome');
  await pg.keyboard.press('Enter');
  await pg.waitForFunction(() => document.querySelector('.coll-tabella tr.sel'));
  await pg.waitForTimeout(200);
  uguale('…Invio su una riga la sceglie, e dopo il ridisegno il cursore è ancora su quella', await pg.evaluate(() => [document.querySelector('.coll-tabella tr.sel .coll-nome').textContent, document.activeElement.closest('tr')?.className]), ['Carta 2', 'sel']);

  controlla('Scheda: Tab arriva sul campo Lingua', await p.finoA('.coll-campo[onclick^="modificaLingua"]'));
  await pg.keyboard.press('Enter');
  controlla('…Invio apre l’elenco al posto del valore', await p.arriva('.coll-campo[onclick^="modificaLingua"] select[aria-label="Lingua"]'));
  await pg.keyboard.press('Escape');
  await pg.keyboard.press('Shift+Tab');

  // ── una finestra
  await pg.evaluate(() => document.querySelector('.coll-tabella tr.sel .coll-nome').focus());
  await p.finoA('.coll-dett-img');
  await pg.keyboard.press('Enter');
  uguale('Finestra della carta: si apre e prende il cursore', [await p.arriva('#immagineModal'), await p.finestra()], [true, ['immagineModal']]);
  const fuori = [];
  for (let i = 0; i < 25; i++) { await pg.keyboard.press(i < 12 ? 'Tab' : 'Shift+Tab'); if (!await p.su('#immagineModal')) fuori.push(i); }
  uguale('…Tab e Maiusc+Tab girano dentro', fuori, []);
  await p.finoA('#flipCardInner');
  const girata = () => pg.evaluate(() => document.getElementById('flipCardInner').classList.contains('flipped'));
  const prima = await girata();
  await pg.keyboard.press('Enter');
  controlla('…Invio gira la carta', await girata() !== prima);
  await pg.keyboard.press('Escape');
  uguale('…Esc la chiude e il cursore torna a chi l’ha aperta', [await p.arriva('.coll-dett-img'), await p.finestra()], [true, []]);

  // ── una finestra con dei campi: Esc non butta via quello che stai scrivendo
  await p.finoA('.coll-azioni [onclick*="apriModificaCarta"]');
  await pg.keyboard.press('Enter');
  await p.arriva('#editCardModal');
  await p.finoA('#editNome', 'Tab', 10);
  await pg.keyboard.type('Altro nome');
  await pg.keyboard.press('Escape');
  await pg.waitForTimeout(150);
  uguale('Finestra Modifica: Esc mentre scrivi non la chiude', [await p.finestra(), await pg.evaluate(() => document.getElementById('editNome').value)], [['editCardModal'], 'Altro nome']);
  await pg.keyboard.press('Shift+Tab');
  await pg.keyboard.press('Escape');
  uguale('…fuori dal campo sì, e il cursore torna su Modifica', [await p.arriva('.coll-azioni [onclick*="apriModificaCarta"]'), await p.finestra()], [true, []]);

  // ── con il mouse non si sposta niente
  await pg.mouse.click(...await centro(pg, '.coll-tabella tbody tr:nth-child(5) .coll-nome'));
  await pg.waitForTimeout(300);
  const dopoRiga = await pg.evaluate(() => document.querySelector('.coll-tabella tr.sel .coll-nome').textContent);
  await pg.mouse.click(...await centro(pg, '.coll-dett-img'));
  await pg.waitForTimeout(300);
  uguale('Mouse: la riga si sceglie, la finestra si apre e il cursore resta dov’era', [dopoRiga, await p.finestra(), await p.su('#immagineModal')], ['Carta 4', ['immagineModal'], false]);
  await pg.mouse.click(5, 5);
  await pg.waitForTimeout(300);
  uguale('…e si chiude cliccando fuori', await p.finestra(), []);

  // ── ritorno alla Home
  await pg.evaluate(() => document.getElementById('btnFisicoTelefono').focus());
  await pg.keyboard.press('Enter');
  controlla('Tornando alla Home il cursore è sulla tessera da cui si era partiti', await p.arriva(TESSERA));
  await p.chiudi();

  // ── Impostazioni su uno schermo stretto: le voci si aprono sul posto
  p = await apri(browser, 'index.html', { width: 390, height: 844 }, () => typeof carteReali !== 'undefined' && carteReali.length === 8 && !!document.querySelector('.widget-tile[role="link"]'));
  pg = p.pg;
  await pg.evaluate(() => apriDettaglioWidget('impostazioni', null));
  await pg.waitForTimeout(300);
  controlla('Impostazioni: Tab arriva su una voce che si apre', await p.finoA('.imp-voce.espandibile[aria-expanded="false"]'));
  await pg.keyboard.press('Enter');
  uguale('…Invio la apre e lo dice', await pg.evaluate(() => [document.activeElement.getAttribute('aria-expanded'), document.activeElement.nextElementSibling.getClientRects().length > 0]), ['true', true]);
  await p.chiudi();

  // ── binder pubblico
  p = await apri(browser, 'binder-pubblico.html?binder=' + BINDER, { width: 1280, height: 800 }, () => typeof carte !== 'undefined' && carte.length === 8 && !!document.querySelector('.binder-slot-filled'));
  pg = p.pg;
  controlla('Binder pubblico: Tab arriva su una carta', await p.finoA('.binder-slot-filled'));
  const carta = await pg.evaluate(() => document.activeElement.getAttribute('onclick'));
  await pg.keyboard.press('Enter');
  uguale('…Invio la apre e la finestra prende il cursore', [await p.arriva('#immagineModal'), await p.finestra()], [true, ['immagineModal']]);
  await pg.keyboard.press('Escape');
  controlla('…Esc la chiude e il cursore torna sulla carta', await p.arriva(`[onclick="${carta.replace(/"/g, '\\"')}"]`) && (await p.finestra()).length === 0);
  await p.chiudi();

  uguale('nessun errore JavaScript', errori, []);
  await browser.close();
  chiudi();
})().catch((e) => { console.error(e); process.exit(1); });

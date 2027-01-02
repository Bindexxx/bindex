// Bustina sul telefono (31/12/2026): le scritte si leggono e la busta si apre fino in fondo.
// index.html vero in Chromium, Supabase finto, dito vero (tocchi, non mouse) sul telefono.
// Su un telefono dritto (360×640 e 320×568), su uno girato (844×390) e sul PC (1366×800):
//   - in ogni schermata (attesa, pokéball, filmato, busta, carte, riepilogo) nessuna scritta sotto i 12 pixel
//     veri (10 per quelle di contorno col telefono girato) e niente fuori dallo schermo;
//   - sul telefono dritto il dialogo sta sotto la scena e non la copre, e sulle carte «DOPPIONE» non copre il nome;
//   - la busta si taglia col dito e le carte si sollevano, anche girando il telefono a busta chiusa;
//   - nel riepilogo si legge anche la colonna Esito («Nuova!», «+5 Polvere»), PC compreso;
//   - sul PC lo schermo resta largo e le scritte restano della misura di prima.
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { RADICE } = require('./lib/pagine');
const { controlla, chiudi } = require('./lib/verifica');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const TIPI = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.ico': 'image/x-icon' };
const IO = '11111111-1111-4111-8111-111111111111';
const UTENTE = { id: IO, email: 'io@test.local', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const SCADE = Math.floor(Date.now() / 1000) + 86400;
const SESSIONE = { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: IO, exp: SCADE, aal: 'aal1', role: 'authenticated' })}.x`, token_type: 'bearer', expires_in: 86400, expires_at: SCADE, refresh_token: 'rt', user: UTENTE };

const CARTE = [
  { nome: 'Charizard ex', rarita: 'leggendarie', nome_file: 'charizard', doppione: false, polvere: 0 },
  { nome: 'Mewtwo VSTAR oscuro', rarita: 'ultra rare', nome_file: 'mewtwo', doppione: true, polvere: 50 },
  { nome: 'Bulbasaur', rarita: 'comuni', nome_file: 'bulbasaur', doppione: true, polvere: 5 },
  { nome: 'Team Rocket Raticate', rarita: 'non comuni', nome_file: 'raticate', doppione: false, polvere: 0 },
];
const DESCRIZIONE = 'Questo Pokémon sputa fiamme così calde da fondere le rocce. Ha causato incendi nei boschi senza volerlo.';
const FILMATO = { background: '', music: '', actors: [], duration: 0.2, events: [{ id: 1, type: 'dialogue', speaker: 'Professor Oak', start: 0, duration: 0.1,
  text: 'Ciao [nome]! Oggi il sentiero per Smeraldopoli è chiuso: uno Snorlax dorme in mezzo alla strada e nessuno riesce a svegliarlo. Prova con il Pokéflauto!' }] };

const SCHERMI = {
  'telefono 360×640': { viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true, dritto: true, minimo: 12 },
  'telefono 320×568': { viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true, dritto: true, minimo: 12 },
  'telefono girato': { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, dritto: false, minimo: 10 },
  PC: { viewport: { width: 1366, height: 800 }, dritto: false, minimo: 12 },
};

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

const H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
function supabaseFinto(stato) {
  return (route) => {
    const req = route.request(), p = new URL(req.url()).pathname;
    const manda = (corpo, status = 200, extra = {}) => route.fulfill({ status, contentType: 'application/json', headers: { ...H, ...extra }, body: req.method() === 'HEAD' ? '' : JSON.stringify(corpo) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: H });
    if (p === '/auth/v1/user') return manda(UTENTE);
    if (p.endsWith('/rpc/bustine_stato')) return manda({ giornaliera_disponibile: stato.pronta, saldo_guadagnate: 0, aperte_totali: 1284, aperte_giornaliere: 365, aperte_guadagnate: 919 });
    if (p.endsWith('/rpc/polvere_saldo')) return manda(stato.saldo);
    if (p.endsWith('/rpc/apri_bustina')) { stato.saldo += 55; return manda({ carte: CARTE, mesi_completati: 3, cutscene_giorno: 30, polvere_totale: 55 }); }
    if (/countdown_quotes/.test(p)) return manda(['Il Professor Oak è uscito a catturare qualche Pikachu e non è ancora tornato.']);
    if (/loading_quotes/.test(p)) return manda(['La Joy locale sta ancora controllando lo scorsoio della porta automatica.']);
    if (/\/object\/list\//.test(p)) return manda([{ name: 'mese1' }]);
    if (/giorno30\.json/.test(p)) return manda(FILMATO);
    if (/bustina-testi/.test(p)) return route.fulfill({ status: 200, contentType: 'text/plain; charset=utf-8', headers: H, body: DESCRIZIONE });
    if (/\/storage\//.test(p)) return manda({}, 404);
    if (/vnd\.pgrst\.object/.test(req.headers().accept || '')) return manda({ code: 'PGRST116', message: 'no rows' }, 406);
    return manda(p.includes('/rpc/') ? null : [], 200, { 'content-range': '*/0' });
  };
}

// Scritte che si vedono: quelle più piccole del minimo e quelle che escono dallo schermo della bustina.
const GUARDA = (minimo) => {
  const pagina = document.getElementById('bustinaCutsceneOverlay');
  const s = document.getElementById('bustinaScreenWrapper').getBoundingClientRect();
  const intera = pagina.getBoundingClientRect();
  const piccole = [], fuori = [];
  let quante = 0;
  const giro = document.createTreeWalker(pagina, NodeFilter.SHOW_TEXT);
  for (let n; (n = giro.nextNode());) {
    const e = n.parentElement;
    if (!n.nodeValue.trim() || e.closest('.bs-card-swipata')) continue;
    const zona = document.createRange();
    zona.selectNodeContents(n);
    const r = zona.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    quante++;
    const testo = n.nodeValue.trim().slice(0, 30);
    const px = parseFloat(getComputedStyle(e).fontSize) * _bustinaScale;
    if (px < minimo - 0.05) piccole.push(`${testo} (${px.toFixed(1)})`);
    if (r.left < s.left - 1 || r.right > s.right + 1 || r.top < s.top - 1 || r.bottom > s.bottom + 1) fuori.push(testo);
    const riquadro = e.closest('.bs-dialogue-box, .bs-title-container, .bs-card-description-box, #bustinaSummaryScreen, .bs-booster-top, .bs-countdown-stats, .bs-stat-box');
    if (riquadro) {
      const q = riquadro.getBoundingClientRect();
      if (r.left < q.left - 1 || r.right > q.right + 1 || r.top < q.top - 1 || r.bottom > q.bottom + 1) fuori.push(testo + ' [riquadro]');
    }
  }
  if (s.left < intera.left - 1 || s.right > intera.right + 1 || s.top < intera.top - 1 || s.bottom > intera.bottom + 1) fuori.push('lo schermo della bustina');
  return { quante, piccole, fuori };
};
const RETT = (sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, giu: r.bottom, destra: r.right }; };

// Le quattro prove girano insieme: ognuna raccoglie i suoi esiti e si stampano alla fine, in ordine.
async function prova(browser, base, nome, { dritto, minimo, ...schermo }, esiti) {
  const ok = (cosa, bene, dettaglio) => esiti.push([`${nome}: ${cosa}`, bene, dettaglio]);
  const ctx = await browser.newContext({ ...schermo, serviceWorkers: 'block' });
  const stato = { pronta: false, saldo: 1200 };
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => (/\.supabase\.co\//.test(r.request().url()) ? supabaseFinto(stato)(r) : r.abort()));
  await ctx.routeWebSocket(/supabase\.co/, (ws) => ws.close());
  const pg = await ctx.newPage();
  const errori = [];
  pg.on('pageerror', (e) => errori.push(String(e.message || e).slice(0, 200)));
  await pg.addInitScript((sessione) => {
    localStorage.setItem('cardsyncMantieniAccesso', 'si');
    localStorage.setItem('cardsyncBenvenutoVisto', 'true');
    localStorage.setItem('sb-xpfibrzsffurdlypxnrw-auth-token', JSON.stringify(sessione));
  }, SESSIONE);
  await pg.goto(`${base}/index.html`, { waitUntil: 'load' });
  await pg.waitForFunction(() => document.querySelectorAll('.widget-tile').length > 0 && document.getElementById('phoneScreen'), null, { timeout: 15000 });
  await pg.waitForTimeout(1500);

  const cdp = schermo.hasTouch ? await ctx.newCDPSession(pg) : null;
  const trascina = async (da, a, aMeta = async () => {}) => {       // dito sul telefono, mouse sul PC
    const punti = Array.from({ length: 9 }, (_, i) => ({ x: da.x + (a.x - da.x) * i / 8, y: da.y + (a.y - da.y) * i / 8 }));
    const tocco = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
    if (cdp) await tocco('touchStart', da); else { await pg.mouse.move(da.x, da.y); await pg.mouse.down(); }
    for (const [i, p] of punti.entries()) {
      if (i) await (cdp ? tocco('touchMove', p) : pg.mouse.move(p.x, p.y));
      if (i === 4) await aMeta();
    }
    await (cdp ? tocco('touchEnd') : pg.mouse.up());
  };
  const siVede = (id) => pg.waitForFunction((i) => document.getElementById(i).getClientRects().length > 0, id, { timeout: 4000 }).then(() => true, () => false);
  // A metà di un taglio: la tela è grande come la busta di adesso e il fulmine c'è.
  const fulmine = async (quando) => {
    const [tela, disegnati] = await pg.evaluate(() => {
      const c = document.getElementById('bustinaLaserCanvas'), b = document.getElementById('bustinaBoosterPack');
      return [[c.width, c.height, b.offsetWidth, b.offsetHeight], c.getContext('2d').getImageData(0, 0, c.width, c.height).data.filter((v, i) => i % 4 === 3 && v > 200).length];
    });
    ok(`${quando}, il fulmine si disegna su tutta la busta`, tela[0] > 0 && tela[0] === tela[2] && tela[1] === tela[3] && disegnati > 40, [tela, disegnati]);
  };
  const guarda = async (schermata) => {
    const v = await pg.evaluate(GUARDA, minimo);
    ok(`${schermata}, scritte leggibili`, v.quante > 0 && v.piccole.length === 0, v.piccole.length ? v.piccole : 'nessuna scritta');
    ok(`${schermata}, niente fuori`, v.fuori.length === 0, v.fuori);
    if (process.env.SCATTI) await pg.screenshot({ path: path.join(process.env.SCATTI, `bustina-${nome.replace(/\W+/g, '-')}-${schermata}.png`) });
  };
  const apri = () => pg.evaluate(() => apriDettaglioWidget('bustina', null));
  const schermata = (id) => pg.waitForSelector(`#bustinaCutsceneOverlay.aperto #${id}.attiva`, { timeout: 12000 });

  await apri();
  await schermata('bustinaCountdownScreen');
  await pg.waitForFunction(() => document.getElementById('bustinaCountdownFrase').innerText.length > 3 && /\d\d:\d\d:\d\d/.test(document.getElementById('bustinaCountdownTimer').innerText));
  await pg.waitForTimeout(400);
  await guarda('attesa');
  const largo = await pg.evaluate(() => { const w = document.getElementById('bustinaScreenWrapper'); return [w.offsetWidth, w.offsetHeight]; });
  ok(dritto ? 'lo schermo è alto' : 'lo schermo resta largo', String(largo) === (dritto ? '480,640' : '480,270'), largo);
  if (nome === 'PC') {
    const misure = await pg.evaluate(() => ['.bs-countdown-frase', '.bs-countdown-sotto', '.bs-countdown-stats b', '.bs-dialogue-text', '.bs-istruzione'].map((s) => { const e = document.querySelector(s); return e ? parseFloat(getComputedStyle(e).fontSize) : null; }));
    ok('scritte della misura di prima', String(misure) === '8,6.4,10.4,7.2,6.4', misure);
  }

  await pg.evaluate(() => chiudiDettaglioWidget());
  await pg.waitForTimeout(500);
  stato.pronta = true;
  await apri();
  await schermata('bustinaLoaderScreen');
  await pg.waitForFunction(() => document.getElementById('bustinaPreloadText').innerText.length > 3);
  await guarda('pokéball');

  const palla = await pg.evaluate(RETT, '#bustinaPokeballWrap');
  await (cdp ? pg.touchscreen.tap(palla.x + palla.w / 2, palla.y + palla.h / 2) : pg.mouse.click(palla.x + palla.w / 2, palla.y + palla.h / 2));
  await schermata('bustinaCutsceneScreen');
  await pg.waitForFunction(() => document.getElementById('bustinaDialogueBox').style.display === 'block');
  await guarda('filmato');
  const scena = await pg.evaluate(RETT, '#bustinaCutsceneBg'), dialogo = await pg.evaluate(RETT, '#bustinaDialogueBox');
  if (dritto) ok('il dialogo sta sotto la scena', dialogo.y >= scena.giu, { scena, dialogo });

  await pg.evaluate(() => document.getElementById('bustinaCutsceneScreen').click());
  await schermata('bustinaPackScreen');
  await pg.waitForTimeout(150);
  await guarda('busta');
  if (dritto) {                                       // telefono girato e raddrizzato a busta chiusa
    await pg.setViewportSize({ width: schermo.viewport.height, height: schermo.viewport.width });
    await pg.waitForFunction(() => document.getElementById('bustinaBoosterPack').offsetWidth === 130);
    const girata = await pg.evaluate(RETT, '#bustinaBoosterPack');
    await trascina({ x: girata.x + 5, y: girata.y + 30 }, { x: girata.x + girata.w / 2, y: girata.y + 30 }, () => fulmine('girato'));
    ok('mezzo taglio non apre la busta', await pg.evaluate(() => !document.querySelector('.bs-booster-pack.sliced-open')));
    await pg.setViewportSize(schermo.viewport);
    await pg.waitForFunction(() => document.getElementById('bustinaBoosterPack').offsetWidth === 234);
  }
  const busta = await pg.evaluate(RETT, '#bustinaBoosterPack');
  await trascina({ x: busta.x + 3, y: busta.y + busta.h / 2 }, { x: busta.destra - 3, y: busta.y + busta.h / 2 }, () => fulmine('busta'));
  ok('la busta si taglia', await siVede('bustinaCardsArea'));
  await pg.waitForFunction(() => [...document.querySelectorAll('.bs-card-description-text')].every(e => /sputa fiamme/.test(e.innerText)));
  await guarda('carte');
  const coperti = await pg.evaluate(() => [...document.querySelectorAll('.bs-duplicate-tag')].filter((t) => {
    const a = t.getBoundingClientRect(), z = document.createRange();
    z.selectNodeContents(t.closest('.bs-pokemon-card').querySelector('.bs-title-container span'));
    const b = z.getBoundingClientRect();
    return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  }).length);
  ok('«DOPPIONE» non copre il nome', coperti === 0, coperti);

  const sollevate = () => pg.evaluate(() => document.querySelectorAll('.bs-card-swipata').length);
  for (let i = 0; i < 4; i++) {
    const carta = await pg.evaluate(RETT, '.bs-card-wrapper:not(.bs-card-swipata)');
    if (!carta) break;
    const x = carta.x + carta.w / 2, y = carta.y + carta.h * 0.7;
    if (i === 0) {
      await trascina({ x, y }, { x, y: y - 60 });
      await pg.waitForFunction(() => getComputedStyle(document.querySelector('.bs-card-wrapper')).transform === 'none', null, { timeout: 4000 }).catch(() => {});
      ok('sollevata poco, la carta torna al suo posto', String([await sollevate(), ...Object.values(await pg.evaluate(RETT, '.bs-card-wrapper'))]) === String([0, ...Object.values(carta)]));
    }
    await trascina({ x, y }, { x, y: y - 130 });
    await pg.waitForTimeout(120);
  }
  ok('le 4 carte si sollevano', await siVede('bustinaSummaryScreen'));
  await guarda('riepilogo');
  const colori = await pg.evaluate(() => [...document.querySelectorAll('#bustinaSummaryBody tr')].map(r => getComputedStyle(r.cells[2]).color));
  ok('riepilogo, nuove in verde e doppioni in rosso', colori[0] === 'rgb(29, 107, 64)' && colori[1] === 'rgb(139, 0, 0)' && colori[2] === colori[1] && colori[3] === colori[0], colori);
  const esito = await pg.evaluate(() => [...document.querySelectorAll('#bustinaSummaryBody tr')].map(r => r.cells[2].innerText).join(' · '));
  ok('riepilogo, l\'esito di ogni carta', esito === 'Nuova! · +50 Polvere · +5 Polvere · Nuova!', esito);
  const saldo = await pg.evaluate(() => document.querySelector('[data-csb="currency"]').getAttribute('aria-label'));
  ok('la polvere dei doppioni si vede subito nella barra in alto', saldo === 'Polvere: 1255', saldo);
  ok('nessun errore nella pagina', errori.length === 0, errori);
  await ctx.close();
}

(async () => {
  const s = await server();
  const base = `http://127.0.0.1:${s.address().port}`;
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] } : {});
  const tutti = await Promise.all(Object.entries(SCHERMI).map(async ([nome, schermo]) => {
    const esiti = [];
    await prova(browser, base, nome, schermo, esiti).catch((e) => esiti.push([`${nome}: la prova arriva in fondo`, false, String(e.message || e).split('\n')[0]]));
    return esiti;
  }));
  tutti.flat().forEach((e) => controlla(...e));
  await browser.close();
  s.close();
  chiudi();
})();

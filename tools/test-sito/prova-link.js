// Link delle pagine pubbliche (31/12/2026): l'identificativo nell'indirizzo si controlla prima di usarlo e un
// messaggio d'errore si vede sempre come testo. binder-pubblico.html, scaffali-pubblico.html e wishlist.html veri
// in Chromium con Supabase finto. In più le foto reali (sql/206): si aprono anche con un apostrofo nel percorso,
// il codice delle richieste degli ospiti (sql/216): lungo, e si può scrivere come capita, e il link allo Scambio di una
// persona: apre il suo binder e la visita si segna a nome di chi guarda, se è entrato nel sito (sql/218).
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { RADICE } = require('./lib/pagine');
const { controlla, uguale, chiudi } = require('./lib/verifica');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const TIPI = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const BUONO = '00000000-0000-0000-0000-0000000000B1';
const TESTO = 'finto <b id="intruso">grassetto</b>';
const INFO = [{ nome: 'Prova', tipo: 'extra', layout: '3x3', owner_id: BUONO }];
const PAGINE = [['wishlist.html', 'u'], ['binder-pubblico.html', 'binder'], ['scaffali-pubblico.html', 'scaffale']];

const CARTA = { id: BUONO, nome: 'Pikachu', codice: 'BS 58', lingua: 'IT', condizione: 'NM', qty: 1, prezzo: 5, prezzo_obiettivo: null, url: null, immagine: null, riservato: 0 };
const FOTO = { carta_id: BUONO, tipo: 'fronte', etichetta: null, storage_path: `${BUONO}/l'altra foto.jpg`, creato_il: '2026-12-31T10:00:00Z' };

// risposte = { funzione: righe } per le funzioni che devono riuscire; le altre rispondono con un errore.
async function pagina(browser, indirizzo, risposte, sessione) {
  const contesto = await browser.newContext({ serviceWorkers: 'block' });
  const chiamate = [], errori = [], dettagli = {};
  if (sessione) await contesto.addInitScript((x) => localStorage.setItem('sb-xpfibrzsffurdlypxnrw-auth-token', JSON.stringify(x)), sessione);
  await contesto.route('**/*', (r) => {
    const url = new URL(r.request().url());
    if (url.hostname.endsWith('supabase.co')) {
      const f = url.pathname.split('/').pop();
      const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers: h, body: '' });
      chiamate.push(f);
      dettagli[f] = { corpo: r.request().postDataJSON(), accesso: r.request().headers().authorization };
      if (f in risposte) return r.fulfill({ contentType: 'application/json', headers: h, body: JSON.stringify(risposte[f]) });
      // Un errore del DB ripete quello che ha ricevuto: qui dentro c'è dell'HTML.
      return r.fulfill({ status: 400, contentType: 'application/json', headers: h, body: JSON.stringify({ code: '22P02', message: TESTO }) });
    }
    if (url.hostname !== 'prova.local') return r.abort();
    const f = path.join(RADICE, decodeURIComponent(url.pathname));
    if (!f.startsWith(RADICE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: '' });
    return r.fulfill({ contentType: TIPI[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  const pg = await contesto.newPage();
  pg.on('pageerror', (e) => errori.push(String(e.message || e).slice(0, 200)));
  await pg.goto('http://prova.local/' + indirizzo);
  return { pg, contesto, chiamate, errori, dettagli };
}

async function apri(browser, nome, parametro, valore) {
  const { pg, contesto, chiamate, errori } = await pagina(browser, `${nome}?${parametro}=${encodeURIComponent(valore)}`, { leggi_binder_pubblico_info: INFO, leggi_scaffale_pubblico_info: INFO });
  await pg.waitForFunction(() => document.querySelector('#listaContainer .stato-errore'), null, { timeout: 10000 }).catch(() => {});
  const esito = await pg.evaluate(async () => {
    if (typeof caricaCatalogoSealed === 'function') await caricaCatalogoSealed();
    const sealed = document.getElementById('listaContainerSealed');
    return { testo: document.getElementById('listaContainer').textContent.trim(), sealed: sealed ? sealed.textContent.trim() : null, intruso: !!document.getElementById('intruso') };
  });
  await contesto.close();
  return { ...esito, chiamate, errori };
}

async function provaFoto(browser) {
  const { pg, contesto, errori } = await pagina(browser, 'binder-pubblico.html?binder=' + BUONO, { leggi_binder_pubblico_info: INFO, leggi_binder_pubblico: [CARTA], leggi_foto_carte: [FOTO] });
  await pg.waitForFunction(() => typeof carte !== 'undefined' && carte.length === 1, null, { timeout: 10000 });
  await pg.evaluate(() => apriFlipCard(carte[0].id));
  await pg.locator('.fr-mini').first().waitFor({ state: 'attached', timeout: 10000 });
  const aperta = await pg.evaluate(() => { document.querySelector('.fr-mini').click(); const i = document.querySelector('#frVisore img'); return i && decodeURIComponent(i.src); });
  await contesto.close();
  controlla('foto reale con un apostrofo nel percorso: si apre la foto giusta', !!aperta && aperta.endsWith('/foto-carte/' + FOTO.storage_path), aperta);
  uguale('foto reale: nessun errore JavaScript', errori, []);
}

// Un ospite chiede una carta, riceve il codice e poi controlla la richiesta scrivendolo in modi diversi.
async function provaOspite(browser) {
  const RIGA = [{ nome: 'Pikachu', immagine: null, quantita: 1, prezzo: 5, stato_riga: 'in_attesa', motivo_chiusura: null, creato_il: '2026-12-31T10:00:00Z', proprietario_nickname: 'Uno' }];
  const { pg, contesto, chiamate, errori } = await pagina(browser, 'binder-pubblico.html?binder=' + BUONO, {
    leggi_binder_pubblico_info: [{ ...INFO[0], tipo: 'scambio' }], leggi_binder_pubblico: [CARTA], leggi_foto_carte: [],
    invia_richiesta_ospite: 'RQ-7F3K-9QXT', leggi_richiesta_ospite: RIGA });
  await pg.setViewportSize({ width: 320, height: 640 });
  await pg.waitForFunction(() => typeof carte !== 'undefined' && carte.length === 1, null, { timeout: 10000 });
  await pg.evaluate((id) => { selezioni[carte[0].id] = 1; apriSceltaRichiesta(id); _ospiteApriModulo(); }, BUONO);
  await pg.fill('#ogNome', 'Ada');
  await pg.click('.og-chip[data-tipo="persona"]');
  await pg.check('#ogConsenso');
  await pg.click('#ogInvia');
  await pg.locator('.og-codice').waitFor({ timeout: 10000 });
  const inviata = await pg.evaluate(() => {
    const b = document.querySelector('.og-codice');
    const r = document.createRange(); r.selectNodeContents(b.firstChild);
    return { testo: b.textContent.trim(), righe: r.getClientRects().length, esce: b.scrollWidth > b.clientWidth };
  });
  if (process.env.SCATTI) await pg.screenshot({ path: path.join(process.env.SCATTI, 'ospite-codice.png') });
  const scritti = [];
  await pg.evaluate(() => { const vera = pubblicoLeggiRichiestaOspite; window.__chiesti = []; pubblicoLeggiRichiestaOspite = (c) => { window.__chiesti.push(c); return vera(c); }; });
  for (const t of ['RQ-7F3K-9QXT', 'rq-7f3k-9qxt', '7f3k 9qxt', 'rq7f3k9qxt', 'RQ-7F3K', '7f3k']) {
    await pg.evaluate(() => { chiudiFoglioOspite(); apriControlloRichiestaOspite(); });
    const proposto = await pg.inputValue('#ogCodice');
    await pg.fill('#ogCodice', '');
    await pg.locator('#ogCodice').pressSequentially(t);
    await pg.click('#ogControllaBtn');
    await pg.locator('.og-stato-riga').waitFor({ timeout: 10000 });
    scritti.push([t, proposto, await pg.evaluate(() => _ospiteUltimoCodice())]);
  }
  const chiesti = await pg.evaluate(() => window.__chiesti);
  if (process.env.SCATTI) await pg.screenshot({ path: path.join(process.env.SCATTI, 'ospite-controllo.png') });
  await contesto.close();
  uguale('ospite: dopo l\'invio vede il codice intero, su una riga anche su un telefono piccolo', inviata, { testo: 'RQ-7F3K-9QXT', righe: 1, esce: false });
  uguale('ospite: il campo accetta tutto il codice, comunque sia scritto', chiesti.map(x => x.replace(/[^A-Z0-9]/gi, '').toUpperCase().replace(/^RQ/, '')), ['7F3K9QXT', '7F3K9QXT', '7F3K9QXT', '7F3K9QXT', '7F3K', '7F3K']);
  uguale('ospite: la volta dopo ritrova il codice scritto per bene', scritti.map(x => x[2]), ['RQ-7F3K-9QXT', 'RQ-7F3K-9QXT', 'RQ-7F3K-9QXT', 'RQ-7F3K-9QXT', 'RQ-7F3K', 'RQ-7F3K']);
  controlla('ospite: la richiesta è partita una volta sola', chiamate.filter(x => x === 'invia_richiesta_ospite').length === 1, chiamate);
  uguale('ospite: nessun errore JavaScript', errori, []);
}

// Il link "Il suo Scambio" di Match trovati
async function provaVisita(browser) {
  const ALTRO = '00000000-0000-0000-0000-0000000000a7', ora = Math.floor(Date.now() / 1000);
  const visita = async (sessione, rinnovo) => {
    const { pg, contesto, errori, dettagli } = await pagina(browser, 'binder-pubblico.html?scambio=' + ALTRO, { ...rinnovo,
      leggi_binder_id_owner: BUONO, leggi_binder_pubblico_info: [{ ...INFO[0], tipo: 'scambio' }], leggi_binder_pubblico: [CARTA], leggi_foto_carte: [], registra_apertura_binder_pubblico: null }, sessione);
    await pg.waitForFunction(() => typeof carte !== 'undefined' && carte.length === 1, null, { timeout: 10000 });
    for (let i = 0; i < 50 && !dettagli.registra_apertura_binder_pubblico; i++) await pg.waitForTimeout(100);
    const salvata = await pg.evaluate(() => JSON.parse(localStorage.getItem('sb-xpfibrzsffurdlypxnrw-auth-token'))?.access_token);
    await contesto.close();
    const { registra_apertura_binder_pubblico: segnata, leggi_binder_pubblico: lettura, leggi_binder_id_owner: cercato } = dettagli;
    return { cercato: cercato.corpo, segnata: segnata.corpo, chi: segnata.accesso === lettura.accesso ? 'ospite' : segnata.accesso, salvata, errori };
  };
  // l'accesso dura un'ora: chi apre il link il giorno dopo ce l'ha scaduto, e si rinnova
  const vecchia = { access_token: 'il-mio', refresh_token: 'rt', expires_at: ora - 5, user: { id: BUONO } };
  const [entrato, scaduto, chiuso, ospite] = await Promise.all([visita({ access_token: 'il-mio', expires_at: ora + 900 }),
    visita(vecchia, { token: { ...vecchia, access_token: 'il-nuovo', token_type: 'bearer', expires_in: 3600, expires_at: ora + 3600 } }), visita(vecchia), visita()]);
  uguale('link allo Scambio di una persona: apre il suo binder', [ospite.cercato, ospite.segnata], [{ p_owner_id: ALTRO, p_tipo: 'scambio', p_location_valore: null }, { p_binder_id: BUONO }]);
  uguale('visita: a nome di chi è entrato, altrimenti come ospite', [entrato.chi, chiuso.chi, ospite.chi], ['Bearer il-mio', 'ospite', 'ospite']);
  uguale('visita: un accesso scaduto si rinnova e resta salvato per il sito', [scaduto.chi, scaduto.salvata], ['Bearer il-nuovo', 'il-nuovo']);
  uguale('visita: nessun errore JavaScript', [...entrato.errori, ...scaduto.errori, ...chiuso.errori, ...ospite.errori], []);
}

(async () => {
  const c = vm.createContext({ document: { addEventListener() {} } });
  vm.runInContext(fs.readFileSync(path.join(RADICE, 'utils/comuni.js'), 'utf8'), c);
  uguale('eUuid: solo identificativi interi', [BUONO, BUONO.toLowerCase(), BUONO.slice(1), BUONO + 'a', ' ' + BUONO, TESTO, '', null].map(x => c.eUuid(x)), [true, true, false, false, false, false, false, false]);

  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  await Promise.all([provaFoto(browser), provaOspite(browser), provaVisita(browser), ...PAGINE.map(async ([nome, parametro]) => {
    const [storpio, corto, errore] = await Promise.all([TESTO, BUONO.slice(0, 20), BUONO].map(v => apri(browser, nome, parametro, v)));
    uguale(`${nome}: indirizzo storpiato, "Link non valido" e nessuna lettura dal DB`, [/^Link non valido/.test(storpio.testo), storpio.intruso, storpio.chiamate], [true, false, []]);
    uguale(`${nome}: indirizzo tagliato, idem`, [/^Link non valido/.test(corto.testo), corto.chiamate], [true, []]);
    controlla(`${nome}: il messaggio d'errore si vede come testo`, errore.testo.includes(TESTO) && !errore.intruso && (errore.sealed === null || errore.sealed.includes(TESTO)), errore);
    uguale(`${nome}: nessun errore JavaScript`, [...storpio.errori, ...corto.errori, ...errore.errori], []);
  })]);
  await browser.close();
  chiudi();
})().catch((e) => { console.log('CRASH', e.stack); process.exit(1); });

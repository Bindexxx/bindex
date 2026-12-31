// Wishlist privata finché non la pubblichi (sql/203, 30/12/2026).
// In Node, coi file veri: il link si dà solo se è pubblica o se dici sì, il binder Wishlist ha
// l'interruttore, e se il DB non cambia lo stato non si dice mai "privato". Poi wishlist.html vera
// in Chromium con Supabase finto: privata e pubblica.
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { RADICE } = require('./lib/pagine');
const { controlla, uguale, chiudi } = require('./lib/verifica');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const TIPI = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const U = '00000000-0000-0000-0000-00000000000a', B = '00000000-0000-0000-0000-0000000000b1';

async function provaLink() {
  const stato = { stato_pubblicazione: 'privato', bloccato: false, risposta: false, conferme: 0, avvisi: [] };
  const elementi = {};
  const elemento = (id) => (elementi[id] = elementi[id] || { style: {}, classList: { add() {}, remove() {}, toggle() {} } });
  const c = vm.createContext({
    console: { ...console, error() {} }, URL, currentMode: 'wishlist', window: { location: { href: 'https://prova.local/index.html' } },
    document: { getElementById: elemento, addEventListener() {}, querySelectorAll: () => [] },
    supabaseClient: { from: () => {
      let nuovo = null;
      const righe = () => { if (nuovo && !stato.bloccato) Object.assign(stato, nuovo); return { id: B, tipo: 'wishlist', nome: 'Wishlist', stato_pubblicazione: stato.stato_pubblicazione }; };
      const q = { select: () => q, eq: () => q, order: () => q, limit: () => q, update: (x) => { nuovo = x; return q; }, maybeSingle: async () => ({ data: righe(), error: null }), then: (ok) => ok({ data: [righe()], error: null }) };
      return q;
    } },
    authGetSession: async () => ({ user: { id: U } }), authGetUserId: async () => U, userSettingsGet: async () => ({ data: null }),
    prefSiteThemeGet: () => null, prefDarkModeGet: () => false,
    mostraAvviso: (t) => stato.avvisi.push(t), chiediConferma: async () => { stato.conferme++; return stato.risposta; },
  });
  for (const f of ['data/binder.repository.js', 'state/binder.state.js', 'ui/binder.ui.js', 'ui/binder-design.ui.js', 'ui/navigation-condivisione.ui.js']) vm.runInContext(fs.readFileSync(path.join(RADICE, f), 'utf8'), c, { filename: f });

  uguale('privata e dici no: nessun link, resta privata', [await c._linkPubblicoCondivisione(), stato.conferme, stato.stato_pubblicazione], ['', 1, 'privato']);
  stato.risposta = true; stato.bloccato = true;
  controlla('il DB non la pubblica: nessun link e un avviso', (await c._linkPubblicoCondivisione()) === '' && stato.avvisi.length === 1, stato.avvisi);
  stato.bloccato = false;
  controlla('dici sì: pubblica e dà il link', /wishlist\.html\?u=/.test(await c._linkPubblicoCondivisione()) && stato.stato_pubblicazione === 'pubblico');
  const prima = stato.conferme;
  controlla('già pubblica: link senza chiedere', /wishlist\.html/.test(await c._linkPubblicoCondivisione()) && stato.conferme === prima);

  vm.runInContext(`_bindersElenco = [{ id: '${B}', tipo: 'wishlist', stato_pubblicazione: 'pubblico' }]; _binderAttivo = '${B}';`, c);
  c._aggiornaControlliRinominaPubblicazioneCondivisione({ id: B, tipo: 'wishlist', stato_pubblicazione: 'pubblico' });
  uguale('impostazioni del binder Wishlist: interruttore visibile e acceso', [elemento('binderPubblicazioneWrap').style.display, elemento('binderPubblicazioneCheckbox').checked], ['flex', true]);
  c._aggiornaControlliRinominaPubblicazioneCondivisione({ id: 's', tipo: 'scambio', stato_pubblicazione: 'pubblico' });
  uguale('Scambio: resta sempre pubblico, senza interruttore', elemento('binderPubblicazioneWrap').style.display, 'none');
  stato.bloccato = true; stato.avvisi.length = 0;
  await c.impostaPubblicazioneBinderAttivo(false);
  uguale('il DB la tiene pubblica: l\'interruttore torna acceso e lo dice', [vm.runInContext('_bindersElenco[0].stato_pubblicazione', c), elemento('binderPubblicazioneCheckbox').checked, stato.avvisi.length], ['pubblico', true, 1]);
  stato.bloccato = false;
  await c.impostaPubblicazioneBinderAttivo(false);
  uguale('spento l\'interruttore: privata', [stato.stato_pubblicazione, vm.runInContext('_bindersElenco[0].stato_pubblicazione', c)], ['privato', 'privato']);
}

// Due dispositivi al primo ingresso: il DB accetta una riga per tipo (sql/214), chi arriva secondo la rilegge.
async function provaInsieme() {
  const righe = [];
  const c = vm.createContext({ supabaseClient: { from: (tabella) => {
    const filtri = {}; let nuova = null;
    const trova = () => righe.filter((r) => r.tabella === tabella && Object.keys(filtri).every((k) => r[k] === filtri[k]));
    const q = {
      select: () => q, order: () => q, limit: () => q, eq: (k, v) => { filtri[k] = v; return q; }, insert: (x) => { nuova = x; return q; },
      maybeSingle: async () => ({ data: trova()[0] || null, error: null }),
      single: async () => {
        if (righe.some((r) => r.tabella === tabella && r.owner_id === nuova.owner_id && r.tipo === nuova.tipo)) return { data: null, error: { code: '23505', message: 'duplicate key' } };
        righe.push({ tabella, id: righe.length + 1, ...nuova });
        return { data: righe[righe.length - 1], error: null };
      },
    };
    return q;
  } } });
  for (const f of ['data/binder.repository.js', 'data/scaffali.repository.js']) vm.runInContext(fs.readFileSync(path.join(RADICE, f), 'utf8'), c, { filename: f });
  for (const f of ['binderWishlistGarantisci', 'binderScambioGarantisci', 'binderExtraGarantisci', 'scaffaleScambioGarantisci', 'scaffaleGarantisciVetrina']) {
    const [a, b] = await Promise.all([c[f](U), c[f](U)]);
    controlla(`due dispositivi insieme (${f}): stessa riga, nessun errore`, a.data && b.data && !a.error && !b.error && a.data.id === b.data.id, [a, b]);
  }
  uguale('una riga per tipo', righe.map((r) => r.nome), ['Wishlist', 'Scambio', 'Il mio binder', 'Scambio', 'Vetrina']);
}

async function provaPagina(browser, pubblica) {
  const carta = { id: '00000000-0000-0000-0000-0000000000c1', nome: 'Pikachu', codice: 'SVI 062', lingua: 'IT', condizione: 'NM', qty: 1, prezzo: 1, prezzo_obiettivo: 2, note: null, url: null, immagine: null };
  const contesto = await browser.newContext({ serviceWorkers: 'block' });
  const errori = [];
  await contesto.route('**/*', (r) => {
    const url = new URL(r.request().url());
    const json = (x) => r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(x) });
    if (url.hostname.endsWith('supabase.co')) {
      const f = url.pathname.split('/').pop();
      if (f === 'leggi_binder_id_owner') return json(B);
      if (f === 'leggi_binder_pubblico_info') return json(pubblica ? [{ nome: 'Wishlist', tipo: 'wishlist', location_valore: null, layout: '3x3', colore: null, owner_id: U }] : []);
      if (f === 'leggi_wishlist_condivisa') return json(pubblica ? [carta] : []);
      return json(url.pathname.includes('/rpc/') ? null : []);
    }
    if (url.hostname !== 'prova.local') return r.abort();
    const f = path.join(RADICE, decodeURIComponent(url.pathname));
    if (!f.startsWith(RADICE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: '' });
    return r.fulfill({ contentType: TIPI[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  const pg = await contesto.newPage();
  pg.on('pageerror', (e) => errori.push(String(e.message || e).slice(0, 200)));
  await pg.goto('http://prova.local/wishlist.html?u=' + U);
  await pg.waitForFunction(() => /privata|Pikachu/.test(document.body.textContent) , null, { timeout: 10000 }).catch(() => {});
  const testo = await pg.evaluate(() => document.getElementById('listaContainer').textContent);
  if (process.env.SCATTI) await pg.screenshot({ path: path.join(process.env.SCATTI, `wishlist-${pubblica ? 'pubblica' : 'privata'}.png`) });
  await contesto.close();
  return { testo, errori };
}

(async () => {
  await provaLink();
  await provaInsieme();
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  const [privata, pubblica] = await Promise.all([provaPagina(browser, false), provaPagina(browser, true)]);
  controlla('wishlist.html privata: dice che è privata', /Questa wishlist è privata/.test(privata.testo), privata.testo.trim().slice(0, 150));
  controlla('wishlist.html pubblica: si vedono le carte', /Pikachu/.test(pubblica.testo) && !/privata/.test(pubblica.testo), pubblica.testo.trim().slice(0, 150));
  uguale('nessun errore JavaScript', [...privata.errori, ...pubblica.errori], []);
  await browser.close();
  chiudi();
})().catch((e) => { console.log('CRASH', e.stack); process.exit(1); });

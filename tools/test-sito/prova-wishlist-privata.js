// Wishlist privata finché non la pubblichi (sql/203, 30/12/2026).
// index.html vera in Chromium con un DB finto: in Condividi una wishlist privata non ha né link né QR, "Rendi
// pubblico" li dà, il binder Wishlist ha l'interruttore e se il DB non cambia lo stato non si dice mai il
// contrario. Il QR del binder e dello scaffale aperti è quello di Condividi, senza il tuo id. Poi
// wishlist.html vera, privata e pubblica.
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { RADICE } = require('./lib/pagine');
const { controlla, uguale, chiudi } = require('./lib/verifica');
const { IO, lancia, apriSito, tabella } = require('./lib/sito-finto');

const TIPI = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const U = '00000000-0000-0000-0000-00000000000a', B = '00000000-0000-0000-0000-0000000000b1';

async function provaCondividi(browser) {
  const binder = (id, tipo, nome, stato) => ({ id, owner_id: IO.id, tipo, nome, location_valore: null, layout: '3x3', colore: null, stato_pubblicazione: stato, condivisibile: stato === 'pubblico' });
  const db = {
    binders: [binder('w', 'wishlist', 'Wishlist', 'privato'), binder('s', 'scambio', 'Scambio', 'pubblico'), binder('e', 'extra', 'Il mio binder', 'privato')],
    scaffali: [{ id: 'sv', owner_id: IO.id, tipo: 'vetrina', nome: 'Vetrina', stato_pubblicazione: 'privato' }, { id: 'ss', owner_id: IO.id, tipo: 'scambio', nome: 'Scambio', stato_pubblicazione: 'pubblico' }],
    preferenze_utente: [{ owner_id: IO.id, nickname: 'Ash' }],
  };
  const risposte = Object.fromEntries(Object.keys(db).map(t => [t, tabella(db, t)]));
  const cambia = risposte.binders;
  let bloccato = false;            // il DB accetta la richiesta ma lascia lo stato di prima
  risposte.binders = (url, req) => (bloccato && req.method() === 'PATCH' ? db.binders.filter(b => 'eq.' + b.id === url.searchParams.get('id')) : cambia(url, req));
  const { pg, errori, chiudi: chiudiPagina } = await apriSito(browser, 'index.html', { dentro: true, risposte });
  const statoDb = (id) => db.binders.find(b => b.id === id).stato_pubblicazione;
  const avvisi = () => pg.evaluate(() => window.avvisi.splice(0));
  const vede = (s) => pg.evaluate((s) => [...document.querySelectorAll(s)].some(e => e.getClientRects().length > 0), s);
  const testo = (s) => pg.evaluate((s) => (document.querySelector(s)?.textContent || '').replace(/\s+/g, ' ').trim(), s);
  const indirizzo = (l) => { const u = new URL(l); return [u.pathname, Object.fromEntries(u.searchParams)]; };

  await pg.waitForFunction(() => typeof apriDettaglioWidget === 'function' && document.getElementById('phonePagineWrap')?.children.length, null, { timeout: 15000 });
  await pg.evaluate(() => { window.avvisi = []; window.mostraAvviso = (t) => window.avvisi.push(t); });

  // ── Condividi
  await pg.evaluate(() => apriDettaglioWidget('condividi', null));
  await pg.click('#condividi .cd-riga[data-key="b:w"]');
  await pg.waitForFunction(() => /Wishlist è privato/.test(document.getElementById('condividiDettaglio').textContent));
  uguale('wishlist privata: niente link né QR', [await vede('#condividiLinkInput'), await vede('#condividiDettaglio .cd-qr'), await pg.evaluate(() => _condividiLinkCorrente)], [false, false, null]);
  bloccato = true;
  await pg.click('#condividiDettaglio button:has-text("Rendi pubblico")');
  await pg.waitForFunction(() => window.avvisi.length);
  uguale('il DB non la pubblica: avviso e ancora nessun link', [(await avvisi()).length, statoDb('w'), await vede('#condividiLinkInput')], [1, 'privato', false]);
  bloccato = false;
  await pg.click('#condividiDettaglio button:has-text("Rendi pubblico")');
  await pg.waitForSelector('#condividiLinkInput');
  const link = await pg.inputValue('#condividiLinkInput');
  uguale('"Rendi pubblico": pubblica, col link del binder, il tuo nickname e mai il tuo id', [statoDb('w'), ...indirizzo(link)], ['pubblico', '/binder-pubblico.html', { binder: 'w', nome: 'Ash' }]);

  // ── Il binder aperto
  await pg.evaluate(() => apriDettaglioWidget('binder', null));
  await pg.waitForSelector('.bn-tessera');
  await pg.evaluate(() => bindersImpostazioniDa('w'));
  await pg.waitForFunction(() => document.getElementById('binderImpostazioniModal').style.display === 'flex');
  uguale('impostazioni del binder Wishlist: interruttore acceso e Condividi', [await vede('#binderPubblicazioneWrap'), await pg.isChecked('#binderPubblicazioneCheckbox'), await vede('#binderCondivisioneWrap')], [true, true, true]);
  await pg.evaluate(() => document.querySelector('#binderCondivisioneWrap button').click());
  await pg.waitForSelector('#qrcodeContainer canvas, #qrcodeContainer img', { state: 'attached' });
  uguale('il QR del binder aperto è lo stesso link di Condividi', [await vede('#qrModal .modal-content'), await pg.evaluate(() => _condividiLinkCorrente)], [true, link]);
  await pg.evaluate(() => closeQrModal());
  bloccato = true;
  await pg.evaluate(() => document.getElementById('binderPubblicazioneCheckbox').click());
  await pg.waitForFunction(() => window.avvisi.length);
  uguale('il DB la tiene pubblica: l\'interruttore torna acceso e lo dice', [await avvisi(), await pg.isChecked('#binderPubblicazioneCheckbox'), await vede('#binderCondivisioneWrap')], [['❌ Non salvato: il binder è rimasto pubblico.'], true, true]);
  bloccato = false;
  await pg.evaluate(() => document.getElementById('binderPubblicazioneCheckbox').click());
  await pg.waitForFunction(() => document.getElementById('binderCondivisioneWrap').style.display === 'none');
  uguale('spento l\'interruttore: privata, senza Condividi', [statoDb('w'), await pg.isChecked('#binderPubblicazioneCheckbox'), await avvisi()], ['privato', false, []]);
  await pg.evaluate(() => bindersImpostazioniDa('s'));
  await pg.waitForFunction(() => document.getElementById('binderDettaglioTitolo').textContent === 'Scambio' && document.getElementById('binderPubblicazioneWrap').style.display === 'none');
  controlla('Scambio: sempre pubblico, senza interruttore', await vede('#binderCondivisioneWrap'));

  // ── Lo scaffale aperto
  await pg.evaluate(() => apriDettaglioWidget('scaffali', null));
  await pg.waitForFunction(() => document.getElementById('scaffaleDettaglioTitolo').textContent === 'Vetrina');      // apre il primo da sé
  await pg.evaluate(() => apriScaffaleDettaglio('ss'));
  await pg.evaluate(() => document.querySelector('#scaffaleCondivisioneWrap button').click());
  await pg.waitForFunction(() => document.getElementById('qrModal').style.display === 'flex');
  uguale('QR dello scaffale aperto', indirizzo(await pg.evaluate(() => _condividiLinkCorrente)), ['/scaffali-pubblico.html', { scaffale: 'ss' }]);
  await pg.evaluate(() => closeQrModal());
  controlla('chiusa la finestra del QR', !(await vede('#qrModal')), await testo('#qrModal'));
  await chiudiPagina();
  return errori;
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
  await provaInsieme();
  const browser = await lancia();
  const errori = await provaCondividi(browser);
  const [privata, pubblica] = await Promise.all([provaPagina(browser, false), provaPagina(browser, true)]);
  controlla('wishlist.html privata: dice che è privata', /Questa wishlist è privata/.test(privata.testo), privata.testo.trim().slice(0, 150));
  controlla('wishlist.html pubblica: si vedono le carte', /Pikachu/.test(pubblica.testo) && !/privata/.test(pubblica.testo), pubblica.testo.trim().slice(0, 150));
  uguale('nessun errore JavaScript', [...errori, ...privata.errori, ...pubblica.errori], []);
  await browser.close();
  chiudi();
})().catch((e) => { console.log('CRASH', e.stack); process.exit(1); });

// Meno conferme (30/11/2026): pagina di prova in Chromium coi file veri ui/cards-modifica.ui.js,
// state/binder.state.js + ui/binder.ui.js e ui/account.ui.js; finti solo DB e avvisi.
//   - campi della scheda a tendina (location, contenitore, lingua, condizione): si aprono cliccando il
//     valore (31/12/2026) e si salvano appena scegli, senza "Salvare la modifica?"; l'avviso ha "Annulla"
//     che rimette il valore di prima;
//   - campi a testo/numero (q.tà, prezzo, codice, note): niente seconda conferma dopo la finestra
//     col valore; "Annulla" rimette il valore e scrive il movimento al contrario (q.tà, prezzo);
//   - "Togli dal binder": niente conferma, "Annulla" la rimette;
//   - pagina di partenza (sql/169): apre la pagina scelta una volta sola, non la home, non con un
//     link che chiede già una pagina, non se hai già aperto qualcosa; la scelta si salva.
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const fs = require('fs');
const path = require('path');
const { RADICE } = require('./lib/pagine');
const { controlla, uguale, chiudi } = require('./lib/verifica');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const STUB = `
  window.__scritture = []; window.__movimenti = []; window.__avvisi = []; window.__brevi = []; window.__conferme = 0;
  window.__aperte = []; window.__preferenze = [];
  let carteReali = [{ id: 'c1', name: 'Pikachu', tabella: 'carte', stato: 'collezione', qty: 2, price: 3, lang: 'IT', cond: 'NM', location: 'Binder 1' }];
  function escapeHtml(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
  function escapeJsAttr(s) { return String(s == null ? '' : s).split("'").join('&#39;'); }
  function formattaEuro(v) { return Number(v).toFixed(2).replace('.', ',') + ' €'; }
  async function authGetUserId() { return 'u-prova'; }
  async function cardsUpdateCampo(tabella, id, campo, valore) {
    window.__scritture.push([campo, valore]);
    const c = carteReali.find(x => x.id === id);
    if (c) { if (campo === 'qty') c.qty = valore; if (campo === 'prezzo') c.price = valore; }
    return { error: null };
  }
  async function cardsAzzeraEsitoControllo() { return { error: null }; }
  async function movimentiCollezioneInsertRighe(r) { window.__movimenti.push(...r); return { error: null }; }
  async function caricaCarteReali() {}
  function filterTable() {}
  function _animaPrezzoCarta() {}
  function mostraAvviso(t) { window.__avvisi.push(String(t)); }
  function avvisoBreve(t, o) { window.__brevi.push({ t: String(t), o: o || {} }); }
  async function chiediConferma() { window.__conferme++; return true; }
  let __risposta = null;
  async function chiediTesto() { return __risposta; }
  let _locationDisponibiliCache = ['Binder 1', 'Binder 2'];
  let _contenitoriCache = null;
  async function contenitoriList() { return { data: [{ nome: 'Toploader' }], error: null }; }
  async function binderCarteDeleteOne(u, b, id) { window.__scritture.push(['binder-togli', id]); return { error: null }; }
  async function binderCarteInsert(r) { window.__scritture.push(['binder-metti', r.carta_id]); return { error: null }; }
  async function apriDettaglioWidget(p) { window.__aperte.push(p); }
  async function userSettingsUpsertPaginaPartenza(u, p) { window.__preferenze.push(p); return { error: null }; }
`;

// Un campo della scheda com'è in ui/collezione-vista.ui.js: il clic è sul riquadro, il valore è nel <b>.
const campo = (id, etichetta, valore, azione) => `<div class="coll-campo" id="${id}" onclick="${azione}"><span>${etichetta}</span><b>${valore}</b></div>`;
const PAGINA = `<!doctype html><html><body>
    <div id="scheda">${campo('campoLingua', 'Lingua', 'IT', "modificaLinguaInline(event, 'c1', 'carte', 'IT')")}
    ${campo('campoLoc', 'Location', 'Binder 1', "modificaLocationInline(event, 'c1', 'carte', 'Binder 1')")}
    ${campo('campoCont', 'Contenitore', '—', "modificaContenitoreInline(event, 'c1', '')")}</div>
    <button class="btn-binder-toggle" data-id="c1"></button>
    <select id="impPaginaPartenza"><option value="home">Home</option><option value="prezzi">Controllo prezzi</option></select>
    </body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  const pg = await browser.newPage();
  const errori = [];
  pg.on('pageerror', (e) => errori.push(String(e.message || e).slice(0, 200)));
  await pg.route('http://prova.local/**', (r) => r.fulfill({ contentType: 'text/html', body: PAGINA }));
  await pg.goto('http://prova.local/index.html');

  await pg.addScriptTag({ content: STUB });
  for (const f of ['ui/cards-modifica.ui.js', 'state/binder.state.js', 'ui/binder.ui.js', 'ui/account.ui.js']) {
    await pg.addScriptTag({ content: fs.readFileSync(path.join(RADICE, f), 'utf8') + '\n//# sourceURL=' + f });
  }

  // ── campi a tendina
  const tendina = await pg.evaluate(async () => {
    const r = {};
    const scegli = async (idCampo, valore) => {
      const suo = document.getElementById(idCampo);
      suo.querySelector('b').click();
      await new Promise(x => setTimeout(x, 50));
      const sel = suo.querySelector('select');
      r.posto = (r.posto || []).concat(suo.firstElementChild.textContent, !!sel, sel && sel.getAttribute('aria-label'));
      if (!sel) return;
      sel.value = valore;
      sel.dispatchEvent(new Event('change'));
      await new Promise(x => setTimeout(x, 50));
      sel.remove();                       // nel sito la scheda si ridisegna
    };
    await scegli('campoLingua', 'EN');
    r.lingua = { scritture: window.__scritture.slice(), conferme: window.__conferme, avviso: window.__brevi.slice(-1)[0] && window.__brevi.slice(-1)[0].t, annulla: !!(window.__brevi.slice(-1)[0] && window.__brevi.slice(-1)[0].o.azione) };
    await window.__brevi.slice(-1)[0].o.azione.fn();
    await new Promise(x => setTimeout(x, 50));
    r.linguaAnnullata = window.__scritture.slice();
    window.__scritture = [];
    await scegli('campoLoc', 'Binder 2');
    await scegli('campoCont', 'Toploader');
    r.altri = { scritture: window.__scritture.slice(), conferme: window.__conferme, avvisi: window.__brevi.slice(-2).map(b => b.t) };
    return r;
  });
  uguale('cliccando il valore la tendina si apre al suo posto, col nome del campo', tendina.posto, ['Lingua', true, 'Lingua', 'Location', true, 'Location', 'Contenitore', true, 'Contenitore']);
  uguale('lingua: salvata subito, nessuna conferma', [tendina.lingua.scritture, tendina.lingua.conferme], [[['lingua', 'EN']], 0]);
  controlla('…avviso "Lingua: EN" con Annulla', tendina.lingua.avviso === 'Lingua: EN' && tendina.lingua.annulla, tendina.lingua);
  uguale('Annulla rimette IT', tendina.linguaAnnullata, [['lingua', 'EN'], ['lingua', 'IT']]);
  uguale('location e contenitore: salvati subito, nessuna conferma', [tendina.altri.scritture, tendina.altri.conferme], [[['location', 'Binder 2'], ['location_secondaria', 'Toploader']], 0]);
  uguale('…con i loro avvisi', tendina.altri.avvisi, ['Location: Binder 2', 'Contenitore: Toploader']);

  // ── campi a testo / numero
  const testo = await pg.evaluate(async () => {
    window.__scritture = []; window.__movimenti = []; window.__conferme = 0;
    __risposta = '3';
    await modificaCampoInline('c1', 'carte', 'qty', 2, 'Quantità', 'intero');
    await new Promise(x => setTimeout(x, 50));
    const avviso = window.__brevi.slice(-1)[0];
    const prima = { scritture: window.__scritture.slice(), conferme: window.__conferme, avviso: avviso.t };
    await avviso.o.azione.fn();
    await new Promise(x => setTimeout(x, 80));
    __risposta = '4,50';
    await modificaCampoInline('c1', 'carte', 'prezzo', 3, 'Prezzo', 'numero');
    await new Promise(x => setTimeout(x, 50));
    return { prima, dopo: window.__scritture.slice(), movimenti: window.__movimenti.map(m => [m.tipo_evento, m.quantita_delta, m.prezzo_unitario]), avvisoPrezzo: window.__brevi.slice(-1)[0].t, conferme: window.__conferme };
  });
  uguale('q.tà: salvata dopo la finestra, senza seconda conferma', [testo.prima.scritture, testo.prima.conferme, testo.prima.avviso], [[['qty', 3]], 0, 'Quantità: 3']);
  uguale('Annulla rimette 2, poi il prezzo 4,50', testo.dopo, [['qty', 3], ['qty', 2], ['prezzo', 4.5]]);
  uguale('movimenti: +1, -1 (Annulla), prezzo manuale', testo.movimenti, [['variazione_quantita', 1, 3], ['variazione_quantita', -1, 3], ['prezzo_manuale', null, 4.5]]);
  uguale('avviso del prezzo in euro', testo.avvisoPrezzo, 'Prezzo: 4,50 €');
  uguale('nessuna conferma in tutto', testo.conferme, 0);

  // ── binder
  const binder = await pg.evaluate(async () => {
    window.__scritture = []; window.__conferme = 0;
    _binderExtraId = 'b-extra';
    _idsNelBinder.add('c1');
    await toggleBinderMembership('c1');
    const avviso = window.__brevi.slice(-1)[0];
    const r = { scritture: window.__scritture.slice(), conferme: window.__conferme, avviso: avviso.t, nel: _idsNelBinder.has('c1') };
    avviso.o.azione.fn();
    await new Promise(x => setTimeout(x, 80));
    r.dopo = window.__scritture.slice(); r.nelDopo = _idsNelBinder.has('c1');
    return r;
  });
  uguale('binder: tolta senza conferma', [binder.scritture, binder.conferme, binder.nel], [[['binder-togli', 'c1']], 0, false]);
  controlla('…avviso con Annulla', /tolta dal binder/.test(binder.avviso), binder.avviso);
  uguale('Annulla la rimette', [binder.dopo, binder.nelDopo], [[['binder-togli', 'c1'], ['binder-metti', 'c1']], true]);

  // ── pagina di partenza
  const partenza = await pg.evaluate(async () => {
    const r = {};
    apriPaginaPartenza({ tab_predefinita: 'prezzi' });
    apriPaginaPartenza({ tab_predefinita: 'prezzi' });
    r.prezzi = window.__aperte.slice();
    _paginaPartenzaFatta = false; window.__aperte = [];
    apriPaginaPartenza({ tab_predefinita: 'home' });
    _paginaPartenzaFatta = false;
    apriPaginaPartenza({ tab_predefinita: 'nonesiste' });
    _paginaPartenzaFatta = false;
    document.body.classList.add('phone-detail-open');
    apriPaginaPartenza({ tab_predefinita: 'prezzi' });
    document.body.classList.remove('phone-detail-open');
    _paginaPartenzaFatta = false;
    history.replaceState(null, '', location.pathname + '?apri=foto');
    apriPaginaPartenza({ tab_predefinita: 'prezzi' });
    history.replaceState(null, '', location.pathname);
    r.nessuna = window.__aperte.slice();
    await impPaginaPartenzaCambia('inserimento');
    await impPaginaPartenzaCambia('qualcosa');
    r.salvate = window.__preferenze.slice();
    r.avviso = window.__brevi.slice(-2)[0].t;
    return r;
  });
  uguale('pagina di partenza: aperta una volta sola', partenza.prezzi, ['prezzi']);
  uguale('home, pagina sconosciuta, pagina già aperta, link ?apri=: niente', partenza.nessuna, []);
  uguale('scelta salvata (valore sconosciuto → home)', partenza.salvate, ['inserimento', 'home']);
  uguale('avviso della scelta', partenza.avviso, 'Il sito ora si apre su: Inserimento');

  await pg.addScriptTag({ content: fs.readFileSync(path.join(RADICE, 'ui/avvisi.ui.js'), 'utf8') });
  uguale('un limite del database (sql/215) si legge in italiano',
    await pg.evaluate(() => _avvisoPulisci('❌ Errore nel salvataggio: new row for relation "carte" violates check constraint "carte_limiti"')),
    'Errore nel salvataggio: un testo è troppo lungo o un numero è fuori misura');

  controlla('nessun errore nella pagina', errori.length === 0, errori);
  await browser.close();
  chiudi();
})().catch(e => { console.error(e); process.exit(1); });

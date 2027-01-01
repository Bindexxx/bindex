// Meno click (30/11/2026): pagina di prova in Chromium coi file veri ui/entry.ui.js,
// ui/selettore-carte.ui.js e ui/selettore-sealed.ui.js, e le funzioni vere di "Scambio" prese da
// ui/binder.ui.js e ui/scaffali.ui.js. Finti solo catalogo, coda e salvataggi.
//   - Inserimento: aprendo la pagina il cursore è nel primo campo nome vuoto (anche sealed);
//   - suggerimenti: ↓/↑ evidenziano le tessere (carte e sealed), Invio sceglie quella evidenziata
//     e passa alla riga dopo; senza tessera evidenziata Invio fa come prima;
//   - Ctrl+Invio salva da qualsiasi campo; non con una finestra aperta;
//   - Scambio: una copia → un click la offre / la toglie senza finestra; più copie → finestra già a 1
//     col cursore nel campo, Invio salva.
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const fs = require('fs');
const path = require('path');
const { RADICE } = require('./lib/pagine');
const { controlla, uguale, chiudi } = require('./lib/verifica');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const B = 'https://www.cardmarket.com/it/Pokemon/Products/Singles/';
const STUB = `
  let _tipoInserimento = 'carta';
  let _destinazioneInserimento = 'collezione';
  window.__coda = []; window.__avvisi = []; window.__salvataggi = 0;
  function escapeHtml(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
  async function authGetUserId() { return 'u-prova'; }
  async function assicuraLoginSupabase() {}
  async function queueInsertRighe(righe) { window.__coda.push(...righe); return { error: null }; }
  function mostraAvviso(t) { window.__avvisi.push(String(t)); }
  function prefEntryDraftClear() {}
  function prefEntryDraftSet() {}
  function prefEntryDraftGet() { return null; }
  async function setEspansioniLeggiTutte() { return ['ASC', 'PAL'].map(s => ({ sigla: s, lingua: 'INT' })); }
  const CATALOGO = {
    'ASC|80': [{ sigla: 'ASC', numero: 80, variante: 'normale', nome: 'Carta A', cardmarket_url: '${B}Ascended-Heroes/Carta-A-ASC080', base: true },
               { sigla: 'ASC', numero: 80, variante: 'holo', nome: 'Carta A holo', cardmarket_url: '${B}Ascended-Heroes/Carta-A-V2-ASC080', base: true },
               { sigla: 'ASC', numero: 80, variante: 'reverse', nome: 'Carta A rev', cardmarket_url: '${B}Ascended-Heroes/Carta-A-V3-ASC080', base: true }],
  };
  async function catalogoCerca(p) {
    const righe = (p.sigle && p.numero != null) ? (CATALOGO[p.sigle[0] + '|' + p.numero] || []) : [];
    return { data: righe.map(r => ({ ...r, set_nome: r.sigla, lingua: 'INT', trovate: righe.length })), error: null };
  }
  // sealed: catalogo finto (le parole le legge utils/sealed-cerca.js vero)
  async function sealedCatalogoEspansioni() { return { data: [], error: null }; }
  function sealedCatalogoFotoUrl() { return null; }
  async function sealedCatalogoCerca() {
    return { data: [{ id_prodotto: 1, nome: 'ETB Uno', categoria: 'etb', url: 'https://x/uno' }, { id_prodotto: 2, nome: 'ETB Due', categoria: 'etb', url: 'https://x/due' }], error: null, count: 2 };
  }
  // scambio: stato e salvataggio finti
  let carteReali = [];
  let _quantitaOfferteScambio = {};
  let prodottiSealedReali = [];
  const _offertiSealed = {};
  const _scaffaleScambio = () => ({ id: 'scambio', tipo: 'scambio' });
  const _offertiInScambio = (id) => _offertiSealed[id] || 0;
  let _scambioModaleCartaId = null;
  let _scambioSealedModaleProdottoId = null;
  window.__scambi = [];
  async function _applicaQuantitaScambio(id, q) { window.__scambi.push(['carta', id, q]); _quantitaOfferteScambio[id] = q; }
  async function _applicaQuantitaScambioSealed(id, q) { window.__scambi.push(['sealed', id, q]); _offertiSealed[id] = q; }
  function confermaQuantitaScambio() {
    const q = parseInt(document.getElementById('scambioQuantitaInput').value) || 0;
    window.__scambi.push(['carta-finestra', _scambioModaleCartaId, q]);
    document.getElementById('scambioQuantitaModal').style.display = 'none';
  }
`;

// prende dal file vero la funzione "nome", o da "inizio" fino alla fine di quella funzione
function pezzo(file, nome, inizio = 'function ' + nome + '(') {
  const s = fs.readFileSync(path.join(RADICE, file), 'utf8');
  const f = s.indexOf('function ' + nome + '('), a = s.indexOf(inizio);
  if (f < 0 || a < 0) throw new Error(`${file}: non trovo ${nome}`);
  return s.slice(a, s.indexOf('\n}\n', f) + 3);
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  const pg = await browser.newPage();
  const errori = [];
  pg.on('pageerror', (e) => errori.push(String(e.message || e).slice(0, 200)));
  await pg.setContent(`<!doctype html><html><body class="phone-detail-open">
    <div id="inserimento" class="view-section active">
      <select id="selectLocationComune"><option value="">per riga</option></select>
      <button id="btnTipoCarta"></button><button id="btnTipoSealed"></button>
      <div id="pannelloLocationComune"></div>
      <table id="tabellaInserimento"><tbody id="entryTableBody"></tbody></table>
      <table id="tabellaInserimentoSealed" style="display:none"><tbody id="entryTableBodySealed"></tbody></table>
      <button id="btnSalvaCarte">Salva</button>
    </div>
    <div id="scambioQuantitaModal" class="modal-overlay" style="display:none">
      <p id="scambioQuantitaTitolo"></p><p id="scambioQuantitaMax"></p>
      <input type="number" id="scambioQuantitaInput" onkeydown="if (event.key === 'Enter') { event.preventDefault(); confermaQuantitaScambio(); }">
      <button id="btnRimuoviScambio"></button>
    </div>
    <div id="scambioSealedQuantitaModal" class="modal-overlay" style="display:none">
      <p id="scambioSealedQuantitaTitolo"></p><p id="scambioSealedQuantitaMax"></p>
      <input type="number" id="scambioSealedQuantitaInput"><button id="btnRimuoviScambioSealed"></button>
    </div>
    </body></html>`);
  await pg.addScriptTag({ content: STUB });
  for (const f of ['utils/sealed-cerca.js', 'utils/collezioni-classiche.js', 'ui/entry.ui.js', 'ui/selettore-carte.ui.js', 'ui/selettore-sealed.ui.js']) {
    await pg.addScriptTag({ content: fs.readFileSync(path.join(RADICE, f), 'utf8') + '\n//# sourceURL=' + f });
  }
  await pg.addScriptTag({ content: pezzo('utils/comuni.js', 'eInCorso', 'const _lavoriInCorso') });
  await pg.addScriptTag({ content: pezzo('ui/binder.ui.js', 'apriModaleQuantitaScambio') });
  await pg.addScriptTag({ content: pezzo('ui/scaffali.ui.js', 'apriModaleQuantitaScambioSealed', 'async function apriModaleQuantitaScambioSealed(') });
  // le funzioni del salvataggio si contano, senza mandare niente
  await pg.evaluate(() => { window.salvaCarteReali = async () => { window.__salvataggi++; }; });

  // ── A2: cursore nel campo
  const fuoco = await pg.evaluate(async () => {
    const tb = document.getElementById('entryTableBody');
    tb.innerHTML = '';
    addNewEntryRow({ name: 'già scritta' });
    addNewEntryRow();
    addNewEntryRow();
    document.activeElement.blur();
    insFocusPrimoCampo();
    await new Promise(r => setTimeout(r, 150));
    const campi = [...tb.querySelectorAll('td:first-child input[type="text"]')];
    const quale = campi.indexOf(document.activeElement);
    // con una finestra aperta non ruba il cursore
    document.activeElement.blur();
    document.getElementById('scambioQuantitaModal').style.display = 'flex';
    insFocusPrimoCampo();
    await new Promise(r => setTimeout(r, 150));
    const conFinestra = document.activeElement.tagName;
    document.getElementById('scambioQuantitaModal').style.display = 'none';
    return { quale, conFinestra };
  });
  uguale('aprendo Inserimento: cursore nel primo campo nome vuoto', fuoco.quale, 1);
  uguale('con una finestra aperta il cursore non si sposta', fuoco.conFinestra, 'BODY');

  // ── A3: frecce e Invio sui suggerimenti delle carte
  const frecce = await pg.evaluate(async () => {
    const tb = document.getElementById('entryTableBody');
    tb.innerHTML = '';
    addNewEntryRow();
    addNewEntryRow();
    const input = tb.querySelector('tr td:first-child input');
    input.focus();
    input.value = 'asc080';
    handleEntryInput(input);
    await new Promise(r => setTimeout(r, 700));
    const pannello = tb.querySelector('tr.ins-sugg-riga');
    const tasto = (key, extra = {}) => { const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...extra }); input.dispatchEvent(e); return e.defaultPrevented; };
    const evid = () => [...tb.querySelectorAll('.sel-carta')].findIndex(b => b.classList.contains('sel-evid'));
    const r = { pannello: !!pannello, tessere: tb.querySelectorAll('.sel-carta').length };
    tasto('ArrowDown'); r.giu1 = evid();
    tasto('ArrowDown'); r.giu2 = evid();
    tasto('ArrowUp'); tasto('ArrowUp'); r.suGiro = evid();
    tasto('ArrowDown'); tasto('ArrowDown');           // → 1 ("holo")
    tasto('Enter');
    const righe = [...tb.querySelectorAll('tr:not(.ins-sugg-riga)')];
    let b = null; try { b = JSON.parse(righe[0].dataset.blocco || 'null'); } catch (_) {}
    r.scelta = b && b.variante;
    r.cursoreRigaDopo = document.activeElement === righe[1].querySelector('td:first-child input');
    r.pannelloChiuso = !tb.querySelector('tr.ins-sugg-riga');
    return r;
  });
  controlla('il pannello mostra 3 carte', frecce.pannello && frecce.tessere === 3, frecce);
  uguale('↓ evidenzia la prima, poi la seconda', [frecce.giu1, frecce.giu2], [0, 1]);
  uguale('↑ dalla prima torna all\'ultima', frecce.suGiro, 2);
  uguale('Invio sceglie quella evidenziata', frecce.scelta, 'holo');
  controlla('…chiude il pannello e passa alla riga dopo', frecce.pannelloChiuso && frecce.cursoreRigaDopo, frecce);

  const invioNormale = await pg.evaluate(async () => {
    const tb = document.getElementById('entryTableBody');
    tb.innerHTML = '';
    addNewEntryRow();
    addNewEntryRow();
    const input = tb.querySelector('tr td:first-child input');
    input.focus();
    input.value = 'asc080';
    handleEntryInput(input);
    await new Promise(r => setTimeout(r, 700));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    const righe = [...tb.querySelectorAll('tr:not(.ins-sugg-riga)')];
    return { bloccata: !!righe[0].dataset.blocco, cursoreRigaDopo: document.activeElement === righe[1].querySelector('td:first-child input') };
  });
  uguale('senza tessera evidenziata Invio fa come prima: niente scelta, riga dopo', invioNormale, { bloccata: false, cursoreRigaDopo: true });

  // ── A3 sul sealed
  const sealed = await pg.evaluate(async () => {
    _tipoInserimento = 'sealed';
    const tb = document.getElementById('entryTableBodySealed');
    tb.innerHTML = '';
    addNewEntryRowSealed();
    addNewEntryRowSealed();
    const input = tb.querySelector('tr td:first-child input');
    input.focus();
    input.value = 'etb';
    handleEntryInputSealed(input);
    await new Promise(r => setTimeout(r, 900));
    const tessere = tb.querySelectorAll('.sel-carta').length;
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    const evidenziato = tb.querySelector('.sel-carta.sel-evid b')?.textContent;
    const secondo = tb.querySelectorAll('.sel-carta')[1]?.querySelector('b')?.textContent;
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    const righe = [...tb.querySelectorAll('tr:not(.ins-sugg-riga)')];
    let b = null; try { b = JSON.parse(righe[0].dataset.ssBlocco || 'null'); } catch (_) {}
    _tipoInserimento = 'carta';
    return { tessere, evidenziatoESecondo: evidenziato === secondo, scelto: b && b.nome === secondo };
  });
  uguale('sealed: ↓↓ evidenziano il secondo prodotto e Invio lo sceglie', sealed, { tessere: 2, evidenziatoESecondo: true, scelto: true });

  // ── A4: Ctrl+Invio salva
  const ctrl = await pg.evaluate(async () => {
    const nota = document.querySelector('#entryTableBody td.ins-td-note input');
    nota.focus();
    nota.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true, cancelable: true }));
    const dopoUno = window.__salvataggi;
    document.getElementById('scambioQuantitaModal').style.display = 'flex';
    nota.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true, cancelable: true }));
    document.getElementById('scambioQuantitaModal').style.display = 'none';
    const conFinestra = window.__salvataggi;
    nota.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    return { dopoUno, conFinestra, senzaCtrl: window.__salvataggi };
  });
  uguale('Ctrl+Invio salva (una volta), non con una finestra aperta, non col solo Invio', ctrl, { dopoUno: 1, conFinestra: 1, senzaCtrl: 1 });

  // ── A5: Scambio
  const scambio = await pg.evaluate(async () => {
    carteReali = [{ id: 'c1', name: 'Una sola', qty: 1, tabella: 'carte' }, { id: 'c3', name: 'Tre copie', qty: 3, tabella: 'carte' }];
    prodottiSealedReali = [{ id: 's1', name: 'Box', qty: 1 }];
    const attesa = () => new Promise(r => setTimeout(r, 120));
    apriModaleQuantitaScambio('c1'); await attesa();
    const finestraUna = document.getElementById('scambioQuantitaModal').style.display;
    apriModaleQuantitaScambio('c1'); await attesa();
    apriModaleQuantitaScambioSealed('s1'); await attesa();
    apriModaleQuantitaScambio('c3'); await attesa();
    const inp = document.getElementById('scambioQuantitaInput');
    const finestraTre = { aperta: document.getElementById('scambioQuantitaModal').style.display, valore: inp.value, cursore: document.activeElement === inp };
    inp.value = '2';
    inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    return { finestraUna, finestraTre, scambi: window.__scambi };
  });
  uguale('una copia: niente finestra', scambio.finestraUna, 'none');
  uguale('una copia: primo click la offre, secondo la toglie; sealed uguale', scambio.scambi.slice(0, 3), [['carta', 'c1', 1], ['carta', 'c1', 0], ['sealed', 's1', 1]]);
  uguale('più copie: finestra già a 1 col cursore nel campo', scambio.finestraTre, { aperta: 'flex', valore: '1', cursore: true });
  uguale('…e Invio salva', scambio.scambi[3], ['carta-finestra', 'c3', 2]);

  controlla('nessun errore nella pagina', errori.length === 0, errori);
  await browser.close();
  chiudi();
})().catch(e => { console.error(e); process.exit(1); });

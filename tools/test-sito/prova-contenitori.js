// Contenitori (sql/158 + sql/162, 28/11/2026): dove sta fisicamente la carta, facoltativo, elenco a
// parte dalle location (sulla carta: location_secondaria).
// In Chromium con index.html vero e il database finto:
//   - Inserimento: colonna "Contenitore" per riga (dall'elenco dei contenitori) e "Contenitore per
//     tutte" (vince su quella della riga); "?" → niente; Wishlist → niente; la bozza lo ricorda;
//   - Collezione: filtro Contenitore a parte (anche "Senza contenitore"), combinabile con la Location;
//   - Selezione multipla: contenitore solo alle carte (la Wishlist si salta), annullabile;
//   - Import CSV: colonna "contenitore" riconosciuta, sealed e wishlist → niente.
// La pagina Location, con i suoi contenitori: prova-location.js.
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const { controlla, uguale, chiudi } = require('./lib/verifica');
const { lancia } = require('./lib/sito-finto');
const { apriInserimento } = require('./lib/inserimento-finto');

const FINTI = `
  window.__visti = []; window.__aggiornamenti = []; window.__breve = [];
  function avvisoBreve(t, o) { window.__breve.push({ t: String(t), o }); }
  async function chiediConferma() { return true; }
  function _collAperta() { return true; }
  function collezioneRender(righe) { window.__visti = righe.map(c => c.name); }
  async function cardsUpdateLocationSecondariaBatch(ids, valore) {
    window.__aggiornamenti.push({ ids: ids.map(String), valore: valore || null });
    carteReali.forEach(c => { if (c.tabella === 'carte' && ids.map(String).includes(String(c.id))) c.locationSecondaria = valore || ''; });
    return { error: null };
  }
  async function caricaCarteReali() {}
`;

(async () => {
  const browser = await lancia();
  const { pg, errori } = await apriInserimento(browser, FINTI, { risposte: {
    location: [{ nome: 'Binder 1' }, { nome: 'Scatola' }, { nome: '?' }], contenitori: [{ nome: 'Binder Scambi' }, { nome: 'Toploader' }],
  } });
  await pg.waitForFunction(() => document.querySelectorAll('#selectLocation2Comune option').length > 1);

  // ---------- Inserimento ----------
  const ins = await pg.evaluate(async () => {
    const out = {}, tabella = document.getElementById('entryTableBody');
    out.opzioniComune2 = [...document.querySelectorAll('#selectLocation2Comune option')].map(o => o.value);
    tabella.innerHTML = '';
    addNewEntryRow({ name: 'Carta A', loc: 'Binder 1', loc2: 'Toploader' });
    addNewEntryRow({ name: 'Carta B', loc: 'Binder 1', loc2: 'Binder Scambi' });
    addNewEntryRow({ name: 'Carta C', loc: '?' });
    const righe = insRighe();
    out.opzioniRiga2 = [...righe[2].querySelectorAll('td.ins-td-loc2 option')].map(o => o.value);
    out.sommarioA = righe[0].querySelector('.ins-sommario').textContent;
    righe[2].querySelector('td.ins-td-note input').value = 'nota C';
    saveEntryDraft();
    out.bozza = JSON.parse(prefEntryDraftGet(_insUtente)).carte.map(r => r.loc2);
    restoreEntryDraft();
    out.dopoRipristino = insRighe().map(tr => tr.querySelector('td.ins-td-loc2 select').value);
    await salvaCarteReali();
    out.perRiga = window.__coda.map(r => ({ nome: r.nome, location: r.location, location_secondaria: r.location_secondaria, nota: r.nota }));

    window.__coda = [];
    tabella.innerHTML = '';
    addNewEntryRow({ name: 'Carta D', loc: 'Scatola', loc2: 'Binder Scambi' });
    addNewEntryRow({ name: 'Carta E', loc: 'Binder 1' });
    document.getElementById('selectLocation2Comune').value = 'Toploader';
    await salvaCarteReali();
    out.comune = window.__coda.map(r => ({ nome: r.nome, location: r.location, location_secondaria: r.location_secondaria }));

    window.__coda = [];
    impostaDestinazioneInserimento('wishlist');
    tabella.innerHTML = '';
    addNewEntryRow({ name: 'Carta W', loc2: 'Toploader' });
    document.getElementById('selectLocation2Comune').value = 'Toploader';
    await salvaCarteReali();
    out.wishlist = window.__coda.map(r => ({ location: r.location, location_secondaria: r.location_secondaria }));
    impostaDestinazioneInserimento('collezione');
    return out;
  });
  uguale('"Contenitore per tutte": l\'elenco dei contenitori (non le location)', ins.opzioniComune2, ['', 'Binder Scambi', 'Toploader']);
  uguale('"Contenitore" sulla riga: "nessuno" in cima, poi i contenitori', ins.opzioniRiga2, ['', 'Binder Scambi', 'Toploader']);
  controlla('sommario della riga col contenitore', /Binder 1 · 📦 Toploader/.test(ins.sommarioA), ins.sommarioA);
  uguale('la bozza ricorda il contenitore', ins.bozza, ['Toploader', 'Binder Scambi', '']);
  uguale('e lo rimette dopo il ripristino, con una riga vuota in fondo', ins.dopoRipristino, ['Toploader', 'Binder Scambi', '', '']);
  uguale('per riga: contenitore inviato, facoltativo', ins.perRiga, [
    { nome: 'Carta A', location: 'Binder 1', location_secondaria: 'Toploader', nota: null },
    { nome: 'Carta B', location: 'Binder 1', location_secondaria: 'Binder Scambi', nota: null },
    { nome: 'Carta C', location: null, location_secondaria: null, nota: 'nota C' },
  ]);
  uguale('"per tutte" vince sulla riga', ins.comune, [
    { nome: 'Carta D', location: 'Scatola', location_secondaria: 'Toploader' },
    { nome: 'Carta E', location: 'Binder 1', location_secondaria: 'Toploader' },
  ]);
  uguale('Wishlist: niente contenitore', ins.wishlist, [{ location: 'WISHLIST', location_secondaria: null }]);

  // ---------- Filtro della Collezione ----------
  const filtro = await pg.evaluate(() => {
    carteReali = [
      { id: 1, tabella: 'carte', stato: 'collezione', name: 'Uno', code: '', lang: 'IT', location: 'Binder 1', locationSecondaria: '' },
      { id: 2, tabella: 'carte', stato: 'collezione', name: 'Due', code: '', lang: 'IT', location: 'Scatola', locationSecondaria: 'Toploader' },
      { id: 3, tabella: 'carte', stato: 'collezione', name: 'Tre', code: '', lang: 'IT', location: 'Scatola', locationSecondaria: '' },
      { id: 5, tabella: 'carte', stato: 'collezione', name: 'Cinque', code: '', lang: 'IT', location: 'Binder 1', locationSecondaria: 'Toploader', price: 2, qty: 1 },
      { id: 4, tabella: 'wishlist', stato: 'wishlist', name: 'Quattro', code: '', lang: 'IT', location: '' },
    ];
    _filtriTipo.wishlist = true;
    _popolaFiltriCollezione();
    const loc = document.getElementById('filterLocation'), cont = document.getElementById('filterContenitore');
    const voci = [loc, cont].map(s => [...s.options].map(o => `${o.value}: ${o.textContent}`));
    const per = (l, c = '') => { loc.value = l; cont.value = c; filterTable(); return window.__visti.slice(); };
    const out = { voci, loc: per('Binder 1'), cont: per('', 'Toploader'), entrambi: per('Binder 1', 'Toploader'), senza: per('', '__senza__'), tutte: per('') };
    _filtriTipo.wishlist = false;
    out.senzaWishlist = per('');
    _filtriTipo.wishlist = true;

    // La carta cambia posto: le voci si riscrivono solo se l'elenco è cambiato, e una scelta sparita torna a «tutti».
    per('Scatola', 'Toploader');
    const prima = loc.options[1];
    _popolaFiltriCollezione();
    out.ferme = loc.options[1] === prima && loc.value === 'Scatola';
    const tutte = carteReali;
    carteReali = tutte.filter(c => c.location !== 'Scatola');
    _popolaFiltriCollezione();
    out.sparita = [loc.value, cont.value, loc.options.length];
    carteReali = tutte;
    return out;
  });
  uguale('le voci dei due filtri', filtro.voci, [[': Tutte le Location', 'Binder 1: Binder 1', 'Scatola: Scatola'], [': Tutti i contenitori', '__senza__: Senza contenitore', 'Toploader: 📦 Toploader']]);
  controlla('se l\'elenco non cambia la tendina non si tocca', filtro.ferme);
  uguale('una location che non c\'è più: il filtro torna a tutte', filtro.sparita, ['', 'Toploader', 2]);
  uguale('filtro Location "Binder 1": solo la location (il contenitore non conta)', filtro.loc, ['Uno', 'Cinque']);
  uguale('filtro Contenitore "Toploader": carte di più location', filtro.cont, ['Due', 'Cinque']);
  uguale('Location + Contenitore insieme', filtro.entrambi, ['Cinque']);
  uguale('"Senza contenitore": solo carte, senza contenitore', filtro.senza, ['Uno', 'Tre']);
  uguale('nessun filtro: tutte, e la wishlist solo se accesa', [filtro.tutte, filtro.senzaWishlist], [['Uno', 'Due', 'Tre', 'Cinque', 'Quattro'], ['Uno', 'Due', 'Tre', 'Cinque']]);

  // ---------- Selezione multipla ----------
  const sel = await pg.evaluate(async () => {
    window.__aggiornamenti = []; window.__breve = [];
    await _impostaLocationSecondariaSelezionate([{ id: '1', tabella: 'carte' }, { id: '2', tabella: 'carte' }, { id: '4', tabella: 'wishlist' }], 'Binder Scambi');
    const dopo = carteReali.filter(c => c.tabella === 'carte').map(c => c.locationSecondaria);
    const primo = window.__aggiornamenti.slice();
    await window.__breve[0].o.azione.fn();
    const annullato = carteReali.filter(c => c.tabella === 'carte').map(c => c.locationSecondaria);
    window.__avvisi = [];
    await _impostaLocationSecondariaSelezionate([{ id: '4', tabella: 'wishlist' }], 'Scatola');
    return { primo, dopo, annullato, soloWishlist: window.__avvisi.slice() };
  });
  uguale('selezione: una sola scrittura, solo le carte (Wishlist saltata)', sel.primo, [{ ids: ['1', '2'], valore: 'Binder Scambi' }]);
  uguale('selezione: contenitore messo', sel.dopo, ['Binder Scambi', 'Binder Scambi', '', 'Toploader']);
  uguale('"Annulla": torna com\'era (nessuno e "Toploader")', sel.annullato, ['', 'Toploader', '', 'Toploader']);
  controlla('solo righe Wishlist: avviso e nessuna scrittura', sel.soloWishlist.length === 1 && /Wishlist/.test(sel.soloWishlist[0]), sel.soloWishlist);

  // ---------- Import CSV ----------
  const csv = await pg.evaluate(() => {
    const mappa = _importCsvMappaAuto(['Nome', 'Location', 'Contenitore']);
    const mappa2 = _importCsvMappaAuto(['name', 'box', 'dove']);
    const tabella = [['Nome', 'Location', 'Contenitore'], ['Carta 1', 'Binder 1', 'Toploader'], ['Carta 2', 'Binder 1', 'binder 1'], ['Carta 3', '', '?']];
    const prova = (tipo, dest) => {
      _impCsv = { tabella, mappa: mappa.slice(), tipo, dest, saltaGia: false };
      _importCsvValuta();
      return _impCsv.righe.map(r => r.db.location_secondaria);
    };
    return { mappa, mappa2, carte: prova('carta', 'collezione'), wish: prova('carta', 'wishlist'), sealed: prova('sealed', 'collezione') };
  });
  uguale('CSV: intestazione "Contenitore" riconosciuta', csv.mappa, ['nome', 'location', 'location_secondaria']);
  uguale('CSV: anche "box"', csv.mappa2, ['nome', 'location_secondaria', 'location']);
  uguale('CSV carte: contenitore (anche col nome di una location); "?" → niente', csv.carte, ['Toploader', 'binder 1', null]);

  uguale('CSV wishlist: niente', csv.wish, [null, null, null]);
  uguale('CSV sealed: niente', csv.sealed, [null, null, null]);

  controlla('nessun errore nella pagina', errori.length === 0, errori);
  await browser.close();
  chiudi();
})().catch(e => { console.error(e); process.exit(1); });

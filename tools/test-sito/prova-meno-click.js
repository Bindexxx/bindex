// Meno click (30/11/2026): index.html vero in Chromium; finti solo catalogo, coda e salvataggi.
//   - Inserimento: aprendo la pagina il cursore è nel primo campo nome vuoto (anche sealed);
//   - suggerimenti: ↓/↑ evidenziano le tessere (carte e sealed), Invio sceglie quella evidenziata
//     e passa alla riga dopo; senza tessera evidenziata Invio fa come prima;
//   - Ctrl+Invio salva da qualsiasi campo; non con una finestra aperta;
//   - Scambio: una copia → un click la offre / la toglie senza finestra; più copie → finestra già a 1
//     col cursore nel campo, Invio salva.
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const { controlla, uguale, chiudi } = require('./lib/verifica');
const { lancia } = require('./lib/sito-finto');
const { apriInserimento } = require('./lib/inserimento-finto');

const B = 'https://www.cardmarket.com/it/Pokemon/Products/Singles/';
const FINTI = `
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
  async function sealedCatalogoCerca() {
    return { data: [{ id_prodotto: 1, nome: 'ETB Uno', categoria: 'etb', url: 'https://x/uno' }, { id_prodotto: 2, nome: 'ETB Due', categoria: 'etb', url: 'https://x/due' }], error: null, count: 2 };
  }
  // i salvataggi si contano, senza mandare niente
  window.__salvataggi = 0; window.__scambi = [];
  async function _applicaQuantitaScambio(id, q) { window.__scambi.push(['carta', id, q]); _quantitaOfferteScambio[id] = q; }
  async function _applicaQuantitaScambioSealed(id, q) { window.__scambi.push(['sealed', id, q]); }
`;

(async () => {
  const browser = await lancia();
  const { pg, errori, campo } = await apriInserimento(browser, FINTI);
  pg.setDefaultTimeout(8000);
  // a che riga è il cursore (da 0), se è nel campo del nome
  const cursore = () => pg.evaluate(() => insRighe().findIndex(tr => _insCampoNome(tr) === document.activeElement));
  const aspettaCursore = (riga) => pg.waitForFunction((r) => insRighe().findIndex(tr => _insCampoNome(tr) === document.activeElement) === r, riga).then(() => true, () => false);
  const finestra = (aperta) => pg.evaluate((a) => { document.getElementById('scambioQuantitaModal').style.display = a ? 'flex' : 'none'; }, aperta);
  const tessere = (quante) => pg.waitForFunction((n) => document.querySelectorAll('.ins-sugg-riga .sel-carta').length === n, quante).then(() => true, () => false);
  const evidenziata = () => pg.evaluate(() => [...document.querySelectorAll('.ins-sugg-riga .sel-carta')].findIndex(b => b.classList.contains('sel-evid')));
  const daCapo = (...righe) => pg.evaluate((rr) => {
    document.activeElement.blur();
    (_insSealed() ? document.getElementById('entryTableBodySealed') : document.getElementById('entryTableBody')).innerHTML = '';
    rr.forEach(r => (_insSealed() ? addNewEntryRowSealed : addNewEntryRow)(r));
  }, righe);

  // ── Cursore nel campo
  controlla('aprendo Inserimento il cursore è già nel campo', await aspettaCursore(0), await cursore());
  await daCapo({ name: 'già scritta' }, {}, {});
  await pg.evaluate(() => insFocusPrimoCampo());
  controlla('con una riga già scritta: nel primo campo vuoto', await aspettaCursore(1), await cursore());
  await pg.evaluate(() => impostaTipoInserimento('sealed'));
  controlla('passando a Sealed: nel primo campo di quella tabella', await pg.waitForFunction(() => document.activeElement.closest('#entryTableBodySealed') !== null).then(() => aspettaCursore(0), () => false), await cursore());
  await pg.evaluate(() => impostaTipoInserimento('carta'));
  await pg.waitForFunction(() => document.activeElement.closest('#entryTableBody') !== null);
  await pg.evaluate(() => document.activeElement.blur());
  await finestra(true);
  await pg.evaluate(() => insFocusPrimoCampo());
  await pg.waitForTimeout(200);
  uguale('con una finestra aperta il cursore non si sposta', await pg.evaluate(() => document.activeElement.tagName), 'BODY');
  await finestra(false);

  // ── Frecce e Invio sui suggerimenti delle carte
  await daCapo({}, {});
  await campo().pressSequentially('asc080');
  controlla('il pannello mostra 3 carte', await tessere(3));
  const giro = [];
  for (const tasto of ['ArrowDown', 'ArrowDown', 'ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown']) { await campo().press(tasto); giro.push(await evidenziata()); }
  uguale('↓ evidenzia la prima e poi la seconda, ↑ dalla prima torna all\'ultima', giro, [0, 1, 0, 2, 0, 1]);
  await campo().press('Enter');
  uguale('Invio sceglie quella evidenziata, chiude il pannello e passa alla riga dopo', [await pg.evaluate(() => [_insBloccoRiga(insRighe()[0])?.variante, document.querySelectorAll('.ins-sugg-riga').length]), await cursore()], [['holo', 0], 1]);

  await daCapo({}, {});
  await campo().pressSequentially('asc080');
  await tessere(3);
  await campo().press('Enter');
  uguale('senza tessera evidenziata Invio fa come prima: niente scelta, riga dopo', [await pg.evaluate(() => _insBloccoRiga(insRighe()[0])), await cursore()], [null, 1]);

  // ── Lo stesso con i sealed
  await pg.evaluate(() => impostaTipoInserimento('sealed'));
  await daCapo({}, {});
  const prodotto = pg.locator('#entryTableBodySealed tr:not(.ins-sugg-riga) td:nth-child(1) > input').first();
  await prodotto.pressSequentially('etb');
  controlla('sealed: il pannello mostra i 2 prodotti', await tessere(2));
  await prodotto.press('ArrowDown');
  await prodotto.press('ArrowDown');
  const secondo = await pg.evaluate(() => [document.querySelector('.sel-carta.sel-evid b').textContent, document.querySelectorAll('.sel-carta b')[1].textContent]);
  await prodotto.press('Enter');
  uguale('sealed: ↓↓ evidenziano il secondo prodotto, Invio lo sceglie e passa alla riga dopo', [secondo[0] === secondo[1], await pg.evaluate(() => ssBloccoRiga(insRighe()[0])?.nome) === secondo[1], await cursore()], [true, true, 1]);
  await daCapo({ name: 'mazzo inventato' }, {});
  await prodotto.press('Enter');
  uguale('sealed: senza proposte Invio va alla riga sotto', await cursore(), 1);
  await pg.evaluate(() => impostaTipoInserimento('carta'));

  // ── Ctrl+Invio salva
  await pg.evaluate(() => { window.salvaCarteReali = async () => { window.__salvataggi++; }; });
  const nota = pg.locator('#entryTableBody td.ins-td-note input').first(), salvati = () => pg.evaluate(() => window.__salvataggi);
  await nota.press('Control+Enter');
  const conti = [await salvati()];
  await nota.press('Enter');
  conti.push(await salvati());
  await nota.evaluate((x) => x.focus());
  await finestra(true);
  await pg.keyboard.press('Control+Enter');
  conti.push(await salvati());
  await finestra(false);
  uguale('Ctrl+Invio salva da un campo qualsiasi; non il solo Invio, né con una finestra aperta', conti, [1, 1, 1]);

  // ── Scambio
  await pg.evaluate(() => {
    carteReali = [{ id: 'c1', name: 'Una sola', qty: 1, tabella: 'carte' }, { id: 'c3', name: 'Tre copie', qty: 3, tabella: 'carte' }];
    prodottiSealedReali = [{ id: 's1', name: 'Box', qty: 1 }];
    _scaffaliElenco = [{ id: 'scambio', tipo: 'scambio' }];
    apriModaleQuantitaScambio('c1');
    apriModaleQuantitaScambio('c1');
  });
  await pg.evaluate(() => apriModaleQuantitaScambioSealed('s1'));
  uguale('una copia: un click la offre, un altro la toglie, senza finestra; sealed uguale', [await pg.evaluate(() => window.__scambi), await pg.evaluate(() => getComputedStyle(document.getElementById('scambioQuantitaModal')).display)], [[['carta', 'c1', 1], ['carta', 'c1', 0], ['sealed', 's1', 1]], 'none']);
  await pg.evaluate(() => apriModaleQuantitaScambio('c3'));
  controlla('più copie: finestra col cursore nel campo', await pg.waitForFunction(() => document.activeElement.id === 'scambioQuantitaInput').then(() => true, () => false));
  uguale('…già a 1', await pg.locator('#scambioQuantitaInput').inputValue(), '1');
  await pg.locator('#scambioQuantitaInput').fill('2');
  await pg.keyboard.press('Enter');
  uguale('…e Invio salva', await pg.evaluate(() => window.__scambi[3]), ['carta', 'c3', 2]);

  uguale('nessun errore nella pagina', errori, []);
  await browser.close();
  chiudi();
})().catch(e => { console.error(e); process.exit(1); });

// Scaffali, Doppioni, Condividi e wishlist sealed (1/1/2027): index.html vero in Chromium, con un database finto in memoria.
//   - chi non ha Vetrina e Scambio li riceve; un prodotto senza nome si riconosce dal codice;
//   - l'ordine a mano si salva in una richiesta, solo per chi ha cambiato posto; se non riesce torna com'era;
//   - la spunta in «Aggiungi o togli prodotti» e «Pubblico» dicono quello che è salvato davvero;
//   - su PC l'elenco a sinistra segue le modifiche; sul telefono riaprendo la pagina si torna all'elenco;
//   - «Offri in Scambio» dalla scheda di un sealed funziona anche se Scaffali e Sealed non sono mai stati aperti;
//   - Doppioni: versioni diverse, sigillate e non, box rovinati e integri non si sommano;
//   - scaffali, binder, Condividi e wishlist sealed che non si leggono: lo dicono, e si può riprovare.
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const { IO, carta, lancia, apriSito, tabella } = require('./lib/sito-finto');
const { controlla, uguale, chiudi } = require('./lib/verifica');

const sealed = (id, nome, qty, prezzo, altro) => ({ id, nome, codice: null, qty, prezzo, owner_id: IO.id, stato: 'collezione', lingua: 'IT', integrita_packaging: 'sigillato_integro', created_at: new Date().toISOString(), ...altro });
const nuovo = () => ({
  scaffali: [{ id: 's1', owner_id: IO.id, tipo: 'libero', nome: 'Armadio', stato_pubblicazione: 'privato' }],
  prodotti_sealed: [sealed('p1', 'ETB', 3, 50), sealed('p2', 'Box', 1, 120), sealed('p3', null, 1, 20, { codice: 'TIN-7' }), sealed('p4', 'Bustina', 1, 5)],
  scaffale_prodotti: ['p1', 'p2', 'p3'].map((prodotto_id, i) => ({ owner_id: IO.id, scaffale_id: 's1', prodotto_id, quantita_offerta: 0, ordine: null, aggiunta_il: `2026-12-0${i + 1}T10:00:00Z` })),
  carte: [carta(1)], wishlist_sealed: [{ id: 'w1', owner_id: IO.id, nome: 'ETB Mew', qty: 1, prezzo_obiettivo: 60 }], binders: [], binder_carte: [], location: [],
});

async function apri(browser, db, viewport, altro = {}) {
  const guaste = new Set();
  const sito = await apriSito(browser, 'index.html', { dentro: true, guaste, contesto: { viewport, ...altro }, risposte: Object.fromEntries(Object.keys(db).map(t => [t, tabella(db, t)])) });
  const { pg } = sito;
  await pg.waitForFunction((n) => typeof carteReali !== 'undefined' && carteReali.length === n && prodottiSealedReali.length > 0, db.carte.length, { timeout: 15000 });
  const testo = (s) => pg.evaluate((s) => (document.querySelector(s)?.textContent || '').replace(/\s+/g, ' ').trim(), s);
  return { ...sito, guaste, testo,
    testi: (s) => pg.$$eval(s, l => l.map(x => x.textContent.replace(/\s+/g, ' ').trim())),
    vai: (p) => pg.evaluate((p) => { apriDettaglioWidget(p, null); }, p),
    attendi: (s, frase) => pg.waitForFunction(([s, f]) => (document.querySelector(s)?.textContent || '').replace(/\s+/g, ' ').includes(f), [s, frase], { timeout: 5000 }),
    // l'avviso che compare, e lo chiude
    avviso: async () => { await pg.waitForSelector('.avviso-bolla', { timeout: 5000 }); const t = await testo('.avviso-bolla .avviso-testo'); await pg.evaluate(() => document.querySelectorAll('.avviso-bolla').forEach(b => b.remove())); return t; } };
}

(async () => {
  const browser = await lancia();
  const PC = { width: 1366, height: 860 };
  {
    const db = nuovo(), { pg, errori, chiamate, chiudi: chiudiSito, guaste, testo, testi, vai, attendi, avviso } = await apri(browser, db, PC);
    const elenco = async () => Object.fromEntries((await pg.$$eval('#scaffaliContenitoriGrid .sc-riga', l => l.map(r => [r.querySelector('b').textContent.trim(), r.querySelector('span').textContent]))));
    const prodotti = () => testi('#scaffaleContenutoGrid .sc-prod-nome');
    const ordine = () => db.scaffale_prodotti.filter(r => r.scaffale_id === 's1').sort((a, b) => a.ordine - b.ordine).map(r => r.prodotto_id);
    const salvate = () => chiamate.splice(0).filter(([c]) => c === 'POST scaffale_prodotti').map(([, righe]) => righe.map(r => [r.prodotto_id, r.ordine]));

    // ── Offri in Scambio senza aver mai aperto Scaffali
    await pg.evaluate(() => { _scaffaliElenco = []; _scaffaliRighe = []; apriModificaSealed('p4'); });
    await pg.click('#btnOffriScambioSealed');
    await attendi('#btnOffriScambioSealed', 'In Scambio: 1');
    const scambio = db.scaffali.find(s => s.tipo === 'scambio');
    uguale('«Offri in Scambio» dalla scheda: lo scaffale Scambio nasce lì, col pezzo offerto', db.scaffale_prodotti.filter(r => r.prodotto_id === 'p4').map(r => [r.scaffale_id === scambio.id, r.quantita_offerta]), [[true, 1]]);
    await pg.evaluate(() => chiudiModificaSealed());

    // ── Lettura
    guaste.add('scaffale_prodotti');
    await vai('scaffali');
    await attendi('#scaffaliContenitoriGrid', 'Non riesco a leggere gli scaffali');
    guaste.clear();
    await pg.click('#scaffaliContenitoriGrid button:has-text("Riprova")');
    await attendi('#scaffaliContenitoriGrid', 'Armadio');
    uguale('elenco, con Vetrina e Scambio', [await testo('#scaffaliRiepilogo'), await elenco()], ['3 scaffali', { Armadio: '3 prodotti · 290,00 € · privato', Vetrina: '0 prodotti · privato', Scambio: '1 prodotto offerto · 5,00 € · sempre pubblico' }]);
    await pg.click('.sc-riga:has-text("Armadio")');
    uguale('un prodotto senza nome si vede col codice', await prodotti(), ['ETB', 'Box', 'TIN-7']);

    // ── L'ordine a mano
    await pg.click('#btnScaffaleModifica');
    chiamate.length = 0;
    await pg.evaluate(() => { scaffaleSposta('p1', 1); scaffaleSposta('p1', 1); });
    uguale('due tocchi: l\'ordine cambia subito', await prodotti(), ['Box', 'TIN-7', 'ETB']);
    await pg.evaluate(() => _scaFila);
    uguale('…e si salva in una richiesta', [salvate(), ordine()], [[[['p1', 3], ['p2', 1], ['p3', 2]]], ['p2', 'p3', 'p1']]);
    await pg.click('.sc-prod:has-text("ETB") [aria-label="Sposta prima"]');
    await pg.evaluate(() => _scaFila);
    uguale('poi solo chi ha cambiato posto', [salvate(), ordine()], [[[['p1', 2], ['p3', 3]]], ['p2', 'p1', 'p3']]);
    guaste.add('scaffale_prodotti');
    await pg.click('.sc-prod:has-text("ETB") [aria-label="Sposta prima"]');
    uguale('ordine non salvato: lo dice, e torna com\'era', [/Ordine non salvato/.test(await avviso()), await prodotti()], [true, ['Box', 'ETB', 'TIN-7']]);

    // ── Aggiungi o togli prodotti
    await pg.click('#btnApriModaleAssegnaProdotti');
    const casella = '#scaffaleAssegnaProdottiLista label:has-text("Bustina") input';
    await pg.click(casella);
    uguale('spunta non salvata: lo dice, e torna vuota', [/Prodotto non aggiunto/.test(await avviso()), await pg.isChecked(casella)], [true, false]);
    guaste.clear();
    await pg.click(casella);
    await attendi('#scaffaleDettaglioSotto', '4 prodotti');
    uguale('…poi è salvata, e l\'elenco a sinistra lo sa', [await pg.isChecked(casella), (await elenco()).Armadio], [true, '4 prodotti · 295,00 € · privato']);
    await pg.evaluate(() => chiudiModaleAssegnaProdotti());

    // ── Pubblico
    guaste.add('scaffali');
    await pg.evaluate(() => document.getElementById('scaffalePubblicazioneCheckbox').click());
    uguale('pubblicazione non salvata: lo scaffale resta privato', [/rimasto privato/.test(await avviso()), await pg.isChecked('#scaffalePubblicazioneCheckbox'), (await elenco()).Armadio], [true, false, '4 prodotti · 295,00 € · privato']);
    guaste.clear();
    await pg.evaluate(() => document.getElementById('scaffalePubblicazioneCheckbox').click());
    await attendi('.sc-riga[data-id="s1"]', 'pubblico');
    uguale('…salvata: si vede anche nell\'elenco', (await elenco()).Armadio, '4 prodotti · 295,00 € · pubblico');

    // ── Modificare un prodotto da qui
    await pg.evaluate(() => scaffaleToggleModifica());
    await pg.click('.sc-prod:has-text("Box")');
    await pg.fill('#editSealedPrezzo', '200');
    await pg.click('#btnSalvaModificaSealed');
    await attendi('#scaffaleDettaglioSotto', '375,00 €');
    uguale('un prezzo cambiato si vede subito, anche nell\'elenco', (await elenco()).Armadio, '4 prodotti · 375,00 € · pubblico');

    await pg.click('.sc-riga:has-text("Scambio")');
    uguale('in Scambio non si riordina a mano: è acceso «nome»', await pg.$$eval('#scaffaleOrdineChips .pg-filtro', l => l.filter(c => c.style.display !== 'none').map(c => c.dataset.ord + (c.classList.contains('attivo') ? '*' : ''))), ['nome*', 'tipo', 'valore']);

    // ── Binder, Condividi e wishlist sealed che non si leggono
    guaste.add('binders');
    await pg.evaluate(() => { _bindersElenco = []; });
    await vai('binder');
    await attendi('#bindersContenitoriGrid', 'Non riesco a leggere i binder');
    await vai('condividi');
    await attendi('#condividiLista', 'Non riesco a leggere i binder e gli scaffali');
    guaste.clear();
    await pg.click('#condividiLista button:has-text("Riprova")');
    await attendi('#condividiLista', 'Armadio');
    controlla('Condividi: Riprova mostra binder e scaffali', /Il mio binder/.test(await testo('#condividiLista')) && /cos(a|e) pubblic/.test(await testo('#condividiRiepilogo')), await testo('#condividi'));
    guaste.add('wishlist_sealed');
    await pg.evaluate(() => { _wishlistSealedCaricato = false; });
    await vai('wishlist');
    await pg.click('.wl-segbtn[data-tab="sealed"]:visible');
    await attendi('#wishlistSealedElenco', 'Non riesco a leggere i sealed della wishlist');
    guaste.clear();
    await pg.click('#wishlistSealedElenco button:has-text("Riprova")');
    await attendi('#wishlistSealedElenco', 'ETB Mew');

    uguale('nessun errore nella pagina', errori, []);
    await chiudiSito();
  }
  {
    // ── Telefono: si riapre sull'elenco
    const { pg, errori, chiudi: chiudiSito, guaste, testo, vai, attendi } = await apri(browser, nuovo(), { width: 390, height: 844 }, { isMobile: true, hasTouch: true });
    const vista = () => pg.evaluate(() => ['scaffaliElencoVista', 'scaffaleDettaglioWrap'].map(id => !!document.getElementById(id).offsetParent));
    await vai('scaffali');
    await attendi('#scaffaliContenitoriGrid', 'Armadio');
    await pg.click('.sc-riga:has-text("Armadio")');
    uguale('telefono: uno scaffale aperto prende tutta la pagina', await vista(), [false, true]);
    guaste.add('scaffale_prodotti');
    await vai('sealed'); await vai('scaffali');
    await attendi('#scaffaliContenitoriGrid', 'Non riesco a leggere gli scaffali');
    uguale('…riaprendo la pagina si torna all\'elenco, anche se non si legge', await vista(), [true, false]);
    guaste.clear();
    await pg.click('#scaffaliContenitoriGrid button:has-text("Riprova")');
    await pg.click('.sc-riga:has-text("Armadio")');
    await pg.click('#btnScaffaleModifica');
    uguale('…e i comandi funzionano', await testo('#btnScaffaleModifica'), 'Fatto');
    uguale('nessun errore sul telefono', errori, []);
    await chiudiSito();
  }
  {
    // ── Doppioni
    const db = nuovo(), url = (v) => `https://www.cardmarket.com/it/Pokemon/Products/Singles/Paldea-Evolved/Mew-${v}?language=5`;
    const mew = (i, altro) => carta(i, { nome: 'Mew', codice: 'PAL 1', prezzo: 10, ...altro });
    db.carte = [mew(1, { url: url('V1') }), mew(2, { url: url('V1') }), mew(3, { url: url('V2') }), mew(4, { url: url('V2'), qty: 2, prezzo: 30 }), mew(5, { sigillata_originale: true }), mew(6, { sigillata_originale: true }), mew(7, { condizione: 'EX' }), carta(8, { qty: 2, prezzo: 7 })];
    db.prodotti_sealed = [sealed('p1', 'ETB', 1, 50), sealed('p2', 'ETB', 1, 40), sealed('p3', 'ETB', 1, 50, { integrita_packaging: 'danneggiato' })];
    const { pg, errori, chiudi: chiudiSito, testi, testo, vai, attendi } = await apri(browser, db, PC);
    await vai('doppioni');
    await attendi('#doppioniRiepilogo', 'carte doppie');
    uguale('versioni diverse, sigillate e non, condizioni diverse: gruppi diversi', (await pg.$$eval('#doppioniGriglia .dp-riga', l => l.map(r => [r.querySelector('b').textContent, r.querySelector('.dp-badge').textContent, r.querySelector('.dp-riga-destra').textContent].join(' ')))).sort(),
      ['Carta 8 ×2 · 1 in più 14,00 €7,00 € cad.', 'Mew ×2 · 1 in più 20,00 €10,00 € cad.', 'Mew ×2 · 1 in più 20,00 €10,00 € cad.', 'Mew ×3 · 2 in più 70,00 €23,33 € cad.']);
    await pg.click('#doppioniToggleModalita .dp-seg-voce[data-mod="box"]');
    await attendi('#doppioniRiepilogo', 'box doppio');
    uguale('box: quello rovinato non si somma, il valore è di quelli che ci sono', [await testi('#doppioniGriglia .dp-riga b'), await testo('#doppioniRiepilogo')], [['ETB', '90,00 €'], '1 box doppio · 1 copia in più · valore extra 45,00 €']);
    uguale('nessun errore nei Doppioni', errori, []);
    await chiudiSito();
  }
  await browser.close();
  chiudi();
})().catch((e) => { console.error('CRASH', e); process.exit(1); });

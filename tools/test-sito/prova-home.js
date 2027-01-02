// Comandi della home (1/1/2027): index.html vero in Chromium, database finto.
//   - una Vetrina senza carta, o con una carta che non c'è più, apre la ricerca; con la carta scelta apre quella;
//   - con più pagine i puntini si vedono tutti, di giorno e di notte, e si riconosce quello della pagina aperta;
//   - nella ricerca in alto l'etichetta della Wishlist ha il suo sfondo;
//   - due tocchi veloci aprono una pagina sola, toccando due tessere si apre l'ultima; i pulsanti di una tessera portano dove dicono;
//   - la home si riscrive solo se è cambiato qualcosa, e cambiare colori o misura non chiede niente al database;
//   - una tessera non letta tiene il numero di prima; tornando sulla home si vede subito quello che è cambiato;
//   - «Riproduci la cattura» non tocca le preferenze salvate.
// Spostare, ridimensionare e aggiungere: prova-home-modifica.js.
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const { controlla, uguale, chiudi } = require('./lib/verifica');
const { IO, apriSito, carta, lancia, tabella } = require('./lib/sito-finto');

const widget = (id, instanceId, altro = {}) => ({ id, instanceId, visibile: true, size: '2x2', mini: false, cartaId: null, pagina: 0, v: 2, ...altro });
const HOME = [widget('ultima_carta', 'vuota'), widget('ultima_carta', 'tolta', { cartaId: 'non-c-e' }), widget('prezzi', 'prezzi', { size: '3x2' }),
  widget('match', 'match', { size: '6x4' }), widget('binder', 'binder', { size: '4x2', pagina: 1 })];

(async () => {
  const browser = await lancia(), guaste = new Set();
  const binder = (id, tipo, nome, stato_pubblicazione) => ({ id, owner_id: IO.id, tipo, nome, stato_pubblicazione, creato_il: '2026-12-01T10:00:00Z' });
  const db = { binders: [binder('b1', 'scambio', 'Scambio', 'pubblico'), binder('b2', 'extra', 'Il mio binder', 'privato')] };
  const { pg, errori, chiamate } = await apriSito(browser, 'index.html', { dentro: true, guaste, contesto: { viewport: { width: 1280, height: 800 } }, risposte: {
    carte: [carta(1, { nome: 'Mew' }), carta(2, { nome: 'Pikachu' })], preferenze_utente: [{ layout_home_pc: HOME }], binders: tabella(db, 'binders'),
    wishlist: [{ id: 'w1', owner_id: IO.id, nome: 'Mewtwo', codice: 'OBF 9', qty: 1, lingua: 'IT', condizione: 'NM', url: null, prezzo: 10, created_at: '2026-12-01T10:00:00Z' }],
  } });
  const tessera = (id) => `.widget-tile[data-widget-id="${id}"]`;
  const siVede = (s) => pg.waitForSelector(s, { timeout: 5000 }).then(() => true, () => false);
  await pg.waitForSelector(tessera('binder'), { state: 'attached' });
  await pg.waitForFunction(() => carteReali.length === 3 && !_carteDaCache && !document.querySelector('.phone-accensione'));

  // Vetrina
  await pg.click(tessera('tolta'));
  controlla('Vetrina con una carta che non c\'è più: si sceglie un\'altra', await siVede('#vetrinaRicercaModal'));
  await pg.evaluate(() => _chiudiRicercaCartaVetrina());
  await pg.click(tessera('vuota'));
  controlla('Vetrina senza carta: si sceglie', await siVede('#vetrinaRicercaModal'));
  await pg.click('#vetrinaRicercaLista [title="Pikachu"]');
  await pg.waitForFunction((s) => /Pikachu/.test(document.querySelector(s).getAttribute('aria-label')), tessera('vuota'));
  await pg.evaluate(() => { window.aperte = []; apriFlipCardHome = (id) => { aperte.push(id); }; });
  await pg.click(tessera('vuota'));
  uguale('…e da lì la apre', await pg.evaluate(() => [aperte, document.getElementById('vetrinaRicercaModal').style.display]), [[carta(2).id], 'none']);

  // pagine
  for (const notte of [false, true]) {
    const sfondi = await pg.evaluate((notte) => {
      document.body.classList.toggle('dark-mode', notte);
      return [...document.querySelectorAll('.widget-puntino')].map(p => { p.style.transition = 'none'; return getComputedStyle(p).backgroundColor; });
    }, notte);
    controlla(`i puntini delle pagine si vedono ${notte ? 'di notte' : 'di giorno'}`, sfondi.length === 2 && sfondi[0] !== sfondi[1] && !sfondi.includes('rgba(0, 0, 0, 0)'), sfondi);
  }
  await pg.evaluate(() => document.body.classList.remove('dark-mode'));

  // ricerca in alto
  await pg.evaluate(() => apriRicercaGlobale());
  await pg.fill('#ricercaGlobaleInput', 'mew');
  const etichette = () => pg.evaluate(() => [...document.querySelectorAll('#ricercaGlobaleRisultati span')].filter(s => /^(Wishlist|Collezione)$/.test(s.textContent.trim())).map(s => [s.textContent.trim(), getComputedStyle(s).backgroundColor !== 'rgba(0, 0, 0, 0)']).sort());
  await pg.waitForFunction(() => /Mewtwo/.test(document.getElementById('ricercaGlobaleRisultati').textContent));
  uguale('ricerca: ogni etichetta ha il suo sfondo', await etichette(), [['Collezione', true], ['Wishlist', true]]);
  await pg.evaluate(() => chiudiRicercaGlobale());

  // toccare le tessere: quello che si apre
  await pg.evaluate(() => {
    window.pagine = [];
    const apre = apriDettaglioWidget, cattura = _ballGiocaCattura;
    apriDettaglioWidget = (id, evt) => { pagine.push(id); return apre(id, evt); };
    _ballGiocaCattura = (tile, ...altro) => { pagine.push('cattura'); return cattura(tile, ...altro); };
  });
  const inHome = () => pg.waitForFunction(() => !document.body.classList.contains('phone-detail-open') && !document.querySelector('.view-section.active') && !_tesseraToccata && !_renderHomeInCorso);
  const aperte = async () => {
    await pg.waitForFunction(() => pagine.some(p => p !== 'cattura') && !_tesseraToccata);
    await pg.evaluate(() => chiudiDettaglioWidget());
    await inHome();
    return pg.evaluate(() => pagine.splice(0));
  };
  await pg.dblclick(tessera('prezzi'));
  uguale('due tocchi veloci: la pagina si apre una volta', await aperte(), ['cattura', 'prezzi']);
  await pg.click(tessera('prezzi'));
  await pg.click(tessera('match') + ' .ball-testa');
  uguale('due tessere una dopo l\'altra: si apre l\'ultima', await aperte(), ['cattura', 'cattura', 'match']);
  await pg.evaluate(() => { CATALOGO_WIDGET.match.preview = () => ({ righe: ['3 corrispondenze'], azioni: 3, dati: { scambio: 1, wishlist: 2 } }); return renderWidgetHome(); });
  await pg.click(tessera('match') + ' button:text-is("Vedi Match")');
  uguale('«Vedi Match» porta subito ai Match', await aperte(), ['match']);

  // ridisegni: quante tessere si riscrivono, e quante richieste partono
  const fa = async (che, chiama) => {
    await pg.evaluate(() => { window.riscritte = 0; window.occhio = new MutationObserver(l => l.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1) riscritte += n.matches('.widget-tile') ? 1 : n.querySelectorAll('.widget-tile').length; }))); occhio.observe(document.getElementById('phoneWidgetPagine'), { childList: true, subtree: true }); });
    const prima = chiamate.length;
    await pg.evaluate(che);
    for (let i = 0; chiama && i < 400 && !chiamate.slice(prima).some(c => c[0] === chiama); i++) await new Promise(ok => setTimeout(ok, 20));
    const n = await pg.evaluate(() => { occhio.takeRecords().forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1) riscritte += n.matches('.widget-tile') ? 1 : n.querySelectorAll('.widget-tile').length; })); occhio.disconnect(); return riscritte; });
    return [n, chiamate.slice(prima).map(c => c[0])];
  };
  await pg.evaluate(() => renderWidgetHome());
  uguale('la home si aggiorna da sola e non è cambiato niente: non si riscrive', await fa(() => renderWidgetHome({ daSola: true })), [0, []]);
  const colore = () => pg.evaluate((s) => document.querySelector(s + ' stop').getAttribute('stop-color'), tessera('prezzi'));
  const viola = await colore();
  uguale('cambiare colore ridisegna le Pokéball, e sul database va solo il colore', [await fa(() => setColorePrincipale('#c62828'), 'POST imposta_colore_cornice'), await colore() === viola], [[5, ['POST imposta_colore_cornice']], false]);
  const larga = () => pg.evaluate((s) => document.querySelector(s).getBoundingClientRect().width, tessera('prezzi'));
  const stretta = await larga(), [, richieste] = await fa(() => { setDiametroWidget(120); homeRidisegna(); });
  controlla('…la misura cambia senza chiedere niente', await larga() > stretta && !richieste.length, [stretta, await larga(), richieste]);
  await pg.evaluate(() => { setDiametroWidget(90); homeRidisegna(); });

  // letture non riuscite, e cose appena cambiate
  const detta = (id) => pg.evaluate((s) => document.querySelector(s).getAttribute('aria-label'), tessera(id));
  const letta = await detta('binder');
  guaste.add('binders');
  await pg.evaluate(() => renderWidgetHome());
  const nonLetta = await detta('binder');
  guaste.clear();
  await pg.evaluate(() => renderWidgetHome({ daSola: true }));
  const riletta = await detta('binder');
  db.binders.push(binder('b3', 'extra', 'Da vendere', 'pubblico'));
  await pg.evaluate(() => { apriDettaglioWidget('sealed', null); });
  await pg.evaluate(() => chiudiDettaglioWidget());
  await inHome();
  uguale('Binders: non letta lo dice, al giro dopo torna, e un binder nuovo si vede subito tornando sulla home', [letta, nonLetta, riletta, await detta('binder')],
    ['Binders, 3 binder · 1 pubblico', 'Binders, —', 'Binders, 3 binder · 1 pubblico', 'Binders, 4 binder · 2 pubblici']);

  // «Riproduci la cattura» con l'animazione spenta: si vede, e resta spenta
  await pg.evaluate(() => { prefAnimCatturaSet(false); apriDettaglioWidget('impostazioni', null); });
  await pg.waitForFunction(() => document.querySelector('#impostazioni.active #impProvaCattura .pkdx-ball'));
  const mosse = () => pg.evaluate(() => document.querySelector('#impProvaCattura').getAnimations({ subtree: true }).length);
  const ferma = await mosse();
  await pg.evaluate(() => { _impProvaCattura(); });
  await pg.waitForFunction((n) => document.querySelector('#impProvaCattura').getAnimations({ subtree: true }).length > n, ferma);
  uguale('«Riproduci la cattura» si vede anche con l\'animazione spenta, e non la accende', await pg.evaluate(() => prefAnimCatturaGet()), false);

  uguale('nessun errore nella pagina', errori, []);
  await browser.close();
  chiudi();
})().catch((e) => { console.log('CRASH', e.stack); process.exit(1); });

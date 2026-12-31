// Le pagine che si aprono con un link (31/12/2026): binder, wishlist e scaffale pubblici, e la vecchia pagina dei sealed.
// Pagine vere in Chromium, Supabase finto (lib/sito-finto.js), da ospite.
//   - si usa ogni comando, col mouse, e si guarda che succeda quello che deve: niente è scritto nell'HTML, passa tutto
//     da utils/azioni.js;
//   - un onclick, un onerror o uno <script> infilati nella pagina non partono: la Content-Security-Policy li ferma;
//   - su un telefono e su un portatile niente resta sotto la barra col totale o fuori dallo schermo.
const { controlla, uguale, chiudi } = require('./lib/verifica');
const { IO, carta, lancia, apriSito } = require('./lib/sito-finto');

const LINK = '00000000-0000-4000-8000-0000000000bb';
const NOSTRE = 'https://xpfibrzsffurdlypxnrw.supabase.co/storage/v1/object/public/';
const PUNTO = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
// 12 oggetti: "Carta 00" ha la foto, "Carta 01" una foto che non arriva, "Carta 02" è tutta riservata; ce ne sono 2 di ognuno.
const oggetti = Array.from({ length: 12 }, (_, i) => carta(i, { nome: `Carta ${String(i).padStart(2, '0')}`, qty: 2, prezzo: 10, prezzo_obiettivo: 9, riservato: i === 2 ? 2 : 0,
  immagine: i < 2 ? `${NOSTRE}immagini-carte/${i ? 'manca' : 'bella'}.png` : null, set_espansione: 'Set', integrita_packaging: 'sigillato_integro' }));
const richiesta = [{ nome: 'Carta 00', quantita: 1, stato_riga: 'accettata', motivo_chiusura: null, prezzo: 10, immagine: oggetti[1].immagine, creato_il: '2026-12-30T10:00:00Z', proprietario_nickname: 'Uno' }];
const comuni = { invia_richiesta_ospite: 'RQ-7F3K-9QXT', leggi_richiesta_ospite: richiesta };
const binder = { ...comuni, leggi_binder_pubblico: oggetti, leggi_foto_carte: [{ tipo: 'fronte', storage_path: 'a/b.png' }, { tipo: 'retro', storage_path: 'a/manca.png' }],
  leggi_binder_pubblico_info: [{ nome: 'Prova', tipo: 'scambio', location_valore: null, layout: '2x2', colore: null, owner_id: IO.id, nickname: 'Uno' }] };
const scaffale = { ...comuni, leggi_scaffale_pubblico: oggetti, leggi_scaffale_pubblico_info: [{ nome: 'Prova', tipo: 'scambio', owner_id: IO.id, nickname: 'Uno' }] };
const wishlist = { leggi_binder_id_owner: LINK, leggi_binder_pubblico_info: [{ ...binder.leggi_binder_pubblico_info[0], tipo: 'wishlist' }], leggi_wishlist_condivisa: oggetti, leggi_wishlist_sealed_condivisa: oggetti.slice(0, 3) };

(async () => {
  const browser = await lancia();
  const errori = [];

  async function apri(pagina, risposte, pronta, contesto = { viewport: { width: 1000, height: 800 } }) {
    const bloccati = [];
    const p = await apriSito(browser, pagina, { risposte, contesto, prepara: async (cx) => {
      await cx.route(u => u.pathname.startsWith('/storage/'), (r) => r.fulfill(/manca/.test(r.request().url()) ? { status: 404, body: '' } : { contentType: 'image/png', body: PUNTO }));
      await cx.addInitScript(() => {
        window.bloccati = [];
        document.addEventListener('securitypolicyviolation', (e) => window.bloccati.push(`${e.violatedDirective} ${e.blockedURI}`));
        Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.copiato = t; } } });
      });
    } });
    p.pg.setDefaultTimeout(8000);
    p.pg.on('dialog', (d) => { bloccati.push('avviso: ' + d.message()); d.dismiss(); });
    if (pronta) await p.pg.waitForSelector(pronta);
    const { pg } = p;
    const vede = (s) => pg.locator(s).evaluateAll((tutti) => tutti.some(e => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden'));
    const testo = (s) => pg.evaluate((s) => (document.querySelector(s)?.textContent || '').replace(/\s+/g, ' ').trim(), s);
    // In mezzo allo schermo: in basso c'è la barra col totale.
    const clic = async (s) => { const l = pg.locator(s).first(); await l.evaluate(e => e.scrollIntoView({ block: 'center' })); await l.click(); };
    // Un clic nel punto (x, y) dell'elemento, qualunque cosa ci sia lì.
    const clicIn = async (s, x, y) => { await pg.locator(s).first().evaluate(e => e.scrollIntoView({ block: 'center' })); const r = await pg.locator(s).first().boundingBox(); await pg.mouse.click(r.x + x, r.y + y); };
    const fine = async (nome) => {
      uguale(`${nome}: usandola la CSP non ha bloccato niente, e nessun avviso`, [await pg.evaluate(() => window.bloccati), bloccati], [[], []]);
      const colpito = await pg.evaluate(async () => {
        const d = document.createElement('div');
        d.innerHTML = '<img src="data:," onerror="window.colpito=1"><b onclick="window.colpito=2">x</b>';
        document.body.append(d);
        d.querySelector('b').click();
        const k = document.createElement('script'); k.textContent = 'window.colpito=3'; document.body.append(k);
        await new Promise(ok => setTimeout(ok, 300));
        return [window.colpito ?? null, window.bloccati.length >= 3];
      });
      uguale(`${nome}: onclick, onerror e <script> infilati nella pagina non partono`, colpito, [null, true]);
      errori.push(...p.errori);
      await p.chiudi();
    };
    return { pg, vede, testo, clic, clicIn, fine };
  }
  const riga = (n) => `[id^="row-"]:has-text("Carta ${n}")`;
  const scelta = (p) => p.testo('#conteggioSelezionate');

  // Dalla scelta alla richiesta: uguale nel binder e nello scaffale. Si parte con un oggetto già scelto.
  async function richiestaOspite(p, nome, torna) {
    const { pg, vede, testo, clic } = p;
    await clic('#btnRichiediScambio');
    controlla(`${nome}: Richiedi apre la scelta`, (await testo('.og-foglio')).includes('Invia la richiesta a Uno'), await testo('.og-foglio'));
    await clic('.og-foglio h3');
    controlla('…cliccare dentro non la chiude', await vede('.og-foglio'));
    await clic('.og-scelta >> text=Ho un profilo Bindex');
    uguale('…con un profilo si apre l’accesso', [await vede('#ogVelo'), await vede('#loginPubblicoModal')], [false, true]);
    await clic('#loginPubblicoModal h3');
    await clic('#loginPubblicoSubmit');
    uguale('…Accedi senza scrivere niente lo dice', await testo('#loginPubblicoErrore'), 'Inserisci nome utente e password.');
    await clic('#loginPubblicoModal .close-modal-btn');
    const conLaX = await vede('#loginPubblicoModal');
    await clic('#btnRichiediScambio'); await clic('.og-scelta >> text=Ho un profilo Bindex');
    await pg.mouse.click(40, 400);
    uguale('…si chiude con la X e cliccando fuori', [conLaX, await vede('#loginPubblicoModal')], [false, false]);

    await clic('#btnRichiediScambio');
    await clic('.og-scelta-forte');
    await clic('.og-icobtn[aria-label="Indietro"]');
    controlla('…da ospite: Indietro torna alla scelta', await vede('.og-scelta-forte'));
    await clic('.og-scelta-forte');
    await clic('.og-chip[data-tipo="telegram"]');
    uguale('…il contatto cambia col pulsante', await pg.evaluate(() => [document.querySelector('.og-chip.attivo').dataset.tipo, document.getElementById('ogContatto').placeholder]), ['telegram', '@nomeutente']);
    await clic('#ogInvia');
    uguale('…senza nome non si invia', await testo('#ogErrore'), 'Scrivi il tuo nome.');
    await pg.fill('#ogNome', 'Ada'); await pg.fill('#ogContatto', '@ada'); await clic('#ogConsenso'); await clic('#ogInvia');
    await pg.waitForSelector('.og-codice');
    await clic('.og-codice');
    uguale('…inviata: il codice si copia', await pg.evaluate(() => window.copiato), 'RQ-7F3K-9QXT');
    uguale('…e la scelta si svuota', /^0 /.test(await scelta(p)), true);
    await clic(`.og-invia >> text=${torna}`);
    controlla('…si torna alla pagina', !(await vede('#ogVelo')));

    await clic('#ogLinkControllo');
    await clic('#ogControllaBtn');
    await pg.waitForSelector('.og-stato-riga');
    const colPulsante = await testo('.og-pill');
    await clic('.og-icobtn[aria-label="Chiudi"]');
    await clic('#ogLinkControllo');
    await pg.fill('#ogCodice', 'rq7f3k9qxt'); await pg.press('#ogCodice', 'Enter');
    await pg.waitForSelector('.og-stato-riga');
    uguale('…il codice si controlla, col pulsante e con Invio', [colPulsante, await testo('.og-pill')], ['Riservata per te', 'Riservata per te']);
    await pg.waitForFunction(() => !document.querySelector('.og-stato-riga img')).catch(() => {});
    uguale('…una foto che non arriva sparisce', await pg.locator('.og-stato-riga img').count(), 0);
    await pg.mouse.click(40, 400);
    controlla('…e si chiude cliccando fuori', !(await vede('#ogVelo')));
  }

  // Elenco: casella, + e −, miniatura, ricerca. Vale per tutte e tre le pagine.
  async function elenco(p, nome, cerca = '#searchInput', contenitore = '#listaContainer') {
    const { pg, clic } = p;
    await pg.waitForSelector(`${contenitore} ${riga('03')}`);
    await clic(`${contenitore} ${riga('03')} .card-checkbox`);
    const casella = await scelta(p);
    await clic(`${contenitore} ${riga('03')} .qty-btn >> text=+`);
    const piu = [await scelta(p), await pg.locator(`${contenitore} ${riga('03')} .qty-btn >> text=+`).isDisabled()];
    await clic(`${contenitore} ${riga('03')} .qty-btn >> text=-`); await clic(`${contenitore} ${riga('03')} .qty-btn >> text=-`);
    uguale(`${nome}, elenco: casella, + e −`, [casella.match(/\d+/g).pop(), piu[0].match(/\d+/g).pop(), piu[1], (await scelta(p)).match(/\d+/g).pop()], ['1', '2', true, '0']);
    await pg.fill(cerca, 'carta 05');
    uguale('…la ricerca filtra', await pg.locator(`${contenitore} .card-row`).count(), 1);
    await pg.fill(cerca, '');
  }

  const aperta = (pg) => pg.waitForSelector('#immagineModal', { state: 'visible' }).then(() => true, () => false);
  // Mezzo secondo dopo l'apertura la carta mostra il retro da sola: si aspetta che abbia finito di girare.
  const girataDaSola = (pg) => pg.waitForFunction(() => { const c = document.querySelector('#flipCardInner.flipped'); return c && !c.getAnimations().length; });
  // Le foto che non arrivano: la miniatura si nasconde o sparisce.
  const miniature = (pg, dove) => pg.waitForFunction((s) => ![...document.querySelectorAll(s + ' img')].some(i => /manca/.test(i.src) && i.getClientRects().length), dove).then(() => true, () => false);

  // ── binder
  {
    const p = await apri('binder-pubblico.html?binder=' + LINK, binder, '.binder-slot-filled');
    const { pg, vede, testo, clic, clicIn } = p;
    const tasca = (n) => `.libro-lato .binder-slot-filled:has-text("Carta ${n}")`;
    controlla('Binder, raccoglitore: la foto che non arriva sparisce', await miniature(pg, '.libro-scena'));
    if (!(await vede(tasca('00')))) await clic('#binderNextBtn');
    await pg.waitForSelector(tasca('00'));
    await clic(tasca('00') + ' .bx-slot-btn');
    const uno = await scelta(p);
    await clic(tasca('00') + ' .bx-slot-btn >> text=−');
    uguale('…+ e − sulla carta contano, senza aprirla', [uno, await scelta(p), await vede('#immagineModal')], ['1 carta · 1 pz.', '0 carte · 0 pz.', false]);
    await clicIn(tasca('00'), 10, 60);
    controlla('…cliccandola si apre', await aperta(pg));
    await girataDaSola(pg);
    await clicIn('#flipCardScene', 60, 60);
    const girata = await pg.evaluate(() => document.getElementById('flipCardInner').classList.contains('flipped'));
    await pg.waitForSelector('.fr-mini');
    uguale('…la carta aperta si gira e resta aperta', [girata, await vede('#immagineModal')], [false, true]);
    await clic('.fr-mini >> text=Fronte');
    const grande = await testo('.fr-visore-testa');
    await clic('.fr-visore button');
    uguale('…la foto vera si apre grande e si chiude, la carta resta aperta', [grande, await vede('.fr-visore'), await vede('#immagineModal')], ['Fronte', false, true]);
    uguale('…quella che non arriva è segnata', await pg.waitForSelector('.fr-mini-rotta').then(e => e.innerText()).catch(() => null), 'Retro');
    await clic('#flipCardAggiungi');
    uguale('…Aggiungi alla scelta conta', [await scelta(p), await vede('#immagineModal')], ['1 carta · 1 pz.', true]);
    await clic('.bx-carta-chiudi');
    const conLaX = await vede('#immagineModal');
    await clicIn(tasca('00'), 10, 60);
    await aperta(pg);
    await pg.mouse.click(40, 400);
    uguale('…si chiude con la X e cliccando fuori', [conLaX, await vede('#immagineModal')], [false, false]);

    await clic('#binderNextBtn');
    await pg.waitForFunction(() => /Carta 0[4-9]/.test(document.querySelector('#binderLibroDx').textContent) && !document.querySelector('.girando'));
    const avanti = await testo('#binderPaginaLabel');
    await pg.waitForTimeout(700);
    await clic('#binderPrevBtn');
    await pg.waitForFunction((a) => document.getElementById('binderPaginaLabel').textContent.trim() !== a, avanti);
    controlla('…si sfoglia avanti e indietro', true);

    await clic('.binder-modalita-btn >> text=Elenco');
    uguale('…Elenco e Sfoglia cambiano vista', [await vede('#listaContainer'), await vede('#binderLibroWrap')], [true, false]);
    controlla('…nell’elenco c’è quello scelto sfogliando', await pg.locator(riga('00') + ' .card-checkbox').isChecked());
    controlla('Binder, elenco: la foto che non arriva si nasconde', await miniature(pg, '#listaContainer'));
    await clic(riga('00') + ' .qty-btn >> text=-');
    await elenco(p, 'Binder');
    await clic(riga('00') + ' .card-thumb');
    controlla('…la miniatura apre la carta', await aperta(pg));
    await pg.keyboard.press('Escape');
    await pg.waitForFunction(() => !document.getElementById('immagineModal').getClientRects().length);
    await clic(riga('00') + ' .card-checkbox');
    await clic('#btnCopiaRiepilogo');
    controlla('…Copia riepilogo copia la scelta', /1x Carta 00 .*10,00 €[\s\S]*Totale: 10,00 €/.test(await pg.evaluate(() => window.copiato)));
    const giu = await pg.evaluate(() => { const e = document.getElementById('phoneContenutoScorribile'); e.scrollTop = 300; return e.scrollTop; });
    await pg.locator('#btnPubblicoTornaSu').click();
    uguale('…la pallina in basso torna su', [giu, await pg.waitForFunction(() => document.getElementById('phoneContenutoScorribile').scrollTop < 5).then(() => true, () => false)], [300, true]);
    await richiestaOspite(p, 'Binder', 'Torna al binder');
    await clic('.binder-modalita-btn >> text=Sfoglia');
    controlla('Binder: Sfoglia riapre il raccoglitore', await vede('#binderLibroWrap'));
    await p.fine('Binder');
  }

  // ── binder, su un telefono e su un portatile
  for (const [nome, contesto] of [['telefono', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }], ['portatile', { viewport: { width: 1366, height: 768 } }]]) {
    const { pg, vede, clic, testo, fine } = await apri('binder-pubblico.html?binder=' + LINK, binder, '.binder-slot-filled', contesto);
    const bordi = (s) => pg.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { sopra: r.top, sotto: r.bottom }; }, s);
    const inFondo = () => pg.evaluate(() => { document.getElementById('phoneContenutoScorribile').scrollTop = 1e6; });
    await inFondo();
    controlla(`Binder, ${nome}: in fondo le frecce non sono sotto la barra`, (await bordi('#binderNextBtn')).sotto <= (await bordi('#barraTotale')).sopra);
    if (!/Carta 00/.test(await testo('#binderLibroDx'))) await clic('#binderNextBtn');
    await clic('.libro-lato .binder-slot-filled:has-text("Carta 00")');
    await pg.waitForSelector('.fr-mini');
    await girataDaSola(pg);
    const [x, aggiungi, barra, schermo] = [await bordi('.bx-carta-chiudi'), await bordi('#flipCardAggiungi'), await bordi('.csb-bar'), await bordi('#phoneScreen')];
    controlla('…la carta aperta con le sue foto sta tutta nello schermo', x.sopra >= barra.sotto - 6 && aggiungi.sotto <= schermo.sotto, JSON.stringify({ x, aggiungi, barra, schermo }));
    await clic('.bx-carta-chiudi');
    await clic('.binder-modalita-btn >> text=Elenco');
    uguale('…nell’elenco i nomi si leggono interi', await pg.evaluate(() => [...document.querySelectorAll('.card-name')].filter(e => e.scrollWidth > e.clientWidth || e.clientWidth < 60).length), 0);
    await inFondo();
    controlla('…e l’ultima riga non è sotto la barra', (await bordi('.card-row:last-child')).sotto <= (await bordi('#barraTotale')).sopra && await vede('.card-row:last-child'));
    await fine(`Binder, ${nome}`);
  }

  // ── wishlist
  {
    const p = await apri('wishlist.html?u=' + IO.id, wishlist, '.binder-slot-filled');
    const { pg, vede, clic, clicIn } = p;
    const tasca = (n) => `.libro-lato .binder-slot-filled:has-text("Carta ${n}")`;
    if (!(await vede(tasca('00')))) await clic('#binderNextBtn');
    await pg.waitForSelector(tasca('00'));
    await clicIn(tasca('00'), 10, 60);
    controlla('Wishlist, raccoglitore: cliccandola la carta si apre', await aperta(pg));
    await girataDaSola(pg);
    await clicIn('#flipCardScene', 60, 60);
    const girata = await pg.evaluate(() => document.getElementById('flipCardInner').classList.contains('flipped'));
    await clic('#flipCardAggiungi');
    uguale('…si gira, e Ce l’ho conta', [girata, await scelta(p), await vede('#immagineModal')], [false, '1 carta · 1 pz.', true]);
    await clic('.bx-carta-chiudi');
    const conLaX = await vede('#immagineModal');
    await clicIn(tasca('00'), 10, 60);
    await aperta(pg);
    await pg.mouse.click(40, 400);
    uguale('…si chiude con la X e cliccando fuori', [conLaX, await vede('#immagineModal')], [false, false]);
    await clic(tasca('00') + ' .bx-slot-btn >> text=−');
    await clic('.binder-modalita-btn >> text=Elenco');
    controlla('Wishlist, elenco: la foto che non arriva si nasconde', await miniature(pg, '#listaContainer'));
    await elenco(p, 'Wishlist');
    await clic(riga('00') + ' .card-thumb');
    controlla('…la miniatura apre la carta', await aperta(pg));
    await clic('.bx-carta-chiudi');
    await clic(riga('00') + ' .card-checkbox');
    await clic('#btnCopiaRiepilogo');
    controlla('…Copia riepilogo copia la scelta', /1x Carta 00/.test(await pg.evaluate(() => window.copiato)));
    await clic('.binder-modalita-btn >> text=Sealed');
    await pg.waitForSelector('#listaContainerSealed .card-row');
    controlla('Wishlist, sealed: la foto che non arriva si nasconde', await miniature(pg, '#listaContainerSealed'));
    await clic(`#listaContainerSealed ${riga('00')} .card-checkbox`);
    const casella = await scelta(p);
    await clic(`#listaContainerSealed ${riga('00')} .qty-btn >> text=+`);
    const piu = await scelta(p);
    await clic(`#listaContainerSealed ${riga('00')} .qty-btn >> text=-`);
    uguale('…casella, + e −', [casella, piu, await scelta(p)], ['1 prodotto selezionato', '2 prodotti selezionati', '1 prodotto selezionato']);
    await clic('#btnCopiaRiepilogo');
    controlla('…Copia riepilogo copia i sealed', /1x Carta 00/.test(await pg.evaluate(() => window.copiato)) && !/€/.test((await pg.evaluate(() => window.copiato)).split('\n')[2] || ''));
    await pg.fill('#searchInputSealed', 'carta 02');
    uguale('…la ricerca filtra', await pg.locator('#listaContainerSealed .card-row').count(), 1);
    await clic('.binder-modalita-btn >> text=Carte');
    uguale('…e si torna alle carte', [await vede('#wishlistTabCarteWrap'), await vede('#wishlistTabSealedWrap')], [true, false]);
    await p.fine('Wishlist');
  }

  // ── scaffale
  {
    const p = await apri('scaffali-pubblico.html?scaffale=' + LINK, scaffale, '.prodotto-tile');
    const { pg, vede, clic, clicIn } = p;
    const tessera = (n) => `.prodotto-tile:has-text("Carta ${n}")`;
    await clic(tessera('03') + ' .bx-slot-btn');
    const uno = await scelta(p);
    await clic(tessera('03') + ' .bx-slot-btn >> text=−');
    uguale('Scaffale: + e − sul prodotto contano, senza aprirlo', [uno, await scelta(p), await vede('#immagineModal')], ['1 prodotto · 1 pz.', '0 prodotti · 0 pz.', false]);
    await clicIn(tessera('03'), 10, 10);
    const aperto = await vede('#immagineModal');
    await clic('#immagineIngranditaDettagli');
    await clic('#prodottoAggiungi');
    uguale('…cliccandolo si apre, e Aggiungi alla scelta conta', [aperto, await scelta(p), await vede('#immagineModal')], [true, '1 prodotto · 1 pz.', true]);
    await clic('#immagineModal .close-modal-btn');
    const conLaX = await vede('#immagineModal');
    await clicIn(tessera('03'), 10, 10);
    await aperta(pg);
    await pg.mouse.click(40, 400);
    uguale('…si chiude con la X e cliccando fuori', [conLaX, await vede('#immagineModal')], [false, false]);
    await clic(tessera('03') + ' .bx-slot-btn >> text=−');
    await clic('.bx-vista-btn[data-vista="elenco"]');
    controlla('Scaffale, elenco: la foto che non arriva si nasconde', await miniature(pg, '#listaContainer'));
    await elenco(p, 'Scaffale');
    await clic(riga('00') + ' .card-thumb');
    controlla('…la miniatura apre il prodotto', await vede('#immagineModal'));
    await clic('#immagineModal .close-modal-btn');
    await clic(riga('00') + ' .card-checkbox');
    await clic('#btnCopiaRiepilogo');
    controlla('…Copia riepilogo copia la scelta', /1x Carta 00/.test(await pg.evaluate(() => window.copiato)));
    await richiestaOspite(p, 'Scaffale', 'Torna allo scaffale');
    await clic('.bx-vista-btn[data-vista="scaffale"]');
    controlla('Scaffale: si torna alla griglia', await vede('.prodotti-grid-scambio'));
    await p.fine('Scaffale');
  }
  {
    const p = await apri('scaffali-pubblico.html?scaffale=' + LINK, { ...scaffale, leggi_scaffale_pubblico_info: [{ ...scaffale.leggi_scaffale_pubblico_info[0], tipo: 'normale' }] }, '.prodotto-tile');
    await p.clic('.prodotto-tile');
    controlla('Scaffale in vetrina: cliccando un prodotto si apre', await p.vede('#immagineModal'));
    await p.fine('Scaffale in vetrina');
  }

  // ── la vecchia pagina dei sealed
  {
    const p = await apri(`sealed.html?u=${IO.id}&tema=verde&scuro=1`, { leggi_scaffale_scambio_pubblico: LINK }, '#spostataLink:not([hidden])');
    uguale('Pagina dei sealed di prima: manda allo scaffale, col tema scelto', await p.pg.evaluate(() => [new URL(document.getElementById('spostataLink').href).search, document.body.className]),
      [`?u=${IO.id}&scaffale=${LINK}&tema=verde&scuro=1`, 'theme-verde dark-mode']);
    await p.fine('Pagina dei sealed di prima');
    const q = await apri('sealed.html', {}, '#spostataTesto');
    controlla('…senza il proprietario dice di chiedere un link nuovo', /Chiedi a chi ti ha mandato il link/.test(await q.testo('#spostataTesto')));
    await q.fine('Pagina dei sealed senza proprietario');
  }

  uguale('nessun errore JavaScript', errori, []);
  await browser.close();
  chiudi();
})().catch((e) => { console.error(e); process.exit(1); });

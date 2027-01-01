// Ricerca e filtri della Collezione (1/1/2027, tolte la vecchia tabella e la sua barra nascosta): index.html vero in
// Chromium, database finto in memoria, su PC e telefono.
//   - cerca, location, contenitore, lingua e tipi fanno vedere le carte giuste; i sealed non hanno location né contenitore;
//   - riaprendo la pagina i filtri tornano com'erano; aperta da una location, da un contenitore o dalla ricerca in alto
//     fa vedere proprio quelle carte, e la volta dopo tornano i filtri di prima;
//   - la tendina della scheda, lasciata com'era o col valore che non si salva, rimette quello di prima.
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const { carta, lancia, apriSito, tabella, IO } = require('./lib/sito-finto');
const { controlla, uguale, chiudi } = require('./lib/verifica');

const CARTE = [
  ['Pikachu', 'Album', 'Scatola 1', 'IT'], ['Mew', 'Album', null, 'JP'], ['Zubat', 'Box', 'Scatola 1', 'IT'], ['Gengar', 'Box', null, 'EN'],
].map(([nome, location, location_secondaria, lingua], i) => carta(i + 1, { nome, location, location_secondaria, lingua }));

async function prova(browser, telefono) {
  const dove = telefono ? 'telefono' : 'PC';
  const db = {
    carte: CARTE.map(c => ({ ...c })), location: [{ owner_id: IO.id, tipo: 'carta', nome: 'Album' }, { owner_id: IO.id, tipo: 'carta', nome: 'Box' }],
    wishlist: [{ id: 'w1', owner_id: IO.id, nome: 'Ho-Oh', codice: 'LOR 1', lingua: 'IT', condizione: 'NM', qty: 1, prezzo: 5, prezzo_obiettivo: 3, url: null, created_at: new Date().toISOString() }],
    prodotti_sealed: [{ id: 's1', owner_id: IO.id, nome: 'Bustina 151', stato: 'collezione', codice: null, qty: 1, lingua: 'IT', prezzo: 4, created_at: new Date().toISOString() }],
  };
  const risposte = Object.fromEntries(Object.keys(db).map(t => [t, tabella(db, t)]));
  const scrive = risposte.carte;
  let rifiuta = false;
  const { pg, errori, chiudi: chiudiPagina } = await apriSito(browser, 'index.html', {
    dentro: true, risposte, contesto: telefono ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : {},
    prepara: (cx) => cx.route(u => u.pathname.endsWith('/rest/v1/carte'), r => (rifiuta && r.request().method() === 'PATCH'
      ? r.fulfill({ status: 500, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"message":"giù"}' }) : r.fallback())),
  });
  await pg.waitForFunction(() => typeof carteReali !== 'undefined' && carteReali.length === 5, null, { timeout: 15000 });
  const visti = () => pg.evaluate(() => [...document.querySelectorAll('#collCorpo [data-coll-id] .coll-nome')].map(e => e.firstChild.textContent.trim()).sort().join(' '));
  const aspetta = (nomi) => pg.waitForFunction((n) => [...document.querySelectorAll('#collCorpo [data-coll-id] .coll-nome')].map(e => e.firstChild.textContent.trim()).sort().join(' ') === n, nomi, { timeout: 5000 }).catch(() => {});
  const mostra = async (nome, nomi) => { await aspetta(nomi); uguale(`${dove}: ${nome}`, await visti(), nomi); };
  const filtri = () => pg.evaluate(() => ['filterLocation', 'filterContenitore', 'filterLang'].map(id => document.getElementById(id).value));
  const quanti = () => pg.evaluate(() => [...document.querySelectorAll('.coll-num-filtri')].filter(e => e.getClientRects().length).map(e => e.textContent).join());
  const apri = () => pg.evaluate(() => apriDettaglioWidget('visualizzazione', null));
  const home = async () => { await pg.evaluate(() => chiudiDettaglioWidget()); await pg.waitForFunction(() => !document.querySelector('.view-section.active')); };
  const tipo = (t) => pg.locator(`.coll-tipo[data-tipo="${t}"]:visible`).click();

  await apri();
  await mostra('la prima volta: carte e sealed, non la wishlist', 'Bustina 151 Gengar Mew Pikachu Zubat');
  await tipo('wishlist');
  await mostra('accesa anche la wishlist', 'Bustina 151 Gengar Ho-Oh Mew Pikachu Zubat');
  await pg.locator('#visualizzazione .coll-btn:visible', { hasText: 'Filtri' }).click();
  uguale(`${dove}: voci delle tendine`, await pg.evaluate(() => ['filterLocation', 'filterContenitore'].map(id => [...document.getElementById(id).options].map(o => o.textContent))),
    [['Tutte le Location', 'Album', 'Box'], ['Tutti i contenitori', 'Senza contenitore', '📦 Scatola 1']]);

  // ── Ogni filtro
  await pg.selectOption('#filterLocation', 'Album');
  await mostra('location Album, senza sealed né wishlist', 'Mew Pikachu');
  await pg.selectOption('#filterContenitore', 'Scatola 1');
  await mostra('…e contenitore', 'Pikachu');
  uguale(`${dove}: il pulsante dice quanti filtri ci sono`, await quanti(), '2');
  await pg.locator('#collFiltri button', { hasText: 'Azzera' }).click();
  await mostra('Azzera li toglie tutti', 'Bustina 151 Gengar Ho-Oh Mew Pikachu Zubat');
  await pg.selectOption('#filterContenitore', { label: 'Senza contenitore' });
  await mostra('senza contenitore: solo le carte', 'Gengar Mew');
  await pg.selectOption('#filterContenitore', '');
  await pg.fill('#searchInput', 'obf 3');
  await mostra('si cerca anche per codice', 'Zubat');
  await pg.fill('#searchInput', '');
  await tipo('wishlist'); await tipo('sealed');
  await mostra('spenti Wishlist e Sealed', 'Gengar Mew Pikachu Zubat');
  await tipo('sealed');
  await pg.selectOption('#filterLang', 'IT');
  await mostra('lingua, anche dei sealed', 'Bustina 151 Pikachu Zubat');
  await pg.selectOption('#filterLocation', 'Box');
  await mostra('due filtri insieme', 'Zubat');

  // ── Riaperta
  await home();
  await apri();
  await mostra('riaperta, i filtri sono quelli di prima', 'Zubat');
  await pg.fill('#searchInput', 'zub');
  await tipo('carte');
  await mostra('spente anche le carte', '');
  await home();
  await pg.evaluate(() => _contVediCarte('', 'Album'));
  await mostra('aperta dalle carte senza contenitore di una location: lingua, tipi e ricerca non le nascondono', 'Mew');
  uguale(`${dove}: …con quei due filtri`, await filtri(), ['Album', '__senza__', '']);
  await home();
  await apri();
  uguale(`${dove}: la volta dopo tornano i suoi`, [await filtri(), await visti()], [['Box', '', 'IT'], '']);
  await tipo('carte');
  await mostra('…riaccese le carte', 'Zubat');
  await home();
  const cerca = (nome, t) => pg.evaluate(([nome, t]) => { _ricercaRisultati = [{ tipo: t, id: carteReali.find(c => c.name === nome).id, nome }]; return vaiARisultatoRicerca(0); }, [nome, t]);
  await cerca('Mew', 'carta');
  await mostra('dalla ricerca in alto la carta si vede anche se i filtri la nascondono', 'Mew');
  await home();
  await cerca('Ho-Oh', 'wishlist');
  await mostra('…e anche una della wishlist', 'Ho-Oh');
  await home();
  await apri();
  await mostra('…poi tutto come prima', 'Zubat');
  await pg.selectOption('#filterLang', '');

  // La pagina chiusa non si ridisegna: aprendola ha già le carte nuove.
  await home();
  const prima = await visti();
  db.carte.push(carta(9, { nome: 'Snorlax', location: 'Box' }));
  await pg.evaluate(() => caricaCarteReali());
  uguale(`${dove}: da chiusa resta ferma`, await visti(), prima);
  await apri();
  await mostra('aprendola ci sono le carte nuove', 'Gengar Snorlax Zubat');
  // Una location che non c'è più non lascia la pagina vuota.
  db.carte = db.carte.filter(c => c.location !== 'Box');
  await pg.evaluate(() => caricaCarteReali());
  await mostra('sparita la location scelta, si vede il resto', 'Bustina 151 Mew Pikachu');

  // ── La tendina della scheda (PC)
  if (!telefono) {
    await pg.click('#collCorpo [data-coll-id]:has-text("Pikachu") .coll-nome');
    const campo = pg.locator('#collDettaglio .coll-campo', { hasText: 'Lingua' });
    const valore = () => campo.evaluate(c => (c.querySelector('select') ? 'tendina aperta: ' + c.querySelector('select').value : c.querySelector('b').textContent));
    for (const volta of ['la prima volta', 'la seconda']) {
      await campo.click();
      await campo.locator('select').evaluate(s => { s.focus(); s.blur(); });
      uguale(`tendina della scheda lasciata com'era, ${volta}`, await valore(), 'IT');
    }
    rifiuta = true;
    await campo.click();
    await campo.locator('select').selectOption('JP');
    const chiusa = () => pg.waitForFunction(() => !document.querySelector('#collDettaglio select'), null, { timeout: 5000 }).catch(() => {});
    await chiusa();
    uguale('il DB non lo salva: torna il valore di prima e lo dice', [await valore(), /Errore nel salvare/.test(await pg.locator('#avvisiPila').textContent()), db.carte.find(c => c.nome === 'Pikachu').lingua], ['IT', true, 'IT']);
    rifiuta = false;
    await campo.click();
    await campo.locator('select').selectOption('JP');
    await chiusa();
    uguale('…poi lo salva', [await valore(), db.carte.find(c => c.nome === 'Pikachu').lingua], ['JP', 'JP']);
  }
  if (process.env.SCATTI) await pg.screenshot({ path: require('path').join(process.env.SCATTI, `collezione-${dove}.png`) });
  uguale(`${dove}: nessun errore nella pagina`, errori, []);
  await chiudiPagina();
}

(async () => {
  const browser = await lancia();
  await prova(browser, false);
  await prova(browser, true);
  await browser.close();
  chiudi();
})().catch((e) => { console.log('CRASH', e.stack); process.exit(1); });

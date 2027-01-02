// Home in modifica (2/1/2027): index.html vero in Chromium, database finto, mouse vero.
//   - «Pagina successiva» porta di là solo quel widget e la vista lo segue, anche se era lì perché la pagina prima è piena;
//   - un widget aggiunto va in fondo alla pagina che si guarda, e gli altri restano dove sono;
//   - trascinando: uno scambio per ogni tessera su cui si passa, e sotto il dito una copia grande come la tessera;
//   - ridimensionando il contorno resta e non si chiede niente al database; un widget può essere alto quanto la pagina;
//   - dentro una tessera in modifica rispondono solo i suoi comandi; tenendola premuta si legge per intero;
//   - il primo disegno conta le righe giuste qualunque sia l'altezza dello schermo; su un telefono con le Pokéball grandi un
//     widget largo sei resta alto com'è.
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const { controlla, uguale, chiudi } = require('./lib/verifica');
const { apriSito, carta, lancia } = require('./lib/sito-finto');

const W = (id, size = '3x2', altro = {}) => ({ id, instanceId: id, visibile: true, size, cartaId: null, pagina: 0, v: 2, ...altro });
const TUTTI = ['visualizzazione', 'inserimento', 'prezzi', 'binder', 'sealed', 'match', 'chat', 'location', 'doppioni', 'missioni', 'richieste', 'scaffali',
  'wishlist_obiettivi', 'valore_collezione', 'polvere', 'bustina', 'condividi', 'estensione', 'foto', 'achievement', 'set_completamento'];

(async () => {
  const browser = await lancia(), errori = [];
  const apri = async (layout, contesto, prepara) => {
    const p = await apriSito(browser, 'index.html', { dentro: true, contesto, prepara, risposte: { carte: [1, 2, 3, 4].map(i => carta(i)), preferenze_utente: [{ layout_home_pc: layout, layout_home_telefono: layout }] } });
    p.pg.setDefaultTimeout(8000);
    await p.pg.waitForFunction(() => typeof carteReali !== 'undefined' && carteReali.length === 4 && !_carteDaCache && !document.querySelector('.phone-accensione') && document.querySelector('.csb-bar') && !_renderHomeInCorso);
    return { ...p, fine: () => { errori.push(...p.errori); return p.chiudi(); } };
  };
  const { pg, chiamate, fine } = await apri([W('prezzi')], { viewport: { width: 1100, height: 760 } });      // pagine da 10 colonne e 5 righe
  const casa = (layout) => pg.evaluate(async (l) => {
    if (_editModeWidget) toggleModificaWidgetHome();
    _layoutWidget = _normalizzaLayout(l);
    document.getElementById('phoneWidgetPagine').scrollLeft = 0;
    await renderWidgetHome();
    toggleModificaWidgetHome();
  }, layout);
  const tessera = (id) => `#phoneWidgetPagine [data-widget-id="${id}"]`;
  const centro = async (s) => { const r = await pg.locator(s).boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  const pagine = () => pg.evaluate(() => [...document.querySelectorAll('.widget-pagina')].map(p => [...p.querySelectorAll('.widget-tile')].map(t => _layoutWidget.find(w => w.instanceId === t.dataset.widgetId).id).join(' ')));
  // la pagina che si vede e il puntino acceso, a scorrimento finito
  const vista = async (n) => {
    await pg.waitForFunction((n) => { const c = document.getElementById('phoneWidgetPagine'); return Math.abs(c.scrollLeft - n * c.clientWidth) < 1; }, n).catch(() => {});
    return pg.evaluate(() => { const c = document.getElementById('phoneWidgetPagine'); return [c.scrollLeft / c.clientWidth, [...document.querySelectorAll('.widget-puntino')].findIndex(p => p.classList.contains('attivo'))]; });
  };
  const voceMenu = async (id, voce) => { await pg.click(tessera(id) + ' [title="Sposta"]'); await pg.click(tessera(id) + ` .widget-menu-sposta button:has-text("${voce}")`); };

  // ── Da una pagina all'altra
  await casa(['prezzi', 'binder', 'sealed', 'match'].map(x => W(x)));
  await voceMenu('binder', 'Pagina successiva');
  uguale('«Pagina successiva»: va di là solo quel widget, e la vista lo segue', [await pagine(), await vista(1)], [['prezzi sealed match', 'binder', ''], [1, 1]]);
  await voceMenu('binder', 'Pagina precedente');
  uguale('«Pagina precedente»: torna, e la pagina vuota si chiude', [await pagine(), await vista(0)], [['prezzi binder sealed match', ''], [0, 0]]);
  await voceMenu('binder', 'Sposta giù');
  uguale('«Sposta giù»: cambia di posto con quello dopo', await pagine(), ['prezzi sealed binder match', '']);
  await casa([W('visualizzazione', '10x5'), W('prezzi'), W('sealed', '3x2', { pagina: 1 })]);
  await pg.click('.widget-puntino >> nth=1');
  await vista(1);
  await voceMenu('prezzi', 'Sposta giù');
  uguale('…anche se uno dei due è lì perché la prima pagina è piena', await pagine(), ['visualizzazione', 'sealed prezzi', '']);
  await casa([W('visualizzazione', '10x5'), W('prezzi'), W('sealed')]);
  await pg.click('.widget-puntino >> nth=1');
  await vista(1);
  await voceMenu('prezzi', 'Pagina successiva');
  uguale('era nella seconda perché la prima è piena: va nella terza', [await pagine(), await vista(2)], [['visualizzazione', 'sealed', 'prezzi', ''], [2, 2]]);
  await pg.click('.widget-puntino >> nth=1');
  await vista(1);
  await voceMenu('sealed', 'Pagina successiva');
  uguale('…e se era rimasta una sola tessera, la sua pagina si chiude', [await pagine(), await vista(1)], [['visualizzazione', 'prezzi sealed', ''], [1, 1]]);
  await pg.click('text=Aggiungi widget');
  await pg.click('#widgetPickerLista .widget-picker-riga:has-text("Match trovati")');
  uguale('…e uno aggiunto lì ci resta insieme', await pagine(), ['visualizzazione', 'prezzi sealed match', '']);

  // ── Aggiungere
  await casa([W('prezzi'), W('binder', '3x2', { visibile: false }), W('sealed'), W('match', '3x2', { pagina: 1 })]);
  await pg.click('.widget-puntino >> nth=1');
  await vista(1);
  await pg.click('text=Aggiungi widget');
  await pg.click('#widgetPickerLista .widget-picker-riga:has-text("Binders")');
  uguale('un widget aggiunto va in fondo alla pagina che si guarda', [await pagine(), await vista(1)], [['prezzi sealed', 'match binder', ''], [1, 1]]);
  await pg.click('text=Aggiungi widget');
  await pg.click('#widgetPickerLista .widget-picker-riga:has-text("Vetrina")');
  controlla('una Vetrina nuova chiede subito la carta', await pg.waitForSelector('#vetrinaRicercaModal').then(() => true, () => false));
  await pg.evaluate(() => _chiudiRicercaCartaVetrina());

  // ── Trascinare
  await pg.evaluate(() => { const vera = _scambiaWidget; window.scambi = 0; _scambiaWidget = (...a) => { scambi++; return vera(...a); }; });
  await casa([W('prezzi'), W('visualizzazione', '6x4'), W('match', '2x2')]);
  const misura = (s) => pg.evaluate((s) => { const t = document.querySelector(s); return [t.offsetWidth, t.offsetHeight]; }, s);
  const grande = await misura(tessera('prezzi')), [x, y] = await centro(tessera('visualizzazione'));
  await pg.mouse.move(...await centro(tessera('prezzi')));
  await pg.mouse.down();
  await pg.mouse.move(x, y, { steps: 20 });
  for (let i = 1; i <= 20; i++) await pg.mouse.move(x + i * 2, y);
  uguale('sopra un widget grande si scambiano una volta sola', [await pg.evaluate(() => scambi), (await pagine())[0]], [1, 'visualizzazione prezzi match']);
  uguale('…la copia sotto il dito è grande come la tessera, che intanto lascia il posto vuoto', [await misura('.widget-fantasma .widget-tile'), await pg.evaluate(() => [...document.querySelectorAll('#phoneWidgetPagine .widget-tile-nascosta')].map(t => t.dataset.widgetId))], [grande, ['prezzi']]);
  await pg.mouse.up();
  uguale('…e lasciandola tutto torna a posto', await pg.evaluate(() => [document.querySelectorAll('.widget-fantasma, .widget-tile-nascosta').length, _presa]), [0, null]);
  await casa([W('prezzi'), W('visualizzazione', '6x4'), W('match', '2x2')]);
  const r = await pg.locator(tessera('visualizzazione')).boundingBox(), [da, sotto] = [await centro(tessera('prezzi')), [r.x + 3.5 * 101.2, r.y + 2.5 * 101.2]];
  await pg.mouse.move(...da);
  await pg.mouse.down();
  await pg.mouse.move(da[0] + 20, da[1]);
  await pg.mouse.move(...sotto);
  await pg.mouse.move(sotto[0] + 10, sotto[1], { steps: 5 });
  uguale('…anche se dopo lo scambio sotto il dito c\'è la terza tessera', [await pg.evaluate(() => scambi), (await pagine())[0], await pg.evaluate(() => _presa.sopra)], [2, 'visualizzazione prezzi match', 'match']);
  await pg.mouse.up();
  await casa([W('prezzi', '2x2'), W('sealed', '2x2'), W('binder', '2x2')]);
  const [secondo, terzo] = [await centro(tessera('sealed')), await centro(tessera('binder'))];
  await pg.mouse.move(...await centro(tessera('prezzi')));
  await pg.mouse.down();
  await pg.mouse.move(...secondo, { steps: 5 });
  const meta = (await pagine())[0];
  await pg.mouse.move(...terzo, { steps: 5 });
  await pg.mouse.up();
  uguale('passando su due tessere si scambia prima con una poi con l\'altra', [meta, (await pagine())[0]], ['sealed prezzi binder', 'sealed binder prezzi']);

  // ── Ridimensionare
  await casa([W('visualizzazione', '6x4'), W('binder'), W('richieste'), W('missioni')]);
  const [ax, ay] = await centro(tessera('visualizzazione') + ' .widget-resize-handle'), prima = chiamate.length, passi = [];
  await pg.mouse.move(ax, ay);
  await pg.mouse.down();
  for (const [dx, dy] of [[1, 0], [2, 0], [3, 1], [3, 2], [9, 9]]) {
    await pg.mouse.move(ax - dx * 101.2, ay - dy * 101.2);
    passi.push(await pg.evaluate((s) => { const t = document.querySelector(s), w = _layoutWidget.find(x => x.id === 'visualizzazione'); return [w.size, t.classList.contains('widget-tile-resizing')]; }, tessera('visualizzazione')));
  }
  await pg.mouse.up();
  uguale('ridimensionando si vede il contorno a ogni passo, fino alla sola Pokéball', passi, [['5x4', true], ['4x4', true], ['3x3', true], ['3x2', true], ['2x2', true]]);
  uguale('…e non si rilegge niente dal database', chiamate.slice(prima).map(c => c[0]).filter(c => c.startsWith('GET ')), []);

  // ── Dentro una tessera
  await casa([W('prezzi', '6x4'), W('match')]);
  await pg.evaluate(() => { window.aperte = []; apriDettaglioWidget = (id) => { aperte.push(id); }; });
  await pg.mouse.click(...await centro(tessera('prezzi') + ' button:has-text("Apri Controllo prezzi")'));
  await pg.mouse.click(...await centro(tessera('match')));
  await pg.click(tessera('prezzi') + ' [title="Sposta"]');
  await pg.mouse.move(...await centro(tessera('prezzi') + ' .widget-menu-sposta button:has-text("Sposta giù")'));
  await pg.mouse.down();
  await pg.mouse.move(300, 500, { steps: 4 });
  const presa = await pg.evaluate(() => [!!_presa, document.querySelectorAll('.widget-fantasma').length]);
  await pg.mouse.up();
  const conTab = await pg.evaluate((s) => { const b = document.querySelector(s); b.focus(); return document.activeElement === b; }, tessera('prezzi') + ' .ball-azione');
  uguale('in modifica i pulsanti dentro le tessere non rispondono, nemmeno da tastiera, e dal menu non parte lo spostamento', [await pg.evaluate(() => aperte), conTab, presa], [[], false, [false, 0]]);
  await pg.mouse.move(...await centro(tessera('match')));
  await pg.mouse.down();
  await pg.waitForFunction(() => document.getElementById('widgetPeekOverlay').style.display === 'block');
  const letto = await pg.evaluate(() => document.getElementById('widgetPeekOverlay').textContent.trim());
  await pg.mouse.up();
  controlla('tenendo premuto si legge per intero, lasciando sparisce', /^Match trovati/.test(letto) && await pg.evaluate(() => document.getElementById('widgetPeekOverlay').style.display) === 'none', letto);

  // ── Widget alti
  await pg.setViewportSize({ width: 1100, height: 1900 });
  await casa([W('visualizzazione', '6x14')]);
  await pg.waitForFunction((s) => document.querySelector(s).offsetHeight > 1000, tessera('visualizzazione')).catch(() => {});
  uguale('un widget alto 14 righe ne occupa 14', Math.round(((await misura(tessera('visualizzazione')))[1] + 11.2) / 101.2), 14);
  await fine();

  // ── Il primo disegno: le tessere restano nella pagina dove sono comparse
  for (const height of [768, 860]) {
    const { pg, fine } = await apri(TUTTI.map(x => W(x)), { viewport: { width: 1280, height } }, (cx) => cx.addInitScript(() => {
      window.disegni = [];
      new MutationObserver(() => {
        const ora = [...document.querySelectorAll('.widget-pagina')].map(p => p.querySelectorAll('.widget-tile').length).join('+');
        if (/[1-9]/.test(ora) && ora !== disegni.at(-1)) disegni.push(ora);
      }).observe(document, { childList: true, subtree: true });
    }));
    await pg.evaluate(() => renderWidgetHome());
    const disegni = await pg.evaluate(() => disegni);
    controlla(`primo disegno, schermo alto ${height}: le pagine sono già quelle giuste`, disegni.length === 1, disegni);
    await fine();
  }

  // ── Telefono con le Pokéball grandi: due colonne
  const tel = await apri([W('visualizzazione', '6x4'), W('prezzi')], { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  uguale('telefono, Pokéball da 110: un widget 6x4 resta alto quattro righe', await tel.pg.evaluate(() => {
    setDiametroWidget(110);
    homeRidisegna();
    return [_misuraPaginaWidget().colonne, ...[...document.querySelectorAll('.widget-tile')].map(t => [t.style.gridRow, Math.round((t.offsetHeight + 11.2) / 121.2), t.classList.contains('wf-grande')])];
  }), [2, ['span 4', 4, true], ['span 2', 2, false]]);
  await tel.fine();

  uguale('nessun errore nella pagina', errori, []);
  await browser.close();
  chiudi();
})().catch((e) => { console.log('CRASH', e.stack); process.exit(1); });

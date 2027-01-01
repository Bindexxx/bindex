// Comandi della home (1/1/2027): index.html vero in Chromium, database finto.
//   - una Vetrina senza carta, o con una carta che non c'è più, apre la ricerca; con la carta scelta apre quella;
//   - con più pagine i puntini si vedono tutti, di giorno e di notte, e si riconosce quello della pagina aperta;
//   - nella ricerca in alto l'etichetta della Wishlist ha il suo sfondo;
//   - se un ridisegno non riesce mentre sposti un widget, si continua a spostare.
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const { controlla, uguale, chiudi } = require('./lib/verifica');
const { IO, apriSito, carta, lancia } = require('./lib/sito-finto');

const widget = (id, instanceId, altro = {}) => ({ id, instanceId, visibile: true, size: '2x2', mini: false, cartaId: null, pagina: 0, v: 2, ...altro });
const HOME = [widget('ultima_carta', 'vuota'), widget('ultima_carta', 'tolta', { cartaId: 'non-c-e' }), widget('prezzi', 'prezzi'), widget('sealed', 'dopo', { pagina: 1 })];

(async () => {
  const browser = await lancia();
  const { pg, errori } = await apriSito(browser, 'index.html', { dentro: true, contesto: { viewport: { width: 1280, height: 800 } }, risposte: {
    carte: [carta(1, { nome: 'Mew' }), carta(2, { nome: 'Pikachu' })], preferenze_utente: [{ layout_home_pc: HOME }],
    wishlist: [{ id: 'w1', owner_id: IO.id, nome: 'Mewtwo', codice: 'OBF 9', qty: 1, lingua: 'IT', condizione: 'NM', url: null, prezzo: 10, created_at: '2026-12-01T10:00:00Z' }],
  } });
  const tessera = (id) => `.widget-tile[data-widget-id="${id}"]`;
  const siVede = (s) => pg.waitForSelector(s, { timeout: 5000 }).then(() => true, () => false);
  await pg.waitForSelector(tessera('dopo'), { state: 'attached' });
  await pg.waitForFunction(() => carteReali.length === 3 && !_carteDaCache && !document.querySelector('.phone-accensione'));

  // Vetrina
  await pg.click(tessera('tolta'));
  controlla('Vetrina con una carta che non c\'è più: si sceglie un\'altra', await siVede('#vetrinaRicercaModal'));
  await pg.evaluate(() => _chiudiRicercaCartaVetrina());
  await pg.click(tessera('vuota'));
  controlla('Vetrina senza carta: si sceglie', await siVede('#vetrinaRicercaModal'));
  await pg.click('#vetrinaRicercaLista [title="Pikachu"]');
  await pg.waitForFunction((s) => /Pikachu/.test(document.querySelector(s).textContent), tessera('vuota'));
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

  // spostare
  await pg.evaluate(() => toggleModificaWidgetHome());
  await pg.waitForSelector('.in-modifica-widget ' + tessera('prezzi'));
  const ordine = () => pg.evaluate(() => _layoutWidget.filter(w => w.visibile && !w.pagina).map(w => w.instanceId));
  const centro = (id) => pg.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, tessera(id));
  const [da, primo, secondo] = [await centro('vuota'), await centro('tolta'), await centro('prezzi')];
  await pg.evaluate(() => { const vera = renderWidgetHome; renderWidgetHome = async () => { renderWidgetHome = vera; throw new Error('non riuscito'); }; });
  await pg.mouse.move(...da);
  await pg.mouse.down();
  await pg.mouse.move(...primo);
  const meta = await ordine();
  await pg.mouse.move(...secondo);
  await pg.mouse.up();
  uguale('un ridisegno non riuscito non ferma lo spostamento', [meta, await ordine()], [['tolta', 'vuota', 'prezzi'], ['tolta', 'prezzi', 'vuota']]);

  uguale('nessun errore nella pagina', errori, []);
  await browser.close();
  chiudi();
})().catch((e) => { console.log('CRASH', e.stack); process.exit(1); });

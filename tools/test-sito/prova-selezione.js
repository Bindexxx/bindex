// Selezione di più carte nella Collezione (31/12/2026): index.html vero in Chromium, database finto in memoria.
//   - le carte scelte restano scelte se la pagina si ridisegna (un prezzo che cambia, l'ordine, la griglia) e se un filtro ne
//     nasconde qualcuna: la barra dice quante non si vedono, e prima di eliminare lo dice anche la domanda;
//   - una carta che non c'è più non si conta; la casella in testa segue quello che si vede;
//   - passando dal PC al telefono (finestra stretta) la selezione resta, e la pressione lunga aggiunge.
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const { carta, lancia, apriSito, tabella } = require('./lib/sito-finto');
const { controlla, uguale, chiudi } = require('./lib/verifica');

(async () => {
  const browser = await lancia();
  const db = { carte: [], wishlist: [], binder_carte: [], location: [] };
  ['Pikachu', 'Zubat', 'Mew', 'Gengar', 'Snorlax'].forEach((nome, i) => db.carte.push(carta(i + 1, { nome })));
  const { pg, errori } = await apriSito(browser, 'index.html', { dentro: true, risposte: Object.fromEntries(Object.keys(db).map(t => [t, tabella(db, t)])) });
  await pg.waitForFunction(() => typeof carteReali !== 'undefined' && carteReali.length === 5, null, { timeout: 15000 });
  await pg.evaluate(() => apriDettaglioWidget('visualizzazione', null));
  await pg.waitForSelector('#collCorpo .coll-tabella tbody tr', { timeout: 10000 });
  const id = (nome) => db.carte.find(c => c.nome === nome).id;
  const tocca = (nome) => pg.locator(`#collCorpo [data-coll-id="${id(nome)}"] .riga-checkbox`).click();
  const stato = () => pg.evaluate(() => ({
    segnate: [...document.querySelectorAll('#collCorpo .riga-checkbox:checked')].map(c => c.closest('[data-coll-id]').querySelector('.coll-nome, .coll-tessera-nome').textContent.trim()).sort().join(' '),
    barra: getComputedStyle(document.getElementById('barraSelezioneMultipla')).display === 'none' ? '' : document.getElementById('conteggioSelezioneMultipla').textContent,
    testa: (t => t ? (t.indeterminate ? 'alcune' : t.checked ? 'tutte' : 'nessuna') : '')(document.getElementById('collSceglieTutte')),
  }));
  const cerca = (testo) => pg.evaluate((t) => { document.getElementById('searchInput').value = t; filterTable(); }, testo);
  const rileggi = () => pg.evaluate(() => caricaCarteReali());

  // ── PC ──
  await tocca('Pikachu'); await tocca('Mew');
  uguale('due carte scelte', await stato(), { segnate: 'Mew Pikachu', barra: '2 carte selezionate', testa: 'alcune' });
  db.carte.find(c => c.nome === 'Zubat').prezzo = 321;
  await rileggi();
  controlla('è arrivato il prezzo nuovo', /321/.test(await pg.locator('#collCorpo').textContent()));
  uguale('la pagina si è ridisegnata e restano scelte', await stato(), { segnate: 'Mew Pikachu', barra: '2 carte selezionate', testa: 'alcune' });
  await cerca('mew');
  uguale('un filtro ne nasconde una: lo dice', await stato(), { segnate: 'Mew', barra: '2 carte selezionate, 1 non in vista', testa: 'tutte' });
  await cerca('gengar');
  await pg.evaluate(() => document.getElementById('collSceglieTutte').click());
  uguale('«Seleziona tutte» aggiunge quelle in vista alle altre', await stato(), { segnate: 'Gengar', barra: '3 carte selezionate, 2 non in vista', testa: 'tutte' });
  await cerca('');
  uguale('tolto il filtro ci sono tutte e tre', await stato(), { segnate: 'Gengar Mew Pikachu', barra: '3 carte selezionate', testa: 'alcune' });
  await pg.evaluate(() => document.querySelector('.coll-vista-btn[data-vista="griglia"]').click());
  const griglia = await pg.evaluate(() => [document.querySelectorAll('.coll-tessera.scelta').length, document.getElementById('conteggioSelezioneMultipla').textContent]);
  uguale('nella griglia si vedono ancora', griglia, [3, '3 carte selezionate']);
  await pg.evaluate(() => document.querySelector('.coll-vista-btn[data-vista="lista"]').click());

  // una eliminata altrove non si conta più
  db.carte = db.carte.filter(c => c.nome !== 'Gengar');
  await rileggi();
  uguale('una carta che non c\'è più non si conta', await stato(), { segnate: 'Mew Pikachu', barra: '2 carte selezionate', testa: 'alcune' });

  // eliminare con una nascosta: la domanda lo dice, e riguarda tutte e due
  await cerca('mew');
  const fatto = pg.evaluate(() => eliminaSelezionate());
  await pg.waitForSelector('.avviso-fondo', { timeout: 5000 });
  const domanda = (await pg.locator('.avviso-fondo').textContent()).replace(/\s+/g, ' ');
  controlla('prima di eliminare si legge che una non si vede', /Eliminare 2 carte\?/.test(domanda) && /Una non si vede con i filtri di adesso/.test(domanda), domanda);
  await pg.locator('.avviso-fondo button', { hasText: 'Elimina' }).click();
  await fatto;
  await cerca('');
  uguale('eliminate tutte e due, e la barra sparisce', [db.carte.map(c => c.nome), await stato()], [['Zubat', 'Snorlax'], { segnate: '', barra: '', testa: 'nessuna' }]);

  // ── Finestra stretta: la pagina diventa quella del telefono ──
  await tocca('Zubat');
  await pg.setViewportSize({ width: 390, height: 844 });
  await pg.waitForSelector('#collCorpo .coll-riga', { timeout: 10000 });
  uguale('dal PC al telefono la scelta resta', await stato(), { segnate: 'Zubat', barra: '1 carta selezionata', testa: '' });
  const riga = await pg.locator(`#collCorpo [data-coll-id="${id('Snorlax')}"]`).boundingBox();
  await pg.mouse.move(riga.x + 60, riga.y + riga.height / 2);
  await pg.mouse.down(); await pg.waitForTimeout(650); await pg.mouse.up();
  uguale('la pressione lunga ne aggiunge una', await stato(), { segnate: 'Snorlax Zubat', barra: '2 carte selezionate', testa: '' });
  await cerca('zubat');
  uguale('anche qui il filtro non la perde', [await stato(), await pg.evaluate(() => _righeSelezionate().length)], [{ segnate: 'Zubat', barra: '2 carte selezionate, 1 non in vista', testa: '' }, 2]);
  await cerca('');
  await pg.locator('#barraSelezioneMultipla button', { hasText: 'Deseleziona' }).click();
  uguale('«Deseleziona» le toglie tutte', [await stato(), await pg.evaluate(() => document.querySelectorAll('.scelta').length + (document.body.classList.contains('coll-selezione') ? 100 : 0))], [{ segnate: '', barra: '', testa: '' }, 0]);

  uguale('nessun errore nella pagina', errori, []);
  await browser.close();
  chiudi();
})().catch((e) => { console.error(e); process.exit(1); });

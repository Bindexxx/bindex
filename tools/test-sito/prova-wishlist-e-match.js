// Wishlist, Match, vetrina e importi scritti a mano (31/12/2026), con le pagine vere in Chromium.
//   - «Ottenuta»: la carta arriva in collezione con la foto e con la condizione e la lingua vere, non quelle cercate;
//     due tocchi veloci la aggiungono una volta sola;
//   - match nascosti e vetrina degli achievement: se quelli salvati non si leggono non si scrive niente sopra;
//   - «1.250» vale milleduecentocinquanta euro, nelle proposte di scambio e nel prezzo di una carta.
const { controlla, uguale, chiudi } = require('./lib/verifica');
const { IO, apriSito, carta, lancia, tabella } = require('./lib/sito-finto');

const ALTRO = '00000000-0000-4000-8000-0000000000bb';
const FOTO = 'https://xpfibrzsffurdlypxnrw.supabase.co/storage/v1/object/public/carte/charizard.webp';
const LINK = 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Obsidian-Flames/Charizard-ex-V1-OBF125?isReverseHolo=Y';

(async () => {
  const browser = await lancia();
  const cercata = (id, altro) => ({ id, owner_id: IO.id, nome: 'Charizard ex', codice: 'OBF 125', qty: 2, lingua: null, condizione: 'EX', url: LINK, immagine: FOTO, prezzo: 20, prezzo_obiettivo: 15, note: 'per il mazzo', created_at: '2026-12-01T10:00:00Z', ...altro });
  const db = {
    carte: [carta(1, { prezzo: 3.125 })],
    wishlist: [cercata('w1'), cercata('w2', { nome: 'Pikachu', codice: 'MEW 25', lingua: 'JP', condizione: 'NM', url: null, qty: 1 }), cercata('w3', { nome: 'Eevee' })],
    preferenze_utente: [{ owner_id: IO.id, match_nascosti: '["mia1_loro1","mia2_loro2"]', achievement_vetrina: '["uno","due"]' }],
  };
  let guasto = false;
  const match = (n) => ({ mia_carta_id: 'mia' + n, altra_wishlist_id: 'loro' + n, altro_owner_id: ALTRO, altro_nickname: 'Bea', mio_nome: 'Carta ' + n, mio_prezzo: 5, altro_prezzo_obiettivo: 8 });
  const { pg, errori, chiudi: via } = await apriSito(browser, 'index.html', { dentro: true,
    risposte: { carte: tabella(db, 'carte'), wishlist: tabella(db, 'wishlist'), preferenze_utente: tabella(db, 'preferenze_utente', 'owner_id'), trova_match_scambio_wishlist: [1, 2, 3, 4, 5].map(match) },
    prepara: (cx) => cx.route(/\/rest\/v1\/preferenze_utente/, (r) => (guasto && r.request().method() === 'GET' ? r.fulfill({ status: 500, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"message":"giù"}' }) : r.fallback())) });
  await pg.waitForFunction(() => typeof carteReali !== 'undefined' && carteReali.length === 4, null, { timeout: 20000 });
  const finestra = '.avviso-fondo:not(.avviso-esce) .avviso-finestra';
  const campo = (nome) => pg.locator(`${finestra} label`, { hasText: nome }).locator('input, select');
  const avvisi = () => pg.evaluate(() => [...document.querySelectorAll('.avviso-bolla:not(.avviso-esce) .avviso-testo')].map((e) => e.textContent));
  const finche = (f, arg) => pg.waitForFunction(f, arg, { timeout: 10000 }).then(() => true, () => false);

  // ── «Ottenuta»
  await pg.evaluate(() => { segnaOttenuta('w1'); segnaOttenuta('w1'); });
  await pg.waitForSelector(finestra);
  await pg.waitForTimeout(200);
  uguale('due tocchi su «Ottenuta»: una finestra sola', await pg.locator(finestra).count(), 1);
  controlla('la finestra dice che cosa si cercava', /Charizard ex.*qualsiasi lingua, almeno EX/.test(await pg.locator(finestra).textContent()), await pg.locator(finestra).textContent());
  uguale('proposte: la condizione minima e l\'italiano', [await campo('Condizione').inputValue(), await campo('Lingua').inputValue()], ['EX', 'IT']);
  if (process.env.SCATTI) await pg.screenshot({ path: process.env.SCATTI + '/ottenuta.png' });
  await campo('Location').fill('Album 1');
  await campo('Condizione').selectOption('NM');
  await campo('Lingua').selectOption('EN');
  await pg.click(`${finestra} .btn-main`);
  await finche(() => carteReali.filter((c) => c.name === 'Charizard ex' && c.tabella !== 'wishlist').length > 0);
  const arrivate = () => db.carte.slice(1).map((c) => [c.nome, c.location, c.condizione, c.lingua, c.qty, c.immagine, c.url, c.note]);
  uguale('in collezione con la foto, la condizione e la lingua scelte, una volta sola', arrivate(), [['Charizard ex', 'Album 1', 'NM', 'EN', 2, FOTO, LINK, 'per il mazzo']]);
  uguale('e non più nella wishlist', db.wishlist.map((w) => w.id), ['w2', 'w3']);
  controlla('un avviso breve lo dice', (await avvisi()).includes('"Charizard ex" è in collezione: Album 1, EN, NM'), await avvisi());

  await pg.evaluate(() => { segnaOttenuta('w3'); });
  await pg.waitForSelector(finestra);
  await pg.click(`${finestra} .avviso-annulla`);
  await pg.waitForTimeout(300);
  uguale('«Annulla»: non cambia niente', [db.carte.length, db.wishlist.length], [2, 2]);
  await pg.evaluate(() => { segnaOttenuta('w2'); });
  await pg.waitForSelector(finestra);
  uguale('lingua e condizione cercate già scelte', [await campo('Condizione').inputValue(), await campo('Lingua').inputValue()], ['NM', 'JP']);
  await pg.click(`${finestra} .btn-main`);
  await finche(() => carteReali.filter((c) => c.name === 'Pikachu' && c.tabella !== 'wishlist').length > 0);
  uguale('Location vuota: «?»', arrivate()[1].slice(0, 5), ['Pikachu', '?', 'NM', 'JP', 1]);

  // ── match nascosti
  const nascosti = () => JSON.parse(db.preferenze_utente[0].match_nascosti);
  const inVista = () => pg.evaluate(() => _matchDati.righe.filter((r) => !_matchDati.nascosti.has(r.chiave)).map((r) => r.nome));
  await pg.evaluate(() => apriDettaglioWidget('match', null));
  await finche(() => _matchDati && _matchDati.righe.length === 5);
  uguale('Match: i due nascosti non si vedono', await inVista(), ['Carta 3', 'Carta 4', 'Carta 5']);
  guasto = true;
  await pg.evaluate(() => _nascondiMatch('mia3_loro3'));
  uguale('quelli salvati non si leggono: non si scrive sopra', nascosti(), ['mia1_loro1', 'mia2_loro2']);
  uguale('…la riga torna e lo dice', [await inVista(), (await avvisi()).some((t) => /Match non nascosto/.test(t))], [['Carta 3', 'Carta 4', 'Carta 5'], true]);
  guasto = false;
  await pg.evaluate(() => Promise.all([_nascondiMatch('mia3_loro3'), _nascondiMatch('mia4_loro4')]));
  uguale('due nascosti uno dopo l\'altro: si salvano tutti e due', nascosti(), ['mia1_loro1', 'mia2_loro2', 'mia3_loro3', 'mia4_loro4']);
  await pg.evaluate(() => _riattivaMatch('mia1_loro1'));
  uguale('rimesso in vista solo quello', [nascosti(), await inVista()], [['mia2_loro2', 'mia3_loro3', 'mia4_loro4'], ['Carta 1', 'Carta 5']]);
  guasto = true;
  await pg.evaluate(() => renderPaginaMatch());
  controlla('pagina aperta senza poterli leggere: lo dice', (await avvisi()).some((t) => /quali match hai nascosto/.test(t)), await avvisi());

  // ── vetrina degli achievement
  const vetrina = () => JSON.parse(db.preferenze_utente[0].achievement_vetrina);
  await pg.evaluate(async () => { await renderPaginaAchievement(); _achievementSbloccatiSet = new Set(['uno', 'due', 'tre']); await _achievementToggleVetrina('tre'); });
  uguale('vetrina che non si legge: non si scrive sopra', [vetrina(), (await avvisi()).some((t) => /Vetrina non salvata/.test(t))], [['uno', 'due'], true]);
  guasto = false;
  await pg.evaluate(() => _achievementToggleVetrina('tre'));
  uguale('vetrina: si aggiunge a quelli che c\'erano', vetrina(), ['uno', 'due', 'tre']);
  await pg.evaluate(() => _achievementToggleVetrina('uno'));
  uguale('vetrina: se ne toglie uno', vetrina(), ['due', 'tre']);

  // ── importi scritti a mano
  const casi = { '12,50': 12.5, '12.5': 12.5, '1.250': 1250, '1.250,50 €': 1250.5, '1,250.50': 1250.5, '1.250.000': 1250000, '1 250': 1250, '0.125': 0.125, '3,125': 3.125, '5,': 5, '': null, '-5': null, '1.2.3': null, 'dieci': null };
  uguale('importi letti come si scrivono in italiano', await pg.evaluate((testi) => testi.map((t) => euroDaTesto(t)), Object.keys(casi)), Object.values(casi));
  await pg.evaluate((altro) => apriPropostaScambio({ altroId: altro, nomeAltro: 'Bea' }), ALTRO);
  await pg.waitForSelector('#propEuro_mio', { state: 'attached' });
  const proposti = await pg.evaluate(() => {
    const c = document.getElementById('propEuro_mio');
    c.value = '1.250'; c.dispatchEvent(new Event('input', { bubbles: true }));
    return _propostaStato.euroDai;
  });
  uguale('proposta di scambio, «1.250»: 1250 €', proposti, 1250);
  await pg.evaluate(() => _propostaChiudi());

  const id = db.carte[0].id;
  const cambiaPrezzo = async (testo) => {
    pg.evaluate(([i, p]) => modificaCampoInline(i, 'carte', 'prezzo', p, 'Prezzo (€)', 'numero'), [id, db.carte[0].prezzo]).catch(() => {});
    await pg.waitForSelector(`${finestra} .avviso-campo`);
    const prima = await pg.inputValue(`${finestra} .avviso-campo`);
    if (testo) await pg.fill(`${finestra} .avviso-campo`, testo);
    await pg.click(`${finestra} .btn-main`);
    await pg.waitForTimeout(600);
    return prima;
  };
  uguale('prezzo con tre decimali: salvato senza toccarlo resta uguale', [await cambiaPrezzo(''), db.carte[0].prezzo], ['3,125', 3.125]);
  await cambiaPrezzo('1.250');
  uguale('prezzo della carta, «1.250»: 1250 €', db.carte[0].prezzo, 1250);

  uguale('nessun errore nella pagina', errori, []);
  await via();
  await browser.close();
  chiudi();
})().catch((e) => { console.log('CRASH', e.stack); process.exit(1); });

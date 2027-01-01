// Shop della Polvere (1/1/2027): index.html vero in Chromium, con articoli, acquisti e saldo in un database finto.
//   - prima di comprare o regalare chiede conferma, col prezzo e quello che resta; «Annulla» non compra, due tocchi non
//     comprano due volte;
//   - comprato: saldo nuovo anche nella barra in alto, articolo «tuo» e nello Zaino;
//   - un errore si vede dove si è premuto, anche nello Zaino; se dopo l'acquisto lo Shop non si rilegge lo dice, e non lo
//     mostra ancora da comprare;
//   - Shop, movimenti e persone a cui regalare che non si leggono: lo dice, e si può riprovare;
//   - Impostazioni → Zaino apre lo Zaino;
//   - sul telefono «indietro» chiude prima il foglio dell'articolo, poi la pagina.
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const { IO, carta, lancia, apriSito, tabella } = require('./lib/sito-finto');
const { uguale, controlla, chiudi } = require('./lib/verifica');

const BILL = '00000000-0000-4000-8000-0000000000bb';

(async () => {
  const browser = await lancia();
  const articolo = (id, nome, prezzo, altro) => ({ id, chiave: id, nome, categoria: 'cornici', descrizione: '', prezzo, limite_utente: 1, regalabile: false, stato: 'in_vendita', in_vendita_dal: '2026-01-01', fino_al: null, immagine_path: null, stile: { cornice: 'oro' }, ordine: 1, creato_il: '2026-01-01', ...altro });
  const db = { shop_articoli: [articolo('a1', 'Cornice oro', 300), articolo('a2', 'Bustina in più', 250, { categoria: 'bustine', stile: {}, limite_utente: null, regalabile: true }), articolo('a3', 'Cornice mare', 9000)],
    shop_possessi: [], shop_acquisti: [], inventario_ricompense: [] };
  let saldo = 1000, rifiuta = null;
  const guaste = new Set(['shop_articoli']);
  const risposte = {
    carte: [carta(1)], ...Object.fromEntries(Object.keys(db).map(t => [t, tabella(db, t)])),
    polvere_saldo: () => saldo,
    shop_destinatari_regalo: () => [{ user_id: BILL, nickname: 'Bill' }],
    shop_compra: (url, req) => {
      const { p_articolo, p_destinatario } = req.postDataJSON(), a = db.shop_articoli.find(x => x.id === p_articolo);
      saldo -= a.prezzo;
      db.shop_acquisti.push({ id: 'q' + db.shop_acquisti.length, articolo_id: a.id, compratore_id: IO.id, destinatario_id: p_destinatario || IO.id, prezzo: a.prezzo, rimborsato_il: null, creato_il: new Date().toISOString() });
      db.inventario_ricompense.push({ id: 'r' + db.shop_acquisti.length, tipo: 'polvere', riferimento_id: 'shop:q' + (db.shop_acquisti.length - 1), quantita: -a.prezzo, ottenuto_il: new Date().toISOString() });
      if (a.categoria === 'cornici') db.shop_possessi.push({ owner_id: IO.id, articolo_id: a.id, attivo: true });
      return { saldo };
    },
    shop_attiva: (url, req) => { const { p_articolo, p_attivo } = req.postDataJSON(); db.shop_possessi.find(p => p.articolo_id === p_articolo).attivo = p_attivo; return null; },
  };
  const { pg, errori, chiamate } = await apriSito(browser, 'index.html', { dentro: true, risposte, guaste,
    contesto: { viewport: { width: 1366, height: 860 } },
    // il database che rifiuta un comando, con il suo motivo
    prepara: (cx) => cx.route(/rpc\/shop_(compra|attiva)/, (r) => (rifiuta && r.request().method() === 'POST'
      ? r.fulfill({ status: 400, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ code: 'P0001', message: rifiuta }) }) : r.fallback())) });
  await pg.waitForFunction(() => typeof carteReali !== 'undefined' && carteReali.length === 1, null, { timeout: 15000 });
  const testo = (s) => pg.evaluate((s) => (document.querySelector(s)?.textContent || '').replace(/\s+/g, ' ').trim(), s);
  const pagina = () => testo('#shopContenuto');
  const attendi = (s, frase) => pg.waitForFunction(([s, f]) => (document.querySelector(s)?.textContent || '').includes(f), [s, frase], { timeout: 5000 });
  const comprati = () => chiamate.filter(([c]) => c === 'POST shop_compra').map(([, dati]) => dati);
  const finestra = async () => [await testo('.avviso-finestra .avviso-titolo'), await testo('.avviso-finestra .avviso-corpo')];
  const premi = async (nome) => { await pg.click(`.avviso-finestra button:has-text("${nome}")`); await pg.waitForFunction(() => !document.querySelector('.avviso-finestra')); };
  const scegli = (nome) => pg.click(`.sh-tessera:has-text("${nome}")`);

  // ── Letture che non riescono
  await pg.evaluate(() => apriDettaglioWidget('shop', null));
  await attendi('#shopContenuto', 'Non riesco a leggere lo Shop');
  controlla('Shop non letto: lo dice, senza un saldo inventato', !/0 ✧|apre presto/.test(await pagina()), await pagina());
  guaste.clear();
  await pg.click('#shopContenuto button:has-text("Riprova")');
  await attendi('#shopContenuto', 'Cornice mare');
  uguale('Riprova: ci sono gli articoli e il saldo', [await testo('.sh-saldo'), await pg.$$eval('.sh-tessera b', l => l.map(b => b.textContent))], ['1000', ['Cornice oro', 'Bustina in più', 'Cornice mare']]);

  // ── Comprare
  await scegli('Cornice mare');
  uguale('troppo caro: quanto manca, e il pulsante spento', [await testo('.sh-dettaglio .sh-btn-primario'), await pg.isDisabled('.sh-dettaglio .sh-btn-primario'), /ti mancano 8000 ✧/.test(await testo('.sh-dettaglio'))], ['Compra per 9000 ✧', true, true]);
  await scegli('Cornice oro');
  await pg.click('.sh-dettaglio .sh-btn-primario');
  await pg.waitForSelector('.avviso-finestra');
  uguale('prima di comprare chiede conferma', await finestra(), ['Comprare «Cornice oro»?', 'Costa 300 ✧, te ne restano 700.']);
  await premi('Annulla');
  uguale('Annulla: non compra niente', comprati(), []);
  await pg.evaluate(() => { const b = document.querySelector('.sh-dettaglio .sh-btn-primario'); b.click(); b.click(); });
  await pg.waitForSelector('.avviso-finestra');
  await premi('Compra');
  await attendi('.sh-dettaglio', 'È già tuo');
  uguale('due tocchi: una conferma e un acquisto solo', [comprati(), await pg.$('.avviso-finestra')], [[{ p_articolo: 'a1', p_destinatario: null }], null]);
  uguale('saldo nuovo, anche nella barra in alto', [await testo('.sh-saldo'), (await testo('.csb-currency')).replace(/\D/g, '')], ['700', '700']);
  controlla('l\'articolo comprato è già in uso', /In uso/.test(await testo('.sh-tessera.sel')), await testo('.sh-tessera.sel'));

  // ── Regalare
  guaste.add('shop_destinatari_regalo');
  await scegli('Bustina in più');
  await pg.waitForFunction(() => document.querySelectorAll('.sh-regalo option').length === 1);
  guaste.clear();
  await scegli('Cornice mare'); await scegli('Bustina in più');
  await pg.waitForFunction(() => document.querySelectorAll('.sh-regalo option').length === 2, null, { timeout: 5000 });
  controlla('persone a cui regalare: dopo un errore si rileggono riaprendo l\'articolo', true);
  await pg.selectOption('.sh-regalo select', BILL);
  await pg.click('.sh-dettaglio .sh-btn-primario');
  await pg.waitForSelector('.avviso-finestra');
  uguale('regalo: la conferma dice a chi', await finestra(), ['Regalare «Bustina in più» a Bill?', 'Costa 250 ✧, te ne restano 450.']);
  await premi('Regala');
  await attendi('.sh-saldo', '450');
  uguale('regalo: va alla persona scelta, e poi si torna a «Per me»', [comprati()[1], await pg.$eval('.sh-regalo select', s => s.value)], [{ p_articolo: 'a2', p_destinatario: BILL }, '']);

  // ── Errori
  rifiuta = 'Articolo esaurito.';
  await pg.click('.sh-dettaglio .sh-btn-primario');
  await pg.waitForSelector('.avviso-finestra'); await premi('Compra');
  await attendi('.sh-dettaglio', 'Articolo esaurito.');
  uguale('acquisto rifiutato: il motivo accanto al pulsante, e il saldo non cambia', [await testo('.sh-dettaglio .sh-errore'), await testo('.sh-saldo')], ['Articolo esaurito.', '450']);
  await pg.evaluate(() => shopScheda('zaino'));
  uguale('cambiando scheda l\'errore sparisce', [await testo('.sh-scheda.attiva'), await pg.$('.sh-errore')], ['Zaino', null]);
  await pg.evaluate(() => { shopScheda('negozio'); _impApriZaino(); });
  await attendi('#shopContenuto .sh-zaino-riga', 'Cornice oro');
  uguale('Impostazioni → Zaino apre lo Zaino', await testo('.sh-scheda.attiva'), 'Zaino');
  rifiuta = 'Non è più tuo.';
  await pg.click('.sh-zaino-riga .sh-btn');
  await attendi('#shopContenuto', 'Non è più tuo.');
  uguale('errore nello Zaino: si vede lì', await testo('.sh-pannello .sh-errore'), 'Non è più tuo.');
  rifiuta = null;
  await pg.click('.sh-zaino-riga .sh-btn');
  await attendi('.sh-zaino-riga', 'non in uso');
  controlla('…e riprovando va, e l\'errore sparisce', !(await pg.$('.sh-errore')) && db.shop_possessi[0].attivo === false);

  await pg.evaluate(() => shopScheda('negozio'));
  await scegli('Bustina in più');
  await pg.click('.sh-dettaglio .sh-btn-primario');
  await pg.waitForSelector('.avviso-finestra');
  guaste.add('shop_possessi');
  await premi('Compra');
  await attendi('#shopContenuto', 'Non riesco a leggere lo Shop');
  uguale('comprato ma non riletto: lo dice, col saldo giusto', [comprati().length, await testo('.sh-saldo')], [3, '200']);
  guaste.clear();
  await pg.click('#shopContenuto button:has-text("Riprova")');
  await attendi('#shopContenuto', 'Cornice mare');

  // ── Movimenti
  guaste.add('inventario_ricompense');
  await pg.evaluate(() => shopScheda('movimenti'));
  await attendi('#shopContenuto', 'Non riesco a leggere i movimenti');
  guaste.clear();
  await pg.click('#shopContenuto button:has-text("Riprova")');
  await attendi('#shopContenuto', 'Acquisto “Cornice oro”');
  uguale('movimenti riletti: acquisti e regali, col loro nome', await pg.$$eval('.sh-mov', l => l.map(m => [m.querySelector('b').textContent, m.querySelector('.sh-mov-q').textContent])),
    [['Acquisto “Cornice oro”', '-300 ✧'], ['Regalo “Bustina in più”', '-250 ✧'], ['Acquisto “Bustina in più”', '-250 ✧']]);

  // ── Telefono
  const tel = await apriSito(browser, 'index.html', { dentro: true, risposte, contesto: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } });
  await tel.pg.waitForFunction(() => typeof carteReali !== 'undefined' && carteReali.length === 1, null, { timeout: 15000 });
  const indietro = async () => { await tel.pg.waitForFunction(() => history.state && history.state.bindexIndietro); await tel.pg.evaluate(() => history.back()); };
  const aperti = () => tel.pg.evaluate(() => [!!document.querySelector('.sh-velo'), paginaAperta('shop')]);
  await tel.pg.evaluate(() => apriDettaglioWidget('shop', null));
  await tel.pg.tap('.sh-tessera:has-text("Cornice mare")');
  await tel.pg.waitForSelector('.sh-velo');
  await indietro();
  await tel.pg.waitForFunction(() => !document.querySelector('.sh-velo'));
  uguale('telefono: «indietro» chiude il foglio dell\'articolo, non la pagina', await aperti(), [false, true]);
  await indietro();
  await tel.pg.waitForFunction(() => !paginaAperta('shop'));
  controlla('…e poi la pagina', true);

  uguale('nessun errore nelle pagine', [...errori, ...tel.errori], []);
  await browser.close();
  chiudi();
})().catch((e) => { console.log('FALLITO  finita male: ' + (e.message || e)); process.exit(1); });

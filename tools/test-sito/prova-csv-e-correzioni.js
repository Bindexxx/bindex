// Import CSV e «Carte con problemi» (31/12/2026): index.html vero in Chromium, database finto in memoria.
//   - CSV salvato da Excel in italiano (Windows-1252): accentate giuste e colonna «Quantità» riconosciuta, come in UTF-8;
//   - invio interrotto a metà: ripartendo ogni riga arriva in coda una volta sola, anche se le prime sono già in Collezione e
//     se intanto si è usciti dalla pagina; se non parte niente si legge perché; due tocchi veloci mandano una volta sola;
//   - «Riprova», «È questa», «Correggi e riprova»: due tocchi veloci mettono la carta in coda una volta, e un link che
//     l'estensione ha trovato non più valido non riparte.
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const { IO, carta, lancia, apriSito, tabella } = require('./lib/sito-finto');
const { controlla, uguale, chiudi } = require('./lib/verifica');

const LINK = 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Obsidian-Flames/';
const problema = (id, altro) => ({ id, owner_id: IO.id, nome: `Problema ${id}`, lingua: 'IT', condizione: 'NM', qty: 1, reverse: false, first_ed: false, destinazione: 'collezione', url_diretto: null,
  errore_msg: 'non trovata su Cardmarket', opzioni_disambiguazione: null, creato_il: new Date().toISOString(), ...altro });

(async () => {
  const browser = await lancia();
  const db = { carte: [carta(900)], coda_carte: [], correzioni_manuali_carte: [], location: [] };
  let guasti = 0, attesa = 0;          // quante delle prossime scritture in coda falliscono, e quanto ci mette ognuna
  const risposte = Object.fromEntries(Object.keys(db).map(t => [t, tabella(db, t)]));
  const { pg, errori } = await apriSito(browser, 'index.html', { dentro: true, risposte, prepara: (cx) => cx.route(/\/rest\/v1\/coda_carte/, async (r) => {
    if (r.request().method() !== 'POST') return r.fallback();
    if (attesa) await new Promise(ok => setTimeout(ok, attesa));
    if (!guasti) return r.fallback();
    guasti--;
    return r.fulfill({ status: 500, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ message: 'rete assente' }) });
  }) });
  await pg.waitForFunction(() => typeof carteReali !== 'undefined' && carteReali.length === 1, null, { timeout: 15000 });
  await pg.evaluate(async () => { await caricaInserimento(); apriDettaglioWidget('impostazioni', null); importCsvApri(); });
  const leggi = (byte, nome = 'prova.csv') => pg.evaluate(([b, n]) => _importCsvLeggi(new File([new Uint8Array(b)], n)), [[...byte], nome]);
  const righe = () => pg.evaluate(() => _impCsv.righe.map(r => [r.db.nome, r.db.qty, r.db.nota, r.nota]));
  const pagina = () => pg.evaluate(() => document.getElementById('importCsvVista').textContent.replace(/\s+/g, ' '));
  const premi = (testo) => pg.evaluate((t) => { const b = [...document.querySelectorAll('#importCsvVista button')].find(x => x.textContent.includes(t)); b.click(); b.click(); }, testo);
  const fermo = () => pg.waitForFunction(() => _impCsv && !_impCsv.invio, null, { timeout: 10000 });
  const doppie = () => db.coda_carte.length - new Set(db.coda_carte.map(r => r.nome)).size;

  // ── Accentate ──
  const TESTO = 'Nome;Quantità;Note\r\nFlabébé;3;perché sì\r\n', giuste = [['Flabébé', 3, 'perché sì', '']];
  await leggi(Buffer.from(TESTO, 'latin1'));
  uguale('CSV di Excel in italiano: accentate e «Quantità» giuste', await righe(), giuste);
  await leggi(Buffer.from('\uFEFF' + TESTO, 'utf8'));
  uguale('CSV in UTF-8: come prima', await righe(), giuste);
  await leggi(Buffer.from('nome;qty\nMew;99999999999\n'));
  uguale('una quantità impossibile non blocca l\'invio: si abbassa e si dice', await righe(), [['Mew', 100000, null, 'quantità "99999999999" → 100000']]);

  // ── Non parte niente ──
  const FILE = Buffer.from('nome;qty\n' + Array.from({ length: 250 }, (_, i) => `Zubat numero ${i + 1};1`).join('\n'));
  await leggi(FILE);
  guasti = 1;
  await premi('Metti in coda');
  await fermo();
  controlla('se non parte nemmeno il primo blocco si legge il motivo', /Nessuna carta è stata messa in coda \(controlla la connessione\)/.test(await pagina()) && !db.coda_carte.length, (await pagina()).slice(-300));

  // ── Interrotto dopo il primo blocco ──
  attesa = 60;
  await pg.evaluate(() => { _impCsv.saltaGia = true; });
  const primo = pg.waitForFunction(() => _impCsv.inviate === 100, null, { timeout: 10000 }).then(() => { guasti = 1; });
  await premi('Metti in coda');
  await primo; await fermo();
  uguale('due tocchi veloci su «Metti in coda»: le prime 100, una volta sola', [db.coda_carte.length, doppie()], [100, 0]);
  controlla('a metà si può ripartire, o lasciar perdere le altre', /Il blocco 2 non è partito/.test(await pagina()) && /Riprova da qui/.test(await pagina()) && /Lascia perdere le altre/.test(await pagina()), (await pagina()).slice(-300));
  // intanto le prime 100 entrano in Collezione, e la persona tocca le scelte e gira per il sito
  db.carte.push(...db.coda_carte.map((r, i) => carta(1000 + i, { nome: r.nome, codice: null })));
  const scelte = await pg.evaluate(async () => {
    await caricaCarteReali();
    const spente = [...document.querySelectorAll('#importCsvVista select, #importCsvVista .csv-seg button, #importCsvVista .csv-salta input')].every(x => x.disabled);
    _importCsvImposta('dest', 'collezione');
    _importCsvCambiaColonna(1, 'qty');
    importCsvChiudi();
    importCsvApri();
    return [spente, carteReali.length];
  });
  uguale('a metà le scelte sono ferme', scelte, [true, 101]);
  await premi('Riprova da qui');
  await fermo();
  uguale('ripartendo ogni riga arriva in coda, una volta sola', [db.coda_carte.length, doppie(), db.coda_carte[249]?.nome], [250, 0, 'Zubat numero 250']);
  controlla('alla fine lo dice', /In coda: 250 carte/.test(await pagina()), (await pagina()).slice(-300));
  await pg.evaluate(() => { importCsvChiudi(); importCsvApri(); });
  controlla('finito l\'invio si riparte da un file nuovo', /Trascina qui il file CSV/.test(await pagina()));
  // lasciar perdere
  db.coda_carte.length = 0;
  await leggi(FILE);
  await pg.evaluate(() => _importCsvImposta('saltaGia', false));
  const ancora = pg.waitForFunction(() => _impCsv.inviate === 100, null, { timeout: 10000 }).then(() => { guasti = 1; });
  await premi('Metti in coda');
  await ancora; await fermo();
  await premi('Lascia perdere le altre');
  controlla('«Lascia perdere le altre»: restano in coda solo le prime 100', db.coda_carte.length === 100 && /Trascina qui il file CSV/.test(await pagina()), db.coda_carte.length);

  // ── Carte con problemi ──
  db.coda_carte.length = 0;
  db.correzioni_manuali_carte.push(
    problema('p1', { url_diretto: LINK + 'Vecchio', errore_msg: 'link Cardmarket non più valido e nessun risultato cercando per nome' }),
    problema('p2', { url_diretto: LINK + 'Buono', errore_msg: 'nessuna risposta entro il timeout (dopo 3 tentativi automatici)', reverse: true }),
    problema('p3', { url_diretto: LINK + 'Vecchio', errore_msg: '❌ link non più valido: scegli la versione', opzioni_disambiguazione: [{ label: 'Mew V1', urlSingles: LINK + 'Mew-V1' }, { label: 'Mew V2', urlSingles: LINK + 'Mew-V2' }] }),
    problema('p4', { url_diretto: LINK + 'Altra', errore_msg: 'variante Reverse Holo non trovata su Cardmarket' }));
  await pg.evaluate(() => caricaCarteConProblemi());
  const riga = (id) => `#listaCarteProblemi [data-correzione="${id}"]`;
  const inCoda = () => db.coda_carte.map(r => [r.nome, r.url_diretto && r.url_diretto.replace(LINK, ''), r.reverse]);
  const libero = () => pg.waitForFunction(() => !_lavoriInCorso.size, null, { timeout: 10000 });
  const tocca = (id, testo) => pg.evaluate(([i, t]) => { const b = [...document.querySelectorAll(`#listaCarteProblemi [data-correzione="${i}"] button`)].find(x => x.textContent.includes(t)); b.click(); b.click(); }, [id, testo]);

  guasti = 1;
  await tocca('p1', ' Riprova');
  controlla('mentre lavora i pulsanti della riga sono spenti, gli altri no', await pg.evaluate(() => [...document.querySelectorAll('[data-correzione="p1"] button')].every(b => b.disabled) && ![...document.querySelectorAll('[data-correzione="p2"] button')].some(b => b.disabled)));
  await libero();
  uguale('se non riparte resta lì, con i pulsanti accesi e il motivo', [db.coda_carte.length, await pg.locator(riga('p1') + ' button:disabled').count(), await pg.evaluate(() => /Non rimessa in coda: controlla la connessione/.test(document.body.textContent))], [0, 0, true]);
  await tocca('p1', ' Riprova');
  await libero();
  uguale('«Riprova» toccato due volte: una sola in coda, senza il link non più valido', inCoda(), [['Problema p1', null, false]]);
  await tocca('p2', ' Riprova');
  await libero();
  uguale('«Riprova» dopo un altro errore: il link resta', inCoda()[1], ['Problema p2', 'Buono', true]);
  await tocca('p3', 'Mew V2');
  await libero();
  uguale('«È questa» toccato due volte: una sola in coda, con quel link', inCoda().slice(2), [['Mew V2', 'Mew-V2', false]]);
  const nome = pg.evaluate(() => modificaERiprovaCartaFallita('p4', 'Problema p4'));
  await pg.waitForSelector('.dialogo-testo, dialog input, .sc-dialogo input, [role="dialog"] input', { timeout: 5000 }).catch(() => {});
  await pg.evaluate(() => { const i = [...document.querySelectorAll('input')].find(x => x.value === 'Problema p4'); i.value = 'Un altro nome'; i.dispatchEvent(new Event('input', { bubbles: true })); });
  await pg.getByRole('button', { name: 'Riprova con questo nome' }).click();
  await nome;
  uguale('«Correggi e riprova» con un altro nome: si cerca quello, non il link di prima', inCoda().slice(3), [['Un altro nome', null, false]]);
  uguale('l\'elenco si svuota', [db.correzioni_manuali_carte.length, await pg.evaluate(() => document.getElementById('pannelloCarteProblemi').style.display)], [0, 'none']);

  uguale('nessun errore nella pagina', errori, []);
  await browser.close();
  chiudi();
})().catch((e) => { console.error(e); process.exit(1); });

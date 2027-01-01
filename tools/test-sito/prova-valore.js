// Valore collezione e Variazione valore (1/1/2027): index.html vero in Chromium, con storico e movimenti in un database finto.
//   - pezzi e media contano le copie; i sealed stanno a parte; i binder fuori dal valore non contano;
//   - la differenza con 7 giorni fa si divide in entrate, uscite e prezzi, e la somma torna;
//   - il primo giorno, lo storico o i movimenti che non si leggono: si dice, e si può riprovare;
//   - il valore del giorno si scrive da solo; se non riesce si riprova, e dopo un'ora si aggiorna;
//   - i movimenti scritti dal sito: prezzo e copie cambiati insieme, nome nuovo, più carte eliminate insieme;
//   - il prezzo di prima si calcola con le copie di allora; oltre i 1.000 movimenti letti lo dice.
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const { IO, carta, lancia, apriSito, tabella } = require('./lib/sito-finto');
const { controlla, uguale, chiudi } = require('./lib/verifica');

const fa = (giorni, ore = 0) => new Date(Date.now() - giorni * 864e5 - ore * 36e5).toISOString();
const giorno = (n) => new Date(Date.now() - n * 864e5).toLocaleDateString('sv');          // AAAA-MM-GG, ora di qui

(async () => {
  const browser = await lancia();
  const pikachu = carta(1, { nome: 'Pikachu', qty: 2, prezzo: 10 }), mew = carta(2, { nome: 'Mew', prezzo: 30, location: 'Scatola' }), ditto = carta(3, { nome: 'Ditto', prezzo: 500, location: 'In vendita' });
  let n = 0;
  const movimento = (tipo_evento, oggetto_id, quantita_delta, prezzo_unitario, valore_delta, avvenuto_il, altro) => ({ id: ++n, owner_id: IO.id, oggetto_tipo: 'carta', tipo_evento, oggetto_id, nome_snapshot: '?', quantita_delta, prezzo_unitario, valore_delta, avvenuto_il, fonte: 'sito', ...altro });
  const db = {
    carte: [pikachu, mew, ditto],
    prodotti_sealed: [{ id: 'p1', nome: 'ETB', qty: 2, owner_id: IO.id, stato: 'collezione', prezzo: 50, created_at: fa(20) }],
    binders: [{ id: 'b1', owner_id: IO.id, nome: 'Extra', tipo: 'extra', stato_pubblicazione: 'privato', created_at: fa(90) },
      { id: 'b2', owner_id: IO.id, nome: 'In vendita', tipo: 'location', location_valore: 'In vendita', escludi_valore_collezione: true, stato_pubblicazione: 'privato', created_at: fa(90) }],
    storico_valore_collezione: [],
    movimenti_collezione: [
      movimento('aggiunta', pikachu.id, 2, 10, 20, fa(9)),
      movimento('aggiunta', mew.id, 1, 25, 25, fa(3)),
      movimento('aggiunta', ditto.id, 1, 500, 500, fa(3)),                 // fuori dal valore
      movimento('rimozione', 'via', -1, 20, -20, fa(2)),
      movimento('aggiunta', 'p1', 2, 50, 100, fa(2), { oggetto_tipo: 'sealed' }),
      movimento('prezzo_automatico', mew.id, null, 30, 5, fa(1), { fonte: 'estensione' }),
    ],
  };
  const storico = [[10, 20, 1], [7, 40, 2], [1, 45, 3]].map(([g, valore, pezzi]) => ({ owner_id: IO.id, giorno: giorno(g), valore_totale: valore, pezzi_totali: pezzi, registrato_il: fa(g) }));
  const guaste = new Set(['storico_valore_collezione']), risposte = Object.fromEntries(Object.keys(db).map(t => [t, tabella(db, t, t === 'storico_valore_collezione' ? 'owner_id,giorno' : 'id')]));
  const letto = (t, ordine) => (url, req) => tabella(db, t, 'owner_id,giorno')(url, req).slice().sort((a, b) => b[ordine].localeCompare(a[ordine]) || b.id - a.id);
  risposte.storico_valore_collezione = letto('storico_valore_collezione', 'giorno');
  risposte.movimenti_collezione = (url, req) => {
    if (req.method() === 'POST') { db.movimenti_collezione.push(...req.postDataJSON().map(r => ({ id: ++n, avvenuto_il: fa(0), ...r }))); return []; }
    const dopo = (url.searchParams.get('avvenuto_il') || 'gt.').slice(3), copie = url.searchParams.has('quantita_delta');
    return letto('movimenti_collezione', 'avvenuto_il')(url, req).filter(m => m.avvenuto_il > dopo && (!copie || m.quantita_delta !== null));
  };
  const { pg, errori, chiamate } = await apriSito(browser, 'index.html', { dentro: true, risposte, guaste, contesto: { viewport: { width: 1366, height: 860 } },
    // l'attesa prima della prima istantanea, di un minuto e di un'ora: qui le fa partire la prova
    prepara: (cx) => cx.addInitScript(() => {
      const vero = window.setTimeout; window.attese = [];
      window.setTimeout = (f, ms, ...altro) => { if (/istantaneaValore/i.test(String(f) + (f && f.name))) { window.attese.push([ms, f]); return 0; } return vero(f, ms, ...altro); };
    }) });
  await pg.waitForFunction(() => typeof carteReali !== 'undefined' && carteReali.length === 3 && prodottiSealedReali.length === 1, null, { timeout: 15000 });
  const testo = (s) => pg.evaluate((s) => (document.querySelector(s)?.textContent || '').replace(/\s+/g, ' ').trim(), s);
  const testi = (s) => pg.$$eval(s, l => l.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
  const attendi = (s, frase) => pg.waitForFunction(([s, f]) => (document.querySelector(s)?.textContent || '').replace(/\s+/g, ' ').includes(f), [s, frase], { timeout: 5000 });
  const vai = (p) => pg.evaluate((p) => { apriDettaglioWidget(p, null); }, p);
  // una tessera come si vede: le righe, e il testo di quella grande
  const tessera = (w) => pg.evaluate(async (w) => {
    const { righe, dati } = await CATALOGO_WIDGET[w].preview(), d = document.createElement('div');
    if (dati) { const c = _ballCORPI[w](dati); d.innerHTML = c.inline + ' ' + c.blocco; d.querySelectorAll('p, div, span').forEach(x => x.append(' ')); }
    return [righe[0], d.textContent.replace(/\s+/g, ' ').trim()];
  }, w);

  // ── L'istantanea del giorno
  await pg.waitForFunction(() => window.attese.length === 1);
  const scatta = async () => { const quante = await pg.evaluate(() => { const [, f] = attese.at(-1); f(); return attese.length; }); await pg.waitForFunction((q) => attese.length > q, quante); return pg.evaluate(() => attese.at(-1)[0]); };
  uguale('la prima poco dopo l\'apertura; se non si scrive si riprova dopo un minuto', [await pg.evaluate(() => attese[0][0]), await scatta()], [25000, 60000]);

  // ── Storico che non si legge, primo giorno
  uguale('storico non letto: la tessera non dice «In raccolta»', await tessera('variazione_valore'), ['—', '']);
  await vai('valore');
  await attendi('#valoreContenuto', 'Non riesco a leggere lo storico del valore');
  controlla('…e la pagina dà lo stesso valore, location e movimenti', /50,00 €.*3 pezzi · media 16,67 €.*Per location.*Aggiunte alla collezione/.test(await testo('#valoreContenuto')), await testo('#valoreContenuto'));
  guaste.clear();
  await pg.click('#valoreContenuto button:has-text("Riprova")');
  await attendi('#valoreContenuto', 'dal secondo giorno qui c’è l’andamento');
  uguale('primo giorno: il valore, e domani la differenza', await tessera('variazione_valore'), ['In raccolta', 'Variazione 50,00 € primo giorno misurato Domani compare la differenza con oggi.']);

  uguale('l\'istantanea poi si aggiorna ogni ora', await scatta(), 3600000);
  const scritta = () => db.storico_valore_collezione.find(r => r.giorno === giorno(0));
  uguale('…con il valore e le copie, senza quelle fuori dal valore', [scritta().valore_totale, scritta().pezzi_totali], [50, 3]);

  // ── Sette giorni dopo
  db.storico_valore_collezione.push(...storico);
  await pg.evaluate(() => { _variazioneLetta = null; });
  uguale('Valore: pezzi e media sulle copie', await tessera('valore_collezione'), ['50 €', await pg.evaluate(() => `Valore collezione ${formattaEuroTondo(50)} 3 pezzi · media ${formattaEuroTondo(50 / 3)} Le più preziose`)]);
  uguale('Variazione: prezzi + entrate + uscite fanno la differenza', await tessera('variazione_valore'),
    ['+10,00 € in 7 giorni', 'Variazione +10,00 € in 7 giorni · 50,00 € oggi Prezzi +5,00 € Entrate (1) +25,00 € Uscite (1) −20,00 €']);
  guaste.add('movimenti_collezione');
  await pg.evaluate(() => { _variazioneLetta = null; });
  uguale('movimenti non letti: niente entrate inventate', await tessera('variazione_valore'), ['—', '']);
  await pg.evaluate(() => { _movimenti = undefined; });
  await vai('valore');
  await attendi('#valoreContenuto', 'Non riesco a leggere i movimenti');
  uguale('la pagina intanto ha la pillola e il grafico', [await testo('.val-pillola'), await pg.$$eval('.val-g-linea', l => l.length)], ['▲ 10 € in 7 giorni', 1]);
  guaste.clear();
  await pg.click('#valoreContenuto button:has-text("Riprova")');
  await attendi('#valoreContenuto', 'Oscillazione di mercato');
  uguale('Cosa l\'ha mosso, ultimi 7 giorni', await testi('.val-mosso-riga'), ['Oscillazione di mercato1 variazione +5,00 €', 'Aggiunte alla collezione2 carte +125,00 €', 'Rimozioni1 rimozione −20,00 €']);
  uguale('Per location: i sealed a parte', await testi('.val-loc-testa'), ['Sealed · a parte, non nel totale100,00 €', 'Scatola30,00 €', 'Album20,00 €']);

  // ── I movimenti che scrive il sito
  const nuovi = async (quanti, fai) => {
    const prima = db.movimenti_collezione.length;
    await fai();
    for (let i = 0; i < 100 && db.movimenti_collezione.length < prima + quanti; i++) await pg.waitForTimeout(50);
    return db.movimenti_collezione.slice(prima).map(m => [m.tipo_evento, m.nome_snapshot, m.quantita_delta, m.prezzo_unitario, m.valore_delta]);
  };
  uguale('prezzo, copie e nome cambiati insieme: due movimenti che fanno la differenza', await nuovi(2, async () => {
    await pg.evaluate((id) => apriModificaCarta(id), mew.id);
    await pg.fill('#editNome', 'Mew ex'); await pg.fill('#editPrezzo', '40'); await pg.fill('#editQty', '3');
    await pg.click('#btnSalvaModificaCarta');
  }), [['prezzo_manuale', 'Mew ex', null, 40, 10], ['variazione_quantita', 'Mew ex', 2, 40, 80]]);
  await pg.waitForFunction(() => carteReali.some(c => c.name === 'Mew ex' && c.qty === 3));

  await vai('variazione');
  await attendi('#variazioneContenuto', 'Mew ex');
  const righe = await testi('#variazione .var-riga-meta');
  uguale('il prezzo di prima si conta sulle copie di allora', righe.filter(r => /→/.test(r)).map(r => r.replace(/ · \d\d:\d\d$/, '')), ['Prezzo a mano · 30,00 € → 40,00 €', 'Mercato · 25,00 € → 30,00 €']);
  uguale('da quanto a quanto, con i sealed', (await testo('.var-testa .pg-sotto')).replace(/\s*·\s*/g, ' · '), 'in 7 giorni · da 40,00 € a 240,00 € · 6 movimenti');

  const eliminate = await nuovi(2, async () => {
    await pg.evaluate((ids) => { ids.forEach(id => _righeScelte.set(id, 'carte')); eliminaSelezionate(); }, [pikachu.id, mew.id]);
    await pg.click('.avviso-finestra button:has-text("Elimina")');
  });
  uguale('più carte eliminate insieme: un\'uscita per ognuna', eliminate, [['rimozione', 'Pikachu', -2, 10, -20], ['rimozione', 'Mew ex', -3, 40, -120]]);

  // ── Più di mille movimenti
  db.movimenti_collezione = Array.from({ length: 1000 }, (_, i) => movimento('prezzo_automatico', pikachu.id, null, 10, 0.01, fa(0, i / 100)));
  await vai('variazione');
  await attendi('#variazioneContenuto', 'contati solo gli ultimi 1000 movimenti');
  await vai('valore');
  await attendi('#valoreContenuto', 'Contati solo gli ultimi 1000 movimenti');

  uguale('nessun errore nella pagina', errori, []);
  await browser.close();
  chiudi();
})().catch((e) => { console.error('CRASH', e); process.exit(1); });

// Scambi e «Da fare» quando una lettura non riesce (1/1/2027): index.html vero in Chromium, con un database finto.
//   - Scambi: quello che non si legge resta com'era, e la pagina lo dice; Riprova;
//   - Da fare: una lettura non riuscita non passa per «fatto» né per «tutto in ordine»; le altre voci ci sono lo stesso;
//   - le cose fatte insieme, o una dietro l'altra, si salvano tutte;
//   - le carte da correggere: con un errore vale l'ultimo numero letto, e non parte una notifica falsa.
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const { IO, carta, lancia, apriSito, tabella } = require('./lib/sito-finto');
const { uguale, chiudi } = require('./lib/verifica');

const fa = (giorni) => new Date(Date.now() - giorni * 864e5).toISOString();
const BILL = '00000000-0000-4000-8000-0000000000bb', ADA = '00000000-0000-4000-8000-0000000000ad';

(async () => {
  const browser = await lancia();
  const riga = (id, da, a, nome, altro) => ({ id, richiesta_id: 'r' + id, richiedente_id: da, proprietario_id: a, stato_riga: 'in_attesa', quantita_richiesta: 1, prezzo_congelato: 4, snapshot: { nome }, creato_il: fa(1),
    richieste_scambio: { richiedente_id: da, proprietario_id: a, tipo: 'richiesta', creato_il: fa(1) }, ...altro });
  const db = {
    carte: [carta(1, { nome: 'Ditto', location: '?' }), carta(2, { nome: 'Onix', ultimo_controllo: fa(20) }), carta(3)],
    wishlist: [{ id: 'w1', owner_id: IO.id, nome: 'Mew', codice: 'MEW 151', qty: 1, lingua: 'IT', condizione: 'NM', prezzo: 10, prezzo_obiettivo: 12, created_at: fa(9) }],
    correzioni_manuali_carte: [{ id: 'k1', owner_id: IO.id, nome: 'Zorua', creato_il: fa(1) }],
    richieste_scambio_righe: [riga('1', BILL, IO.id, 'Zubat'), riga('2', IO.id, ADA, 'Eevee')],
    richieste_scambio: [{ id: 'p1', tipo: 'proposta', stato: 'aperta', stato_proposta: 'in_attesa', richiedente_id: ADA, proprietario_id: IO.id, euro_da_richiedente: 0, euro_da_proprietario: 0, creato_il: fa(2), aggiornato_il: fa(2),
      richieste_scambio_righe: [{ id: 'x1', richiedente_id: ADA, proprietario_id: IO.id, quantita_richiesta: 1, stato_riga: 'in_attesa', prezzo_congelato: 7, snapshot: { nome: 'Abra' } }] }],
    missioni_completate: [], preferenze_utente: [{ owner_id: IO.id, dafare_risolti: JSON.stringify({ vecchia: { testo: 'Cosa di ieri', risoltoIl: fa(0.5) }, antica: { testo: 'Cosa di due giorni fa', risoltoIl: fa(2) } }) }],
  };
  const guaste = new Set(), risposte = Object.fromEntries(Object.keys(db).map(t => [t, tabella(db, t, t === 'preferenze_utente' ? 'owner_id' : 'id')]));
  risposte.ottieni_nicknames = () => [{ owner_id: BILL, nickname: 'Bill' }, { owner_id: ADA, nickname: 'Ada' }];
  risposte.leggi_stato_claim_gruppo = () => [{ dispositivo: 'PC-1' }];
  const preferenze = risposte.preferenze_utente;
  risposte.preferenze_utente = async (url, req) => { const dati = preferenze(url, req).map(r => ({ ...r })); await new Promise(ok => setTimeout(ok, 100)); return dati; };     // il database ci mette un po'
  const { pg, errori } = await apriSito(browser, 'index.html', { dentro: true, risposte, guaste, contesto: { viewport: { width: 1366, height: 860 } } });
  await pg.waitForFunction(() => typeof carteReali !== 'undefined' && carteReali.length === 4 && _elencoPrezziScaduti.length === 1, null, { timeout: 15000 });
  const testo = (s) => pg.evaluate((s) => (document.querySelector(s)?.textContent || '').replace(/\s+/g, ' ').trim(), s);
  const testi = (s) => pg.$$eval(s, l => l.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
  const attendi = (s, frase) => pg.waitForFunction(([s, f]) => (document.querySelector(s)?.textContent || '').replace(/\s+/g, ' ').includes(f), [s, frase], { timeout: 5000 });
  const rotte = (...nomi) => { guaste.clear(); nomi.forEach(n => guaste.add(n)); };

  // ── Scambi
  const scambi = () => pg.evaluate(() => apriPaginaRichieste());
  const schede = () => testi('#richiesteContenuto .match-tabbtn');
  const avviso = async () => (await testo('#richiesteContenuto .stato-vuoto')).replace(' Riprova', '');
  const NON_LETTI = 'Non riesco a leggere tutti gli scambi: controlla la connessione e riprova.';
  await pg.evaluate(() => { const vera = apriPaginaRichieste; apriPaginaRichieste = () => {}; apriDettaglioWidget('richieste', null); apriPaginaRichieste = vera; });
  rotte('richieste_scambio_righe', 'richieste_scambio');
  await scambi();
  uguale('Scambi non letti: lo dice, non «Nessuno scambio ancora»', [await avviso(), await schede(), await testo('#richiesteRiepilogo')], [NON_LETTI, [], '']);
  rotte('richieste_scambio');
  await pg.click('#richiesteContenuto button:has-text("Riprova")');
  await attendi('#richiesteContenuto', 'Bill');
  uguale('le proposte no, le richieste sì: si vedono quelle, e dice che non è tutto', [await avviso(), await schede()], [NON_LETTI, ['Da fare · 1', 'In corso · 1', 'Storico · 0']]);
  rotte();
  await pg.click('#richiesteContenuto button:has-text("Riprova")');
  await attendi('#richiesteContenuto', 'Ada');
  uguale('Riprova: tutto', [await avviso(), await schede()], ['', ['Da fare · 2', 'In corso · 1', 'Storico · 0']]);
  rotte('richieste_scambio_righe');
  db.richieste_scambio[0].stato_proposta = 'rifiutata';
  await scambi();
  uguale('una parte sola non letta: l\'altra si aggiorna, quella resta com\'era', [await avviso(), await schede()], [NON_LETTI, ['Da fare · 1', 'In corso · 1', 'Storico · 1']]);
  db.richieste_scambio[0].stato_proposta = 'in_attesa';

  // ── Tessere
  const tessera = (w) => pg.evaluate(async (w) => { const t = await CATALOGO_WIDGET[w].preview(); return [t.righe[0], !!t.dati]; }, w);
  uguale('tessera Scambi mai letta', await tessera('richieste'), ['—', false]);
  rotte();
  uguale('…letta', await tessera('richieste'), ['2 da gestire', true]);
  rotte('richieste_scambio');
  await pg.evaluate(() => { _widgetRichiesteCache.quando = 0; });
  uguale('…poi non riletta: resta quella di prima', await tessera('richieste'), ['2 da gestire', true]);
  rotte();

  // ── Da fare
  const rileggi = () => pg.evaluate(() => { _contaCodaErroriRecente = null; _dispositiviRecente = null; _widgetRichiesteSvuotaCache(); homeRileggi('missioni', 'richieste'); });
  const daFare = async () => { await rileggi(); await pg.evaluate(() => renderPaginaDaFare()); return { riepilogo: await testo('#daFareRiepilogo'), voci: await testi('#daFareLista .co-tit'), fatte: await testi('#daFareLista .co-fatto s'), avviso: (await testo('#daFareLista .stato-vuoto')).replace(' Riprova', '') }; };
  await pg.evaluate(() => apriDettaglioWidget('dafare', null));
  await attendi('#daFareLista', 'Il gruppo adesso');
  const TUTTE = ['2 scambi da gestire', '1 carta da correggere', '1 prezzo da aggiornare', 'Mew è sotto il tuo obiettivo', '1 carta ancora in “?”'];
  uguale('tutte le voci, e le cose fatte nelle ultime 24 ore', await daFare(), { riepilogo: '3 cose da fare adesso · 2 opportunità', voci: TUTTE, fatte: ['Cosa di ieri'], avviso: '' });
  uguale('«e un\'altra», «e altre 2»', await pg.evaluate(() => [[], ['Mew'], ['Mew', 'Abra', 'Zorua'], ['Mew', 'Abra', 'Zorua', 'Gengar']].map(n => _daFareNomi(n.map(name => ({ name }))))), ['', 'Mew', 'Mew, Abra e un\'altra', 'Mew, Abra e altre 2']);
  uguale('il gruppo e le missioni', [await testo('#daFareLista .co-gruppo'), (await testo('#daFareLista .co-riga-miss')).replace(/·.*/, '').trim()], ['1 dispositivo al lavoro sui prezzi', 'Missioni del giorno0 di 4']);

  rotte('richieste_scambio', 'correzioni_manuali_carte', 'missioni_completate', 'leggi_stato_claim_gruppo');
  uguale('scambi e missioni non letti: non sono «fatti»; delle carte da correggere vale l\'ultimo numero', await daFare(),
    { riepilogo: '2 cose da fare adesso · 2 opportunità', voci: TUTTE.slice(1), fatte: ['Cosa di ieri'], avviso: 'Non riesco a leggere gli scambi, le missioni: controlla la connessione e riprova.' });
  uguale('…e non dice che nessuno è al lavoro', await testo('#daFareLista .co-gruppo'), 'Non riesco a sapere se qualcuno è al lavoro');
  rotte();
  uguale('tornata la rete non c\'è niente di falso fra le cose fatte', await daFare(), { riepilogo: '3 cose da fare adesso · 2 opportunità', voci: TUTTE, fatte: ['Cosa di ieri'], avviso: '' });

  // le notifiche
  await pg.evaluate(() => { window.avvisi = []; _mostraNotificaPush = (t) => avvisi.push(t); });
  const controlla = async () => { await rileggi(); return pg.evaluate(async () => { await _controllaNotifichePush(); return avvisi.splice(0); }); };
  const notifiche = [await controlla()];
  rotte('correzioni_manuali_carte'); await pg.evaluate(() => { _contaCodaErroriUltimo = null; }); notifiche.push(await controlla());
  rotte(); notifiche.push(await controlla());
  db.correzioni_manuali_carte.push({ id: 'k2', owner_id: IO.id, nome: 'Abra', creato_il: fa(0) }); notifiche.push(await controlla());
  uguale('notifica solo quando ce n\'è una nuova davvero, non dopo un errore', notifiche, [[], [], [], ['Nuova carta da correggere in Inserimento']]);

  // due cose fatte una dietro l'altra, mentre la prima si sta ancora salvando
  db.correzioni_manuali_carte = [];
  await rileggi();
  await pg.evaluate(() => CATALOGO_WIDGET.suggerimento.preview());
  db.carte[0].location = 'Album';
  db.wishlist[0].prezzo = 20;
  await pg.evaluate(() => caricaCarteReali());
  const dopo = await daFare();
  uguale('le cose fatte ci sono tutte', [dopo.voci, dopo.fatte.sort()], [['2 scambi da gestire', '1 prezzo da aggiornare'], ['1 carta ancora in “?”', '1 carta da correggere', '1 in wishlist sotto obiettivo', 'Cosa di ieri']]);
  uguale('…anche nelle impostazioni dell\'account', Object.keys(JSON.parse(db.preferenze_utente[0].dafare_risolti)).sort(), ['antica', 'coda_errori', 'elementi_senza_location', 'vecchia', 'wishlist_obiettivo']);

  // niente da fare: lo dice solo se ha letto tutto
  db.richieste_scambio_righe = []; db.richieste_scambio = []; db.carte[1].ultimo_controllo = fa(0);
  await pg.evaluate(() => caricaCarteReali());
  await daFare();
  uguale('tutto in ordine', [await testo('#daFareRiepilogo'), await testo('#daFareLista .co-principale'), (await tessera('suggerimento'))[0]], ['Niente da fare adesso', 'Niente da fare, tutto in ordine.', 'Tutto in ordine']);
  rotte('richieste_scambio');
  const incerto = await daFare();
  uguale('…ma non se gli scambi non si leggono', [incerto.riepilogo, incerto.avviso, (await tessera('suggerimento'))[0]], ['', 'Non riesco a leggere gli scambi: controlla la connessione e riprova.', '—']);

  uguale('nessun errore nella pagina', errori, []);
  await browser.close();
  chiudi();
})().catch((e) => { console.error('CRASH', e); process.exit(1); });

// Pagina Controllo prezzi e «Prezzi aggiornati» (1/1/2027): index.html vero in Chromium, con gli ordini in un database finto.
//   - il pulsante conta quello che si controlla davvero, con le location e gli scaffali scelti; quelli nuovi ci sono
//     riaprendo la pagina, e una scelta che non c'è più si dimentica;
//   - parte un ordine per ogni riquadro spuntato che ha qualcosa da controllare, con le sue scelte; due tocchi veloci non
//     ne fanno partire due; se non riesce lo dice, e non scrive «Controllo avviato»;
//   - l'elenco si aggiorna da solo finché un controllo è aperto, con quanti prezzi sono saliti e scesi; una lettura non
//     riuscita non lo ferma e non lo svuota, con la pagina chiusa non si chiede più niente;
//   - Annulla; Riprova con le stesse scelte;
//   - «Prezzi aggiornati»: un errore non sembra un periodo senza variazioni, e si può riprovare.
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const { IO, carta, lancia, apriSito, tabella } = require('./lib/sito-finto');
const { controlla, uguale, chiudi } = require('./lib/verifica');

const fa = (minuti) => new Date(Date.now() - minuti * 60000).toISOString();

(async () => {
  const browser = await lancia();
  const db = {
    carte: [carta(1, { location: 'Album' }), carta(2, { location: 'Album' }), carta(3, { location: 'Scatola' }), carta(4, { location: '' })],
    wishlist: [{ id: 'w1', owner_id: IO.id, nome: 'Mew', codice: 'MEW 151', qty: 1, lingua: 'IT', condizione: 'NM', prezzo: 10, created_at: fa(900) }],
    prodotti_sealed: [['p1', 'ETB'], ['p2', 'Box'], ['p3', 'Tin']].map(([id, nome]) => ({ id, nome, qty: 1, owner_id: IO.id, stato: 'collezione', prezzo: 10, created_at: fa(900) })),
    scaffali: [{ id: 's1', tipo: 'vetrina', nome: 'Vetrina' }, { id: 's2', tipo: 'scambio', nome: 'Scambio' }].map(s => ({ owner_id: IO.id, stato_pubblicazione: 'privato', ...s })),
    scaffale_prodotti: [{ owner_id: IO.id, scaffale_id: 's1', prodotto_id: 'p1', quantita_offerta: 0, aggiunta_il: fa(800) }],
    ordini: [], ordini_parametri_privati: [],
  };
  const guaste = new Set(), risposte = Object.fromEntries(Object.keys(db).map(t => [t, tabella(db, t)]));
  const ordine = (tipo, parametri, altro = {}) => {
    const o = { id: 'o' + db.ordini.length, tipo, parametri, creato_da: IO.id, stato: 'pending', creato_il: fa(0), iniziato_il: null, completato_il: null, risultato: null, errore_msg: null, ...altro };
    db.ordini.push(o);
    return o;
  };
  let giorni = { oggi: [] };
  Object.assign(risposte, {
    ordini: (url, req) => {
      if (req.method() === 'POST') { const { tipo, parametri } = req.postDataJSON(); ordine(tipo, parametri); return []; }
      return tabella(db, 'ordini')(url, req).sort((a, b) => b.creato_il.localeCompare(a.creato_il));
    },
    crea_ordine_controllo_prezzi: (url, req) => {
      const p = req.postDataJSON(), o = ordine('controlla_prezzi', { aiutaGruppo: p.p_aiuta_gruppo, ...(p.p_soglia ? { sogliaVariazione: p.p_soglia } : {}) });
      db.ordini_parametri_privati.push({ ordine_id: o.id, owner_id: IO.id, locations: p.p_locations });
      return o.id;
    },
    annulla_ordine: (url, req) => { Object.assign(db.ordini.find(o => o.id === req.postDataJSON().p_ordine_id), { stato: 'annullato', completato_il: fa(0) }); return null; },
    leggi_variazioni_da: () => giorni.oggi,
  });
  const { pg, errori, chiamate } = await apriSito(browser, 'index.html', { dentro: true, risposte, guaste,
    // le attese fra una lettura e l'altra, venti volte più corte
    prepara: (cx) => cx.addInitScript(() => {
      const vero = window.setTimeout; window.attese = [];
      window.setTimeout = (f, ms, ...altro) => { if (ms === 3000 || ms === 15000) { window.attese.push(ms); ms /= 20; } return vero(f, ms, ...altro); };
    }) });
  await pg.waitForFunction(() => typeof carteReali !== 'undefined' && carteReali.length === 5 && prodottiSealedReali.length === 3, null, { timeout: 15000 });
  const testo = (s) => pg.evaluate((s) => (document.querySelector(s)?.textContent || '').replace(/\s+/g, ' ').trim(), s);
  const vai = async (pagina) => { await pg.evaluate((p) => apriDettaglioWidget(p, null), pagina); };
  const avvio = async () => [await testo('#pzAvviaTesto'), await pg.evaluate(() => document.getElementById('pzAvvia').disabled)];
  const spunta = (...tipi) => pg.evaluate((tipi) => ['Collezione', 'Wishlist', 'Sealed'].forEach(t => { const c = document.getElementById('pz' + t); if (c.checked !== tipi.includes(t)) c.click(); }), tipi);
  const pastiglie = (id) => pg.evaluate((id) => [...document.getElementById(id).children].map(p => (p.getAttribute('aria-pressed') === 'true' ? '*' : '') + p.textContent), id);
  const scegli = (id, nome) => pg.click(`#${id} .pz-chip:has-text("${nome}")`);
  const controlli = () => pg.evaluate(() => [...document.querySelectorAll('#pzControlli .pz-controllo')].map(r => [r.querySelector('b').textContent, r.querySelector('.pz-controllo-info > span').textContent]));
  const finche = (frase) => pg.waitForFunction((f) => document.getElementById('pzControlli').textContent.includes(f), frase, { timeout: 5000 });
  const mandati = () => chiamate.filter(([c]) => c === 'POST ordini' || c === 'POST crea_ordine_controllo_prezzi').map(([, dati]) => dati);

  // ── Che cosa si controlla
  await vai('prezzi');
  await pg.waitForFunction(() => document.querySelectorAll('#pzScaffali .pz-chip').length === 3);
  uguale('i tre riquadri', [await testo('#pzContaColl'), await testo('#pzContaWish'), await testo('#pzContaSealed')], ['4 carte · 2 location', '1 carta', '3 prodotti · 2 scaffali']);
  uguale('le location con quante carte hanno', await pastiglie('pzLocation'), ['*Tutte', 'Album · 2', 'Scatola · 1']);
  uguale('di partenza Collezione e Wishlist', await avvio(), ['Controlla 5 carte', false]);
  await scegli('pzLocation', 'Scatola');
  uguale('solo una location', [await pastiglie('pzLocation'), await avvio()], [['Tutte', 'Album · 2', '*Scatola · 1'], ['Controlla 2 carte', false]]);
  await spunta('Sealed');
  uguale('solo i sealed', await avvio(), ['Controlla 3 prodotti', false]);
  await scegli('pzScaffali', 'Vetrina');
  uguale('…di uno scaffale: si conta quello che c\'è sopra', await avvio(), ['Controlla 1 prodotto', false]);
  await scegli('pzScaffali', 'Vetrina'); await scegli('pzScaffali', 'Scambio');
  uguale('uno scaffale vuoto: niente da controllare', [await pastiglie('pzScaffali'), await avvio()], [['Tutti', 'Vetrina · 1', '*Scambio · 0'], ['Niente da controllare', true]]);
  await spunta();
  uguale('nessun riquadro', await avvio(), ['Scegli cosa controllare', true]);

  db.scaffali.push({ id: 's3', owner_id: IO.id, stato_pubblicazione: 'privato', tipo: 'libero', nome: 'Armadio' });
  db.scaffali = db.scaffali.filter(s => s.id !== 's2');
  db.scaffale_prodotti.push({ owner_id: IO.id, scaffale_id: 's3', prodotto_id: 'p2', quantita_offerta: 0, aggiunta_il: fa(1) }, { owner_id: IO.id, scaffale_id: 's3', prodotto_id: 'p3', quantita_offerta: 0, aggiunta_il: fa(1) });
  await vai('wishlist'); await vai('prezzi');
  await pg.waitForFunction(() => /Armadio/.test(document.getElementById('pzScaffali').textContent));
  uguale('riaprendo c\'è lo scaffale nuovo, e quello eliminato non resta scelto', await pastiglie('pzScaffali'), ['*Tutti', 'Vetrina · 1', 'Armadio · 2']);
  uguale('la location scelta invece resta', await pastiglie('pzLocation'), ['Tutte', 'Album · 2', '*Scatola · 1']);

  // ── Si avvia
  await spunta('Collezione', 'Wishlist', 'Sealed'); await scegli('pzScaffali', 'Armadio');
  await pg.selectOption('#pzSoglia', '0.5');
  uguale('tutti e tre insieme', await avvio(), ['Controlla 4 oggetti', false]);
  await pg.evaluate(() => { document.getElementById('pzAvvia').click(); prezziAvviaSelezionati(); });
  await pg.waitForFunction(() => document.querySelectorAll('#pzControlli .pz-controllo').length === 3);
  uguale('due tocchi veloci: un ordine per tipo, con le sue scelte', mandati().sort((a, b) => String(a.tipo).localeCompare(String(b.tipo))), [
    { tipo: 'controlla_prezzi_sealed', creato_da: IO.id, parametri: { scaffali: ['s3'], aiutaGruppo: false, sogliaVariazione: 0.5 } },
    { tipo: 'controlla_prezzi_wishlist', creato_da: IO.id, parametri: { sogliaVariazione: 0.5 } },
    { p_locations: ['Scatola'], p_aiuta_gruppo: false, p_soglia: 0.5 },
  ]);
  uguale('…e lo dice', [await testo('#pzEsito'), (await controlli()).map(c => c[1])], ['3 controlli avviati insieme.', Array(3).fill('in attesa che un dispositivo lo prenda')]);

  // ── L'elenco si aggiorna da solo
  const di = (tipo) => db.ordini.find(o => o.tipo === tipo);
  Object.assign(di('controlla_prezzi'), { stato: 'in_corso', iniziato_il: fa(0) });
  await finche('in corso');
  di('controlla_prezzi').stato = 'pending';
  await finche('in pausa');
  guaste.add('ordini');
  await pg.waitForTimeout(400);
  uguale('senza rete l\'elenco resta', (await controlli()).length, 3);
  Object.assign(di('controlla_prezzi'), { stato: 'completato', completato_il: fa(0), risultato: { salite: 3, scese: '2', invariate: 'tante' } });
  Object.assign(di('controlla_prezzi_sealed'), { stato: 'completato', completato_il: fa(0), risultato: { salite: 0, scese: 1, invariate: 4 } });
  Object.assign(di('controlla_prezzi_wishlist'), { stato: 'completato', completato_il: fa(0), risultato: { salite: 0, scese: 0, invariate: 0, totale: 0 } });
  guaste.clear();
  await finche('▲ 3');
  uguale('com\'è andato ogni controllo, e quello che non è un numero vale 0', (await controlli()).sort(),
    [['Collezione', '▲ 3 · ▼ 2 · 0 invariate'], ['Sealed', '▲ 0 · ▼ 1 · 4 invariati'], ['Wishlist', 'niente da controllare']]);
  await pg.waitForFunction(() => /▲ 3 ▼ 2/.test(document.getElementById('pzStat').textContent.replace(/\s+/g, ' ')));
  controlla('il riquadro «Ultimo controllo» si aggiorna', /^Ultimo controllo ?ora ▲ 3 ▼ 2/.test(await testo('#pzStat')), await testo('#pzStat'));
  let quante = chiamate.length;
  await pg.waitForTimeout(900);
  uguale('tutti chiusi: non si chiede più niente', chiamate.slice(quante).filter(([c]) => c === 'GET ordini'), []);

  // ── Con la pagina chiusa si ferma, riaprendola riparte
  ordine('controlla_prezzi', { aiutaGruppo: false }, { creato_il: fa(25) });
  await vai('prezzi');
  await finche('ancora in attesa: serve un PC del gruppo');
  await pg.evaluate(() => { window.attese = []; });
  await pg.waitForFunction(() => window.attese.length > 1, null, { timeout: 5000 });
  uguale('fermo da più di 10 minuti: si guarda più di rado', await pg.evaluate(() => [...new Set(window.attese)]), [15000]);
  await vai('sealed');
  await pg.waitForTimeout(900);
  quante = chiamate.length;
  await pg.waitForTimeout(900);
  uguale('pagina chiusa: non si chiede più niente', chiamate.slice(quante).filter(([c]) => c === 'GET ordini'), []);

  // ── Annulla e Riprova
  await vai('prezzi');
  await finche('ancora in attesa');
  db.ordini_parametri_privati.push({ ordine_id: db.ordini[3].id, owner_id: IO.id, locations: ['Album'] });
  db.ordini[3].parametri = { aiutaGruppo: true, sogliaVariazione: 2 };
  await vai('prezzi');
  await pg.click('#pzControlli button:has-text("Annulla")');
  await pg.click('button:has-text("Annulla controllo")');
  await finche('annullato');
  uguale('annullato', [db.ordini[3].stato, await testo('#pzEsito')], ['annullato', 'Controllo annullato.']);
  chiamate.length = 0;
  await pg.evaluate(() => { const b = [...document.querySelectorAll('#pzControlli button')].find(b => b.textContent === 'Riprova'); b.click(); b.click(); });
  await finche('in attesa che un dispositivo lo prenda');
  uguale('Riprova: uno solo, con le stesse scelte', [mandati(), await testo('#pzEsito')], [[{ p_locations: ['Album'], p_aiuta_gruppo: true, p_soglia: 2 }], 'Controllo rimesso in coda.']);

  // ── Non riesce
  db.ordini.length = 0; chiamate.length = 0;
  await spunta('Wishlist', 'Collezione');
  guaste.add('crea_ordine_controllo_prezzi');
  await pg.click('#pzAvvia');
  await pg.waitForFunction(() => /non avviato/.test(document.getElementById('pzEsito').textContent));
  uguale('uno non riesce: dice quale, e parte l\'altro', [await testo('#pzEsito'), (await controlli()).map(c => c[0]), await avvio()], ['❌ Controllo non avviato (Collezione): controlla la connessione.', ['Wishlist'], ['Controlla 2 carte', false]]);
  guaste.add('ordini');
  await pg.click('#pzAvvia');
  await pg.waitForFunction(() => /Collezione, Wishlist/.test(document.getElementById('pzEsito').textContent));
  uguale('nessuno dei due', (await testo('#pzEsito')).includes('avviat') && !/Controllo avviato/.test(await testo('#pzEsito')), true);
  guaste.clear();

  // ── Tutto il gruppo
  db.carte = []; db.wishlist = [];
  await pg.evaluate(async () => { prefAmbitoPrezziSet('gruppo'); await caricaCarteReali(); });
  uguale('senza carte proprie, per il gruppo si può controllare; la wishlist vuota no', [await avvio(), await pg.evaluate(() => _pzDaFare().map(x => x.tipo))], [['Controlla i prezzi del gruppo', false], ['controlla_prezzi']]);
  await pg.evaluate(() => { prefAmbitoPrezziSet('soloMie'); prezziAggiorna(); });
  uguale('solo le proprie: niente da controllare', await avvio(), ['Niente da controllare', true]);

  // ── Un elenco che non si legge
  await pg.evaluate(() => { _pzControlli = null; });
  guaste.add('ordini');
  await vai('prezzi');
  await finche('Non riesco a leggere i controlli');
  guaste.clear();
  db.ordini.length = 0;
  ordine('controlla_prezzi_sealed', {}, { stato: 'errore', errore_msg: 'Interrotto <b>qui</b>', completato_il: fa(0) });
  await pg.click('#pzControlli button:has-text("Riprova")');
  await finche('Interrotto');
  uguale('Riprova lo rilegge; il motivo si vede com\'è scritto', await controlli(), [['Sealed', 'Interrotto <b>qui</b>']]);

  // ── Prezzi aggiornati
  db.carte = [carta(1, { nome: 'Pikachu', prezzo: 9 })];
  await pg.evaluate(() => caricaCarteReali());
  guaste.add('leggi_variazioni_da'); guaste.add('ordini'); guaste.add('storico_prezzi');
  await vai('prezziagg');
  await pg.waitForSelector('#prezziaggContenuto .stato-vuoto');
  const pagina = () => testo('#prezziaggContenuto');
  controlla('non si legge: lo dice, senza «nessun prezzo è cambiato» né «nessun controllo»', /Non riesco a leggere le variazioni/.test(await pagina()) && !/Nessun prezzo|nessun controllo/.test(await pagina()), await pagina());
  uguale('…e si può ancora cambiare periodo', await pg.evaluate(() => [...document.querySelectorAll('#prezziaggContenuto .pa-tabs.pa-solo-pc .pa-tab')].map(t => t.textContent)), ['Oggi', '7 giorni', '30 giorni']);
  giorni = { oggi: [{ tabella: 'carte', oggetto_id: carta(1).id, prezzo_base: 7 }] };
  guaste.delete('leggi_variazioni_da'); guaste.delete('ordini');
  await pg.click('#prezziaggContenuto button:has-text("Riprova")');
  await pg.waitForSelector('#prezziaggContenuto .pa-riga');
  controlla('Riprova: la variazione c\'è', /Pikachu/.test(await pagina()) && /1 carta/.test(await pagina()), await pagina());
  await pg.click('#prezziaggContenuto .pa-riga');
  await pg.waitForFunction(() => /Non riesco a leggere lo storico/.test(document.getElementById('pagDettaglio').textContent), null, { timeout: 5000 });
  guaste.clear();
  risposte.storico_prezzi = [1, 2, 3].map(prezzo => ({ prezzo, registrato_il: fa(10 - prezzo) }));
  await pg.click('#pagDettaglio button:has-text("Riprova")');
  await pg.waitForSelector('#pagDettaglio svg');
  controlla('lo storico della carta: prima l\'errore, poi il grafico', true);

  uguale('nessun errore nella pagina', errori, []);
  await browser.close();
  chiudi();
})().catch(e => { console.error(e); process.exit(1); });

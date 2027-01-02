// Pagina Location (2/1/2027): index.html vero in Chromium, con un database finto in memoria.
//   - lettura: gli elenchi si chiedono insieme; se non si leggono, loro o le carte, lo dice e si riprova;
//   - pagina: carte e valore di ogni location, l'ordine scelto, la scheda; si aggiorna da sola quando cambia una carta;
//     di una location enorme elenca le prime cento carte;
//   - telefono: la stessa scheda in una finestra, che cambiando pagina si chiude come quelle di Binder e Condividi;
//   - creare, rinominare, spostare (anche in una nuova, e con «Annulla»), eliminare con il suo binder, «Va in Scambio da
//     sola»: quello che non riesce lo dice, e la pagina mostra quello che c'è davvero;
//   - contenitori: quante carte e di quali location, «Senza contenitore» in fondo, crea, rinomina, svuota, elimina.
// Con un nome si prova solo quello: node prova-location.js sposta
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const { controlla, uguale, chiudi } = require('./lib/verifica');
const { IO, carta, lancia, apriSito, tabella } = require('./lib/sito-finto');

const PC = { width: 1366, height: 860 }, TELEFONO = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
const binder = (id, location_valore, nome, altro) => ({ id, owner_id: IO.id, tipo: 'location', location_valore, nome, stato_pubblicazione: 'privato', ...altro });
const nuovo = () => ({
  location: ['Album', 'Scatola', 'Quaderno', 'Vuota'].map(nome => ({ owner_id: IO.id, nome, tipo: 'carta', scambio_automatico: nome === 'Quaderno' })),
  contenitori: ['Bustine', 'Toploader'].map(nome => ({ owner_id: IO.id, nome })),
  binders: [binder('b1', 'Album', 'Album di Kanto'), binder('b2', 'Vuota', 'Vuota'), { ...binder('b3', null, 'Il mio binder'), tipo: 'extra' }, { ...binder('b4', null, 'Scambio'), tipo: 'scambio' }],
  carte: [
    carta(1, { prezzo: 50, qty: 2, location_secondaria: 'Toploader' }), carta(2, { prezzo: 10 }), carta(3, { prezzo: 5, location_secondaria: 'Toploader' }),
    carta(4, { prezzo: 200, location: 'Scatola', location_secondaria: 'Toploader' }), carta(5, { prezzo: 1, location: 'Quaderno' }), carta(6, { prezzo: 3, location: '?' }),
  ],
  wishlist: [{ id: 'w1', owner_id: IO.id, nome: 'Mew', codice: 'MEW 151', qty: 1, prezzo: 500, prezzo_obiettivo: 400, created_at: '2026-12-01T10:00:00Z' }],
  binder_carte: [], pending_requests: [],
});

(async () => {
  const browser = await lancia();
  const esiti = [], tutti = [];

  async function apri(nome, { cambia, risposte = {}, guaste = [], pagina = 'location', ...opzioni } = {}) {
    const db = nuovo();
    if (cambia) cambia(db);
    const rotte = new Set(guaste);
    const rinomina = (tabellaDb, campo) => (url, req) => {
      const { p_da, p_a } = req.postDataJSON(), carte = db.carte.filter(c => c[campo] === p_da);
      db[tabellaDb].find(r => r.nome === p_da).nome = p_a;
      carte.forEach(c => { c[campo] = p_a; });
      if (tabellaDb === 'contenitori') return carte.length;
      const b = db.binders.find(x => x.location_valore === p_da);
      if (b) Object.assign(b, { location_valore: p_a, nome_proposto: p_a, nome_in_attesa: p_a });
      return { location: 1, carte: carte.length, binder_id: b ? b.id : null, proposta_nome: !!b };
    };
    const s = await apriSito(browser, 'index.html', { dentro: true, contesto: { viewport: PC }, ...opzioni, guaste: rotte, risposte: {
      ...Object.fromEntries(Object.keys(db).map(t => [t, tabella(db, t)])),
      rinomina_location: rinomina('location', 'location'), rinomina_contenitore: rinomina('contenitori', 'location_secondaria'),
      imposta_location_scambio_automatico: (url, req) => { const { p_nome, p_attivo } = req.postDataJSON(); db.location.find(l => l.nome === p_nome).scambio_automatico = p_attivo; return null; },
      ...risposte,
    } });
    tutti.push(s);
    const { pg } = s;
    pg.setDefaultTimeout(8000);
    const pulito = (t) => t.replace(/\s+/g, ' ').trim();
    const p = { ...s, db, guaste: rotte,
      uguali: (cosa, avuto, atteso) => esiti.push([`${nome}: ${cosa}`, JSON.stringify(avuto) === JSON.stringify(atteso), avuto]),
      testo: async (sel) => pulito(await pg.locator(sel).innerText()),
      testi: async (sel) => (await pg.locator(sel).allInnerTexts()).map(pulito),
      tessere: () => p.testi('#location .loc-tile'),
      nomi: () => p.testi('#location .loc-nome'),
      scelta: () => p.testi('#location .loc-attiva .loc-nome'),
      dati: (tabellaDb, ...campi) => db[tabellaDb].map(r => campi.length === 1 ? r[campi[0]] : campi.map(c => r[c])),
      tocca: (testo, dove = '#location') => pg.locator(dove).getByText(testo, { exact: true }).first().click(),
      tessera: (nomeLocation) => pg.locator('#location .loc-tile', { has: pg.getByText(nomeLocation, { exact: true }) }),
      // il testo che compare nella pagina, e quello di un avviso
      compare: (testo, sel = '#location') => pg.waitForFunction(([q, t]) => document.querySelector(q).innerText.replace(/\s+/g, ' ').includes(t), [sel, testo]).then(() => true, () => false),
      // (se è una finestra la chiude)
      avviso: async (testo) => {
        const dove = pg.locator('.avviso-bolla, .avviso-finestra').filter({ hasText: testo }).last();
        if (!await dove.waitFor().then(() => true, () => false)) return false;
        if (await dove.evaluate(e => e.classList.contains('avviso-finestra'))) await p.risponde('OK');
        return true;
      },
      // le carte che si vedono in Collezione
      collezione: async () => { await pg.waitForSelector('#visualizzazione.active [data-coll-id]'); return (await p.testi('#visualizzazione [data-coll-id] .coll-nome')).sort(); },
      // risponde alla finestra aperta: un testo se lo chiede, poi il pulsante
      risponde: async (pulsante, testo) => {
        const finestra = await pg.waitForSelector('.avviso-finestra');
        const domanda = pulito(await (await finestra.$('.avviso-corpo')).innerText());
        if (testo !== undefined) await (await finestra.$('.avviso-campo')).fill(testo);
        await (await finestra.$(`button:text-is("${pulsante}")`)).click();
        await finestra.waitForElementState('hidden');
        return domanda;
      },
    };
    await pg.waitForFunction(() => typeof carteLette === 'function' && carteLette() !== null);
    if (pagina) {
      await pg.evaluate((x) => apriDettaglioWidget(x, null), pagina);
      await pg.waitForSelector('#location .loc-tile');
    }
    return p;
  }

  const PROVE = {
    async lettura() {
      // le tre letture rispondono solo quando sono arrivate tutte
      let chieste = null, tutte;
      const arrivate = new Promise((ok) => { tutte = ok; }), db = nuovo();
      const insieme = (t) => async (url, req) => {
        if (chieste) {
          chieste.add(t);
          if (chieste.size === 3) tutte(true);
          await Promise.race([arrivate, new Promise(ok => setTimeout(ok, 3000, false))]);
        }
        return tabella(db, t)(url, req);
      };
      const p = await apri('lettura', { pagina: null, risposte: Object.fromEntries(['location', 'binders', 'contenitori'].map(t => [t, insieme(t)])) }), { pg } = p;
      chieste = new Set();
      await pg.evaluate(() => { apriDettaglioWidget('location', null); });
      p.uguali('location, binder e contenitori si chiedono insieme', await Promise.race([arrivate, new Promise(ok => setTimeout(ok, 2500, false))]), true);
      p.uguali('e la pagina si vede', await pg.waitForSelector('#location .loc-tile').then(() => true, () => false), true);
      for (const rotta of ['location', 'binders', 'contenitori']) {
        p.guaste.add(rotta);
        await pg.evaluate(() => renderPaginaLocation());
        p.uguali(`senza ${rotta} lo dice, e non sembra vuota`, [await p.compare('Non riesco a leggere le tue location'), await p.nomi()], [true, []]);
        p.guaste.delete(rotta);
        await p.tocca('Riprova');
        p.uguali(`…«Riprova» la fa vedere (${rotta})`, await pg.waitForSelector('#location .loc-tile').then(() => true, () => false), true);
      }
    },

    async carte() {
      const p = await apri('carte non lette', { pagina: null, guaste: ['carte'] }), { pg } = p;
      await pg.evaluate(() => { apriDettaglioWidget('location', null); });
      p.uguali('lo dice, e non mostra location vuote', [await p.compare('Non riesco a leggere le carte'), await p.nomi()], [true, []]);
      p.guaste.delete('carte');
      await p.tocca('Riprova');
      p.uguali('«Riprova» mostra la pagina', [await p.compare('la più preziosa è Scatola'), await p.nomi()], [true, ['Scatola', 'Album', '?', 'Quaderno', 'Vuota']]);
      // le carte arrivano dopo gli elenchi
      const lente = await apri('carte in arrivo', { pagina: null }), x = lente.pg;
      await x.evaluate(() => { window.__lette = carteLette; carteLette = () => null; apriDettaglioWidget('location', null); });
      await x.waitForFunction(() => _locLette);
      lente.uguali('mentre arrivano c\'è «Caricamento…»', await lente.testo('#locationContenuto'), 'Caricamento…');
      await x.evaluate(async () => { carteLette = window.__lette; await caricaCarteReali(); });
      lente.uguali('arrivate, la pagina si vede da sola', (await lente.nomi()).length, 5);
    },

    async pagina() {
      const p = await apri('pagina', { cambia: (db) => { db.carte.push(carta(7, { nome: 'Senza', prezzo: 2, location: null })); db.binders[0].nome_in_attesa = 'Kanto'; } }), { pg } = p;
      p.uguali('carte e valore di ogni location, dalle più preziose e le vuote in fondo', await p.tessere(),
        ['Scatola 1 carta · 200,00 €', 'Album 3 carte · 115,00 €', '? 1 carta · 3,00 €', '— 1 carta · 2,00 €', 'Quaderno 1 carta · 1,00 €', 'VUOTA Vuota 0 carte']);
      p.uguali('quante sono e la più preziosa', await p.testo('#location .loc-riga-sopra .pg-sotto'), '6 location · la più preziosa è Scatola');
      const segni = (nome) => p.tessera(nome).locator('.loc-segno').evaluateAll(l => l.map(s => s.title));
      p.uguali('i segni: in Scambio da sola, di sistema, nome del binder in attesa', [await segni('Quaderno'), await segni('?'), await segni('Album'), await segni('Scatola')],
        [['Va in Scambio da sola'], ['Nome di sistema'], ['Binder: Album di Kanto (Kanto, in attesa di approvazione)'], []]);
      p.uguali('la scheda è della prima', [await p.scelta(), await p.testi('#locPannello .loc-p-nome')], [['Scatola'], ['Scatola']]);
      await p.tessera('Album').click();
      p.uguali('toccandone un\'altra, la sua scheda', [await p.scelta(), await p.testi('#locPannello .loc-p-meta'), await p.testi('#locPannello .loc-btn'), await p.testi('#locPannello .loc-p-riga')],
        [['Album'], ['3 carte · 115,00 € · 36% del valore', 'collegata al binder “Album di Kanto” (in attesa: Kanto)'], ['Vedi in Collezione', 'Rinomina', 'Sposta tutte le carte'],
          ['Carta 1 OBF 1 · x2 · 50,00 € cad. 100,00 €', 'Carta 2 OBF 2 10,00 €', 'Carta 3 OBF 3 5,00 €']]);
      p.uguali('…e in quali contenitori stanno', await p.testi('#locPannello .loc-p-chips .loc-chip'), ['📦 Toploader 2', 'senza contenitore 1']);
      const pulsanti = async (nome) => { await p.tessera(nome).click(); return p.testi('#locPannello .loc-btn'); };
      p.uguali('cosa si può fare con le altre', [await pulsanti('Vuota'), await pulsanti('?'), await pulsanti('—')], [['Rinomina', 'Elimina (è vuota)'], ['Vedi in Collezione'], []]);

      await p.tocca('Per numero di carte');
      const perCarte = await p.nomi();
      await p.tocca('A → Z');
      p.uguali('per numero di carte e dalla A alla Z', [perCarte, await p.nomi(), await p.scelta()], [['Album', 'Scatola', '?', '—', 'Quaderno', 'Vuota'], ['—', '?', 'Album', 'Quaderno', 'Scatola', 'Vuota'], ['—']]);
      p.uguali('…e la più preziosa è sempre quella', await p.testo('#location .loc-riga-sopra .pg-sotto'), '6 location · la più preziosa è Scatola');
      await pg.evaluate(async () => { await apriDettaglioWidget('scambi', null); await apriDettaglioWidget('location', null); });
      await pg.waitForSelector('#location .loc-tile');
      p.uguali('l\'ordine scelto resta', await p.nomi(), ['—', '?', 'Album', 'Quaderno', 'Scatola', 'Vuota']);

      // una carta cambia posto e prezzo mentre la pagina è aperta
      await p.tessera('Album').click();
      Object.assign(p.db.carte[1], { location: 'Scatola', prezzo: 20 });
      await pg.evaluate(() => caricaCarteReali());
      p.uguali('se una carta cambia la pagina si aggiorna da sola, sulla stessa scheda', [(await p.tessere()).filter(t => /Album|Scatola/.test(t)), await p.scelta(), (await p.testi('#locPannello .loc-p-riga')).length], [['Album 2 carte · 105,00 €', 'Scatola 2 carte · 220,00 €'], ['Album'], 2]);
      p.db.carte = p.db.carte.filter(c => c.location);
      await p.tessera('—').click();
      await pg.evaluate(() => caricaCarteReali());
      p.uguali('se sparisce quella scelta si passa alla prima', [await p.nomi(), await p.scelta()], [['?', 'Album', 'Quaderno', 'Scatola', 'Vuota'], ['?']]);

      await p.tessera('Scatola').click();
      await p.tocca('Carta 4', '#locPannello');
      p.uguali('una carta della scheda si apre', [await pg.locator('#immagineModal').isVisible(), await pg.locator('#flipCardStatBoxes').innerText().then(t => t.includes('200,00 €'))], [true, true]);
      await pg.evaluate(() => chiudiImmagineIngrandita());
      await p.tocca('Vedi in Collezione', '#locPannello');
      p.uguali('«Vedi in Collezione» le mostra', await p.collezione(), ['Carta 2', 'Carta 4']);
    },

    async cento() {
      const p = await apri('tante carte', { cambia: (db) => { db.carte = Array.from({ length: 240 }, (_, i) => carta(i + 1, { prezzo: 300 - i, location: i < 130 ? 'Album' : 'Scatola' })).reverse(); } }), { pg } = p;
      const lista = '#locPannello .loc-p-lista';
      p.uguali('la scheda elenca le prime cento, dalle più preziose', [await pg.locator(`${lista} .loc-p-riga`).count(), (await p.testi(`${lista} .loc-p-riga b:first-child`)).slice(0, 2), await p.testo(`${lista} .loc-p-nota`)], [100, ['Carta 1', 'Carta 2'], 'Altre 30 carte in «Vedi in Collezione».']);
      await pg.locator(lista).evaluate(l => { l.scrollTop = 700; });
      p.db.carte[130].prezzo = 1;
      await pg.evaluate(() => caricaCarteReali());
      p.uguali('aggiornandosi l\'elenco non torna in cima', await pg.locator(lista).evaluate(l => l.scrollTop), 700);
      await p.tessera('Scatola').click();
      await p.tessera('Album').click();
      const toccata = await pg.locator(lista).evaluate(l => { const su = l.scrollTop; l.scrollTop = 700; return su; });
      p.db.carte = p.db.carte.filter(c => c.location !== 'Album');
      p.db.location.shift();
      await pg.evaluate(() => _locRileggi());
      p.uguali('di un\'altra location si parte dall\'inizio, anche quando quella scelta non c\'è più', [toccata, await p.scelta(), await pg.locator(lista).evaluate(l => l.scrollTop)], [0, ['Scatola'], 0]);
    },

    async telefono() {
      const pc = await apri('scheda sul PC'), p = await apri('telefono', { contesto: TELEFONO }), { pg } = p;
      await pc.tessera('Album').click();
      const vede = (id) => pg.evaluate((i) => getComputedStyle(document.getElementById(i)).display !== 'none', id);
      p.uguali('la scheda non c\'è finché non si tocca', [await vede('locPannello'), await vede('locationModal')], [false, false]);
      await p.tessera('Album').tap();
      p.uguali('si apre in una finestra, uguale a quella del PC', [await vede('locationModal'), await p.testo('#locationModalTitolo'), await pg.evaluate(() => document.getElementById('locationModalCorpo').innerHTML) === await pc.pg.evaluate(() => document.getElementById('locPannello').innerHTML)], [true, 'Location', true]);
      await p.tocca('Sposta tutte le carte', '#locationModal');
      p.uguali('«Sposta» usa la stessa finestra', [await p.testo('#locationModalTitolo'), await pg.locator('#locVerso option').allInnerTexts()], ['Sposta le carte', ['— scegli una location —', 'Scatola', '?', 'Quaderno', 'Vuota']]);
      await pg.evaluate(() => caricaCarteReali());
      p.uguali('un aggiornamento non la sostituisce con la scheda', await pg.locator('#locVerso').count(), 1);
      // dalla barra in alto si va in un'altra pagina con la finestra ancora aperta
      await pg.evaluate(() => ['binderImpostazioniModal', 'condividiShareModal'].forEach(id => { document.getElementById(id).style.display = 'flex'; }));
      await pg.evaluate(() => apriDettaglioWidget('impostazioni', null));
      p.uguali('cambiando pagina si chiude, come quelle di Binder e Condividi', [await vede('locationModal'), await vede('binderImpostazioniModal'), await vede('condividiShareModal')], [false, false, false]);
      await pg.evaluate(() => apriDettaglioWidget('location', null));
      await p.tessera('Vuota').tap();
      p.db.location = p.db.location.filter(l => l.nome !== 'Vuota');
      await pg.evaluate(() => _locRileggi());
      p.uguali('se quella aperta non c\'è più la finestra si chiude', await vede('locationModal'), false);
      await pc.chiudi();
    },

    async crea() {
      const p = await apri('crea'), { pg } = p;
      await p.tocca('Nuova location');
      await p.risponde('Crea', '  Teca ');
      p.uguali('è nell\'elenco, e la scheda è la sua', [await p.compare('Teca'), await p.scelta(), p.dati('location', 'nome', 'tipo').at(-1)], [true, ['Teca'], ['Teca', 'carta']]);
      await p.tocca('Nuova location');
      await p.risponde('Crea', 'scatola');
      p.uguali('una che c\'è già, con altre maiuscole, non si crea di nuovo: lo dice e la apre', [await p.avviso('"Scatola" c\'è già.'), await p.scelta(), p.db.location.length], [true, ['Scatola'], 5]);
      await p.tocca('Nuova location');
      await p.risponde('Crea', 'wishlist');
      p.uguali('un nome di sistema no', [await p.avviso('"wishlist" è un nome di sistema'), p.db.location.length], [true, 5]);
      // creata intanto da un altro dispositivo: il database dice che c'è già
      await pg.route(/\/rest\/v1\/location/, (r) => {
        if (r.request().method() !== 'POST') return r.fallback();
        p.db.location.push({ owner_id: IO.id, nome: 'Cassetto', tipo: 'carta', scambio_automatico: false });
        return r.fulfill({ status: 409, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"code":"23505","message":"duplicate key"}' });
      });
      await pg.evaluate(() => document.querySelectorAll('.avviso-bolla').forEach(b => b.remove()));
      await p.tocca('Nuova location');
      await p.risponde('Crea', 'Cassetto');
      p.uguali('creata intanto da un altro dispositivo: va bene lo stesso', [await p.compare('Cassetto'), await p.scelta(), await pg.locator('.avviso-bolla, .avviso-finestra').count()], [true, ['Cassetto'], 0]);
      await pg.unroute(/\/rest\/v1\/location/);
      p.guaste.add('location');
      await p.tocca('Nuova location');
      await p.risponde('Crea', 'Armadio');
      p.uguali('se non riesce lo dice, e la pagina resta', [await p.avviso('Location non creata'), (await p.nomi()).includes('Cassetto')], [true, true]);
    },

    async rinomina() {
      const p = await apri('rinomina'), { pg } = p;
      const rinomina = async (nome, nuovoNome) => { await p.tessera(nome).click(); await p.tocca('Rinomina', '#locPannello'); return p.risponde('Rinomina', nuovoNome); };
      p.uguali('dice cosa cambia', await rinomina('Album', 'Kanto'), 'Nuovo nome per "Album", che cambia anche sulle sue 3 carte. Il nome del binder collegato cambia dopo l\'approvazione di un admin.');
      p.uguali('cambia sulle carte, la scheda resta la sua e un admin è avvisato', [await p.avviso('"Album" adesso si chiama "Kanto".'), await p.scelta(), p.dati('carte', 'location').slice(0, 3), p.db.pending_requests.map(r => [r.type, r.payload])],
        [true, ['Kanto'], ['Kanto', 'Kanto', 'Kanto'], [['binder_nome', { binder_id: 'b1', nome_proposto: 'Kanto' }]]]);
      p.uguali('senza binder e con una carta sola', await rinomina('Scatola', 'Scatola 1'), 'Nuovo nome per "Scatola", che cambia anche sulla sua carta.');
      await p.avviso('"Scatola" adesso si chiama "Scatola 1".');
      const fermo = JSON.stringify(p.db.location);
      await rinomina('Scatola 1', 'kanto');
      p.uguali('un nome già usato no, anche con altre maiuscole', await p.avviso('"Kanto" esiste già: scegli un altro nome, oppure uniscile'), true);
      await rinomina('Scatola 1', 'Scambio');
      p.uguali('uno di sistema nemmeno', await p.avviso('"Scambio" è un nome di sistema'), true);
      await rinomina('Scatola 1', ' Scatola 1 ');
      p.uguali('lo stesso nome non cambia niente', p.chiamate.filter(([c]) => c === 'POST rinomina_location').length, 2);
      p.guaste.add('rinomina_location');
      await rinomina('Scatola 1', 'Scatola 2');
      p.uguali('se non riesce lo dice, e non è cambiato niente', [await p.avviso('Nome non cambiato: controlla la connessione'), JSON.stringify(p.db.location) === fermo, await p.scelta()], [true, true, ['Scatola 1']]);
      p.guaste.clear();
      await rinomina('Scatola 1', 'SCATOLA 1');
      p.uguali('cambiare solo le maiuscole va bene', [await p.avviso('"Scatola 1" adesso si chiama "SCATOLA 1".'), (await p.nomi())[0]], [true, 'SCATOLA 1']);
      p.guaste.add('pending_requests');
      await rinomina('Vuota', 'Libera');
      p.uguali('se l\'avviso all\'admin non parte lo dice', [await p.avviso('"Vuota" adesso si chiama "Libera". Per il nome del binder serve un admin, ma la richiesta non è partita (controlla la connessione)'), (await p.nomi()).includes('Libera')], [true, true]);
    },

    async sposta() {
      const p = await apri('sposta'), { pg } = p;
      const dove = () => p.dati('carte', 'location');
      await p.tessera('Album').click();
      await p.tocca('Sposta tutte le carte', '#locPannello');
      await p.tocca('Sposta', '#locationModal');
      p.uguali('senza una location di arrivo no', [await p.avviso('Scegli una location di destinazione'), dove()[0]], [true, 'Album']);
      const nuova = (testo) => pg.locator('#locVersoNuova').fill(testo);
      await nuova('album');
      await p.tocca('Sposta', '#locationModal');
      p.uguali('…né quella da cui partono', await p.avviso('La destinazione è una delle location di partenza.'), true);
      await nuova('?');
      await p.tocca('Sposta', '#locationModal');
      await p.avviso('"?" è');
      await nuova('Wishlist');
      await p.tocca('Sposta', '#locationModal');
      p.uguali('…né una di sistema', await p.avviso('"Wishlist" è un nome di sistema.'), true);
      await nuova('');
      await pg.locator('#locVerso').selectOption('Scatola');
      await p.tocca('Sposta', '#locationModal');
      p.uguali('chiede conferma', await p.risponde('Annulla'), '3 carte da "Album" in "Scatola".');
      p.uguali('…e con «Annulla» non si muove niente', [dove()[0], await pg.locator('#locVerso').count()], ['Album', 1]);
      await p.tocca('Sposta', '#locationModal');
      await p.risponde('Sposta');
      p.uguali('le carte cambiano posto, la location resta vuota', [await p.avviso('3 carte in "Scatola".'), dove(), (await p.tessere()).filter(t => /Album|Scatola/.test(t)), await pg.locator('#locationModal').isVisible()],
        [true, ['Scatola', 'Scatola', 'Scatola', 'Scatola', 'Quaderno', '?'], ['Scatola 4 carte · 315,00 €', 'VUOTA Album 0 carte'], false]);
      await pg.locator('.avviso-bolla').getByText('Annulla').click();
      p.uguali('«Annulla» le rimette dov\'erano', [await p.avviso('Spostamento annullato.'), dove()], [true, ['Album', 'Album', 'Album', 'Scatola', 'Quaderno', '?']]);

      // più location insieme, in una nuova
      await p.tocca('Seleziona');
      await p.tessera('Album').click();
      await p.tessera('Vuota').click();
      await p.tessera('Scatola').click();
      await p.tessera('?').click();
      const scelte = () => pg.locator('#location .loc-sel .loc-nome').allInnerTexts();
      p.uguali('«Seleziona»: quelle toccate, mai «?»', [await scelte(), await p.testi('#locBarra button'), await pg.locator('#location .loc-tile input:checked').count()], [['Scatola', 'Album', 'Vuota'], ['Seleziona tutte', 'Sposta carte (3)', 'Elimina (3)', 'Annulla'], 3]);
      await p.tocca('Sposta carte (3)');
      await nuova('Cassaforte');
      await pg.locator('#locVersoNuova').press('Enter');
      p.uguali('dice da dove partono, senza le vuote', await p.risponde('Sposta'), '4 carte da "Scatola", "Album" in "Cassaforte".');
      p.uguali('la location nuova nasce qui', [await p.avviso('4 carte in "Cassaforte".'), dove(), p.dati('location', 'nome').at(-1), (await p.tessere())[0], await scelte()],
        [true, ['Cassaforte', 'Cassaforte', 'Cassaforte', 'Cassaforte', 'Quaderno', '?'], 'Cassaforte', 'Cassaforte 4 carte · 315,00 €', []]);
      await pg.locator('.avviso-bolla', { hasText: 'Cassaforte' }).getByText('Annulla').click();
      await pg.waitForFunction(() => carteReali.filter(c => c.location === 'Album').length === 3);
      p.uguali('«Annulla» le rimette ognuna nella sua', dove(), ['Album', 'Album', 'Album', 'Scatola', 'Quaderno', '?']);
      await p.tocca('Seleziona tutte');
      const tutteScelte = [await scelte(), await p.testo('#locBarra button >> nth=0')];
      await p.tocca('Deseleziona tutte');
      p.uguali('«Seleziona tutte» e il contrario', [tutteScelte, await scelte()], [[['Scatola', 'Album', 'Quaderno', 'Cassaforte', 'Vuota'], 'Deseleziona tutte'], []]);
      await p.tocca('Fine');
      p.uguali('«Fine» torna alla scheda', [await pg.locator('#location .loc-tile input').count(), await pg.locator('#locBarra button').count()], [0, 0]);

      p.guaste.add('carte');
      await p.tessera('Album').click();
      await p.tocca('Sposta tutte le carte', '#locPannello');
      await pg.locator('#locVerso').selectOption('?');
      await p.tocca('Sposta', '#locationModal');
      await p.risponde('Sposta');
      p.uguali('se non riesce lo dice, e la finestra resta per riprovare', [await p.avviso('Carte non spostate: controlla la connessione'), dove()[0], await pg.locator('#locationModal').isVisible()], [true, 'Album', true]);
    },

    async elimina() {
      const p = await apri('elimina'), { pg } = p;
      await p.tessera('Vuota').click();
      await p.tocca('Elimina (è vuota)', '#locPannello');
      p.uguali('dice che va via anche il binder', await p.risponde('Annulla'), 'La location è vuota. Si elimina anche il suo binder, con la copertina e il link.');
      p.uguali('con «Annulla» resta', [p.dati('location', 'nome').includes('Vuota'), p.dati('binders', 'id').includes('b2')], [true, true]);
      await p.tocca('Elimina (è vuota)', '#locPannello');
      await p.risponde('Elimina');
      p.uguali('poi va via, col suo binder e solo con il suo', [await p.avviso('"Vuota" eliminata.'), p.dati('location', 'nome'), p.dati('binders', 'id'), await p.scelta()], [true, ['Album', 'Scatola', 'Quaderno'], ['b1', 'b3', 'b4'], ['Scatola']]);

      await p.tocca('Nuova location');
      await p.risponde('Crea', 'Prima');
      await p.compare('Prima');
      await p.tocca('Nuova location');
      await p.risponde('Crea', 'Seconda');
      await p.compare('Seconda');
      await p.tocca('Seleziona');
      await p.tessera('Album').click();
      await p.tocca('Elimina (1)');
      p.uguali('quelle con le carte no', await p.avviso('Si eliminano solo le location vuote: prima sposta le carte.'), true);
      await p.tessera('Prima').click();
      await p.tessera('Seconda').click();
      await p.tocca('Elimina (3)');
      p.uguali('insieme: dice quali vanno via e quali restano', await p.risponde('Elimina'), '- Prima - Seconda Restano quelle che hanno carte: - Album (3 carte)');
      p.uguali('…e ne elimina due', [await p.avviso('2 location eliminate.'), p.dati('location', 'nome')], [true, ['Album', 'Scatola', 'Quaderno']]);

      const q = await apri('elimina senza rete'), elimina = async () => { await q.tessera('Vuota').click(); await q.tocca('Elimina (è vuota)', '#locPannello'); await q.risponde('Elimina'); };
      q.guaste.add('location');
      await elimina();
      q.uguali('se non riesce lo dice, e il binder resta', [await q.avviso('Location non eliminate: controlla la connessione'), q.dati('binders', 'id').includes('b2')], [true, true]);
      q.guaste.clear();
      q.guaste.add('binders');
      await elimina();
      q.uguali('se resta il binder dice anche quello', await q.avviso('Location eliminate, ma i loro binder no: controlla la connessione'), true);
    },

    async scambio() {
      const p = await apri('in Scambio da sola'), { pg } = p;
      const casella = () => pg.locator('#locPannello .loc-scambio-auto input'), segno = (nome) => p.tessera(nome).locator('.loc-segno-auto').count();
      await p.tessera('Album').click();
      await casella().click();
      p.uguali('chiede, e dice quante carte ci vanno', await p.risponde('Annulla'), '3 carte vanno in Scambio con tutte le copie. Da ora ci vanno anche le carte che arrivano in "Album", e ne escono quelle che sposti altrove.');
      p.uguali('con «Annulla» la spunta torna com\'era', [await casella().isChecked(), p.db.location[0].scambio_automatico], [false, false]);
      await casella().click();
      await p.risponde('Attiva');
      p.uguali('attivata: si vede anche sulla tessera', [await p.avviso('"Album" va in Scambio da sola.'), await casella().isChecked(), p.db.location[0].scambio_automatico, await segno('Album')], [true, true, true, 1]);
      p.guaste.add('imposta_location_scambio_automatico');
      await casella().click();
      p.uguali('per toglierla dice cosa esce', await p.risponde('Togli'), '3 carte escono dallo Scambio, anche quelle che avevi messo a mano.');
      p.uguali('se non riesce lo dice e la spunta resta', [await p.avviso('Location non cambiata: controlla la connessione'), await casella().isChecked()], [true, true]);
      p.guaste.clear();
      await p.tessera('Quaderno').click();
      await casella().click();
      p.uguali('una carta sola', await p.risponde('Togli'), '1 carta esce dallo Scambio, anche quelle che avevi messo a mano.');
      p.uguali('tolta', [await p.avviso('"Quaderno" non va più in Scambio.'), await segno('Quaderno')], [true, 0]);
    },

    async contenitori() {
      const p = await apri('contenitori'), { pg } = p;
      const secondarie = () => p.dati('carte', 'location_secondaria');
      await p.tocca('Contenitori');
      p.uguali('carte, valore e location di ognuno: le vuote dopo, «Senza contenitore» in fondo', await p.tessere(),
        ['Toploader 3 carte · 305,00 € Album 2 · Scatola 1', 'VUOTO Bustine 0 carte', 'Senza contenitore 3 carte · 14,00 € Album 1 · ? 1 · Quaderno 1']);
      p.uguali('la scheda: le location dalla più preziosa', [await p.testi('#locPannello .loc-p-meta'), await p.testi('#locPannello .loc-p-riga'), await p.testi('#locPannello .loc-btn')],
        [['3 carte · 305,00 € · 2 location'], ['Scatola 1 carta 200,00 €', 'Album 2 carte 105,00 €'], ['Vedi in Collezione', 'Rinomina', 'Svuota', 'Elimina']]);
      await p.tessera('Senza contenitore').click();
      const senza = await p.testi('#locPannello .loc-btn');
      await p.tessera('Bustine').click();
      p.uguali('cosa si può fare con gli altri', [senza, await p.testi('#locPannello .loc-btn')], [['Vedi in Collezione'], ['Rinomina', 'Elimina']]);

      await p.tocca('Nuovo contenitore');
      await p.risponde('Crea', 'Binder nero');
      p.uguali('creato, e la scheda è la sua', [await p.compare('Binder nero'), await p.scelta(), p.dati('contenitori', 'nome').at(-1)], [true, ['Binder nero'], 'Binder nero']);
      await p.tessera('Toploader').click();
      await p.tocca('Rinomina', '#locPannello');
      await p.risponde('Rinomina', 'Toploader 1');
      p.uguali('rinominato, anche sulle carte', [await p.avviso('"Toploader" adesso si chiama "Toploader 1".'), await p.scelta(), secondarie()], [true, ['Toploader 1'], ['Toploader 1', null, 'Toploader 1', 'Toploader 1', null, null]]);

      await pg.locator('#locPannello .loc-p-riga', { hasText: 'Album' }).click();
      p.uguali('toccando una location: in Collezione le carte di quel contenitore che stanno lì', await p.collezione(), ['Carta 1', 'Carta 3']);
      await pg.evaluate(() => apriDettaglioWidget('location', null));
      await pg.waitForSelector('#location .loc-tile');
      p.uguali('tornando si vedono ancora i contenitori', await p.testo('#location .page-title'), 'Contenitori');
      await p.tessera('Senza contenitore').click();
      await p.tocca('Vedi in Collezione', '#locPannello');
      p.uguali('quelle senza contenitore', await p.collezione(), ['Carta 2', 'Carta 5', 'Carta 6']);
      await pg.evaluate(() => apriDettaglioWidget('location', null));
      await pg.waitForSelector('#location .loc-tile');

      await p.tessera('Toploader 1').click();
      p.guaste.add('carte');
      await p.tocca('Elimina', '#locPannello');
      p.uguali('eliminando dice cosa succede alle carte', await p.risponde('Elimina'), '3 carte lo perdono e restano nella loro location.');
      p.uguali('se le carte non si liberano il contenitore resta', [await p.avviso('Contenitore non eliminato: controlla la connessione'), p.dati('contenitori', 'nome').includes('Toploader 1'), secondarie()[0]], [true, true, 'Toploader 1']);
      p.guaste.clear();
      await pg.evaluate(() => renderPaginaLocation());
      await p.tessera('Toploader 1').click();
      await p.tocca('Svuota', '#locPannello');
      p.uguali('«Svuota» lo lascia nell\'elenco', await p.risponde('Svuota'), '3 carte lo perdono e restano nella loro location. Il contenitore resta nell\'elenco, vuoto.');
      p.uguali('…e le carte nella loro location', [await p.avviso('Contenitore "Toploader 1" svuotato.'), secondarie().filter(Boolean), p.dati('carte', 'location').slice(0, 4), (await p.tessera('Toploader 1').innerText()).includes('VUOTO')], [true, [], ['Album', 'Album', 'Album', 'Scatola'], true]);
      await p.tocca('Elimina', '#locPannello');
      p.uguali('uno vuoto si elimina', [await p.risponde('Elimina'), await p.avviso('Contenitore "Toploader 1" eliminato.'), p.dati('contenitori', 'nome')], ['Il contenitore è vuoto.', true, ['Bustine', 'Binder nero']]);
      await p.tocca('Location', '#location .loc-chips');
      p.uguali('senza contenitori la scheda di una location non ne parla', await pg.locator('#locPannello .loc-p-chips').count(), 0);
    },

    async vuote() {
      const p = await apri('niente ancora', { cambia: (db) => { Object.assign(db, { location: [], carte: [], contenitori: [], binders: db.binders.slice(2) }); }, pagina: null }), { pg } = p;
      await pg.evaluate(() => apriDettaglioWidget('location', null));
      const prima = await p.compare('Nessuna carta ha ancora una location: creane una con «Nuova location».');
      await p.tocca('Contenitori');
      p.uguali('dice da dove cominciare', [prima, await p.compare('Nessun contenitore. Creane uno')], [true, true]);
      await p.tocca('Nuovo contenitore');
      await p.risponde('Crea', 'Toploader');
      p.uguali('e il primo compare', [await p.compare('Toploader'), await p.nomi()], [true, ['Toploader']]);
    },
  };
  const scelte = process.argv.slice(2);
  await Promise.all(Object.entries(PROVE).filter(([n]) => !scelte.length || scelte.includes(n))
    .map(([nome, fai]) => fai().catch((e) => esiti.push([`${nome}: la prova arriva in fondo`, false, String(e.stack || e).split('\n').slice(0, 6)]))));
  esiti.forEach((e) => controlla(...e));
  uguale('nessun errore nella pagina', tutti.flatMap(s => s.errori), []);
  await browser.close();
  chiudi();
})().catch((e) => { console.log('CRASH', e.stack); process.exit(1); });

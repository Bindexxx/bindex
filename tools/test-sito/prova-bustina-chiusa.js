// Bustina chiusa a metà e bustina di mezzanotte (31/12/2026), con le pagine vere in Chromium.
//   - finestra chiusa mentre si carica: niente filmato e niente musica dopo, e si dice quali carte sono uscite;
//   - chiusa prima che parta l'apertura: la bustina resta da aprire;
//   - il tasto indietro e un'altra pagina chiudono anche la finestra della bustina;
//   - a mezzanotte la bustina nuova compare da sola, anche se il primo tentativo di leggerla non riesce.
const { controlla, uguale, chiudi } = require('./lib/verifica');
const { apriSito, lancia } = require('./lib/sito-finto');

const CARTE = ['Snorlax', 'Mewtwo', 'Bulbasaur', 'Raticate'].map((nome, i) => ({ nome, rarita: 'comuni', nome_file: nome.toLowerCase(), doppione: i === 1, polvere: i === 1 ? 5 : 0 }));
const FILMATO = { background: '', music: 'musica/tema.mp3', actors: [], duration: 0.3, events: [] };
const pausa = (ms) => new Promise(r => setTimeout(r, ms));

(async () => {
  const browser = await lancia();
  const tutti = [];

  async function apri(altro = {}) {
    const giri = { aperte: 0, frase: 0, apri: 0, filmato: 0, pronta: true };
    const s = await apriSito(browser, 'index.html', { dentro: true, ...altro, risposte: {
      bustine_stato: async () => ({ giornaliera_disponibile: await (altro.pronta ? altro.pronta() : giri.pronta), saldo_guadagnate: 0, aperte_totali: 7, aperte_giornaliere: 7, aperte_guadagnate: 0 }),
      apri_bustina: async () => { giri.aperte++; giri.pronta = false; await pausa(giri.apri); return { carte: CARTE, mesi_completati: 0, cutscene_giorno: 3, polvere_totale: 5 }; },
      'loading_quotes.json': async () => { await pausa(giri.frase); return ['Catturando Snorlax…']; },
      'countdown_quotes.json': ['A domani.'],
      'bustina-assets': [{ name: 'mese1' }],
      'giorno3.json': async () => { await pausa(giri.filmato); return FILMATO; },
    } });
    tutti.push(s);
    await s.pg.waitForFunction(() => document.querySelectorAll('.widget-tile').length > 0, null, { timeout: 20000 });
    const schermata = (id) => s.pg.waitForSelector(`#bustinaCutsceneOverlay.aperto #${id}.attiva`, { timeout: 20000 }).then(() => true, () => false);
    const com = () => s.pg.evaluate(() => ({
      finestra: document.getElementById('bustinaCutsceneOverlay').classList.contains('aperto'),
      pagina: document.body.classList.contains('phone-detail-open'),
      musica: document.getElementById('bustinaGbMusic')?.getAttribute('src') || null,
      filmato: _bustinaCutsceneTimer !== null,
      schermata: document.querySelector('#bustinaCutsceneOverlay .bs-screen.attiva')?.id,
      carte: [...document.querySelectorAll('.avviso-bolla .avviso-testo')].map(e => e.textContent).filter(t => /Bustina aperta/.test(t)),
    }));
    const entra = async () => { await s.pg.evaluate(() => apriDettaglioWidget('bustina', null)); return schermata('bustinaLoaderScreen'); };
    const tocca = () => s.pg.evaluate(() => document.getElementById('bustinaPokeballWrap').click());
    const chiudiX = () => s.pg.evaluate(() => document.getElementById('bustinaCloseBtn').click());
    return { ...s, giri, schermata, com, entra, tocca, chiudiX };
  }
  const HA_TROVATO = ['Bustina aperta: hai trovato Snorlax, Mewtwo, Bulbasaur, Raticate.'];
  const FERMA = { finestra: false, pagina: false, musica: null, filmato: false };
  const ferma = ({ finestra, pagina, musica, filmato }) => ({ finestra, pagina, musica, filmato });

  // chiusa in tre momenti diversi del caricamento
  {
    const b = await apri();
    b.giri.frase = 700;
    await b.entra();
    await b.tocca();
    await b.chiudiX();
    await b.pg.waitForTimeout(2500);
    uguale('chiusa prima che si apra: la bustina non si consuma', b.giri.aperte, 0);

    b.giri.frase = 0; b.giri.apri = 900;
    controlla('riaperta: è ancora pronta', await b.entra());
    await b.tocca();
    await b.pg.waitForTimeout(500);
    await b.chiudiX();
    await b.pg.waitForTimeout(3500);
    const a = await b.com();
    uguale('chiusa mentre si apre: si apre una volta sola', b.giri.aperte, 1);
    uguale('chiusa mentre si apre: niente filmato né musica', ferma(a), FERMA);
    uguale('chiusa mentre si apre: dice quali carte sono uscite', a.carte, HA_TROVATO);
    await b.chiudi();
  }
  {
    const b = await apri();
    b.giri.filmato = 2500;
    await b.entra();
    await b.tocca();
    await b.pg.waitForFunction(() => _bustinaRisultatoCorrente, null, { timeout: 20000 });
    await b.chiudiX();
    uguale('chiusa mentre si carica il filmato: dice quali carte sono uscite', (await b.com()).carte, HA_TROVATO);
    await b.pg.waitForTimeout(4000);
    const a = await b.com();
    uguale('chiusa mentre si carica il filmato: niente filmato né musica', ferma(a), FERMA);
    uguale('chiusa mentre si carica il filmato: la schermata resta quella di prima', a.schermata, 'bustinaLoaderScreen');
    await b.pg.evaluate(() => apriDettaglioWidget('bustina', null));
    controlla('riaperta: conto alla rovescia, senza ripetere le carte', await b.schermata('bustinaCountdownScreen'));
    await b.chiudi();
  }

  // aperta fino in fondo: le carte si sono viste, nessun avviso
  {
    const b = await apri();
    await b.entra();
    await b.tocca();
    await b.schermata('bustinaCutsceneScreen');
    uguale('a finestra aperta la musica parte', /musica\/tema\.mp3$/.test((await b.com()).musica), true);
    await b.schermata('bustinaPackScreen');
    await b.pg.evaluate(() => document.querySelectorAll('.bs-card-wrapper').forEach(_bustinaSwipeCarta));
    await b.pg.waitForFunction(() => document.getElementById('bustinaSummaryScreen').style.display === 'block', null, { timeout: 10000 });
    await b.pg.evaluate(() => [...document.querySelectorAll('#bustinaSummaryScreen button')].find(x => /CONTINUA/.test(x.textContent)).click());
    const a = await b.com();
    uguale('«Continua» chiude la finestra e la pagina', ferma(a), FERMA);
    uguale('carte già viste: nessun avviso', a.carte, []);

    // tasto indietro, poi un'altra pagina
    await b.pg.waitForTimeout(600);
    await b.pg.evaluate(() => apriDettaglioWidget('bustina', null));
    await b.schermata('bustinaCountdownScreen');
    await b.pg.waitForTimeout(400);
    await b.pg.goBack().catch(() => {});
    await b.pg.waitForFunction(() => !document.body.classList.contains('phone-detail-open'), null, { timeout: 10000 }).catch(() => {});
    uguale('il tasto indietro chiude anche la finestra della bustina', ferma(await b.com()), FERMA);
    await b.pg.evaluate(() => apriDettaglioWidget('bustina', null));
    await b.schermata('bustinaCountdownScreen');
    await b.pg.evaluate(() => apriDettaglioWidget('match', null));
    const c = await b.com();
    uguale('aprendo un\'altra pagina la finestra della bustina se ne va', [c.finestra, c.pagina], [false, true]);
    // chiusa mentre legge se c'è una bustina: non si apre dopo
    await b.pg.evaluate(() => { apriDettaglioWidget('bustina', null); chiudiDettaglioWidget(); });
    await b.pg.waitForTimeout(800);
    uguale('chiusa subito: la finestra non si apre dopo', (await b.com()).finestra, false);
    await b.chiudi();
  }

  // Mezzanotte a Roma (d'estate, le 22:00 UTC), con l'orologio della pagina fermo e fatto avanzare a mano: il conto
  // alla rovescia scatta 300 ms prima, oppure 200 ms dopo. Il database finto guarda lo stesso orologio.
  for (const [nome, prima, senzaRete] of [['mezzanotte, scatto appena prima', 2300], ['mezzanotte, scatto appena dopo', 2800], ['mezzanotte senza rete', 2300, true]]) {
    const MEZZANOTTE = Date.parse('2026-06-15T22:00:00Z');
    let b = null, guasto = false;
    b = await apri({
      pronta: async () => (b ? (await b.pg.evaluate(() => Date.now())) >= MEZZANOTTE : false),
      prepara: async (cx) => {
        await cx.clock.install({ time: MEZZANOTTE - 1800000 });
        await cx.route(/\/rpc\/bustine_stato/, (r) => (guasto ? r.abort() : r.fallback()));
      },
    });
    const conto = () => b.pg.evaluate(() => document.getElementById('bustinaCountdownTimer').innerText);
    const passano = async (secondi) => { for (let i = 0; i < secondi; i++) { await b.pg.clock.runFor(1000); await pausa(120); } };
    await b.pg.evaluate(() => apriDettaglioWidget('bustina', null));
    await b.schermata('bustinaCountdownScreen');
    await b.pg.clock.pauseAt(MEZZANOTTE - prima);
    await b.pg.evaluate(() => _bustinaCountdownAvvia());
    uguale(`${nome}: mancano due secondi`, await conto(), '00:00:02');
    guasto = !!senzaRete;
    await passano(7);
    if (senzaRete) {
      uguale(`${nome}: resta a zero, non riparte da capo`, [await conto(), (await b.com()).schermata], ['00:00:00', 'bustinaCountdownScreen']);
      guasto = false;
      await passano(31);
    }
    uguale(`${nome}: la bustina nuova compare da sola`, [(await b.com()).schermata, await conto()], ['bustinaLoaderScreen', '00:00:00']);
    await b.chiudi();
  }

  controlla('nessun errore nella pagina', tutti.every(s => s.errori.length === 0), tutti.flatMap(s => s.errori));
  await browser.close();
  chiudi();
})().catch((e) => { console.log('CRASH', e.stack); process.exit(1); });

// Bustina: filmato del giorno, errori, tastiera e livelli (2/1/2027), con le pagine vere in Chromium.
//   - frasi e filmato si leggono senza «?t=» (il browser li può tenere) e i mesi con i filmati si chiedono una volta sola;
//   - nel filmato i personaggi arrivano dove devono, due battute insieme si leggono tutte e due e l'ultima non si salta;
//   - senza una durata scritta, o senza filmato, non si aspettano dieci secondi fermi;
//   - se la bustina non si legge o non si apre lo si dice, e si può riprovare;
//   - si apre tutta anche con la sola tastiera, Esc la chiude, e gli avvisi si vedono sopra.
const { controlla, uguale, chiudi } = require('./lib/verifica');
const { apriSito, lancia } = require('./lib/sito-finto');

const CARTE = ['Snorlax', 'Mewtwo', 'Bulbasaur', 'Raticate'].map((nome, i) => ({ nome, rarita: 'comuni', nome_file: nome.toLowerCase(), doppione: i === 1, polvere: i === 1 ? 5 : 0 }));
const FILMATO = {
  background: 'fondi/bosco.png', music: 'musica/tema.mp3', duration: 0.9,
  actors: [{ id: 'a1', name: 'Ash', asset: 'sprite/ash.png', posPercentage: [10, 50] }, { id: 2, type: 'oak', pos: [300, 100] }],
  events: [
    { id: 1, type: 'move', actor: 'ASH', toPercentage: [60, 20], start: 0, duration: 0.4 },
    { id: 2, type: 'move', actor: 2, start: 0.1, duration: 0.2 },
    { id: 3, type: 'dialogue', speaker: 'Oak', text: 'La prima.', start: 0.6 },
    { id: 4, type: 'dialogue', speaker: 'Narratore', text: 'La seconda, [nome].', start: 0.6 },
    { id: 5, type: 'dialogue', speaker: 'Ash', text: 'L\'ultima.', start: 0.9 },
  ],
};

(async () => {
  const browser = await lancia();
  const esiti = [], tutti = [];

  async function apri(nome, { filmato = FILMATO, guaste = new Set() } = {}) {
    const indirizzi = [];
    const giri = { bustine: 2 };
    const s = await apriSito(browser, 'index.html', { dentro: true, guaste, prepara: (cx) => cx.on('request', r => indirizzi.push(r.url())), risposte: {
      bustine_stato: () => ({ giornaliera_disponibile: false, saldo_guadagnate: giri.bustine, aperte_totali: 7, aperte_giornaliere: 7, aperte_guadagnate: 0 }),
      apri_bustina: () => { giri.bustine--; return { carte: CARTE, mesi_completati: 4, cutscene_giorno: 3, polvere_totale: 5 }; },
      'loading_quotes.json': ['Catturando Snorlax…'],
      'countdown_quotes.json': ['A domani.'],
      'bustina-assets': [{ name: '.cartella' }, { name: 'mese1' }, { name: 'mese2' }],
      'giorno3.json': filmato,
    } });
    tutti.push(s);
    s.pg.setDefaultTimeout(15000);
    await s.pg.waitForFunction(() => document.querySelectorAll('.widget-tile').length > 0);
    const ok = (cosa, bene, dettaglio) => esiti.push([`${nome}: ${cosa}`, bene, dettaglio]);
    const uguali = (cosa, avuto, atteso) => ok(cosa, JSON.stringify(avuto) === JSON.stringify(atteso), avuto);
    const schermata = (id) => s.pg.waitForSelector(`#bustinaCutsceneOverlay.aperto #${id}.attiva`).then(() => true, () => false);
    const siVede = (id) => s.pg.waitForFunction((i) => document.getElementById(i).getClientRects().length > 0, id).then(() => true, () => false);
    const dialogo = () => s.pg.evaluate(() => {
      const chi = document.getElementById('bustinaSpeakerName'), testo = document.getElementById('bustinaDialogueText');
      return document.getElementById('bustinaDialogueBox').style.display === 'block' ? [chi.getClientRects().length ? chi.innerText : '', testo.innerText, getComputedStyle(testo).fontStyle] : null;
    });
    const parla = () => s.pg.waitForFunction(() => document.getElementById('bustinaDialogueBox').style.display === 'block');
    const entra = async () => { await s.pg.evaluate(() => apriDettaglioWidget('bustina', null)); return schermata('bustinaLoaderScreen'); };
    const clic = (sel) => s.pg.evaluate((q) => document.querySelector(q).click(), sel);
    const chiesti = (motivo) => indirizzi.filter(u => motivo.test(u));
    return { ...s, guaste, ok, uguali, schermata, siVede, dialogo, parla, entra, clic, chiesti };
  }

  const PROVE = {
    async filmato() {
      const b = await apri('filmato');
      await b.entra();
      await b.pg.waitForFunction(() => /Snorlax/.test(document.getElementById('bustinaPreloadText').innerText));
      await b.clic('#bustinaPokeballWrap');
      await b.schermata('bustinaCutsceneScreen');
      await b.parla();
      b.uguali('la prima delle due battute insieme', await b.dialogo(), ['OAK', 'La prima.', 'normal']);
      const posti = await b.pg.evaluate(() => [...document.querySelectorAll('.bs-actor-sprite')].map(e => [e.style.left, e.style.top, e.src.split('/cutscene-data/')[1]]));
      b.uguali('i personaggi sono arrivati, anche senza partenza o senza arrivo scritti', posti, [['288px', '54px', 'sprite/ash.png'], ['350px', '100px', 'sprite/oak/fallback/standing.png']]);
      b.ok('fondo e musica', await b.pg.evaluate(() => /fondi\/bosco\.png/.test(document.getElementById('bustinaCutsceneBg').style.backgroundImage) && /musica\/tema\.mp3$/.test(document.getElementById('bustinaGbMusic').src)));
      b.uguali('giorno, mesi e polvere', await b.pg.evaluate(() => document.querySelector('.bs-stat-box').innerText.replace(/\s+/g, ' ').trim()), 'GIORNO: 3/30 | MESI: 4 POLVERE: 5');
      await b.clic('#bustinaCutsceneScreen');
      await b.parla();
      b.uguali('la seconda, del narratore, col nome di chi guarda', await b.dialogo(), ['', 'La seconda, Io.', 'italic']);
      await b.clic('#bustinaCutsceneScreen');
      await b.pg.waitForFunction(() => /ultima/.test(document.getElementById('bustinaDialogueText').innerText), null, { timeout: 4000 }).catch(() => {});
      await b.pg.waitForTimeout(600);
      b.uguali('l\'ultima battuta, proprio alla fine, aspetta il tocco', [await b.dialogo(), await b.pg.evaluate(() => document.querySelector('.bs-screen.attiva').id)], [['ASH', 'L\'ultima.', 'normal'], 'bustinaCutsceneScreen']);
      await b.clic('#bustinaCutsceneScreen');
      b.ok('poi c\'è la busta', await b.schermata('bustinaPackScreen'));
      b.uguali('a filmato finito la musica smette', await b.pg.evaluate(() => [document.getElementById('bustinaGbMusic').paused, document.getElementById('bustinaGbMusic').getAttribute('src')]), [true, null]);

      // la seconda bustina della stessa visita
      await b.pg.evaluate(() => { _bustinaTaglia(); document.querySelectorAll('.bs-card-wrapper').forEach(_bustinaSolleva); });
      await b.siVede('bustinaSummaryScreen');
      await b.clic('#bustinaSummaryScreen button');
      await b.entra();
      await b.clic('#bustinaPokeballWrap');
      for (let i = 0; i < 3; i++) { await b.parla(); await b.clic('#bustinaCutsceneScreen'); }
      await b.schermata('bustinaPackScreen');
      b.uguali('la seconda bustina riparte da capo: busta chiusa e quattro carte', await b.pg.evaluate(() => [
        document.getElementById('bustinaBoosterContainer').getClientRects().length > 0, document.querySelectorAll('.sliced-open, .bs-card-swipata').length,
        document.querySelectorAll('.bs-card-wrapper').length, document.getElementById('bustinaSummaryScreen').getClientRects().length]), [true, 0, 4, 0]);
      b.uguali('mesi con i filmati: chiesti una volta sola', b.chiesti(/\/object\/list\/bustina-assets/).length, 1);
      b.ok('finiti i mesi si rivede l\'ultimo che c\'è', b.chiesti(/giorno3\.json/).length === 2 && b.chiesti(/giorno3\.json/).every(u => /\/mese2\/giorno3\.json$/.test(u)), b.chiesti(/giorno3\.json/));
      b.ok('frasi e filmato senza «?t=»', b.chiesti(/(loading_quotes|giorno3)\.json/).every(u => !u.includes('?')) && b.chiesti(/loading_quotes\.json/).length === 2, b.chiesti(/(loading_quotes|giorno3)\.json/));
    },

    async durata() {
      for (const [nome, filmato, guaste] of [
        ['senza durata scritta', { events: [{ type: 'dialogue', speaker: 'Oak', text: 'Ciao.', start: 0, duration: 4 }] }, []],
        ['filmato che manca', null, ['giorno3.json']],
      ]) {
        const b = await apri(nome, { filmato, guaste: new Set(guaste) });
        await b.entra();
        await b.clic('#bustinaPokeballWrap');
        await b.parla();
        if (!filmato) b.uguali('al suo posto una frase', await b.dialogo(), ['BINDEX', 'Hai aperto una nuova bustina!', 'normal']);
        const da = Date.now();
        await b.clic('#bustinaCutsceneScreen');
        await b.schermata('bustinaPackScreen');
        b.ok('dopo l\'ultima battuta la busta arriva subito', Date.now() - da < 4000, Date.now() - da);
      }
    },

    async errori() {
      const b = await apri('errori', { guaste: new Set(['bustine_stato']) });
      await b.pg.evaluate(() => apriDettaglioWidget('bustina', null));
      await b.pg.waitForSelector('#bustinaContenuto button');
      b.ok('stato non letto: lo dice, e la finestra non si apre', await b.pg.evaluate(() => /Non riesco a leggere le tue bustine/.test(document.getElementById('bustinaContenuto').innerText) && !document.querySelector('#bustinaCutsceneOverlay.aperto')));
      b.guaste.delete('bustine_stato');
      await b.clic('#bustinaContenuto button');
      b.ok('«Riprova» la apre', await b.schermata('bustinaLoaderScreen'));

      b.guaste.add('apri_bustina');
      await b.clic('#bustinaPokeballWrap');
      await b.pg.waitForFunction(() => /Non si apre/.test(document.getElementById('bustinaPreloadText').innerText));
      b.uguali('non si apre: dice perché', await b.pg.evaluate(() => document.getElementById('bustinaPreloadText').innerText), 'Non si apre: controlla la connessione');
      b.guaste.delete('apri_bustina');
      b.ok('e poi si può riprovare', await b.pg.waitForSelector('#bustinaPokeballWrap.pronto', { timeout: 8000 }).then(() => true, () => false));
      await b.clic('#bustinaPokeballWrap');
      b.ok('questa volta si apre', await b.schermata('bustinaCutsceneScreen'));
    },

    async tastiera() {
      const b = await apri('tastiera');
      await b.entra();
      const premi = async (...tasti) => { for (const t of tasti) await b.pg.keyboard.press(t); };
      const qui = () => b.pg.evaluate(() => document.activeElement.id || document.activeElement.className);
      await premi('Tab');
      b.uguali('il primo Tab va sulla Pokéball', await qui(), 'bustinaPokeballWrap');
      await premi('Enter');
      await b.schermata('bustinaCutsceneScreen');
      await b.parla();
      await premi('Tab');
      b.uguali('Tab va sul filmato', await qui(), 'bustinaCutsceneScreen');
      for (let i = 0; i < 3; i++) { await b.parla(); await premi('Enter'); }
      await b.schermata('bustinaPackScreen');
      await premi('Tab');
      b.uguali('Tab va sulla busta', await qui(), 'bustinaBoosterPack');
      await premi('Enter');
      b.ok('Invio la taglia', await b.siVede('bustinaCardsArea'));
      for (let i = 0; i < 4; i++) { await premi('Tab', 'Enter'); await b.pg.waitForTimeout(100); }
      b.uguali('Tab e Invio sollevano le quattro carte, dalla prima', await b.pg.evaluate(() => document.querySelectorAll('.bs-card-swipata').length), 4);
      await b.siVede('bustinaSummaryScreen');
      await premi('Tab', 'Enter');
      b.uguali('Invio su «Continua» chiude', await b.pg.evaluate(() => [document.querySelector('#bustinaCutsceneOverlay.aperto'), document.body.classList.contains('phone-detail-open')]), [null, false]);
      await b.entra();
      await premi('Escape');
      await b.pg.waitForFunction(() => !document.querySelector('#bustinaCutsceneOverlay.aperto'), null, { timeout: 4000 }).catch(() => {});
      b.uguali('Esc la chiude, senza aprire la bustina', await b.pg.evaluate(() => [document.querySelector('#bustinaCutsceneOverlay.aperto'), document.body.classList.contains('phone-detail-open')]), [null, false]);
    },

    async finestra() {
      const b = await apri('finestra');
      await b.entra();
      const misure = () => b.pg.evaluate(() => ['bustinaCutsceneOverlay', 'phoneScreen'].map(id => {
        const e = document.getElementById(id), r = e.getBoundingClientRect();
        return [r.left, r.top, r.right, r.bottom, parseFloat(getComputedStyle(e).borderRadius)];
      }));
      const uguali = ([sua, cornice]) => sua.every((v, i) => Math.abs(v - cornice[i]) < 1) && sua[4] > 0;
      let m = await misure();
      for (let i = 0; i < 40 && !uguali(m); i++) { await b.pg.waitForTimeout(100); m = await misure(); }       // appena aperto il sito la cornice si allarga piano
      b.ok('sta dentro la cornice, angoli tondi compresi', uguali(m), m);
      b.uguali('copre la barra in alto', await b.pg.evaluate(() => !!document.elementFromPoint(innerWidth / 2, 25).closest('#bustinaCutsceneOverlay')), true);
      await b.pg.evaluate(() => mostraAvviso('Avviso di prova'));
      b.uguali('un avviso si vede sopra', await b.pg.evaluate(() => {
        const r = document.querySelector('.avviso-bolla').getBoundingClientRect();
        return !!document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2).closest('.avviso-bolla');
      }), true);
      await b.clic('#bustinaPokeballWrap');
      for (let i = 0; i < 3; i++) { await b.parla(); await b.clic('#bustinaCutsceneScreen'); }
      await b.schermata('bustinaPackScreen');
      // un clic del mouse sulla busta non basta: ci vuole il gesto
      const r = await b.pg.evaluate(() => { const q = document.getElementById('bustinaBoosterPack').getBoundingClientRect(); return { x: q.left + q.width / 2, y: q.top + q.height / 2 }; });
      await b.pg.mouse.click(r.x, r.y);
      await b.pg.evaluate(() => document.getElementById('bustinaBoosterPack').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })));       // altri browser lo mandano alla busta
      b.uguali('un clic non taglia la busta', await b.pg.evaluate(() => document.querySelector('.sliced-open')), null);
      await b.pg.mouse.move(r.x, r.y);
      await b.pg.mouse.down();
      await b.pg.mouse.move(r.x, 3, { steps: 4 });
      await b.pg.mouse.up();
      b.uguali('un taglio a metà non basta, e il fulmine si cancella anche se il mouse è uscito', await b.pg.evaluate(() => {
        const c = document.getElementById('bustinaLaserCanvas');
        return [document.querySelector('.sliced-open'), c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some(v => v)];
      }), [null, false]);
    },
  };
  const scelte = process.argv.slice(2);
  await Promise.all(Object.entries(PROVE).filter(([n]) => !scelte.length || scelte.includes(n))
    .map(([nome, fai]) => fai().catch((e) => esiti.push([`${nome}: la prova arriva in fondo`, false, String(e.stack || e).split('\n').slice(0, 3)]))));
  esiti.forEach((e) => controlla(...e));
  controlla('nessun errore nella pagina', tutti.every(s => s.errori.length === 0), tutti.flatMap(s => s.errori));
  await browser.close();
  chiudi();
})().catch((e) => { console.log('CRASH', e.stack); process.exit(1); });

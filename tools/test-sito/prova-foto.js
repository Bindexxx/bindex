// Foto carte (2/1/2027): index.html vero in Chromium, con database, archivio dei file e fotocamera finti.
//   - PC: la foto va sulla carta su cui la lasci, anche se intanto ne apri un'altra; aggiunto il fronte la carta resta lì
//     per il retro; difetti con l'etichetta; Elimina;
//   - una foto rifatta che non si salva non porta via quella di prima, e il suo file non resta nell'archivio;
//   - telefono: una fotocamera sola, spenta alla fine anche se chiudi mentre si accende; si salva quello che sta nella
//     sagoma; torcia, galleria, salta; Esc e «indietro» chiudono una cosa alla volta;
//   - foto che non si leggono: lo dice, e si può riprovare; i file delle carte eliminate si tolgono;
//   - dalla tessera, dalla scheda della carta, dal codice QR; nella carta a tutto schermo.
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const { IO, carta, lancia, apriSito, tabella } = require('./lib/sito-finto');
const { controlla, uguale, chiudi } = require('./lib/verifica');

const PC = { viewport: { width: 1366, height: 900 } }, TELEFONO = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
const C = (i) => carta(i).id;
const foto = (i, tipo, altro) => ({ id: `f${i}-${tipo}`, owner_id: IO.id, carta_id: C(i), tabella: 'carte', tipo, etichetta: null, storage_path: `${IO.id}/${C(i)}/${tipo}-vecchia.jpg`, creato_il: '2026-12-01T10:00:00Z', ...altro });
const nuovo = (altro) => ({
  carte: [carta(1), carta(2), carta(3)], foto_carte: [], foto_carte_da_pulire: [],      // prezzi 99, 98 e 97; la 3 è in Scambio
  binders: [{ id: 'bs', owner_id: IO.id, tipo: 'scambio', nome: 'Scambio' }, { id: 'be', owner_id: IO.id, tipo: 'extra', nome: 'Il mio binder' }],
  binder_carte: [{ owner_id: IO.id, binder_id: 'bs', carta_id: C(3), quantita_offerta: 1 }], ...altro,
});

// La fotocamera finta: un disegno fermo, rosso che cresce verso destra e verde verso il basso. Con camera.ferma chi la
// chiede aspetta camera.apri(); con camera.rifiuta il permesso è negato.
function fotocamera() {
  window.camera = { chieste: 0, tracce: [], torcia: [] };
  window.unaFoto = () => {      // come quella trascinata o scelta a mano: { files }
    const c = document.createElement('canvas'), dt = new DataTransfer();
    c.width = c.height = 8;
    dt.items.add(new File([Uint8Array.from(atob(c.toDataURL('image/png').split(',')[1]), x => x.charCodeAt(0))], 'r.png', { type: 'image/png' }));
    return dt;
  };
  const disegno = document.createElement('canvas'), ctx = disegno.getContext('2d');
  disegno.width = 320; disegno.height = 240;
  for (let x = 0; x < 320; x += 4) for (let y = 0; y < 240; y += 4) { ctx.fillStyle = `rgb(${Math.round(x * 255 / 320)},${Math.round(y * 255 / 240)},60)`; ctx.fillRect(x, y, 4, 4); }
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => {
    camera.chieste++;
    if (camera.rifiuta) throw new DOMException('no', 'NotAllowedError');
    if (camera.ferma) await new Promise(ok => { camera.apri = ok; });
    const stream = disegno.captureStream(), [traccia] = stream.getVideoTracks();
    setInterval(() => { ctx.fillStyle = '#00003c'; ctx.fillRect(0, 0, 1, 1); }, 50);        // se non cambia niente non arrivano fotogrammi
    traccia.getCapabilities = () => ({ torch: true });
    traccia.applyConstraints = async ({ advanced: [{ torch }] }) => { if (camera.torciaRotta) throw new Error('no'); camera.torcia.push(torch); };
    camera.tracce.push(traccia);
    return stream;
  } } });
}

async function apri(browser, db, contesto, indirizzo = 'index.html', guaste = new Set()) {
  const archivio = { dentro: [], tolti: [], ferma: null, rotto: false };      // ferma = una promessa: le foto arrivano quando è finita
  const sito = await apriSito(browser, indirizzo, {
    dentro: true, guaste, contesto, risposte: Object.fromEntries(Object.keys(db).map(t => [t, tabella(db, t)])),
    prepara: async (cx) => {
      await cx.addInitScript(fotocamera);
      await cx.route(/\/storage\/v1\/object\/(public\/)?foto-carte/, async (r) => {
        const req = r.request(), dove = decodeURIComponent(new URL(req.url()).pathname.split('foto-carte/')[1] || '');
        const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
        if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers });
        if (req.method() === 'GET') return r.fulfill({ contentType: 'image/png', headers, body: PNG });
        if (archivio.rotto) return r.fulfill({ status: 403, contentType: 'application/json', headers, body: '{"statusCode":"403","error":"Unauthorized","message":"permesso negato"}' });
        if (req.method() === 'DELETE') archivio.tolti.push(...req.postDataJSON().prefixes);
        else { await archivio.ferma; archivio.dentro.push({ dove, dati: req.postDataBuffer() }); }
        return r.fulfill({ contentType: 'application/json', headers, body: req.method() === 'DELETE' ? '[]' : '{"Id":"x","Key":"x"}' });
      });
    },
  });
  const { pg } = sito;
  pg.setDefaultTimeout(8000);
  await pg.waitForFunction((n) => typeof carteReali !== 'undefined' && carteReali.length === n && _idsInScambio.size === 1, db.carte.length, { timeout: 15000 });
  const testo = (s) => pg.evaluate((s) => (document.querySelector(s)?.textContent || '').replace(/\s+/g, ' ').trim(), s);
  const attendi = (s, frase) => pg.waitForFunction(([s, f]) => (document.querySelector(s)?.textContent || '').replace(/\s+/g, ' ').includes(f), [s, frase], { timeout: 5000 });
  return { ...sito, guaste, archivio, testo, attendi,
    vai: async (p = 'foto') => { await pg.evaluate((p) => { apriDettaglioWidget(p, null); }, p); },
    // com'è l'elenco: [nome, quello che ha], e quella scelta con un asterisco
    elenco: () => pg.$$eval('#foto .ft-riga', l => l.map(r => [(r.classList.contains('sel') ? '*' : '') + r.querySelector('b').textContent, [...r.querySelectorAll('.ft-chip.ok, .ft-chip.scambio')].map(c => c.textContent.trim()).join(' ')])),
    avviso: async () => { await pg.waitForSelector('.avviso-bolla', { timeout: 5000 }); const t = await testo('.avviso-bolla .avviso-testo'); await pg.evaluate(() => document.querySelectorAll('.avviso-bolla').forEach(b => b.remove())); return t; },
    // quello lungo, che è una finestra
    messaggio: async () => { await pg.waitForSelector('.avviso-finestra', { timeout: 5000 }); const t = await testo('.avviso-finestra .avviso-corpo'); await pg.click('.avviso-finestra button'); await pg.waitForSelector('.avviso-fondo', { state: 'detached' }); return t; },
    // le foto salvate di una carta: [tipo, etichetta, da dove viene il file]
    salvate: (i) => db.foto_carte.filter(f => f.carta_id === C(i)).map(f => [f.tipo, f.etichetta, /vecchia/.test(f.storage_path) ? 'vecchia' : f.storage_path.startsWith(`${IO.id}/${C(i)}/${f.tipo}-`) ? 'nuova' : f.storage_path]),
    indietro: async () => { await pg.waitForFunction(() => history.state && history.state.bindexIndietro); await pg.evaluate(() => history.back()); },
  };
}

// Una foto vera, 40×56, blu.
let PNG;
const file = (name = 'foto.png', mimeType = 'image/png') => ({ name, mimeType, buffer: PNG });

(async () => {
  const browser = await lancia();
  {
    const p = await browser.newPage();
    PNG = Buffer.from((await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 40; c.height = 56; const x = c.getContext('2d'); x.fillStyle = '#2040c0'; x.fillRect(0, 0, 40, 56); return c.toDataURL('image/png'); })).split(',')[1], 'base64');
    await p.close();
  }

  // ── PC ──
  {
    const db = nuovo({ foto_carte_da_pulire: [{ storage_path: `${IO.id}/eliminata/fronte.jpg`, owner_id: IO.id }] });
    const { pg, errori, chiudi: chiudiSito, guaste, archivio, testo, attendi, vai, elenco, avviso, messaggio, salvate } = await apri(browser, db, PC);
    const slot = (n) => `#ftPannello .ft-slots > div:nth-child(${n})`;
    const scegli = async (n, f = file()) => { await pg.waitForSelector('#ftPannello:not(.in-corso)'); await pg.setInputFiles(`${slot(n)} input[type=file]`, f); };

    // I file delle carte eliminate: se l'archivio non risponde restano segnati per la prossima volta.
    archivio.rotto = true;
    guaste.add('foto_carte');
    await vai();
    await attendi('#fotoContenuto', 'Non riesco a leggere le foto');
    controlla('file da pulire non tolti: restano nell\'elenco', db.foto_carte_da_pulire.length === 1);
    guaste.clear();
    archivio.rotto = false;
    await pg.click('#fotoContenuto button:has-text("Riprova")');
    await attendi('#foto .ft-testa', '0/ 3');
    uguale('foto non lette: lo dice, e con Riprova si vedono', await testo('#foto .ft-numeri'), '0/ 3carte con foto vere · 3 da fare, prima quelle in Scambio');
    for (let i = 0; i < 50 && db.foto_carte_da_pulire.length; i++) await pg.waitForTimeout(50);
    uguale('file delle carte eliminate: tolti dall\'archivio, poi dall\'elenco', [archivio.tolti.splice(0), db.foto_carte_da_pulire], [[`${IO.id}/eliminata/fronte.jpg`], []]);
    uguale('elenco: prima quelle in Scambio, poi le più preziose', await elenco(), [['*Carta 3', 'Scambio'], ['Carta 1', ''], ['Carta 2', '']]);

    // Il fronte; la carta resta lì per il retro.
    await scegli(1);
    await pg.waitForSelector(`${slot(1)} .ft-slot.pieno`);
    uguale('aggiunto il fronte la carta resta aperta, anche se non è più «Da fare»', [await elenco(), salvate(3), await testo('#foto .ft-filtro.attivo')],
      [[['*Carta 3', 'Fronte Scambio'], ['Carta 1', ''], ['Carta 2', '']], [['fronte', null, 'nuova']], 'Da fare (2)']);
    const trascina = (s, conFoto) => pg.evaluate(([s, conFoto]) => {
      const dove = document.querySelector(s + ' .ft-slot'), come = { bubbles: true, cancelable: true, dataTransfer: conFoto ? unaFoto() : new DataTransfer() };
      dove.dispatchEvent(new DragEvent('dragover', come));
      dove.dispatchEvent(new DragEvent('drop', come));
      return !!document.querySelector('#ftPannello .sopra');
    }, [s, conFoto]);
    uguale('trascinando qualcosa che non è un file non succede niente', [await trascina(slot(2), false), archivio.dentro.length], [false, 1]);
    await trascina(slot(2), true);
    await pg.waitForSelector(`${slot(2)} .ft-slot.pieno`);
    uguale('…e il retro trascinato va sulla stessa carta', salvate(3), [['fronte', null, 'nuova'], ['retro', null, 'nuova']]);

    // I difetti.
    await scegli(3);
    uguale('un difetto senza etichetta: prima la chiede', [await avviso(), archivio.dentro.length], ['Scegli prima cosa mostra il dettaglio (Angolo, Bordo, …).', 2]);
    for (const nome of ['Angolo', 'Bordo', 'Graffio', 'Altro']) {
      const prima = db.foto_carte.length;
      await pg.click(`#ftPannello .ft-etichetta:has-text("${nome}")`);
      await attendi(slot(3), 'Aggiungi: ' + nome);
      await scegli(3);
      await pg.waitForFunction((n) => document.querySelectorAll('#ftPannello .ft-slot.pieno').length === n, prima + 1, { timeout: 5000 });
    }
    uguale('quattro difetti con la loro etichetta, poi basta', [salvate(3).slice(2).map(r => r[1]), await pg.locator(`${slot(3)} input`).count(), await testo('#ftPannello .ft-nota'), (await elenco())[0]],
      [['angolo', 'bordo', 'graffio', 'altro'], 0, 'Hai già 4 dettagli per questa carta (il massimo).', ['*Carta 3', 'Fronte Retro 4 dettagli Scambio']]);

    // Mentre si carica se ne apre un'altra.
    await pg.click('#ftPannello button:has-text("Prossima carta")');
    uguale('Prossima carta: quella finita esce da «Da fare»', await elenco(), [['*Carta 1', ''], ['Carta 2', '']]);
    let arriva;
    archivio.ferma = new Promise(ok => { arriva = ok; });
    await pg.evaluate(([s, id]) => {
      const campo = document.querySelector(s + ' input');
      campo.files = unaFoto().files;
      campo.dispatchEvent(new Event('change'));
      _fotoApriRiga(id);
    }, [slot(1), C(2)]);
    await pg.click('#ftPannello .ft-etichetta:has-text("Bordo")');
    arriva();
    archivio.ferma = null;
    await pg.waitForFunction(() => document.querySelector('#foto .ft-filtro.attivo').textContent.includes('(1)'), null, { timeout: 5000 });
    uguale('la foto va sulla carta su cui l\'hai lasciata, non su quella aperta dopo', [salvate(1), salvate(2), await elenco(), await testo('#ftPannello .ft-etichetta.attivo')],
      [[['fronte', null, 'nuova']], [], [['*Carta 2', '']], 'Bordo']);

    // Un salvataggio che non riesce.
    guaste.add('foto_carte');
    archivio.dentro.length = 0;
    await scegli(1);
    const detto = await avviso();
    await pg.waitForSelector('#ftPannello:not(.in-corso)');
    uguale('foto non salvata: lo dice, e il suo file non resta nell\'archivio', [detto, archivio.tolti.splice(0), await elenco()],
      ['Foto non salvata: controlla la connessione.', archivio.dentro.map(x => x.dove), [['*Carta 2', '']]]);
    guaste.clear();
    archivio.rotto = true;
    await scegli(1);
    uguale('file non caricato: dice perché', await avviso(), 'Foto non caricata: permesso negato.');
    archivio.rotto = false;
    await scegli(1, { name: 'nota.heic', mimeType: '', buffer: Buffer.from('non è una foto') });
    controlla('un file che non si legge: lo spiega', /formato che il sito non riesce a leggere/.test(await messaggio()));

    // L'ultima: dopo non c'è più niente da fare.
    await scegli(1);
    await pg.waitForSelector(`${slot(1)} .ft-slot.pieno`);
    await pg.click('#ftPannello button:has-text("Salta")');
    uguale('finite tutte', [await testo('#foto .ft-elenco'), await testo('#ftPannello'), await pg.locator('#foto .ft-avvia').count()], ['Tutte le carte hanno almeno una foto. 🎉', 'Scegli una carta dall’elenco.', 0]);

    // Elimina; la foto grande.
    await pg.click('#foto .ft-filtro:has-text("Senza retro")');
    uguale('gli altri filtri', [await pg.$$eval('#foto .ft-filtro', l => l.map(b => b.textContent.trim())), await elenco()],
      [['Da fare (0)', 'In Scambio (1)', 'Più preziose', 'Senza retro (2)', 'Fatte (3)'], [['*Carta 1', 'Fronte'], ['Carta 2', 'Fronte']]]);
    await pg.click(`${slot(1)} .ft-slot img`);
    uguale('la foto grande, col suo nome', [await testo('#frVisore span'), await pg.evaluate(() => document.querySelector('#frVisore img').src.endsWith(encodeURI(_fotoDi(_fotoSelId).fronte.storage_path)))], ['Fronte', true]);
    await pg.click('#frVisore button');
    uguale('…si chiude con la X, che non sta sotto la barra in alto', await pg.locator('#frVisore').count(), 0);
    const via = db.foto_carte.find(f => f.carta_id === C(1)).storage_path;
    archivio.tolti.length = 0;
    await pg.click(`${slot(1)} .ft-slot-via`);
    await pg.click('.avviso-finestra button:has-text("Elimina")');
    await pg.waitForSelector(`${slot(1)} .ft-slot.vuoto`);
    for (let i = 0; i < 50 && !archivio.tolti.length; i++) await pg.waitForTimeout(50);
    uguale('eliminata: via la riga e il file, la carta resta aperta', [salvate(1), archivio.tolti, await elenco(), await testo('#foto .ft-filtro.attivo')], [[], [via], [['*Carta 1', ''], ['Carta 2', 'Fronte']], 'Senza retro (1)']);

    // Dalla scheda della carta in Collezione, con un filtro in cui non c'è.
    await pg.evaluate((id) => fotoApriCarta(id), C(3));
    await pg.waitForFunction(() => document.querySelector('#ftPannello h3')?.textContent === 'Carta 3', null, { timeout: 5000 });
    uguale('«Foto reali» dalla scheda: aperta proprio quella, sopra alle altre', (await elenco())[0], ['*Carta 3', 'Fronte Retro 4 dettagli Scambio']);

    // Nella carta a tutto schermo.
    await pg.evaluate((id) => apriImmagineIngrandita(id), C(3));
    await pg.waitForSelector('#flipCardFotoReali .fr-mini', { state: 'attached' });
    uguale('nella carta a tutto schermo ci sono le sue foto', await pg.$$eval('#flipCardFotoReali .fr-mini span', l => l.map(x => x.textContent)), ['Fronte', 'Retro', 'Angolo', 'Bordo', 'Graffio', 'Altro']);
    await pg.evaluate((id) => apriImmagineIngrandita(id), C(1));
    uguale('…e in una senza foto niente', await pg.locator('#flipCardFotoReali .fr-mini').count(), 0);
    uguale('PC: nessun errore JavaScript', errori, []);
    await chiudiSito();
  }

  // ── Telefono ──
  {
    const db = nuovo({ foto_carte: [foto(1, 'fronte'), foto(1, 'retro')] });
    const { pg, errori, chiudi: chiudiSito, guaste, archivio, testo, attendi, avviso, messaggio, elenco, salvate, indietro } = await apri(browser, db, TELEFONO);
    const accese = () => pg.evaluate(() => camera.tracce.filter(t => t.readyState === 'live').length);
    const passo = async () => [await testo('#ftSessione .ft-ses-tit b'), await testo('#ftSessione .ft-passo.attivo')];
    const premi = (s) => pg.click('#ftSessione ' + s);
    const pronta = () => pg.waitForFunction(() => document.getElementById('ftVideo')?.videoWidth > 0, null, { timeout: 5000 });
    const scatta = async () => { await pronta(); await premi('#ftScatto'); await pg.waitForSelector('#ftSessione .ft-revisione img'); };
    const vaBene = async (poi) => { await premi('#ftVaBene'); await pg.waitForFunction((p) => document.querySelector('#ftSessione .ft-passo.attivo')?.textContent.trim() === p && !document.getElementById('ftVaBene'), poi, { timeout: 5000 }); };

    // Dalla tessera, con la fotocamera che ci mette un po'.
    await pg.evaluate(() => { camera.ferma = true; fotoAvviaSessioneDaTessera(new MouseEvent('click')); });
    await pg.waitForFunction(() => camera.apri, null, { timeout: 5000 });
    uguale('dalla tessera si parte dalla prima da fare', [await passo(), await testo('#ftSessione .ft-ses-tit span')], [['Carta 3', '1 · Fronte'], '1 di 2 · poi Carta 2']);
    await premi('.ft-passo:has-text("Retro")');
    await premi('.ft-passo:has-text("Fronte")');
    await pg.evaluate(() => { camera.ferma = false; camera.apri(); });
    await pronta();
    uguale('cambiando passo mentre si accende la fotocamera resta una', [await pg.evaluate(() => camera.chieste), await accese()], [1, 1]);

    // Quello che si vede nella sagoma è quello che si salva.
    const sagoma = await pg.evaluate(() => { const r = document.getElementById('ftSagoma').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
    const colori = (dati, tipo) => pg.evaluate(async ([b64, tipo]) => {
      const foto = await createImageBitmap(new Blob([Uint8Array.from(atob(b64), x => x.charCodeAt(0))], { type: tipo })), c = document.createElement('canvas');
      c.width = foto.width; c.height = foto.height;
      const x = c.getContext('2d');
      x.drawImage(foto, 0, 0);
      return { forma: Math.round(foto.width / foto.height * 100), punti: [[.2, .2], [.8, .2], [.5, .5], [.2, .8], [.8, .8]].map(([a, b]) => [...x.getImageData(Math.round(a * foto.width), Math.round(b * foto.height), 1, 1).data].slice(0, 2)) };
    }, [dati.toString('base64'), tipo]);
    await pg.evaluate(() => { document.getElementById('ftAiuto').style.display = 'none'; });
    const vista = await colori(await pg.screenshot({ clip: sagoma }), 'image/png');
    await scatta();
    uguale('dopo lo scatto si può rifare', [await testo('#ftSessione .ft-ses-tit span'), await pg.locator('#ftSessione .ft-etichetta').count()], ['Fronte · ritagliata sulla sagoma · puoi rifarla', 0]);
    await vaBene('2 · Retro');
    const dati = archivio.dentro[0].dati, salvata = await colori(dati.subarray(dati.indexOf(Buffer.from([0xff, 0xd8])), dati.lastIndexOf(Buffer.from([0xff, 0xd9])) + 2), 'image/jpeg');
    const scarto = Math.max(...salvata.punti.flat().map((v, i) => Math.abs(v - vista.punti.flat()[i])));
    controlla('si salva proprio quello che sta nella sagoma, che ha la forma di una carta', Math.abs(salvata.forma - 72) <= 1 && scarto <= 12, { vista, salvata, scarto });
    uguale('salvato il fronte si passa al retro', [salvate(3), await passo(), await accese()], [[['fronte', null, 'nuova']], ['Carta 3', '2 · Retro'], 1]);

    // Il retro; il difetto si può scegliere anche mentre si salva.
    let arriva;
    await scatta();
    archivio.ferma = new Promise(ok => { arriva = ok; });
    await premi('#ftVaBene');
    await premi('.ft-etichetta:has-text("Bordo")');
    await premi('.ft-etichetta:has-text("Angolo")');
    uguale('un difetto alla volta', await testo('#ftSessione .ft-etichetta.attivo'), 'Angolo');
    arriva();
    archivio.ferma = null;
    await attendi('#ftAiuto', 'scatta · Angolo');
    await scatta();
    uguale('dopo il retro si va al difetto scelto', await testo('#ftSessione .ft-ses-tit span'), 'Angolo · ritagliata sulla sagoma · puoi rifarla');
    await pg.click('#ftSessione button:has-text("Rifai")');
    await scatta();
    await vaBene('+ Difetti (1)');
    uguale('…e si salva', [salvate(3), await pg.locator('#ftSessione .fr-mini').count()], [[['fronte', null, 'nuova'], ['retro', null, 'nuova'], ['difetto', 'angolo', 'nuova']], 3]);

    // La foto grande sopra la sessione.
    await pg.click('#ftSessione .fr-mini');
    await pg.waitForSelector('#frVisore');
    await pg.keyboard.press('Escape');
    uguale('Esc chiude la foto grande e non la sessione', [await pg.locator('#frVisore').count(), await pg.locator('#ftSessione').count()], [0, 1]);
    await pg.click('#ftSessione .fr-mini');
    await pg.waitForSelector('#frVisore');
    await indietro();
    await pg.waitForSelector('#frVisore', { state: 'detached' });
    uguale('…e anche «indietro»', await pg.locator('#ftSessione').count(), 1);

    // La torcia.
    await premi('.ft-etichetta:has-text("Graffio")');
    await pronta();
    await pg.evaluate(() => { camera.torciaRotta = true; });
    await premi('#ftTorcia');
    const spenta = await pg.evaluate(() => [document.getElementById('ftTorcia').classList.contains('acceso'), _fotoSessione.torcia]);
    await pg.evaluate(() => { camera.torciaRotta = false; });
    await premi('#ftTorcia');
    await pg.waitForSelector('#ftTorcia.acceso');
    await premi('.ft-passo:has-text("Fronte")');
    await pg.waitForSelector('#ftTorcia.acceso:visible');
    uguale('torcia: se non si accende il pulsante resta spento; accesa, resta accesa cambiando passo', [spenta, await pg.evaluate(() => camera.torcia)], [[false, false], [true]]);

    // Salta, e alla fine.
    await premi('button:has-text("Salta")');
    uguale('Salta: la carta dopo', await passo(), ['Carta 2', '1 · Fronte']);
    await premi('button:has-text("Salta")');
    await pg.waitForSelector('#ftSessione', { state: 'detached' });
    uguale('dopo l\'ultima si chiude, e la fotocamera si spegne', [await accese(), await pg.evaluate(() => document.body.style.overflow), await elenco()], [0, '', [['Carta 2', '']]]);

    // Rifare una foto che c'è già: prima non riesce, poi sì.
    await pg.click('#foto .ft-filtro:has-text("Fatte")');
    await pg.click('#foto .ft-riga:has-text("Carta 1")');
    uguale('una carta con fronte e retro si apre sui difetti', await passo(), ['Carta 1', '+ Difetti']);
    await premi('.ft-passo:has-text("Fronte")');
    await scatta();
    guaste.add('foto_carte');
    archivio.dentro.length = archivio.tolti.length = 0;
    await premi('#ftVaBene');
    const detto = await avviso();
    for (let i = 0; i < 50 && !archivio.tolti.length; i++) await pg.waitForTimeout(50);
    uguale('foto rifatta ma non salvata: quella di prima resta, riga e file', [detto, salvate(1), archivio.tolti, await testo('#ftVaBene')],
      ['Foto non salvata: controlla la connessione.', [['fronte', null, 'vecchia'], ['retro', null, 'vecchia']], archivio.dentro.map(x => x.dove), 'Va bene']);
    guaste.clear();
    archivio.tolti.length = 0;
    await vaBene('2 · Retro');
    for (let i = 0; i < 50 && !archivio.tolti.length; i++) await pg.waitForTimeout(50);
    uguale('…riprovando prende il suo posto, e il file vecchio si toglie', [salvate(1), archivio.tolti], [[['fronte', null, 'nuova'], ['retro', null, 'vecchia']], [foto(1, 'fronte').storage_path]]);

    // Chiusa mentre la foto si sta preparando o la fotocamera accendendo.
    await pronta();
    await pg.evaluate(() => { document.getElementById('ftScatto').click(); fotoChiudiSessione(); });
    await pg.evaluate(() => { camera.ferma = true; camera.apri = null; fotoAvviaSessione(); fotoAvviaSessione(); });
    await pg.waitForFunction(() => camera.apri, null, { timeout: 5000 });
    uguale('due tocchi su «Inizia sessione»: una sola', await pg.locator('#ftSessione').count(), 1);
    await indietro();
    await pg.waitForSelector('#ftSessione', { state: 'detached' });
    await pg.evaluate(async () => { camera.ferma = false; camera.apri(); await new Promise(ok => setTimeout(ok, 0)); });
    await pg.waitForFunction(() => camera.tracce.every(t => t.readyState === 'ended'), null, { timeout: 5000 });
    uguale('chiusa con «indietro» mentre si accende: la fotocamera si spegne, la pagina resta', [await accese(), await pg.locator('#foto.active').count(), await pg.evaluate(() => document.body.classList.contains('phone-detail-open'))], [0, 1, true]);

    // Senza il permesso per la fotocamera resta la galleria.
    await pg.evaluate(() => { camera.rifiuta = true; });
    await pg.click('#foto .ft-filtro:has-text("Da fare")');
    await pg.click('#foto .ft-avvia');
    await attendi('#ftAiuto', 'Fotocamera non disponibile: usa Galleria');
    controlla('senza fotocamera non si scatta', await pg.locator('#ftScatto').isDisabled());
    await pg.setInputFiles('#ftSessione input[type=file]', { name: 'x.heic', mimeType: 'image/heic', buffer: Buffer.from('no') });
    controlla('una foto che non si legge: lo spiega', /formato che il sito non riesce a leggere/.test(await messaggio()));
    await pg.setInputFiles('#ftSessione input[type=file]', file());
    await pg.waitForSelector('#ftSessione .ft-revisione img');
    uguale('dalla galleria', await testo('#ftSessione .ft-ses-tit span'), 'Fronte · puoi rifarla');
    await pg.evaluate(() => { camera.rifiuta = false; });
    await vaBene('2 · Retro');
    await pronta();
    uguale('…e al passo dopo la fotocamera si riprova', [salvate(2), await accese()], [[['fronte', null, 'nuova']], 1]);
    await pg.keyboard.press('Escape');
    await pg.waitForSelector('#ftSessione', { state: 'detached' });
    uguale('finite tutte, anche sul telefono', await testo('#foto .ft-elenco'), 'Tutte le carte hanno almeno una foto. 🎉');
    uguale('telefono: nessun errore JavaScript', errori, []);
    await chiudiSito();
  }

  // ── Dal codice QR, e una lettura che non riesce all'inizio della sessione ──
  {
    const db = nuovo(), guaste = new Set(['foto_carte']);
    const { pg, errori, chiudi: chiudiSito, attendi, avviso, testo } = await apri(browser, db, TELEFONO, 'index.html?apri=foto', guaste);
    await attendi('#fotoContenuto', 'Non riesco a leggere le foto');
    uguale('dal codice QR si apre la pagina, e l\'indirizzo torna pulito', await pg.evaluate(() => [document.getElementById('foto').classList.contains('active'), location.search]), [true, '']);
    await pg.evaluate(() => { fotoAvviaSessione(); });
    uguale('sessione con le foto non lette: lo dice, e non fa rifotografare tutto', [await avviso(), await pg.locator('#ftSessione').count()], ['Non riesco a leggere le foto: controlla la connessione e riprova.', 0]);
    uguale('la tessera non inventa numeri', await pg.evaluate(() => CATALOGO_WIDGET.foto.preview()), { righe: ['—'], dati: null });
    guaste.clear();
    await pg.click('#fotoContenuto button:has-text("Riprova")');
    await attendi('#foto .ft-testa', '0/ 3');
    uguale('la tessera', await pg.evaluate(() => CATALOGO_WIDGET.foto.preview()), { righe: ['0 / 3 con foto'], dati: { fatte: 0, totale: 3, daFare: 3, prossime: [{ name: 'Carta 3', scambio: true }, { name: 'Carta 1', scambio: false }, { name: 'Carta 2', scambio: false }] } });
    uguale('QR: nessun errore JavaScript', errori, []);
    await chiudiSito();
  }

  await browser.close();
  chiudi();
})().catch(e => { console.error(e); process.exit(1); });

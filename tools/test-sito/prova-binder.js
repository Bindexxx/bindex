// La pagina Binders e i binder aperti da un link (punti 47 e 51 del controllo file per file, 1/1/2027).
//   - app: cercare e scegliere un binder non rilegge niente, le foto di tutti i binder si leggono in una volta e si
//     riusano finché il loro indirizzo vale, quello che si cambia dentro un binder si vede subito anche fuori;
//   - nome e foto «in revisione»: se la richiesta a un admin non parte lo si legge, e riparte;
//   - pagine pubbliche: la carta tutta riservata ha il lucchetto, dopo «Richiedi» la scelta si svuota anche nel libro;
//   - «Copiato!» torna com'era anche con due tocchi veloci.
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const { IO, carta, lancia, apriSito, tabella } = require('./lib/sito-finto');
const { controlla, uguale, chiudi } = require('./lib/verifica');

const PUNTO = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const CORS = { 'access-control-allow-origin': '*', 'access-control-expose-headers': '*' };
const LINK = '00000000-0000-4000-8000-0000000000bb';

(async () => {
  const browser = await lancia();

  // ── App
  const db = {
    // in «Scatola» arrivate all'incontrario rispetto al loro id
    carte: [carta(1, { nome: 'Pikachu' }), carta(2, { nome: 'Mew' }), carta(3, { nome: 'Gengar', location: 'Scatola' }),
      ...[4, 5, 6, 7, 8].map(i => carta(i, { location: 'Scatola', created_at: `2026-01-${20 - i}T10:00:00+00:00` }))],
    binders: [{ id: 'b1', tipo: 'extra', nome: 'Il mio binder' }, { id: 'b2', tipo: 'location', nome: 'Album', location_valore: 'Album' }, { id: 'b3', tipo: 'location', nome: 'Scatola', location_valore: 'Scatola' }]
      .map(b => ({ owner_id: IO.id, stato_pubblicazione: 'privato', layout: '3x3', nome_stato: 'approved', nome_proposto: null, colore: null, ...b })),
    binder_carte: [1, 3].map(i => ({ owner_id: IO.id, binder_id: 'b1', carta_id: carta(i).id })),
    user_media: ['b1', 'b2', 'b3'].map(b => ({ id: 'media ' + b, user_id: IO.id, binder_id: b, slot: 'binder_cover', source: 'upload', status: 'approved', storage_path: `${IO.id}/${b}/binder_cover` })),
    pending_requests: [],
    location: [{ owner_id: IO.id, tipo: 'carta', nome: 'Album' }, { owner_id: IO.id, tipo: 'carta', nome: 'Scatola' }],
  };
  const chiamate = [], guasti = {};      // guasti[«METODO tabella»] = errore che risponde il database
  const risposte = Object.fromEntries(Object.keys(db).map(t => [t, tabella(db, t)]));
  let firme = 0;
  Object.assign(risposte, {
    'user-media': (url, req) => { firme++; return req.postDataJSON().paths.map(path => ({ path, error: null, signedURL: `/object/sign/user-media/${path}?token=${firme}` })); },
    'default-assets': [{ name: 'uno.png' }, { name: 'due.png' }],
    binder_cover: { Key: 'k', Id: 'i' }, card_back: { Key: 'k', Id: 'i' }, foto: { Key: 'k', Id: 'i' },
  });
  const { pg, errori } = await apriSito(browser, 'index.html', { dentro: true, risposte, contesto: { viewport: { width: 1280, height: 860 } }, prepara: async (cx) => {
    await cx.route(u => u.hostname.endsWith('supabase.co'), (r) => {
      const req = r.request(), nome = new URL(req.url()).pathname.split('/').pop(), chiave = `${req.method()} ${nome}`;
      if (req.method() !== 'OPTIONS') chiamate.push(chiave);
      return guasti[chiave] ? r.fulfill({ status: 400, headers: CORS, contentType: 'application/json', body: JSON.stringify(guasti[chiave]) }) : r.fallback();
    });
    await cx.route(u => /^\/storage\/v1\/object\/(public|sign\/user-media)\//.test(u.pathname), r => r.fulfill({ contentType: 'image/png', headers: CORS, body: PUNTO }));
  } });
  await pg.waitForFunction(() => typeof carteReali !== 'undefined' && carteReali.length === 8, null, { timeout: 15000 });
  const testo = (s) => pg.evaluate((s) => (document.querySelector(s)?.textContent || '').replace(/\s+/g, ' ').trim(), s);
  const conta = (chiave) => chiamate.filter(c => c === chiave).length;
  const nomi = () => pg.evaluate(() => [...document.querySelectorAll('#bindersContenitoriGrid .bn-nome')].map(e => e.textContent));
  const torna = async () => { await pg.click('#binderDettaglioHeader .pg-indietro'); await pg.waitForSelector('#bindersContenitoriGrid .bn-tessera'); };
  const apri = async (id) => { await pg.evaluate((id) => apriBinderDettaglio(id), id); };
  const design = async () => { await pg.evaluate(() => { apriImpostazioniBinderAttivo(); _binderImpostazioniTab('design'); }); await pg.waitForFunction(() => !/Caricamento/.test(document.getElementById('binderCoverStato').textContent + document.getElementById('cardBackStato').textContent)); };

  await pg.evaluate(() => apriDettaglioWidget('binder', null));
  await pg.waitForSelector('.bn-tessera');
  uguale('le foto di tutti i binder: una lettura e una firma', [conta('GET user_media'), firme, await pg.evaluate(() => document.querySelectorAll('.bn-tessera .bn-foto').length)], [1, 1, 3]);

  let prima = chiamate.length;
  await pg.evaluate(() => bindersToggleRicerca());
  await pg.keyboard.type('scat', { delay: 15 });
  uguale('cercare un binder: si vede quello, senza rileggere niente', [await nomi(), chiamate.slice(prima)], [['Scatola'], []]);
  await pg.click('.bn-tessera');
  uguale('…e scegliendolo nemmeno', [await testo('.bn-anteprima h4'), chiamate.slice(prima)], ['Scatola', []]);
  await pg.evaluate(() => bindersToggleRicerca());
  uguale('chiusa la ricerca si rivedono tutti', (await nomi()).sort(), ['Album', 'Il mio binder', 'Scambio', 'Scatola', 'Wishlist']);

  // Testo cercato dentro un binder
  await pg.evaluate(() => { _binderModalita = 'elenco'; });
  const carteInVista = () => pg.evaluate(() => [...document.querySelectorAll('#binderElencoBody .bn-riga b')].map(e => e.textContent));
  await apri('b2');
  await pg.fill('#binderElencoCerca', 'mew');
  uguale('cercando in un binder resta una carta', await carteInVista(), ['Mew']);
  await torna(); await apri('b1');
  uguale('…e il binder aperto dopo non la cerca più', [await carteInVista(), await pg.inputValue('#binderElencoCerca')], [['Gengar', 'Pikachu'], '']);

  // Testata
  const testata = async () => [await testo('#binderDettaglioSotto'), await pg.evaluate(() => [!!document.querySelector('#binderDettaglioSotto .fa-globe'), document.getElementById('binderCondividiBtn').style.display])];
  uguale('testata del binder', await testata(), ['2 carte · 196,00 €', [false, 'none']]);
  await pg.evaluate((id) => rimuoviDalBinderExtra(id), carta(1).id);
  uguale('tolta una carta la testata la segue', await testata(), ['1 carta · 97,00 €', [false, 'none']]);
  const widget = () => pg.evaluate(async () => (await CATALOGO_WIDGET.binder.preview()).righe[0]);
  uguale('il widget prima della pubblicazione', await widget(), '5 binder');
  await pg.evaluate(() => apriImpostazioniBinderAttivo());
  await pg.click('#binderPubblicazioneWrap .bn-switch');
  await pg.waitForFunction(() => _bindersElenco.find(b => b.id === 'b1').stato_pubblicazione === 'pubblico');
  uguale('reso pubblico: mappamondo e «Condividi» compaiono subito', await testata(), ['1 carta · 97,00 € ·', [true, '']]);
  uguale('…e anche il widget lo conta', await widget(), '5 binder · 1 pubblico');
  await pg.evaluate(() => chiudiImpostazioniBinderAttivo());
  await torna();
  await pg.waitForFunction(() => document.querySelectorAll('.bn-tessera .bn-globo').length === 1);
  controlla('…e la sua tessera, tornando alla griglia', /1 carta/.test(await testo('.bn-tessera:has(.bn-globo)')));

  // Griglia scelta
  await pg.evaluate(() => { _binderModalita = 'immagini'; });
  const griglia = () => pg.evaluate(() => [_binderLayout, document.querySelector('.binder-layout-btn.active')?.dataset.layout]);
  await apri('b2');
  await pg.evaluate(() => cambiaLayoutBinder('2x2'));
  await torna(); await apri('b2');
  uguale('la griglia 2x2 resta anche riaprendo il binder', [await griglia(), db.binders[1].layout], [['2x2', '2x2'], '2x2']);
  guasti['PATCH binders'] = { code: '42501', message: 'no' };
  await pg.evaluate(() => cambiaLayoutBinder('4x4'));
  controlla('griglia non salvata: lo dice', /Griglia non salvata/.test(await testo('.avviso-bolla:last-child')), await testo('.avviso-bolla:last-child'));
  delete guasti['PATCH binders'];
  await torna(); await apri('b2');
  uguale('…e riaprendolo c\'è quella di prima', await griglia(), ['2x2', '2x2']);

  // Pagina riaperta con un binder aperto
  await pg.evaluate(() => chiudiDettaglioWidget());
  await pg.waitForFunction(() => !document.querySelector('.view-section.active'));
  await pg.evaluate(() => apriDettaglioWidget('binder', null));
  uguale('riaprendo Binders si riparte dalla griglia', await pg.evaluate(() => [_binderAttivo, !!document.querySelector('.bn-tessera').getClientRects().length, !!document.getElementById('binderDettaglioWrap').getClientRects().length]), [null, true, false]);

  // Dal dettaglio di una carta alla sua pagina del binder
  const pagina = () => pg.evaluate(() => [document.getElementById('binderPaginaLabel').textContent, [...document.querySelectorAll('#binderLibroWrap .binder-slot-filled')].map(e => e.dataset.arg)]);
  db.binders[2].layout = '2x2';
  await pg.evaluate(async (id) => { await apriWidgetBinders(); await vaiAllaCartaNelBinder(id); }, carta(3).id);
  uguale('«Vai al binder» apre la pagina dove sta la carta, e nel libro sono in ordine di arrivo', await pagina(), ['Pagina 2 di 2', [carta(4).id, carta(3).id]]);
  await pg.evaluate(() => apriWidgetBinders());

  // Indirizzi delle foto: si riusano, e dopo un'ora se ne chiedono di nuovi
  prima = firme;
  await pg.evaluate(() => apriWidgetBinders());
  uguale('riaprendo la pagina gli indirizzi si riusano', firme - prima, 0);
  const indirizzo = () => pg.evaluate(() => document.querySelector('.bn-tessera .bn-foto').src);
  const vecchio = await indirizzo();
  await pg.evaluate(() => { const ora = Date.now; Date.now = () => ora() + 51 * 60 * 1000; return apriWidgetBinders(); });
  controlla('…ma non quelli che stanno per scadere', firme - prima === 1 && await indirizzo() !== vecchio, [firme - prima, await indirizzo()]);

  // ── Copertina, sleeve e nome: la richiesta a un admin
  const carica = (slot, chiave = 'b64') => pg.evaluate(([slot, b64]) => caricaFotoBinder(slot, { files: [new File([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], 'a.png', { type: 'image/png' })], value: 'a' }), [slot, PUNTO.toString('base64')]);
  const richieste = (tipo) => db.pending_requests.filter(r => r.type === tipo).map(r => r.payload);
  const copertina = () => pg.evaluate(async () => _risolviCopertinaBinder(await authGetUserId(), { id: 'b2' }));
  await apri('b2'); await design();
  const copertinaPrima = await copertina();
  uguale('aperte le impostazioni: copertina approvata, nessuna sleeve', [await testo('#binderCoverStato'), (await testo('#cardBackStato')).slice(0, 30)], ['✅ Approvata', 'Nessuna sleeve caricata ancora']);
  guasti['POST pending_requests'] = { code: 'P0001', message: 'Hai già 50 richieste in attesa di un admin' };
  await carica('binder_cover');
  const nonPartita = '❌ Un admin non è stato ancora avvisato — Hai già 50 richieste in attesa di un admin Riprova';
  uguale('copertina caricata ma richiesta non partita: lo dice', [await testo('#binderCoverStato'), richieste('photo_upload')], [nonPartita, []]);
  delete guasti['POST pending_requests'];
  await pg.click('#binderCoverStato button');
  await pg.waitForFunction(() => /In revisione/.test(document.getElementById('binderCoverStato').textContent));
  uguale('…e con «Riprova» parte', richieste('photo_upload'), [{ media_id: 'media b2' }]);
  await pg.evaluate(() => chiudiImpostazioniBinderAttivo()); await design();
  uguale('riaprendo le impostazioni non ne parte un\'altra', richieste('photo_upload').length, 1);
  const copertinaNuova = await copertina();
  controlla('la copertina nuova ha un indirizzo nuovo, se no il browser mostra quella di prima', copertinaPrima && copertinaNuova && copertinaNuova !== copertinaPrima, [copertinaPrima, copertinaNuova]);
  uguale('…e nel libro c\'è già', await pg.evaluate(() => [_libro.copertinaUrl, document.querySelector('.libro-copertina img')?.src]), [copertinaNuova, copertinaNuova]);

  await pg.fill('#binderNomeInput', 'Leggendarie');
  guasti['POST pending_requests'] = { code: 'P0001', message: 'Hai già 50 richieste in attesa di un admin' };
  await pg.evaluate(() => proponiNomeBinderAttivo());
  uguale('nome proposto ma richiesta non partita: lo dice', await testo('#binderNomeStato'), nonPartita);
  delete guasti['POST pending_requests'];
  await pg.evaluate(() => chiudiImpostazioniBinderAttivo()); await design();
  await pg.waitForFunction(() => /in revisione/.test(document.getElementById('binderNomeStato').textContent));
  uguale('…e riaprendo le impostazioni riparte da sola', richieste('binder_nome'), [{ binder_id: 'b2', nome_proposto: 'Leggendarie' }]);

  // Sleeve: quella cambiata si vede subito dietro le carte
  const dietro = () => pg.evaluate(async (id) => { const c = carteReali.find(x => x.id === id); await renderRetroCartaOwner(c, 'b2'); const visibile = document.getElementById('cbdWrap').style.display === 'block'; return [visibile, visibile ? document.getElementById('cbdBgImg').src.split('/').slice(-2).join('/') : null, visibile ? document.getElementById('cbdField-price').style.left : null]; }, carta(2).id);
  uguale('senza sleeve c\'è il retro di sistema', await dietro(), [false, null, null]);
  await pg.evaluate(() => _binderSleeveApriEditor());
  await pg.evaluate(() => fotoBinderGalleria('card_back'));
  await pg.click('#cardBackGalleriaGrid img[title="due.png"]');
  await pg.waitForFunction(() => /predefinito/.test(document.getElementById('cardBackStato').textContent));
  uguale('scelta una sleeve dalla galleria si vede subito', await dietro(), [true, 'card_back/due.png', '66.44%']);
  await pg.evaluate(() => { _cardBackFieldState.price.left = 10; return salvaPosizioniSleeveBinderAttivo(); });
  uguale('…e anche le posizioni salvate', await dietro(), [true, 'card_back/due.png', '10%']);
  db.user_media = db.user_media.filter(m => m.slot !== 'card_back');
  guasti['GET user_media'] = { code: '500', message: 'giù' };
  await pg.evaluate(() => { _fotoBinder = null; });
  uguale('un errore di lettura non vale come «senza sleeve»', await dietro(), [false, null, null]);
  delete guasti['GET user_media'];
  db.user_media.push({ id: 'sl', user_id: IO.id, binder_id: 'b2', slot: 'card_back', source: 'default', status: 'approved', storage_path: 'card_back/uno.png', metadata: null });
  uguale('…la volta dopo si rilegge', await dietro(), [true, 'card_back/uno.png', '66.44%']);

  // Foto profilo
  db.user_media.push({ id: 'profilo', user_id: IO.id, binder_id: null, slot: 'profilo', source: 'upload', status: 'pending', storage_path: `${IO.id}/profilo/foto` });
  risposte.user_media = (url, req) => url.searchParams.get('slot') === 'eq.profilo' ? db.user_media.filter(m => m.slot === 'profilo') : tabella(db, 'user_media')(url, req);
  guasti['POST pending_requests'] = { code: 'P0001', message: 'Hai già 50 richieste in attesa di un admin' };
  await pg.evaluate(() => fotoProfiloRenderImpostazioni());
  controlla('foto profilo senza richiesta: lo dice', /non è stato ancora avvisato: Hai già 50/.test(await testo('#fotoProfiloBox')), await testo('#fotoProfiloBox'));
  delete guasti['POST pending_requests'];
  await pg.evaluate(() => fotoProfiloRenderImpostazioni());
  uguale('…e riaprendola riparte', [/In attesa di approvazione/.test(await testo('#fotoProfiloBox')), richieste('photo_upload').at(-1)], [true, { media_id: 'profilo' }]);

  // Ritaglio delle foto: rosso, verde e blu in tre strisce larghe 100
  uguale('ritaglio al centro e foto intera rimpicciolita', await pg.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 300; c.height = 100;
    const x = c.getContext('2d'); ['#f00', '#0f0', '#00f'].forEach((col, i) => { x.fillStyle = col; x.fillRect(i * 100, 0, 100, 100); });
    const file = await new Promise(ok => c.toBlob(ok, 'image/png'));
    const leggi = async (blob) => { const b = await createImageBitmap(blob), d = document.createElement('canvas'); d.width = b.width; d.height = b.height; const y = d.getContext('2d'); y.drawImage(b, 0, 0);
      return [blob.type, b.width, b.height, ...[4, b.width - 5].map(px => 'RGB'[[...y.getImageData(px, 5, 1, 1).data].slice(0, 3).findIndex(v => v > 150)])].join(' '); };
    return [await leggi(await fotoRitaglia(file, 50, 50, 'image/png')), await leggi(await fotoComprimi(file, 150)), await leggi(await fotoComprimi(c)),
      await fotoRitaglia(new Blob(['non è una foto'], { type: 'image/heic' }), 50, 50, 'image/png').then(() => 'riuscita', e => /HEIC/.test(e.message))];
  }), ['image/png 50 50 G G', 'image/jpeg 150 50 R B', 'image/jpeg 300 100 R B', true]);

  // «Copiato!»
  const dueTocchi = (pg, sel) => pg.evaluate(async (sel) => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { window.copiato = t; } } });
    const b = document.querySelector(sel), com = b.innerHTML;
    b.click(); await new Promise(ok => setTimeout(ok, 300)); const durante = b.textContent.trim();
    b.click(); await new Promise(ok => setTimeout(ok, 2200));
    return [durante, b.innerHTML === com];
  }, sel);
  uguale('app: «Copiato!» e poi com\'era, anche con due tocchi', await dueTocchi(pg, '#codiceChromeExtensions'), ['Copiato!', true]);
  uguale('app: nessun errore JavaScript', errori, []);

  // ── Pagine pubbliche
  const righe = [1, 2, 3].map(i => ({ id: carta(i).id, nome: 'Carta ' + i, codice: 'OBF ' + i, lingua: 'IT', condizione: 'NM', qty: i, riservato: i === 2 ? 2 : 0, prezzo: 10 * i, prezzo_obiettivo: null, url: null, immagine: null }));
  const info = { owner_id: IO.id, layout: '3x3', colore: null, nickname: 'Ada' };
  const pubbliche = [
    ['binder-pubblico.html?binder=' + LINK, { leggi_binder_pubblico_info: [{ ...info, nome: 'Scambio', tipo: 'scambio' }], leggi_binder_pubblico: righe, leggi_media_binder_pubblico: [], invia_richiesta_scambio: 'RQ', invia_richiesta_ospite: 'RQ-7F3K-9QXT' }],
    ['wishlist.html?u=' + IO.id + '&nome=Ada', { leggi_wishlist_condivisa: righe }],
    ['scaffali-pubblico.html?scaffale=' + LINK, { leggi_scaffale_pubblico_info: [{ ...info, nome: 'Scambio', tipo: 'scambio' }], leggi_scaffale_pubblico: righe }],
  ];
  await Promise.all(pubbliche.map(async ([indirizzo, risposte]) => {
    const pagina = indirizzo.split('?')[0];
    const { pg, errori } = await apriSito(browser, indirizzo, { dentro: true, risposte });
    pg.on('dialog', d => d.accept());
    await pg.waitForFunction(() => typeof carte !== 'undefined' && carte.length === 3);
    await pg.evaluate((id) => modificaQty(id, 1), righe[0].id);
    uguale(`${pagina}: «Copiato!» e poi com'era, anche con due tocchi`, await dueTocchi(pg, '#btnCopiaRiepilogo'), ['Copiato!', true]);
    controlla(`${pagina}: copia quello che è stato scelto`, /:\n\n1x Carta 1 \(OBF 1\) — 10,00 €\n\nTotale: 10,00 €$/.test(await pg.evaluate(() => window.copiato)), await pg.evaluate(() => window.copiato));
    if (pagina === 'binder-pubblico.html') {
      const libro = () => pg.evaluate(() => [...document.querySelectorAll('#binderLibroWrap .binder-slot-filled')].map(t => [t.classList.contains('binder-slot-riservato'), t.classList.contains('binder-slot-selected'), !!t.querySelector('.bx-slot-lucchetto'), !!t.querySelector('.bx-slot-btn')]));
      uguale('binder in scambio: la carta tutta riservata ha il lucchetto e non si sceglie', await libro(), [[false, true, false, true], [true, false, true, false], [false, false, false, true]]);
      const vuota = async () => [(await libro()).map(t => t[1]), await pg.evaluate(() => document.getElementById('btnRichiediScambio').disabled)];
      await pg.evaluate(() => { pubblicoSessioneUtente = async () => ({ id: 'io' }); return avviaRichiestaScambio(_ownerUserId); });
      uguale('dopo «Richiedi» la scelta si svuota anche nel libro', await vuota(), [[false, false, false], true]);
      await pg.evaluate((id) => { modificaQty(id, 1); apriSceltaRichiesta(_ownerUserId); _ospiteApriModulo(); }, righe[2].id);
      await pg.fill('#ogNome', 'Ada');
      await pg.click('.og-chip[data-tipo="persona"]');
      await pg.check('#ogConsenso');
      uguale('un ospite sceglie una carta', await vuota(), [[false, false, true], false]);
      await pg.click('#ogInvia');
      await pg.locator('.og-codice').waitFor();
      uguale('…e anche a lui, mandata la richiesta, si svuota', await vuota(), [[false, false, false], true]);
    }
    uguale(`${pagina}: nessun errore JavaScript`, errori, []);
  }));

  await browser.close();
  chiudi();
})().catch(e => { console.error(e); process.exit(1); });

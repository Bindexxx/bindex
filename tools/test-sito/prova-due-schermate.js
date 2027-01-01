// Due tocchi veloci su due cose diverse (31/12/2026): la risposta lenta della prima non finisce nella seconda.
//   - index.html: binder (carte, copertina, sleeve, foto caricata), scaffali, periodi di «Prezzi aggiornati», grafico del
//     prezzo, retro della carta. Mentre si aspetta non resta in vista quello che era aperto prima;
//   - binder-pubblico.html e wishlist.html: la carta si apre subito, e si aggiunge alla scelta quella che si vede.
// Il pannello admin (due utenti) è in prova-admin-script.js. Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const { IO, carta, lancia, apriSito, tabella } = require('./lib/sito-finto');
const { controlla, uguale, chiudi } = require('./lib/verifica');

const LINK = '00000000-0000-4000-8000-0000000000bb';
const PUNTO = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

// Le risposte fermate con ferma(nome) arrivano solo dopo lascia(nome): così si decide chi arriva per ultimo.
const fermate = {};
const ferma = (nome) => { let apri; const attesa = new Promise(ok => { apri = ok; }); fermate[nome] = { attesa, apri }; };
const lascia = async (nome, pg) => { fermate[nome].apri(); delete fermate[nome]; await pg.waitForTimeout(200); };
const lenta = (chi, dati) => async (url, req) => { const f = fermate[chi(url, req)]; if (f) await f.attesa; return typeof dati === 'function' ? dati(url, req) : dati; };
const filtro = (campo) => (url) => (url.searchParams.get(campo) || '').replace(/^eq\./, '');

(async () => {
  const browser = await lancia();
  const nomi = { 1: 'Pikachu', 2: 'Mew', 3: 'Gengar' };
  const db = {
    carte: [carta(1, { nome: nomi[1] }), carta(2, { nome: nomi[2] }), carta(3, { nome: nomi[3], location: 'Scatola' })],
    binders: [{ id: 'b1', tipo: 'extra', nome: 'Il mio binder' }, { id: 'b2', tipo: 'location', nome: 'Album', location_valore: 'Album' }].map(b => ({ owner_id: IO.id, stato_pubblicazione: 'privato', ...b })),
    binder_carte: [{ owner_id: IO.id, binder_id: 'b1', carta_id: carta(3).id }],
    user_media: ['binder_cover', 'card_back'].map(slot => ({ id: slot, user_id: IO.id, binder_id: 'b1', slot, source: 'default', status: 'approved', storage_path: slot + '/uno.png' })),
    scaffali: [{ id: 's1', tipo: 'vetrina', nome: 'Vetrina' }, { id: 's2', tipo: 'libero', nome: 'Armadio' }].map(s => ({ owner_id: IO.id, stato_pubblicazione: 'privato', ...s })),
    prodotti_sealed: [['p1', 'ETB'], ['p2', 'Box']].map(([id, nome]) => ({ id, nome, qty: 1, owner_id: IO.id, stato: 'collezione', prezzo: 10, created_at: new Date().toISOString() })),
    scaffale_prodotti: [['p1', 's1'], ['p2', 's2']].map(([prodotto_id, scaffale_id]) => ({ owner_id: IO.id, prodotto_id, scaffale_id, quantita_offerta: 0 })),
    location: [{ owner_id: IO.id, tipo: 'carta', nome: 'Album' }],
  };
  const risposte = Object.fromEntries(Object.keys(db).map(t => [t, tabella(db, t)]));
  const giorni = (url, req) => String(Math.round((Date.now() - new Date(req.postDataJSON().p_da)) / 86400000));
  Object.assign(risposte, {
    binder_carte: lenta(filtro('binder_id'), risposte.binder_carte),
    user_media: lenta((url, req) => req.method() === 'GET' && 'media ' + filtro('binder_id')(url), risposte.user_media),
    scaffale_prodotti: lenta(filtro('scaffale_id'), risposte.scaffale_prodotti),
    storico_prezzi: lenta((url) => 'storico ' + filtro('carta_id')(url), (url) => { const p = filtro('carta_id')(url) === carta(1).id ? 1 : 2; return [p, p, p].map(prezzo => ({ prezzo, registrato_il: new Date().toISOString() })); }),
    // Pikachu vale 99: 7 giorni fa ne valeva 90, 30 giorni fa 50
    leggi_variazioni_da: lenta((url, req) => giorni(url, req) + ' giorni', (url, req) => [{ tabella: 'carte', oggetto_id: carta(1).id, prezzo_base: { 7: 90, 30: 50 }[giorni(url, req)] ?? 99 }]),
    binder_cover: lenta(() => 'foto caricata', { Key: 'k', Id: 'i' }),
  });
  const { pg, errori } = await apriSito(browser, 'index.html', { dentro: true, risposte, prepara: async (cx) => {
    await cx.route('**/vendor/chart-js*', r => r.fulfill({ contentType: 'text/javascript', body: 'window.disegnati = []; window.Chart = class { constructor(e, c) { disegnati.push(c.data.datasets[0].data[0]); } destroy() {} };' }));
    await cx.route(u => u.pathname.startsWith('/storage/v1/object/public/'), r => r.fulfill({ contentType: 'image/png', body: PUNTO }));
  } });
  await pg.waitForFunction(() => typeof carteReali !== 'undefined' && carteReali.length === 3, null, { timeout: 15000 });
  const testo = (s) => pg.evaluate((s) => (document.querySelector(s)?.textContent || '').replace(/\s+/g, ' ').trim(), s);
  const vede = (s) => pg.evaluate((s) => [...document.querySelectorAll(s)].some(e => e.getClientRects().length > 0), s);
  const esegui = (codice) => pg.evaluate((c) => { window.eval(c); }, codice);   // senza aspettare: come due tocchi

  // ── Binder
  await pg.evaluate(() => { _binderModalita = 'elenco'; return apriDettaglioWidget('binder', null); });
  await pg.waitForSelector('.bn-tessera');
  await esegui('_binderModalita = "elenco"');
  const binder = async () => [await testo('#binderDettaglioTitolo'), await testo('#binderDettaglioSotto'), await pg.evaluate(() => [...document.querySelectorAll('#binderElencoBody .bn-riga b')].filter(e => e.getClientRects().length).map(e => e.textContent))];
  const ALBUM = ['Album', '2 carte · 197,00 €', ['Mew', 'Pikachu']];
  ferma('b1');
  await esegui("apriBinderDettaglio('b1'); apriBinderDettaglio('b2')");
  await pg.waitForSelector('#binderElencoBody .bn-riga');
  uguale('binder: si vede il secondo', await binder(), ALBUM);
  await lascia('b1', pg);
  uguale('…e resta quello quando arrivano le carte del primo', await binder(), ALBUM);
  ferma('b1');
  await esegui("apriBinderDettaglio('b1')");
  uguale('mentre si aspetta non restano le carte del binder di prima', await binder(), ['Il mio binder', 'Caricamento…', []]);
  await lascia('b1', pg);
  uguale('…poi arrivano le sue', await binder(), ['Il mio binder', '1 carta · 97,00 €', ['Gengar']]);

  // Copertina e sleeve si leggono aprendo le impostazioni del binder.
  const impostazioni = (id) => esegui(`apriBinderDettaglio('${id}'); apriImpostazioniBinderAttivo()`);
  const design = async () => [await testo('#binderCoverStato'), await testo('#cardBackStato'), await pg.evaluate(() => [!!_cardBackFieldState, document.getElementById('cardBackEditorWrap').style.display])];
  await impostazioni('b1');
  await pg.waitForFunction(() => /predefinito/.test(document.getElementById('cardBackStato').textContent));
  uguale('copertina e sleeve del primo binder', await design(), ['✅ Sfondo predefinito selezionato', '✅ Sfondo predefinito selezionato', [true, 'block']]);
  ferma('media b1');
  await impostazioni('b1');
  uguale('riaprendolo si azzerano: niente posizioni di un altro da salvare', await design(), ['Caricamento…', 'Caricamento…', [false, 'none']]);
  await impostazioni('b2');
  await pg.waitForFunction(() => /Nessuna sleeve/.test(document.getElementById('cardBackStato').textContent));
  await lascia('media b1', pg);
  controlla('la copertina e la sleeve del primo non arrivano nel secondo', (await design()).join().startsWith('Nessuna copertina caricata ancora per questo binder.,Nessuna sleeve caricata ancora'), await design());

  await pg.evaluate(() => apriBinderDettaglio('b1'));
  ferma('foto caricata');
  await pg.evaluate((b64) => {
    const f = new File([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], 'a.png', { type: 'image/png' });
    window.caricata = caricaFotoBinder('binder_cover', { files: [f], value: '' });
  }, PUNTO.toString('base64'));
  await pg.waitForTimeout(300);
  await esegui("apriBinderDettaglio('b2')");
  await lascia('foto caricata', pg);
  await pg.evaluate(() => window.caricata);
  uguale('una foto caricata resta del binder in cui è stata scelta', db.user_media.filter(m => m.slot === 'binder_cover').map(m => [m.binder_id, m.storage_path, m.status]), [['b1', `${IO.id}/b1/binder_cover`, 'pending']]);

  // ── Scaffali
  await pg.evaluate(() => apriDettaglioWidget('scaffali', null));
  await pg.waitForFunction(() => /ETB/.test(document.getElementById('scaffaleContenutoGrid').textContent));
  const scaffale = async () => [await testo('#scaffaleDettaglioTitolo'), /ETB/.test(await testo('#scaffaleContenutoGrid')), /Box/.test(await testo('#scaffaleContenutoGrid'))];
  ferma('s1');
  await esegui("apriScaffaleDettaglio('s1'); apriScaffaleDettaglio('s2')");
  await pg.waitForFunction(() => /Box/.test(document.getElementById('scaffaleContenutoGrid').textContent));
  await lascia('s1', pg);
  uguale('scaffali: resta il secondo', await scaffale(), ['Armadio', false, true]);
  ferma('s1');
  await esegui("apriScaffaleDettaglio('s1')");
  uguale('mentre si aspetta non restano i prodotti di prima', [await scaffale(), await testo('#scaffaleDettaglioSotto')], [['Vetrina', false, false], 'Caricamento…']);
  await lascia('s1', pg);
  uguale('…poi arrivano i suoi', await scaffale(), ['Vetrina', true, false]);

  // ── Prezzi aggiornati
  await pg.evaluate(() => apriDettaglioWidget('prezziagg', null));
  await pg.waitForSelector('#prezziaggContenuto .pa-tab');
  const periodo = async () => [await testo('#prezziaggContenuto .pa-tab.attivo'), (/\+\d+,\d+ €/.exec(await testo('#prezziaggContenuto .pa-riga')) || [])[0]];
  ferma('7 giorni'); ferma('30 giorni');
  await esegui("_pagImpostaPeriodo('7'); _pagImpostaPeriodo('30')");
  await lascia('30 giorni', pg);
  uguale('prezzi: 30 giorni', await periodo(), ['30 giorni', '+49,00 €']);
  await lascia('7 giorni', pg);
  uguale('…e restano i 30 giorni quando arrivano i 7', await periodo(), ['30 giorni', '+49,00 €']);
  await esegui("_pagImpostaPeriodo('7')");
  await pg.waitForTimeout(100);
  uguale('i 7 giorni hanno i loro dati', await periodo(), ['7 giorni', '+9,00 €']);

  // ── Grafico del prezzo (Pikachu costa sempre 1, Mew sempre 2)
  const grafico = async () => [await vede('#graficoModal'), await testo('#graficoPrezzoNome'), await testo('#graficoPrezzoContainer'), await pg.evaluate(() => (window.disegnati || []).splice(0))];
  const apriGrafico = (i) => esegui(`apriGraficoPrezzo('${carta(i).id}', 'carte', '${nomi[i]}')`);
  ferma('storico ' + carta(1).id);
  await apriGrafico(1); await apriGrafico(2);
  await pg.waitForFunction(() => window.disegnati && disegnati.length);
  await lascia('storico ' + carta(1).id, pg);
  uguale('grafico: resta quello della seconda carta', await grafico(), [true, 'Mew', '', [2]]);
  ferma('storico ' + carta(1).id);
  await apriGrafico(1);
  uguale('mentre si aspetta non resta il grafico di prima', [(await grafico())[2], await vede('#graficoPrezzoCanvas')], ['Caricamento…', false]);
  await esegui('chiudiGraficoPrezzo()');
  await lascia('storico ' + carta(1).id, pg);
  uguale('chiuso prima che arrivi: non si disegna', (await grafico())[3], []);

  // ── Retro della carta (le sleeve di tutti i binder si leggono insieme)
  const retro = async () => [await vede('#cbdWrap'), await testo('#flipCardStats b'), await testo('#cbdText-pokemon')];
  ferma('media not.is.null');
  await esegui(`_fotoBinder = null; apriFlipCardHome('${carta(3).id}', { binderId: 'b1' }); chiudiImmagineIngrandita(); apriFlipCardHome('${carta(1).id}', { binderId: 'b2' })`);
  await lascia('media not.is.null', pg);
  uguale('retro: la sleeve della prima carta non copre la seconda', await retro(), [false, 'Pikachu', '']);
  await esegui(`chiudiImmagineIngrandita(); apriFlipCardHome('${carta(3).id}', { binderId: 'b1' })`);
  await pg.waitForTimeout(100);
  uguale('…e la sua si vede', await retro(), [true, 'Gengar', 'Gengar']);
  uguale('nessun errore in index.html', errori, []);

  // ── Le pagine con un link: la prima volta la sleeve si aspetta, la carta no
  const carte = [1, 2].map(i => carta(i, { nome: nomi[i], qty: 2, prezzo_obiettivo: 9 }));
  const info = (tipo) => [{ nome: 'Prova', tipo, location_valore: null, layout: '2x2', colore: null, owner_id: IO.id, nickname: 'Uno' }];
  const sleeve = [{ slot: 'card_back', source: 'default', storage_path: 'card_back/uno.png', metadata: null }];
  for (const [pagina, dati] of [
    ['binder-pubblico.html?binder=' + LINK, { leggi_binder_pubblico: carte, leggi_binder_pubblico_info: info('scambio'), leggi_media_binder_pubblico: lenta(() => 'sleeve', sleeve) }],
    ['wishlist.html?u=' + IO.id, { leggi_binder_id_owner: LINK, leggi_wishlist_condivisa: carte, leggi_binder_pubblico_info: info('wishlist'), leggi_card_back_approvata: lenta(() => 'sleeve', sleeve) }],
  ]) {
    const nome = pagina.split('.')[0];
    const p = await apriSito(browser, pagina, { risposte: dati, prepara: (cx) => cx.route(u => u.pathname.startsWith('/storage/v1/object/public/'), r => r.fulfill({ contentType: 'image/png', body: PUNTO })) });
    await p.pg.waitForFunction(() => typeof carte !== 'undefined' && carte.length === 2, null, { timeout: 15000 });
    await p.pg.waitForTimeout(300);
    ferma('sleeve');
    await p.pg.evaluate((id) => { apriFlipCard(id); }, carte[0].id);
    const aperta = () => p.pg.evaluate(() => [document.getElementById('immagineModal').style.display, document.querySelector('#flipCardStats div').textContent, document.getElementById('cbdWrap').style.display, document.getElementById('cbdText-pokemon').textContent]);
    uguale(`${nome}: la carta si apre subito, senza aspettare la sleeve`, await aperta(), ['flex', 'Pikachu', 'none', '']);
    await p.pg.evaluate((id) => { chiudiImmagineIngrandita(); apriFlipCard(id); }, carte[1].id);
    await lascia('sleeve', p.pg);
    uguale('…la sleeve arriva con il nome della carta che si vede', await aperta(), ['flex', 'Mew', 'block', 'Mew']);
    await p.pg.evaluate(() => flipCardAggiungiAllaScelta());
    uguale('…e nella scelta va quella', await p.pg.evaluate(() => Object.entries(selezioni).filter(([, n]) => n > 0)), [[carte[1].id, 1]]);
    uguale(`nessun errore in ${nome}`, p.errori, []);
    await p.chiudi();
  }

  await browser.close();
  chiudi();
})().catch((e) => { console.error(e); process.exit(1); });

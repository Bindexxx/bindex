// Gli errori del sito arrivano da soli all'admin (sql/220, 31/12/2026): pagine vere in Chromium, Supabase finto
// (lib/sito-finto.js) che si segna gli avvisi ricevuti.
//   - usando il sito normalmente non parte niente, e nemmeno da una copia non pubblicata;
//   - un errore del codice, anche preso da un catch, arriva con il punto, la pagina e la versione del sito; mai chi era, né
//     codici dei link, id o email; lo stesso una volta sola, al massimo 5 per pagina aperta;
//   - rete assente, richieste annullate ed estensioni del browser non contano;
//   - dal database solo i guasti (tempo scaduto, funzione che manca), non i "no" previsti;
//   - un file che manca davvero si avvisa, e non quello che si rompe dopo; se era la rete, niente;
//   - vale anche nelle pagine pubbliche, nel pannello admin e nella ricerca carte dentro l'app;
//   - nell'app l'admin riceve una notifica per gli errori nuovi; per gli altri nessuna chiamata in più.
const { controlla, uguale, chiudi } = require('./lib/verifica');
const { IO, carta, lancia, apriSito } = require('./lib/sito-finto');

// Gli avvisi partono 2 secondi dopo l'errore: si aspetta con l'orologio della pagina, poi un giro di rete.
const attendi = (pg) => pg.evaluate(async () => { await new Promise((r) => setTimeout(r, 2200)); await fetch(SUPABASE_URL + '/rest/v1/rpc/fine', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).catch(() => {}); });
const carte = Array.from({ length: 6 }, (_, i) => carta(i));
const dati = {
  carte, bustine_stato: [{ giornaliera_disponibile: true, saldo_guadagnate: 0 }],
  missioni_valuta: { dati: {}, completate: [], traguardi: [], missioni: { oggi: [], settimana: [], mese: [] }, nuove_missioni: [], nuovi_traguardi: [] },
};
const ROTTO = `window.prove = {
  codice: () => setTimeout(function apriLaCarta() { const c = null; c.nome; }, 0),
  preso: () => { try { undefined.righe; } catch (e) { console.error('[finto] disegno:', e); } },
  promessa: () => { Promise.reject(new Error('Carta 11111111-2222-4333-8444-555555555555 di mario.rossi@example.com assente: http://prova.local/index.html?binder=segreto')); },
  diversi: () => { for (const c of 'abcdefgh') setTimeout(() => { throw new Error('guasto ' + c); }, 0); },
  altri: () => {
    Promise.reject(new TypeError('Failed to fetch'));
    Promise.reject(new DOMException('signal is aborted without reason', 'AbortError'));
    const evento = (message, filename, stack) => window.dispatchEvent(new ErrorEvent('error', { message, filename, lineno: 1, colno: 1, error: stack ? Object.assign(new Error(message), { stack }) : null }));
    evento('ResizeObserver loop completed with undelivered notifications.', location.origin + '/index.html');
    evento('Script error.', '');
    evento('boom', 'chrome-extension://abc/dentro.js', 'Error: boom\\n    at f (chrome-extension://abc/dentro.js:1:1)');
    console.error('una lettura non riuscita:', 'testo', { code: 'P0001' });
  },
};`;

(async () => {
  const browser = await lancia();
  // Apre una pagina e tiene il conto degli avvisi arrivati al database.
  async function apri(indirizzo, { risposte = {}, prepara, versione = 'abc123def456', ...opz } = {}) {
    const avvisi = [];
    const p = await apriSito(browser, indirizzo, {
      dentro: true, versione, ...opz,
      risposte: { ...dati, segnala_errore: (u, req) => { avvisi.push({ ...req.postDataJSON(), chi: req.headers().authorization }); return null; }, ...risposte },
      prepara: async (cx) => {
        await cx.route('**/prova-rotta.js', (r) => r.fulfill({ contentType: 'text/javascript', body: ROTTO }));
        if (prepara) await prepara(cx);
      },
    });
    if (indirizzo.startsWith('index')) await p.pg.waitForFunction(() => typeof carteReali !== 'undefined' && carteReali.length > 0 && !!document.querySelector('.widget-tile'), null, { timeout: 20000 }).catch(() => {});
    return { ...p, avvisi, rompi: async (...quali) => { await p.pg.addScriptTag({ url: '/prova-rotta.js' }); await p.pg.evaluate((q) => q.forEach((x) => window.prove[x]()), quali); await attendi(p.pg); } };
  }
  const messaggi = (p) => p.avvisi.map((a) => a.p_messaggio).sort();

  await Promise.all([
    (async () => {
      const p = await apri('index.html');
      const sezioni = await p.pg.evaluate(() => [...document.querySelectorAll('.view-section')].map((e) => e.id).filter((id) => id !== 'home'));
      for (const s of sezioni) { await p.pg.evaluate((s) => apriDettaglioWidget(s, null), s); await p.pg.waitForTimeout(120); }
      await p.pg.evaluate(() => { apriModificaCarta(carteReali[0].id); apriRicercaGlobale(); });
      await attendi(p.pg);
      uguale(`le ${sezioni.length} sezioni aperte una dopo l'altra: nessun avviso`, [p.avvisi, p.errori], [[], []]);
      await p.pg.evaluate(() => apriDettaglioWidget('set', null));
      await p.rompi('altri');
      uguale('rete, richieste annullate, estensioni del browser, letture non riuscite: nessun avviso', p.avvisi, []);
      await p.rompi('codice', 'codice', 'preso', 'promessa');
      uguale('errori del codice: uno per tipo, anche quello preso da un catch', messaggi(p), ["TypeError: Cannot read properties of null (reading 'nome')", "TypeError: Cannot read properties of undefined (reading 'righe')", 'Carta (id) di (email) assente: /index.html'].sort());
      const a = p.avvisi.find((x) => /nome/.test(x.p_messaggio)) || {};
      controlla('con il punto del codice, la pagina, il browser e la versione', /apriLaCarta \(\/prova-rotta\.js:\d+:\d+\)/.test(a.p_dove) && a.p_pagina === 'set' && /Chrome/.test(a.p_browser) && a.p_versione === 'abc123def456', a);
      controlla('senza dire chi era: la richiesta parte senza accesso', p.avvisi.every((x) => /^Bearer eyJ/.test(x.chi)) && !/segreto|mario|11111111-2222|io@test/.test(JSON.stringify(p.avvisi)), p.avvisi);
      await p.rompi('diversi');
      uguale('al massimo 5 per pagina aperta', p.avvisi.length, 5);
      await p.chiudi();
    })(),
    (async () => {
      const p = await apri('index.html', { versione: null });
      await p.rompi('codice');
      uguale('copia non pubblicata: non manda niente', p.avvisi, []);
      await p.chiudi();
    })(),
    (async () => {
      const risposta = { lenta: [500, '57014', 'canceling statement due to statement timeout'], manca: [404, 'PGRST202', 'Could not find the function public.manca in the schema cache'], avviso: [400, 'P0001', 'Hai raggiunto il limite'],
        doppio: [409, '23505', 'duplicate key value'], link: [400, '22P02', 'invalid input syntax for type uuid: "x"'], regola: [403, '42501', 'new row violates row-level security policy for table "carte"'], riscatta_codice: [404, 'PGRST202', 'Could not find the function'], scaduto: [401, 'PGRST303', 'JWT expired'] };
      const p = await apri('index.html', { prepara: (cx) => cx.route(/\/rpc\/(lenta|manca|avviso|doppio|link|regola|riscatta_codice|scaduto)/, (r) => {
        const [status, code, message] = risposta[r.request().url().split('/').pop()];
        return r.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' , 'access-control-allow-headers': '*' }, body: r.request().method() === 'OPTIONS' ? '' : JSON.stringify({ code, message }) });
      }) });
      const dato = await p.pg.evaluate(async (nomi) => Promise.all(nomi.map((n) => supabaseClient.rpc(n).then((x) => x.error && x.error.code))), Object.keys(risposta));
      await attendi(p.pg);
      uguale('chi ha fatto la domanda riceve la risposta di sempre', dato, Object.values(risposta).map((x) => x[1]));
      uguale('dal database solo i guasti', messaggi(p), ['Database, lenta: 57014 canceling statement due to statement timeout', 'Database, manca: PGRST202 Could not find the function public.manca in the schema cache']);
      await p.chiudi();
    })(),
    (async () => {
      const p = await apri('index.html', { prepara: (cx) => cx.route('**/ui/cards.ui.js*', (r) => r.fulfill({ status: 404, body: '' })) });
      await attendi(p.pg);
      uguale('un file che manca: un avviso solo, non quello che si rompe dopo', [messaggi(p), p.errori.length > 0], [['File mancante: /ui/cards.ui.js'], true]);
      await p.chiudi();
    })(),
    (async () => {
      const p = await apri('index.html', { prepara: (cx) => cx.route('**/ui/cards.ui.js*', (r) => (r.request().method() === 'HEAD' ? r.fallback() : r.abort())) });
      await attendi(p.pg);
      uguale('un file non arrivato per colpa della rete: nessun avviso', p.avvisi, []);
      await p.chiudi();
    })(),
    ...['binder-pubblico.html?binder=' + IO.id, 'scaffali-pubblico.html', 'wishlist.html', 'admin.html'].map(async (pagina) => {
      const nome = pagina.split('?')[0];
      const p = await apri(pagina, { dentro: false });
      await attendi(p.pg);
      const prima = [...p.avvisi];
      await p.rompi('codice');
      uguale(`${nome}: niente da sola, poi l'errore`, [prima, p.avvisi.map((a) => a.p_pagina)], [[], [nome]]);
      await p.chiudi();
    }),
    (async () => {
      const p = await apri('index.html');
      await p.pg.evaluate(() => { const f = document.createElement('iframe'); f.name = 'ricerca'; f.src = 'akinator/index.html'; document.body.appendChild(f); });
      const f = await (await p.pg.waitForSelector('iframe[name="ricerca"]', { state: 'attached' })).contentFrame();
      await f.waitForURL(/akinator/);
      await f.addScriptTag({ url: '/prova-rotta.js' });
      await f.evaluate(() => window.prove.codice());
      await attendi(p.pg);
      uguale('ricerca carte dentro l\'app: l\'errore arriva', p.avvisi.filter((a) => /nome/.test(a.p_messaggio)).map((a) => a.p_pagina), ['ricerca carte']);
      await p.chiudi();
    })(),
    // ── la notifica nell'app
    ...['admin', 'user'].map(async (role) => {
      let chiesti = 0, stato = { quanti: 2, ultimo: '2026-12-31T08:00:00+00:00' };
      const p = await apri('index.html', { risposte: { profiles: [{ id: IO.id, role, colore_principale: '#7b4dff', colore_secondario: '#5c5470' }], errori_sito_da_guardare: () => { chiesti++; return [stato]; } } });
      await p.pg.waitForFunction(() => _impostazioniEhAdmin !== null && !!document.querySelector('.csb-bar'));
      const giro = async () => { await p.pg.evaluate(async () => { _erroriSitoLettiIl = 0; await avvisaAdminErrori(); }); return p.pg.evaluate(() => CSBar.getNotifications().filter((n) => n.target === '#errori').map((n) => n.title)); };
      if (role === 'user') {
        uguale('chi non è admin: nessuna notifica e nessuna chiamata', [await giro(), chiesti], [[], 0]);
      } else {
        uguale('admin: una notifica con quanti sono', await giro(), ['2 errori nel sito']);
        uguale('…non si ripete per gli stessi errori', await giro(), ['2 errori nel sito']);
        stato = { quanti: 3, ultimo: '2026-12-31T09:00:00+00:00' };
        uguale('…con un errore nuovo si aggiorna, e ne resta una', await giro(), ['3 errori nel sito']);
        await p.pg.evaluate(() => CSBar.open());
        const [pannello] = await Promise.all([p.pg.waitForEvent('popup', { timeout: 15000 }).catch(() => null), p.pg.locator('.csb-notif-title', { hasText: '3 errori nel sito' }).click()]);
        controlla('…toccandola si apre il pannello alle Segnalazioni', !!pannello && /admin\.html#segnalazioni$/.test(pannello.url()), pannello && pannello.url());
      }
      await p.chiudi();
    }),
  ]);
  await browser.close();
  chiudi();
})().catch((e) => { console.error(e); process.exit(1); });

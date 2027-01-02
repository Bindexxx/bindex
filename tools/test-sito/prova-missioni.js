// Missioni e traguardi (31/12/2026): cosa è completato lo decide il database (missioni_valuta, sql/211 e 218).
//   - il catalogo del sito, i numeri delle estrazioni e le metriche sono gli stessi dell'ultimo script SQL che li porta
//     nel database: se cambi ui/missioni-catalogo.ui.js serve uno script nuovo (tools/catalogo-missioni.js);
//   - lo stesso giorno non escono due missioni che chiedono la stessa cosa, né una che ne chiede più di quante ne escono,
//     e le frasi chiamano i widget col nome che hanno;
//   - index.html vero in Chromium, Supabase finto: la pagina Missioni e il giro ogni 3 minuti fanno una chiamata sola,
//     le missioni uscite e fatte sono quelle che dice il database, i premi nuovi si annunciano una volta; toccando una
//     missione si apre il suo premio, anche nelle colonne del PC;
//   - il sito scrive solo eventi, senza data e senza match; la home cambiata si segna una volta al giorno.
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const fs = require('fs');
const path = require('path');
const { RADICE } = require('./lib/pagine');
const { controlla, uguale, chiudi } = require('./lib/verifica');
const { sito, scriviCatalogo, scriviEstrazioni, SEGNI } = require('../catalogo-missioni');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

// 1. sito e database hanno lo stesso catalogo
const s = sito();
const script = fs.readdirSync(path.join(RADICE, 'sql')).filter(f => /^\d+_.*\.sql$/.test(f) && !f.includes('ROLLBACK'))
  .sort((a, b) => parseInt(b, 10) - parseInt(a, 10)).map(f => ({ f, testo: fs.readFileSync(path.join(RADICE, 'sql', f), 'utf8') }));
const ultimoCon = (segno) => script.find(x => x.testo.includes(segno));
const conCatalogo = ultimoCon(SEGNI.catalogo[0]);
const conFunzione = ultimoCon('function public._missioni_valuta(');
const rimedio = `il catalogo del sito non è quello di ${conCatalogo.f}: fai uno script nuovo con tools/catalogo-missioni.js`;
controlla('il catalogo del sito è quello dell’ultimo script SQL', conCatalogo.testo.includes(scriviCatalogo(s)), rimedio);
controlla('le missioni che escono sono le stesse nel sito e nel database', conCatalogo.testo.includes(scriviEstrazioni(s)), rimedio);
uguale('quante ne escono al giorno e alla settimana', ['giornaliera', 'settimanale'].map(f => Number(new RegExp(`_missioni_pool\\(p_uid, '${f}', \\w+, (\\d+)\\)`).exec(conFunzione.testo)[1])),
  [s.motore.NUMERO_MISSIONI_GIORNO, s.motore.NUMERO_MISSIONI_SETTIMANA]);
const funzioni = conFunzione.testo.replace(conFunzione.testo.slice(conFunzione.testo.indexOf(SEGNI.catalogo[0]), conFunzione.testo.indexOf(SEGNI.catalogo[1])), '');
uguale('il database sa contare ogni metrica del catalogo', [...new Set([...s.missioni, ...s.traguardi].map(v => v.metrica))].filter(m => !funzioni.includes(`'${m}', `)), []);
uguale('settimane come nel database', ['2024-12-30', '2026-12-31', '2027-01-03', '2027-01-04'].map(g => s.motore.settimanaDi(g)), ['2025-W01', '2026-W53', '2026-W53', '2027-W01']);
const estratte = Array.from({ length: 40 }, (_, u) => Array.from({ length: 60 }, (_, g) => s.motore.missioniDelGiorno(`utente-${u}`, `giorno-${g}`))).flat();
uguale('ogni giorno missioni che chiedono cose diverse', [...new Set(estratte.map(e => new Set(e.map(m => m.metrica + m.valore)).size))], [s.motore.NUMERO_MISSIONI_GIORNO]);
uguale('nessuna chiede più missioni di quante ne escono', s.missioni.filter(m => m.finestra === 'giornaliera' && m.metrica === 'missioni_completate_periodo' && m.valore >= s.motore.NUMERO_MISSIONI_GIORNO).map(m => m.id), []);

// 2. il sito
const TIPI = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
const IO = { id: '00000000-0000-4000-8000-000000000001', email: 'io@test.local', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} };
const SESSIONE = { access_token: 'at', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'rt', user: IO };
const MIE = s.motore.missioniDelGiorno(IO.id, s.motore.giornoDiRoma()).map(m => m.id);
const DELLA_SETTIMANA = s.motore.missioniDellaSettimana(IO.id, s.motore.settimanaDi(s.motore.giornoDiRoma())).map(m => m.id);
const attesa = (ms) => new Promise(ok => setTimeout(ok, ms));
const finto = { chiamate: [], eventi: [], valutazioni: [], oggi: MIE, completate: [MIE[0]], ieri: [], nuove: [], traguardi: ['t_carte_1'], nuoviTraguardi: [], accessi: [], errore: false };

async function supabase(r) {
  const req = r.request(), url = new URL(req.url()), nome = url.pathname.split('/').pop();
  const json = (corpo, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: { ...CORS, 'content-range': '*/0' }, body: req.method() === 'HEAD' ? '' : JSON.stringify(corpo) });
  if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
  if (url.pathname === '/auth/v1/user') return json(IO);
  finto.chiamate.push(`${req.method()} ${nome}`);
  if (nome === 'activity_log' && req.method() === 'POST') { finto.eventi.push(req.postDataJSON()); return json(null, 201); }
  if (nome === 'activity_log' && url.searchParams.get('action') === 'eq.accesso') return json(finto.accessi.map(created_at => ({ created_at })));
  if (nome === 'missioni_valuta') {
    finto.valutazioni.push(req.postDataJSON());
    if (finto.errore) return json({ message: 'non riuscita' }, 500);
    const nuove = finto.nuove.splice(0), nuovi = finto.nuoviTraguardi.splice(0);
    finto.completate.push(...nuove); finto.traguardi.push(...nuovi);
    return json({ dati: { giorni_consecutivi: 4, carte_totali: 4, carte_aggiunte_periodo: 2 }, missioni: { oggi: finto.oggi, settimana: DELLA_SETTIMANA, mese: [] },
      completate: finto.completate, traguardi: finto.traguardi, nuove_missioni: nuove, nuovi_traguardi: nuovi });
  }
  if (nome === 'missioni_completate') return json([[finto.completate, 0], [finto.ieri, 1]].flatMap(([fatte, giorniFa]) => fatte.map(missione_id => ({ missione_id, periodo: s.motore.giornoDiRoma(giorniFa) }))));
  if (/vnd\.pgrst\.object/.test(req.headers().accept || '')) return json({ code: 'PGRST116', message: 'no rows' }, 406);
  return json(url.pathname.includes('/rpc/') ? null : []);
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  // In California quando a Roma è già domani: valgono i giorni di Roma
  const contesto = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 }, timezoneId: 'America/Los_Angeles' });
  await contesto.route('**/*', (r) => {
    const url = new URL(r.request().url());
    if (url.hostname.endsWith('supabase.co')) return supabase(r);
    if (url.hostname !== 'prova.local') return r.abort();
    const f = path.join(RADICE, decodeURIComponent(url.pathname));
    if (!f.startsWith(RADICE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.fulfill({ status: 404, body: '' });
    return r.fulfill({ contentType: TIPI[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  await contesto.routeWebSocket(/supabase\.co/, (ws) => ws.close());
  const pg = await contesto.newPage();
  const errori = [];
  pg.on('pageerror', (e) => errori.push(String(e.message || e).slice(0, 200)));
  await pg.addInitScript((sessione) => {
    localStorage.setItem('cardsyncMantieniAccesso', 'si');
    localStorage.setItem('cardsyncBenvenutoVisto', 'true');
    localStorage.setItem('sb-xpfibrzsffurdlypxnrw-auth-token', JSON.stringify(sessione));
  }, SESSIONE);
  await pg.goto('http://prova.local/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => typeof _layoutServerLetto !== 'undefined' && _layoutWidget && _layoutWidgetUserId, null, { timeout: 20000 });
  const quiete = async () => { let n; do { n = finto.chiamate.length; await attesa(500); } while (finto.chiamate.length !== n); };
  for (let i = 0; i < 40 && !finto.chiamate.some(c => /user_media/.test(c)); i++) await attesa(250);   // la foto del profilo arriva 1,5 secondi dopo l'ingresso
  await quiete();
  await pg.evaluate(() => { window._annunci = []; CSBar.avvisa = (tipo, extra) => { _annunci.push(`${tipo}: ${extra.text}`); }; });
  const titolo = (id) => [...s.missioni, ...s.traguardi].find(v => v.id === id).titolo;
  const annunci = () => pg.evaluate(() => _annunci.splice(0));
  const giro = async (cosa) => { finto.chiamate.length = 0; await pg.evaluate(cosa); await quiete(); return finto.chiamate.slice(); };

  // le frasi: i widget che conta il database, col titolo che hanno sulla home
  const contati = [...funzioni.matchAll(/'(\w+)', \(?count\([^)]*\) filter \(where (?:action = '\w+' and )?widget (?:= |in \()('\w+'(?:, '\w+')*)/g)].map(([, metrica, ids]) => [metrica, ids.replace(/'/g, '').split(', ')]);
  uguale('le frasi chiamano i widget col loro nome', await pg.evaluate((voci) => voci.flatMap(([metrica, ids]) => CATALOGO_MISSIONI.filter(m => m.metrica === metrica)
    .flatMap(m => ids.map(id => CATALOGO_WIDGET[id].titolo).filter(t => !m.descrizione.includes(t)).map(t => `${m.id}: ${t}`))), contati), []);
  controlla('…e sono controllate tutte quelle che ne nominano uno', contati.length >= 12, contati.map(c => c[0]));

  const tessera = () => pg.evaluate(async () => { const p = await CATALOGO_WIDGET.missioni.preview(); return [p.righe[0], p.dati.voci.map(v => v.titolo)]; });
  uguale('widget Missioni della home: le missioni di oggi a Roma', await tessera(), ['1 di 4 oggi', MIE.map(titolo)]);

  // il giro in sottofondo
  uguale('il giro ogni 3 minuti è una chiamata sola', await giro(() => _watcherMissioniGiro()), ['POST missioni_valuta']);
  const sullaHome = await pg.evaluate(() => {
    const tessere = document.querySelectorAll('#phoneWidgetPagine .widget-tile').length, assente = Object.keys(CATALOGO_WIDGET).find(id => !_layoutWidget.some(w => w.id === id));
    _layoutWidget.push({ ..._layoutWidget.find(w => w.visibile), instanceId: 'doppia' }, { id: assente, instanceId: 'nascosta', visibile: false });
    return tessere;
  });
  finto.oggi = s.missioni.filter(m => m.finestra === 'giornaliera' && !MIE.includes(m.id)).slice(0, 4).map(m => m.id);
  await giro(() => _watcherMissioniGiro());
  uguale('…con quanti widget diversi si vedono sulla home, e senza novità non dice niente', [finto.valutazioni, await annunci()], [[{ p_widget: sullaHome }, { p_widget: sullaHome }], []]);
  uguale('se il database ne ha estratte altre, il widget mostra quelle', await tessera(), ['0 di 4 oggi', finto.oggi.map(titolo)]);
  await pg.evaluate(() => { _layoutWidget.splice(-2); });
  finto.oggi = MIE;

  // la pagina
  finto.nuove = [MIE[2]]; finto.nuoviTraguardi = ['t_carte_2']; finto.ieri = ['m52_giornata_piena', 'm01_primo_accesso', 'm03_fai_scorta'];
  const chiamate = await giro(() => apriDettaglioWidget('missioni'));
  uguale('pagina Missioni: una valutazione, più "Completate di recente"', chiamate.filter(c => /missioni|traguardi|ricompens|activity_log|storico|carte|wishlist|match/.test(c) && c !== 'GET missioni_completate' && c !== 'POST activity_log'), ['POST missioni_valuta']);
  const pagina = await pg.evaluate(() => {
    const colonne = [...document.querySelectorAll('.msn-colonna')];
    const righe = (c) => [...c.querySelectorAll('.msn-riga')].map(r => [r.querySelector('.msn-riga-testo-riga1').firstChild.textContent, !!r.querySelector('.msn-check.fatta'), !!r.querySelector('.msn-nuova')]);
    return { conto: document.querySelector('.msn-ring-testo').textContent, oggi: righe(colonne[0]), settimana: righe(colonne[1]), serie: document.querySelector('.msn-card-streak-numero').textContent, prossimo: document.querySelector('.msn-card-nome').textContent };
  });
  uguale('fatte: solo quelle che dice il database, la nuova è segnata', [pagina.conto, pagina.oggi], ['2/4', MIE.map((id, i) => [titolo(id), i === 0 || i === 2, i === 2])]);
  uguale('missioni della settimana, serie e prossimo traguardo', [pagina.settimana.map(r => r.slice(0, 2)), pagina.serie, pagina.prossimo], [DELLA_SETTIMANA.map(id => [titolo(id), false]), '4 giorni di fila', titolo('t_streak_3')]);
  const premioDi = (id) => s.missioni.find(m => m.id === id).ricompensa.quantita;
  uguale('completate di recente: anche una missione che non esce più', await pg.evaluate(() => [...document.querySelectorAll('#msnRecenti .msn-recente')].map(r => [...r.children].map(x => x.textContent))),
    [['ieri', '3 su 4', `+${premioDi('m01_primo_accesso') + premioDi('m03_fai_scorta')} ✧`]]);
  const premi = () => pg.evaluate(() => [...document.querySelectorAll('#missioni .msn-riga')].filter(r => r.nextElementSibling.checkVisibility()).map(r => [!!r.closest('.msn-colonna'), r.getAttribute('aria-expanded'), r.nextElementSibling.textContent]));
  await pg.click('.msn-colonna .msn-riga');
  uguale('toccando una missione si apre il suo premio', await premi(), [[true, 'true', `Ricompensa: ${premioDi(MIE[0])} polvere`]]);
  await pg.click('.msn-colonna .msn-riga');
  uguale('…e ritoccandola si chiude', await premi(), []);
  uguale('i premi al plurale', await pg.evaluate(() => [1, 2].map(quantita => _ricompensaTestoBreve({ tipo: 'bustina', quantita }))), ['1 bustina', '2 bustine']);
  uguale('il premio nuovo si annuncia', await annunci(), [`missione-completata: ${titolo(MIE[2])}`, `traguardo-sbloccato: ${titolo('t_carte_2')}`]);

  finto.errore = true;
  await giro(() => renderPaginaMissioni());
  controlla('se il database non risponde la pagina lo dice', await pg.evaluate(() => /Errore nel caricamento/.test(document.getElementById('missioniListaOggi').textContent)));
  finto.errore = false;

  // gli eventi
  await giro(() => chiudiDettaglioWidget());
  finto.eventi.length = 0; finto.nuoviTraguardi = ['t_il_tuo_telefono'];
  const dopo = await giro(async () => { _salvaLayoutWidget(); await new Promise(ok => setTimeout(ok, 200)); _salvaLayoutWidget(); });
  uguale('home cambiata due volte: un evento e un controllo', [finto.eventi.map(e => e.action), dopo.filter(c => c === 'POST missioni_valuta').length, await annunci()], [['layout_modificato'], 1, [`traguardo-sbloccato: ${titolo('t_il_tuo_telefono')}`]]);
  await giro(() => aggiornaBadgeMatch());
  await giro(async () => { const io = await authGetUserId(); await missioniAperturaWidgetRegistra(io, 'match'); await missioniQrGeneratoRegistra(io); });
  uguale('gli eventi non hanno data e i match non li scrive il sito', [...new Set(finto.eventi.flatMap(e => Object.keys(e)))].sort().join() + ' ' + finto.eventi.some(e => e.action === 'match_trovato'), 'action,details,source,user_id false');

  // l'accesso del giorno: uno solo, e il giorno è quello di Roma anche qui che è ancora ieri
  let mezzanotte = Date.now();
  while (s.motore.giornoDiRoma() === new Date(mezzanotte - 60000).toLocaleDateString('sv', { timeZone: 'Europe/Rome' })) mezzanotte -= 60000;
  const accesso = async (...ultimo) => {
    finto.accessi = ultimo.map(ms => new Date(ms).toISOString()); finto.eventi.length = 0;
    await giro(async () => { await missioniAccessoRegistraOggi(await authGetUserId()); });
    return finto.eventi.map(e => e.action);
  };
  uguale('accesso: mai entrato, entrato ieri sera, già entrato oggi', [await accesso(), await accesso(mezzanotte - 60000), await accesso(mezzanotte)], [['accesso'], ['accesso'], []]);

  // da tre in su un avviso solo
  uguale('tre o più insieme: un avviso solo', await pg.evaluate(() => {
    const voci = (n) => Array.from({ length: n }, (_, i) => ({ id: 'x' + i, titolo: 'N. ' + (i + 1) }));
    _achievementNotificaSblocco = () => {};
    [[3, 0], [4, 0], [0, 3], [0, 5], [2, 0]].forEach(([m, t]) => _missioniNotificaCompletamenti(voci(m), voci(t)));
    return _annunci.splice(0).map(a => a.replace(/^.*?: /, ''));
  }), ['3 missioni completate: N. 1, N. 2 e un\'altra', '4 missioni completate: N. 1, N. 2 e altre 2', '3 traguardi sbloccati: N. 1, N. 2 e un altro', '5 traguardi sbloccati: N. 1, N. 2 e altri 3', 'N. 1', 'N. 2']);

  uguale('nessun errore JavaScript', errori, []);
  await browser.close();
  chiudi();
})().catch((e) => { console.error(e); process.exit(1); });

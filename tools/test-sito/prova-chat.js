// Chat (31/12/2026): index.html vero in Chromium, Supabase finto con conversazioni e messaggi in memoria.
//   - aprendo due persone di fila si resta con la seconda, anche se la prima risponde dopo; un messaggio
//     scritto mentre la chat si apre non va a quella di prima;
//   - chiusa prima della risposta: niente aggiornamenti in sottofondo e niente messaggi segnati letti;
//   - invio non riuscito: il testo torna nel campo col motivo; chiudendo, quello non inviato si ritrova;
//     una frase rapida non cancella quello che stavi scrivendo;
//   - più di 1.000 messaggi: si vedono gli ultimi, i precedenti a richiesta senza saltare di posto;
//   - si segnano letti solo se c'è qualcosa di nuovo; nell'elenco c'è l'ultimo messaggio di ognuna;
//   - il numero sulla home si legge in una volta, solo dalle mie conversazioni.
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const fs = require('fs');
const path = require('path');
const { RADICE } = require('./lib/pagine');
const { controlla, uguale, chiudi } = require('./lib/verifica');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const TIPI = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const IO = { id: 'u-io', email: 'io@test.local', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} };
const SESSIONE = { access_token: 'at', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'rt', user: IO };
const attesa = (ms) => new Promise(ok => setTimeout(ok, ms));
const quando = (minutiFa) => new Date(Date.now() - minutiFa * 60000).toISOString();

const finto = {
  ritardo: { 'u-anna': 900, 'u-bruno': 30, 'u-tanti': 0 }, invioRotto: false, invii: [], letture: [], nonLetti: [], segnati: [],
  conversazioni: [['c-anna', 'u-anna', 3], ['c-bruno', 'u-bruno', 2], ['c-tanti', 'u-tanti', 1]].map(([id, altro, g]) => ({ id, owner_a: altro, owner_b: IO.id, creato_il: quando(g * 1440) })),
  messaggi: [{ id: 'a1', conversazione_id: 'c-anna', mittente_id: 'u-anna', testo: 'ciao da Anna', creato_il: quando(3000), letto_il: null },
    { id: 'b1', conversazione_id: 'c-bruno', mittente_id: 'u-bruno', testo: 'ciao da Bruno', creato_il: quando(10), letto_il: null },
    ...Array.from({ length: 1200 }, (_, i) => ({ id: 't' + i, conversazione_id: 'c-tanti', mittente_id: i % 2 ? IO.id : 'u-tanti', testo: `messaggio ${i + 1}`, creato_il: quando(1300 - i), letto_il: quando(5) }))],
};

async function supabase(r) {
  const req = r.request(), url = new URL(req.url()), nome = url.pathname.split('/').pop(), q = url.searchParams;
  const json = (corpo, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: CORS, body: JSON.stringify(corpo) });
  if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: CORS });
  const corpo = req.postData() ? req.postDataJSON() : {};
  if (url.pathname === '/auth/v1/user') return json(IO);
  if (nome === 'ottieni_o_crea_conversazione') { await attesa(finto.ritardo[corpo.p_altro_id]); return json('c-' + corpo.p_altro_id.slice(2)); }
  if (nome === 'invia_messaggio') {
    finto.invii.push([corpo.p_conversazione_id, corpo.p_testo]);
    if (finto.invioRotto) { await attesa(finto.invioRotto); return json({ code: 'P0001', message: 'Troppo veloce' }, 400); }
    finto.messaggi.push({ id: 'n' + finto.invii.length, conversazione_id: corpo.p_conversazione_id, mittente_id: IO.id, testo: corpo.p_testo, creato_il: new Date().toISOString(), letto_il: null });
    return json('n');
  }
  if (nome === 'segna_letti_conversazione') {
    finto.segnati.push(corpo.p_conversazione_id);
    finto.messaggi.forEach(m => { if (m.conversazione_id === corpo.p_conversazione_id && m.mittente_id !== IO.id) m.letto_il ||= new Date().toISOString(); });
    return json(null);
  }
  if (nome === 'ottieni_nicknames') return json(corpo.p_owner_ids.map(id => ({ owner_id: id, nickname: id.slice(2) })));
  if (nome === 'conversazioni') {
    const ultimo = (c) => finto.messaggi.filter(m => m.conversazione_id === c.id).sort((a, b) => (a.creato_il < b.creato_il ? 1 : -1)).slice(0, Number(q.get('messaggi.limit')));
    return json(finto.conversazioni.map(c => (/messaggi\(/.test(q.get('select')) ? { ...c, messaggi: ultimo(c) } : c)));
  }
  if (nome === 'messaggi') {
    const conv = q.get('conversazione_id');
    if (!conv) {   // il numero sulla home: i non letti di tutte le mie conversazioni, con una lettura sola
      finto.nonLetti.push([q.get('select'), q.get('conversazioni.or'), q.get('mittente_id'), q.get('letto_il')]);
      return json(finto.messaggi.filter(m => m.mittente_id !== IO.id && !m.letto_il));
    }
    let righe = finto.messaggi.filter(m => (conv.startsWith('eq.') ? conv === 'eq.' + m.conversazione_id : conv.includes(m.conversazione_id)));
    if (q.get('mittente_id')) righe = righe.filter(m => m.mittente_id !== IO.id && !m.letto_il);
    if (q.get('creato_il')) righe = righe.filter(m => m.creato_il < q.get('creato_il').slice(3));
    const verso = /desc/.test(q.get('order') || '') ? -1 : 1;
    righe.sort((a, b) => (a.creato_il < b.creato_il ? -verso : verso));
    if (conv.startsWith('eq.')) finto.letture.push(conv.slice(3));
    return json(righe.slice(0, Math.min(1000, Number(q.get('limit')) || 1000))); // come il server vero: mai più di 1.000 righe
  }
  if (/vnd\.pgrst\.object/.test(req.headers().accept || '')) return json({ code: 'PGRST116', message: 'no rows' }, 406);
  return json(url.pathname.includes('/rpc/') ? null : []);
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  const contesto = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 412, height: 800 } });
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
  await pg.addInitScript((s) => {
    localStorage.setItem('cardsyncMantieniAccesso', 'si');
    localStorage.setItem('cardsyncBenvenutoVisto', 'true');
    localStorage.setItem('sb-xpfibrzsffurdlypxnrw-auth-token', JSON.stringify(s));
  }, SESSIONE);
  await pg.goto('http://prova.local/index.html', { waitUntil: 'load' });
  await pg.waitForFunction(() => typeof apriChat === 'function' && !document.getElementById('cardsyncPanel').offsetParent, null, { timeout: 10000 });
  await attesa(500);

  const stato = () => pg.evaluate(() => ({
    titolo: document.getElementById('chatTitolo').textContent,
    campo: document.getElementById('chatInput').value,
    avviso: getComputedStyle(document.getElementById('chatAvviso')).display === 'none' ? '' : document.getElementById('chatAvviso').textContent,
    testi: [...document.querySelectorAll('#chatMessaggi .chat-bubble')].map(b => b.querySelector('span:not(.chat-ora):not(.chat-spunta)').textContent),
  }));
  const scrivi = (testo) => pg.evaluate((t) => { document.getElementById('chatInput').value = t; return _chatInviaMessaggioClick(); }, testo);

  // 1. Anna risponde dopo Bruno
  await pg.evaluate(() => { apriChat('u-anna', 'Anna'); setTimeout(() => apriChat('u-bruno', 'Bruno'), 200); });
  await attesa(1300);
  const s1 = await stato();
  uguale('due aperture di fila: resta la seconda persona, coi suoi messaggi', [s1.titolo, s1.testi], ['Bruno', ['ciao da Bruno']]);
  await scrivi('ciao Bruno');
  uguale('il messaggio va a lei', finto.invii, [['c-bruno', 'ciao Bruno']]);
  uguale('e si vede', (await stato()).testi, ['ciao da Bruno', 'ciao Bruno']);

  // 2. scrivere mentre la chat si apre (Bruno era aperto)
  finto.invii.length = 0;
  const veloce = await pg.evaluate(async () => { apriChat('u-anna', 'Anna'); await new Promise(ok => setTimeout(ok, 200)); document.getElementById('chatInput').value = 'segreto per Anna'; await _chatInviaMessaggioClick(); });
  const s2 = await stato();
  uguale('scritto mentre si apre: non parte verso nessuno e resta nel campo', [finto.invii, s2.campo, /si sta ancora aprendo/.test(s2.avviso)], [[], 'segreto per Anna', true]);
  await attesa(1000);
  await pg.evaluate(() => _chatInviaMessaggioClick());
  uguale('aperta: ora parte verso Anna', finto.invii, [['c-anna', 'segreto per Anna']]);

  // 3. chiusa prima della risposta
  await pg.evaluate(() => chiudiChat());
  finto.messaggi.find(m => m.id === 'a1').letto_il = null;
  finto.segnati.length = finto.letture.length = 0;
  await pg.evaluate(() => { apriChat('u-anna', 'Anna'); setTimeout(chiudiChat, 200); });
  await attesa(1200);
  uguale('chiusa prima della risposta: niente letture, niente letti, aggiornamento spento', [finto.letture, finto.segnati, await pg.evaluate(() => _chatPollingHandle)], [[], [], null]);

  // 4. invio non riuscito
  await pg.evaluate(() => apriChat('u-bruno', 'Bruno'));
  finto.invioRotto = 1;
  await scrivi('un messaggio lungo scritto con cura');
  const s4 = await stato();
  uguale('invio fallito: il testo torna nel campo, col motivo', [s4.campo, s4.avviso], ['un messaggio lungo scritto con cura', 'Messaggio non inviato: Troppo veloce']);
  finto.invioRotto = 0;
  await pg.evaluate(() => _chatInviaFrase('Grazie mille!'));
  const s4b = await stato();
  uguale('frase rapida: parte e non tocca quello che stavi scrivendo', [s4b.testi.at(-1), s4b.campo], ['Grazie mille!', 'un messaggio lungo scritto con cura']);
  await pg.evaluate(async () => { chiudiChat(); await apriChat('u-tanti', 'Tanti'); });
  uguale('un\'altra persona: campo vuoto', (await stato()).campo, '');
  await pg.evaluate(async () => { chiudiChat(); await apriChat('u-bruno', 'Bruno'); });
  uguale('riaperta: il testo non inviato è ancora lì', (await stato()).campo, 'un messaggio lungo scritto con cura');
  finto.invioRotto = 400;
  await pg.evaluate(async () => { const invio = _chatInviaMessaggioClick(); chiudiChat(); await invio; await apriChat('u-bruno', 'Bruno'); });
  uguale('invio fallito a chat chiusa: riaprendo il testo c\'è', (await stato()).campo, 'un messaggio lungo scritto con cura');
  finto.invioRotto = 0;

  // 5. 1.200 messaggi
  finto.segnati.length = 0;
  await pg.evaluate(async () => { chiudiChat(); await apriChat('u-tanti', 'Tanti'); });
  const s5 = await stato();
  uguale('più di 1.000 messaggi: gli ultimi 100, fino al più recente', [s5.testi.length, s5.testi[0], s5.testi.at(-1)], [100, 'messaggio 1101', 'messaggio 1200']);
  uguale('niente di nuovo: non si segna letto niente', finto.segnati, []);
  const posto = await pg.evaluate(async () => {
    const box = document.getElementById('chatMessaggi');
    const primo = box.querySelector('.chat-bubble'), testo = primo.textContent, prima = (box.scrollTop = 0, primo.getBoundingClientRect().top);
    await _chatMostraPrecedenti(box.querySelector('.chat-precedenti'));
    const dopo = [...box.querySelectorAll('.chat-bubble')].find(b => b.textContent === testo).getBoundingClientRect().top;
    return Math.abs(dopo - prima);
  });
  const s5b = await stato();
  uguale('"Mostra i messaggi precedenti": altri 100', [s5b.testi.length, s5b.testi[0], s5b.testi.at(-1)], [200, 'messaggio 1001', 'messaggio 1200']);
  controlla('e quello che leggevi resta al suo posto', posto < 40, posto);
  finto.messaggi.push({ id: 'nuovo', conversazione_id: 'c-tanti', mittente_id: 'u-tanti', testo: 'appena arrivato', creato_il: new Date().toISOString(), letto_il: null });
  await pg.evaluate(() => _chatAggiorna());
  const s5c = await stato();
  uguale('un messaggio nuovo si aggiunge e i precedenti restano', [s5c.testi.length, s5c.testi[0], s5c.testi.at(-1), finto.segnati], [201, 'messaggio 1001', 'appena arrivato', ['c-tanti']]);
  if (process.env.SCATTI) { await pg.evaluate(() => { document.getElementById('chatMessaggi').scrollTop = 0; }); await pg.screenshot({ path: path.join(process.env.SCATTI, 'chat.png') }); }

  // 6. elenco
  await pg.evaluate(async () => { chiudiChat(); await renderPaginaChat(); });
  const elenco = await pg.evaluate(() => [...document.querySelectorAll('#chatInboxLista .pg-riga')].map(r => r.textContent.replace(/\s+/g, ' ').trim()));
  uguale('elenco: l\'ultimo messaggio di ognuna, la più recente in alto, e quanti da leggere', elenco.map(t => t.replace(/^\w /, '')), ['tanti appena arrivato', 'bruno Tu: Grazie mille!', 'anna 1 Tu: segreto per Anna']);
  // 7. il numero sulla home: una lettura sola, delle conversazioni a cui partecipo
  finto.messaggi.push({ id: 'z1', conversazione_id: 'c-bruno', mittente_id: 'u-bruno', testo: 'ci sei?', creato_il: new Date().toISOString(), letto_il: null });
  finto.nonLetti.length = 0;
  const home = await pg.evaluate(async () => { await _aggiornaBadgeChat(); return [_numChatNonLetti, _chatUltimeConversazioni.map(c => [c.label, c.ownerAltro, c.count])]; });
  uguale('home: quanti da leggere e di chi, il più recente per primo', home, [2, [['bruno', 'u-bruno', 1], ['anna', 'u-anna', 1]]]);
  uguale('home: i non letti con una lettura sola, solo delle mie conversazioni', finto.nonLetti, [['id,conversazione_id,mittente_id,creato_il,conversazioni!inner(id)', '(owner_a.eq.u-io,owner_b.eq.u-io)', 'neq.u-io', 'is.null']]);
  uguale('nessun errore JavaScript', errori, []);
  await browser.close();
  chiudi();
})().catch((e) => { console.log('CRASH', e.stack); process.exit(1); });

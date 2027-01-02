// Pannello admin (2/1/2027): admin.html vero in Chromium, con un database finto.
//   - Da approvare: di ogni foto si sa che cos'è; un id scritto male non rompe l'elenco; i giorni dei filtri sono quelli di
//     chi guarda; cambiando filtro in fretta vale l'ultimo; la foto profilo si approva senza copia pubblica, copertina e
//     retro con la copia di chi ha fatto la foto, e se la copia non riesce resta scritto;
//   - la password nuova ha almeno 6 lettere e resta sullo schermo finché non si chiude;
//   - Utenti: dopo un ban la scheda è aggiornata e quello che stavi scrivendo resta;
//   - Registro: frasi per ogni azione, l'esportazione le prende tutte col filtro scelto;
//   - Shop: cambiando categoria resta tutto quello che hai scritto, la scadenza non si sposta col cambio dell'ora;
//   - i messaggi si vedono anche sopra un pannello aperto; quello che non si legge lo dice.
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const fs = require('fs');
const { IO, lancia, apriSito, tabella } = require('./lib/sito-finto');
const { uguale, controlla, chiudi } = require('./lib/verifica');

const id = (n) => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`;
const IRE = id(1), FRA = id(2), BINDER = id(50);
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const ROMA = { viewport: { width: 1280, height: 860 }, locale: 'it-IT', timezoneId: 'Europe/Rome' };

function datiFinti() {
  const richiesta = (n, type, payload, altro) => ({ id: id(n), type, status: 'pending', user_id: IRE, payload, admin_note: null, reviewed_at: null, created_at: `2026-12-${40 - n}T10:00:00Z`, ...altro });
  const foto = (n, slot, altro) => ({ id: id(n), slot, storage_path: `${IRE}/${slot}.png`, user_id: IRE, binder_id: slot === 'profilo' ? null : BINDER, status: 'pending', source: 'upload', ...altro });
  const articolo = (n, nome, categoria, altro) => ({ id: id(n), chiave: 'a' + n, nome, categoria, descrizione: 'Com\'era', prezzo: 50, limite_utente: 1, regalabile: false, stato: 'in_vendita', fino_al: null, immagine_path: null, stile: {}, in_vendita_dal: null, ...altro });
  return {
    profiles: [{ id: IO.id, username: 'capo', role: 'admin' }, { id: IRE, username: 'ire', role: 'user' }, { id: FRA, username: 'fra', role: 'user', banned_until: '9999-12-31T23:59:59Z' }],
    pending_requests: [richiesta(10, 'photo_upload', { media_id: id(100) }), richiesta(11, 'photo_upload', { media_id: id(101) }), richiesta(12, 'photo_upload', { media_id: '"><img src=x onerror="window.colpito=1">' }),
      richiesta(13, 'binder_nome', { nome_proposto: 'Le <b>mie</b> V' }), richiesta(14, 'username_change', { nuovo_username: 'irene' }), richiesta(15, 'password_reset', {}),
      richiesta(16, 'photo_upload', { media_id: id(102) }, { status: 'approved', reviewed_at: '2026-12-30T10:00:00Z' })],
    user_media: [foto(100, 'profilo'), foto(101, 'binder_cover'), foto(102, 'card_back')],
    shop_articoli: [articolo(200, 'Cornice blu', 'cornici', { stato: 'a_tempo', fino_al: '2027-07-10T18:00:00Z' }), articolo(201, 'Bustina', 'bustine')],
    shop_acquisti: [], work_in_progress: [{ id: id(300), target_tipo: 'pagina', target_id: 'shop', messaggio: 'x', attivo: true, attivato_il: '2026-12-01T10:00:00Z' }],
    admin_audit_log: [{ id: id(400), admin_id: IO.id, target_user_id: IRE, action: 'request_approved', details: { type: 'scaffale_nome' }, created_at: '2026-12-31T10:00:00Z' },
      ...Array.from({ length: 230 }, (_, i) => ({ id: id(500 + i), admin_id: IO.id, target_user_id: FRA, action: i % 2 ? 'unban' : 'ban', details: i % 2 ? null : { until: '9999-12-31' }, created_at: '2026-11-01T10:00:00Z' }))],
  };
}

async function apri(browser, { db = datiFinti(), contesto = ROMA, guaste = new Set(), ...altro } = {}) {
  const archivio = [], filtri = [];          // [cosa, percorso] dello Storage; i filtri delle richieste lette
  const stato = { aspetta: null, copiaRotta: 'nessuna' };
  const righe = Object.fromEntries(Object.keys(db).map(t => [t, tabella(db, t)]));
  const risposte = {
    ...righe,
    pending_requests: async (url, req) => {
      if (req.method() === 'GET') {
        filtri.push(url.searchParams.getAll('created_at'));
        if (stato.aspetta) { const p = stato.aspetta; stato.aspetta = null; await p; }
      }
      return righe.pending_requests(url, req);
    },
    admin_audit_log: (url, req) => righe.admin_audit_log(url, req).slice(0, Number(url.searchParams.get('limit')) || Infinity),
    admin_contesto_richiesta: () => [{ prima: 'Nome vecchio', dopo: null }],
    admin_process_pending_request: (url, req) => {
      const { p_request_id, p_decisione, p_payload } = req.postDataJSON(), r = db.pending_requests.find(x => x.id === p_request_id);
      Object.assign(r, { status: p_decisione, admin_note: (p_payload || {}).nota || null });
      return null;
    },
    admin_ban_user: (url, req) => { const { p_target, p_until } = req.postDataJSON(); db.profiles.find(u => u.id === p_target).banned_until = p_until; return null; },
    admin_unban_user: (url, req) => { db.profiles.find(u => u.id === req.postDataJSON().p_target).banned_until = null; return null; },
    admin_soft_delete_user: (url, req) => { db.profiles.find(u => u.id === req.postDataJSON().p_target).deleted_at = '2027-01-01T10:00:00Z'; return null; },
    shop_admin_salva: (url, req) => { const { p } = req.postDataJSON(); Object.assign(db.shop_articoli.find(a => a.id === p.id), p, { limite_utente: p.limite_utente || null, fino_al: p.fino_al || null }); return p.id; },
  };
  const sito = await apriSito(browser, 'admin.html', { dentro: 'admin', risposte, guaste, contesto, ...altro,
    prepara: async (cx) => {
      await cx.clock.setFixedTime('2026-12-20T10:00:00Z');       // l'ora legale è lontana, il mese è a metà
      await cx.addInitScript(() => {
        window.copiati = [];
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { window.copiati.push(t); } } });
        Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
      });
      // come il database vero: un id che non è un id fa rifiutare tutta la lettura
      await cx.route(/\/rest\/v1\/user_media\?/, (r) => (/^in\.\(("?[\da-f-]{36}"?,?)*\)$/.test(new URL(r.request().url()).searchParams.get('id') || 'in.()') ? r.fallback()
        : r.fulfill({ status: 400, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"message":"invalid input syntax for type uuid"}' })));
      await cx.route(/\/storage\/v1\/object\//, (r) => {
        const req = r.request(), percorso = decodeURIComponent(new URL(req.url()).pathname).replace('/storage/v1/object/', '');
        const testate = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
        if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: testate });
        if (percorso.startsWith('sign/') && req.method() === 'POST') return r.fulfill({ status: 200, contentType: 'application/json', headers: testate, body: JSON.stringify({ signedURL: `/object/${percorso}?token=t` }) });
        if (req.method() === 'GET') { if (!percorso.startsWith('sign/')) archivio.push(['letto', percorso]); return r.fulfill({ status: 200, contentType: 'image/png', headers: testate, body: PNG }); }
        if (percorso.includes(stato.copiaRotta)) return r.fulfill({ status: 403, contentType: 'application/json', headers: testate, body: '{"statusCode":"403","error":"Unauthorized","message":"non permesso"}' });
        archivio.push(['copiato', percorso]);
        return r.fulfill({ status: 200, contentType: 'application/json', headers: testate, body: '{"Key":"k"}' });
      });
    } });
  const { pg } = sito;
  pg.setDefaultTimeout(8000);
  const testo = (s) => pg.evaluate((s) => (document.querySelector(s)?.textContent || '').replace(/\s+/g, ' ').trim(), s);
  const attendi = (s, frase) => pg.waitForFunction(([s, f]) => (document.querySelector(s)?.textContent || '').includes(f), [s, frase], { timeout: 6000 });
  return { ...sito, db, archivio, filtri, stato, guaste, testo, attendi,
    scheda: (nome) => pg.click(`.tab-btn[data-tab="${nome}"]`),
    dialogo: async () => { await pg.waitForSelector('#adm-dialog-bg', { state: 'visible' }); return [await testo('#adm-dialog-titolo'), await testo('#adm-dialog-testo')]; },
    premi: async (quale) => { await pg.click(`#adm-dialog-${quale}`); },
    dati: (funzione) => sito.chiamate.filter(([c]) => c === 'POST ' + funzione).map(([, d]) => d),
    scarica: async (selettore) => { const [f] = await Promise.all([pg.waitForEvent('download'), pg.click(selettore)]); return fs.readFileSync(await f.path(), 'utf8').replace('\uFEFF', '').split('\r\n'); } };
}

(async () => {
  const browser = await lancia();

  // ── Da approvare
  let p = await apri(browser);
  await p.attendi('#richieste-list', 'Foto profilo');
  const riga = (n) => `.rq-card[data-id="${id(n)}"]`;
  const nomi = () => p.pg.$$eval('#richieste-list .rq-card .name', l => l.map(x => x.firstChild.textContent.trim()));
  uguale('di ogni foto si sa che cos\'è, anche se è già stata approvata', await nomi(), ['Foto profilo', 'Copertina Binder', 'Foto', 'Nome Binder', 'Cambio username', 'Reset password', 'Retro carta']);
  uguale('un id scritto male non toglie le anteprime alle altre e non entra nella pagina', [await p.pg.locator('#richieste-list .rq-foto').count(), await p.pg.locator('#richieste-list img[src="x"]').count(), (await p.pg.innerHTML('#richieste-list')).includes('onerror')], [2, 0, false]);
  uguale('nome vecchio e nome nuovo', [await p.testo(riga(13) + ' .rq-pd'), await p.testo(riga(14) + ' .rq-pd')], ['Nome vecchio→Le <b>mie</b> V', 'ire→irene']);
  uguale('i nomi degli utenti si leggono una volta sola', p.chiamate.filter(([c]) => c === 'GET profiles').length, 2);      // l'altra è il ruolo di chi entra

  await p.pg.fill('#filtroDataDaRichieste', '2026-12-31');
  await p.pg.fill('#filtroDataARichieste', '2026-12-31');
  for (let i = 0; i < 200 && (p.filtri.at(-1) || []).length < 2; i++) await p.pg.waitForTimeout(25);
  uguale('il filtro per giorno va da mezzanotte a mezzanotte, in Italia', p.filtri.at(-1), ['gte.2026-12-30T23:00:00.000Z', 'lt.2026-12-31T23:00:00.000Z']);
  uguale('…anche d\'estate', await p.pg.evaluate(() => [inizioGiorno('2026-07-01'), inizioGiorno('2026-10-25', 1)]), ['2026-06-30T22:00:00.000Z', '2026-10-25T23:00:00.000Z']);
  for (const [quale, dal] of [['mese', '2026-12-01'], ['7g', '2026-12-14'], ['oggi', '2026-12-20']]) {
    await p.pg.click(`[data-clic="richiestePeriodo"][data-arg="${quale}"]`);
    uguale(`periodo «${quale}»`, [await p.pg.inputValue('#filtroDataDaRichieste'), await p.pg.inputValue('#filtroDataARichieste')], [dal, '2026-12-20']);
  }

  let arriva; p.stato.aspetta = new Promise(ok => { arriva = ok; });
  await p.pg.selectOption('#filtroTipoRichieste', 'binder_nome');
  await p.pg.selectOption('#filtroTipoRichieste', 'password_reset');
  await p.pg.waitForFunction(() => document.querySelectorAll('#richieste-list .rq-card').length === 1);
  arriva();
  await p.pg.waitForTimeout(150);
  uguale('due filtri uno dopo l\'altro: vale l\'ultimo, anche se il primo arriva dopo', await nomi(), ['Reset password']);
  await p.pg.click('[data-clic="richiesteSenzaFiltri"]');
  await p.pg.waitForFunction(() => document.querySelectorAll('#richieste-list .rq-card').length === 7);
  uguale('«Reset» toglie anche le date', p.filtri.at(-1), []);
  await p.pg.selectOption('#filtroUtenteRichieste', IRE);

  await p.pg.click(riga(10) + ' .btn-approve');
  uguale('foto profilo: la conferma dice che cos\'è', await p.dialogo(), ['Approvare la foto?', 'Verrà usata come foto profilo.']);
  await p.premi('ok');
  await p.attendi(riga(10) + ' .badge', 'approvata');
  uguale('…e si approva senza copia pubblica né errori', [p.dati('admin_process_pending_request'), p.archivio, await p.testo('#status-msg')], [[{ p_request_id: id(10), p_decisione: 'approved', p_payload: null }], [], 'Richiesta aggiornata.']);
  uguale('…e l\'utente scelto nel filtro resta', await p.pg.inputValue('#filtroUtenteRichieste'), IRE);

  p.stato.copiaRotta = '/binder/';
  await p.pg.click(riga(11) + ' .btn-approve');
  uguale('copertina: la conferma dice che cos\'è', (await p.dialogo())[1], 'Verrà usata come copertina del Binder.');
  await p.premi('ok');
  await p.attendi(riga(11) + ' .badge', 'approvata');
  controlla('la copia pubblica non riesce: resta scritto', /^Approvata, ma la copia pubblica non è riuscita \(non permesso\)/.test(await p.testo('#status-msg')), await p.testo('#status-msg'));
  p.db.user_media.forEach(m => { m.status = 'approved'; });
  const sincronizza = async (esito) => {
    p.archivio.length = 0;
    await p.pg.click('[data-clic="sincronizzaCopiePubbliche"]');
    await p.dialogo(); await p.premi('ok');
    await p.attendi('#status-msg', esito);
  };
  const copiate = () => p.archivio.filter(([c]) => c === 'copiato').map(([, x]) => x);
  await sincronizza('Copie riuscite: 1, non riuscite: 1');
  uguale('una copia che non riesce non ferma le altre', copiate(), [`immaginivisibili/carta/${IRE}/${BINDER}.png`]);
  p.stato.copiaRotta = 'nessuna';
  await sincronizza('Copie riuscite: 2.');
  uguale('le copie di copertine e retro, ognuna al suo posto', copiate(), [`immaginivisibili/binder/${IRE}/${BINDER}.png`, `immaginivisibili/carta/${IRE}/${BINDER}.png`]);

  await p.pg.click(riga(13) + ' .btn-reject');
  await p.dialogo();
  await p.pg.fill('#adm-dialog-nota', 'troppo lungo');
  await p.premi('ok');
  await p.attendi(riga(13) + ' .rq-nota', 'Non appropriata — troppo lungo');
  uguale('rifiutata col motivo', p.dati('admin_process_pending_request').at(-1), { p_request_id: id(13), p_decisione: 'rejected', p_payload: { nota: 'Non appropriata — troppo lungo' } });

  await p.pg.$eval(riga(15) + ' .btn-approve', b => { b.click(); b.click(); });
  uguale('reset password: si apre la password nuova', (await p.dialogo())[0], 'Nuova password per ire');
  const password = await p.testo('#adm-dialog-codice');
  uguale('…quella mandata al database, una volta sola', p.dati('admin_process_pending_request').filter(d => d.p_request_id === id(15)).map(d => d.p_payload), [{ new_password: password }]);
  await p.premi('ok');
  await p.pg.waitForFunction(() => copiati.length === 1);
  await p.pg.locator('#adm-dialog-bg').click({ position: { x: 5, y: 5 } });
  uguale('…e resta lì anche dopo averla copiata, o toccando fuori', [await p.pg.evaluate(() => copiati), await p.testo('#adm-dialog-codice'), await p.pg.locator('#adm-dialog-bg').isVisible()], [[`Bindex — la tua nuova password è: ${password}`], password, true]);
  await p.premi('annulla');
  uguale('tutte le password possibili hanno almeno 6 lettere', await p.pg.evaluate(() => [POKEMON_NAMES.length, POKEMON_NAMES.filter(n => n.length < 6)]), [67, []]);

  const csv = await p.scarica('[data-clic="esportaRichieste"]');
  uguale('esportazione: tipo, stato e nome chiesto leggibili', csv.slice(0, 1).concat(csv.filter(r => /Retro carta|Nome Binder/.test(r)).map(r => r.replace(/[\d/]+, [\d:]+/g, 'quando'))),
    ['Data richiesta;Tipo;Utente;Stato;Nuovo nome;Nota admin;Data revisione', 'quando;Nome Binder;ire;rifiutata;Le <b>mie</b> V;Non appropriata — troppo lungo;', 'quando;Retro carta;ire;approvata;;;quando']);
  await p.pg.click('[data-clic="archiviaRichieste"]');
  await p.dialogo();
  uguale('nella conferma dopo non c\'è più la password', [await p.testo('#adm-dialog-codice'), await p.testo('#adm-dialog-annulla')], ['', 'Annulla']);
  await p.premi('ok');
  await p.attendi('#status-msg', 'Richieste archiviate: 5.');
  uguale('si archiviano solo quelle già gestite', p.db.pending_requests.filter(r => !r.deleted_at).map(r => r.id), [id(12), id(14)]);

  // ── Utenti
  await p.scheda('utenti');
  await p.pg.click(`#utenti-list [data-clic="apriUtente"][data-arg="${IRE}"]`);
  const azioni = () => p.pg.evaluate(() => [document.querySelector('#modal-stato').textContent.trim(), ...['unban', 'restore', 'soft-delete'].map(a => { const b = document.querySelector(`[data-act="${a}"]`); return b.checkVisibility() && !b.disabled; })]);
  uguale('utente attivo', await azioni(), ['attivo user', false, false, true]);
  await p.pg.fill('#anag-telefono', '333 1234567');
  await p.pg.click('[data-act="ban-perma"]');
  await p.dialogo(); await p.premi('ok');
  await p.attendi('#modal-stato', 'ban per sempre');
  uguale('dopo il ban la scheda è aggiornata, e quello che stavi scrivendo resta', [await azioni(), await p.pg.inputValue('#anag-telefono')], [['ban per sempre user', true, false, true], '333 1234567']);
  await p.pg.click('[data-act="unban"]');
  await p.attendi('#modal-stato', 'attivo');
  await p.pg.click('[data-act="soft-delete"]');
  await p.dialogo(); await p.premi('ok');
  await p.attendi('#modal-stato', 'eliminato');
  uguale('eliminato: si può ripristinare', await azioni(), ['eliminato user', false, true, false]);
  await p.pg.fill('#ban-giorni', '0');
  await p.pg.click('[data-act="ban-temp"]');
  uguale('«Altro (giorni)» vuole un numero', [await p.testo('#status-msg'), p.dati('admin_ban_user').length], ['Inserisci un numero di giorni valido.', 1]);
  await p.pg.fill('#ban-giorni', '3');
  await p.pg.click('[data-act="ban-temp"]');
  uguale('…e li ripete nella conferma', (await p.dialogo())[1], '"ire" sarà bannato per 3 giorni.');
  await p.premi('annulla');
  const doppio = () => p.pg.evaluate(() => { const b = document.querySelector('[data-act="reset-pw"]'); b.click(); b.click(); });
  await doppio();
  await p.dialogo();
  uguale('due tocchi: una password sola', [p.dati('admin_reset_password').length, await p.testo('#adm-dialog-codice')], [1, p.dati('admin_reset_password')[0].p_new_password]);
  await p.premi('annulla');
  await p.pg.click('#modal-close');

  // ── Registro
  await p.scheda('logadmin');
  uguale('le richieste approvate hanno la loro frase', await p.testo('#logadmin-list .name'), 'capo ha approvato «Nome Scaffale» di ire');
  controlla('se le azioni sono di più, lo dice', /ultime 200 azioni/.test(await p.testo('#logadmin-list')));
  uguale('i filtri in italiano', await p.pg.$$eval('#logadmin-filtro option', l => l.map(o => o.textContent)), ['Tutte le azioni', 'Ban', 'Ban tolto', 'Richiesta approvata']);
  const tutte = await p.scarica('[data-clic="esportaLogAdmin"]');
  await p.pg.selectOption('#logadmin-filtro', 'ban');
  const ban = await p.scarica('[data-clic="esportaLogAdmin"]');
  uguale('l\'esportazione le prende tutte, o solo quelle del filtro', [tutte.length, ban.length, ban[1].replace(/^[^;]+/, 'quando')], [232, 116, 'quando;capo ha bannato fra per sempre;ban;"{""until"":""9999-12-31""}"']);

  // ── Shop
  await p.scheda('shop');
  await p.pg.click(`.ash-tessera[data-arg="${id(200)}"]`);
  uguale('la scadenza è quella vera, anche dopo il cambio dell\'ora', await p.pg.inputValue('#ash-fino'), '2027-07-10T20:00');
  await p.pg.fill('#ash-nome', 'Nome nuovo'); await p.pg.fill('#ash-prezzo', '77'); await p.pg.fill('#ash-desc', 'Descrizione nuova'); await p.pg.fill('#ash-stile', '{"cornice":');
  await p.pg.selectOption('#ash-cat', 'bustine');
  const campi = () => p.pg.evaluate(() => ['ash-nome', 'ash-cat', 'ash-prezzo', 'ash-desc', 'ash-stile', 'ash-fino'].map(x => document.getElementById(x).value));
  uguale('cambiando categoria resta tutto quello che hai scritto', await campi(), ['Nome nuovo', 'bustine', '77', 'Descrizione nuova', '{"cornice":', '2027-07-10T20:00']);
  await p.pg.fill('#ash-prezzo', '78');
  await p.pg.click('[data-clic="admShopStato"][data-arg="bozza"]');
  await p.pg.click('[data-clic="admShopStato"][data-arg="a_tempo"]');
  uguale('…e cambiando lo stato', await campi(), ['Nome nuovo', 'bustine', '78', 'Descrizione nuova', '{"cornice":', '2027-07-10T20:00']);
  await p.pg.click('#ash-salva');
  uguale('parametri sbagliati: lo dice e restano da correggere', [await p.testo('#status-msg'), await p.pg.inputValue('#ash-stile'), p.dati('shop_admin_salva').length], ['Parametri effetto non validi (JSON).', '{"cornice":', 0]);
  await p.pg.fill('#ash-stile', '{"cornice":"oro"}');
  await p.pg.check('#ash-regalo', { force: true });
  await p.pg.click('#ash-salva');
  await p.attendi('#status-msg', 'Articolo salvato.');
  const { p: salvato } = p.dati('shop_admin_salva')[0];
  uguale('corretti, si salva al primo tocco', [salvato.nome, salvato.prezzo, salvato.stile, salvato.regalabile, salvato.fino_al], ['Nome nuovo', 78, { cornice: 'oro' }, true, '2027-07-10T18:00:00.000Z']);
  await p.pg.waitForFunction(() => document.querySelector('.ash-p-testa h2')?.textContent === 'Nome nuovo');
  await p.pg.selectOption('#ash-cat', 'cornici');
  uguale('una cornice non si regala', await p.pg.evaluate(() => { const r = document.getElementById('ash-regalo'); return [r.checked, r.disabled]; }), [false, true]);
  await p.pg.fill('#ash-nome', 'Nome finale');
  await p.pg.evaluate(() => { document.getElementById('ash-salva').click(); admShopChiudi(); });
  await p.attendi('#shop-admin-lista', 'Nome finale');
  await p.pg.waitForTimeout(50);
  uguale('chiuso mentre salva: non si riapre', await p.pg.locator('#shop-admin-pannello').isVisible(), false);

  // ── Lavori in corso
  await p.scheda('wip');
  p.guaste.add('work_in_progress');
  await p.pg.click('#wip-list .adm-switch');
  await p.attendi('#status-msg', 'Errore: giù');
  uguale('se non si spegne, l\'interruttore torna acceso', await p.pg.isChecked('#wip-list input'), true);
  uguale('PC: nessun errore JavaScript', p.errori, []);
  await p.chiudi();

  // ── Quello che non si legge
  p = await apri(browser, { guaste: new Set(['pending_requests', 'shop_acquisti', 'catalogo_giri', 'errori_sito', 'activity_log']) });
  await p.attendi('#richieste-list', 'Errore: giù');
  await p.attendi('#shop-admin-lista', 'Errore: giù');
  await p.attendi('#catalogo-giri', 'Errore: giù');
  await p.attendi('#catalogo-da-confermare', 'Nessun set nuovo');
  await p.attendi('#status-msg', 'Gli errori del sito non si leggono: giù');
  await p.scheda('utenti');
  await p.pg.click(`#utenti-list [data-clic="apriUtente"][data-arg="${IRE}"]`);
  await p.attendi('#modal-activity-log', 'Errore: giù');
  controlla('richieste, vendite, giri, errori e attività non letti: lo dice, senza zeri inventati', true);
  await p.chiudi();

  p = await apri(browser, { guaste: new Set(['profiles']) });
  await p.pg.waitForSelector('#denied-screen', { state: 'visible' });
  uguale('account non letto: non dice che non sei admin', [await p.testo('#denied-screen h1'), /controlla la connessione/.test(await p.testo('#denied-screen p'))], ['⛔ Accesso non riuscito', true]);
  await p.chiudi();

  // ── Telefono
  p = await apri(browser, { contesto: { ...ROMA, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } });
  await p.attendi('#shop-admin-lista', 'Cornice blu');
  await p.scheda('shop');
  await p.pg.tap(`.ash-tessera[data-arg="${id(200)}"]`);
  await p.pg.fill('#ash-nome', '');
  await p.pg.tap('#ash-salva');
  const sopra = await p.pg.evaluate(() => { const r = document.getElementById('status-msg').getBoundingClientRect(); return [document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2).id, r.left >= 0 && r.right <= innerWidth]; });
  uguale('telefono: il messaggio si vede sopra il pannello aperto', [await p.testo('#status-msg'), ...sopra], ['Manca il nome.', 'status-msg', true]);
  uguale('telefono: nessun errore JavaScript', p.errori, []);
  await p.chiudi();

  await browser.close();
  chiudi();
})().catch((e) => { console.log('FALLITO  finita male: ' + (e.message || e)); process.exit(1); });

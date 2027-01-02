// Barra in alto e tendina delle notifiche (statusbar.js, 1/1/2027): index.html e una pagina pubblica veri in Chromium.
//   - dice «connesso» da subito, «assente» senza rete (e non torna «connesso» da sola), e al ritorno rilegge tutto;
//   - le notifiche sono di un account solo; quelle salvate prima, di tutto il browser, passano al primo che entra;
//   - di quelle dei giorni scorsi si vede anche il giorno; le nuove hanno il pallino finché non si riapre la tendina;
//   - si tira giù e su dalla pallina, che resta appesa al suo fondo; una notifica trascinata a sinistra si elimina;
//   - il banner arriva in alto o in basso e si toglie verso il bordo da cui è arrivato;
//   - scorciatoie, suono e vibrazione; Esc chiude, Tab resta dentro; un messaggio apre la chat di chi l'ha scritto;
//   - entrando dal modulo partono anche persone collegate e polvere, e si vede la propria foto;
//   - nelle pagine che si aprono con un link non ci sono comandi, e non si salva niente.
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const { controlla, uguale, chiudi } = require('./lib/verifica');
const { IO, apriSito, carta, lancia } = require('./lib/sito-finto');

const GIORNO = 86400000, due = (n) => String(n).padStart(2, '0');
const [OGGI, IERI, GIORNI_FA] = [0, 1, 5].map(n => new Date(Date.now() - n * GIORNO));
const ora = (d) => `${due(d.getHours())}:${due(d.getMinutes())}`;
const salvata = (id, date, altro = {}) => ({ id, title: 'Nuovo Match', text: 'Carta di Bea', icon: '⇄', target: '#match', group: null, groupLabel: null, count: 1, priority: 'normal', read: true, date: date.toISOString(), ...altro });
const CHIAVE = 'csbar.v1.' + IO.id;
const MISSIONE = { title: 'Missione completata', text: 'Apri 3 widget', icon: '✦', target: '#missioni' };

(async () => {
  const browser = await lancia();
  const inPosizione = (pg, che) => pg.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, sopra: r.top, sotto: r.bottom }; }, che);
  const pallina = (pg) => pg.evaluate(() => document.querySelector('.csb-ball').dataset.state);
  const aperta = (pg) => pg.evaluate(() => document.querySelector('.csb-backdrop').classList.contains('is-active') && document.querySelector('.csb-shade').getAttribute('aria-hidden') === 'false');
  // aspetta che un pezzo della barra abbia finito di muoversi
  const fermo = (pg, che) => pg.evaluate((s) => new Promise(ok => {
    const e = document.querySelector(s); let prima = '', uguali = 0;
    (function giro() { const r = e.getBoundingClientRect(), ora = `${r.x} ${r.y}`; uguali = ora === prima ? uguali + 1 : 0; prima = ora; if (uguali > 4) ok(); else requestAnimationFrame(giro); })();
  }), che);
  // trascina da un punto: passi = [[dx, dy], …]; lento = si ferma prima di lasciare
  const trascina = async (pg, da, passi, lento) => {
    await pg.mouse.move(da.x, da.y);
    await pg.mouse.down();
    for (const [dx, dy] of passi) await pg.mouse.move(da.x + dx, da.y + dy, { steps: 4 });
    if (lento) await pg.waitForTimeout(160);
    await pg.mouse.up();
  };
  // un colpo verso il basso con l'ora di ogni movimento decisa qui, perché chi fa la prova può essere lento:
  // passi = [[pixel, millisecondi], …] dall'inizio, alzato = quando si lascia
  const colpo = (pg, da, passi, alzato) => pg.evaluate(([da, passi, alzato]) => {
    const manda = (tipo, dove, dy, ms) => dove.dispatchEvent(Object.defineProperty(
      new PointerEvent(tipo, { bubbles: true, cancelable: true, pointerId: 7, clientX: da.x, clientY: da.y + dy }), 'timeStamp', { value: 1000 + ms }));
    manda('pointerdown', document.elementFromPoint(da.x, da.y), 0, 0);
    passi.forEach(([dy, ms]) => manda('pointermove', window, dy, ms));
    manda('pointerup', window, passi[passi.length - 1][0], alzato);
  }, [da, passi, alzato]);

  // 1. nell'app
  {
    const letture = [];
    const vecchie = { settings: { suono: 'gameboy', avvisi: false, audio: false, tutorial: 'fatto' }, lastSync: null, notifications: [
      salvata('n1', OGGI, { read: false }), salvata('n2', IERI), salvata('n3', GIORNI_FA)] };
    const { pg, cx, errori } = await apriSito(browser, 'index.html', { dentro: true, contesto: { viewport: { width: 1280, height: 800 }, reducedMotion: 'no-preference' },
      risposte: { carte: [carta(1), carta(2)], polvere_saldo: 120, messaggi: () => { letture.push(1); return []; },
        user_media: [{ id: 'm1', user_id: IO.id, slot: 'profilo', storage_path: IO.id + '/profilo/foto', status: 'pending' }],
        'user-media': [{ path: IO.id + '/profilo/foto', error: null, signedURL: '/object/sign/user-media/foto?token=x' }] },
      prepara: (cx) => cx.addInitScript((v) => {
        if (!sessionStorage.getItem('fatto')) { sessionStorage.setItem('fatto', '1'); localStorage.setItem('csbar.v1', v); }
        window.vibrate = []; navigator.vibrate = (ms) => { window.vibrate.push(ms); return true; };
      }, JSON.stringify(vecchie)) });
    await pg.waitForSelector('.csb-bar');
    uguale('appena aperta la barra dice «connesso»', [await pallina(pg), await pg.evaluate(() => document.querySelector('.csb-ball').getAttribute('aria-label'))], ['online', 'Connesso']);
    await pg.waitForFunction(() => carteReali.length === 2 && !_carteDaCache && document.querySelector('.csb-currency.is-visible'));
    uguale('la polvere', await pg.evaluate(() => [document.querySelector('.csb-currency').textContent, document.querySelector('.csb-currency').title]), ['✧120', 'Polvere: 120']);
    uguale('persone collegate: uno, tanti, nessuno', await pg.evaluate(() => [1, 3, 0].map(n => { CSBar.setPresence(n); const p = document.querySelector('.csb-presence'); return p.classList.contains('is-visible') ? `${p.textContent.trim()} ${p.title}` : ''; })),
      ['1 1 persona collegata', '3 3 persone stanno usando Bindex', '']);

    // notifiche di un account solo
    uguale('le notifiche di prima passano a chi entra', await pg.evaluate((k) => [localStorage.getItem('csbar.v1'), JSON.parse(localStorage.getItem(k)).notifications.length, CSBar.getNotifications().length, CSBar.getSound()], CHIAVE), [null, 3, 3, 'gameboy']);
    uguale('un altro account non le vede', await pg.evaluate(() => { CSBar.setStorage(prefNotificheChiave('un-altro')); return [CSBar.getNotifications().length, CSBar.getSound(), document.querySelectorAll('.csb-notif').length]; }), [0, 'pokeball', 0]);
    uguale('tornando sono ancora lì', await pg.evaluate(() => { CSBar.setStorage(prefNotificheChiave(_layoutWidgetUserId)); return [CSBar.getNotifications().length, CSBar.getUnreadCount(), document.querySelector('.csb-nbadge').textContent, document.title]; }), [3, 1, '1', '(1) Bindex']);

    // si apre tirando la pallina
    await pg.waitForFunction(() => !document.querySelector('.phone-accensione'));      // l'animazione d'avvio sposta tutto
    await fermo(pg, '.pokedex-ball-tendina');
    const schermo = await inPosizione(pg, '#phoneScreen');
    const chiusa = await inPosizione(pg, '.pokedex-ball-tendina');
    await trascina(pg, chiusa, [[0, 30]], true);
    controlla('tirata poco e piano, torna su', !(await aperta(pg)) && await pg.evaluate(() => document.querySelector('.csb-nbadge').textContent === '1'));
    await trascina(pg, chiusa, [[0, 260]], true);
    await fermo(pg, '.pokedex-ball-tendina');
    controlla('tirata giù, si apre', await aperta(pg) && Math.abs((await inPosizione(pg, '.csb-shade')).sopra - schermo.sopra) < 1);
    const [tendina, appesa] = [await inPosizione(pg, '.csb-shade'), await inPosizione(pg, '.pokedex-ball-tendina')];
    controlla('la pallina resta appesa al suo fondo', Math.abs(appesa.sopra - tendina.sotto - 4) < 1, `${appesa.sopra} ${tendina.sotto}`);
    uguale('oggi l\'ora, prima anche il giorno', await pg.evaluate(() => [...document.querySelectorAll('.csb-notif-time')].map(e => e.textContent)),
      [ora(OGGI), 'ieri ' + ora(IERI), `${due(GIORNI_FA.getDate())}/${due(GIORNI_FA.getMonth() + 1)} ${ora(GIORNI_FA)}`]);
    uguale('la nuova ha il pallino, e non è più da leggere', await pg.evaluate(() => [[...document.querySelectorAll('.csb-notif')].map(e => e.classList.contains('is-new')), CSBar.getUnreadCount(), document.querySelector('.csb-nbadge').hidden]), [[true, false, false], 0, true]);
    await trascina(pg, appesa, [[0, -260]], true);
    await fermo(pg, '.pokedex-ball-tendina');
    controlla('tirata su, si chiude e la pallina torna al suo posto', !(await aperta(pg)) && Math.abs((await inPosizione(pg, '.pokedex-ball-tendina')).sopra - chiusa.sopra) < 1);
    await colpo(pg, chiusa, [[15, 100], [30, 200], [45, 300]], 305);
    controlla('gli stessi 45 pixel, ma piano: torna su', !(await aperta(pg)));
    await colpo(pg, chiusa, [[15, 20], [30, 40], [45, 60]], 260);
    controlla('veloce, ma fermandosi prima di lasciare: torna su', !(await aperta(pg)));
    await colpo(pg, chiusa, [[15, 20], [30, 40], [45, 60]], 65);
    controlla('un colpetto veloce basta ad aprirla', await aperta(pg));
    await fermo(pg, '.pokedex-ball-tendina');
    await pg.mouse.click(schermo.x + 400, schermo.y);
    controlla('toccando fuori si chiude', !(await aperta(pg)));

    // trascinare una notifica
    await pg.evaluate(() => CSBar.open());
    await fermo(pg, '.csb-shade');
    uguale('riaperta, il pallino non c\'è più', await pg.evaluate(() => document.querySelectorAll('.csb-notif.is-new').length), 0);
    const notifiche = () => pg.evaluate(() => CSBar.getNotifications().map(n => n.id));
    await trascina(pg, await inPosizione(pg, '[data-notif="n2"]'), [[-60, 0]]);
    uguale('poco a sinistra: resta, e non si apre', [await notifiche(), await aperta(pg)], [['n1', 'n2', 'n3'], true]);
    await trascina(pg, await inPosizione(pg, '[data-notif="n2"]'), [[-260, 0]]);
    await pg.waitForFunction(() => CSBar.getNotifications().length === 2);
    uguale('fino in fondo: si elimina', await notifiche(), ['n1', 'n3']);
    await pg.waitForFunction((k) => JSON.parse(localStorage.getItem(k)).notifications.length === 2, CHIAVE);

    // tastiera
    const cursore = () => pg.evaluate(() => { const a = document.activeElement; return a.closest('.csb-shade') ? a.dataset.quick || a.dataset.notif || a.className.split(' ')[0] : 'fuori'; });
    await pg.evaluate(() => { prefScorciatoieSet(['vibrazione', 'suoni']); _scorciatoieAggiorna(); document.querySelector('.csb-shade').focus(); });
    await pg.keyboard.press('Shift+Tab');
    const ultimo = await cursore();
    await pg.keyboard.press('Tab');
    uguale('Tab gira dentro la tendina', [ultimo, await cursore()], ['n3', 'vibrazione']);
    const accese = () => pg.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-quick]')].map(b => [b.dataset.quick, b.getAttribute('aria-pressed') === 'true'])));
    await pg.keyboard.press('Enter');
    uguale('una scorciatoia si preme con Invio e tiene il cursore', [await accese(), await cursore()], [{ vibrazione: false, suoni: true }, 'vibrazione']);
    await pg.evaluate(() => document.activeElement.blur());
    await pg.keyboard.press('Tab');
    uguale('senza cursore si riparte dalla prima', await cursore(), 'vibrazione');
    await pg.keyboard.press('Enter');
    await pg.keyboard.press('Escape');
    controlla('Esc la chiude', !(await aperta(pg)));

    // suono, vibrazione e scorciatoie
    uguale('il suono si cambia dalla tendina, e Impostazioni lo sa', await pg.evaluate(() => { document.querySelector('.csb-sound-btn').click(); _impostazioniCompila(); return [document.querySelector('.csb-sound-btn').textContent.trim(), CSBar.getSound(), document.getElementById('impSuono').selectedOptions[0].textContent]; }), ['♪Cristallo', 'cristallo', 'Cristallo']);
    const vibra = (che) => pg.evaluate((che) => { window.vibrate = []; eval(che); return window.vibrate.length; }, che);
    uguale('la vibrazione accesa', await vibra('_vibraSeSupportato(12)'), 1);
    await pg.evaluate(() => document.querySelector('[data-quick="vibrazione"]').click());
    uguale('spenta dalla scorciatoia: non vibra niente, e Impostazioni lo sa', [await vibra('_vibraSeSupportato(12); CSBar.vibra(5); CSBar.provaBanner({ title: "x", text: "y", icon: "z" })'), await pg.evaluate(() => [CSBar.getVibration(), document.getElementById('impVibrazione').checked])], [0, [false, false]]);
    uguale('riaccesa da Impostazioni si sente', await vibra('_impVibrazioneCambia(true)'), 1);
    await pg.evaluate(() => document.getElementById('suoniAppToggle').click());
    uguale('le scorciatoie seguono Impostazioni', await accese(), { vibrazione: true, suoni: false });

    // banner
    const banner = () => pg.evaluate(() => { const r = document.querySelector('.csb-heads').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, c: document.querySelector('.csb-heads').classList.contains('is-visible') }; });
    const avviso = (basso) => pg.evaluate(async ([b, m]) => { prefBannerPosSet(b ? 'basso' : 'alto'); _impApplicaBannerPos(); CSBar.provaBanner(m); }, [basso, MISSIONE]);
    for (const [nome, basso, via] of [['in alto', false, -60], ['in basso', true, 60]]) {
      await avviso(basso);
      await fermo(pg, '.csb-heads');
      const b = await banner();
      controlla(`banner ${nome}`, b.c && (b.y > 400) === basso, JSON.stringify(b));
      await pg.mouse.move(b.x, b.y);
      await pg.mouse.down();
      await pg.mouse.move(b.x, b.y - via / 2, { steps: 3 });
      await pg.mouse.move(b.x, b.y + via / 4, { steps: 3 });
      const m = await banner();
      controlla(`…si sposta solo verso il suo bordo, senza saltare di lato`, Math.abs(m.x - b.x) < 1 && Math.abs(m.y - b.y - via / 4) < 1.5, `${JSON.stringify(b)} ${JSON.stringify(m)}`);
      await pg.mouse.move(b.x, b.y + via, { steps: 3 });
      await pg.mouse.up();
      controlla('…e se ne va', !(await banner()).c);
    }
    await pg.evaluate(() => { prefBannerPosSet('alto'); _impApplicaBannerPos(); });

    // una notifica che arriva
    const arriva = (che) => pg.evaluate((che) => { const id = CSBar.avvisa(...che); return [typeof id, document.querySelector('.csb-nbadge').textContent, document.querySelector('.csb-heads').classList.contains('is-visible')]; }, che);
    uguale('un avviso importante ha il banner', await arriva(['traguardo-sbloccato', { text: 'Cento carte' }]), ['string', '1', true]);
    await pg.click('.csb-heads-btn');
    await pg.waitForFunction(() => document.body.classList.contains('phone-detail-open') && document.getElementById('missioni').classList.contains('active'));
    uguale('toccato, apre la sua pagina', await pg.evaluate(() => [CSBar.getUnreadCount(), document.querySelector('.csb-root').parentElement.id]), [0, 'csbHeadsFuori']);
    const torna = async () => { await pg.evaluate(() => chiudiDettaglioWidget()); await pg.waitForFunction(() => document.querySelector('.csb-root').parentElement.id === 'phoneScreen'); };
    await torna();
    // arriva piano dal basso: si tocca appena spunta, dove alla fine non c'è più
    await pg.evaluate(() => { prefBannerPosSet('basso'); _impApplicaBannerPos(); });
    await fermo(pg, '.csb-heads');
    await pg.evaluate(() => { document.querySelector('.csb-heads').style.transitionDuration = '4s'; CSBar.avvisa('traguardo-sbloccato', { text: 'Duecento carte' }); });
    const spunta = await pg.waitForFunction(() => { const r = document.querySelector('.csb-heads').getBoundingClientRect(), fondo = document.getElementById('phoneScreen').getBoundingClientRect().bottom; return r.top < fondo - 14 && [r.x + 60, fondo - 5]; }).then(h => h.jsonValue());
    await pg.mouse.click(...spunta);
    controlla('si apre anche toccandolo mentre arriva', await pg.waitForFunction(() => document.body.classList.contains('phone-detail-open'), null, { timeout: 3000 }).then(() => true, () => false));
    await pg.evaluate(() => { prefBannerPosSet('alto'); _impApplicaBannerPos(); document.querySelector('.csb-heads').style.transitionDuration = ''; });
    await torna();
    uguale('due dello stesso gruppo diventano una', await pg.evaluate(() => { CSBar.avvisa('missione-completata', { text: 'A' }); CSBar.avvisa('missione-completata', { text: 'B' }); const n = CSBar.getNotifications()[0]; return [n.count, n.text, document.querySelector('.csb-notif-title').textContent]; }), [2, 'B', '2 missioni completate']);
    await pg.evaluate(() => { window.aperte = []; window.apriChat = (chi, nome) => window.aperte.push([chi, nome]); CSBar.avvisa('chat-messaggio', { text: 'Bea: nuovo messaggio', group: 'chat-msg-1', data: { ownerAltro: 'u-bea', label: 'Bea' } }); });
    await pg.evaluate(() => { CSBar.open(); document.querySelector('.csb-notif').click(); });
    uguale('un messaggio apre la chat di chi l\'ha scritto', await pg.evaluate(() => window.aperte), [['u-bea', 'Bea']]);
    await pg.evaluate(() => { CSBar.open(); document.querySelector('.csb-clear').click(); });
    uguale('«Pulisci tutto»', await pg.evaluate(() => [CSBar.getNotifications().length, document.querySelector('.csb-clear').hidden, document.querySelector('.csb-empty').textContent]), [0, true, 'Nessuna notifica.Torna dopo la prossima bustina.']);
    await pg.evaluate(() => CSBar.close());

    // la propria foto
    await pg.waitForSelector('#profiloAvatar.con-foto');
    controlla('la propria foto nel pulsante del profilo, anche in attesa', await pg.evaluate(() => /\/object\/sign\/user-media\/foto\?token=x/.test(document.getElementById('profiloAvatar').style.backgroundImage) && !!document.getElementById('profiloAvatar').offsetWidth));

    // senza rete
    await cx.setOffline(true);
    await pg.waitForFunction(() => document.querySelector('.csb-ball').dataset.state === 'offline');
    const prima = letture.length;
    await pg.evaluate(() => { CSBar.setConnection('online'); return _giroPollingLento(); });
    uguale('senza rete resta «assente», e non si prova a leggere', [await pallina(pg), letture.length - prima], ['offline', 0]);
    await cx.setOffline(false);
    await pg.waitForFunction(() => document.querySelector('.csb-ball').dataset.state === 'online' && !_giroLentoInCorso);
    controlla('tornata la rete si rilegge subito', letture.length > prima);
    uguale('nessun errore nella pagina', errori, []);
    await cx.close();
  }

  // 2. entrando dal modulo la pagina non si ricarica
  {
    const sessione = { access_token: 'at', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'rt', user: IO };
    const { pg, errori, chiudi: via } = await apriSito(browser, 'index.html', { risposte: { carte: [carta(1)], polvere_saldo: 7, token: sessione } });
    await pg.waitForSelector('.csb-bar', { state: 'attached' });
    await pg.evaluate(() => { window.canali = []; const vera = window.presenzaCreaCanale; window.presenzaCreaCanale = (chi) => { window.canali.push(chi); return vera(chi); }; });
    uguale('prima di entrare niente polvere', await pg.evaluate(() => document.querySelector('.csb-currency').classList.contains('is-visible')), false);
    await pg.evaluate(() => { authEmail.value = 'io@test.local'; authPassword.value = 'x'; return tentaLogin(); });
    await pg.waitForFunction(() => window.canali.length && document.querySelector('.csb-currency.is-visible'));
    uguale('persone collegate e polvere partono una volta', await pg.evaluate(() => [window.canali, document.querySelector('.csb-currency').textContent]), [[IO.id], '✧7']);
    await pg.evaluate(() => CSBar.avvisa('missione-completata', { text: 'A' }));
    await pg.waitForFunction((k) => localStorage.getItem(k), CHIAVE);
    uguale('nessun errore nella pagina', errori, []);
    await via();
  }

  // 3. una pagina che si apre con un link
  {
    const { pg, errori, chiudi: via } = await apriSito(browser, 'binder-pubblico.html?binder=00000000-0000-4000-8000-0000000000bb', { contesto: { viewport: { width: 390, height: 844 } },
      risposte: { leggi_binder_pubblico: [carta(1)], leggi_binder_pubblico_info: [{ nome: 'Prova', tipo: 'scambio', layout: '2x2', colore: null, owner_id: IO.id, nickname: 'Uno' }] } });
    await pg.waitForSelector('.csb-bar');
    uguale('è connessa', await pallina(pg), 'online');
    const giu = await inPosizione(pg, '.pokedex-ball-tendina');
    await trascina(pg, giu, [[0, 120]], true);
    controlla('la tendina si apre', await aperta(pg));
    uguale('…senza comandi che lì non fanno niente', await pg.evaluate(() => [[...document.querySelectorAll('.csb-root button')].filter(b => b.checkVisibility({ checkVisibilityCSS: true })).map(b => b.className), document.querySelector('.csb-empty').textContent]), [['csb-ball'], 'Nessuna notifica.']);
    await pg.keyboard.press('Tab');
    uguale('Tab non esce', await pg.evaluate(() => document.activeElement.className.split(' ')[0]), 'csb-shade');
    await pg.keyboard.press('Escape');
    controlla('Esc la chiude', !(await aperta(pg)));
    uguale('e non si salva niente', await pg.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('csbar'))), []);
    uguale('nessun errore nella pagina', errori, []);
    await via();
  }

  await browser.close();
  chiudi();
})().catch((e) => { console.log('CRASH', e.stack); process.exit(1); });

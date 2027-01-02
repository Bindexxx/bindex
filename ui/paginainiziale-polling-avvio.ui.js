// Home: avvio, aggiornamento periodico, tasto in basso e scorciatoie della tendina.

const INTERVALLO_WIDGET_VELOCE_MS = 15000;
const INTERVALLO_WIDGET_LENTO_MS = 60000;
const INTERVALLO_MATCH_MS = 290000;   // i Match cambiano quando qualcuno aggiunge carte: basta ogni 5 minuti

let _giroLentoInCorso = false;
async function _giroPollingLento() {
    if (_giroLentoInCorso || document.hidden || navigator.onLine === false || !_homeInVista()) return;
    _giroLentoInCorso = true;
    CSBar.setConnection('connecting');
    try {
        _aggiornaElencoPrezziScaduti();     // col tempo ne scadono altri
        if (Date.now() - _matchLettiIl >= INTERVALLO_MATCH_MS) await aggiornaBadgeMatch();
        await _aggiornaBadgeChat();
        await _aggiornaPokeballStatoEstensione();
        await avvisaAdminErrori();
    } catch (e) { console.error('[home] giro lento:', e); }
    CSBar.setConnection('online');
    _giroLentoInCorso = false;
    renderWidgetHome({ daSola: true });
}

// Il tasto in basso: chiude la pagina aperta, torna alla prima pagina della home o apre il Centro operativo.
function _aggiornaTastoFisico() {
    const aperta = document.body.classList.contains('phone-detail-open');
    const [icona, titolo] = aperta ? ['fa-arrow-left', 'Indietro'] : _paginaWidgetCorrente > 0 ? ['fa-house', 'Prima pagina'] : ['fa-lightbulb', 'Centro operativo'];
    const tasto = document.getElementById('btnFisicoTelefono');
    tasto.classList.remove('nascosto');
    tasto.title = titolo;
    tasto.querySelector('i').className = 'fa-solid ' + icona;

    const ingranaggio = document.querySelector('[data-csb="settings"]');
    if (ingranaggio) {
        const aperte = aperta && document.getElementById('impostazioni').classList.contains('active');
        ingranaggio.classList.toggle('is-attivo', aperte);
        ingranaggio.setAttribute('aria-label', aperte ? 'Chiudi impostazioni' : 'Impostazioni');
    }
    paAggiorna();      // i tasti delle pagine aperte (ui/pagine-aperte.ui.js)
}

function _clickTastoFisico() {
    if (paConsumaClick()) return;      // con le pagine aperte in vista prima si chiudono quelle
    if (document.body.classList.contains('phone-detail-open')) chiudiDettaglioWidget();
    else if (_paginaWidgetCorrente > 0) _vaiAllaPaginaWidget(0);
    else if (!_editModeWidget) apriDettaglioWidget('dafare', null);
}

// Persone collegate e polvere: servono sia la barra sia l'accesso, che arrivano in un ordine qualsiasi.
let _barraAccountAvviata = false;
async function _avviaBarraAccount() {
    const userId = await authGetUserId();
    if (_barraAccountAvviata || !userId || !document.querySelector('.csb-bar')) return;
    _barraAccountAvviata = true;
    _avviaPresenzaLive();
    if (await _shopCarica()) CSBar.setCurrency(_shop.saldo);      // lo Shop serve da subito: saldo, cornici e retro delle carte
}

async function _avviaPresenzaLive() {
    try {
        const user = await utenteVerificato();
        if (!user) return;
        const canale = presenzaCreaCanale(user.id);
        canale
            .on('presence', { event: 'sync' }, () => {
                CSBar.setPresence(Object.keys(canale.presenceState()).length);
            })
            .subscribe(async (status) => {
                if (status === 'SUBSCRIBED') {
                    await canale.track({ online: true });
                } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
                    console.warn('[presenza] canale realtime non disponibile (status: ' + status + ') — controllare che Realtime sia attivo sul progetto Supabase.');
                }
            });
    } catch (e) { console.error('[presenza] errore avvio:', e); }
}

async function _apriImpostazioniSu(gruppo) {
    CSBar.close();
    await apriDettaglioWidget('impostazioni');
    _impostazioniApri(gruppo);
}

function _avviaBarraDiStato() {
    CSBar.init({
        notificationTypes: {
            'missione-completata': {
                icon: '\u2726', title: 'Missione completata', text: '',
                target: '#missioni', group: 'missioni-oggi', groupLabel: 'missioni completate',
            },
            'traguardo-sbloccato': {
                icon: '\u2b50', title: 'Traguardo sbloccato', text: '',
                target: '#missioni', group: 'traguardi-oggi', groupLabel: 'traguardi sbloccati',
                priority: 'high',
            },
            'match-trovato': {
                icon: '\u21c4', title: 'Nuovo Match', text: '',
                target: '#match', group: 'match-nuovi', groupLabel: 'nuovi Match',
            },
            'prezzo-obiettivo': {
                icon: '\u2713', title: 'Prezzo obiettivo raggiunto', text: '',
                target: '#wishlist', group: 'prezzo-obiettivo', groupLabel: 'obiettivi di prezzo raggiunti',
                priority: 'high',
            },
            'chat-messaggio': {
                icon: '\u{1F4AC}', title: 'Nuovo messaggio', text: '',
                target: '#chat', group: 'chat-match-messaggio', groupLabel: 'messaggi chat',
            },
            // ui/queue-correzioni.ui.js: carte che l'estensione non ha trovato
            'carte-da-sistemare': {
                icon: '\u26a0', title: 'Carte da sistemare', text: '',
                target: '#problemi', priority: 'high',
            },
            'errori-sito': {
                icon: '\u26a0', title: 'Errori nel sito', text: '',
                target: '#errori', priority: 'high',
            },
        },
        onNotificationClick: (n) => {
            if (!n || !n.target) return;
            const sezione = n.target.replace(/^#/, '');
            if (sezione === 'problemi') apriCarteDaSistemare();
            else if (sezione === 'errori') window.open('admin.html#segnalazioni', '_blank');
            else if (sezione === 'chat' && n.data) apriChat(n.data.ownerAltro, n.data.label);      // di una persona sola: la sua conversazione
            else apriDettaglioWidget(sezione, null);
        },
        onEditQuick: () => _apriImpostazioniSu('home'),
        bannerMode: prefBannerGet,
        onSettings: () => toggleImpostazioniBarra(),
    });
    _scorciatoieAggiorna();
    _impApplicaBadgeStile();
    _impApplicaBannerPos();
    const profilo = document.getElementById('profiloContainer');
    document.querySelector('#phoneScreen .csb-right').append(profilo);
    profilo.hidden = false;
    _avviaBarraAccount();
    _aggiornaPokeballStatoEstensione();
}

async function initPhoneShell() {
    _ballApplicaClasseAnimazioni();
    _wipCaricaCache();
    await renderWidgetHome();
    _avviaBarraDiStato();
    _ballCaricaLibreriaDaDb();

    setInterval(() => { if (!document.hidden && navigator.onLine !== false) renderWidgetHome({ daSola: true }); }, INTERVALLO_WIDGET_VELOCE_MS);
    setInterval(_giroPollingLento, INTERVALLO_WIDGET_LENTO_MS);
    setInterval(_ballGiraSemaforo, 5200);
    document.addEventListener('visibilitychange', _giroPollingLento);
    window.addEventListener('online', _giroPollingLento);      // è tornata la rete
    window.addEventListener('resize', _gestisciResizeCornice);

    const pagine = document.getElementById('phoneWidgetPagine');
    pagine.addEventListener('scroll', _gestisciScrollPagineWidget, { passive: true });
    pagine.addEventListener('pointerdown', _prendiTessera);
    pagine.addEventListener('pointermove', _muoviTessera);
    pagine.addEventListener('lostpointercapture', _lasciaTessera);
    document.addEventListener('click', _chiudiMenuSpostaWidget);
    _aggiornaTastoFisico();

    const cornice = document.getElementById('phoneFrameBox');
    cornice.classList.add('phone-accensione');
    setTimeout(() => cornice.classList.remove('phone-accensione'), 700);
}

const _SCORCIATOIE_TENDINA = {
    'suoni': { label: 'Suoni', glyph: '\u266a', stato: () => prefSuoniWidgetGet(), onToggle: () => { toggleSuoniWidgetHome(); _impSincronizzaControlli(); } },
    'vibrazione': { label: 'Vibrazione', glyph: '\u224b', stato: () => CSBar.getVibration(), onToggle: (on) => { CSBar.setVibration(on); _impSincronizzaControlli(); } },
    'tema-scuro': { label: 'Tema scuro', glyph: '\u25d6', stato: () => document.body.classList.contains('dark-mode'), onToggle: (on) => { toggleDarkMode(on); _impSincronizzaControlli(); } },
    'animazioni': { label: 'Animazioni', glyph: '\u2726', stato: () => prefAnimWidgetGet(), onToggle: (on) => { toggleAnimWidget(on); _impSincronizzaControlli(); } },
    'aggiorna-prezzi': { label: 'Aggiorna prezzi', glyph: '\u27f3', type: 'action', onToggle: () => {
        CSBar.close();
        apriDettaglioWidget('prezzi');
    } },
    'estensione': { label: 'Estensione', glyph: '\u29c9', type: 'action', onToggle: () => {
        if (!_versioneVecchiaRilevata) { _apriImpostazioniSu('account'); return; }
        CSBar.close();
        _mandaAperturaAppAEstensione();
    } },
    'modifica-home': { label: 'Modifica home', glyph: '\u270e', type: 'action', onToggle: () => {
        CSBar.close();
        if (document.body.classList.contains('phone-detail-open')) chiudiDettaglioWidget();
        toggleModificaWidgetHome();
    } },
    'badge-pallino': { label: 'Badge a pallino', glyph: '\u25cf', stato: () => prefBadgeStileGet() === 'pallino', onToggle: (on) => _impBadgeCambia(on ? 'pallino' : 'numero') },
};

const _vibrazioneSupportata = () => typeof navigator.vibrate === 'function';
const _scorciatoiaDisponibile = (id) => !!_SCORCIATOIE_TENDINA[id] && (id !== 'vibrazione' || _vibrazioneSupportata());

function _scorciatoieAggiorna() {
    CSBar.setQuickActions(prefScorciatoieGet().filter(_scorciatoiaDisponibile).map(id => {
        const { label, glyph, type = 'toggle', stato, onToggle } = _SCORCIATOIE_TENDINA[id];
        return { id, label, glyph, type, active: stato ? !!stato() : undefined, onToggle };
    }));
}

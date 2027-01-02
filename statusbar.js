// La barra in alto e la tendina delle notifiche. CSBar.init({…}) la monta in #phoneScreen: nell'app
// (ui/paginainiziale-polling-avvio.ui.js) e nelle pagine che si aprono con un link (utils/cornice-pubblica.js).

(function () {
    'use strict';

    const MAX_NOTIFICHE = 40;
    const DURATA_AVVISO_MS = 4200;
    const CONNESSIONE = { online: 'Connesso', connecting: 'Connessione in corso', offline: 'Connessione assente' };

    // note: [frequenza, dopo quanti secondi]
    const SUONI = {
        pokeball: { nome: 'Poké Ball', onda: 'square', volume: 0.05, note: [[880, 0], [1318, 0.085]] },
        gameboy: { nome: 'Game Boy', onda: 'square', volume: 0.045, note: [[523, 0], [784, 0.06], [1046, 0.12]] },
        cristallo: { nome: 'Cristallo', onda: 'sine', volume: 0.09, note: [[1174, 0], [1568, 0.07], [2093, 0.14]] },
        tamburo: { nome: 'Tamburo', onda: 'triangle', volume: 0.11, note: [[196, 0], [147, 0.05]] },
        nessuno: { nome: 'Nessuno', note: [] },
    };

    const ICONA_PERSONA = '<svg viewBox="0 0 22 24" fill="currentColor" aria-hidden="true"><circle cx="11" cy="6.4" r="4.6"/><path d="M11 12.6c-4.4 0-8 2.9-8 6.5V22a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2.9c0-3.6-3.6-6.5-8-6.5z"/></svg>';
    const ICONA_INGRANAGGIO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/>'
        + '<path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>';

    const opts = {
        pubblica: false,            // pagine che si aprono con un link: solo la cornice, senza comandi
        notificationTypes: {},      // tipo → avviso di partenza, per avvisa()
        bannerMode: () => 'azioni', // 'tutti', 'azioni' o 'nessuno'
        onNotificationClick: null,
        onEditQuick: null,
        onSettings: null,
    };

    const SUBITO = { vibrazione: true, suono: 'pokeball' };
    const state = {
        mounted: false, open: false, popOpen: false,
        connection: '', lastSync: null,
        notifications: [], queue: [], queueBusy: false,
        quickActions: [], settings: { ...SUBITO },
        baseTitle: '', scrollY: 0, lastFocus: null,
    };
    let archivio = null;            // dove si salvano notifiche, suono e vibrazione (setStorage): una voce per account
    const el = {};
    const timer = {};

    // ───────── Quello che resta salvato ─────────

    function loadStored() {
        let salvato = null;
        try { salvato = archivio && JSON.parse(localStorage.getItem(archivio)); } catch (_) { /* rovinato: si riparte da capo */ }
        if (!salvato) return;
        Object.assign(state.settings, salvato.settings);
        state.notifications = (salvato.notifications || []).map(n => ({ ...n, date: new Date(n.date) })).filter(n => n.date > 0);
        state.lastSync = salvato.lastSync ? new Date(salvato.lastSync) : null;
    }

    function writeNow() {
        clearTimeout(timer.salva);
        timer.salva = null;
        try { localStorage.setItem(archivio, JSON.stringify({ settings: state.settings, lastSync: state.lastSync, notifications: state.notifications })); }
        catch (e) { console.warn('[barra] notifiche non salvate:', e); }      // spazio del browser finito
    }

    function save() {
        if (!archivio) return;
        clearTimeout(timer.salva);
        timer.salva = setTimeout(writeNow, 250);
    }

    function flushSave() {
        if (!timer.salva) return false;
        writeNow();
        return true;
    }

    // Un'altra scheda può averle cambiate. Quello che questa deve ancora salvare vince.
    function syncFromStorage() {
        if (!flushSave()) loadStored();
        renderTutto();
    }

    function setStorage(chiave) {
        if (chiave === archivio) return;
        flushSave();
        archivio = chiave;
        state.notifications = [];
        state.settings = { ...SUBITO };
        loadStored();
        if (state.mounted) renderTutto();
    }

    // ───────── Suono e vibrazione ─────────

    const currentSound = () => (SUONI[state.settings.suono] ? state.settings.suono : 'pokeball');

    let audioCtx = null;
    function playSound() {
        const suono = SUONI[currentSound()];
        if (!suono.note.length) return;
        try {
            audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
            if (audioCtx.state === 'suspended') audioCtx.resume();
            for (const [frequenza, dopo] of suono.note) {
                const t = audioCtx.currentTime + dopo;
                const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
                osc.type = suono.onda;
                osc.frequency.value = frequenza;
                gain.gain.setValueAtTime(0.0001, t);
                gain.gain.exponentialRampToValueAtTime(suono.volume, t + 0.012);
                gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.085);
                osc.connect(gain);
                gain.connect(audioCtx.destination);
                osc.start(t);
                osc.stop(t + 0.1);
            }
        } catch (_) { /* un browser senza audio */ }
    }

    function setSound(nome) {
        state.settings.suono = nome;
        save();
        renderSound();
        playSound();
    }

    function vibra(come) {
        if (!state.settings.vibrazione) return;
        try { if (navigator.vibrate) navigator.vibrate(come); } catch (_) { /* vietato dal browser */ }
    }

    function setVibration(accesa) {
        state.settings.vibrazione = accesa;
        save();
        vibra(25);
    }

    // ───────── La barra ─────────

    function build() {
        const root = document.createElement('div');
        root.className = 'csb-root';
        root.innerHTML = `
            <p class="csb-sr" role="status" aria-live="polite" data-csb="live"></p>
            <div class="csb-backdrop" data-csb="backdrop"></div>
            <section class="csb-shade" data-csb="shade" role="dialog" tabindex="-1" aria-label="Centro notifiche" aria-hidden="true">
                <div class="csb-shade-inner" data-csb="inner">
                    <div class="csb-quick" data-csb="quick"></div>
                    <div class="csb-prefs" ${opts.pubblica ? 'hidden' : ''}>
                        <button type="button" class="csb-sound-btn" data-csb="sound"><span class="csb-glyph" aria-hidden="true">♪</span><span data-csb="soundlabel"></span></button>
                    </div>
                    <div class="csb-notif-head"><span>Notifiche</span><button type="button" class="csb-clear" data-csb="clear" hidden>Pulisci tutto</button></div>
                    <p class="csb-tip" data-csb="tip"><span class="csb-glyph" aria-hidden="true">←</span><span>Trascina una notifica verso sinistra per eliminarla.</span></p>
                    <div class="csb-list" data-csb="list"></div>
                </div>
            </section>
            <div class="csb-heads" data-csb="heads">
                <button type="button" class="csb-heads-btn" data-csb="headsbtn">
                    <span class="csb-heads-ico" data-csb="headsico"></span>
                    <span class="csb-heads-body"><span class="csb-heads-title" data-csb="headstitle"></span><span class="csb-heads-text" data-csb="headstext"></span></span>
                </button>
                <span class="csb-heads-grip" aria-hidden="true"></span>
            </div>
            <header class="csb-bar" data-csb="bar">
                <div class="csb-left">
                    <span class="csb-clock" data-csb="clock">--:--</span>
                    <span class="csb-nbadge" data-csb="nbadge" hidden></span>
                    <span class="csb-ball-wrap">
                        <button type="button" class="csb-ball" data-csb="ball" aria-expanded="false"></button>
                        <div class="csb-pop" data-csb="pop" hidden>
                            <div class="csb-pop-row"><span class="csb-pop-k">Stato</span><span class="csb-pop-v" data-csb="popstate"></span></div>
                            <div class="csb-pop-row"><span class="csb-pop-k">Ultima sincro</span><span class="csb-pop-v" data-csb="popsync"></span></div>
                            <div class="csb-pop-row"><span class="csb-pop-k">Notifiche</span><span class="csb-pop-v" data-csb="popcount"></span></div>
                        </div>
                    </span>
                </div>
                <div class="csb-right">
                    <button type="button" class="csb-presence" data-csb="presence">${ICONA_PERSONA}<span></span></button>
                    <span class="csb-currency" data-csb="currency"><span class="csb-cur-glyph">✧</span><span></span></span>
                    ${opts.pubblica ? '' : `<button type="button" class="csb-icon" data-csb="settings" aria-label="Impostazioni">${ICONA_INGRANAGGIO}</button>`}
                </div>
            </header>
            <div class="pokedex-ball pokedex-ball-tendina" data-csb="handle" aria-hidden="true"></div>`;
        document.getElementById('phoneScreen').appendChild(root);
        root.querySelectorAll('[data-csb]').forEach(n => { el[n.dataset.csb] = n; });
        el.root = root;
    }

    function renderTutto() {
        renderQuick();
        renderSound();
        renderList();
        renderUnread();
    }

    const ORA = new Intl.DateTimeFormat('it-IT', { hour: '2-digit', minute: '2-digit' });
    const GIORNO = new Intl.DateTimeFormat('it-IT', { day: '2-digit', month: '2-digit' });

    function tickClock() {
        const adesso = new Date();
        el.clock.textContent = ORA.format(adesso);
        clearTimeout(timer.orologio);
        timer.orologio = setTimeout(tickClock, 60050 - adesso % 60000);
    }

    // Di oggi basta l'ora; prima serve anche il giorno.
    function quando(data) {
        const oggi = new Date(), ieri = new Date();
        ieri.setDate(oggi.getDate() - 1);
        const giorno = data.toDateString();
        if (giorno === oggi.toDateString()) return ORA.format(data);
        return `${giorno === ieri.toDateString() ? 'ieri' : GIORNO.format(data)} ${ORA.format(data)}`;
    }

    function daQuanto(data) {
        if (!data) return 'mai';
        const ms = Date.now() - data;
        if (ms < 45000) return 'adesso';
        if (ms < 3600000) return Math.round(ms / 60000) + ' min fa';
        if (ms < 86400000) return Math.round(ms / 3600000) + ' h fa';
        return quando(data);
    }

    function setConnection(stato) {
        if (navigator.onLine === false) stato = 'offline';
        if (stato === 'online' && state.connection !== 'online') {
            state.lastSync = new Date();
            save();
        }
        state.connection = stato;
        if (!state.mounted) return;
        el.ball.dataset.state = stato;
        el.ball.setAttribute('aria-label', CONNESSIONE[stato]);
        renderPop();
    }

    function renderPop() {
        const daLeggere = unreadCount();
        el.popstate.textContent = CONNESSIONE[state.connection];
        el.popsync.textContent = daQuanto(state.lastSync);
        el.popcount.textContent = daLeggere ? daLeggere + ' da leggere' : 'tutte lette';
    }

    function togglePop(aperto) {
        state.popOpen = aperto;
        el.pop.hidden = !aperto;
        el.ball.setAttribute('aria-expanded', aperto);
        if (aperto) renderPop();
    }

    // Il numero accanto a un simbolo: quando sale si accende per un attimo.
    function mostraNumero(pillola, numero, etichetta) {
        const sale = numero > Number(pillola.dataset.numero ?? numero);
        pillola.dataset.numero = numero;
        pillola.lastElementChild.textContent = numero;
        pillola.title = etichetta;
        pillola.setAttribute('aria-label', etichetta);
        pillola.classList.add('is-visible');
        pillola.classList.toggle('is-up', sale);
        clearTimeout(timer[pillola.dataset.csb]);
        if (sale) timer[pillola.dataset.csb] = setTimeout(() => pillola.classList.remove('is-up'), 1400);
    }

    function setPresence(quanti) {
        if (!state.mounted) return;
        if (quanti) mostraNumero(el.presence, quanti, quanti === 1 ? '1 persona collegata' : `${quanti} persone stanno usando Bindex`);
        else el.presence.classList.remove('is-visible');
    }

    function setCurrency(polvere) {
        if (state.mounted) mostraNumero(el.currency, Number(polvere) || 0, `Polvere: ${Number(polvere) || 0}`);
    }

    // ───────── Notifiche ─────────

    const findNotification = (id) => state.notifications.find(n => n.id === id);
    const unreadCount = () => state.notifications.reduce((n, x) => n + (x.read ? 0 : x.count || 1), 0);
    const displayTitle = (n) => ((n.count || 1) > 1 && n.groupLabel ? `${n.count} ${n.groupLabel}` : n.title);

    // Quante da leggere: nella barra, nel titolo della pagina e nel riquadro della connessione.
    function renderUnread() {
        const n = unreadCount();
        el.nbadge.textContent = n > 99 ? '99+' : n;
        el.nbadge.hidden = n === 0;
        document.title = (n ? `(${n}) ` : '') + state.baseTitle;
        renderPop();
    }

    function renderList() {
        el.clear.hidden = !state.notifications.length;
        el.list.innerHTML = state.notifications.map(n => `
            <div class="csb-notif-wrap" data-wrap="${escapeHtml(n.id)}">
                <span class="csb-notif-hint" aria-hidden="true">✕</span>
                <button type="button" class="csb-notif${n.read ? '' : ' is-new'}" data-notif="${escapeHtml(n.id)}">
                    <span class="csb-notif-ico" aria-hidden="true">${escapeHtml(n.icon)}</span>
                    <span class="csb-notif-body">
                        <span class="csb-notif-title">${escapeHtml(displayTitle(n))}${n.count > 1 && !n.groupLabel ? `<span class="csb-badge">×${n.count}</span>` : ''}</span>
                        ${n.text ? `<span class="csb-notif-text">${escapeHtml(n.text)}</span>` : ''}
                    </span>
                    <span class="csb-notif-time">${quando(n.date)}</span>
                </button>
            </div>`).join('') || `<p class="csb-empty">Nessuna notifica.${opts.pubblica ? '' : '<br>Torna dopo la prossima bustina.'}</p>`;
    }

    // Restituisce l'id della notifica, o null se la barra non c'è ancora.
    function notify({ title = 'Notifica', text = '', icon = '●', target = null, group = null, groupLabel = null, priority = 'normal', data = null }) {
        if (!state.mounted) return null;
        let n = group && state.notifications.find(x => x.group === group && !x.read);
        if (n) {        // ce n'è già una uguale da leggere: si aggiorna quella, e torna in cima
            state.notifications.splice(state.notifications.indexOf(n), 1);
            n.count = (n.count || 1) + 1;
            n.date = new Date();
            n.text = text || n.text;
            n.target = target || n.target;
        } else {
            n = { id: `csb-${Date.now()}-${Math.round(Math.random() * 1e6)}`, title, text, icon, target, group, groupLabel, priority, data, count: 1, date: new Date(), read: false };
        }
        state.notifications = [n, ...state.notifications].slice(0, MAX_NOTIFICHE);
        renderList();
        save();
        if (state.open) markAllRead();
        else {
            renderUnread();
            state.queue.push(n);
            pumpQueue();
        }
        return n.id;
    }

    function avvisa(tipo, extra) {
        if (!opts.notificationTypes[tipo]) { console.warn('[barra] tipo di notifica sconosciuto: ' + tipo); return null; }
        return notify({ ...opts.notificationTypes[tipo], ...extra });
    }

    // Gli avvisi si danno uno alla volta.
    function pumpQueue() {
        if (state.queueBusy || !state.queue.length) return;
        const n = state.queue.shift();
        const modo = opts.bannerMode(), conBanner = modo === 'tutti' || (modo === 'azioni' && n.priority === 'high');
        state.queueBusy = true;
        playSound();
        vibra([18, 60, 18]);
        announce(`${displayTitle(n)}. ${n.text}`);
        if (conBanner) showHeads(n);
        setTimeout(() => { state.queueBusy = false; pumpQueue(); }, conBanner ? DURATA_AVVISO_MS + 450 : 1400);
    }

    function announce(testo) {
        el.live.textContent = '';
        setTimeout(() => { el.live.textContent = testo; }, 60);
    }

    function showHeads(n) {
        el.heads.dataset.notif = n.id;
        el.headsico.textContent = n.icon;
        el.headstitle.textContent = displayTitle(n);
        el.headstext.textContent = n.text;
        el.heads.classList.add('is-visible');
        hideHeadsTra(DURATA_AVVISO_MS);
    }

    function hideHeads() {
        clearTimeout(timer.banner);
        el.heads.classList.remove('is-visible', 'is-dragging');
        el.heads.style.removeProperty('--csb-tirata');
    }

    function hideHeadsTra(ms) {
        clearTimeout(timer.banner);
        timer.banner = setTimeout(hideHeads, ms);
    }

    function provaBanner(n) {
        if (!state.mounted) return;
        showHeads({ id: 'prova', ...n });
        playSound();
        vibra([18, 60, 18]);
    }

    function openNotification(n) {
        if (!n) return;
        n.read = true;
        save();
        close();
        renderList();
        renderUnread();
        opts.onNotificationClick(n);
    }

    function removeNotification(id) {
        state.notifications = state.notifications.filter(n => n.id !== id);
        save();
        renderList();
        renderUnread();
    }

    // Nell'elenco aperto quelle nuove tengono il loro pallino finché non si ridisegna.
    function markAllRead() {
        state.notifications.forEach(n => { n.read = true; });
        save();
        renderUnread();
    }

    function clearAll() {
        state.notifications = [];
        save();
        renderList();
        renderUnread();
        announce('Notifiche eliminate.');
    }

    // Esce di lato, poi la riga si chiude.
    function dismissNotification(wrap) {
        const nodo = wrap.querySelector('.csb-notif');
        nodo.classList.add('is-settling');
        nodo.style.transform = 'translateX(-110%)';
        nodo.style.opacity = '0';
        wrap.style.height = wrap.offsetHeight + 'px';
        void wrap.offsetHeight;
        wrap.classList.add('is-collapsing');
        wrap.style.marginBottom = '-8px';
        vibra(14);
        setTimeout(() => removeNotification(wrap.dataset.wrap), 230);
    }

    // ───────── Scorciatoie e suono nella tendina ─────────

    function renderQuick() {
        const conCursore = document.activeElement.dataset.quick;
        el.quick.innerHTML = state.quickActions.map(q => {
            const comando = q.type === 'action';
            return `<button type="button" class="csb-quick-btn${!comando && q.active ? ' is-on' : ''}" data-quick="${escapeHtml(q.id)}"${comando ? '' : ` aria-pressed="${!!q.active}"`}>
                <span class="csb-glyph" aria-hidden="true">${escapeHtml(q.glyph)}</span><span class="csb-quick-label">${escapeHtml(q.label)}</span></button>`;
        }).join('') + (opts.onEditQuick ? '<button type="button" class="csb-quick-edit">✎ Scegli le scorciatoie</button>' : '');
        if (conCursore) el.quick.querySelector(`[data-quick="${conCursore}"]`)?.focus();
    }

    function setQuickActions(elenco) {
        state.quickActions = elenco;
        if (state.mounted) renderQuick();
    }

    function handleQuickClick(ev) {
        if (ev.target.closest('.csb-quick-edit')) { opts.onEditQuick(); return; }
        const btn = ev.target.closest('[data-quick]');
        const q = btn && state.quickActions.find(x => x.id === btn.dataset.quick);
        if (!q) return;
        if (q.type === 'action') {
            vibra(15);
            btn.classList.add('is-busy');
            setTimeout(() => btn.classList.remove('is-busy'), 1200);
        } else {
            q.active = !q.active;
            btn.classList.toggle('is-on', q.active);
            btn.setAttribute('aria-pressed', q.active);
        }
        q.onToggle(q.active);
    }

    function renderSound() {
        if (!state.mounted) return;
        const nome = SUONI[currentSound()].nome;
        el.soundlabel.textContent = nome;
        el.sound.classList.toggle('is-muted', currentSound() === 'nessuno');
        el.sound.setAttribute('aria-label', `Suono delle notifiche: ${nome}. Tocca per cambiare.`);
    }

    function cycleSound() {
        const nomi = Object.keys(SUONI);
        setSound(nomi[(nomi.indexOf(currentSound()) + 1) % nomi.length]);
    }

    // ───────── Trascinare ─────────

    // Segue il dito (o il mouse) da quando scende a quando si alza.
    function segui(ev, muovi, alza) {
        const suMuovi = (e) => { if (e.pointerId === ev.pointerId) muovi(e); };
        const suAlza = (e) => {
            if (e.pointerId !== ev.pointerId) return;
            lascia();
            alza(e);
        };
        const lascia = () => {
            window.removeEventListener('pointermove', suMuovi);
            window.removeEventListener('pointerup', suAlza);
            window.removeEventListener('pointercancel', suAlza);
        };
        window.addEventListener('pointermove', suMuovi, { passive: false });
        window.addEventListener('pointerup', suAlza);
        window.addEventListener('pointercancel', suAlza);
        return lascia;
    }

    // Una notifica verso sinistra: oltre la soglia si elimina.
    let clicDaIgnorare = false;
    function onSwipeDown(ev) {
        const nodo = ev.target.closest('.csb-notif');
        if (!nodo || ev.button) return;
        const wrap = nodo.parentNode, soglia = Math.max(88, Math.round(nodo.offsetWidth * 0.34));
        let inCorso = false, oltre = false, x = 0;
        const lascia = segui(ev, (e) => {
            const dx = e.clientX - ev.clientX, dy = e.clientY - ev.clientY;
            if (!inCorso) {
                if (Math.abs(dx) < 7 && Math.abs(dy) < 7) return;
                if (Math.abs(dx) <= Math.abs(dy)) { lascia(); return; }     // in verticale scorre l'elenco
                inCorso = true;
                nodo.classList.remove('is-settling');
                wrap.classList.add('is-swiping');
            }
            if (e.cancelable) e.preventDefault();
            x = dx > 0 ? dx * 0.18 : dx;
            nodo.style.transform = `translateX(${x}px)`;
            if (oltre === (x < -soglia)) return;
            oltre = !oltre;
            wrap.classList.toggle('is-armed', oltre);
            if (oltre) vibra(12);
        }, () => {
            if (!inCorso) return;
            clicDaIgnorare = true;      // il clic che segue non apre la notifica
            setTimeout(() => { clicDaIgnorare = false; }, 320);
            if (oltre) { dismissNotification(wrap); return; }
            wrap.classList.remove('is-swiping', 'is-armed');
            nodo.classList.add('is-settling');
            nodo.style.transform = '';
        });
    }

    // Il banner verso il bordo da cui è arrivato (in alto, o in basso se l'hai scelto in Impostazioni): se ne va.
    let bannerMosso = false;
    function onHeadsDown(ev) {
        if (ev.button) return;
        const fuori = el.heads.getBoundingClientRect().top > innerHeight / 2 ? 1 : -1;
        let tirata = 0;
        bannerMosso = false;
        clearTimeout(timer.banner);
        segui(ev, (e) => {
            if (Math.abs(e.clientY - ev.clientY) > 5) bannerMosso = true;
            if (!bannerMosso) return;        // un tocco mentre arriva non lo ferma: il clic deve cadere ancora lì sopra
            if (e.cancelable) e.preventDefault();
            tirata = Math.max(0, (e.clientY - ev.clientY) * fuori);
            el.heads.classList.add('is-dragging');
            el.heads.style.setProperty('--csb-tirata', tirata * fuori + 'px');
        }, () => {
            if (tirata > 22) { hideHeads(); return; }
            el.heads.classList.remove('is-dragging');
            el.heads.style.removeProperty('--csb-tirata');
            hideHeadsTra(bannerMosso ? 1600 : DURATA_AVVISO_MS);
        });
    }

    // La tendina: basta trascinarla per un quinto (al più 90 pixel), o darle un colpo.
    const TENDINA_SCATTO = 0.25;
    let trascinando = false;
    function onPointerDown(ev) {
        if (ev.button || ev.target.closest('.csb-icon, .csb-ball, .csb-pop, .csb-quick-btn, .csb-notif, .csb-clear, .csb-sound-btn')) return;
        const altezza = el.shade.offsetHeight, daY = state.open ? 0 : -altezza;
        const quota = Math.min(0.2, 90 / altezza), soglia = state.open ? 1 - quota : quota;
        const aperta = (y) => Math.min(1, Math.max(0, (y + altezza) / altezza));
        let y = daY, mossa = false, oltre = state.open;
        let punti = [ev];       // gli ultimi movimenti: l'ora è quella del gesto, che su un telefono lento arriva qui in ritardo

        trascinando = true;
        hideHeads();
        el.shade.classList.add('is-visible');
        setShadeY(daY, false);
        el.backdrop.classList.add('is-active');
        el.backdrop.style.opacity = aperta(daY);
        el.bar.classList.add('is-dragging', 'is-shade-open');

        segui(ev, (e) => {
            const dy = e.clientY - ev.clientY;
            if (Math.abs(dy) > 5) mossa = true;
            if (mossa && e.cancelable) e.preventDefault();
            y = daY + dy;
            if (y > 0) y *= 0.16;
            y = Math.min(14, Math.max(-altezza, y));
            setShadeY(y, false);
            el.backdrop.style.opacity = aperta(y);
            if (oltre !== (aperta(y) > soglia)) {
                oltre = !oltre;
                if (oltre) vibra(10);
            }
            punti = [...punti.slice(-5), e];
        }, (e) => {
            trascinando = false;
            el.bar.classList.remove('is-dragging');
            el.backdrop.style.opacity = '';
            const primo = punti[0], ultimo = punti[punti.length - 1], ms = ultimo.timeStamp - primo.timeStamp;
            const fermo = ms <= 12 || e.timeStamp - ultimo.timeStamp > 120;
            const velocita = fermo ? 0 : (ultimo.clientY - primo.clientY) / ms, spostamento = ultimo.clientY - ev.clientY;
            let apri = oltre;
            if (!mossa) apri = state.open;
            else if (velocita > TENDINA_SCATTO && spostamento > 20) apri = true;
            else if (velocita < -TENDINA_SCATTO && spostamento < -20) apri = false;
            if (apri) open(); else close();
        });
    }

    // ───────── Aprire e chiudere la tendina ─────────

    // y: 0 aperta, meno la sua altezza chiusa. La pallina sta appesa al suo fondo.
    function setShadeY(y, conAnimazione) {
        el.root.classList.toggle('is-animating', conAnimazione);
        el.root.style.setProperty('--csb-y', y + 'px');
        el.root.style.setProperty('--csb-fondo', el.shade.offsetHeight + y + 'px');
    }

    function open() {
        if (!state.open) {
            state.lastFocus = document.activeElement;
            state.scrollY = window.scrollY;
            document.body.style.top = -state.scrollY + 'px';
            document.body.classList.add('csb-locked');
            renderList();
        }
        state.open = true;
        state.queue.length = 0;
        markAllRead();
        hideHeads();
        togglePop(false);
        clearTimeout(timer.chiusa);
        el.bar.classList.add('is-shade-open');
        el.shade.classList.add('is-visible');
        el.shade.classList.toggle('csb-scrolla', el.inner.scrollHeight > el.inner.clientHeight + 1);
        el.shade.setAttribute('aria-hidden', 'false');
        el.backdrop.classList.add('is-active');
        setShadeY(0, true);
        setTimeout(mostraTutorial, 520);
        el.shade.focus({ preventScroll: true });
    }

    function close() {
        el.bar.classList.remove('is-shade-open');
        el.tip.classList.remove('is-visible');
        el.shade.setAttribute('aria-hidden', 'true');
        el.backdrop.classList.remove('is-active');
        setShadeY(-el.shade.offsetHeight, true);
        clearTimeout(timer.chiusa);
        timer.chiusa = setTimeout(() => {
            el.shade.classList.remove('is-visible');
            el.root.style.setProperty('--csb-y', '-100%');
        }, 360);
        if (!state.open) return;
        state.open = false;
        document.body.classList.remove('csb-locked');
        document.body.style.top = '';
        window.scrollTo(0, state.scrollY);
        if (state.lastFocus) state.lastFocus.focus({ preventScroll: true });
    }

    // La prima volta che c'è una notifica: come si elimina.
    function mostraTutorial() {
        const nodo = el.list.querySelector('.csb-notif');
        if (!state.open || !nodo || state.settings.tutorial === 'fatto') return;
        state.settings.tutorial = 'fatto';
        save();
        el.tip.classList.add('is-visible');
        setTimeout(() => el.tip.classList.remove('is-visible'), 7000);
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        nodo.parentNode.classList.add('is-swiping');
        nodo.classList.add('is-demo');
        setTimeout(() => {
            nodo.classList.remove('is-demo');
            nodo.parentNode.classList.remove('is-swiping');
        }, 4900);
    }

    // Con la tendina aperta il tasto Tab resta dentro, anche quando il pulsante che aveva il cursore è sparito.
    function trapFocus(ev) {
        const nodi = [...el.shade.querySelectorAll('button')].filter(b => b.offsetParent);
        const qui = nodi.indexOf(document.activeElement), sulBordo = ev.shiftKey ? qui <= 0 : qui === nodi.length - 1;
        if (!sulBordo && (qui >= 0 || document.activeElement === el.shade)) return;
        ev.preventDefault();
        if (nodi.length) nodi[ev.shiftKey ? nodi.length - 1 : 0].focus();
    }

    function bindEvents() {
        el.bar.addEventListener('pointerdown', onPointerDown);
        el.handle.addEventListener('pointerdown', onPointerDown);
        el.shade.addEventListener('pointerdown', (ev) => {
            if (el.shade.classList.contains('csb-scrolla') && ev.target.closest('.csb-list')) return;
            onPointerDown(ev);
        });
        el.shade.addEventListener('transitionend', (ev) => { if (ev.target === el.shade) el.root.classList.remove('is-animating'); });
        // aperta, cambia altezza quando una notifica arriva o se ne va
        new ResizeObserver(() => { if (state.open && !trascinando) el.root.style.setProperty('--csb-fondo', el.shade.offsetHeight + 'px'); }).observe(el.shade);

        el.quick.addEventListener('click', handleQuickClick);
        el.sound.addEventListener('click', cycleSound);
        el.clear.addEventListener('click', clearAll);
        el.list.addEventListener('pointerdown', onSwipeDown);
        el.list.addEventListener('click', (ev) => {
            const nodo = ev.target.closest('.csb-notif');
            if (nodo && !clicDaIgnorare) openNotification(findNotification(nodo.dataset.notif));
        });
        el.backdrop.addEventListener('click', close);
        el.ball.addEventListener('click', () => togglePop(!state.popOpen));
        el.heads.addEventListener('pointerdown', onHeadsDown);
        el.headsbtn.addEventListener('click', () => {
            if (bannerMosso) { bannerMosso = false; return; }
            hideHeads();
            openNotification(findNotification(el.heads.dataset.notif));
        });
        el.presence.addEventListener('click', () => { vibra(10); open(); });
        if (el.settings) el.settings.addEventListener('click', () => { vibra(12); opts.onSettings(); });

        document.addEventListener('click', (ev) => { if (state.popOpen && !ev.target.closest('.csb-ball-wrap')) togglePop(false); });
        document.addEventListener('keydown', (ev) => {
            if (ev.key === 'Escape') {
                if (state.popOpen) togglePop(false);
                else if (state.open) close();
                else hideHeads();
            } else if (ev.key === 'Tab' && state.open) trapFocus(ev);
        });
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) { flushSave(); return; }
            tickClock();
            syncFromStorage();
        });
        window.addEventListener('pagehide', flushSave);
        window.addEventListener('storage', (ev) => { if (!ev.key || ev.key === archivio) syncFromStorage(); });
        window.addEventListener('offline', () => setConnection('offline'));
        window.addEventListener('online', () => setConnection('online'));
    }

    function init(opzioni) {
        if (state.mounted) return;
        Object.assign(opts, opzioni);
        state.baseTitle = document.title;
        build();
        state.mounted = true;
        setConnection('online');
        renderTutto();
        tickClock();
        bindEvents();

        // la barra del browser sul telefono: un grigio che sta bene con tutti i colori che si possono scegliere
        const meta = document.querySelector('meta[name="theme-color"]') || document.head.appendChild(document.createElement('meta'));
        meta.name = 'theme-color';
        meta.content = '#EAEAE7';
    }

    window.CSBar = {
        init, setStorage, open, close,
        notify, avvisa, provaBanner,
        remove: removeNotification,
        getNotifications: () => state.notifications.slice(),
        getUnreadCount: unreadCount,
        setConnection, setPresence, setCurrency, setQuickActions,
        getSounds: () => Object.entries(SUONI).map(([id, s]) => [id, s.nome]),
        getSound: currentSound,
        setSound, playSound, vibra, setVibration,
        getVibration: () => state.settings.vibrazione,
    };
})();

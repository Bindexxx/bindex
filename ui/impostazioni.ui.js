// Impostazioni: navigazione tra le sezioni.

function _impostazioniEPC() {
    const pg = document.getElementById('impostazioni');
    return !!pg && pg.clientWidth >= 780;
}

const _IMPOSTAZIONI_ALIAS = {
    suoni: 'notifiche', tema: 'aspetto', accessibilita: 'animazioni', connessioni: 'account', gruppo: 'account',
    dati: 'account', generali: 'home', bug: 'info',
};
let _impostazioniGruppo = 'aspetto';

function _impostazioniApri(pagina) {
    const gruppo = _IMPOSTAZIONI_ALIAS[pagina] || pagina;
    _impostazioniGruppo = gruppo;
    const pc = _impostazioniEPC();
    document.querySelectorAll('#impostazioni .imp-menu button[data-gruppo]').forEach(b => {
        b.classList.toggle('attivo', b.dataset.gruppo === gruppo);
    });
    document.querySelectorAll('#impostazioni .imp-gruppo').forEach(g => {
        g.classList.toggle('attivo', g.dataset.gruppo === gruppo);
    });
    const target = document.getElementById('impostazioniPagina-' + gruppo);
    if (!pc && target) {
        target.querySelectorAll('.imp-voce.espandibile').forEach(v => v.classList.add('aperta'));
        target.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }
    _impostazioniVociPremibili();
    _impostazioniAlMostrare(gruppo);
}

function _impostazioniAlMostrare(gruppo) {
    if (gruppo === 'notifiche') {
        const checkbox = document.getElementById('suoniAppToggle');
        if (checkbox && typeof prefSuoniWidgetGet === 'function') checkbox.checked = prefSuoniWidgetGet();
    }
    if (gruppo === 'profilo') {
        if (typeof fotoProfiloRenderImpostazioni === 'function') fotoProfiloRenderImpostazioni();
        if (typeof _nicknameCaricaSeVuoto === 'function') _nicknameCaricaSeVuoto();
    }
    if (gruppo === 'account') {
        _impostazioniAggiornaDiagnostica();
        if (typeof cestinoAggiorna === 'function') cestinoAggiorna();
    }
    if (gruppo === 'codici' && typeof codiciAggiorna === 'function') codiciAggiorna();
}

// Da stretto le voci si aprono toccandole, quindi sono pulsanti anche per la tastiera; sul PC sono già aperte.
function _impostazioniVociPremibili() {
    const pc = _impostazioniEPC();
    document.querySelectorAll('#impostazioni .imp-voce.espandibile').forEach(v => {
        if (pc) { ['role', 'tabindex', 'aria-expanded'].forEach(a => v.removeAttribute(a)); return; }
        v.setAttribute('role', 'button');
        v.tabIndex = 0;
        v.setAttribute('aria-expanded', v.classList.contains('aperta'));
    });
}

function _impostazioniEspandi(voce) {
    if (!voce || _impostazioniEPC()) return;
    const aperta = voce.classList.toggle('aperta');
    voce.setAttribute('aria-expanded', aperta);
    if (aperta && voce.classList.contains('imp-profilo')) _impostazioniAlMostrare('profilo');
}

function _impostazioniCerca(testo) {
    const q = String(testo || '').trim().toLowerCase();
    const gruppi = document.querySelector('#impostazioni .imp-gruppi');
    if (!gruppi) return;
    gruppi.classList.toggle('cercando', !!q);
    document.querySelectorAll('#impostazioni .imp-menu button[data-gruppo]').forEach(b => {
        b.classList.toggle('attivo', !q && b.dataset.gruppo === _impostazioniGruppo);
    });
    gruppi.querySelectorAll('.imp-gruppo').forEach(g => {
        let trovate = 0;
        g.querySelectorAll('.imp-voce').forEach(v => {
            const corpo = v.classList.contains('espandibile') ? v.nextElementSibling : null;
            const testoVoce = (v.textContent + ' ' + (corpo ? corpo.textContent : '')).toLowerCase();
            const ok = !q || testoVoce.includes(q) || g.querySelector('.imp-gruppo-titolo').textContent.toLowerCase().includes(q);
            v.classList.toggle('imp-nascosta', !ok);
            if (corpo) corpo.classList.toggle('imp-nascosta', !ok);
            if (ok) trovate++;
        });
        g.classList.toggle('imp-nascosta', !!q && !trovate);
    });
}

async function _impostazioniProfiloRiepilogo() {
    const nomeEl = document.getElementById('impProfiloNome');
    const iniz = document.getElementById('impProfiloIniziale');
    if (!nomeEl || !iniz) return;
    try {
        const userId = await authGetUserId();
        if (!userId) return;
        const [{ data: prefs }, sessione] = await Promise.all([
            userSettingsGet(userId),
            typeof authGetSession === 'function' ? authGetSession() : Promise.resolve(null),
        ]);
        const email = sessione && sessione.user ? (sessione.user.email || '') : '';
        const nome = (prefs && prefs.nickname) || email.split('@')[0] || 'Il tuo profilo';
        nomeEl.textContent = nome;
        iniz.textContent = nome.charAt(0).toUpperCase();
    } catch (e) {
        console.error('[impostazioni] riepilogo profilo:', e);
    }
}

let _impostazioniEhAdmin = null;

async function _impostazioniControllaAdmin() {
    if (_impostazioniEhAdmin !== null) return _impostazioniEhAdmin;
    try {
        const userId = await authGetUserId();
        if (!userId || typeof authGetRuolo !== 'function') { _impostazioniEhAdmin = false; return false; }
        const { data, error } = await authGetRuolo(userId);
        _impostazioniEhAdmin = !error && !!data && data.role === 'admin';
    } catch (_) {
        _impostazioniEhAdmin = false;
    }
    return _impostazioniEhAdmin;
}

// L'admin sa di un guasto anche senza aprire il pannello: una notifica quando ne compare uno nuovo (sql/220).
const INTERVALLO_ERRORI_SITO_MS = 5 * 60 * 1000;
let _erroriSitoLettiIl = 0;
async function avvisaAdminErrori() {
    if (!_impostazioniEhAdmin || typeof CSBar === 'undefined' || Date.now() - _erroriSitoLettiIl < INTERVALLO_ERRORI_SITO_MS) return;
    _erroriSitoLettiIl = Date.now();
    const { data } = await erroriSitoDaGuardare();
    if (!data || !data.quanti || data.ultimo <= prefErroriAvvisatiGet()) return;
    CSBar.getNotifications().filter(n => n.target === '#errori' && !n.read).forEach(n => CSBar.remove(n.id));
    const id = CSBar.avvisa('errori-sito', {
        title: data.quanti === 1 ? 'Un errore nel sito' : `${data.quanti} errori nel sito`,
        text: `tocca per ${data.quanti === 1 ? 'vederlo' : 'vederli'} nel pannello admin`,
    });
    if (id) prefErroriAvvisatiSet(data.ultimo);
}

async function _impostazioniAggiornaDiagnostica() {
    const card = document.getElementById('impostazioniDiagnosticaCard');
    if (!card) return;
    const ehAdmin = await _impostazioniControllaAdmin();
    card.style.display = ehAdmin ? '' : 'none';
    if (ehAdmin) {
        const viewer = document.getElementById('impostazioniLogViewer');
        if (viewer && typeof _logDiagnosticoTesto === 'function') viewer.textContent = _logDiagnosticoTesto(80);
    }
}

async function _impostazioniCopiaLog() {
    const testo = _logDiagnosticoInfoDispositivo() + '\n\n--- Log ---\n' + _logDiagnosticoTesto(80);
    try { await navigator.clipboard.writeText(testo); mostraAvviso('📋 Log copiato negli appunti.'); }
    catch (_) { copiaAMano(testo, 'Copia il log'); }
}

// «Hai trovato un Caterpie?»: la segnalazione arriva all'admin col registro degli ultimi eventi.
async function segnalaCaterpie() {
    const campo = document.getElementById('bugDescrizione'), descrizione = campo.value.trim();
    if (!descrizione) { mostraAvviso('Scrivi prima che cosa non funzionava.'); campo.focus(); return; }
    await unoPerVolta('segnalazione', async () => {
        const log = _logDiagnosticoTesto();
        const { error } = await segnalazioniBugInvia({
            ownerId: await authGetUserId(), descrizione, logDiagnostico: log, pagina: _logDiagnosticoPagina(),
            browser: navigator.userAgent, schermo: `${window.innerWidth}x${window.innerHeight}`,
        });
        if (!error) {
            campo.value = '';
            mostraAvviso('Caterpie catturato! Grazie della segnalazione, l\'admin la vedrà a breve.', { icona: 'caterpie' });
            return;
        }
        const testo = `Ho catturato un Caterpie!\n\nDescrizione: ${descrizione}\n\nPagina: ${location.href}\nData: ${new Date().toLocaleString('it-IT')}\n\n--- Log diagnostico ---\n${log}`;
        try {
            await navigator.clipboard.writeText(testo);
            mostraAvviso(`Segnalazione non salvata: ${motivoErrore(error)}.\n\nHo copiato negli appunti il testo completo, con il log diagnostico: incollalo in un messaggio all'admin, o riprova tra poco.`, { icona: 'caterpie' });
        } catch (_) { copiaAMano(testo, 'Segnalazione non salvata: mandala all\'admin'); }
    });
}

function _impostazioniTornaHub() {
    if (typeof importCsvChiudi === 'function') importCsvChiudi();
    const cerca = document.getElementById('impCerca');
    if (cerca && cerca.value) { cerca.value = ''; _impostazioniCerca(''); }
    _impostazioniProfiloRiepilogo();
    _impostazioniCompila();
    if (typeof cestinoAggiorna === 'function') cestinoAggiorna();
    if (_impostazioniEPC()) {
        _impostazioniApri('aspetto');
        return;
    }
    document.querySelectorAll('#impostazioni .imp-voce.espandibile.aperta').forEach(v => v.classList.remove('aperta'));
    _impostazioniVociPremibili();
    _impostazioniAlMostrare('notifiche');
}

const _IMP_ANTEPRIMA_HOME = ['valore_collezione', 'prezzi_recenti', 'missioni', 'chat', 'match', 'wishlist_obiettivi'];

function _impostazioniCompila() {
    const badge = document.getElementById('impBadgeStile');
    if (badge) badge.value = !prefBadgeWidgetGet() ? 'nascosto' : prefBadgeStileGet();
    const banner = document.getElementById('impBanner');
    if (banner) banner.value = prefBannerGet();
    const ambitoPrezzi = document.getElementById('impAmbitoPrezzi');
    if (ambitoPrezzi) ambitoPrezzi.value = prefAmbitoPrezziGet();
    const pos = document.getElementById('impBannerPos');
    if (pos) pos.value = prefBannerPosGet();
    const suono = document.getElementById('impSuono');
    if (suono && typeof CSBar !== 'undefined') {
        suono.innerHTML = CSBar.getSounds().map(([id, nome]) => `<option value="${id}">${nome}</option>`).join('');
        suono.value = CSBar.getSound();
    }
    const vib = document.getElementById('impVibrazione');
    if (vib && typeof CSBar !== 'undefined') vib.checked = CSBar.getVibration();
    const rigaVib = vib && vib.closest('label');
    if (rigaVib) rigaVib.style.display = _vibrazioneSupportata() ? '' : 'none';
    _impScorciatoieRender();
    _impAnteprime();
}

function _impApriZaino() {
    _shop.scheda = 'zaino';
    apriDettaglioWidget('shop');
}

function _impScorciatoieRender() {
    const box = document.getElementById('impScorciatoieLista');
    const n = document.getElementById('impScorciatoieN');
    if (typeof _SCORCIATOIE_TENDINA === 'undefined') return;
    const scelte = prefScorciatoieGet();
    if (n) n.textContent = String(scelte.filter(_scorciatoiaDisponibile).length);
    if (!box) return;
    const ordine = [...scelte.filter(_scorciatoiaDisponibile), ...Object.keys(_SCORCIATOIE_TENDINA).filter(id => !scelte.includes(id) && _scorciatoiaDisponibile(id))];
    box.innerHTML = ordine.map(id => {
        const d = _SCORCIATOIE_TENDINA[id];
        const on = scelte.includes(id);
        return `<label class="imp-scorciatoia${on ? ' on' : ''}"><input type="checkbox" ${on ? 'checked' : ''} onchange="_impScorciatoieCambia('${id}', this.checked)"><span class="imp-scorciatoia-glifo">${escapeHtml(d.glyph)}</span>${escapeHtml(d.label)}</label>`;
    }).join('');
}

function _impScorciatoieCambia(id, on) {
    const scelte = prefScorciatoieGet().filter(x => x !== id);
    if (on) scelte.push(id);
    prefScorciatoieSet(scelte);
    _impScorciatoieRender();
    _scorciatoieAggiorna();
}

function _impApplicaBadgeStile() {
    document.body.classList.toggle('badge-pallino', prefBadgeStileGet() === 'pallino');
}

function _impBadgeCambia(valore) {
    if (valore === 'nascosto') toggleBadgeWidget(false);
    else {
        prefBadgeStileSet(valore);
        _impApplicaBadgeStile();
        toggleBadgeWidget(true);
    }
    if (typeof _impSincronizzaControlli === 'function') _impSincronizzaControlli();
}

function _impBannerCambia(valore) { prefBannerSet(valore); }

function _impApplicaBannerPos() {
    document.body.classList.toggle('banner-basso', prefBannerPosGet() === 'basso');
}

function _impBannerPosCambia(valore) {
    prefBannerPosSet(valore);
    _impApplicaBannerPos();
    _impProvaBanner();
}

function _impProvaBanner() {
    if (typeof CSBar !== 'undefined') CSBar.provaBanner({ title: 'Irene ti ha scritto', text: 'Ce l\'hai ancora il Moonbreon?', icon: '●' });
}

function _impSuonoCambia(valore) {
    if (typeof CSBar !== 'undefined') CSBar.setSound(valore);
}

function _impProvaSuono() {
    if (typeof CSBar !== 'undefined') CSBar.playSound();
}

function _impVibrazioneCambia(on) {
    if (typeof CSBar !== 'undefined') CSBar.setVibration(on);
    _scorciatoieAggiorna();
}

let _impSvgContatore = 0;
function _impSvgIdUnici(svg) {
    const suffisso = '-i' + (++_impSvgContatore);
    return String(svg).replace(/\bid="([^"]+)"/g, (m, id) => `id="${id}${suffisso}"`)
        .replace(/url\(#([^)]+)\)/g, (m, id) => `url(#${id}${suffisso})`)
        .replace(/href="#([^"]+)"/g, (m, id) => `href="#${id}${suffisso}"`);
}

function _impBallHtml(id, opz) {
    const o = opz || {};
    if (typeof _ballSvgCache !== 'function') return '';
    const asp = (typeof _ballASPETTO !== 'undefined' && _ballASPETTO[id]) || { emblema: 'piu', colore: null };
    const def = (typeof CATALOGO_WIDGET !== 'undefined' && CATALOGO_WIDGET[id]) || { titolo: '' };
    const inciso = o.scritte && prefScritteBallGet() ? ((typeof _ballTITOLI_BREVI !== 'undefined' && _ballTITOLI_BREVI[id]) || def.titolo) : null;
    const badge = o.badge != null && prefBadgeWidgetGet() ? `<div class="widget-badge">${o.badge}</div>` : '';
    return `<div class="imp-ball" data-id="${id}">
        <div class="pkdx-icon-wrap"><div class="pkdx-ball">
            <span class="pkdx-ball-glow"></span>
            <span class="pkdx-dust"></span>
            <span class="ball-shadow"></span>
            <div class="pkdx-ball-body">${_impSvgIdUnici(_ballSvgCache(asp.emblema, asp.colore, inciso))}</div>
            <div class="ball-glass"><div class="ball-sweep"></div></div>
            <span class="pkdx-lock-ring"></span>
            <span class="pkdx-lock-ring ring-2"></span>
            ${typeof _ballParticelle === 'function' ? _ballParticelle() : ''}
        </div>${badge}</div>
        ${o.etichetta ? `<span class="imp-ball-nome">${escapeHtml(def.titolo || '')}</span>` : ''}
    </div>`;
}

function _impAnteprime() {
    if (typeof _ballSvutaCache === 'function') _ballSvutaCache();
    const aspetto = document.getElementById('impAnteprimaAspetto');
    if (aspetto) {
        const misura = parseInt(document.getElementById('temaDiametroWidget')?.value, 10) || 90;
        aspetto.classList.add('ball-ui');
        aspetto.style.setProperty('--imp-ball', misura + 'px');
        aspetto.innerHTML = ['missioni', 'chat', 'match'].map(id => _impBallHtml(id, {})).join('');
        const nota = document.getElementById('impAnteprimaAspettoNota');
        const testo = document.getElementById('temaDiametroAnteprimaTesto');
        if (nota) nota.textContent = `Sfere da ${misura} px. ${testo ? testo.textContent : ''}`.trim();
    }
    const home = document.getElementById('impAnteprimaHome');
    if (home) {
        home.classList.add('ball-ui');
        const badge = [null, 3, 1, 2, 1, null];
        home.innerHTML = _IMP_ANTEPRIMA_HOME.map((id, i) => _impBallHtml(id, { scritte: true, badge: badge[i], etichetta: true })).join('');
    }
    const prova = document.getElementById('impProvaCattura');
    if (prova && !prova.dataset.inCorso) {
        prova.classList.add('ball-ui');
        prova.innerHTML = _impBallHtml('missioni', {});
    }
}

async function _impProvaCattura() {
    const prova = document.getElementById('impProvaCattura');
    if (!prova || prova.dataset.inCorso || typeof _ballGiocaCattura !== 'function') return;
    _impAnteprime();
    const tile = prova.querySelector('.imp-ball');
    if (!tile) return;
    prova.dataset.inCorso = '1';
    const anim = prefAnimWidgetGet(), cattura = prefAnimCatturaGet(), ridotte = prefRiduciAnimazioniGet();
    try {
        if (ridotte) { prefRiduciAnimazioniSet(false); _ballApplicaClasseAnimazioni(); }
        if (!anim) prefAnimWidgetSet(true);
        if (!cattura) prefAnimCatturaSet(true);
        await _ballGiocaCattura(tile);
    } catch (e) {
        console.error('[impostazioni] prova cattura:', e);
    } finally {
        prefAnimWidgetSet(anim);
        prefAnimCatturaSet(cattura);
        if (ridotte) { prefRiduciAnimazioniSet(true); _ballApplicaClasseAnimazioni(); }
        delete prova.dataset.inCorso;
    }
}

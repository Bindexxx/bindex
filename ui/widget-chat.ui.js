// Widget Chat: tessera e messaggi.

let _chatUtenteVietato = false;

async function _chatVerificaAccessoConsentito() {
    try {
        const userId = await authGetUserId();
        if (!userId) { _chatUtenteVietato = false; return _chatUtenteVietato; }
        const { data, error } = await chatRestrizioneUtente(userId);
        if (error) throw error;
        _chatUtenteVietato = !!(data && data.minorenne);
    } catch (e) {
        console.error('_chatVerificaAccessoConsentito: errore lettura restrizione:', e);
        _chatUtenteVietato = false;
    }
    return _chatUtenteVietato;
}
window.addEventListener('load', () => { _chatVerificaAccessoConsentito(); });

const _CHAT_PAROLE_VIETATE = [
    'cazzo', 'cazzata', 'cazzone', 'stronzo', 'stronza', 'puttana', 'troia',
    'merda', 'merdoso', 'vaffanculo', 'bastardo', 'bastarda', 'coglione',
    'cogliona', 'porco dio', 'porca madonna', 'zoccola', 'figlio di puttana',
];

function _chatContieneParolacce(testo) {
    const normalizzato = String(testo || '').toLowerCase();
    return _CHAT_PAROLE_VIETATE.some(p => {
        const escaped = p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return new RegExp('\\b' + escaped + '\\b', 'i').test(normalizzato);
    });
}

const _CHAT_RE_URL = /(?:https?:\/\/|www\.)\S+/gi;
const _CHAT_RE_URL_INTERNO = /^(?:https?:\/\/)?(?:www\.)?bindexxx\.github\.io(?:$|[\/?#)\],;!]|\.(?:$|[^a-z0-9\-]))/i;

function _chatContieneLinkEsterno(testo) {
    const trovati = String(testo || '').match(_CHAT_RE_URL);
    if (!trovati) return false;
    return trovati.some(url => !_CHAT_RE_URL_INTERNO.test(url));
}

CATALOGO_WIDGET.chat = {
    titolo: 'Chat', icona: 'fa-comment',
    preview: () => {
        if (_chatUtenteVietato) return { righe: ['Non disponibile'], dati: { totale: 0, conversazioni: [], vietato: true } };
        const totale = _numChatNonLetti || 0;
        const conversazioni = _chatUltimeConversazioni || [];
        const dati = { totale, conversazioni };
        if (totale === 0) return { righe: [_chatLetturaFallita ? '—' : 'Nessun messaggio'], dati };
        return { righe: [`${totale} messagg${totale === 1 ? 'io' : 'i'} nuov${totale === 1 ? 'o' : 'i'}`], stato: 'ok', azioni: totale, dati };
    },
    azione: (dati, evt) => { apriDettaglioWidget('chat', evt); },
};

async function renderPaginaChat() {
    const container = document.getElementById('chatInboxLista');
    if (!container) return;
    container.innerHTML = '<p style="text-align:center; color:var(--text-muted); font-size:0.85rem; padding:1rem 0;"><i class="fa-solid fa-spinner fa-spin"></i> Carico le conversazioni…</p>';

    const userId = await authGetUserId();
    if (!userId) { container.innerHTML = ''; return; }

    if (await _chatVerificaAccessoConsentito()) {
        container.innerHTML = '<p style="text-align:center; color:var(--text-muted); font-size:0.9rem; padding:2rem 1rem;">La chat non è disponibile per questo account.</p>';
        return;
    }

    const { data: conversazioni, error: errC } = await chatConversazioniConUltimoList(userId);
    if (errC) {
        container.innerHTML = `<p style="text-align:center; color:var(--danger); font-size:0.85rem; padding:1rem 0;">Errore nel caricamento: ${escapeHtml(errC.message)}</p>`;
        return;
    }

    const { data: bloccati, error: errB } = await chatBlocchiSet(userId);
    if (errB) console.error('renderPaginaChat: errore lettura bloccati:', errB.message);
    const idsBloccatiSet = new Set((bloccati || []).map(b => b.bloccato_id));
    const bloccatiHtml = await _chatRendiSezioneBloccati(bloccati || []);

    if (!conversazioni || conversazioni.length === 0) {
        container.innerHTML = '<p style="text-align:center; color:var(--text-muted); font-size:0.9rem; padding:2rem 1rem;">Nessuna conversazione ancora.<br>Scrivi a qualcuno dal bottone "Contatta" su una corrispondenza in Match.</p>' + bloccatiHtml;
        return;
    }

    const { data: nonLetti, error: errNL } = await chatMessaggiNonLettiList(conversazioni.map(c => c.id), userId);
    if (errNL) console.error('renderPaginaChat: errore lettura non letti:', errNL.message);

    const nonLettiPerConv = {};
    (nonLetti || []).forEach(m => { nonLettiPerConv[m.conversazione_id] = (nonLettiPerConv[m.conversazione_id] || 0) + 1; });

    const idsAltrui = [...new Set(conversazioni.map(c => (c.owner_a === userId) ? c.owner_b : c.owner_a).filter(Boolean))];
    const nicknameMap = {};
    if (idsAltrui.length > 0) {
        try {
            const { data: nicknamesData, error: errN } = await chatOttieniNicknames(idsAltrui);
            if (errN) console.error('renderPaginaChat: errore lettura nickname:', errN.message);
            else (nicknamesData || []).forEach(n => { if (n.nickname) nicknameMap[n.owner_id] = n.nickname; });
        } catch (e) {
            console.error('renderPaginaChat: errore lettura nickname:', e);
        }
    }

    const righe = conversazioni.map(c => {
        const ownerAltro = (c.owner_a === userId) ? c.owner_b : c.owner_a;
        const ultimo = c.messaggi?.[0];
        return {
            ownerAltro,
            label: nicknameMap[ownerAltro] || 'Utente',
            ultimoTesto: ultimo ? ultimo.testo : null,
            ultimoMio: ultimo ? ultimo.mittente_id === userId : false,
            ultimoQuando: (ultimo && ultimo.creato_il) || c.creato_il || '',
            nonLetti: nonLettiPerConv[c.id] || 0,
            bloccato: idsBloccatiSet.has(ownerAltro),
        };
    }).sort((a, b) => String(b.ultimoQuando).localeCompare(String(a.ultimoQuando)));

    container.innerHTML = '<div class="pg-elenco">' + righe.map(r => {
        const labelSafe = escapeJsAttr(r.label);
        const anteprima = r.ultimoTesto
            ? `${r.ultimoMio ? 'Tu: ' : ''}${escapeHtml(r.ultimoTesto.slice(0, 60))}${r.ultimoTesto.length > 60 ? '…' : ''}`
            : 'Nessun messaggio ancora — scrivi il primo.';
        const rigaAttrs = r.bloccato ? '' : 'data-tocca onclick="apriChat(\'' + r.ownerAltro + '\', \'' + labelSafe + '\')"';
        const iniziale = (r.label || '?').trim().charAt(0).toUpperCase() || '?';
        return `
        <div class="pg-riga" ${rigaAttrs} style="${r.bloccato ? 'opacity:.6;' : ''}">
            <div class="chat-avatar piccolo" data-avatar-utente="${r.ownerAltro}">${escapeHtml(iniziale)}</div>
            <div style="flex:1; min-width:0;">
                <div style="font-weight:700; font-size:0.85rem; display:flex; align-items:center; gap:0.4rem;">
                    ${escapeHtml(r.label)}
                    ${r.bloccato ? '<span class="badge">Bloccato</span>' : (r.nonLetti > 0 ? `<span class="badge" style="background:var(--primary); color:var(--on-primary, #fff); border:none;">${r.nonLetti}</span>` : '')}
                </div>
                <div style="font-size:0.76rem; color:var(--text-muted); overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${anteprima}</div>
            </div>
        </div>`;
    }).join('') + '</div>' + bloccatiHtml;
    if (typeof fotoProfiloApplica === 'function') fotoProfiloApplica(container);
}

async function _chatRendiSezioneBloccati(bloccati) {
    if (!bloccati || bloccati.length === 0) return '';

    const idsBloccati = bloccati.map(b => b.bloccato_id);
    const nicknameMap = {};
    try {
        const { data: nicknamesData, error: errN } = await chatOttieniNicknames(idsBloccati);
        if (errN) console.error('_chatRendiSezioneBloccati: errore lettura nickname:', errN.message);
        else (nicknamesData || []).forEach(n => { if (n.nickname) nicknameMap[n.owner_id] = n.nickname; });
    } catch (e) {
        console.error('_chatRendiSezioneBloccati: errore lettura nickname:', e);
    }

    return `
        <div class="pg-titoletto" style="margin-top:1.2rem;">Utenti bloccati</div>
        <div class="pg-elenco">
            ${idsBloccati.map(id => `
            <div class="pg-riga">
                <span style="flex:1; min-width:0; font-size:0.85rem;">${escapeHtml(nicknameMap[id] || 'Utente')}</span>
                <button type="button" class="btn-secondary" style="font-size:0.72rem; padding:0.35rem 0.6rem; flex-shrink:0;" onclick="_chatSbloccaClick('${id}')">Sblocca</button>
            </div>`).join('')}
        </div>`;
}

async function _chatSbloccaClick(bloccatoId) {
    if (!bloccatoId) return;
    if (!(await chiediConferma({ titolo: 'Sbloccare questo utente?', testo: 'Potrete tornare a scrivervi in chat.', conferma: 'Sblocca' }))) return;
    const { error } = await chatSbloccaUtente(bloccatoId);
    if (error) { mostraAvviso('Errore: ' + error.message); return; }
    await renderPaginaChat();
}

let _chatConversazioneId = null;
let _chatAltroId = null;
let _chatUserId = null;
let _chatPollingHandle = null;
let _chatApertura = 0;            // cambia a ogni apertura e chiusura: le risposte arrivate dopo non contano più
let _chatMessaggi = [];           // letti finora in questa chat, dal più vecchio
let _chatCiSonoPrecedenti = false;
let _chatHtml = '';               // ultimo disegno: se non cambia niente non si ridisegna (resta il testo selezionato)
const _chatBozze = {};            // persona → testo scritto e non ancora inviato
const CHAT_MESSAGGI_PER_VOLTA = 100;

let _chatRichiestaAllegata = null;
let _chatAltroNome = '';
let _chatScambiAperti = [];
// etichetta: "Proposta del 19/11" / "Richiesta del 19/11", mostrata sopra la barra finché non mandi il messaggio.
function apriChatPerRichiesta(ownerAltro, personaLabel, richiestaId, etichetta) {
    _chatRichiestaAllegata = richiestaId ? { id: richiestaId, altro: ownerAltro, etichetta: etichetta || 'Scambio' } : null;
    return apriChat(ownerAltro, personaLabel);
}

// La proposta allegata al prossimo messaggio, con la X per toglierla.
function _chatRenderAllegato() {
    const el = document.getElementById('chatAllegato');
    if (!el) return;
    const a = (_chatRichiestaAllegata && _chatRichiestaAllegata.altro === _chatAltroId) ? _chatRichiestaAllegata : null;
    el.hidden = !a;
    el.innerHTML = a ? `<i class="fa-solid fa-paperclip"></i><span>Il messaggio parla di: <b>${escapeHtml(a.etichetta)}</b></span>
        <button type="button" onclick="_chatTogliAllegato()" aria-label="Non allegare" title="Non allegare"><i class="fa-solid fa-xmark"></i></button>` : '';
}
function _chatTogliAllegato() { _chatRichiestaAllegata = null; _chatRenderAllegato(); }

// Striscia sotto la testata: lo scambio aperto con questa persona e cosa manca.
async function _chatRenderScambio() {
    const el = document.getElementById('chatScambio');
    if (!el || !_chatAltroId || !_chatUserId || typeof scambiProposteAperteCon !== 'function') return;
    const altro = _chatAltroId;
    let esito;
    try { esito = await scambiProposteAperteCon(_chatUserId, altro); } catch (e) { esito = { error: e }; }
    if (altro !== _chatAltroId) return;
    if (esito.error) { console.warn('_chatRenderScambio:', esito.error.message || esito.error); el.hidden = true; _chatScambiAperti = []; _chatRenderFrasi(); return; }
    _chatScambiAperti = esito.data || [];
    _chatRenderFrasi();
    const p = _chatScambiAperti[0];
    if (!p) { el.hidden = true; el.innerHTML = ''; return; }
    const mittente = p.richiedente_id === _chatUserId;
    const fattoIo = mittente ? p.fatto_richiedente_il : p.fatto_proprietario_il;
    const fattoAltro = mittente ? p.fatto_proprietario_il : p.fatto_richiedente_il;
    const nome = escapeHtml(_chatAltroNome || 'questa persona');
    const righe = p.richieste_scambio_righe || [];
    const pezzi = (rr) => rr.reduce((t, r) => t + (Number(r.quantita_richiesta) || 1), 0);
    const ricevi = pezzi(righe.filter(r => r.richiedente_id === _chatUserId));
    const dai = pezzi(righe.filter(r => r.proprietario_id === _chatUserId));
    let stato, daFare = false;
    if (p.stato_proposta === 'in_attesa') { stato = mittente ? `aspetti la risposta di ${nome}` : 'aspetta la tua risposta'; daFare = !mittente; }
    else if (fattoIo) stato = `hai premuto Fatto, manca ${nome}`;
    else { stato = fattoAltro ? `${nome} ha premuto Fatto, manca il tuo` : 'accettata: quando vi scambiate gli oggetti premete Fatto'; daFare = true; }
    const altri = _chatScambiAperti.length - 1;
    el.hidden = false;
    el.classList.toggle('da-fare', daFare);
    el.innerHTML = `<i class="fa-solid fa-handshake"></i>
        <div class="chat-scambio-testo"><b>${mittente ? 'La tua proposta' : 'La sua proposta'}</b> · ricevi ${ricevi}${Number(mittente ? p.euro_da_proprietario : p.euro_da_richiedente) > 0 ? ' + €' : ''} · dai ${dai}${Number(mittente ? p.euro_da_richiedente : p.euro_da_proprietario) > 0 ? ' + €' : ''}<span>${stato}${altri > 0 ? ` · e altr${altri === 1 ? 'o' : 'i'} ${altri}` : ''}</span></div>
        <button type="button" class="ric-btn ${daFare ? 'ric-btn-pieno' : ''}" onclick="_chatApriScambio('${escapeJsAttr(String(p.id))}')">Apri</button>`;
}

function _chatApriScambio(id) {
    if (!id) return;
    chiudiChat();
    if (typeof apriScambio === 'function') apriScambio(id);
}

// Etichetta di un messaggio: apre lo scambio a cui si riferisce.
function _chatApriRiferimento(id) { _chatApriScambio(id); }

function _chatProponiScambio() {
    if (!_chatAltroId || typeof apriPropostaScambio !== 'function') return;
    const altro = _chatAltroId, nome = _chatAltroNome;
    apriPropostaScambio({
        altroId: altro, nomeAltro: nome,
        dopoInvio: (id) => {
            if (_chatAltroId !== altro) return;
            _chatRichiestaAllegata = { id, altro, etichetta: 'Proposta del ' + _chatGiornoMese(new Date().toISOString()) };
            _chatRenderAllegato();
            _chatRenderScambio();
            const input = document.getElementById('chatInput');
            if (input && !input.value.trim()) { input.value = 'Ti ho mandato una proposta di scambio, dai un\'occhiata!'; _chatSuInputCambiato(); input.focus(); }
        },
    });
}

function _chatGiornoMese(iso) {
    const d = new Date(iso);
    try { return d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', timeZone: 'Europe/Rome' }); }
    catch (_) { return d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' }); }
}

// Frasi rapide: quelle di sempre, più quelle dello scambio quando ce n'è uno aperto.
const _CHAT_FRASI_BASE = ['Ce l\'hai ancora?', 'Mi interessa, come facciamo?', 'Grazie mille!'];
function _chatRenderFrasi() {
    const el = document.getElementById('chatFrasi');
    if (!el) return;
    const p = _chatScambiAperti[0];
    let frasi = _CHAT_FRASI_BASE;
    if (p && p.stato_proposta === 'in_attesa') {
        frasi = p.richiedente_id === _chatUserId
            ? ['Hai visto la mia proposta?', 'Se vuoi cambiarla, dimmi pure', 'Grazie mille!']
            : ['Ci penso e ti dico', 'Possiamo cambiare qualcosa?', 'Grazie mille!'];
    } else if (p) {
        frasi = ['Quando ci vediamo per lo scambio?', 'Fatto da parte mia!', 'Grazie mille!'];
    }
    const corto = { 'Mi interessa, come facciamo?': 'Mi interessa', 'Grazie mille!': 'Grazie!' };
    el.innerHTML = frasi.map(f => `<button type="button" onclick="_chatInviaFrase('${escapeJsAttr(f)}')">${escapeHtml(corto[f] || f)}</button>`).join('');
}

// La chat di prima non conta più: niente aggiornamenti e niente risposte in ritardo. Il testo non inviato si tiene.
function _chatLascia() {
    _chatApertura++;
    _chatFermaPolling();
    const input = document.getElementById('chatInput');
    if (_chatAltroId && input) _chatBozze[_chatAltroId] = input.value;
    _chatConversazioneId = null;
    _chatAltroId = null;
    _chatScambiAperti = [];
    _chatMessaggi = [];
    _chatCiSonoPrecedenti = false;
    _chatHtml = '';
}

async function apriChat(ownerAltro, personaLabel) {
    if (!ownerAltro) return;
    _chatLascia();
    const apertura = _chatApertura;
    _chatUserId = await authGetUserId();
    if (!_chatUserId || apertura !== _chatApertura) return;

    const vietato = await _chatVerificaAccessoConsentito();
    if (apertura !== _chatApertura) return;
    if (vietato) {
        mostraAvviso('La chat non è disponibile per questo account.');
        return;
    }

    const modal = document.getElementById('chatModal');
    const titolo = document.getElementById('chatTitolo');
    const avatar = document.getElementById('chatAvatar');
    const box = document.getElementById('chatMessaggi');
    if (!modal || !box) return;

    _chatAltroId = ownerAltro;
    const label = personaLabel || 'Utente';
    _chatAltroNome = label;
    if (titolo) titolo.textContent = label;
    if (avatar) {
        avatar.textContent = label.trim().charAt(0).toUpperCase() || '?';
        avatar.style.backgroundImage = ''; avatar.classList.remove('con-foto');
        avatar.dataset.avatarUtente = ownerAltro;
        if (typeof fotoProfiloApplica === 'function') fotoProfiloApplica(avatar.parentNode);
    }
    _chatChiudiMenuFuori();
    box.innerHTML = '<p style="text-align:center; color:var(--text-muted); font-size:0.85rem; padding-top:1.5rem;"><i class="fa-solid fa-spinner fa-spin"></i> Apro la chat…</p>';
    modal.style.display = 'flex';
    const inputApertura = document.getElementById('chatInput');
    if (inputApertura) inputApertura.value = _chatBozze[ownerAltro] || '';
    _chatSuInputCambiato();
    const strisciaScambio = document.getElementById('chatScambio');
    if (strisciaScambio) { strisciaScambio.hidden = true; strisciaScambio.innerHTML = ''; }
    _chatRenderFrasi();
    _chatRenderAllegato();
    _chatRenderScambio();

    const { data: convId, error } = await chatOttieniOCreaConversazione(ownerAltro);
    if (apertura !== _chatApertura) return;
    if (error || !convId) {
        box.innerHTML = `<p style="text-align:center; color:var(--danger); font-size:0.85rem;">${escapeHtml((error && error.message) || 'Errore apertura chat')}</p>`;
        return;
    }
    _chatConversazioneId = convId;
    await _chatAggiorna();
    if (apertura === _chatApertura) _chatAvviaPolling();
}

function chiudiChat() {
    _chatLascia();
    _chatChiudiMenuFuori();
    const modal = document.getElementById('chatModal');
    if (modal) modal.style.display = 'none';
    _chatRichiestaAllegata = null;
    _chatRenderAllegato();
    if (typeof _aggiornaBadgeChat === 'function') _aggiornaBadgeChat();
}

let _chatGiriPolling = 0;
function _chatAvviaPolling() {
    _chatFermaPolling();
    _chatPollingHandle = setInterval(async () => {
        if (document.hidden) return;
        await _chatAggiorna();
        _chatGiriPolling = (_chatGiriPolling + 1) % 5;
        if (_chatGiriPolling === 0) _chatRenderScambio();
    }, 6000);
    document.addEventListener('visibilitychange', _chatSuVisibilitaCambiata);
}

function _chatFermaPolling() {
    if (_chatPollingHandle) { clearInterval(_chatPollingHandle); _chatPollingHandle = null; }
    document.removeEventListener('visibilitychange', _chatSuVisibilitaCambiata);
}

function _chatSuVisibilitaCambiata() {
    if (!document.hidden) _chatAggiorna();
}

function _chatFormattaOra(iso) {
    try { return new Date(iso).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }); }
    catch (e) { return ''; }
}

function _chatEtichettaGiorno(iso) {
    const d = new Date(iso);
    const oggi = new Date();
    const ieri = new Date(oggi);
    ieri.setDate(oggi.getDate() - 1);
    const stessoGiorno = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
    if (stessoGiorno(d, oggi)) return 'Oggi';
    if (stessoGiorno(d, ieri)) return 'Ieri';
    return d.toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: d.getFullYear() !== oggi.getFullYear() ? 'numeric' : undefined });
}

function _chatLinkifyTesto(testoEscaped) {
    return testoEscaped.replace(/(?:https?:\/\/|www\.)[^\s<]+/gi, (url) => {
        if (!_CHAT_RE_URL_INTERNO.test(url)) return url;
        const href = /^https?:\/\//i.test(url) ? url : 'https://' + url;
        return `<a href="${href}" target="_blank" rel="noopener noreferrer" style="color:inherit; text-decoration:underline;">${url}</a>`;
    });
}

function _chatSpuntaHtml(m) {
    if (m.mittente_id !== _chatUserId) return '';
    const letto = !!m.letto_il;
    return `<span class="chat-spunta ${letto ? 'letto' : ''}" title="${letto ? 'Letto' : 'Inviato'}"><i class="fa-solid ${letto ? 'fa-check-double' : 'fa-check'}"></i></span>`;
}

function _chatBubbleHtml(m, isPrimo, isUltimo, isNuovo) {
    const mio = m.mittente_id === _chatUserId;
    const lato = mio ? 'mio' : 'altro';
    const rEsternoAlto = isPrimo ? '16px' : '4px';
    const rEsternoBasso = isUltimo ? '16px' : '4px';
    const radius = mio
        ? `16px ${rEsternoAlto} ${rEsternoBasso} 16px`
        : `${rEsternoAlto} 16px 16px ${rEsternoBasso}`;
    const margine = isPrimo ? '8px' : '2px';
    const testoHtml = _chatLinkifyTesto(escapeHtml(m.testo));
    return `
    <div class="chat-bubble-wrap ${lato}" style="margin-top:${margine};">
        <div class="chat-bubble ${lato}" style="border-radius:${radius};" ${isNuovo ? 'data-nuovo' : ''}>
            ${m.richiesta_etichetta ? (m.richiesta_id
                ? `<button type="button" class="chat-richiesta chat-richiesta-link" onclick="_chatApriRiferimento('${escapeJsAttr(String(m.richiesta_id))}')" title="Apri lo scambio"><i class="fa-solid fa-handshake"></i> ${escapeHtml(m.richiesta_etichetta)} <i class="fa-solid fa-chevron-right"></i></button>`
                : `<span class="chat-richiesta"><i class="fa-solid fa-handshake"></i> ${escapeHtml(m.richiesta_etichetta)}</span>`) : ''}
            <span>${testoHtml}</span>
            <span class="chat-ora">${_chatFormattaOra(m.creato_il)}</span>
            ${_chatSpuntaHtml(m)}
        </div>
    </div>`;
}

// Legge gli ultimi messaggi della chat aperta, li aggiunge a quelli in vista e segna letti i nuovi.
async function _chatAggiorna() {
    const apertura = _chatApertura, conversazione = _chatConversazioneId;
    if (!conversazione) return;
    const { data, altri, error } = await chatMessaggiList(conversazione, CHAT_MESSAGGI_PER_VOLTA);
    if (apertura !== _chatApertura) return;
    if (error) {
        // se un giro non riesce restano i messaggi già in vista
        if (!_chatMessaggi.length) document.getElementById('chatMessaggi').innerHTML = `<p style="text-align:center; color:var(--danger); font-size:0.85rem;">${escapeHtml(error.message)}</p>`;
        return;
    }
    const giaVisti = new Set(_chatMessaggi.map(m => m.id));
    if (data.some(m => giaVisti.has(m.id))) {
        const letti = new Set(data.map(m => m.id));
        _chatMessaggi = _chatMessaggi.filter(m => !letti.has(m.id)).concat(data);
    } else {
        // prima lettura, o così tanti messaggi nuovi che in mezzo ne mancherebbero: si riparte dagli ultimi
        _chatMessaggi = data;
        _chatCiSonoPrecedenti = altri;
    }
    _chatDisegnaMessaggi(giaVisti);
    if (data.some(m => m.mittente_id !== _chatUserId && !m.letto_il)) await chatSegnaLetti(conversazione);
}

async function _chatMostraPrecedenti(btn) {
    const apertura = _chatApertura;
    btn.disabled = true;
    const { data, altri, error } = await chatMessaggiList(_chatConversazioneId, CHAT_MESSAGGI_PER_VOLTA, _chatMessaggi[0].creato_il);
    if (apertura !== _chatApertura) return;
    if (error) { btn.disabled = false; mostraAvviso('Errore: ' + error.message); return; }
    _chatMessaggi = data.concat(_chatMessaggi);
    _chatCiSonoPrecedenti = altri;
    const box = document.getElementById('chatMessaggi');
    const daSotto = box.scrollHeight - box.scrollTop;
    _chatDisegnaMessaggi(new Set(_chatMessaggi.map(m => m.id)));
    box.scrollTop = box.scrollHeight - daSotto;
}

function _chatDisegnaMessaggi(giaVisti) {
    const data = _chatMessaggi;
    const box = document.getElementById('chatMessaggi');
    if (data.length === 0) {
        box.innerHTML = '<p style="text-align:center; color:var(--text-muted); font-size:0.85rem; padding-top:1.5rem;"><i class="fa-regular fa-comment-dots" style="font-size:1.6rem; display:block; margin-bottom:0.4rem; opacity:.5;"></i>Nessun messaggio ancora — scrivi il primo.</p>';
        return;
    }

    const eraVicinoAlFondo = (box.scrollTop + box.clientHeight) >= (box.scrollHeight - 60);
    const primaApertura = giaVisti.size === 0;

    let html = _chatCiSonoPrecedenti ? '<button type="button" class="chat-precedenti" onclick="_chatMostraPrecedenti(this)">Mostra i messaggi precedenti</button>' : '';
    let giornoCorrente = null;
    data.forEach((m, i) => {
        const etichetta = _chatEtichettaGiorno(m.creato_il);
        if (etichetta !== giornoCorrente) {
            html += `<div class="chat-date-sep">${etichetta}</div>`;
            giornoCorrente = etichetta;
        }
        const prec = data[i - 1];
        const succ = data[i + 1];
        const precStessoGruppo = prec && _chatEtichettaGiorno(prec.creato_il) === etichetta && prec.mittente_id === m.mittente_id;
        const succStessoGruppo = succ && _chatEtichettaGiorno(succ.creato_il) === etichetta && succ.mittente_id === m.mittente_id;
        const isNuovo = !giaVisti.has(m.id);
        html += _chatBubbleHtml(m, !precStessoGruppo, !succStessoGruppo, isNuovo);
    });
    if (html === _chatHtml) return;
    _chatHtml = html;
    box.innerHTML = html;
    if (primaApertura || eraVicinoAlFondo) box.scrollTop = box.scrollHeight;
}

function _chatToggleMenu(evt) {
    if (evt) evt.stopPropagation();
    const dd = document.getElementById('chatMenuDropdown');
    if (!dd) return;
    const aperto = dd.classList.toggle('aperto');
    if (aperto) setTimeout(() => document.addEventListener('click', _chatChiudiMenuFuori, { once: true }), 0);
}

function _chatChiudiMenuFuori() {
    const dd = document.getElementById('chatMenuDropdown');
    if (dd) dd.classList.remove('aperto');
}

// Manda un messaggio nella chat aperta; se non parte risponde col motivo.
async function _chatInvia(testo) {
    if (!_chatConversazioneId) return 'la chat si sta ancora aprendo, riprova tra un attimo.';
    if (_chatContieneParolacce(testo)) return 'contiene linguaggio non consentito.';
    if (_chatContieneLinkEsterno(testo)) return 'sono ammessi solo link interni a Bindex.';
    const apertura = _chatApertura;
    const allegata = (_chatRichiestaAllegata && _chatRichiestaAllegata.altro === _chatAltroId) ? _chatRichiestaAllegata.id : null;
    const { error } = await chatInviaMessaggio(_chatConversazioneId, testo, allegata);
    if (error) return error.message;
    if (apertura === _chatApertura) {
        if (allegata) _chatTogliAllegato();
        await _chatAggiorna();
    }
    return null;
}

function _chatAvvisaNonInviato(motivo) {
    const avviso = document.getElementById('chatAvviso');
    avviso.textContent = 'Messaggio non inviato: ' + motivo;
    avviso.style.display = 'block';
}

async function _chatInviaMessaggioClick() {
    const input = document.getElementById('chatInput');
    const testo = input.value.trim();
    if (!testo) return;
    const apertura = _chatApertura, altro = _chatAltroId, nome = _chatAltroNome;
    input.value = '';
    _chatSuInputCambiato();
    const motivo = await _chatInvia(testo);
    if (!motivo) return;
    // non è partito: il testo torna nel campo, o si ritrova riaprendo la chat
    if (apertura !== _chatApertura) {
        _chatBozze[altro] = _chatBozze[altro] || testo;
        mostraAvviso(`Messaggio a ${nome} non inviato: ${motivo}`);
        return;
    }
    if (!input.value) { input.value = testo; _chatSuInputCambiato(); }
    _chatAvvisaNonInviato(motivo);
}

async function _chatInviaFrase(testo) {
    const apertura = _chatApertura;
    const motivo = await _chatInvia(testo);
    if (motivo && apertura === _chatApertura) _chatAvvisaNonInviato(motivo);
}

function _chatSuInputCambiato() {
    const input = document.getElementById('chatInput');
    const btn = document.getElementById('chatInviaBtn');
    const contatore = document.getElementById('chatContatore');
    const avviso = document.getElementById('chatAvviso');
    if (!input) return;
    const lunghezza = input.value.length;
    if (btn) btn.disabled = input.value.trim().length === 0;
    if (contatore) {
        contatore.textContent = lunghezza >= 1800 ? `${lunghezza}/2000` : '';
        contatore.style.color = lunghezza >= 1950 ? 'var(--danger)' : 'var(--text-muted)';
    }
    if (avviso && avviso.style.display !== 'none') avviso.style.display = 'none';
}

async function _chatBloccaUtenteClick() {
    _chatChiudiMenuFuori();
    if (!_chatAltroId) return;
    if (!(await chiediConferma({ titolo: 'Bloccare questo utente?', testo: 'Non potrete più scrivervi in chat.', conferma: 'Blocca', pericolo: true }))) return;
    const { error } = await chatBloccaUtente(_chatAltroId);
    if (error) { mostraAvviso('Errore: ' + error.message); return; }
    chiudiChat();
}

async function _chatSegnalaClick() {
    _chatChiudiMenuFuori();
    if (!_chatConversazioneId) return;
    const scritto = await chiediTesto({ titolo: 'Segnala la conversazione', testo: 'Motivo della segnalazione (facoltativo):', conferma: 'Segnala', maxLength: 500 });
    if (scritto === null) return;
    const motivo = scritto.trim() || null;
    const { error } = await chatSegnalaConversazione(_chatConversazioneId, motivo);
    if (error) { mostraAvviso('Errore: ' + error.message); return; }
    mostraAvviso('Segnalazione inviata.');
}

let _nicknameCaricato = false;

async function _nicknameCaricaSeVuoto() {
    if (_nicknameCaricato) return;
    _nicknameCaricato = true;
    const input = document.getElementById('nicknameInput');
    if (!input) return;
    const userId = await authGetUserId();
    if (!userId) return;
    try {
        const { data, error } = await userSettingsGet(userId);
        if (!error && data && data.nickname) input.value = data.nickname;
    } catch (e) {
        console.error('_nicknameCaricaSeVuoto: errore lettura:', e);
    }
}

async function salvaNickname() {
    const input = document.getElementById('nicknameInput');
    if (!input) return;
    const { error } = await chatImpostaNickname(input.value.trim() || null);
    if (error) { mostraAvviso('❌ Nome non salvato. ' + error.message); return; }
    mostraAvviso('Nome salvato.');
}

let _numChatNonLetti = 0;
let _chatUltimeConversazioni = [];
let _chatLetturaFallita = false;
const _chatGiaNotificati = new Set();

async function _aggiornaBadgeChat() {
    const userId = await authGetUserId();
    if (!userId) return;

    if (await _chatVerificaAccessoConsentito()) { _numChatNonLetti = 0; _chatUltimeConversazioni = []; return; }

    const { data: conversazioni, error: errC } = await chatConversazioniList(userId);
    if (errC) { _chatLetturaFallita = true; console.error('_aggiornaBadgeChat: errore conversazioni:', errC.message); return; }
    if (!conversazioni || conversazioni.length === 0) { _chatLetturaFallita = false; _numChatNonLetti = 0; _chatUltimeConversazioni = []; return; }

    const ids = conversazioni.map(c => c.id);
    const { data: nonLetti, error: errM } = await chatMessaggiNonLettiList(ids, userId);
    if (errM) { _chatLetturaFallita = true; console.error('_aggiornaBadgeChat: errore messaggi:', errM.message); return; }

    _chatLetturaFallita = false;
    _numChatNonLetti = (nonLetti || []).length;

    const perConversazione = {};
    (nonLetti || []).forEach(m => {
        const voce = (perConversazione[m.conversazione_id] ||= { count: 0, ultimo: '' });
        voce.count++;
        if (m.creato_il > voce.ultimo) voce.ultimo = m.creato_il;
    });
    const conversazioniOrdinate = Object.entries(perConversazione)
        .sort((a, b) => String(b[1].ultimo).localeCompare(String(a[1].ultimo)))
        .slice(0, 3);

    if (conversazioniOrdinate.length === 0) {
        _chatUltimeConversazioni = [];
    } else {
        const proprietarioPerConv = {};
        const idsDaMostrare = new Set(conversazioniOrdinate.map(([id]) => id));
        conversazioni.forEach(c => {
            if (idsDaMostrare.has(String(c.id))) proprietarioPerConv[c.id] = (c.owner_a === userId) ? c.owner_b : c.owner_a;
        });
        const ownerIdsDistinti = [...new Set(Object.values(proprietarioPerConv).filter(Boolean))];
        const nicknameMap = {};
        if (ownerIdsDistinti.length > 0) {
            try {
                const { data: nicknamesData, error: errN } = await chatOttieniNicknames(ownerIdsDistinti);
                if (errN) console.error('_aggiornaBadgeChat: errore nickname:', errN.message);
                else (nicknamesData || []).forEach(n => { if (n.nickname) nicknameMap[n.owner_id] = n.nickname; });
            } catch (e) {
                console.error('_aggiornaBadgeChat: errore nickname:', e);
            }
        }
        _chatUltimeConversazioni = conversazioniOrdinate.map(([convId, voce]) => {
            const ownerAltro = proprietarioPerConv[convId];
            return { ownerAltro, label: nicknameMap[ownerAltro] || 'Utente', count: voce.count };
        });
    }

    if (typeof CSBar === 'undefined' || !nonLetti) return;
    const nuovi = nonLetti.filter(m => !_chatGiaNotificati.has(m.id));
    if (nuovi.length === 0) return;
    nuovi.forEach(m => _chatGiaNotificati.add(m.id));

    const perConvNuovi = {};
    nuovi.forEach(m => { (perConvNuovi[m.conversazione_id] ||= []).push(m); });

    const convIdsNuovi = Object.keys(perConvNuovi);
    const proprietarioPerConvNuovi = {};
    conversazioni.forEach(c => { if (convIdsNuovi.includes(String(c.id))) proprietarioPerConvNuovi[c.id] = (c.owner_a === userId) ? c.owner_b : c.owner_a; });
    const ownerIdsNuovi = [...new Set(Object.values(proprietarioPerConvNuovi).filter(Boolean))];
    const nicknameMapNuovi = {};
    if (ownerIdsNuovi.length > 0) {
        try {
            const { data: nicknamesData2, error: errN2 } = await chatOttieniNicknames(ownerIdsNuovi);
            if (errN2) console.error('_aggiornaBadgeChat: errore nickname (notifiche):', errN2.message);
            else (nicknamesData2 || []).forEach(n => { if (n.nickname) nicknameMapNuovi[n.owner_id] = n.nickname; });
        } catch (e) {
            console.error('_aggiornaBadgeChat: errore nickname (notifiche):', e);
        }
    }

    if (convIdsNuovi.length >= 3) {
        const nomi = [...new Set(convIdsNuovi.map(id => nicknameMapNuovi[proprietarioPerConvNuovi[id]] || 'Utente'))];
        const chi = nomi.length <= 2 ? nomi.join(' e ') : nomi.slice(0, 2).join(', ') + ` e ${nomi.length - 2 === 1 ? 'un altro' : 'altri ' + (nomi.length - 2)}`;
        const totale = convIdsNuovi.reduce((somma, id) => somma + perConvNuovi[id].length, 0);
        CSBar.avvisa('chat-messaggio', { text: `${totale} nuovi messaggi da ${chi}`, group: 'chat-msg-riepilogo' });
        return;
    }
    convIdsNuovi.forEach(convId => {
        const ownerAltro = proprietarioPerConvNuovi[convId];
        const label = nicknameMapNuovi[ownerAltro] || 'Utente';
        const numero = perConvNuovi[convId].length;
        CSBar.avvisa('chat-messaggio', {
            text: numero === 1 ? `${label}: nuovo messaggio` : `${label}: ${numero} nuovi messaggi`,
            group: 'chat-msg-' + convId,
            data: { conversazioneId: convId, ownerAltro, label },
        });
    });
}

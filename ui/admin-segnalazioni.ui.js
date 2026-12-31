// Admin, scheda Segnalazioni: i Caterpie (segnalazioni_bug), le conversazioni segnalate dalla chat
// (segnalazioni_chat) e gli errori che il sito manda da solo (errori_sito, sql/220). Qui si leggono, si copiano
// e si segnano gestite (sql/202). Una conversazione si legge solo se è stata segnalata: lo decide la RLS di
// "conversazioni" e "messaggi".

const SEGN_TABELLE = { bug: 'segnalazioni_bug', chat: 'segnalazioni_chat', errore: 'errori_sito' };
const SEGN_TITOLI = { bug: '🐛 Caterpie', chat: '💬 Conversazione segnalata', errore: '⚠️ Errore del sito' };
const SEGN_MAX_MESSAGGI = 100;
let _segnRighe = [];
let _segnNomi = {};
let _segnVista = 'aperte';

function _segnNome(id) {
    return _segnNomi[id] || (id ? String(id).slice(0, 8) + '…' : '—');
}

// il nome si tocca e apre la scheda dell'utente
function _segnNomeHtml(id) {
    return `<button class="sg-nome" data-azione="utente" data-utente="${escAttr(id)}" title="Apri la scheda di ${escAttr(_segnNome(id))}">${escAttr(_segnNome(id))}</button>`;
}

// "Chrome su Windows" dal testo lungo del browser, che resta intero nel testo copiato
function _segnDispositivo(ua) {
    const t = String(ua || '');
    const sistema = /iPad/.test(t) ? 'iPad' : /iPhone/.test(t) ? 'iPhone' : /Android/.test(t) ? 'Android'
        : /Windows/.test(t) ? 'Windows' : /Mac OS X/.test(t) ? 'Mac' : /Linux/.test(t) ? 'Linux' : '';
    const browser = /Edg(A|iOS)?\//.test(t) ? 'Edge' : /OPR\//.test(t) ? 'Opera' : /SamsungBrowser\//.test(t) ? 'Samsung Internet'
        : /(Chrome|CriOS)\//.test(t) ? 'Chrome' : /(Firefox|FxiOS)\//.test(t) ? 'Firefox' : /Safari\//.test(t) ? 'Safari' : '';
    return [browser, sistema].filter(Boolean).join(' su ');
}

// il nome della pagina come lo legge l'utente: lo stesso elenco dei "Lavori in corso"
function _segnPagina(id) {
    if (!id) return '';
    const altre = { home: 'Home', prezziagg: 'Prezzi aggiornati' };
    const voce = WIP_BERSAGLI.find(v => v[0] === id);
    return altre[id] || (voce ? voce[1].replace(/ \(.*\)$/, '') : id);
}

function _segnContatore() {
    const n = _segnRighe.filter(r => !r.gestita_il).length;
    const el = document.getElementById('count-segnalazioni');
    if (!el) return;
    el.textContent = String(n);
    el.classList.toggle('zero', !n);
}

async function caricaSegnalazioni() {
    const cont = document.getElementById('segnalazioni-list');
    if (!cont) return;
    const [bug, chat, errori, utenti] = await Promise.all([
        adminSegnalazioni(SEGN_TABELLE.bug), adminSegnalazioni(SEGN_TABELLE.chat), adminSegnalazioni(SEGN_TABELLE.errore), adminListaUtentiPerFiltro(),
    ]);
    const errore = bug.error || chat.error;
    if (errore) {
        cont.innerHTML = `<div class="empty-state">Errore: ${escAttr(errore.message)}</div>`;
        return;
    }
    // con chi parlava chi ha segnalato
    const idConversazioni = [...new Set((chat.data || []).map(r => r.conversazione_id))];
    const { data: conversazioni } = idConversazioni.length ? await adminConversazioniSegnalate(idConversazioni) : { data: [] };
    const altro = (r) => {
        const c = (conversazioni || []).find(x => x.id === r.conversazione_id);
        return c ? (c.owner_a === r.segnalato_da ? c.owner_b : c.owner_a) : null;
    };
    _segnNomi = Object.fromEntries((utenti.data || []).map(u => [u.id, u.username]));
    _segnRighe = [
        ...(bug.data || []).map(r => ({ ...r, tipo: 'bug', chi: r.owner_id })),
        ...(chat.data || []).map(r => ({ ...r, tipo: 'chat', chi: r.segnalato_da, con: altro(r) })),
        ...(errori.data || []).map(r => ({ ...r, tipo: 'errore' })),
    ].sort((a, b) => new Date(b.creato_il) - new Date(a.creato_il));
    renderSegnalazioni();
}

function _segnCorpoBug(r) {
    const dove = [_segnPagina(r.pagina) && 'pagina ' + _segnPagina(r.pagina), _segnDispositivo(r.browser), r.schermo && String(r.schermo).replace('x', '×')];
    return `
        <div class="sg-testo">${escAttr(r.descrizione)}</div>
        <div class="meta">${escAttr(dove.filter(Boolean).join(' · '))}</div>
        ${r.log_diagnostico ? `<details class="sg-log"><summary>Log diagnostico</summary><pre>${escAttr(r.log_diagnostico)}</pre></details>` : ''}`;
}

function _segnCorpoChat(r) {
    return `
        ${r.motivo ? `<div class="sg-testo">${escAttr(r.motivo)}</div>` : '<div class="meta">Nessun motivo scritto.</div>'}
        <button class="btn-small btn-ghost sg-apri" data-azione="messaggi">Leggi i messaggi</button>
        <div class="sg-messaggi" hidden></div>`;
}

function _segnCorpoErrore(r) {
    const dove = [_segnPagina(r.pagina) && 'pagina ' + _segnPagina(r.pagina), _segnDispositivo(r.browser)];
    return `
        <div class="sg-testo">${escAttr(r.messaggio)}</div>
        <div class="meta">${escAttr(dove.filter(Boolean).join(' · '))}</div>
        ${r.dove ? `<details class="sg-log"><summary>Punto del codice</summary><pre>${escAttr(r.dove)}</pre></details>` : ''}`;
}

const _segnChiEQuando = (r) => r.tipo === 'errore'
    ? `${r.volte === 1 ? 'una volta' : `${r.volte} volte`}, l'ultima ${fmtData(r.ultima_volta)}`
    : `${r.tipo === 'chat' ? 'da ' : ''}${_segnNomeHtml(r.chi)}${r.con ? ', con ' + _segnNomeHtml(r.con) : ''} · ${fmtData(r.creato_il)}`;

function renderSegnalazioni() {
    _segnContatore();
    const aperte = _segnRighe.filter(r => !r.gestita_il);
    const gestite = _segnRighe.filter(r => r.gestita_il);
    document.getElementById('segnalazioni-filtri').innerHTML = [['aperte', 'Da gestire', aperte], ['gestite', 'Gestite', gestite]]
        .map(([id, nome, righe]) => `<button class="ash-chip${_segnVista === id ? ' on' : ''}" data-clic="segnalazioniVista" data-arg="${id}">${nome} ${righe.length}</button>`).join('');

    const cont = document.getElementById('segnalazioni-list');
    const elenco = _segnVista === 'gestite' ? gestite : aperte;
    if (elenco.length === 0) {
        cont.innerHTML = `<div class="empty-state">${_segnVista === 'gestite' ? 'Nessuna segnalazione gestita.' : 'Nessuna segnalazione da gestire.'}</div>`;
        return;
    }
    cont.innerHTML = elenco.map(r => `
        <div class="rq-card row" data-tipo="${r.tipo}" data-id="${escAttr(r.id)}">
            <div class="main">
                <div class="name">${SEGN_TITOLI[r.tipo]}</div>
                <div class="meta mono">${_segnChiEQuando(r)}${r.gestita_il ? ' · gestita il ' + fmtData(r.gestita_il) : ''}</div>
                ${{ bug: _segnCorpoBug, chat: _segnCorpoChat, errore: _segnCorpoErrore }[r.tipo](r)}
            </div>
            <div class="rq-azioni">
                ${r.tipo !== 'chat' ? '<button class="btn-small btn-ghost" data-azione="copia">📋 Copia</button>' : ''}
                ${r.gestita_il
                    ? '<button class="btn-small btn-ghost" data-azione="riapri">Riapri</button>'
                    : '<button class="btn-small btn-approve" data-azione="gestita">✔ Gestita</button>'}
            </div>
        </div>`).join('');
}

function segnalazioniVista(vista) {
    _segnVista = vista;
    renderSegnalazioni();
}

function _segnTestoDaCopiare(r) {
    if (r.tipo === 'errore') {
        return `Errore del sito, visto ${r.volte} volt${r.volte === 1 ? 'a' : 'e'}, l'ultima ${fmtData(r.ultima_volta)}\n${r.messaggio}\n`
            + `Pagina: ${r.pagina}\nBrowser: ${r.browser}\nVersione del sito: ${r.versione}\n\n${r.dove || ''}`;
    }
    return `Caterpie di ${_segnNome(r.chi)}, ${fmtData(r.creato_il)}\n`
        + `Pagina: ${r.pagina ? _segnPagina(r.pagina) + ' (' + r.pagina + ')' : 'non nota'}\n`
        + `Browser: ${r.browser || 'non noto'}\nSchermo: ${r.schermo || 'non noto'}\n\n`
        + `Descrizione:\n${r.descrizione}\n\nLog diagnostico:\n${r.log_diagnostico || '(vuoto)'}`;
}

async function _segnMostraMessaggi(r, scheda, bottone) {
    const box = scheda.querySelector('.sg-messaggi');
    if (!box.hidden) { box.hidden = true; bottone.textContent = 'Leggi i messaggi'; return; }
    bottone.disabled = true;
    const { data, error } = await adminMessaggiSegnalati(r.conversazione_id, SEGN_MAX_MESSAGGI);
    bottone.disabled = false;
    if (error) { mostraStatus('Errore: ' + error.message, false); return; }
    const messaggi = [...(data || [])].reverse();
    box.innerHTML = messaggi.length === 0
        ? '<div class="meta">Nessun messaggio in questa conversazione.</div>'
        : (messaggi.length === SEGN_MAX_MESSAGGI ? `<div class="meta">Gli ultimi ${SEGN_MAX_MESSAGGI} messaggi.</div>` : '')
            + messaggi.map(m => `
                <div class="sg-msg${m.mittente_id === r.chi ? ' di-chi-segnala' : ''}">
                    <div class="meta"><b>${escAttr(_segnNome(m.mittente_id))}</b> · ${fmtData(m.creato_il)}${m.richiesta_etichetta ? ' · ' + escAttr(m.richiesta_etichetta) : ''}</div>
                    <div class="sg-testo">${escAttr(m.testo)}</div>
                </div>`).join('');
    box.hidden = false;
    bottone.textContent = 'Nascondi i messaggi';
}

async function _segnSegna(r, gestita, bottone) {
    bottone.disabled = true;
    const quando = gestita ? new Date().toISOString() : null;
    const { data, error } = await adminSegnalazioneGestita(SEGN_TABELLE[r.tipo], r.id, quando);
    if (error || !data || data.length === 0) {
        mostraStatus('Errore: ' + (error ? error.message : 'segnalazione non aggiornata.'), false);
        bottone.disabled = false;
        return;
    }
    r.gestita_il = quando;
    renderSegnalazioni();
    mostraStatus(gestita ? 'Segnalazione gestita.' : 'Segnalazione riaperta.', true);
    await adminRegistraAzione(gestita ? 'segnalazione_gestita' : 'segnalazione_riaperta', r.chi || null, { tipo: r.tipo, segnalazione_id: r.id });
    caricaLogAdmin();
}

document.getElementById('segnalazioni-list').addEventListener('click', async (ev) => {
    const bottone = ev.target.closest('button[data-azione]');
    if (!bottone) return;
    const scheda = bottone.closest('.rq-card');
    const r = _segnRighe.find(x => x.tipo === scheda.dataset.tipo && String(x.id) === scheda.dataset.id);
    if (!r) return;
    const azione = bottone.dataset.azione;
    if (azione === 'utente') apriModaleUtente(bottone.dataset.utente);
    if (azione === 'messaggi') await _segnMostraMessaggi(r, scheda, bottone);
    if (azione === 'gestita') await _segnSegna(r, true, bottone);
    if (azione === 'riapri') await _segnSegna(r, false, bottone);
    if (azione === 'copia') {
        try {
            await navigator.clipboard.writeText(_segnTestoDaCopiare(r));
            mostraStatus(r.tipo === 'errore' ? 'Copiato: errore, pagina, browser e punto del codice.' : 'Copiata: descrizione, pagina, browser e log.', true);
        } catch (_) { mostraStatus('Non riesco a copiare: apri il log e copialo a mano.', false); }
    }
});

registraAzioni({ segnalazioniVista: (id) => segnalazioniVista(id) });

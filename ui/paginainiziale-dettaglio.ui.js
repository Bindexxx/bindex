// Home: apertura e chiusura del dettaglio di un widget.

const DURATA_ANIMAZIONE_DETTAGLIO_MS = 300;
let _chiusuraDettaglioTimeout = null;

function _impostaOrigineAnimazione(container, evt) {
    const rect = _rettangoloPaginaSottoBarra() || { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
    const x = (evt && evt.clientX ? evt.clientX : rect.left + rect.width / 2) - rect.left;
    const y = (evt && evt.clientY ? evt.clientY : rect.top + rect.height / 2) - rect.top;
    container.style.setProperty('--pokeball-x', x + 'px');
    container.style.setProperty('--pokeball-y', y + 'px');
}

// Con una pagina aperta la barra le sta sopra: passa in uno strato fuori da #phoneScreen, nello stesso punto.
function _csbSopraPagina(sopra) {
    const barra = document.querySelector('.csb-root');
    const schermo = document.getElementById('phoneScreen');
    if (!barra || !schermo) return;
    if (!sopra) {
        if (barra.parentElement !== schermo) schermo.appendChild(barra);
        return;
    }
    let strato = document.getElementById('csbHeadsFuori');
    if (!strato) {
        strato = document.createElement('div');
        strato.id = 'csbHeadsFuori';
        document.body.appendChild(strato);
    }
    const r = schermo.getBoundingClientRect();
    strato.style.left = r.left + 'px';
    strato.style.top = r.top + 'px';
    strato.style.width = r.width + 'px';
    strato.style.height = r.height + 'px';
    strato.style.borderRadius = getComputedStyle(schermo).borderRadius;
    strato.classList.toggle('csb-solo-supabase', schermo.classList.contains('csb-solo-supabase'));
    if (barra.parentElement !== strato) strato.appendChild(barra);
}
window.addEventListener('resize', () => {
    if (document.body.classList.contains('phone-detail-open')) _csbSopraPagina(true);
});

// Con una pagina aperta la Home è coperta: esce dal giro del tasto Tab, che riparte dalla pagina.
// Chiudendo la pagina si torna sulla tessera da cui la si era aperta.
let _tesseraDiPartenza = null;
function _cursoreNellaPagina() {
    const home = document.getElementById('phonePagineWrap');
    if (home && !home.inert) {
        const tessera = document.activeElement && document.activeElement.closest('.widget-tile');
        _tesseraDiPartenza = tessera ? tessera.dataset.widgetId : null;
        home.inert = true;
    }
    const pagina = document.querySelector('.view-section.active');
    if (!pagina || pagina.contains(document.activeElement)) return;
    pagina.tabIndex = -1;
    pagina.focus({ preventScroll: true });
}
function _cursoreNellaHome() {
    const tessera = [...document.querySelectorAll('.widget-tile')].find(t => t.dataset.widgetId === _tesseraDiPartenza);
    _tesseraDiPartenza = null;
    if (tessera && !document.body.classList.contains('phone-detail-open')) tessera.focus({ preventScroll: true });
}

// Le finestre grandi come la pagina sono parte di quella da cui si aprono: cambiando pagina le resterebbero sopra.
function _chiudiFinestreDellaPagina() {
    document.querySelectorAll('.modal-overlay.nello-schermo').forEach(f => { f.style.display = 'none'; });
}

async function apriDettaglioWidget(tabId, evt) {
    clearTimeout(_chiusuraDettaglioTimeout);

    const wip = (typeof _wipVerifica === 'function') ? (_wipVerifica('widget', tabId) || _wipVerifica('pagina', tabId)) : null;
    if (wip) {
        const ehAdmin = (typeof _impostazioniControllaAdmin === 'function') ? await _impostazioniControllaAdmin() : false;
        const procedi = await _wipMostraBlocco(wip, ehAdmin);
        if (!procedi) return;
    }

    bustinaFerma();   // la sua finestra sta sopra a tutte le pagine
    _chiudiFinestreDellaPagina();
    const pagina = PAGINE[tabId] ? tabId : 'visualizzazione';      // un nome che non c'è più apre la Collezione
    document.querySelectorAll('.view-section').forEach(sec => sec.classList.toggle('active', sec.id === pagina));
    document.body.classList.add('phone-detail-open');
    _csbSopraPagina(true);

    const _btnFisico = document.getElementById('btnFisicoTelefono');
    if (_btnFisico && _btnFisico.parentElement !== document.body) {
        document.body.appendChild(_btnFisico);
        _btnFisico.classList.add('a-schermo-intero');
    }

    const container = document.querySelector('.container');
    _impostaOrigineAnimazione(container, evt);
    container.classList.add('container-visibile');
    _posizionaContainerNelloSchermo();
    requestAnimationFrame(() => container.classList.add('container-aperto'));
    _cursoreNellaPagina();
    _beep(880, 70);
    _aggiornaTastoFisico();
    if (typeof paRegistra === 'function') paRegistra(tabId);   // pagine aperte (ui/pagine-aperte.ui.js)

    // Per ultima, quando la pagina ha già la sua larghezza: su PC e su telefono si disegna in modo diverso.
    const caricata = PAGINE[pagina]();
    if (pagina === 'binder') {      // chi lo apre prosegue da qui, con un binder o una carta: serve l'elenco
        try {
            await caricata;
        } catch (e) {
            console.error('apriDettaglioWidget: errore caricando i binder:', e);
        }
    }
}

function toggleImpostazioniBarra(evt) {
    if (!evt) {
        const g = document.querySelector('[data-csb="settings"]');
        if (g) { const r = g.getBoundingClientRect(); evt = { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }; }
    }
    const impostazioniAperte = document.body.classList.contains('phone-detail-open')
        && document.getElementById('impostazioni')?.classList.contains('active');
    if (impostazioniAperte) {
        const container = document.querySelector('.container');
        if (container) _impostaOrigineAnimazione(container, evt);
        chiudiDettaglioWidget();
        return;
    }
    apriDettaglioWidget('impostazioni', evt);
}

function chiudiDettaglioWidget() {
    bustinaFerma();
    _chiudiFinestreDellaPagina();
    const container = document.querySelector('.container');
    if (container) container.classList.remove('container-aperto');
    _beep(440, 70);
    document.body.classList.remove('phone-detail-open');
    const home = document.getElementById('phonePagineWrap');
    if (home) home.inert = false;
    _aggiornaTastoFisico();

    clearTimeout(_chiusuraDettaglioTimeout);
    _chiusuraDettaglioTimeout = setTimeout(() => {
        if (container) container.classList.remove('container-visibile');
        document.querySelector('.view-section.active')?.classList.remove('active');      // sulla home non c'è nessuna pagina aperta
        const btnFisico = document.getElementById('btnFisicoTelefono');
        const frameBox = document.getElementById('phoneFrameBox');
        if (btnFisico && frameBox && btnFisico.parentElement !== frameBox) {
            frameBox.appendChild(btnFisico);
            btnFisico.classList.remove('a-schermo-intero');
        }
        _csbSopraPagina(false);
        Promise.resolve(renderWidgetHome()).then(_cursoreNellaHome);
    }, DURATA_ANIMAZIONE_DETTAGLIO_MS);
}

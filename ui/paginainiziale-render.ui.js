// Home: lettura e disegno delle tessere.
// Sono due cose separate: renderWidgetHome() legge le anteprime dei widget e poi disegna; _disegnaHome() usa quelle già
// lette, senza chiedere niente al database, e riscrive solo le tessere cambiate.

const _WIDGET_SU_CARTE = new Set([
    'visualizzazione', 'carte_recenti', 'valore_collezione', 'variazione_valore', 'doppioni', 'location',
    'prezzi', 'prezzi_recenti', 'primo_piano', 'ultima_carta', 'wishlist_obiettivi', 'suggerimento',
    'foto', 'set_completamento',
]);

// Ogni quanto si rileggono dal database le tessere quando la home si ridisegna da sola (ogni 15 secondi): i dati che
// cambiano per mano di altri circa ogni minuto, gli altri ogni 5. Con un'azione, o tornando da una pagina, si rilegge subito.
const _WIDGET_RILETTURA_MS = {
    inserimento: 50000, richieste: 50000, suggerimento: 50000,
    binder: 290000, scaffali: 290000, condividi: 290000, foto: 290000,
    missioni: 290000, achievement: 290000, bustina: 290000, polvere: 290000,
};
const _anteprimeLette = new Map();   // id del widget → { quando, vale, anteprima }

function _anteprimaWidget(id, w) {
    const def = CATALOGO_WIDGET[id], ogni = _WIDGET_RILETTURA_MS[id];
    if (!ogni) return def.preview(w);
    const letta = _anteprimeLette.get(id);
    if (letta && Date.now() - letta.quando < letta.vale) return letta.anteprima;
    const nuova = { quando: Date.now(), vale: 10000, anteprima: Promise.resolve(def.preview(w)) };   // in corso: la usa anche "Centro operativo"
    _anteprimeLette.set(id, nuova);
    nuova.anteprima.then(a => {
        nuova.vale = a.righe[0] === '—' ? 0 : ogni;      // quelle non riuscite si rifanno al prossimo giro
    }, () => { nuova.vale = 0; });
    return nuova.anteprima;
}

// Le tessere della home, per instanceId.
const _TESSERA_IN_ATTESA = { righe: ['—'] };
const _anteprimeHome = new Map();       // l'anteprima da disegnare: finché non arriva la nuova resta la vecchia
const _anteprimeInArrivo = new Map();   // le letture non ancora finite

let _renderHomeInCorso = null;
let _renderHomeAccodato = null;
let _homeDisegnata = false;
let _homeScritta = {};                  // { schema, tessere }: l'HTML dell'ultimo disegno
let _pagineHome = [];                   // le tessere come si vedono, pagina per pagina (voci di _layoutWidget)

// Dal prossimo disegno si rileggono le tessere dette, oppure tutte: anche quelle che si stanno già leggendo.
function homeRileggi(...tessere) {
    const quali = tessere.length ? tessere : Object.keys(CATALOGO_WIDGET);
    quali.forEach(id => _anteprimeLette.delete(id));
    (_layoutWidget || []).filter(w => quali.includes(w.id)).forEach(w => _anteprimeInArrivo.delete(w.instanceId));
    if (!tessere.length) _contaCodaErroriScaduto();
}

// Sono cambiati i colori, le scritte o la misura, non i dati.
function homeRidisegna() {
    if (_homeDisegnata) _disegnaHome();
}

const _homeInVista = () => !_editModeWidget && !document.body.classList.contains('phone-detail-open');

// daSola: la home si aggiorna senza che tu abbia fatto niente (orologio, prezzi o rarità arrivati nel frattempo), solo se la
// si sta guardando. Altrimenti si riscrivono tutte le tessere, anche uguali: così si riprovano le foto che mancano.
function renderWidgetHome({ daSola = false } = {}) {
    if (daSola && !_homeInVista()) return Promise.resolve();
    if (!daSola) {
        homeRileggi();
        _homeScritta = {};
    }
    if (_renderHomeInCorso) {
        _renderHomeAccodato ||= _renderHomeInCorso.catch(() => {}).then(() => {
            _renderHomeAccodato = null;
            return renderWidgetHome({ daSola: true });
        });
        return _renderHomeAccodato;
    }
    _renderHomeInCorso = _leggiHome().finally(() => { _renderHomeInCorso = null; });
    return _renderHomeInCorso;
}

async function _leggiHome() {
    if (!_layoutWidget) await _caricaLayoutWidget();
    const letture = _layoutWidget.filter(w => w.visibile).map(_leggiTessera);
    await Promise.race([Promise.all(letture), _ballAttendi(1500)]);      // chi è lento non fa aspettare gli altri
    _disegnaHome();
}

function _leggiTessera(w) {
    const chi = w.instanceId;
    if (_WIDGET_SU_CARTE.has(w.id) && _carteNonCaricate()) return _anteprimeHome.delete(chi);      // senza le carte direbbe zero
    if (_anteprimeInArrivo.has(chi)) return _anteprimeInArrivo.get(chi);
    const lettura = (async () => _anteprimaWidget(w.id, w))().catch(e => {
        console.error(`Tessera ${w.id}:`, e);
        return _TESSERA_IN_ATTESA;
    }).then(anteprima => {
        if (_anteprimeInArrivo.get(chi) === lettura) _anteprimeInArrivo.delete(chi);
        else if (_anteprimeHome.has(chi)) return;      // intanto se n'è chiesta una più nuova
        _anteprimeHome.set(chi, anteprima);
        if (!_renderHomeInCorso) _disegnaHome();       // in ritardo: la home è già disegnata
    });
    _anteprimeInArrivo.set(chi, lettura);
    return lettura;
}

function _disegnaHome() {
    const cont = document.getElementById('phoneWidgetPagine');
    const misura = _misuraPaginaWidget();
    _pagineHome = _impaginaHome(misura);
    const tessere = _pagineHome.flat().map(w => _tesseraHtml(w, misura));
    const schema = JSON.stringify([_editModeWidget, _pagineHome.map(p => p.map(w => w.instanceId))]);

    if (schema === _homeScritta.schema) {
        cont.querySelectorAll('.widget-tile').forEach((el, i) => {
            if (tessere[i] !== _homeScritta.tessere[i]) el.outerHTML = tessere[i];
        });
    } else {
        const pagina = (dentro, sotto = '') => `<div class="widget-pagina"><div class="widget-griglia ball-ui${_editModeWidget ? ' in-modifica-widget' : ''}">${dentro}</div>${sotto}</div>`;
        let i = 0;
        const pagine = _pagineHome.map(p => pagina(p.map(() => tessere[i++]).join('')));
        if (_editModeWidget) pagine.push(pagina('', '<div class="widget-pagina-vuota">Pagina vuota<br><small>spingi qui un widget con la freccia ›</small></div>'));
        else if (!pagine.length) pagine.push(pagina(''));

        const dove = cont.scrollLeft;
        cont.innerHTML = pagine.join('');
        _segnaPaginaWidget(Math.min(_paginaWidgetCorrente, pagine.length - 1));
        cont.scrollLeft = Math.min(dove, _paginaWidgetCorrente * cont.clientWidth);
    }
    _homeScritta = { schema, tessere };

    if (!_homeDisegnata) {
        _homeDisegnata = true;
        cont.querySelectorAll('.widget-tile').forEach((el, i) => {
            el.classList.add('widget-tile-entrata');
            el.style.animationDelay = `${Math.min(i * 45, 400)}ms`;
        });
        setTimeout(_ballGiraSemaforo, 900);
    }
    _segnaModifica();
    _potaContenutoFuoriTessera();
}

function _tesseraHtml(w, misura) {
    const def = CATALOGO_WIDGET[w.id], anteprima = _anteprimeHome.get(w.instanceId) || _TESSERA_IN_ATTESA;
    const posto = _tagliaEffettiva(w, misura);
    // Su un telefono le colonne sono meno di sei: il contenuto si sceglie come se ci fossero tutte.
    const aspetto = _tagliaEffettiva(w, { ...misura, colonne: Math.max(misura.colonne, COLONNE_GRIGLIA_WIDGET) });
    const solaPalla = _soloPokeball(aspetto);

    const azioni = prefBadgeWidgetGet() ? Number(anteprima.azioni) || 0 : 0;
    const badge = azioni > 0 ? `<div class="widget-badge">${azioni > 99 ? '99+' : azioni}</div>` : '';
    const inciso = !solaPalla && aspetto.col <= 4 && aspetto.row <= 2 && prefScritteBallGet() ? def.breve || def.titolo : '';
    const sfera = _ballSfera(_ballSvgCache(def.emblema, inciso), badge, solaPalla);

    let corpo;
    if (anteprima.foto) corpo = `<div class="ball-slot-blocco ball-slot-foto">${anteprima.foto}</div>`;
    else if (solaPalla) corpo = sfera;
    else if (aspetto.col === 3 && aspetto.row === 2) {
        corpo = `${sfera}
            <div class="widget-tile-testo">
                <div class="widget-tile-titolo">${def.titolo}</div>
                <div class="widget-tile-righe">${escapeHtml(anteprima.righe[0])}</div>
            </div>`;
    } else {
        const { inline, blocco } = _ballCorpoWidget(w.id, anteprima);
        corpo = `
            <div class="ball-testa">
                ${sfera}
                <div class="ball-slot-inline"><p class="ball-k-tit">${def.titolo}</p>${inline}</div>
            </div>
            ${blocco ? `<div class="ball-slot-blocco">${blocco}</div>` : ''}`;
    }

    const classi = ['widget-tile', _formaWidget(aspetto), anteprima.stato && `widget-tile-${anteprima.stato}`,
        anteprima.foto ? 'widget-tile-foto' : solaPalla && 'widget-tile-mini'].filter(Boolean).join(' ');
    const apre = _editModeWidget ? '' : ` role="link" tabindex="0" aria-label="${escapeHtml([def.titolo, ...anteprima.righe].join(', '))}" onclick="_eseguiAzioneWidget('${w.instanceId}', event)"`;
    return `
        <div class="${classi}" style="grid-column:span ${posto.col};grid-row:span ${posto.row}" data-widget-id="${w.instanceId}"${apre}>
            ${_editModeWidget ? _comandiTessera(w) : ''}
            <div class="tile-tinta"></div><div class="tile-alone"></div>
            ${corpo}
        </div>`;
}

function _comandiTessera(w) {
    const id = w.instanceId, pagina = _pagineHome.findIndex(p => p.includes(w)), vicini = _pagineHome[pagina], posto = vicini.indexOf(w);
    const voce = (azione, icona, testo, spenta) => `<button type="button" onclick="${azione}"${spenta ? ' disabled' : ''}><i class="fa-solid ${icona}"></i> ${testo}</button>`;
    return `
        <div class="widget-edit-controls">
            <button type="button" class="widget-edit-remove" onclick="_nascondiWidget('${id}')" title="Rimuovi dalla home"><i class="fa-solid fa-xmark"></i></button>
            <button type="button" onclick="_toggleMenuSpostaWidget('${id}', event)" title="Sposta"><i class="fa-solid fa-ellipsis-vertical"></i></button>
        </div>
        <div class="widget-menu-sposta">
            ${voce(`_spostaWidgetNellaPagina('${id}', -1)`, 'fa-arrow-up', 'Sposta su', posto === 0)}
            ${voce(`_spostaWidgetNellaPagina('${id}', 1)`, 'fa-arrow-down', 'Sposta giù', posto === vicini.length - 1)}
            ${voce(`_spostaWidgetInPagina('${id}', -1)`, 'fa-chevron-left', 'Pagina precedente', pagina === 0)}
            ${voce(`_spostaWidgetInPagina('${id}', 1)`, 'fa-chevron-right', 'Pagina successiva')}
            ${CATALOGO_WIDGET[w.id].multiIstanza ? voce(`_apriRicercaCartaVetrina('${id}')`, 'fa-star', 'Cambia carta') : ''}
        </div>
        <div class="widget-resize-handle" title="Trascina per ridimensionare"><i class="fa-solid fa-up-right-and-down-left-from-center"></i></div>`;
}

// Quello che non sta tutto dentro la tessera si nasconde: meglio una riga in meno che una riga tagliata.
function _potaContenutoFuoriTessera() {
    const cont = document.getElementById('phoneWidgetPagine');
    const nascondi = (el) => el.classList.add('ball-fuori');
    cont.querySelectorAll('.ball-fuori').forEach(el => el.classList.remove('ball-fuori'));
    cont.querySelectorAll('.ball-slot-blocco').forEach(blocco => {
        const tessera = blocco.closest('.widget-tile');
        const fondo = tessera.getBoundingClientRect().bottom - parseFloat(getComputedStyle(tessera).paddingBottom) + 1;
        // prima dentro gli elenchi, poi il blocco: una riga in meno può fare posto al pulsante che la segue
        [...blocco.querySelectorAll('.ball-strip-fill, .ball-cov-fill, .ball-ul, .ball-co, .ball-gruppo, .ball-ins, .ball-prz'), blocco].forEach(elenco => {
            const voci = [...elenco.children].filter(v => !v.matches('.pp-wrap'));      // «In primo piano» sporge apposta
            let quante = voci.findIndex(v => v.getBoundingClientRect().bottom > fondo);
            if (quante < 0) return;
            if (quante && voci[quante - 1].matches('.ball-co-sez, .ball-gruppo > .ball-k-lab')) quante--;      // un titolo senza più voci
            voci.slice(quante).forEach(nascondi);
            if (!quante && elenco !== blocco) nascondi(elenco);
        });
        blocco.querySelectorAll('.ball-strip, .ball-cov, .ball-th, .ball-medaglie').forEach(fila => {
            const destra = fila.getBoundingClientRect().right + 1;
            [...fila.children].filter(v => v.getBoundingClientRect().right > destra).forEach(nascondi);
        });
    });
}

let _tesseraToccata = null;             // quella di cui si aspetta l'animazione

async function _eseguiAzioneWidget(instanceId, evt) {
    if (_tesseraToccata === instanceId) return;
    _tesseraToccata = instanceId;
    const punto = { clientX: evt.clientX, clientY: evt.clientY };
    await Promise.race([_ballGiocaCattura(evt.currentTarget).catch(() => {}), _ballAttendi(4000)]);
    if (_tesseraToccata !== instanceId) return;      // intanto si è toccato altro: vale quello
    _tesseraToccata = null;
    const w = _layoutWidget.find(x => x.instanceId === instanceId);
    if (!w || _editModeWidget || document.body.classList.contains('phone-detail-open')) return;
    const def = CATALOGO_WIDGET[w.id];
    _registraAperturaWidget(w.id);
    if (def.azione) def.azione(await _anteprimaWidget(w.id, w), punto, w);
    else apriDettaglioWidget(def.tab || w.id, punto);
}

async function _registraAperturaWidget(id) {
    try {
        const userId = await authGetUserId();
        if (userId) await missioniAperturaWidgetRegistra(userId, id);
    } catch (e) { console.error('[missioni] registrazione apertura widget:', e); }
}

function _nascondiWidget(instanceId) {
    const w = _layoutWidget.find(x => x.instanceId === instanceId);
    if (CATALOGO_WIDGET[w.id].multiIstanza) _layoutWidget.splice(_layoutWidget.indexOf(w), 1);
    else w.visibile = false;
    _salvaLayoutWidget();
    _disegnaHome();
}

function _apriPickerAggiungiWidget() {
    const voce = (id, testo) => `
        <div class="widget-picker-riga" role="button" tabindex="0" onclick="_aggiungiWidget('${id}')">
            <i class="fa-solid ${CATALOGO_WIDGET[id].icona}"></i> ${testo}
        </div>`;
    const multipli = Object.keys(CATALOGO_WIDGET).filter(id => CATALOGO_WIDGET[id].multiIstanza);
    const nascosti = _layoutWidget.filter(w => !w.visibile && !multipli.includes(w.id));
    document.getElementById('widgetPickerLista').innerHTML =
        multipli.map(id => voce(id, `Aggiungi ${CATALOGO_WIDGET[id].titolo}`)).join('') + nascosti.map(w => voce(w.id, CATALOGO_WIDGET[w.id].titolo)).join('');
    document.getElementById('widgetPickerModal').style.display = 'flex';
}

function _chiudiPickerAggiungiWidget() {
    document.getElementById('widgetPickerModal').style.display = 'none';
}

// Il widget aggiunto va in fondo alla pagina che si sta guardando, così gli altri restano dove sono.
function _aggiungiWidget(id) {
    const def = CATALOGO_WIDGET[id];
    const w = (!def.multiIstanza && _layoutWidget.find(x => x.id === id)) || _voceLayout(id);
    if (w.size === TAGLIA_BASE_WIDGET) w.size = def.tagliaDefault || TAGLIA_BASE_WIDGET;
    w.visibile = true;
    w.pagina = _paginaWidgetCorrente;
    _layoutWidget = [..._layoutWidget.filter(x => x !== w), w];
    _salvaLayoutWidget();
    _chiudiPickerAggiungiWidget();
    _disegnaHome();
    _vaiAllaPaginaDi(w);
    _leggiTessera(w);
    if (def.multiIstanza) _apriRicercaCartaVetrina(w.instanceId);
}

function toggleModificaWidgetHome() {
    _editModeWidget = !_editModeWidget;
    _menuSpostaWidgetApertoId = null;
    document.body.classList.toggle('home-in-modifica', _editModeWidget);
    _disegnaHome();
    if (!_editModeWidget) renderWidgetHome();
}

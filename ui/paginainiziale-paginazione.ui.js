// Home: le pagine e il posto delle tessere.

let _paginaWidgetCorrente = 0;

// Quante celle stanno in una pagina e quanto sono grandi. Dagli stili calcolati, che non risentono delle animazioni.
function _misuraPaginaWidget() {
    const griglia = getComputedStyle(document.querySelector('.widget-griglia')), pagina = getComputedStyle(document.querySelector('.widget-pagina'));
    const px = (valore) => parseFloat(valore) || 0;
    const cella = px(griglia.gridAutoRows), spazio = px(griglia.rowGap), larghezza = px(griglia.width);
    const altezza = px(pagina.height) - px(pagina.paddingTop) - px(pagina.paddingBottom);
    const quante = (lato) => Math.max(1, Math.floor((lato + spazio) / (cella + spazio)));
    return { colonne: quante(larghezza), righe: quante(altezza), cella, spazio, larghezza };
}

function _tagliaEffettiva(w, { colonne, righe }) {
    const { col, row } = _leggiTaglia(w.size);
    return { col: Math.min(col, colonne), row: Math.min(row, righe) };
}

// Riempie le pagine come fa la griglia del browser: riga per riga, senza tornare indietro. Chi non ci sta passa alla pagina dopo.
function _distribuisciWidgetInPagine(visibili, misura) {
    const { colonne, righe } = misura, pagine = [];
    let occupate, r, c;
    const nuovaPagina = () => {
        pagine.push([]);
        occupate = new Set();
        r = c = 0;
    };
    nuovaPagina();
    [...visibili].sort((a, b) => a.pagina - b.pagina).forEach(w => {
        const { col, row } = _tagliaEffettiva(w, misura);
        while (pagine.length <= w.pagina) nuovaPagina();
        let celle;
        do {
            if (c + col > colonne) { r++; c = 0; }
            if (r + row > righe) nuovaPagina();
            celle = Array.from({ length: col * row }, (_, i) => (r + Math.floor(i / col)) * colonne + c + i % col);
            c++;
        } while (celle.some(x => occupate.has(x)));
        celle.forEach(x => occupate.add(x));
        pagine[pagine.length - 1].push(w);
    });
    return pagine;
}

// Le tessere come si vedono, pagina per pagina. Le pagine rimaste vuote si chiudono.
function _impaginaHome(misura) {
    const visibili = _layoutWidget.filter(w => w.visibile), pagine = _distribuisciWidgetInPagine(visibili, misura);
    const nuove = visibili.map(w => pagine.slice(0, w.pagina).filter(p => p.length).length);
    if (visibili.some((w, i) => w.pagina !== nuove[i])) {
        visibili.forEach((w, i) => { w.pagina = nuove[i]; });
        _salvaLayoutWidget(false);
    }
    return pagine.filter(p => p.length);
}

const _paginaDi = (w) => _pagineHome.findIndex(p => p.includes(w));

// «Pagina precedente» e «successiva» si contano da dove la tessera si vede: può essere lì perché quella prima è piena.
function _spostaWidgetInPagina(instanceId, delta) {
    const w = _layoutWidget.find(x => x.instanceId === instanceId);
    w.pagina = _paginaDi(w) + delta;
    _salvaLayoutWidget();
    _disegnaHome();
    _vaiAllaPaginaDi(w);
}

function _spostaWidgetNellaPagina(instanceId, direzione) {
    const w = _layoutWidget.find(x => x.instanceId === instanceId), vicini = _pagineHome[_paginaDi(w)];
    _scambiaWidget(w, vicini[vicini.indexOf(w) + direzione]);
}

function _scambiaWidget(a, b) {
    const i = _layoutWidget.indexOf(a), j = _layoutWidget.indexOf(b);
    _layoutWidget[i] = b;
    _layoutWidget[j] = a;
    [a.pagina, b.pagina] = [b.pagina, a.pagina];
    _salvaLayoutWidget();
    _disegnaHome();
}

function _segnaPaginaWidget(indice) {
    const cambiata = indice !== _paginaWidgetCorrente;
    _paginaWidgetCorrente = indice;
    _aggiornaPuntiniPagine();
    if (cambiata) _aggiornaTastoFisico();
}

function _vaiAllaPaginaWidget(indice) {
    const cont = document.getElementById('phoneWidgetPagine');
    _segnaPaginaWidget(Math.max(0, Math.min(cont.children.length - 1, indice)));
    cont.scrollTo({ left: _paginaWidgetCorrente * cont.clientWidth, behavior: prefRiduciAnimazioniGet() ? 'auto' : 'smooth' });
}

function _vaiAllaPaginaDi(w) {
    if (_paginaDi(w) !== _paginaWidgetCorrente) _vaiAllaPaginaWidget(_paginaDi(w));
}

function _gestisciScrollPagineWidget() {
    const cont = document.getElementById('phoneWidgetPagine');
    const indice = Math.round(cont.scrollLeft / cont.clientWidth) || 0;
    if (indice !== _paginaWidgetCorrente) _segnaPaginaWidget(indice);
}

// Puntini e frecce sotto le pagine, se sono più d'una.
function _aggiornaPuntiniPagine() {
    const cont = document.getElementById('phoneWidgetPuntini'), pagine = document.getElementById('phoneWidgetPagine').children.length;
    const quanti = pagine > 1 ? pagine : 0;
    if (cont.querySelectorAll('.widget-puntino').length !== quanti) {
        const freccia = (delta, icona, nome) => `<button type="button" class="widget-pagina-freccia" onclick="_vaiAllaPaginaWidget(_paginaWidgetCorrente + ${delta})" aria-label="${nome}"><i class="fa-solid ${icona}"></i></button>`;
        const puntini = Array.from({ length: quanti }, (_, i) => `<button type="button" class="widget-puntino" onclick="_vaiAllaPaginaWidget(${i})" aria-label="Pagina ${i + 1}"></button>`);
        cont.innerHTML = quanti ? `${freccia(-1, 'fa-chevron-left', 'Pagina precedente')}<div class="widget-puntini-pillola">${puntini.join('')}</div>${freccia(1, 'fa-chevron-right', 'Pagina successiva')}` : '';
    }
    cont.querySelectorAll('.widget-puntino').forEach((el, i) => el.classList.toggle('attivo', i === _paginaWidgetCorrente));
    cont.querySelectorAll('.widget-pagina-freccia').forEach((el, i) => { el.disabled = _paginaWidgetCorrente === (i ? quanti - 1 : 0); });
}

// Le due pokéball ai lati della cornice: cerca e inserisci.
function _clickPokeballDecorativa(lato) {
    if (_editModeWidget || document.body.classList.contains('phone-detail-open')) return;
    if (lato === 'sinistra') apriRicercaGlobale();
    else apriDettaglioWidget('inserimento', null);
}

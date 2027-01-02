// Home in modifica: il menu delle tessere, lo spostamento e il ridimensionamento.

let _menuSpostaWidgetApertoId = null;

// La tessera che si sta tenendo: { w, dito, x, y, r, ridimensiona, attesa, fantasma, posti, sopra }.
// Gli ascolti stanno sul contenitore delle pagine, così le tessere si possono riscrivere anche mentre se ne trascina una.
let _presa = null;

function _toggleMenuSpostaWidget(instanceId, e) {
    e.stopPropagation();      // un clic altrove, anche su una voce, chiude il menu
    _menuSpostaWidgetApertoId = _menuSpostaWidgetApertoId === instanceId ? null : instanceId;
    _segnaModifica();
}

function _chiudiMenuSpostaWidget() {
    if (!_menuSpostaWidgetApertoId) return;
    _menuSpostaWidgetApertoId = null;
    _segnaModifica();
}

// Dopo ogni disegno: il menu aperto e la tessera che si sta tenendo. Il contenuto delle tessere non risponde ai clic.
function _segnaModifica() {
    const id = _presa && _presa.w.instanceId;
    document.querySelectorAll('#phoneWidgetPagine .in-modifica-widget .widget-tile').forEach(t => {
        const sua = t.dataset.widgetId === id;
        t.classList.toggle('widget-tile-nascosta', !!(sua && _presa.fantasma));
        t.classList.toggle('widget-tile-resizing', !!(sua && _presa.ridimensiona));
        t.querySelector('.widget-menu-sposta').classList.toggle('aperto', t.dataset.widgetId === _menuSpostaWidgetApertoId);
        [...t.children].forEach(el => { el.inert = !el.matches('.widget-edit-controls, .widget-menu-sposta, .widget-resize-handle'); });
    });
}

function _prendiTessera(e) {
    const tessera = e.target.closest('.in-modifica-widget .widget-tile');
    if (!tessera || _presa || e.button || e.target.closest('.widget-edit-controls, .widget-menu-sposta')) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    _presa = {
        w: _layoutWidget.find(x => x.instanceId === tessera.dataset.widgetId),
        dito: e.pointerId, x: e.clientX, y: e.clientY, r: tessera.getBoundingClientRect(),
        ridimensiona: !!e.target.closest('.widget-resize-handle'),
    };
    if (!_presa.ridimensiona) _presa.attesa = setTimeout(_mostraPeek, 480);
    _segnaModifica();
}

function _muoviTessera(e) {
    if (!_presa || e.pointerId !== _presa.dito) return;
    if (_presa.ridimensiona) _ridimensionaTessera(e);
    else _trascinaTessera(e);
}

function _lasciaTessera(e) {
    if (!_presa || e.pointerId !== _presa.dito) return;
    const { w, attesa, fantasma } = _presa;
    _presa = null;
    clearTimeout(attesa);
    _nascondiPeek();
    if (fantasma) {
        fantasma.remove();
        CSBar.vibra(6);
    }
    _segnaModifica();
    _vaiAllaPaginaDi(w);      // cambiando misura o posto può essere finita in un'altra pagina
}

function _ridimensionaTessera(e) {
    const { w, r } = _presa, misura = _misuraPaginaWidget(), colonne = Math.max(misura.colonne, COLONNE_GRIGLIA_WIDGET);
    const celle = (lato, passo, massimo) => Math.max(1, Math.min(massimo, Math.round((lato + misura.spazio / 2) / passo)));
    const size = _testoTaglia({
        col: celle(e.clientX - r.left, (misura.larghezza + misura.spazio) / colonne, colonne),
        row: celle(e.clientY - r.top, misura.cella + misura.spazio, misura.righe),
    });
    if (size === w.size) return;
    w.size = size;
    _salvaLayoutWidget();
    _disegnaHome();
}

function _trascinaTessera(e) {
    const dx = e.clientX - _presa.x, dy = e.clientY - _presa.y;
    if (!_presa.fantasma) {
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
        _sollevaTessera();
    }
    _presa.fantasma.style.transform = `translate(${dx}px, ${dy}px) scale(1.05)`;

    // Uno scambio solo per ogni tessera su cui si passa: ci vuole un'altra tessera sotto il dito perché ne parta un altro.
    const sopra = _tesseraSotto(e);
    if (sopra === _presa.sopra) return;
    _presa.sopra = sopra;
    if (!sopra || sopra === _presa.w.instanceId) return;
    const prima = _presa.posti;
    _scambiaWidget(_presa.w, _layoutWidget.find(x => x.instanceId === sopra));
    _presa.posti = _postiTessere();
    _presa.sopra = _tesseraSotto(e);
    if (_ballAnimazioniAttive()) _faiScivolare(prima);
}

// La tessera si stacca: la sua copia segue il dito e al suo posto resta il vuoto.
function _sollevaTessera() {
    clearTimeout(_presa.attesa);
    _nascondiPeek();
    CSBar.vibra(12);
    const { w, r } = _presa, fantasma = document.createElement('div');
    fantasma.className = 'widget-fantasma ball-ui in-modifica-widget';
    fantasma.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;
    fantasma.append(document.querySelector(`#phoneWidgetPagine [data-widget-id="${w.instanceId}"]`).cloneNode(true));
    document.body.append(fantasma);
    _presa.fantasma = fantasma;
    _presa.posti = _postiTessere();
    _segnaModifica();
}

// Il posto delle tessere della pagina che si vede, misurato prima che si muovano: durante le animazioni non farebbe testo.
function _postiTessere() {
    const pagina = document.getElementById('phoneWidgetPagine').children[_paginaWidgetCorrente];
    return new Map([...pagina.querySelectorAll('.widget-tile')].map(t => [t.dataset.widgetId, t.getBoundingClientRect()]));
}

function _tesseraSotto({ clientX: x, clientY: y }) {
    const [id] = [..._presa.posti].find(([, r]) => x >= r.left && x < r.right && y >= r.top && y < r.bottom) || [null];
    return id;
}

function _faiScivolare(prima) {
    const { w, posti } = _presa;
    document.querySelectorAll('#phoneWidgetPagine .widget-tile').forEach(t => {
        const da = prima.get(t.dataset.widgetId), a = posti.get(t.dataset.widgetId);
        if (!da || !a || t.dataset.widgetId === w.instanceId) return;
        const dx = da.left - a.left, dy = da.top - a.top;
        if (dx || dy) t.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 220, easing: 'ease' });
    });
}

// Tenendo premuta una tessera si legge per intero quello che dice.
function _mostraPeek() {
    const { w, r } = _presa, def = CATALOGO_WIDGET[w.id], { righe } = _anteprimeHome.get(w.instanceId) || _TESSERA_IN_ATTESA;
    const riquadro = document.getElementById('widgetPeekOverlay');
    riquadro.innerHTML = `<div class="widget-tile-titolo"><i class="fa-solid ${def.icona}"></i> ${def.titolo}</div><div class="widget-tile-righe">${righe.map(escapeHtml).join('<br>')}</div>`;
    riquadro.style.left = Math.max(8, Math.min(window.innerWidth - 228, r.left)) + 'px';
    riquadro.style.top = Math.max(8, r.top - 10) + 'px';
    riquadro.style.display = 'block';
    CSBar.vibra(8);
}

function _nascondiPeek() {
    document.getElementById('widgetPeekOverlay').style.display = 'none';
}

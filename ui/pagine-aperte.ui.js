// Pagine aperte (30/11/2026, audit dei click B2: scelta finale di Claudio dopo ventaglio, frecce e
// tendina): "come le app aperte nei telefoni", e sul PC "ispiriamoci a Windows".
// - Si ricordano le ULTIME 6 PAGINE aperte, per utente e su questo browser (prefPagineRecentiGet/Set),
//   solo quelle aperte davvero. Una pagina aperta dalla home diventa la più recente; spostarsi tra le
//   pagine aperte non cambia l'ordine. Se ne entra una settima, esce quella visitata meno di recente.
// - TELEFONO (lato corto dello schermo < 600 px, come la disposizione della home): ai lati del tasto in
//   basso ◁ (pagina prima; senza pagina prima, home) e ▢ (app recenti), come i tre tasti di Android; il
//   tasto pokéball resta la home. ▢ apre le pagine aperte come schede grandi in fila con la pagina vera
//   in miniatura: quella aperta al centro, si scorre di lato, un tocco ci porta, trascinandola in su si
//   chiude, "Chiudi tutte" in fondo.
// - PC: barra delle applicazioni come Windows 11, centrata in basso: il tasto pokéball fa da Start, poi
//   ▢ (Visualizzazione attività) e le pagine aperte con la lineetta sotto quella attiva. Un clic cambia
//   pagina (sulla pagina attiva torna alla home, come "riduci a icona"); passandoci sopra col mouse
//   compare l'anteprima con la ✕. ▢ apre tutte le pagine aperte in finestre, come Win+Tab.
// - Le miniature sono copie della pagina com'è adesso (senza id, nomi e script, inerti). Una pagina non
//   ancora riaperta da quando hai caricato il sito mostra la sua pokéball grande.
// Sostituisce il ventaglio dal tasto (pressione lunga) e le frecce ‹ ›: tolti su richiesta di Claudio.

const PA_MAX = 6;
const PA_ATTESA_ANTEPRIMA_MS = 450;     // come Windows: l'anteprima non salta fuori al primo passaggio
const PA_SOGLIA_CHIUSURA_PX = 100;      // telefono: quanto trascinare in su una scheda per chiuderla

let _paLista = null;
let _paListaUtente = null;
let _paPaginaCorrente = null;           // l'ultima pagina aperta con apriDettaglioWidget
let _paNavigando = false;               // true mentre si apre una pagina già nell'elenco: l'ordine resta
const _paViste = new Set();             // pagine aperte da quando è caricato il sito (hanno la miniatura)
let _paSpostaX = 0;                     // PC: di quanto è spostato il tasto pokéball per fare da Start
let _paSpostaY = 0;
let _paGenitoreTasto = null;
let _paChiusaQuellaAperta = false;      // nelle app recenti è stata chiusa la pagina aperta

// ───────── Elenco delle pagine aperte ─────────
// [{ tab, w, s, v }]: tab = pagina (quella passata ad apriDettaglioWidget), w = widget che la
// rappresenta (per la pokéball), s = sezione della pagina (per la miniatura), v = ultima visita.

function _paUtente() {
    return (typeof _layoutWidgetUserId !== 'undefined' && _layoutWidgetUserId) || null;
}

function _paCarica() {
    const u = _paUtente();
    if (_paLista && _paListaUtente === u) return _paLista;
    _paListaUtente = u;
    const salvate = u && typeof prefPagineRecentiGet === 'function' ? prefPagineRecentiGet(u) : null;
    _paLista = Array.isArray(salvate) ? salvate.filter(x => x && x.tab && x.w).slice(-PA_MAX) : [];
    return _paLista;
}

function _paSalva() {
    const u = _paUtente();
    if (u && typeof prefPagineRecentiSet === 'function') prefPagineRecentiSet(u, _paLista || []);
}

// Il widget che rappresenta una pagina: quello in home se c'è, se no il primo del catalogo.
function _paWidgetDi(tab) {
    const corrisponde = (id) => { const d = CATALOGO_WIDGET[id]; return d && !d.decorativo && !d.azione && (d.tab || id) === tab; };
    const inHome = Array.isArray(_layoutWidget) ? _layoutWidget.find(w => w.visibile && corrisponde(w.id)) : null;
    if (inHome) return inHome.id;
    return Object.keys(CATALOGO_WIDGET).find(corrisponde) || null;
}

// apriDettaglioWidget chiama qui a ogni pagina aperta (dopo aver acceso la sua sezione).
function paRegistra(tab) {
    _paPaginaCorrente = tab;
    const w = _paWidgetDi(tab);
    if (w) {                              // pagine senza widget (Impostazioni…) non entrano nell'elenco
        const lista = _paCarica();
        const sez = document.querySelector('.container .view-section.active');
        const s = sez ? sez.id : tab;
        const dove = lista.findIndex(x => x.tab === tab);
        const adesso = Date.now();
        if (_paNavigando && dove >= 0) {
            lista[dove].v = adesso;
            lista[dove].s = s;
        } else {
            if (dove >= 0) lista.splice(dove, 1);
            lista.push({ tab, w, s, v: adesso });
            while (lista.length > PA_MAX) {
                // esce quella visitata meno di recente (la nuova, in fondo, resta)
                let via = 0;
                for (let k = 1; k < lista.length - 1; k++) if ((lista[k].v || 0) < (lista[via].v || 0)) via = k;
                lista.splice(via, 1);
            }
        }
        _paViste.add(tab);
        _paSalva();
    }
    paAggiorna();
}

function _paVoci() {
    return _paCarica().filter(x => CATALOGO_WIDGET[x.w] && !CATALOGO_WIDGET[x.w].bloccato);
}

function _paPaginaAperta() {
    if (!document.body.classList.contains('phone-detail-open')) return null;
    return _paPaginaCorrente;
}

// Apre una pagina dell'elenco senza cambiarne l'ordine.
async function _paVai(voce) {
    if (!voce) return;
    _paNavigando = true;
    try { await apriDettaglioWidget(voce.tab, null); }
    finally { _paNavigando = false; }
}

// La pagina prima di quella aperta (◁ del telefono). Da una pagina fuori elenco (Impostazioni…) è la
// più recente.
function _paPrima() {
    const aperta = _paPaginaAperta();
    if (!aperta) return null;
    const lista = _paVoci();
    const i = lista.findIndex(x => x.tab === aperta);
    if (i < 0) return lista[lista.length - 1] || null;
    return lista[i - 1] || null;
}

// Toglie una pagina dall'elenco (✕, scheda trascinata in su).
function paChiudiPagina(tab) {
    const lista = _paCarica();
    const i = lista.findIndex(x => x.tab === tab);
    if (i < 0) return;
    lista.splice(i, 1);
    _paSalva();
    if (tab === _paPaginaAperta()) _paChiusaQuellaAperta = true;
    paAggiorna();
}

function paChiudiTutte() {
    _paCarica().length = 0;
    _paSalva();
    paChiudiPanoramica();
    if (document.body.classList.contains('phone-detail-open') && typeof chiudiDettaglioWidget === 'function') chiudiDettaglioWidget();
    paAggiorna();
}

function _paNome(idWidget) {
    return (typeof _ballTITOLI_BREVI !== 'undefined' && _ballTITOLI_BREVI[idWidget]) || CATALOGO_WIDGET[idWidget].titolo;
}

function _paPalla(idWidget) {
    const def = CATALOGO_WIDGET[idWidget];
    const aspetto = (typeof _ballASPETTO !== 'undefined' && _ballASPETTO[idWidget]) || { emblema: 'piu', colore: null };
    if (typeof BALL_ATTIVA !== 'undefined' && BALL_ATTIVA && typeof _ballSvg === 'function') {
        return _ballSvg(aspetto.emblema, aspetto.colore, null);
    }
    return `<i class="fa-solid ${def.icona || 'fa-circle'}"></i>`;
}

// ───────── Telefono o PC ─────────
function _paModo() {
    return Math.min(window.innerWidth, window.innerHeight) < 600 ? 'telefono' : 'pc';
}

// ───────── Miniature ─────────
// Copia della sezione della pagina, rimpicciolita. Niente id (tranne la sezione, che serve agli stili:
// getElementById trova comunque l'originale, che viene prima), niente name (i radio della copia
// spegnerebbero quelli veri), niente script/iframe/video/canvas; liste lunghe tagliate.
function _paMiniatura(voce, larghezza, altezza) {
    const box = document.createElement('div');
    box.className = 'pa-mini';
    box.style.width = larghezza + 'px';
    box.style.height = altezza + 'px';
    const sez = voce.s && _paViste.has(voce.tab) ? document.getElementById(voce.s) : null;
    const pagina = typeof _rettangoloPaginaSottoBarra === 'function' ? _rettangoloPaginaSottoBarra() : null;
    const W = pagina && pagina.width ? pagina.width : window.innerWidth;
    if (!sez) {
        box.classList.add('pa-mini-vuota');
        box.innerHTML = `<span class="pa-mini-palla">${_paPalla(voce.w)}</span>`;
        return box;
    }
    const copia = sez.cloneNode(true);
    copia.classList.add('active');
    copia.querySelectorAll('script, iframe, video, audio, canvas, object, embed').forEach(e => e.remove());
    copia.querySelectorAll('[id]').forEach(e => e.removeAttribute('id'));
    copia.querySelectorAll('[name], [autofocus], [for]').forEach(e => { e.removeAttribute('name'); e.removeAttribute('autofocus'); e.removeAttribute('for'); });
    copia.querySelectorAll('*').forEach(e => { while (e.childElementCount > 40) e.lastElementChild.remove(); });
    const foglio = document.createElement('div');
    foglio.className = 'container pa-mini-foglio';
    foglio.style.width = W + 'px';
    foglio.style.transform = `scale(${larghezza / W})`;
    foglio.setAttribute('inert', '');
    foglio.setAttribute('aria-hidden', 'true');
    foglio.appendChild(copia);
    box.appendChild(foglio);
    return box;
}

function _paProporzione() {
    const pagina = typeof _rettangoloPaginaSottoBarra === 'function' ? _rettangoloPaginaSottoBarra() : null;
    return pagina && pagina.width && pagina.height ? pagina.height / pagina.width : window.innerHeight / window.innerWidth;
}

// ───────── Tasti in basso: telefono ◁ ▢, PC barra delle applicazioni ─────────
function _paEl(id, tag, classe) {
    let el = document.getElementById(id);
    if (!el) {
        el = document.createElement(tag);
        el.id = id;
        el.className = classe;
        if (tag === 'button') el.type = 'button';
        el.hidden = true;
    }
    return el;
}

// Gli elementi stanno accanto al tasto pokéball (nella cornice in home, nel body a pagina aperta):
// così stanno nello stesso strato del tasto e non lo coprono.
function _paAccanto(el, tasto) {
    if (el.parentElement !== tasto.parentElement) tasto.parentElement.insertBefore(el, tasto);
}

function paAggiorna() {
    if (!document.body) return;
    const tasto = document.getElementById('btnFisicoTelefono');
    if (!tasto || !tasto.parentElement) return;
    _paGenitoreTasto = tasto.parentElement;
    const modo = _paModo();
    const attivo = !!_paUtente();
    document.body.classList.toggle('pa-telefono', attivo && modo === 'telefono');
    document.body.classList.toggle('pa-pc', attivo && modo === 'pc');

    const indietro = _paEl('paIndietro', 'button', 'pa-tasto pa-tasto-indietro');
    const recenti = _paEl('paRecenti', 'button', 'pa-tasto pa-tasto-recenti');
    const barra = _paEl('paBarra', 'div', 'pa-barra');
    [indietro, recenti, barra].forEach(el => _paAccanto(el, tasto));

    if (!indietro.dataset.pronto) {
        indietro.dataset.pronto = '1';
        indietro.innerHTML = '<i class="pa-ico-indietro" aria-hidden="true"></i>';
        indietro.addEventListener('click', (e) => {
            e.stopPropagation();
            if (paPanoramicaAperta()) { paChiudiPanoramica(); return; }
            const prima = _paPrima();
            if (prima) _paVai(prima);
            else if (typeof chiudiDettaglioWidget === 'function') chiudiDettaglioWidget();
        });
        recenti.innerHTML = '<i class="pa-ico-recenti" aria-hidden="true"></i>';
        recenti.title = 'App recenti';
        recenti.setAttribute('aria-label', 'App recenti');
        recenti.addEventListener('click', (e) => {
            e.stopPropagation();
            if (paPanoramicaAperta()) paChiudiPanoramica();
            else apriAppRecenti();
        });
        barra.setAttribute('role', 'toolbar');
        barra.setAttribute('aria-label', 'Pagine aperte');
        _paAgganciaBarra(barra);
    }

    const aperta = _paPaginaAperta();
    if (!attivo || modo !== 'telefono') {
        indietro.hidden = true;
        recenti.hidden = true;
    } else {
        recenti.hidden = false;
        recenti.classList.toggle('pa-acceso', !!document.getElementById('paRecentiVista'));
        indietro.hidden = !aperta;
        const prima = _paPrima();
        const etichetta = prima ? 'Indietro: ' + _paNome(prima.w) : 'Torna alla home';
        indietro.title = etichetta;
        indietro.setAttribute('aria-label', etichetta);
    }

    if (!attivo || modo !== 'pc') {
        barra.hidden = true;
        _paSposta(0, 0);
    } else {
        barra.hidden = false;
        _paDisegnaBarra(barra, tasto);
    }
    _paPosiziona();
}

function _paDisegnaBarra(barra, tasto) {
    const voci = _paVoci();
    const aperta = _paPaginaAperta();
    const tv = !!document.getElementById('paAttivitaVista');
    const tema = typeof _ballTemaAttivo === 'function' ? _ballTemaAttivo().calotta : '';
    const chiave = JSON.stringify([voci.map(x => x.tab), aperta, tv, tema, Math.round(tasto.offsetWidth)]);
    if (barra.dataset.chiave === chiave) return;
    barra.dataset.chiave = chiave;
    const lato = tasto.offsetWidth || 48;
    let html = `<span class="pa-barra-start" style="width:${lato + 6}px" aria-hidden="true"></span>
        <button type="button" class="pa-barra-tv${tv ? ' pa-acceso' : ''}" data-pa="tv" title="Visualizzazione attività" aria-label="Visualizzazione attività"><i class="pa-ico-recenti" aria-hidden="true"></i></button>`;
    if (voci.length) html += '<span class="pa-barra-sep" aria-hidden="true"></span>';
    voci.forEach(x => {
        const nome = CATALOGO_WIDGET[x.w].titolo;
        const attiva = x.tab === aperta;
        html += `<button type="button" class="pa-barra-app${attiva ? ' pa-attiva' : ''}" data-tab="${escapeHtml(x.tab)}" aria-label="${escapeHtml(nome)}"${attiva ? ' aria-current="page"' : ''}>${_paPalla(x.w)}</button>`;
    });
    barra.innerHTML = html;
}

function _paSposta(x, y) {
    if (Math.abs(x - _paSpostaX) < 0.5 && Math.abs(y - _paSpostaY) < 0.5) return;
    _paSpostaX = x;
    _paSpostaY = y;
    document.body.style.setProperty('--pa-sposta-x', x + 'px');
    document.body.style.setProperty('--pa-sposta-y', y + 'px');
}

// Posizione dei tasti: dal centro del tasto pokéball (senza lo spostamento da Start).
function _paPosiziona() {
    const tasto = document.getElementById('btnFisicoTelefono');
    if (!tasto) return;
    const r = tasto.getBoundingClientRect();
    if (!r.width) return;
    // centro del tasto senza lo spostamento da Start ("none" o "Xpx Ypx")
    const sp = String(getComputedStyle(tasto).translate || '').split(' ').map(v => parseFloat(v) || 0);
    const cx = r.left + r.width / 2 - (sp[0] || 0);
    const cy = r.top + r.height / 2 - (sp[1] || 0);
    const indietro = document.getElementById('paIndietro');
    const recenti = document.getElementById('paRecenti');
    const barra = document.getElementById('paBarra');
    // come i tasti di Android: ◁ e ▢ larghi, lontani dal tasto (e dai puntini delle pagine della home)
    const passo = Math.max(r.width / 2 + 14 + 21, Math.min(130, window.innerWidth * 0.27));
    if (indietro && !indietro.hidden) { indietro.style.left = (cx - passo) + 'px'; indietro.style.top = cy + 'px'; }
    if (recenti && !recenti.hidden) { recenti.style.left = (cx + passo) + 'px'; recenti.style.top = cy + 'px'; }
    if (barra && !barra.hidden) {
        // in home il tasto sta a cavallo della cornice: la barra resta dentro lo schermo
        const altezza = barra.offsetHeight || 56;
        const cyBarra = Math.min(cy, window.innerHeight - 8 - altezza / 2);
        barra.style.left = cx + 'px';
        barra.style.top = cyBarra + 'px';
        const start = barra.querySelector('.pa-barra-start');
        if (start) {
            const rs = start.getBoundingClientRect();
            if (rs.width) _paSposta(rs.left + rs.width / 2 - cx, cyBarra - cy);   // 0: barra nascosta dal CSS
        }
    }
    // la vista delle pagine aperte lascia scoperta la fascia dei tasti in basso
    const rb = barra && !barra.hidden ? barra.getBoundingClientRect() : null;
    const cima = rb && rb.height ? rb.top : Math.min(r.top, cy - 18);
    document.body.style.setProperty('--pa-fascia', Math.max(0, window.innerHeight - cima + 8) + 'px');
}

// ───────── PC: barra delle applicazioni e anteprima ─────────
let _paAnteprimaTimer = null;
let _paAnteprimaVia = null;
let _paAnteprimaNo = null;              // icona appena cliccata: niente anteprima finché il mouse resta lì

function _paAgganciaBarra(barra) {
    barra.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        e.stopPropagation();
        _paTogliAnteprima();
        _paAnteprimaNo = b.dataset.tab || null;
        if (b.dataset.pa === 'tv') {
            if (document.getElementById('paAttivitaVista')) paChiudiPanoramica();
            else apriVisualizzazioneAttivita();
            return;
        }
        const voce = _paVoci().find(x => x.tab === b.dataset.tab);
        if (!voce) return;
        paChiudiPanoramica();
        // sulla pagina attiva: torna alla home, come "riduci a icona"
        if (voce.tab === _paPaginaAperta()) { if (typeof chiudiDettaglioWidget === 'function') chiudiDettaglioWidget(); }
        else _paVai(voce);
    });
    barra.addEventListener('mouseover', (e) => {
        const b = e.target.closest('.pa-barra-app');
        if (!b || document.getElementById('paAttivitaVista')) return;
        if (b.dataset.tab === _paAnteprimaNo) return;
        _paAnteprimaNo = null;
        clearTimeout(_paAnteprimaVia);
        const presente = document.getElementById('paAnteprima');
        if (presente && presente.dataset.tab === b.dataset.tab) return;
        clearTimeout(_paAnteprimaTimer);
        _paAnteprimaTimer = setTimeout(() => _paMostraAnteprima(b), presente ? 0 : PA_ATTESA_ANTEPRIMA_MS);
    });
    barra.addEventListener('mouseleave', () => {
        _paAnteprimaNo = null;
        clearTimeout(_paAnteprimaTimer);
        _paAnteprimaVia = setTimeout(_paTogliAnteprima, 200);
    });
}

function _paMostraAnteprima(bottone) {
    const voce = _paVoci().find(x => x.tab === bottone.dataset.tab);
    if (!voce) return;
    _paTogliAnteprima();
    const p = document.createElement('div');
    p.id = 'paAnteprima';
    p.className = 'pa-anteprima';
    p.dataset.tab = voce.tab;
    const nome = CATALOGO_WIDGET[voce.w].titolo;
    p.innerHTML = `<div class="pa-anteprima-testa"><span class="pa-palla-piccola">${_paPalla(voce.w)}</span><span class="pa-anteprima-nome">${escapeHtml(nome)}</span>
        <button type="button" class="pa-chiudi" title="Chiudi" aria-label="Chiudi ${escapeHtml(nome)}">✕</button></div>`;
    p.appendChild(_paMiniatura(voce, 240, Math.round(240 * _paProporzione())));
    p.addEventListener('mouseenter', () => clearTimeout(_paAnteprimaVia));
    p.addEventListener('mouseleave', () => { _paAnteprimaVia = setTimeout(_paTogliAnteprima, 200); });
    p.addEventListener('click', (e) => {
        e.stopPropagation();
        _paTogliAnteprima();
        if (e.target.closest('.pa-chiudi')) {
            const eraAperta = voce.tab === _paPaginaAperta();
            paChiudiPagina(voce.tab);
            _paChiusaQuellaAperta = false;
            if (eraAperta && typeof chiudiDettaglioWidget === 'function') chiudiDettaglioWidget();
            return;
        }
        if (voce.tab !== _paPaginaAperta()) _paVai(voce);
    });
    document.body.appendChild(p);
    const rb = bottone.getBoundingClientRect();
    const rp = p.getBoundingClientRect();
    p.style.left = Math.max(8, Math.min(window.innerWidth - rp.width - 8, rb.left + rb.width / 2 - rp.width / 2)) + 'px';
    p.style.top = Math.max(8, rb.top - rp.height - 12) + 'px';
}

function _paTogliAnteprima() {
    clearTimeout(_paAnteprimaTimer);
    const p = document.getElementById('paAnteprima');
    if (p) p.remove();
}

// ───────── Viste delle pagine aperte (telefono: app recenti; PC: visualizzazione attività) ─────────
function paPanoramicaAperta() {
    return !!(document.getElementById('paRecentiVista') || document.getElementById('paAttivitaVista'));
}

function paChiudiPanoramica() {
    const v = document.getElementById('paRecentiVista') || document.getElementById('paAttivitaVista');
    if (!v) return;
    v.remove();
    document.body.classList.remove('pa-panoramica');
    // chiusa la pagina che era aperta: si torna alla home, come sul telefono
    if (_paChiusaQuellaAperta && document.body.classList.contains('phone-detail-open') && typeof chiudiDettaglioWidget === 'function') {
        _paChiusaQuellaAperta = false;
        chiudiDettaglioWidget();
    }
    _paChiusaQuellaAperta = false;
    paAggiorna();
}

// La vista sta accanto al tasto, sotto i tasti in basso: come sul telefono e su Windows, ◁ ● ▢ e la
// barra restano visibili e si usano anche con la vista aperta.
function _paMettiVista(vista) {
    const tasto = document.getElementById('btnFisicoTelefono');
    if (tasto && tasto.parentElement) tasto.parentElement.insertBefore(vista, document.getElementById('paIndietro') || tasto);
    else document.body.appendChild(vista);
}

function _paScegli(voce) {
    _paChiusaQuellaAperta = false;
    paChiudiPanoramica();
    if (voce.tab !== _paPaginaAperta()) _paVai(voce);
}

// Telefono: schede grandi in fila, la pagina aperta al centro.
function apriAppRecenti() {
    paChiudiPanoramica();
    _paTogliAnteprima();
    _paChiusaQuellaAperta = false;
    const voci = _paVoci();
    const aperta = _paPaginaAperta();
    const vista = document.createElement('div');
    vista.id = 'paRecentiVista';
    vista.className = 'pa-recenti';
    vista.setAttribute('role', 'dialog');
    vista.setAttribute('aria-label', 'App recenti');
    vista.innerHTML = voci.length
        ? '<div class="pa-recenti-fila"></div><div class="pa-recenti-piede"><button type="button" class="pa-chiudi-tutte">Chiudi tutte</button></div>'
        : '<p class="pa-vuoto">Nessuna pagina aperta</p>';
    _paMettiVista(vista);
    document.body.classList.add('pa-panoramica');
    paAggiorna();

    vista.addEventListener('click', (e) => {
        if (e.target.closest('.pa-chiudi-tutte')) { paChiudiTutte(); return; }
        if (!e.target.closest('.pa-app')) paChiudiPanoramica();   // tocco nel vuoto
    });
    if (!voci.length) return;

    const fila = vista.querySelector('.pa-recenti-fila');
    const proporzione = _paProporzione();
    const alto = Math.max(160, fila.clientHeight - 56);
    let w = Math.min(260, Math.round(window.innerWidth * 0.66));
    let h = Math.round(w * proporzione);
    if (h > alto) { h = alto; w = Math.round(h / proporzione); }
    fila.style.setProperty('--pa-app-w', w + 'px');

    voci.forEach(voce => {
        const app = document.createElement('div');
        app.className = 'pa-app' + (voce.tab === aperta ? ' pa-attiva' : '');
        app.dataset.tab = voce.tab;
        app.tabIndex = 0;
        app.setAttribute('role', 'button');
        app.setAttribute('aria-label', CATALOGO_WIDGET[voce.w].titolo + (voce.tab === aperta ? ' (aperta)' : ''));
        app.innerHTML = `<div class="pa-app-testa"><span class="pa-palla-piccola">${_paPalla(voce.w)}</span>${escapeHtml(CATALOGO_WIDGET[voce.w].titolo)}</div>`;
        const schermo = document.createElement('div');
        schermo.className = 'pa-app-schermo';
        schermo.appendChild(_paMiniatura(voce, w, h));
        app.appendChild(schermo);
        _paTrascinaPerChiudere(app, voce);
        app.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); _paScegli(voce); }
            if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); _paChiudiScheda(app, voce); }
            if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                e.preventDefault();
                const altra = e.key === 'ArrowRight' ? app.nextElementSibling : app.previousElementSibling;
                if (altra) { altra.focus({ preventScroll: true }); altra.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); }
            }
        });
        fila.appendChild(app);
    });
    const centro = fila.querySelector('.pa-app.pa-attiva') || fila.lastElementChild;
    fila.scrollLeft = centro.offsetLeft + centro.offsetWidth / 2 - fila.clientWidth / 2;
    centro.focus({ preventScroll: true });
}

// Trascinare una scheda in su la chiude; un tocco ci porta; di lato scorre la fila (lo fa il browser:
// touch-action pan-x).
function _paTrascinaPerChiudere(app, voce) {
    let inizio = null;
    let trascina = false;
    let ignoraClick = false;
    app.addEventListener('pointerdown', (e) => {
        if (e.button !== undefined && e.button !== 0) return;
        inizio = { x: e.clientX, y: e.clientY, id: e.pointerId };
        trascina = false;
    });
    app.addEventListener('pointermove', (e) => {
        if (!inizio || e.pointerId !== inizio.id) return;
        const dx = e.clientX - inizio.x;
        const dy = e.clientY - inizio.y;
        if (!trascina && Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
            trascina = true;
            try { app.setPointerCapture(e.pointerId); } catch (_) {}
            app.classList.add('pa-trascina');
        }
        if (trascina) {
            const su = Math.min(0, dy);
            app.style.transform = `translateY(${su}px)`;
            app.style.opacity = String(Math.max(0.2, 1 + su / 320));
        }
    });
    const fine = (e) => {
        if (!inizio || (e && e.pointerId !== inizio.id)) return;
        const dy = e ? e.clientY - inizio.y : 0;
        inizio = null;
        if (!trascina) return;
        trascina = false;
        ignoraClick = true;
        setTimeout(() => { ignoraClick = false; }, 0);
        app.classList.remove('pa-trascina');
        if (e && e.type === 'pointerup' && dy < -PA_SOGLIA_CHIUSURA_PX) _paChiudiScheda(app, voce);
        else { app.style.transform = ''; app.style.opacity = ''; }
    };
    app.addEventListener('pointerup', fine);
    app.addEventListener('pointercancel', fine);
    app.addEventListener('click', (e) => {
        e.stopPropagation();
        if (ignoraClick) return;
        _paScegli(voce);
    });
}

function _paChiudiScheda(app, voce) {
    app.classList.add('pa-via');
    app.style.transform = 'translateY(-110%)';
    app.style.opacity = '0';
    paChiudiPagina(voce.tab);
    setTimeout(() => {
        const fila = app.parentElement;
        app.remove();
        if (fila && !fila.children.length) paChiudiPanoramica();
    }, 220);
}

// PC: tutte le pagine aperte in finestre, come Visualizzazione attività di Windows.
function apriVisualizzazioneAttivita() {
    paChiudiPanoramica();
    _paTogliAnteprima();
    _paChiusaQuellaAperta = false;
    const voci = _paVoci();
    const aperta = _paPaginaAperta();
    const vista = document.createElement('div');
    vista.id = 'paAttivitaVista';
    vista.className = 'pa-attivita';
    vista.setAttribute('role', 'dialog');
    vista.setAttribute('aria-label', 'Visualizzazione attività');
    vista.innerHTML = voci.length
        ? '<div class="pa-attivita-testa"><button type="button" class="pa-chiudi-tutte">Chiudi tutte</button></div><div class="pa-attivita-griglia"></div>'
        : '<p class="pa-vuoto">Nessuna pagina aperta</p>';
    _paMettiVista(vista);
    document.body.classList.add('pa-panoramica');
    paAggiorna();

    vista.addEventListener('click', (e) => {
        if (e.target.closest('.pa-chiudi-tutte')) { paChiudiTutte(); return; }
        const f = e.target.closest('.pa-finestra');
        if (!f) { paChiudiPanoramica(); return; }                // clic nel vuoto
        const voce = _paVoci().find(x => x.tab === f.dataset.tab);
        if (!voce) return;
        if (e.target.closest('.pa-chiudi')) { _paChiudiFinestra(f, voce); return; }
        _paScegli(voce);
    });
    if (!voci.length) return;

    const griglia = vista.querySelector('.pa-attivita-griglia');
    const colonne = voci.length <= 4 ? Math.min(voci.length, 2) : 3;
    const larghe = Math.floor((Math.min(window.innerWidth - 160, 1180) - (colonne - 1) * 28) / colonne);
    const proporzione = _paProporzione();
    const righe = Math.ceil(voci.length / colonne);
    const spazioAlto = Math.max(200, griglia.clientHeight || (window.innerHeight - 200));
    let w = Math.min(larghe, 400);
    let h = Math.round(w * proporzione);
    const maxH = Math.floor((spazioAlto - righe * 44 - (righe - 1) * 28) / righe);
    if (h > maxH) { h = maxH; w = Math.round(h / proporzione); }
    voci.forEach(voce => {
        const f = document.createElement('div');
        f.className = 'pa-finestra' + (voce.tab === aperta ? ' pa-attiva' : '');
        f.dataset.tab = voce.tab;
        f.tabIndex = 0;
        f.setAttribute('role', 'button');
        const nome = CATALOGO_WIDGET[voce.w].titolo;
        f.setAttribute('aria-label', nome + (voce.tab === aperta ? ' (aperta)' : ''));
        f.innerHTML = `<div class="pa-finestra-testa"><span class="pa-palla-piccola">${_paPalla(voce.w)}</span><span class="pa-finestra-nome">${escapeHtml(nome)}</span>
            <button type="button" class="pa-chiudi" title="Chiudi" aria-label="Chiudi ${escapeHtml(nome)}">✕</button></div>`;
        f.appendChild(_paMiniatura(voce, w, h));
        f.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); _paScegli(voce); }
            if (e.key === 'Delete') { e.preventDefault(); _paChiudiFinestra(f, voce); }
            if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                e.preventDefault();
                const altra = e.key === 'ArrowRight' ? f.nextElementSibling : f.previousElementSibling;
                if (altra) altra.focus({ preventScroll: true });
            }
        });
        griglia.appendChild(f);
    });
    const prima = griglia.querySelector('.pa-finestra.pa-attiva') || griglia.lastElementChild;
    prima.focus({ preventScroll: true });
}

function _paChiudiFinestra(f, voce) {
    paChiudiPagina(voce.tab);
    const griglia = f.parentElement;
    f.remove();
    if (griglia && !griglia.children.length) paChiudiPanoramica();
}

// Il tasto pokéball (_clickTastoFisico) chiede prima qui. Con una vista aperta: la chiude; a pagina
// aperta poi il tasto fa il suo (home), dalla home basta chiudere.
function paConsumaClick() {
    if (!paPanoramicaAperta()) return false;
    paChiudiPanoramica();
    return !document.body.classList.contains('phone-detail-open');
}

// ───────── Aggancio ─────────
function _paAggancia() {
    if (document.body.dataset.paAgganciato) return;
    document.body.dataset.paAgganciato = '1';

    // Esc chiude solo la vista (non la pagina sotto)
    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || !paPanoramicaAperta()) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        paChiudiPanoramica();
    }, true);

    // il tasto pokéball passa dalla cornice al body (pagina aperta) e ritorno: i tasti lo seguono
    new MutationObserver(() => {
        const tasto = document.getElementById('btnFisicoTelefono');
        if (tasto && tasto.parentElement !== _paGenitoreTasto) paAggiorna();
    }).observe(document.body, { childList: true });

    let ultimoModo = _paModo();
    window.addEventListener('resize', () => {
        const modo = _paModo();
        if (modo !== ultimoModo) { ultimoModo = modo; paChiudiPanoramica(); }
        _paTogliAnteprima();
        paAggiorna();
    });
    paAggiorna();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', _paAggancia);
else _paAggancia();

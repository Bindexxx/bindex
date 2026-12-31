// Raccoglitore delle pagine pubbliche: la parte che cambia rispetto all'app. Il libro vero e
// proprio è in ui/binder-libro.ui.js.

let _libroSelezionabile = false;
let _libroPrezzoObiettivo = false;
let _copertinaRisolta = null;

async function _caricaCopertinaBinder(binderId) {
    const url = await _risolviCopertinaBinderPubblico(binderId);
    if (!url) return;

    const banner = document.getElementById('copertinaBinderBanner');
    if (!banner) return;
    banner.onerror = () => { banner.style.display = 'none'; };
    banner.src = url;
    banner.style.display = 'block';
}

async function _risolviCopertinaBinderPubblico(binderId) {
    if (_copertinaRisolta !== null) return _copertinaRisolta || null;

    const { data: media, error } = await binderPubblicoLeggiMedia(binderId);
    const copertina = (!error && media) ? media.find(m => m.slot === 'binder_cover') : null;
    if (!copertina) { _copertinaRisolta = false; return null; }

    let url = null;
    if (copertina.source === 'default') {
        url = binderPubblicoUrlFile('default-assets', copertina.storage_path);
    } else {
        url = binderPubblicoUrlFile('immaginivisibili', `binder/${_ownerUserId}/${binderId}.png`);
    }
    _copertinaRisolta = url || false;
    return url;
}
function impostaModalitaBinderPubblico(modalita) {
    if (modalita !== 'elenco' && modalita !== 'libro') return;
    _modalita = modalita;

    document.querySelectorAll('.binder-modalita-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.modalita === modalita);
    });

    const searchBox = document.getElementById('searchBoxWrap');
    const lista = document.getElementById('listaContainer');
    const paginazione = document.getElementById('binderPagination');

    if (modalita === 'elenco') {
        _libroSmonta();
        if (searchBox) searchBox.style.display = '';
        if (lista) lista.style.display = '';
        if (paginazione) paginazione.style.display = 'none';
        if (carte.length) renderLista();     // le quantità scelte sfogliando
    } else {
        if (searchBox) searchBox.style.display = 'none';
        if (lista) lista.style.display = 'none';
        if (paginazione) paginazione.style.display = '';
        renderBinderLibro();
    }
}

function renderBinderLibro() {
    const wrap = document.getElementById('binderLibroWrap');
    if (!wrap) { console.error('renderBinderLibro: manca #binderLibroWrap'); return; }
    wrap.style.display = 'block';

    const layout = BINDER_LAYOUTS[_binderInfo && _binderInfo.layout] || BINDER_LAYOUTS['3x3'];
    const carteOrdinate = carte;

    _libro = {
        carte: carteOrdinate,
        cols: layout.cols,
        rows: layout.rows,
        perPagina: layout.cols * layout.rows,
        totalePagine: Math.max(1, Math.ceil(carteOrdinate.length / (layout.cols * layout.rows))),
        copertinaUrl: (_copertinaRisolta && _copertinaRisolta !== false) ? _copertinaRisolta : null,
        modo: 'singola',
        facce: [],
        k: 0,
        pw: 0,
        ph: 0,
        animando: false,
        drag: null,
        dragMosso: false,
    };

    _libroMisura();
    _libro.facce = _libroCostruisciFacce();
    _libro.k = _libroKDaPagina(_binderPagina);
    _libroDisegnaStatico();
    _libroInitGesti();
    _libroOsservaResize();

    if (!_libro.copertinaUrl) {
        _risolviCopertinaBinderPubblico(_binderId).then(url => {
            if (!url || !_libro) return;
            _libro.copertinaUrl = url;
            if (!_libro.animando) _libroDisegnaStatico();
        });
    }
}

function _libroAltezzaMassima() {
    return Math.max(240, Math.round(window.innerHeight * 0.62));
}

function _libroTasca(card) {
    const qtyMax = (card.qty !== undefined ? card.qty : card.qtyDisponibile) || 1;
    const bloccata = _libroSelezionabile && qtyMax <= 0;
    const selezionata = _libroSelezionabile && !bloccata && (selezioni[card.id] || 0) > 0;
    return {
        classi: (selezionata ? ' binder-slot-selected' : '') + (bloccata ? ' binder-slot-riservato' : ''),
        sotto: '',
        sopra: (qtyMax > 1 && !_libroSelezionabile ? `<span class="binder-slot-qty-badge">×${qtyMax}</span>` : '')
            + (bloccata ? '<span class="binder-slot-qty-badge binder-slot-riservato-badge">🔒</span>' : '')
            + (_libroSelezionabile ? _libroHtmlSelezione(card, qtyMax, bloccata) : ''),
    };
}

function _libroHtmlCopertina() {
    const nome = escapeHtml(_binderInfo ? (_binderInfo.nome || '') : '');
    const icona = _iconaFallbackBinder(_binderInfo ? _binderInfo.tipo : 'location');
    const immagine = _libro.copertinaUrl
        ? `<img src="${_libro.copertinaUrl}" alt="${nome}" data-se-manca="togli">`
        : `<i class="fa-solid ${icona}"></i>`;
    const col = (_binderInfo && typeof _binderInfo.colore === 'string' && /^#[0-9a-fA-F]{6}$/.test(_binderInfo.colore)) ? _binderInfo.colore : null;
    return `<div class="libro-copertina"${col ? ` style="background:${col}"` : ''}>${immagine}<div class="libro-copertina-etichetta">${nome}</div></div>`;
}

function _libroHtmlSelezione(card, qtyMax, bloccata) {
    const id = escapeHtml(String(card.id));
    const nome = escapeHtml(card.name || '');
    const qtyAttuale = bloccata ? 0 : (selezioni[card.id] || 0);
    let prezzo = '';
    if (_libroPrezzoObiettivo) {
        if (card.prezzoObiettivo != null) prezzo = `<span class="bx-slot-prezzo">max ${formattaEuro(card.prezzoObiettivo)}</span>`;
    } else if (card.price != null && Number(card.price) > 0) {
        prezzo = `<span class="bx-slot-prezzo">${formattaEuro(card.price)}</span>`;
    }
    if (bloccata) return `${prezzo}<span class="bx-slot-lucchetto"><i class="fa-solid fa-lock"></i></span>`;
    const piu = `<button type="button" class="bx-slot-btn" aria-label="Aggiungi ${nome}" data-clic="quantitaPiu" data-arg="${id}" ${qtyAttuale >= qtyMax ? 'disabled' : ''}>+</button>`;
    if (qtyAttuale <= 0) return `${prezzo}<div class="bx-slot-azione" data-clic="niente">${piu}</div>`;
    return `${prezzo}<div class="bx-slot-azione bx-slot-azione-attiva" data-clic="niente">
        <button type="button" class="bx-slot-btn" aria-label="Togli ${nome}" data-clic="quantitaMeno" data-arg="${id}">−</button>
        <span class="bx-slot-n">${qtyAttuale}</span>${piu}
    </div>`;
}

function _libroClickCarta(id) {
    if (_libro && _libro.dragMosso) { _libro.dragMosso = false; return; }
    apriFlipCard(id);
}

function binderPaginaAvanti() {
    if (_libro) { _libroGira(1); return; }
}
function binderPaginaIndietro() {
    if (_libro) { _libroGira(-1); return; }
}

registraAzioni({
    modalitaBinder: (modalita) => impostaModalitaBinderPubblico(modalita),
    paginaAvanti: () => binderPaginaAvanti(),
    paginaIndietro: () => binderPaginaIndietro(),
    apriCarta: (id) => apriFlipCard(id),
    giraCarta: () => toggleFlipCard(),
    cartaAllaScelta: () => flipCardAggiungiAllaScelta(),
});

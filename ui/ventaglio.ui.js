// Ventaglio dal tasto (30/11/2026, audit dei click "B2-3").
// Tieni premuto il tasto in basso (o tasto destro sul PC): le pokéball dei widget
// della tua home si aprono a ventaglio sopra il tasto. Tocchi quella che vuoi (o, se stai ancora
// tenendo premuto, lasci il dito sopra) e la pagina si apre subito: niente ritorno alla home e niente
// animazione di cattura. Quella della pagina aperta è accesa. Esc, indietro o un tocco fuori chiudono.
// Le voci sono i widget visibili della home, nell'ordine delle pagine, più Cerca in fondo.
// Niente doppio click: il primo click fa già il suo (apre il Centro operativo e il tasto si sposta in
// basso), e aspettare il secondo rallenterebbe ogni click normale.

const VENTAGLIO_PRESSIONE_MS = 380;      // quanto tenere premuto
const VENTAGLIO_SPOSTAMENTO_MAX = 12;    // px: se il dito si sposta di più prima del tempo, niente ventaglio
const VENTAGLIO_MAX_PER_ARCO = 7;

let _ventaglioTimer = null;
let _ventaglioInizio = null;             // { x, y, id } del dito/mouse sul tasto
let _ventaglioDaPressione = false;       // aperto tenendo premuto: si sceglie anche lasciando il dito
let _ventaglioIgnoraClick = false;       // il click che segue la pressione lunga non fa altro

function ventaglioAperto() {
    return !!document.getElementById('ventaglio');
}

// Le voci: widget visibili della home che aprono qualcosa, nell'ordine in cui li vedi.
function _ventaglioVoci() {
    if (!Array.isArray(_layoutWidget)) return [];
    return _layoutWidget
        .map((w, i) => ({ w, i }))
        .filter(({ w }) => {
            const def = CATALOGO_WIDGET[w.id];
            return w.visibile && def && !def.bloccato && !def.decorativo && (def.tab || def.azione || w.id);
        })
        .sort((a, b) => ((a.w.pagina || 0) - (b.w.pagina || 0)) || (a.i - b.i))
        .map(({ w }) => w);
}

// La pagina aperta adesso (per accendere la sua pokéball).
function _ventaglioPaginaAperta() {
    if (!document.body.classList.contains('phone-detail-open')) return null;
    const sez = document.querySelector('.container .view-section.active');
    return sez ? sez.id : null;
}

function _ventaglioSfera(w) {
    const def = CATALOGO_WIDGET[w.id];
    const aspetto = (typeof _ballASPETTO !== 'undefined' && _ballASPETTO[w.id]) || { emblema: 'piu', colore: null };
    // _ballSvg (non la cache): ogni ventaglio ha i suoi id dentro l'svg, niente doppioni con la home
    if (typeof BALL_ATTIVA !== 'undefined' && BALL_ATTIVA && typeof _ballSvg === 'function') {
        const inciso = (typeof prefScritteBallGet === 'function' && prefScritteBallGet())
            ? ((typeof _ballTITOLI_BREVI !== 'undefined' && _ballTITOLI_BREVI[w.id]) || def.titolo) : null;
        return `<span class="vtg-sfera">${_ballSvg(aspetto.emblema, aspetto.colore, inciso)}</span>`;
    }
    return `<span class="vtg-sfera vtg-sfera-icona"><i class="fa-solid ${def.icona || 'fa-circle'}"></i></span>`;
}

function apriVentaglio(daPressione) {
    chiudiVentaglio();
    const tasto = document.getElementById('btnFisicoTelefono');
    if (!tasto) return;
    if (typeof _editModeWidget !== 'undefined' && _editModeWidget) return;
    const voci = _ventaglioVoci();
    if (!voci.length) return;

    const aperta = _ventaglioPaginaAperta();
    const r = tasto.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;

    const velo = document.createElement('div');
    velo.id = 'ventaglio';
    velo.className = 'vtg-velo';
    velo.style.setProperty('--vtg-x', cx + 'px');
    velo.style.setProperty('--vtg-y', cy + 'px');
    velo.setAttribute('role', 'menu');
    velo.setAttribute('aria-label', 'Vai a');

    // Tutte le voci + Cerca. Se stanno su un arco (dipende dalla larghezza) vanno a semicerchio sopra
    // il tasto; se sono di più vanno su file curve una sopra l'altra, larghe quanto lo schermo.
    const tutte = [...voci.map(w => ({ w })), { cerca: true }];
    const larghezza = window.innerWidth;
    const PASSO = 82;                                         // spazio per voce (sfera + nome)
    const rx = Math.min(larghezza / 2 - 46, 150 + tutte.length * 12);
    const ry = Math.min(170, Math.max(120, cy - 90));
    const perArco = Math.min(VENTAGLIO_MAX_PER_ARCO, Math.floor((Math.PI * (rx + ry) / 2) / PASSO));
    const posizioni = [];
    if (tutte.length <= perArco) {
        tutte.forEach((_, k) => {
            const ang = Math.PI * (1 - (k + 0.5) / tutte.length);
            posizioni.push({ x: cx + rx * Math.cos(ang), y: cy - 22 - ry * Math.sin(ang) });
        });
    } else {
        const perRiga = Math.max(3, Math.min(8, Math.floor((larghezza - 30) / PASSO)));
        const nRighe = Math.ceil(tutte.length / perRiga);
        const quanteInRiga = (r) => Math.ceil((tutte.length - r) / nRighe);   // righe bilanciate
        let k = 0;
        for (let r = 0; r < nRighe; r++) {
            const n = Math.min(quanteInRiga(r), tutte.length - k);
            const ampiezza = Math.min(larghezza - 96, perRiga * PASSO);
            for (let c = 0; c < n; c++) {
                const t = n === 1 ? 0 : (c / (n - 1)) * 2 - 1;        // da -1 a 1
                posizioni.push({
                    x: cx + t * ampiezza / 2 * (n / perRiga + (1 - n / perRiga) * 0.6),
                    y: cy - 110 - r * 100 - 34 * (1 - t * t),
                });
                k++;
            }
        }
    }
    const cima = Math.min(...posizioni.map(p => p.y));
    let html = `<div class="vtg-aiuto" style="left:${cx}px;top:${Math.max(6, cima - 78)}px">Scegli dove andare · Esc per chiudere</div>`;
    tutte.forEach((voce, indice) => {
        const x = Math.max(44, Math.min(larghezza - 44, posizioni[indice].x));   // spazio per il nome
        const y = Math.max(36, posizioni[indice].y);
        const ritardo = Math.min(indice * 20, 300);
        if (voce.cerca) {
            html += `<button type="button" class="vtg-voce" role="menuitem" data-vtg="cerca" style="left:${x}px;top:${y}px;animation-delay:${ritardo}ms">
                <span class="vtg-sfera vtg-sfera-cerca"><i class="fa-solid fa-magnifying-glass"></i></span><span class="vtg-nome">Cerca</span></button>`;
            return;
        }
        const def = CATALOGO_WIDGET[voce.w.id];
        const dove = def.tab || voce.w.id;
        const accesa = aperta && aperta === dove;
        const nome = (typeof _ballTITOLI_BREVI !== 'undefined' && _ballTITOLI_BREVI[voce.w.id]) || def.titolo;
        html += `<button type="button" class="vtg-voce${accesa ? ' vtg-accesa' : ''}" role="menuitem" data-vtg="${escapeHtml(voce.w.instanceId)}" title="${escapeHtml(def.titolo)}" style="left:${x}px;top:${y}px;animation-delay:${ritardo}ms"${accesa ? ' aria-current="page"' : ''}>
            ${_ventaglioSfera(voce.w)}<span class="vtg-nome">${escapeHtml(nome)}</span></button>`;
    });
    velo.innerHTML = html;
    velo.addEventListener('click', (e) => {
        const voce = e.target.closest('.vtg-voce');
        if (!voce) { chiudiVentaglio(); return; }
        _ventaglioScegli(voce.dataset.vtg);
    });
    document.body.appendChild(velo);
    document.body.classList.add('vtg-aperto');
    _ventaglioDaPressione = !!daPressione;
    if (!daPressione) {
        const prima = velo.querySelector('.vtg-accesa') || velo.querySelector('.vtg-voce');
        if (prima) prima.focus({ preventScroll: true });
    }
    if (typeof _beep === 'function') _beep(660, 50);
}

function chiudiVentaglio() {
    const v = document.getElementById('ventaglio');
    if (v) v.remove();
    document.body.classList.remove('vtg-aperto');
    _ventaglioDaPressione = false;
}

function _ventaglioScegli(chi) {
    chiudiVentaglio();
    if (!chi) return;
    if (chi === 'cerca') {
        if (typeof apriRicercaGlobale === 'function') apriRicercaGlobale();
        return;
    }
    // senza evento: _eseguiAzioneWidget salta l'animazione di cattura e apre subito
    if (typeof _eseguiAzioneWidget === 'function') _eseguiAzioneWidget(chi, null);
}

// La voce sotto il dito mentre si tiene premuto (per accenderla e sceglierla lasciando).
function _ventaglioVoceSotto(x, y) {
    const el = document.elementFromPoint(x, y);
    return el ? el.closest('#ventaglio .vtg-voce') : null;
}

// Il click sul tasto (_clickTastoFisico) chiede prima qui: true = il click è già stato usato.
function ventaglioConsumaClick() {
    if (_ventaglioIgnoraClick) { _ventaglioIgnoraClick = false; return true; }
    if (ventaglioAperto()) { chiudiVentaglio(); return true; }
    return false;
}

function _ventaglioAggancia() {
    const tasto = document.getElementById('btnFisicoTelefono');
    if (!tasto || tasto.dataset.vtgAgganciato) return;
    tasto.dataset.vtgAgganciato = '1';

    tasto.addEventListener('pointerdown', (e) => {
        if (e.button !== undefined && e.button !== 0) return;
        clearTimeout(_ventaglioTimer);
        _ventaglioInizio = { x: e.clientX, y: e.clientY, id: e.pointerId };
        _ventaglioTimer = setTimeout(() => {
            _ventaglioTimer = null;
            _ventaglioIgnoraClick = true;
            apriVentaglio(true);
        }, VENTAGLIO_PRESSIONE_MS);
    });
    tasto.addEventListener('contextmenu', (e) => {
        // tasto destro sul PC (e la pressione lunga su Android, che qui non deve aprire il menu)
        e.preventDefault();
        if (!ventaglioAperto()) apriVentaglio(false);
    });

    document.addEventListener('pointermove', (e) => {
        if (_ventaglioTimer && _ventaglioInizio && e.pointerId === _ventaglioInizio.id) {
            if (Math.hypot(e.clientX - _ventaglioInizio.x, e.clientY - _ventaglioInizio.y) > VENTAGLIO_SPOSTAMENTO_MAX) {
                clearTimeout(_ventaglioTimer);
                _ventaglioTimer = null;
            }
            return;
        }
        if (!_ventaglioDaPressione || !ventaglioAperto()) return;
        const sotto = _ventaglioVoceSotto(e.clientX, e.clientY);
        document.querySelectorAll('#ventaglio .vtg-voce').forEach(v => v.classList.toggle('vtg-sotto', v === sotto));
    });

    document.addEventListener('pointerup', (e) => {
        if (_ventaglioTimer) { clearTimeout(_ventaglioTimer); _ventaglioTimer = null; }
        _ventaglioInizio = null;
        if (!_ventaglioDaPressione || !ventaglioAperto()) return;
        _ventaglioDaPressione = false;
        // il browser manda il click al tasto solo se lasci sopra il tasto: altrimenti non c'è niente da ignorare
        const lasciatoSu = document.elementFromPoint(e.clientX, e.clientY);
        if (!(lasciatoSu && lasciatoSu.closest('#btnFisicoTelefono'))) _ventaglioIgnoraClick = false;
        const sotto = _ventaglioVoceSotto(e.clientX, e.clientY);
        if (sotto) {
            // lasciato sopra una voce: è la scelta; il click che il browser manda dopo non serve
            _ventaglioIgnoraClick = false;
            e.preventDefault();
            _ventaglioScegli(sotto.dataset.vtg);
            return;
        }
        // lasciato sul tasto o nel vuoto: il ventaglio resta aperto per scegliere con un tocco
        const prima = document.querySelector('#ventaglio .vtg-accesa') || document.querySelector('#ventaglio .vtg-voce');
        if (prima) prima.focus({ preventScroll: true });
    });

    document.addEventListener('pointercancel', () => {
        if (_ventaglioTimer) { clearTimeout(_ventaglioTimer); _ventaglioTimer = null; }
        _ventaglioInizio = null;
    });

    // Esc chiude solo il ventaglio (non la pagina sotto); frecce per scorrere le voci
    document.addEventListener('keydown', (e) => {
        if (!ventaglioAperto()) return;
        if (e.key === 'Escape') {
            e.preventDefault();
            e.stopImmediatePropagation();
            chiudiVentaglio();
            return;
        }
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
            const voci = [...document.querySelectorAll('#ventaglio .vtg-voce')];
            const i = voci.indexOf(document.activeElement);
            const j = i < 0 ? 0 : (i + (e.key === 'ArrowRight' ? 1 : -1) + voci.length) % voci.length;
            e.preventDefault();
            voci[j].focus({ preventScroll: true });
        }
    }, true);

    window.addEventListener('resize', chiudiVentaglio);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', _ventaglioAggancia);
else _ventaglioAggancia();

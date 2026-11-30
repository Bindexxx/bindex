// Ultime pagine: ventaglio dal tasto + frecce avanti/indietro (30/11/2026, audit dei click "B2-3",
// poi rivisto con Claudio: "si ricordi gli ultimi 6 widget aperti ... andare avanti e indietro").
// - Si ricordano le ULTIME 6 PAGINE aperte, per utente e su questo browser (prefPagineRecentiGet/Set),
//   dalla più vecchia alla più recente. Finché non ne hai aperte 6 ci sono solo quelle aperte.
// - Una pagina aperta dalla home diventa la più recente. Frecce e ventaglio invece si spostano tra le
//   6 senza cambiarne l'ordine, come avanti/indietro del browser. Se ne entra una settima, esce quella
//   visitata meno di recente.
// - Con una pagina aperta, accanto al tasto in basso ci sono ‹ e › con la pokéball della pagina dove
//   portano (solo se c'è una pagina prima/dopo). Sul PC anche Alt+← e Alt+→.
// - Tenendo premuto il tasto (o tasto destro sul PC) si apre il ventaglio con le 6 pagine, per saltare
//   dritto a una: tocchi quella che vuoi (o lasci il dito sopra) e si apre subito, senza animazione di
//   cattura. Quella aperta è accesa. Esc, indietro o un tocco fuori chiudono.
// - Niente trascinamento del tasto (non si vede e sul telefono partirebbe per sbaglio) e niente doppio
//   click (il primo click fa già il suo e aspettare il secondo rallenterebbe ogni click normale).

const VENTAGLIO_PRESSIONE_MS = 380;      // quanto tenere premuto
const VENTAGLIO_SPOSTAMENTO_MAX = 12;    // px: se il dito si sposta di più prima del tempo, niente ventaglio
const VENTAGLIO_RECENTI_MAX = 6;

let _ventaglioTimer = null;
let _ventaglioInizio = null;             // { x, y, id } del dito/mouse sul tasto
let _ventaglioDaPressione = false;       // aperto tenendo premuto: si sceglie anche lasciando il dito
let _ventaglioIgnoraClick = false;       // il click che segue la pressione lunga non fa altro

function ventaglioAperto() {
    return !!document.getElementById('ventaglio');
}

// ───────── Le ultime pagine aperte ─────────
// [{ tab, w, v }]: tab = pagina (quella passata ad apriDettaglioWidget), w = id del widget che la
// rappresenta (per la pokéball), v = ultima visita. Dalla più vecchia alla più recente.
let _vtgRecenti = null;
let _vtgRecentiUtente = null;
let _vtgPaginaCorrente = null;   // l'ultima pagina aperta con apriDettaglioWidget
let _vtgNavigando = false;       // true mentre frecce/ventaglio aprono una pagina: l'ordine non cambia

function _vtgUtente() {
    return (typeof _layoutWidgetUserId !== 'undefined' && _layoutWidgetUserId) || null;
}

function _vtgCarica() {
    const u = _vtgUtente();
    if (_vtgRecenti && _vtgRecentiUtente === u) return _vtgRecenti;
    _vtgRecentiUtente = u;
    const salvate = u && typeof prefPagineRecentiGet === 'function' ? prefPagineRecentiGet(u) : null;
    _vtgRecenti = Array.isArray(salvate) ? salvate.filter(x => x && x.tab && x.w).slice(-VENTAGLIO_RECENTI_MAX) : [];
    return _vtgRecenti;
}

function _vtgSalva() {
    const u = _vtgUtente();
    if (u && typeof prefPagineRecentiSet === 'function') prefPagineRecentiSet(u, _vtgRecenti);
}

// Il widget che rappresenta una pagina: quello in home se c'è, se no il primo del catalogo.
function _vtgWidgetDi(tab) {
    const corrisponde = (id) => { const d = CATALOGO_WIDGET[id]; return d && !d.decorativo && !d.azione && (d.tab || id) === tab; };
    const inHome = Array.isArray(_layoutWidget) ? _layoutWidget.find(w => w.visibile && corrisponde(w.id)) : null;
    if (inHome) return inHome.id;
    return Object.keys(CATALOGO_WIDGET).find(corrisponde) || null;
}

// apriDettaglioWidget chiama qui a ogni pagina aperta.
function ventaglioRegistra(tab) {
    _vtgPaginaCorrente = tab;
    const w = _vtgWidgetDi(tab);
    if (w) {                              // pagine senza widget (Impostazioni…) non entrano nell'elenco
        const lista = _vtgCarica();
        const dove = lista.findIndex(x => x.tab === tab);
        const adesso = Date.now();
        if (_vtgNavigando && dove >= 0) {
            lista[dove].v = adesso;
        } else {
            if (dove >= 0) lista.splice(dove, 1);
            lista.push({ tab, w, v: adesso });
            while (lista.length > VENTAGLIO_RECENTI_MAX) {
                // esce quella visitata meno di recente (la nuova, in fondo, resta)
                let via = 0;
                for (let k = 1; k < lista.length - 1; k++) if ((lista[k].v || 0) < (lista[via].v || 0)) via = k;
                lista.splice(via, 1);
            }
        }
        _vtgSalva();
    }
    ventaglioAggiornaFrecce();
}

function _ventaglioVoci() {
    return _vtgCarica().filter(x => CATALOGO_WIDGET[x.w] && !CATALOGO_WIDGET[x.w].bloccato);
}

// La pagina prima e quella dopo quella aperta. Da una pagina fuori elenco (Impostazioni…) "indietro"
// porta alla più recente.
function _vtgVicine() {
    const aperta = _ventaglioPaginaAperta();
    if (!aperta) return { prima: null, dopo: null };
    const lista = _ventaglioVoci();
    const i = lista.findIndex(x => x.tab === aperta);
    if (i < 0) return { prima: lista[lista.length - 1] || null, dopo: null };
    return { prima: lista[i - 1] || null, dopo: lista[i + 1] || null };
}

// Apre una delle pagine dell'elenco senza cambiarne l'ordine (frecce, Alt+←/→, ventaglio).
async function _vtgVai(voce) {
    if (!voce) return;
    _vtgNavigando = true;
    try { await apriDettaglioWidget(voce.tab, null); }
    finally { _vtgNavigando = false; }
}

// ───────── Le frecce accanto al tasto ─────────
function _vtgPallina(idWidget) {
    const def = CATALOGO_WIDGET[idWidget];
    const aspetto = (typeof _ballASPETTO !== 'undefined' && _ballASPETTO[idWidget]) || { emblema: 'piu', colore: null };
    if (typeof BALL_ATTIVA !== 'undefined' && BALL_ATTIVA && typeof _ballSvg === 'function') {
        return `<span class="vtg-freccia-palla">${_ballSvg(aspetto.emblema, aspetto.colore, null)}</span>`;
    }
    return `<span class="vtg-freccia-palla vtg-sfera-icona"><i class="fa-solid ${def.icona || 'fa-circle'}"></i></span>`;
}

function _vtgFrecciaEl(verso) {
    const id = verso < 0 ? 'vtgIndietro' : 'vtgAvanti';
    let el = document.getElementById(id);
    if (el) return el;
    el = document.createElement('button');
    el.type = 'button';
    el.id = id;
    el.className = 'vtg-freccia ' + (verso < 0 ? 'vtg-freccia-sx' : 'vtg-freccia-dx');
    el.hidden = true;
    el.addEventListener('click', (e) => {
        e.stopPropagation();
        const v = _vtgVicine();
        _vtgVai(verso < 0 ? v.prima : v.dopo);
    });
    document.body.appendChild(el);
    return el;
}

// Mostra/nasconde/aggiorna le frecce: _aggiornaTastoFisico e ventaglioRegistra chiamano qui.
function ventaglioAggiornaFrecce() {
    if (!document.body) return;
    const attive = document.body.classList.contains('phone-detail-open')
        && !(typeof _editModeWidget !== 'undefined' && _editModeWidget);
    const v = attive ? _vtgVicine() : { prima: null, dopo: null };
    [[-1, v.prima], [1, v.dopo]].forEach(([verso, voce]) => {
        const el = _vtgFrecciaEl(verso);
        if (!voce) { el.hidden = true; delete el.dataset.vtg; return; }
        el.hidden = false;
        const tema = typeof _ballTemaAttivo === 'function' ? _ballTemaAttivo().calotta : '';
        const chiave = voce.tab + '|' + tema + '|' + (typeof _ballPaletteWidget !== 'undefined' ? _ballPaletteWidget : '');
        if (el.dataset.vtg === chiave) return;
        el.dataset.vtg = chiave;
        const def = CATALOGO_WIDGET[voce.w];
        const nome = (typeof _ballTITOLI_BREVI !== 'undefined' && _ballTITOLI_BREVI[voce.w]) || def.titolo;
        const etichetta = (verso < 0 ? 'Indietro: ' : 'Avanti: ') + nome;
        el.title = etichetta + (verso < 0 ? ' (Alt+←)' : ' (Alt+→)');
        el.setAttribute('aria-label', etichetta);
        const palla = _vtgPallina(voce.w);
        el.innerHTML = verso < 0 ? `<span class="vtg-freccia-segno">‹</span>${palla}` : `${palla}<span class="vtg-freccia-segno">›</span>`;
    });
}

// La pagina aperta adesso (per accendere la sua pokéball e per le frecce).
function _ventaglioPaginaAperta() {
    if (!document.body.classList.contains('phone-detail-open')) return null;
    return _vtgPaginaCorrente;
}

function _ventaglioSfera(idWidget) {
    const def = CATALOGO_WIDGET[idWidget];
    const aspetto = (typeof _ballASPETTO !== 'undefined' && _ballASPETTO[idWidget]) || { emblema: 'piu', colore: null };
    // _ballSvg (non la cache): ogni ventaglio ha i suoi id dentro l'svg, niente doppioni con la home
    if (typeof BALL_ATTIVA !== 'undefined' && BALL_ATTIVA && typeof _ballSvg === 'function') {
        const inciso = (typeof prefScritteBallGet === 'function' && prefScritteBallGet())
            ? ((typeof _ballTITOLI_BREVI !== 'undefined' && _ballTITOLI_BREVI[idWidget]) || def.titolo) : null;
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

    // Le ultime pagine (al massimo 6) a semicerchio sopra il tasto, dalla più vecchia a sinistra alla
    // più recente a destra.
    const larghezza = window.innerWidth;
    const n = voci.length;
    const rx = Math.min(larghezza / 2 - 46, 120 + n * 22);
    const ry = Math.min(190, Math.max(120, cy - 120));
    let html = '';
    if (!n) {
        html += `<div class="vtg-aiuto vtg-vuoto" style="left:${cx}px;top:${cy - 110}px">Qui compariranno le ultime pagine che apri</div>`;
    } else {
        const cima = cy - 22 - ry;
        html += `<div class="vtg-aiuto" style="left:${cx}px;top:${Math.max(6, cima - 82)}px">Ultime pagine aperte · Esc per chiudere</div>`;
    }
    voci.forEach((voce, k) => {
        const ang = n === 1 ? Math.PI / 2 : Math.PI * (1 - (k + 0.5) / n);
        const x = Math.max(44, Math.min(larghezza - 44, cx + rx * Math.cos(ang)));
        const y = Math.max(40, cy - 22 - ry * Math.sin(ang));
        const def = CATALOGO_WIDGET[voce.w];
        const accesa = aperta && aperta === voce.tab;
        const nome = (typeof _ballTITOLI_BREVI !== 'undefined' && _ballTITOLI_BREVI[voce.w]) || def.titolo;
        html += `<button type="button" class="vtg-voce${accesa ? ' vtg-accesa' : ''}" role="menuitem" data-vtg="${escapeHtml(voce.tab)}" title="${escapeHtml(def.titolo)}" style="left:${x}px;top:${y}px;animation-delay:${k * 25}ms"${accesa ? ' aria-current="page"' : ''}>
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

function _ventaglioScegli(tab) {
    chiudiVentaglio();
    if (!tab) return;
    // apre subito, senza animazione di cattura (quella è solo sulle tessere della home), senza
    // cambiare l'ordine delle 6
    _vtgVai({ tab });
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

    // Alt+← / Alt+→: pagina prima / dopo. Solo con una pagina aperta e niente sopra (finestre, fogli),
    // e non dentro un campo di testo (sul Mac Option+← sposta il cursore di una parola).
    document.addEventListener('keydown', (e) => {
        if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        if (ventaglioAperto()) return;
        const t = e.target;
        if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
        if (typeof _indLivelloInCima === 'function' && typeof chiudiDettaglioWidget === 'function'
            && _indLivelloInCima() !== chiudiDettaglioWidget) return;
        const v = _vtgVicine();
        const voce = e.key === 'ArrowLeft' ? v.prima : v.dopo;
        if (!voce) return;                 // niente dove andare: Alt+← resta quello del browser
        e.preventDefault();
        _vtgVai(voce);
    });

    window.addEventListener('resize', chiudiVentaglio);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', _ventaglioAggancia);
else _ventaglioAggancia();

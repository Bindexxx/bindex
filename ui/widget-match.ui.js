// Widget e pagina Match trovati.

CATALOGO_WIDGET.match = {
        titolo: 'Match trovati', icona: 'fa-handshake',
        preview: () => {
            const scambio = typeof _numNuoviMatchScambio !== 'undefined' ? _numNuoviMatchScambio : 0;
            const wishlist = typeof _numNuoviMatchWishlist !== 'undefined' ? _numNuoviMatchWishlist : 0;
            const totale = scambio + wishlist;
            const dati = { scambio, wishlist };
            if (totale === 0) return { righe: [(typeof _matchLetturaFallita !== 'undefined' && _matchLetturaFallita) ? '—' : 'Nessuna novità'], dati };
            return { righe: [`${totale} corrispondenz${totale === 1 ? 'a nuova' : 'e nuove'}`], stato: 'ok', azioni: totale, dati };
        },
        azione: (dati, evt) => { apriDettaglioWidget('match', evt); },
};

let _matchTabAttivo = 'scambi';
let _matchDati = null;
let _matchPersonaSel = { hai: null, cerchi: null, scambi: null };
let _matchSelezionate = new Set();
let _matchMostraNascoste = false;
let _matchMenuIdx = 0;

function _matchCartaMia(id) {
    return (typeof carteReali !== 'undefined' ? carteReali : []).find(c => String(c.id) === String(id)) || null;
}

async function renderPaginaMatch() {
    const container = document.getElementById('matchLista');
    if (!container) return;
    container.innerHTML = '<p style="text-align:center; color:var(--text-muted); font-size:0.85rem; padding:1rem 0;"><i class="fa-solid fa-spinner fa-spin"></i> Cerco corrispondenze…</p>';
    _matchTabAttivo = 'scambi';
    _matchPersonaSel = { hai: null, cerchi: null, scambi: null };
    _matchSelezionate = new Set();
    _matchMostraNascoste = false;

    const userId = await authGetUserId();
    if (!userId) { container.innerHTML = ''; return; }

    const [{ data: dataScambio, error: errS }, { data: dataWishlist, error: errW }, { data: dataScambioSealed, error: errSs }, { data: dataWishlistSealed, error: errWs }] = await Promise.all([
        trovaMatch('trova_match_scambio_wishlist', userId),
        trovaMatch('trova_match_wishlist_scambio', userId),
        trovaMatch('trova_match_scambio_wishlist_sealed', userId),
        trovaMatch('trova_match_wishlist_scambio_sealed', userId),
    ]);
    if (errS || errW) {
        container.innerHTML = `<p style="text-align:center; color:var(--danger); font-size:0.85rem; padding:1rem 0;">Errore nella ricerca match: ${escapeHtml((errS || errW).message)}</p>`;
        return;
    }
    if (errSs) console.error('Errore match scambio sealed:', errSs.message);
    if (errWs) console.error('Errore match wishlist sealed:', errWs.message);

    const daCarta = (mioId) => {
        const c = _matchCartaMia(mioId) || {};
        return { nome: c.name || '', code: c.code || '', lang: c.lang || '', cond: c.cond || '', img: c.immagine || null, miaId: c.id || null };
    };
    const righe = [];
    (dataScambio || []).forEach(m => righe.push({
        chiave: `${m.mia_carta_id}_${m.altra_wishlist_id}`, lato: 'hai', tipo: 'carta', ownerAltro: m.altro_owner_id,
        ...daCarta(m.mia_carta_id), nome: m.mio_nome || daCarta(m.mia_carta_id).nome,
        prezzo: Number(m.mio_prezzo) || 0, obiettivo: m.altro_prezzo_obiettivo, oggettoId: m.mia_carta_id,
    }));
    (dataWishlist || []).forEach(m => righe.push({
        chiave: `${m.mia_wishlist_id}_${m.altra_carta_id}`, lato: 'cerchi', tipo: 'carta', ownerAltro: m.altro_owner_id,
        ...daCarta(m.mia_wishlist_id), nome: m.mio_nome || daCarta(m.mia_wishlist_id).nome,
        prezzo: Number(m.altro_prezzo) || 0, obiettivo: m.mio_prezzo_obiettivo, oggettoId: m.altra_carta_id,
        disponibili: m.altra_disponibili,
    }));
    (dataScambioSealed || []).forEach(m => righe.push({
        chiave: `s_${m.mio_prodotto_id}_${m.altra_wishlist_sealed_id}`, lato: 'hai', tipo: 'sealed', ownerAltro: m.altro_owner_id,
        nome: m.mio_nome || '', code: '', lang: '', cond: '', img: null,
        prezzo: Number(m.mio_prezzo) || 0, obiettivo: m.altro_prezzo_obiettivo, oggettoId: m.mio_prodotto_id,
    }));
    (dataWishlistSealed || []).forEach(m => righe.push({
        chiave: `s_${m.mia_wishlist_sealed_id}_${m.altro_prodotto_id}`, lato: 'cerchi', tipo: 'sealed', ownerAltro: m.altro_owner_id,
        nome: m.mio_nome || '', code: '', lang: '', cond: '', img: null,
        prezzo: Number(m.altro_prezzo) || 0, obiettivo: m.mio_prezzo_obiettivo, oggettoId: m.altro_prodotto_id,
        disponibili: m.altra_disponibili,
    }));

    let nascosti = await _matchNascostiLeggi(userId);
    if (!nascosti) {
        nascosti = new Set();
        avvisoBreve('Non riesco a leggere quali match hai nascosto: per ora li vedi tutti.', { tipo: 'errore' });
    }

    const nicknameMap = {};
    [dataScambio, dataWishlist, dataScambioSealed, dataWishlistSealed].forEach(arr => {
        (arr || []).forEach(m => { if (m.altro_nickname) nicknameMap[m.altro_owner_id] = m.altro_nickname; });
    });
    const idsDistinti = [...new Set(righe.map(r => r.ownerAltro).filter(id => id && !nicknameMap[id]))];
    if (idsDistinti.length > 0) {
        try {
            const { data: nicknamesData, error: errN } = await chatOttieniNicknames(idsDistinti);
            if (errN) console.error('Errore lettura nickname:', errN.message);
            else (nicknamesData || []).forEach(n => { if (n.nickname) nicknameMap[n.owner_id] = n.nickname; });
        } catch (e) { console.error('Errore lettura nickname:', e); }
    }

    const visti = _matchVisti();
    const nuovi = new Set(righe.filter(r => !nascosti.has(r.chiave) && !visti.has(r.chiave)).map(r => r.chiave));
    _matchDati = { righe, nicknameMap, nuovi, nascosti };

    const daSegnare = righe.filter(r => !nascosti.has(r.chiave)).map(r => r.chiave);
    if (daSegnare.length) {
        _segnaMatchVisti(daSegnare);
        if (typeof aggiornaBadgeMatch === 'function') aggiornaBadgeMatch().catch(e => console.error('aggiornaBadgeMatch:', e));
    }

    _matchRenderDaDati();
}

function _matchNomePersona(ownerId) {
    return (_matchDati && _matchDati.nicknameMap[ownerId]) || 'Un utente del gruppo';
}

function _matchEtichetta(r) {
    const ob = r.obiettivo;
    if (r.lato === 'hai') {
        if (ob == null) return { cls: 'bx-stato', testo: 'Senza budget' };
        if (r.prezzo <= Number(ob)) return { cls: 'bx-stato bx-stato-conclusa', testo: 'Nel suo budget' };
        return { cls: 'bx-stato bx-stato-attesa', testo: `${formattaEuro(r.prezzo - Number(ob))} sopra il suo budget` };
    }
    if (ob == null) return null;
    if (r.prezzo <= Number(ob)) return { cls: 'bx-stato bx-stato-conclusa', testo: 'Sotto il tuo obiettivo' };
    return { cls: 'bx-stato bx-stato-attesa', testo: `${formattaEuro(r.prezzo - Number(ob))} sopra il tuo obiettivo` };
}

function _matchRaggruppa(righe) {
    const perPersona = new Map();
    righe.forEach(r => { if (!perPersona.has(r.ownerAltro)) perPersona.set(r.ownerAltro, []); perPersona.get(r.ownerAltro).push(r); });
    return [...perPersona.entries()].map(([ownerAltro, rr]) => {
        const label = _matchNomePersona(ownerAltro);
        const inBudget = rr.filter(r => { const e = _matchEtichetta(r); return e && e.cls.includes('conclusa'); }).length;
        const tuttiNuovi = rr.filter(r => _matchDati.nuovi.has(r.chiave)).length;
        return { ownerAltro, label, labelSafe: escapeJsAttr(label), righe: rr, inBudget, nuovi: tuttiNuovi, totale: rr.reduce((t, r) => t + r.prezzo, 0) };
    });
}

function _matchRenderDaDati() {
    const container = document.getElementById('matchLista');
    if (!container || !_matchDati) return;
    _matchMenuIdx = 0;
    const { righe, nascosti, nuovi } = _matchDati;
    const visibili = righe.filter(r => !nascosti.has(r.chiave));
    const nascoste = righe.filter(r => nascosti.has(r.chiave));

    if (visibili.length === 0 && nascoste.length === 0) {
        container.innerHTML = '<p class="match-vuoto">Nessuna corrispondenza al momento.</p>';
        return;
    }

    const righeCerchi = visibili.filter(r => r.lato === 'cerchi');
    const righeHai = visibili.filter(r => r.lato === 'hai');
    const suggeriti = _matchSuggerimenti(visibili);
    const conta = { scambi: suggeriti.length, cerchi: righeCerchi.length, hai: righeHai.length };
    let tab = _matchTabAttivo;
    if (!conta[tab]) tab = ['scambi', 'cerchi', 'hai'].find(t => conta[t]) || tab;
    _matchTabAttivo = tab;

    const persone = new Set(visibili.map(r => r.ownerAltro)).size;
    const nNuove = visibili.filter(r => nuovi.has(r.chiave)).length;
    const riepilogo = `<b>${visibili.length} corrispondenz${visibili.length === 1 ? 'a' : 'e'}</b><span class="match-riep-pc"> con ${persone} person${persone === 1 ? 'a' : 'e'} del gruppo</span>${nNuove ? ` · <b class="match-rosso">${nNuove} nuov${nNuove === 1 ? 'a' : 'e'}</b>` : ''}`;

    const tabBtn = (id, icona, testo, n) =>
        `<button type="button" class="match-tabbtn ${tab === id ? 'attivo' : ''}" onclick="_matchCambiaTab('${id}')"><i class="fa-solid ${icona}"></i> <span class="match-tab-testo">${testo}</span> &middot; ${n}</button>`;
    const tabsHtml = `<div class="match-tabs match-tabs-3">${tabBtn('scambi', 'fa-handshake', 'Scambi', suggeriti.length)}${tabBtn('cerchi', 'fa-heart', 'Lo cerchi', righeCerchi.length)}${tabBtn('hai', 'fa-right-left', 'Lo hai tu', righeHai.length)}</div>`;

    if (tab === 'scambi') {
        if (suggeriti.length && !suggeriti.some(g => g.ownerAltro === _matchPersonaSel.scambi)) _matchPersonaSel.scambi = suggeriti[0].ownerAltro;
        const elencoS = suggeriti.map(g => {
            const d = g.sugg.differenza;
            const chip = Math.abs(d) < 0.005 ? '<span class="bx-stato bx-stato-conclusa">Pari</span>' : `<span class="bx-stato">${d > 0 ? '+' : '−'}${formattaEuro(Math.abs(d))}</span>`;
            return `<div class="match-mrow ${g.ownerAltro === _matchPersonaSel.scambi ? 'sel' : ''}" role="button" tabindex="0" onclick="_matchSelezionaPersona('${g.ownerAltro}')">
                <div class="match-avatar" data-avatar-utente="${g.ownerAltro}">${escapeHtml(g.label.charAt(0).toUpperCase())}</div>
                <div class="match-mtesto"><div class="match-persona-nome">${escapeHtml(g.label)}${g.nuovi ? ' <span class="match-punto"></span>' : ''}</div><div class="match-persona-sotto">ricevi ${g.sugg.ricevi.length} · dai ${g.sugg.dai.length}</div></div>
                ${chip}<i class="fa-solid fa-chevron-right match-freccia"></i></div>`;
        }).join('');
        const cardsS = suggeriti.length
            ? suggeriti.map(g => _matchCardScambioHtml(g, g.ownerAltro === _matchPersonaSel.scambi)).join('')
            : '<p class="match-vuoto">Nessuno scambio possibile per ora: serve qualcuno che abbia una cosa che cerchi e cerchi una cosa tua.</p>';
        container.innerHTML = `
        <p class="pg-sotto match-riepilogo">${riepilogo}</p>
        <div class="match-layout">
            ${tabsHtml}
            <div class="match-master">
                <div class="match-descr">Persone con cui potete scambiare: hanno qualcosa che cerchi e cercano qualcosa di tuo. Prima di inviare puoi cambiare tutto.</div>
                ${elencoS}
            </div>
            <div class="match-dettaglio">${cardsS}</div>
        </div>`;
        if (typeof fotoProfiloApplica === 'function') fotoProfiloApplica(container);
        return;
    }

    const righeTab = tab === 'cerchi' ? righeCerchi : righeHai;
    const nascosteTab = nascoste.filter(r => r.lato === tab);
    const gruppi = _matchRaggruppa(righeTab);
    const gruppiNascosti = _matchMostraNascoste ? _matchRaggruppa(nascosteTab) : [];
    if (gruppi.length && !gruppi.some(g => g.ownerAltro === _matchPersonaSel[tab])) _matchPersonaSel[tab] = gruppi[0].ownerAltro;

    const descr = tab === 'cerchi' ? 'Cose della tua Wishlist che qualcuno del gruppo ha in Scambio' : 'Cose tue in Scambio che qualcuno del gruppo ha in Wishlist';
    const vuoto = tab === 'cerchi'
        ? 'Nessuna corrispondenza: nessuno ha ancora ciò che cerchi in Wishlist.'
        : 'Nessuna corrispondenza: nulla di tuo che gli altri stiano cercando al momento.';

    const elencoPC = gruppi.map(g => {
        const sotto = tab === 'cerchi'
            ? `${g.righe.length} cart${g.righe.length === 1 ? 'a' : 'e'} della tua Wishlist · ${formattaEuro(g.totale)}`
            : `cerca ${g.righe.length} tu${g.righe.length === 1 ? 'a carta' : 'e carte'} in Scambio`;
        const chip = g.inBudget ? `<span class="bx-stato bx-stato-conclusa">${g.inBudget} ${tab === 'cerchi' ? 'sotto obiettivo' : 'nel budget'}</span>` : '';
        return `<div class="match-mrow ${g.ownerAltro === _matchPersonaSel[tab] ? 'sel' : ''}" role="button" tabindex="0" onclick="_matchSelezionaPersona('${g.ownerAltro}')">
            <div class="match-avatar" data-avatar-utente="${g.ownerAltro}">${escapeHtml(g.label.charAt(0).toUpperCase())}</div>
            <div class="match-mtesto"><div class="match-persona-nome">${escapeHtml(g.label)}${g.nuovi ? ' <span class="match-punto"></span>' : ''}</div><div class="match-persona-sotto">${sotto}</div></div>
            ${chip}<i class="fa-solid fa-chevron-right match-freccia"></i></div>`;
    }).join('');

    const nascosteHtml = nascosteTab.length
        ? `<div class="match-nascoste"><i class="fa-solid fa-eye-slash"></i> ${nascosteTab.length} nascost${nascosteTab.length === 1 ? 'a' : 'e'} · <a href="#" onclick="event.preventDefault(); _matchToggleNascoste()">${_matchMostraNascoste ? 'Nascondi' : 'Mostra'}</a></div>`
        : '';

    const card = (g, nasc) => _matchCardPersonaHtml(g, tab === 'cerchi', nasc, g.ownerAltro === _matchPersonaSel[tab]);
    const cards = gruppi.length
        ? gruppi.map(g => card(g, false)).join('')
        : `<p class="match-vuoto">${vuoto}</p>`;
    const cardsNasc = gruppiNascosti.map(g => card(g, true)).join('');

    container.innerHTML = `
        <p class="pg-sotto match-riepilogo">${riepilogo}</p>
        <div class="match-layout">
            ${tabsHtml}
            <div class="match-master">
                <div class="match-descr">${descr}</div>
                ${elencoPC}
                ${nascosteHtml}
            </div>
            <div class="match-dettaglio">${cards}${cardsNasc}${nascosteTab.length ? `<div class="match-nascoste match-nascoste-tel"><i class="fa-solid fa-eye-slash"></i> ${nascosteTab.length} nascost${nascosteTab.length === 1 ? 'a' : 'e'} · <a href="#" onclick="event.preventDefault(); _matchToggleNascoste()">${_matchMostraNascoste ? 'Nascondi' : 'Mostra'}</a></div>` : ''}</div>
        </div>`;
    if (typeof fotoProfiloApplica === 'function') fotoProfiloApplica(container);
}

// Chi ha carte che cerchi ha per forza un binder Scambio, che è sempre pubblico. rel="opener": la scheda nuova riceve anche
// l'accesso di chi non ha scelto "Resta collegato", così la visita conta per le missioni.
function _matchLinkScambioHtml(g) {
    if (!_matchDati.righe.some(r => r.ownerAltro === g.ownerAltro && r.lato === 'cerchi' && r.tipo === 'carta')) return '';
    const testo = `Guarda lo Scambio di ${escapeHtml(g.label)}`;
    return `<a class="match-icobtn match-scrivi" href="binder-pubblico.html?scambio=${encodeURIComponent(g.ownerAltro)}" target="_blank" rel="opener" title="${testo}" aria-label="${testo}"><i class="fa-solid fa-layer-group"></i><span class="match-pc"> Il suo Scambio</span></a>`;
}

function _matchCardPersonaHtml(g, eCerchi, nascoste, selPC) {
    const n = g.righe.length;
    const sotto = eCerchi
        ? `ha ${n} cart${n === 1 ? 'a' : 'e'} della tua Wishlist · totale ${formattaEuro(g.totale)}`
        : `cerca ${n} tu${n === 1 ? 'a carta' : 'e carte'} in Scambio · valore ${formattaEuro(g.totale)}`;
    const titoloPC = eCerchi ? `${escapeHtml(g.label)} ha ${n} ${n === 1 ? 'carta' : 'carte'} che cerchi` : `${escapeHtml(g.label)} cerca ${n} tu${n === 1 ? 'a carta' : 'e carte'}`;
    const selezionate = eCerchi ? g.righe.filter(r => _matchSelezionate.has(r.chiave)) : [];
    const azioneFondo = nascoste ? '' : (eCerchi
        ? `<button type="button" class="match-fondo ${selezionate.length ? 'attivo' : ''}" ${selezionate.length ? '' : 'disabled'} onclick="_matchRichiediSelezionate('${g.ownerAltro}')"><i class="fa-solid fa-right-left"></i> Proponi uno scambio${selezionate.length ? ` (${selezionate.length})` : ''}</button>`
        : `<button type="button" class="match-fondo attivo" onclick="_matchProponiTutte('${g.ownerAltro}')"><i class="fa-solid fa-right-left"></i> Proponi a ${escapeHtml(g.label)}</button>`);
    return `
        <div class="match-persona ${nascoste ? 'match-persona-nasc' : ''} ${selPC ? 'match-persona-sel' : ''}" data-owner="${g.ownerAltro}">
            <div class="match-persona-head">
                <div class="match-avatar" data-avatar-utente="${g.ownerAltro}">${escapeHtml(g.label.charAt(0).toUpperCase())}</div>
                <div style="flex:1; min-width:0;">
                    <div class="match-persona-nome"><span class="match-tel">${escapeHtml(g.label)}</span><span class="match-pc">${titoloPC}</span></div>
                    <div class="match-persona-sotto">${nascoste ? 'nascoste' : sotto}</div>
                </div>
                ${_matchLinkScambioHtml(g)}<button type="button" class="match-icobtn match-scrivi" onclick="event.stopPropagation(); _contattaPersonaMatch('${g.ownerAltro}', '${g.labelSafe}')" title="Scrivi a ${g.labelSafe}" aria-label="Scrivi a ${g.labelSafe}"><i class="fa-solid fa-comment"></i><span class="match-pc"> Scrivi a ${escapeHtml(g.label)}</span></button>
            </div>
            ${g.righe.map(r => _matchRigaHtml(r, eCerchi, g, nascoste)).join('')}
            ${azioneFondo ? `<div class="match-persona-fondo">${azioneFondo}</div>` : ''}
        </div>`;
}

function _matchRigaHtml(r, eCerchi, g, nascosta) {
    const idx = _matchMenuIdx++;
    const chiaveSafe = escapeJsAttr(r.chiave);
    const src = _urlImmagineVisualizzabile(r.img, 96);
    const zoom = (r.tipo === 'carta' && r.miaId) ? ` onclick="event.stopPropagation(); apriImmagineIngrandita('${escapeJsAttr(String(r.miaId))}')"` : '';
    const miniatura = `<span class="bx-lente match-thumb"${zoom}>${src ? `<img class="match-img" src="${src}" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'match-img match-img-vuota',innerHTML:'<i class=&quot;fa-solid fa-image&quot;></i>'}))">` : `<span class="match-img match-img-vuota"><i class="fa-solid ${r.tipo === 'sealed' ? 'fa-box' : 'fa-image'}"></i></span>`}</span>`;
    const meta = [r.code, r.lang, r.cond].filter(Boolean).map(escapeHtml).join(' · ');
    const eti = _matchEtichetta(r);
    const prezzoTesto = eCerchi
        ? `Lo ha in Scambio a <b>${formattaEuro(r.prezzo)}</b>${r.obiettivo != null ? ` · tuo obiettivo ${formattaEuro(r.obiettivo)}` : ''}${r.disponibili > 0 ? ` · ne ha ${r.disponibili}` : ''}`
        : `Tuo in Scambio a <b>${formattaEuro(r.prezzo)}</b>${r.obiettivo != null ? ` · lo cerca fino a ${formattaEuro(r.obiettivo)}` : ' · nessun limite di prezzo'}`;
    const nuovo = _matchDati.nuovi.has(r.chiave) ? ' <span class="match-nuovo">NUOVO</span>' : '';
    const spunta = (eCerchi && !nascosta)
        ? `<input type="checkbox" class="match-spunta" ${_matchSelezionate.has(r.chiave) ? 'checked' : ''} onclick="event.stopPropagation(); _matchToggleSpunta('${chiaveSafe}')" aria-label="Seleziona ${escapeHtml(r.nome)}">` : '';
    const primaria = nascosta ? '' : `<button type="button" class="match-azione match-pc-flex" onclick="event.stopPropagation(); _matchRichiediUna('${chiaveSafe}')"><i class="fa-solid fa-right-left"></i> Proponi</button>`;
    const voceMenu = nascosta
        ? `<button type="button" onclick="_matchChiudiMenuAperto(); _riattivaMatch('${chiaveSafe}')"><i class="fa-solid fa-eye"></i> Mostra di nuovo</button>`
        : `<button type="button" onclick="_matchChiudiMenuAperto(); _nascondiMatch('${chiaveSafe}', event)"><i class="fa-solid fa-eye-slash"></i> Nascondi</button>`;
    return `
        <div class="match-riga">
            ${spunta}${miniatura}
            <div class="match-riga-testo">
                <div class="match-riga-nome">${escapeHtml(r.nome || '(senza nome)')}${nuovo}</div>
                ${meta ? `<div class="match-riga-meta">${meta}</div>` : ''}
                <div class="match-riga-prezzo">${prezzoTesto}</div>
                ${eti ? `<span class="${eti.cls}">${eti.testo}</span>` : ''}
            </div>
            ${primaria}
            <button type="button" class="match-icobtn" onclick="_matchToggleMenu(${idx}, event)" title="Altre azioni" aria-label="Altre azioni"><i class="fa-solid fa-ellipsis-vertical"></i></button>
            <div class="match-menu" id="matchMenu_${idx}">${voceMenu}</div>
        </div>`;
}

function _matchCambiaTab(tab) { _matchTabAttivo = tab; _matchRenderDaDati(); }
function _matchSelezionaPersona(ownerId) { _matchPersonaSel[_matchTabAttivo] = ownerId; _matchRenderDaDati(); }
function _matchToggleNascoste() { _matchMostraNascoste = !_matchMostraNascoste; _matchRenderDaDati(); }
function _matchToggleSpunta(chiave) {
    if (_matchSelezionate.has(chiave)) _matchSelezionate.delete(chiave); else _matchSelezionate.add(chiave);
    _matchRenderDaDati();
}

// Righe di Match → oggetti della finestra della proposta (uno per oggetto, anche se combacia due volte).
function _matchVociProposta(righe) {
    const viste = new Set();
    return (righe || []).filter(r => r.oggettoId && !viste.has(r.tipo + ':' + r.oggettoId) && viste.add(r.tipo + ':' + r.oggettoId))
        .map(r => ({ tipo: r.tipo, oggettoId: r.oggettoId, quantita: 1 }));
}
function _matchApriProposta(ownerId, righeRicevi, righeDai) {
    const chiavi = [...righeRicevi, ...righeDai].map(r => r.chiave);
    apriPropostaScambio({
        altroId: ownerId, nomeAltro: _matchNomePersona(ownerId),
        ricevi: _matchVociProposta(righeRicevi), dai: _matchVociProposta(righeDai),
        dopoInvio: () => _matchRichiestaInviata(chiavi),
    });
}
function _matchRichiediUna(chiave) {
    const r = _matchDati && _matchDati.righe.find(x => x.chiave === chiave);
    if (!r) return;
    if (r.lato === 'cerchi') _matchApriProposta(r.ownerAltro, [r], []);
    else _matchApriProposta(r.ownerAltro, [], [r]);
}
function _matchRichiediSelezionate(ownerId) {
    if (!_matchDati) return;
    const righe = _matchDati.righe.filter(r => r.ownerAltro === ownerId && r.lato === 'cerchi' && _matchSelezionate.has(r.chiave));
    if (!righe.length) return;
    _matchApriProposta(ownerId, righe, []);
}
// "Lo hai tu": tutte le cose tue che quella persona cerca, da togliere o completare nella finestra.
function _matchProponiTutte(ownerId) {
    if (!_matchDati) return;
    const righe = _matchDati.righe.filter(r => r.ownerAltro === ownerId && r.lato === 'hai' && !_matchDati.nascosti.has(r.chiave));
    _matchApriProposta(ownerId, [], righe);
}
function _matchRichiestaInviata(chiavi) {
    (chiavi || []).forEach(c => _matchSelezionate.delete(c));
    _matchRenderDaDati();
}

// Scambi possibili: per ogni persona con match nei due versi, una parte di quello che cerchi e una
// di quello che cerca, con valori vicini (utils/scambi.js).
function _matchSuggerimenti(visibili) {
    if (!_matchDati || typeof scambiSuggerito !== 'function') return [];
    const perPersona = new Map();
    const viste = new Set();
    visibili.forEach(r => {
        if (!r.oggettoId) return;
        const k = r.ownerAltro + '|' + r.lato + '|' + r.tipo + ':' + r.oggettoId;
        if (viste.has(k)) return;
        viste.add(k);
        if (!perPersona.has(r.ownerAltro)) perPersona.set(r.ownerAltro, { cerchi: [], hai: [] });
        perPersona.get(r.ownerAltro)[r.lato].push(r);
    });
    const out = [];
    perPersona.forEach((x, ownerAltro) => {
        const sugg = scambiSuggerito(x.cerchi, x.hai);
        if (!sugg) return;
        const label = _matchNomePersona(ownerAltro);
        out.push({
            ownerAltro, label, labelSafe: escapeJsAttr(label), sugg,
            altriCerchi: x.cerchi.length - sugg.ricevi.length, altriHai: x.hai.length - sugg.dai.length,
            nuovi: [...sugg.ricevi, ...sugg.dai].filter(r => _matchDati.nuovi.has(r.chiave)).length,
        });
    });
    return out.sort((a, b) => Math.abs(a.sugg.differenza) - Math.abs(b.sugg.differenza)
        || (b.sugg.valoreRicevi + b.sugg.valoreDai) - (a.sugg.valoreRicevi + a.sugg.valoreDai));
}

function _matchCardScambioHtml(g, selPC) {
    const s = g.sugg;
    const d = s.differenza;
    const voce = (r) => {
        const src = _urlImmagineVisualizzabile(r.img, 64);
        const img = src ? `<img class="match-sugg-img" src="${src}" alt="" loading="lazy" onerror="this.remove()">` : `<span class="match-sugg-img match-img-vuota"><i class="fa-solid ${r.tipo === 'sealed' ? 'fa-box' : 'fa-image'}"></i></span>`;
        return `<div class="match-sugg-voce">${img}<span class="match-sugg-nome">${escapeHtml(r.nome || '(senza nome)')}</span><b>${formattaEuro(r.prezzo)}</b></div>`;
    };
    const altri = (n, chi) => n > 0 ? `<div class="match-sugg-altri">+ ${n} altr${n === 1 ? 'o' : 'i'} che ${chi}: li aggiungi nella proposta</div>` : '';
    const saldo = Math.abs(d) < 0.005 ? 'Pari: date e ricevete lo stesso valore'
        : (d > 0 ? `Ricevi ${formattaEuro(d)} in più: puoi pareggiare con gli euro` : `Dai ${formattaEuro(-d)} in più: puoi chiedere la differenza in euro`);
    return `
        <div class="match-persona match-sugg ${selPC ? 'match-persona-sel' : ''}" data-owner="${g.ownerAltro}">
            <div class="match-persona-head">
                <div class="match-avatar" data-avatar-utente="${g.ownerAltro}">${escapeHtml(g.label.charAt(0).toUpperCase())}</div>
                <div style="flex:1; min-width:0;">
                    <div class="match-persona-nome"><span class="match-tel">${escapeHtml(g.label)}</span><span class="match-pc">Scambio possibile con ${escapeHtml(g.label)}</span></div>
                    <div class="match-persona-sotto">ricevi ${s.ricevi.length} · dai ${s.dai.length}${Math.abs(d) < 0.005 ? ' · pari' : ''}</div>
                </div>
                ${_matchLinkScambioHtml(g)}<button type="button" class="match-icobtn match-scrivi" onclick="event.stopPropagation(); _contattaPersonaMatch('${g.ownerAltro}', '${g.labelSafe}')" title="Scrivi a ${g.labelSafe}" aria-label="Scrivi a ${g.labelSafe}"><i class="fa-solid fa-comment"></i><span class="match-pc"> Scrivi</span></button>
            </div>
            <div class="match-sugg-lati">
                <div class="match-sugg-lato"><div class="match-sugg-tit">Ricevi <b>${formattaEuro(s.valoreRicevi)}</b></div>${s.ricevi.map(voce).join('')}${altri(g.altriCerchi, 'cerchi')}</div>
                <div class="match-sugg-lato"><div class="match-sugg-tit">Tu dai <b>${formattaEuro(s.valoreDai)}</b></div>${s.dai.map(voce).join('')}${altri(g.altriHai, 'cerca')}</div>
            </div>
            <div class="match-sugg-saldo">${saldo}</div>
            <div class="match-sugg-fondo"><button type="button" class="match-fondo attivo" onclick="_matchApriSuggerimento('${g.ownerAltro}')"><i class="fa-solid fa-right-left"></i> Prepara la proposta</button></div>
        </div>`;
}

function _matchApriSuggerimento(ownerId) {
    if (!_matchDati) return;
    const g = _matchSuggerimenti(_matchDati.righe.filter(r => !_matchDati.nascosti.has(r.chiave))).find(x => x.ownerAltro === ownerId);
    if (g) _matchApriProposta(ownerId, g.sugg.ricevi, g.sugg.dai);
}

function _matchToggleMenu(idx, evt) {
    evt.stopPropagation();
    const menu = document.getElementById('matchMenu_' + idx);
    if (!menu) return;
    const giaAperto = menu.classList.contains('aperto');
    _matchChiudiMenuAperto();
    if (!giaAperto) {
        menu.classList.add('aperto');
        setTimeout(() => { document.addEventListener('click', _matchChiudiMenuAperto, { once: true }); }, 0);
    }
}
function _matchChiudiMenuAperto() {
    document.querySelectorAll('#match .match-menu.aperto').forEach(m => m.classList.remove('aperto'));
}

// null = non si sono potuti leggere: chi salva si ferma, o scriverebbe un elenco con dentro solo l'ultimo.
async function _matchNascostiLeggi(userId) {
    const { data, error } = await userSettingsGet(userId);
    if (error) { console.error('[match] nascosti:', error.message); return null; }
    try { return new Set(JSON.parse((data && data.match_nascosti) || '[]')); }
    catch (e) { console.error('[match] nascosti:', e); return new Set(); }
}

async function _nascondiMatch(chiave, evt) {
    const tile = evt?.currentTarget?.closest('.match-riga') || evt?.target?.closest?.('.match-riga');
    if (tile) tile.style.display = 'none';
    await _matchAggiornaNascosti(chiave, true);
}

async function _riattivaMatch(chiave) {
    await _matchAggiornaNascosti(chiave, false);
}

// Uno dopo l'altro: ognuno rilegge l'elenco e lo riscrive.
let _matchNascostiFila = Promise.resolve();
function _matchAggiornaNascosti(chiave, nascondi) {
    _matchNascostiFila = _matchNascostiFila.then(() => _matchSalvaNascosto(chiave, nascondi)).catch(e => console.error('[match] nascosti:', e));
    return _matchNascostiFila;
}

async function _matchSalvaNascosto(chiave, nascondi) {
    const userId = await authGetUserId();
    if (!userId) return;
    const attuali = await _matchNascostiLeggi(userId);
    if (attuali) { if (nascondi) attuali.add(chiave); else attuali.delete(chiave); }
    const { error } = attuali ? await userSettingsUpsertMatchNascosti(userId, [...attuali]) : { error: true };
    if (error) mostraAvviso(`❌ Match non ${nascondi ? 'nascosto' : 'rimesso'}: controlla la connessione e riprova.`);
    if (!_matchDati) return;
    if (!error) {
        _matchDati.nascosti = attuali;
        if (nascondi) _matchSelezionate.delete(chiave);
    }
    _matchRenderDaDati();   // se non si è salvato la riga torna al suo posto
}

function _contattaPersonaMatch(ownerAltro, personaLabel) {
    apriChat(ownerAltro, personaLabel);
}

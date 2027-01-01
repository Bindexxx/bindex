// Widget e pagina Sealed.

let _sealedLetturaFallita = false;

async function caricaProdottiSealedReali() {
    const userId = await authGetUserId();
    if (!userId) return;

    const { data, error } = await sealedListMie(userId);
    if (error) {
        console.error('Errore caricamento prodotti sealed:', error.message);
        _sealedLetturaFallita = true;
        return;
    }
    _sealedLetturaFallita = false;

    prodottiSealedReali = (data || []).map(r => ({
        id: r.id,
        name: r.nome || '',
        codice: r.codice || '',
        setEspansione: r.set_espansione || '',
        qty: r.qty || 1,
        lingua: r.lingua || 'IT',
        integrita: r.integrita_packaging || 'sigillato_integro',
        price: r.prezzo != null ? Number(r.prezzo) : 0,
        prezzoCardmarket: r.prezzo_cardmarket != null ? Number(r.prezzo_cardmarket) : null,
        // sql/150: minimo di Cardmarket e se il prezzo viene da un'offerta con l'integrità del prodotto
        prezzoMinimoCm: r.prezzo_minimo_cm != null ? Number(r.prezzo_minimo_cm) : null,
        prezzoDaIntegrita: typeof r.prezzo_da_integrita === 'boolean' ? r.prezzo_da_integrita : null,
        prezzoAcquisto: r.prezzo_acquisto != null ? Number(r.prezzo_acquisto) : null,
        dataAcquisizione: r.data_acquisizione || null,
        note: r.note || '',
        immagine: r.immagine || null,
        url: r.url || null,
    }));
}

CATALOGO_WIDGET.sealed = {
        titolo: 'Sealed', icona: 'fa-box-archive',
        preview: () => {
            const prodotti = prodottiSealedReali;
            if (prodotti.length === 0 && _sealedLetturaFallita) return { righe: ['—'] };
            if (prodotti.length === 0) return { righe: ['Nessun prodotto'], dati: { totale: 0, valore: 0, lista: [] } };
            const perValore = prodotti.slice().sort((a, b) => (b.price || 0) - (a.price || 0));
            const inEvidenza = perValore[0];
            const valore = prodotti.reduce((t, p) => t + (Number(p.price) || 0) * (Number(p.qty) || 1), 0);
            return {
                righe: [`${prodotti.length} prodotti`, inEvidenza.name || ''],
                dati: {
                    totale: prodotti.length, valore,
                    lista: perValore.slice(0, 3).map(p => ({ nome: p.name || '—', prezzo: Number(p.price) || 0 }))
                }
            };
        },
        tab: 'sealed',
};

let _sealedProdottiComputati = [];
let _sealedOrdinamento = 'valore';
let _sealedRicercaTesto = '';
let _sealedDettaglioId = null;

// Gli scaffali su cui sta un prodotto, senza lo Scambio (per quello c'è _offertiInScambio).
function _sealedScaffaliDi(prodottoId) {
    const suoi = new Set(_scaffaliRighe.filter(r => r.prodotto_id === prodottoId).map(r => r.scaffale_id));
    return _scaffaliElenco.filter(s => s.tipo !== 'scambio' && suoi.has(s.id));
}

async function _sealedApriInserimento() {
    if (!(await caricaInserimento())) return;   // liste e scelta dal catalogo
    await apriDettaglioWidget('inserimento', null);
    impostaTipoInserimento('sealed');
}

const _SEALED_TESTA = `
        <div class="page-header sl-testa">
            <span class="page-title">Sealed</span>
            <button type="button" class="sl-btn sl-btn-pieno" onclick="_sealedApriInserimento()"><i class="fa-solid fa-plus"></i> Aggiungi</button>
        </div>`;

async function renderPaginaSealed() {
    const container = document.getElementById('sealedContenuto');
    _sealedDettaglioId = null;
    _sealedRicercaTesto = '';
    _sealedOrdinamento = prefFiltroPaginaScegli('sealed', 'ordine', ['valore', 'quantita', 'alfabetico'], 'valore');
    if (!container.innerHTML.trim()) container.innerHTML = _SEALED_TESTA + '<p class="pg-sotto">Caricamento…</p>';

    const [, scaffaliLetti] = await Promise.all([caricaProdottiSealedReali(), _scaffaliPronti()]);
    if (!scaffaliLetti || _sealedLetturaFallita) {
        container.innerHTML = _SEALED_TESTA + nonLetto('i prodotti sealed', 'renderPaginaSealed()');
        return;
    }
    _sealedDisegna();
    // su PC la scheda di fianco non resta vuota: il prodotto che vale di più, se intanto non ne è stato scelto uno
    if (_sealedEPC() && !_sealedDettaglioId && _sealedProdottiComputati.length) {
        _sealedApriDettaglio(_sealedProdottiComputati.reduce((a, b) => (b.valoreTotale > a.valoreTotale ? b : a)).id);
    }
}

// Tutta la pagina, com'è adesso: anche dopo una modifica, perché cambiano i conteggi in testata.
function _sealedDisegna() {
    if (!paginaAperta('sealed')) return;
    const container = document.getElementById('sealedContenuto');
    _sealedProdottiComputati = prodottiSealedReali.map(p => ({
        id: p.id, nome: p.name || '—', codice: p.codice, immagine: p.immagine, qty: p.qty,
        valoreTotale: p.price * p.qty,
        inScambio: _offertiInScambio(p.id),
        scaffale: _sealedScaffaliDi(p.id).map(_scaNomeScaffale).join(', '),
    }));
    const totale = _sealedProdottiComputati.length;
    if (!totale) {
        container.innerHTML = _SEALED_TESTA + '<div class="stato-vuoto"><i class="fa-solid fa-box"></i><br>Nessun prodotto sealed al momento.</div>';
        return;
    }

    const valore = _sealedProdottiComputati.reduce((t, r) => t + r.valoreTotale, 0);
    const nScaffali = _scaffaliElenco.filter(s => s.tipo !== 'scambio' && _scaffaliRighe.some(r => r.scaffale_id === s.id)).length;
    const chip = (ord, testo) => `<span class="sl-chip${_sealedOrdinamento === ord ? ' attivo' : ''}" data-ord="${ord}" role="button" tabindex="0" aria-pressed="${_sealedOrdinamento === ord}" onclick="_sealedImpostaOrdinamento('${ord}')">${testo}</span>`;
    container.innerHTML = `
        <div class="sl-layout">
        <div class="sl-pagina" id="sealedVistaElenco">
            ${_SEALED_TESTA}
            <div class="sl-stat">
                <div><i class="fa-solid fa-box"></i><b>${totale}</b><span>prodott${totale === 1 ? 'o' : 'i'}</span></div>
                <div><i class="fa-solid fa-coins"></i><b>${formattaEuro(valore)}</b><span>valore</span></div>
                <div><i class="fa-solid fa-box-archive"></i><b>${nScaffali}</b><span>scaffal${nScaffali === 1 ? 'e' : 'i'}</span></div>
            </div>
            <div class="sl-cerca"><i class="fa-solid fa-magnifying-glass"></i><input type="text" placeholder="Cerca tra i sealed…" value="${escapeHtml(_sealedRicercaTesto)}" oninput="_sealedCercaInput(this.value)"></div>
            <div class="sl-chips">${chip('valore', 'Valore')}${chip('quantita', 'Quantità')}${chip('alfabetico', 'A → Z')}</div>
            <div id="sealedElenco"></div>
        </div>
        <div class="sl-pagina" id="sealedVistaDettaglio"></div>
        </div>
    `;
    _sealedRenderElenco();
    _sealedMostraDettaglio();
}

function _sealedEPC() { return document.getElementById('sealed').clientWidth >= 780; }

function _sealedImpostaOrdinamento(ordine) {
    _sealedOrdinamento = ordine;
    prefFiltroPaginaSet('sealed', 'ordine', ordine);
    document.querySelectorAll('#sealed .sl-chip').forEach(el => {
        el.classList.toggle('attivo', el.dataset.ord === ordine);
        el.setAttribute('aria-pressed', el.dataset.ord === ordine);
    });
    _sealedRenderElenco();
}

function _sealedCercaInput(valore) {
    _sealedRicercaTesto = valore;
    _sealedRenderElenco();
}

function _sealedFigHtml(immagine, grande) {
    const src = immagine ? (_urlImmagineVisualizzabile(immagine, grande ? 320 : 120) || '') : '';
    return `<div class="sl-fig${grande ? ' sl-fig-grande' : ''}">${src ? `<img src="${src}" alt="" onerror="this.remove();">` : '<i class="fa-solid fa-box"></i>'}</div>`;
}

function _sealedRenderElenco() {
    const cercato = _sealedRicercaTesto.toLowerCase();
    const righe = _sealedProdottiComputati.filter(r => r.nome.toLowerCase().includes(cercato));
    if (_sealedOrdinamento === 'valore') righe.sort((a, b) => b.valoreTotale - a.valoreTotale);
    else if (_sealedOrdinamento === 'quantita') righe.sort((a, b) => b.qty - a.qty);
    else righe.sort((a, b) => a.nome.localeCompare(b.nome));

    document.getElementById('sealedElenco').innerHTML = righe.map(r => {
        const sotto = [r.codice || null, `×${r.qty}`, r.inScambio > 0 ? 'in Scambio' : null].filter(Boolean).join(' · ');
        return `
            <div class="sl-riga${r.id === _sealedDettaglioId ? ' sel' : ''}" data-id="${escapeHtml(r.id)}" role="button" tabindex="0" onclick="_sealedApriDettaglio('${escapeJsAttr(r.id)}')">
                ${_sealedFigHtml(r.immagine)}
                <div class="sl-riga-testo"><b>${escapeHtml(r.nome)}</b><span>${escapeHtml(sotto)}</span></div>
                <div class="sl-riga-destra"><b>${formattaEuro(r.valoreTotale)}</b><span>${r.scaffale ? escapeHtml(r.scaffale) : 'nessuno scaffale'}</span></div>
                <i class="fa-solid fa-chevron-right sl-freccia"></i>
            </div>`;
    }).join('') || '<p style="text-align:center; color:var(--text-muted); font-size:0.82rem; padding:1.2rem 0;">Nessun prodotto corrisponde alla ricerca.</p>';
}

function _sealedDataLunga(iso) {
    if (!iso) return null;
    const d = new Date(iso);
    if (isNaN(d.getTime())) return null;
    return d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' }).replace(/\./g, '');
}

function _sealedApriDettaglio(id) {
    _sealedDettaglioId = id;
    document.querySelectorAll('#sealedElenco .sl-riga').forEach(r => r.classList.toggle('sel', r.dataset.id === id));
    _sealedMostraDettaglio();
    if (!_sealedEPC()) document.getElementById('sealed').scrollTop = 0;
}

function _sealedChiudiDettaglio() {
    _sealedDettaglioId = null;
    _sealedMostraDettaglio();
}

// La scheda del prodotto scelto: di fianco all'elenco su PC, al suo posto sul telefono. Senza prodotto resta l'elenco.
function _sealedMostraDettaglio() {
    const p = prodottiSealedReali.find(x => x.id === _sealedDettaglioId);
    const det = document.getElementById('sealedVistaDettaglio');
    document.getElementById('sealedVistaElenco').style.display = p && !_sealedEPC() ? 'none' : '';
    det.style.display = p ? '' : 'none';
    if (!p) return;
    const eur = formattaEuro, id = escapeJsAttr(p.id);
    const integrita = { sigillato_integro: 'Sigillato integro', sigillato: 'Sigillato', aperto: 'Aperto' }[p.integrita] || String(p.integrita || '').replace(/_/g, ' ');
    const lingue = { IT: 'Italiano', EN: 'Inglese', JP: 'Giapponese', DE: 'Tedesco', FR: 'Francese', ES: 'Spagnolo' };
    const sopra = [p.setEspansione || p.codice, lingue[p.lingua] || p.lingua, integrita].filter(Boolean).join(' · ');

    let guadagno = '';
    if (p.prezzoAcquisto != null && p.prezzoAcquisto > 0 && p.price) {
        const diff = (p.price - p.prezzoAcquisto) * p.qty;
        const perc = Math.round(((p.price - p.prezzoAcquisto) / p.prezzoAcquisto) * 100);
        const su = diff >= 0;
        guadagno = `<div class="sl-guadagno ${su ? 'su' : 'giu'}">${su ? '+' : '−'}${eur(Math.abs(diff))} sull’acquisto (${su ? '+' : '−'}${Math.abs(perc)}%)</div>`;
    }
    const origine = p.prezzoCardmarket != null && p.prezzoCardmarket === p.price
        ? 'calcolato su Cardmarket' : 'prezzo impostato da te';

    const righeInfo = [
        ['Cardmarket', p.prezzoCardmarket != null ? eur(p.prezzoCardmarket) + (p.prezzoDaIntegrita === false ? ' <span class="sl-integrita-no">nessuna offerta con questa integrità · prezzo normale</span>' : '') : null],
        ['Minimo Cardmarket', p.prezzoMinimoCm != null ? eur(p.prezzoMinimoCm) : null],
        ['Acquisto', p.prezzoAcquisto != null ? eur(p.prezzoAcquisto) : null],
        ['Acquisito il', _sealedDataLunga(p.dataAcquisizione)],
        ['Quantità', p.qty > 1 ? `×${p.qty} (totale ${eur(p.price * p.qty)})` : null],
        ['Note', p.note ? escapeHtml(p.note) : null],
    ].filter(r => r[1]).map(r => `<div class="sl-info-riga"><span>${r[0]}</span><b>${r[1]}</b></div>`).join('');

    const offerte = _offertiInScambio(p.id);
    const dove = _sealedScaffaliDi(p.id).map(x => `
        <div class="sl-dove" role="button" tabindex="0" onclick="_sealedVaiAScaffale('${escapeJsAttr(x.id)}')">
            <div class="sl-dove-icona"><i class="fa-solid ${x.tipo === 'vetrina' ? 'fa-star' : 'fa-box-archive'}"></i></div>
            <b>${escapeHtml(_scaNomeScaffale(x))}</b>
        </div>`).join('') + `
        <div class="sl-dove">
            <div class="sl-dove-icona"><i class="fa-solid fa-right-left"></i></div>
            <b>Scambio</b><span>${offerte > 0 ? `${offerte} offert${offerte === 1 ? 'o' : 'i'}` : 'non offerto'}</span>
        </div>`;

    det.innerHTML = `
        <div class="page-header sl-testa">
            <button type="button" class="sl-indietro" onclick="_sealedChiudiDettaglio()" aria-label="Torna ai sealed"><i class="fa-solid fa-chevron-left"></i></button>
            <span class="page-title" style="flex:1; min-width:0; font-size:1.2rem;">${escapeHtml(p.name || '—')}</span>
        </div>
        <div class="sl-det-testa">
            ${_sealedFigHtml(p.immagine, true)}
            <div class="sl-det-prezzi">
                <div class="sl-det-sopra">${escapeHtml(sopra)}</div>
                <div class="sl-det-prezzo">${eur(p.price)}</div>
                ${guadagno}
                <div class="sl-det-origine">${origine}</div>
            </div>
        </div>
        <div class="sl-info">${righeInfo}</div>
        <div class="sl-sezione">Dove si trova</div>
        ${dove}
        <div class="sl-azioni">
            <button type="button" class="sl-btn sl-btn-pieno" onclick="apriModificaSealed('${id}')"><i class="fa-solid fa-pen"></i> Modifica</button>
            <button type="button" class="sl-btn" onclick="apriModaleQuantitaScambioSealed('${id}')"><i class="fa-solid fa-right-left"></i> ${offerte > 0 ? 'In Scambio: ' + offerte : 'Offri in Scambio'}</button>
        </div>`;
}

function _sealedVaiAScaffale(scaffaleId) {
    _scaffaleDaAprire = scaffaleId;
    apriDettaglioWidget('scaffali', null);
}

// Un sealed è cambiato, sparito o tornato: si rileggono anche gli scaffali, perché con meno pezzi l'offerta in Scambio si
// abbassa da sola (sql/224), e si ridisegna la pagina aperta.
async function _sealedRinfrescaDopoModifica() {
    await Promise.all([caricaProdottiSealedReali(), _scaffaliLeggi()]);
    filterTable();
    _scaDisegna();
    _sealedDisegna();
    _doppioniAggiorna();
}

let _sealedInModifica = null;
let _sealedProdottoScelto = null;   // Sealed fase C: prodotto del catalogo scelto con "Cambia prodotto"

// La riga "Prodotto su Cardmarket" della finestra Modifica: quello salvato o quello appena scelto.
function _sealedRenderProdottoModifica() {
    const box = document.getElementById('editSealedProdotto');
    if (!box || !_sealedInModifica) return;
    const p = _sealedProdottoScelto;
    const immagine = p ? p.immagine : _sealedInModifica.immagine;
    const mini = typeof _ssMiniHtml === 'function' ? _ssMiniHtml(immagine) : '';
    const titolo = p ? p.nome : (_sealedInModifica.url ? 'Collegato a Cardmarket' : 'Non ancora collegato');
    const sotto = p
        ? [typeof sealedCategoriaCorta === 'function' ? sealedCategoriaCorta(p.categoria) : '', p.espansione].filter(Boolean).join(' · ') + ' · si salva con "Salva Modifiche"'
        : (_sealedInModifica.url ? 'Se è il prodotto sbagliato, sceglilo dal catalogo' : 'Sceglilo dal catalogo per prezzi e foto giusti');
    const puoScegliere = typeof apriSceltaSealed === 'function';
    box.innerHTML = `
        ${mini}
        <div class="ss-prodotto-testo"><b>${escapeHtml(titolo)}</b><span>${escapeHtml(sotto)}</span></div>
        ${puoScegliere ? `<button type="button" class="btn-secondary" onclick="_sealedCambiaProdotto()"><i class="fa-solid fa-magnifying-glass"></i> ${p || _sealedInModifica.url ? 'Cambia' : 'Scegli'}</button>` : ''}`;
}

function _sealedCambiaProdotto() {
    if (!_sealedInModifica || typeof apriSceltaSealed !== 'function') return;
    apriSceltaSealed({
        titolo: 'Scegli il prodotto',
        sottotitolo: 'Nome, foto e link di Cardmarket prendono quelli del catalogo; il prezzo si aggiorna al prossimo controllo prezzi.',
        testo: document.getElementById('editSealedNome').value.trim() || _sealedInModifica.name,
        alScelta: (p) => {
            _sealedProdottoScelto = p;
            document.getElementById('editSealedNome').value = p.nome;
            if (p.espansione) document.getElementById('editSealedSet').value = p.espansione;
            _sealedRenderProdottoModifica();
        },
    });
}

async function apriModificaSealed(id) {
    if (typeof caricaInserimento === 'function' && !(await caricaInserimento())) return;   // liste e scelta dal catalogo
    const prodotto = prodottiSealedReali.find(p => String(p.id) === String(id));
    if (!prodotto) return;
    _sealedInModifica = prodotto;
    _sealedProdottoScelto = null;
    _sealedRenderProdottoModifica();

    document.getElementById('editSealedNome').value = prodotto.name;
    document.getElementById('editSealedCodice').value = prodotto.codice || '';
    document.getElementById('editSealedSet').value = prodotto.setEspansione || '';
    document.getElementById('editSealedLingua').value = prodotto.lingua;
    document.getElementById('editSealedQty').value = prodotto.qty;
    document.getElementById('editSealedPrezzo').value = prodotto.price || '';
    document.getElementById('editSealedPrezzoCardmarket').value = prodotto.prezzoCardmarket != null ? prodotto.prezzoCardmarket : '';
    document.getElementById('editSealedPrezzoAcquisto').value = prodotto.prezzoAcquisto != null ? prodotto.prezzoAcquisto : '';
    document.getElementById('editSealedDataAcquisizione').value = prodotto.dataAcquisizione || '';
    document.getElementById('editSealedNote').value = prodotto.note || '';

    const selIntegrita = document.getElementById('editSealedIntegrita');
    selIntegrita.innerHTML = INTEGRITA_PACKAGING_OPZIONI.map(o =>
        `<option value="${o.value}" ${prodotto.integrita === o.value ? 'selected' : ''}>${o.label}</option>`
    ).join('');

    document.getElementById('editSealedModal').style.display = 'flex';
    _aggiornaBottoneScambioSealed();
    if (!_scaffaliElenco.length) _scaffaliLeggi().then(_aggiornaBottoneScambioSealed);     // dalla Collezione non sono ancora letti
}

function chiudiModificaSealed() {
    document.getElementById('editSealedModal').style.display = 'none';
    _sealedInModifica = null;
    _sealedProdottoScelto = null;
}

async function salvaModificaSealed() {
    const prima = _sealedInModifica;        // mentre salva la finestra si può chiudere, o aprire su un altro prodotto
    if (!prima) return;

    const num = (elId) => {
        const v = document.getElementById(elId).value;
        return v !== '' ? parseFloat(v) : null;
    };

    const aggiornamento = {
        nome: document.getElementById('editSealedNome').value.trim(),
        codice: document.getElementById('editSealedCodice').value.trim() || null,
        set_espansione: document.getElementById('editSealedSet').value.trim() || null,
        lingua: document.getElementById('editSealedLingua').value,
        qty: Math.max(1, parseInt(document.getElementById('editSealedQty').value, 10) || 1),
        integrita_packaging: document.getElementById('editSealedIntegrita').value,
        prezzo: num('editSealedPrezzo'),
        prezzo_cardmarket: num('editSealedPrezzoCardmarket'),
        prezzo_acquisto: num('editSealedPrezzoAcquisto'),
        data_acquisizione: document.getElementById('editSealedDataAcquisizione').value || null,
        note: document.getElementById('editSealedNote').value.trim() || null,
    };
    if (!aggiornamento.nome) { mostraAvviso('Scrivi il nome del prodotto.'); return; }
    // prodotto scelto dal catalogo: il link (con la lingua, come lo salva l'estensione) e la foto
    if (_sealedProdottoScelto && _sealedProdottoScelto.url) {
        aggiornamento.url = typeof sealedUrlConLingua === 'function'
            ? sealedUrlConLingua(_sealedProdottoScelto.url, aggiornamento.lingua) : _sealedProdottoScelto.url;
        if (_sealedProdottoScelto.immagine) aggiornamento.immagine = _sealedProdottoScelto.immagine;
    }

    const btn = document.getElementById('btnSalvaModificaSealed');
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Salvataggio...';

    const { error } = await sealedUpdate(prima.id, aggiornamento);

    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-check"></i> Salva Modifiche';

    if (error) {
        mostraAvviso('❌ Errore nel salvare: ' + error.message);
        return;
    }

    (async () => {
        const movimenti = [];
        if (aggiornamento.prezzo != null && aggiornamento.prezzo !== prima.price) {
            movimenti.push({
                tipo_evento: 'prezzo_manuale',
                quantita_delta: null,
                prezzo_unitario: aggiornamento.prezzo,
                valore_delta: (aggiornamento.prezzo - prima.price) * prima.qty,
            });
        }
        if (aggiornamento.qty !== prima.qty) {
            movimenti.push({
                tipo_evento: 'variazione_quantita',
                quantita_delta: aggiornamento.qty - prima.qty,
                prezzo_unitario: aggiornamento.prezzo,
                valore_delta: (aggiornamento.qty - prima.qty) * (aggiornamento.prezzo || 0),
            });
        }
        if (movimenti.length === 0) return;
        const userId = await authGetUserId();
        if (!userId) return;
        const righe = movimenti.map(m => ({
            owner_id: userId,
            oggetto_tipo: 'sealed',
            oggetto_id: prima.id,
            nome_snapshot: aggiornamento.nome,
            fonte: 'sito',
            ...m,
        }));
        const { error: errMov } = await movimentiCollezioneInsertRighe(righe);
        if (errMov) console.error('Log movimenti (modifica sealed):', errMov.message);
    })();

    if (_sealedInModifica === prima) chiudiModificaSealed();
    await _sealedRinfrescaDopoModifica();
}

async function eliminaSealedDaModale() {
    if (!_sealedInModifica) return;
    const id = _sealedInModifica.id;
    chiudiModificaSealed();
    await eliminaSealed(id);
}

async function eliminaSealed(id) {
    const prodotto = prodottiSealedReali.find(p => String(p.id) === String(id));
    const nelCestino = typeof cestinoAttivo === 'function' && await cestinoAttivo();
    const sicuro = await chiediConferma({
        titolo: 'Eliminare il prodotto?',
        testo: (prodotto && prodotto.name ? `"${prodotto.name}" esce dalla collezione.\n\n` : '') + cestinoTestoConferma(nelCestino),
        conferma: 'Elimina',
        pericolo: true,
    });
    if (!sicuro) return;
    const { error } = await sealedDelete(id);
    if (error) {
        mostraAvviso('❌ Errore nell\'eliminazione: ' + error.message);
        return;
    }
    if (prodotto) {
        (async () => {
            const userId = await authGetUserId();
            if (!userId) return;
            const { error: errMov } = await movimentiCollezioneInsertRighe([{
                owner_id: userId, tipo_evento: 'rimozione', oggetto_tipo: 'sealed',
                oggetto_id: id, nome_snapshot: prodotto.name || '',
                quantita_delta: -(Number(prodotto.qty) || 1), prezzo_unitario: prodotto.price || null,
                valore_delta: prodotto.price != null ? -(prodotto.price * (Number(prodotto.qty) || 1)) : null,
                fonte: 'sito',
            }]);
            if (errMov) console.error('Log movimenti (eliminazione sealed):', errMov.message);
        })();
    }
    await _sealedRinfrescaDopoModifica();
    cestinoOffriAnnulla('prodotti_sealed', [{ id }], ((prodotto && prodotto.name) ? `"${prodotto.name}"` : 'Prodotto') + ' eliminato.', _sealedRinfrescaDopoModifica);
}

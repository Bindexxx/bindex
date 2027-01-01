// Pagina Scaffali.
// Gli scaffali e i prodotti che ci stanno si leggono insieme, in una volta (_scaffaliLeggi), e li usano anche Sealed,
// Doppioni, Condividi, Prezzi e la tessera della home. Ogni modifica salvata si riporta qui, senza rileggere.

let _scaffaliElenco = [];
let _scaffaliRighe = [];            // quale prodotto_id sta su quale scaffale_id, con ordine, aggiunta_il e quantita_offerta
let _scaffaliLettura = null;        // quella in corso: chi chiede intanto aspetta la stessa

let _scaffaleAttivo = null;
let _scaffaleDaAprire = null;       // lo scaffale da mostrare, per chi apre la pagina da un altro posto
let _scaEdit = false;
let _scaOrd = 'mio';

// false: non si sono potuti leggere, e resta quello che c'era.
function _scaffaliLeggi() {
    if (!_scaffaliLettura) _scaffaliLettura = _scaffaliLeggiOra().finally(() => { _scaffaliLettura = null; });
    return _scaffaliLettura;
}
async function _scaffaliLeggiOra() {
    const userId = await authGetUserId();
    if (!userId) return false;
    const [scaffali, righe] = await Promise.all([scaffaliList(userId), scaffaleProdottiTuttiUtente(userId)]);
    const errore = scaffali.error || righe.error;
    if (errore) { console.error('[scaffali] lettura:', errore.message); return false; }
    _scaffaliElenco = scaffali.data || [];
    _scaffaliRighe = (righe.data || []).map(r => ({ ...r, salvato: r.ordine }));
    return true;
}

// Letti, e con Vetrina e Scambio, che ci sono sempre: chi non li ha ancora li riceve qui.
async function _scaffaliPronti() {
    if (!await _scaffaliLeggi()) return false;
    const userId = await authGetUserId();
    for (const [tipo, garantisci] of [['vetrina', scaffaleGarantisciVetrina], ['scambio', scaffaleScambioGarantisci]]) {
        const manca = () => !_scaffaliElenco.some(s => s.tipo === tipo);
        if (!manca()) continue;
        const { data, error } = await garantisci(userId);
        if (error) console.error(`[scaffali] ${tipo}:`, error.message);
        else if (manca()) _scaffaliElenco.push(data);
    }
    return true;
}

const _scaAperto = () => _scaffaliElenco.find(s => s.id === _scaffaleAttivo);
const _scaffaleScambio = () => _scaffaliElenco.find(s => s.tipo === 'scambio');
const _scaFisso = (s) => s.tipo === 'vetrina' || s.tipo === 'scambio';

function _scaNomeScaffale(s) {
    return s.nome || (s.tipo === 'vetrina' ? 'Vetrina' : (s.tipo === 'scambio' ? 'Scambio' : '(senza nome)'));
}

// Quanti pezzi di un prodotto sono offerti in Scambio.
function _offertiInScambio(prodottoId) {
    const scambio = _scaffaleScambio();
    return _scaffaliRighe.find(r => r.prodotto_id === prodottoId && scambio && r.scaffale_id === scambio.id)?.quantita_offerta || 0;
}

// I prodotti di uno scaffale, con i pezzi che contano: in Scambio quelli offerti, negli altri tutti.
function _scaProdottiDi(scaffale) {
    const prodotti = new Map(prodottiSealedReali.map(p => [p.id, p]));
    return _scaffaliRighe.filter(r => r.scaffale_id === scaffale.id && prodotti.has(r.prodotto_id)).map(r => {
        const p = prodotti.get(r.prodotto_id), pezzi = scaffale.tipo === 'scambio' ? r.quantita_offerta : p.qty;
        return { p, r, pezzi, nome: p.name || p.codice || '(senza nome)', valore: p.price * pezzi };
    });
}

const _SCA_ORDINI = {
    mio: (a, b) => (a.r.ordine ?? Infinity) - (b.r.ordine ?? Infinity) || String(a.r.aggiunta_il).localeCompare(String(b.r.aggiunta_il)),
    nome: (a, b) => a.nome.localeCompare(b.nome),
    tipo: (a, b) => a.p.codice.localeCompare(b.p.codice) || a.nome.localeCompare(b.nome),
    valore: (a, b) => b.valore - a.valore,
};

// "3 prodotti · 120,00 € · privato": uguale nell'elenco e nello scaffale aperto.
function _scaRiassunto(s) {
    const prodotti = _scaProdottiDi(s), n = prodotti.length, valore = prodotti.reduce((t, x) => t + x.valore, 0);
    const fine = n === 1 ? 'o' : 'i', scambio = s.tipo === 'scambio';
    return [
        `${n} prodott${fine}${scambio ? ` offert${fine}` : ''}`,
        valore > 0 ? formattaEuro(valore) : '',
        scambio ? 'sempre pubblico' : (s.stato_pubblicazione === 'pubblico' ? 'pubblico' : 'privato'),
    ].filter(Boolean).join(' · ');
}

function _scaEPC() { return document.getElementById('scaffali').clientWidth >= 780; }

async function apriPaginaScaffali() {
    _scaffaleAttivo = null;
    _scaDisegnaDettaglio();         // sul telefono torna l'elenco, se era rimasto aperto uno scaffale
    const riepilogo = document.getElementById('scaffaliRiepilogo');
    riepilogo.textContent = 'Caricamento…';
    const [letti] = await Promise.all([_scaffaliPronti(), caricaProdottiSealedReali()]);
    if (!letti || _sealedLetturaFallita) {
        riepilogo.textContent = '';
        document.getElementById('scaffaliContenitoriGrid').innerHTML = nonLetto('gli scaffali', 'apriPaginaScaffali()');
        return;
    }
    const chiesto = _scaffaleDaAprire;
    _scaffaleDaAprire = null;
    _scaDisegna();
    if (_scaffaliElenco.some(s => s.id === chiesto)) apriScaffaleDettaglio(chiesto);
    else if (_scaEPC() && !_scaAperto() && _scaffaliElenco.length) apriScaffaleDettaglio(_scaffaliElenco[0].id);
}

function _scaDisegna() {
    if (!paginaAperta('scaffali')) return;
    _scaDisegnaElenco();
    _scaDisegnaDettaglio();
}

function _scaDisegnaElenco() {
    const n = _scaffaliElenco.length, sistemati = new Set(_scaffaliRighe.map(r => r.prodotto_id));
    const senza = prodottiSealedReali.filter(p => !sistemati.has(p.id)).length;
    document.getElementById('scaffaliRiepilogo').innerHTML = `<b>${n} scaffal${n === 1 ? 'e' : 'i'}</b>`
        + (senza ? ` &middot; <span class="sc-senza">${senza} prodott${senza === 1 ? 'o' : 'i'} senza scaffale</span>` : '');

    document.getElementById('scaffaliContenitoriGrid').innerHTML = _scaffaliElenco.map(s => `
            <div class="sc-riga${s.id === _scaffaleAttivo ? ' sel' : ''}" data-id="${escapeHtml(s.id)}" role="button" tabindex="0" onclick="apriScaffaleDettaglio('${escapeJsAttr(s.id)}')">
                <div class="sc-riga-icona"><i class="fa-solid ${{ vetrina: 'fa-star', scambio: 'fa-right-left' }[s.tipo] || 'fa-box-archive'}"></i></div>
                <div class="sc-riga-testo">
                    <b>${escapeHtml(_scaNomeScaffale(s))}${_scaFisso(s) ? ' <i class="fa-solid fa-lock sc-lucchetto" title="Scaffale fisso"></i>' : ''}</b>
                    <span>${_scaRiassunto(s)}</span>
                </div>
                <i class="fa-solid fa-chevron-right sc-freccia"></i>
            </div>`).join('');
}

function _scaDisegnaDettaglio() {
    const el = (id) => document.getElementById(id);
    const mostra = (id, si, come = '') => { el(id).style.display = si ? come : 'none'; };
    const s = _scaAperto();
    mostra('scaffaliElencoVista', !s || _scaEPC());
    mostra('scaffaleDettaglioWrap', s, 'block');
    if (!s) return;

    const scambio = s.tipo === 'scambio', pubblico = scambio || s.stato_pubblicazione === 'pubblico';
    const ordine = scambio && _scaOrd === 'mio' ? 'nome' : _scaOrd;     // in Scambio non si riordina a mano
    const riordina = _scaEdit && ordine === 'mio';

    el('scaffaleDettaglioTitolo').textContent = _scaNomeScaffale(s);
    el('scaffaleDettaglioSotto').textContent = _scaRiassunto(s);
    el('btnScaffaleModifica').textContent = _scaEdit ? 'Fatto' : 'Modifica';
    el('btnScaffaleModifica').classList.toggle('sc-btn-pieno', _scaEdit);
    mostra('scaffaleModificaBanner', _scaEdit);
    el('scaffaleModificaBanner').innerHTML = '<i class="fa-solid fa-pen"></i> Modifica · ' + (riordina
        ? 'usa le frecce per riordinare, × per togliere'
        : '× per togliere' + (scambio ? '' : ' (per riordinare scegli "Come li metto io")'));
    document.querySelectorAll('#scaffaleOrdineChips .pg-filtro').forEach(c => {
        c.classList.toggle('attivo', c.dataset.ord === ordine);
        c.style.display = scambio && c.dataset.ord === 'mio' ? 'none' : '';
    });
    mostra('btnApriModaleAssegnaProdotti', !scambio);
    mostra('scaffaleScambioNota', scambio);
    mostra('scaffalePubblicazioneRiga', !scambio);
    el('scaffalePubblicazioneCheckbox').checked = pubblico;
    mostra('scaffaleCondivisioneWrap', pubblico, 'flex');
    mostra('scaffaleAzioniModifica', _scaEdit && !_scaFisso(s), 'flex');

    const prodotti = _scaProdottiDi(s).sort(_SCA_ORDINI[ordine]);
    if (!prodotti.length) {
        el('scaffaleContenutoGrid').innerHTML = scambio
            ? '<div class="stato-vuoto"><i class="fa-solid fa-right-left"></i><br>Nessun prodotto offerto in Scambio: usa "Offri in Scambio" dalla scheda di un prodotto sealed.</div>'
            : '<div class="stato-vuoto"><i class="fa-solid fa-box-open"></i><br>Nessun prodotto in questo scaffale: usa "Aggiungi o togli prodotti" per popolarlo.</div>';
        return;
    }
    el('scaffaleContenutoGrid').innerHTML = '<div class="sc-ripiano">' + prodotti.map(({ p, pezzi, nome, valore }, pos) => {
        const id = escapeJsAttr(p.id), nomeAttr = escapeHtml(nome), src = _urlImmagineVisualizzabile(p.immagine, 200);
        return `
            <div class="sc-prod" role="link" tabindex="0" onclick="${scambio ? 'apriModaleQuantitaScambioSealed' : 'apriModificaSealed'}('${id}')" title="${nomeAttr}">
                <div class="sc-prod-img">
                    ${src ? `<img src="${src}" alt="${nomeAttr}" loading="lazy" onerror="this.remove();">` : '<i class="fa-solid fa-box"></i>'}
                    ${scambio ? `<span class="sc-badge-off"><i class="fa-solid fa-right-left"></i> ${pezzi} offert${pezzi === 1 ? 'o' : 'i'}</span>` : ''}
                    ${_scaEdit ? `<button type="button" class="sc-x" onclick="event.stopPropagation(); rimuoviProdottoDaScaffaleAttivo('${id}')" aria-label="Togli dallo scaffale"><i class="fa-solid fa-xmark"></i></button>` : ''}
                    ${riordina ? `<div class="sc-sposta">
                        <button type="button" ${pos === 0 ? 'disabled' : ''} onclick="event.stopPropagation(); scaffaleSposta('${id}', -1)" aria-label="Sposta prima"><i class="fa-solid fa-chevron-left"></i></button>
                        <button type="button" ${pos === prodotti.length - 1 ? 'disabled' : ''} onclick="event.stopPropagation(); scaffaleSposta('${id}', 1)" aria-label="Sposta dopo"><i class="fa-solid fa-chevron-right"></i></button>
                    </div>` : ''}
                </div>
                <div class="sc-prod-nome">${nomeAttr}</div>
                <div class="sc-prod-prezzo">${valore > 0 ? formattaEuro(valore) : ''}</div>
            </div>`;
    }).join('') + '</div>';
}

function apriScaffaleDettaglio(scaffaleId) {
    _scaffaleAttivo = scaffaleId;
    _scaEdit = false;
    _scaOrd = prefFiltroPaginaScegli('scaffali', 'ordine', Object.keys(_SCA_ORDINI), 'mio');
    document.querySelectorAll('#scaffaliContenitoriGrid .sc-riga').forEach(r => r.classList.toggle('sel', r.dataset.id === scaffaleId));
    _scaDisegnaDettaglio();
    if (!_scaEPC()) document.getElementById('scaffali').scrollTop = 0;
}

function tornaAllaGrigliaScaffali() {
    _scaffaleAttivo = null;
    _scaDisegna();
}

function scaffaleToggleModifica() {
    _scaEdit = !_scaEdit;
    _scaDisegnaDettaglio();
}

function scaffaleImpostaOrdinamento(o) {
    _scaOrd = o;
    prefFiltroPaginaSet('scaffali', 'ordine', o);
    _scaDisegnaDettaglio();
}

// ── Modifiche: si salvano una alla volta, nell'ordine dei tocchi. ──

let _scaFila = Promise.resolve();
function _scaInFila(salva) {
    const esito = _scaFila.then(salva);
    _scaFila = esito.catch(() => {});
    return esito;
}

// Mette un prodotto su uno scaffale o lo toglie. Restituisce l'errore, se non ci è riuscito.
function _scaMetti(scaffaleId, prodottoId, dentro, quantitaOfferta = 0) {
    return _scaInFila(async () => {
        const userId = await authGetUserId();
        const { error } = dentro
            ? await scaffaleProdottiSalva(userId, scaffaleId, [{ prodotto_id: prodottoId, quantita_offerta: quantitaOfferta }])
            : await scaffaleProdottoRimuovi(userId, scaffaleId, prodottoId);
        if (error) { console.error('[scaffali] salvataggio:', error.message); return error; }
        await _scaffaliLettura;         // una lettura cominciata prima non conosce questa modifica

        const riga = _scaffaliRighe.find(r => r.scaffale_id === scaffaleId && r.prodotto_id === prodottoId);
        if (!dentro) _scaffaliRighe = _scaffaliRighe.filter(r => r !== riga);
        else if (riga) riga.quantita_offerta = quantitaOfferta;
        else _scaffaliRighe.push({ scaffale_id: scaffaleId, prodotto_id: prodottoId, quantita_offerta: quantitaOfferta, ordine: null, salvato: null, aggiunta_il: new Date().toISOString() });
        _scaDisegna();
        return null;
    });
}

async function rimuoviProdottoDaScaffaleAttivo(prodottoId) {
    const errore = await _scaMetti(_scaffaleAttivo, prodottoId, false);
    if (errore) mostraAvviso(`❌ Prodotto non tolto: ${motivoErrore(errore)}.`);
}

// L'ordine cambia subito a schermo. Si salvano, in una richiesta, i prodotti che hanno cambiato posto dall'ultimo
// salvataggio riuscito; se non riesce tornano al posto salvato.
function scaffaleSposta(prodottoId, delta) {
    const scaffale = _scaAperto();
    if (!scaffale) return;
    const righe = _scaProdottiDi(scaffale).sort(_SCA_ORDINI.mio).map(x => x.r);
    const da = righe.findIndex(r => r.prodotto_id === prodottoId), a = da + delta;
    if (da < 0 || !righe[a]) return;
    [righe[da], righe[a]] = [righe[a], righe[da]];
    righe.forEach((r, i) => { r.ordine = i + 1; });
    _scaDisegnaDettaglio();

    _scaInFila(async () => {
        const mosse = _scaffaliRighe.filter(r => r.scaffale_id === scaffale.id && r.ordine !== r.salvato).map(r => ({ r, ordine: r.ordine }));
        if (!mosse.length) return;
        const { error } = await scaffaleProdottiSalva(await authGetUserId(), scaffale.id, mosse.map(({ r, ordine }) => ({ prodotto_id: r.prodotto_id, ordine })));
        if (!error) { mosse.forEach(m => { m.r.salvato = m.ordine; }); return; }
        console.error('[scaffali] ordine:', error.message);
        _scaffaliRighe.forEach(r => { if (r.scaffale_id === scaffale.id) r.ordine = r.salvato; });
        _scaDisegna();
        mostraAvviso(`❌ Ordine non salvato: ${motivoErrore(error)}.`);
    });
}

function apriModaleAssegnaProdotti() {
    const dentro = new Set(_scaffaliRighe.filter(r => r.scaffale_id === _scaffaleAttivo).map(r => r.prodotto_id));
    document.getElementById('scaffaleAssegnaProdottiLista').innerHTML = prodottiSealedReali.map(p => `
                <label style="display:flex; align-items:center; gap:0.6rem; padding:0.5rem 0; border-bottom:1px solid var(--border-color); cursor:pointer;">
                    <input type="checkbox" ${dentro.has(p.id) ? 'checked' : ''} onchange="_scaAssegna('${escapeJsAttr(p.id)}', this)">
                    <span style="font-size:0.85rem;">${escapeHtml(p.name || p.codice || '(senza nome)')}</span>
                </label>`).join('')
        || '<p style="text-align:center; color:var(--text-muted); padding:1rem 0;">Nessun prodotto sealed in collezione ancora.</p>';
    document.getElementById('scaffaleAssegnaProdottiModal').style.display = 'flex';
}

function chiudiModaleAssegnaProdotti() {
    document.getElementById('scaffaleAssegnaProdottiModal').style.display = 'none';
}

// La spunta dice quello che è salvato: se non riesce torna com'era.
async function _scaAssegna(prodottoId, casella) {
    const dentro = casella.checked;
    casella.disabled = true;
    const errore = await _scaMetti(_scaffaleAttivo, prodottoId, dentro);
    casella.disabled = false;
    if (!errore) return;
    casella.checked = !dentro;
    mostraAvviso(`❌ Prodotto non ${dentro ? 'aggiunto' : 'tolto'}: ${motivoErrore(errore)}.`);
}

async function creaNuovoScaffale() {
    const nome = ((await chiediTesto({ titolo: 'Nuovo scaffale', testo: 'Nome del nuovo scaffale:', conferma: 'Crea', maxLength: 60 })) || '').trim();
    if (!nome) return;
    const { data, error } = await scaffaleInsert(await authGetUserId(), nome);
    if (error) { mostraAvviso(`❌ Scaffale non creato: ${motivoErrore(error)}.`); return; }
    _scaffaliElenco.push(data);
    _scaDisegna();
}

async function proponiRinominaScaffaleAttivo() {
    const scaffale = _scaAperto();
    if (!scaffale) return;
    const nuovoNome = ((await chiediTesto({ titolo: 'Rinomina scaffale', testo: 'Nuovo nome (in attesa di approvazione admin):', valore: scaffale.nome || '', conferma: 'Proponi', maxLength: 60 })) || '').trim();
    if (!nuovoNome || nuovoNome === scaffale.nome) return;

    const { error } = await creaRichiestaPendente(await authGetUserId(), 'scaffale_nome', { scaffale_id: scaffale.id, nome_proposto: nuovoNome });
    mostraAvviso(error ? `❌ Richiesta non inviata: ${motivoErrore(error)}.` : 'Richiesta inviata: il nuovo nome sarà visibile dopo l\'approvazione di un admin.');
}

async function impostaPubblicazioneScaffaleAttivo(pubblico) {
    const scaffale = _scaAperto();
    if (!scaffale) return;
    await _scaInFila(async () => {
        const { error } = await scaffaleImpostaPubblicazione(await authGetUserId(), scaffale.id, pubblico);
        if (error) {
            console.error('[scaffali] pubblicazione:', error.message);
            mostraAvviso(`❌ Non salvato, lo scaffale è rimasto ${pubblico ? 'privato' : 'pubblico'}: ${motivoErrore(error)}.`);
        } else {
            scaffale.stato_pubblicazione = pubblico ? 'pubblico' : 'privato';
            if (pubblico) _avvisaNomeNonVisto(scaffale, 'scaffale');
        }
        _scaDisegna();
    });
}

async function eliminaScaffaleAttivo() {
    const scaffale = _scaAperto();
    if (!scaffale || _scaFisso(scaffale)) return;
    if (!(await chiediConferma({ titolo: 'Eliminare lo scaffale?', testo: `"${scaffale.nome || ''}": i prodotti al suo interno NON vengono eliminati, solo l'associazione.`, conferma: 'Elimina', pericolo: true }))) return;

    const { error } = await scaffaleDelete(await authGetUserId(), scaffale.id);
    if (error) { mostraAvviso(`❌ Scaffale non eliminato: ${motivoErrore(error)}.`); return; }
    _scaffaliElenco = _scaffaliElenco.filter(s => s.id !== scaffale.id);
    _scaffaliRighe = _scaffaliRighe.filter(r => r.scaffale_id !== scaffale.id);
    tornaAllaGrigliaScaffali();
}

// ── Pezzi offerti in Scambio, dalla scheda di un sealed o dallo scaffale Scambio. ──

let _scambioSealedModaleProdottoId = null;

function apriScambioSealedDaModifica() {
    if (_sealedInModifica) apriModaleQuantitaScambioSealed(_sealedInModifica.id);
}

async function apriModaleQuantitaScambioSealed(prodottoId) {
    const prodotto = prodottiSealedReali.find(p => p.id === prodottoId);
    if (!prodotto || eInCorso('scambio ' + prodottoId)) return;
    if (!_scaffaleScambio()) await _scaffaliPronti();       // la pagina Scaffali o Sealed non è ancora stata aperta
    if (!_scaffaleScambio()) { mostraAvviso('❌ Non riesco a leggere lo Scambio: controlla la connessione e riprova.'); return; }
    const attuale = _offertiInScambio(prodottoId);

    // Un pezzo solo (30/11/2026): un click lo offre o lo toglie, senza finestra.
    if (prodotto.qty <= 1) {
        _applicaQuantitaScambioSealed(prodottoId, attuale > 0 ? 0 : 1);
        return;
    }

    _scambioSealedModaleProdottoId = prodottoId;
    document.getElementById('scambioSealedQuantitaTitolo').textContent = prodotto.name || prodotto.codice;
    const input = document.getElementById('scambioSealedQuantitaInput');
    input.value = attuale || 1;
    input.max = prodotto.qty;
    document.getElementById('scambioSealedQuantitaMax').textContent = `Ne possiedi ${prodotto.qty}.`;
    document.getElementById('btnRimuoviScambioSealed').style.display = attuale > 0 ? '' : 'none';

    document.getElementById('scambioSealedQuantitaModal').style.display = 'flex';
    setTimeout(() => { input.focus(); input.select(); }, 50);
}

function chiudiModaleQuantitaScambioSealed() {
    document.getElementById('scambioSealedQuantitaModal').style.display = 'none';
    _scambioSealedModaleProdottoId = null;
}

async function confermaQuantitaScambioSealed(quantita) {
    const prodottoId = _scambioSealedModaleProdottoId;
    if (!prodottoId) return;
    chiudiModaleQuantitaScambioSealed();
    await _applicaQuantitaScambioSealed(prodottoId, quantita ?? (parseInt(document.getElementById('scambioSealedQuantitaInput').value) || 0));
}

async function rimuoviDaScambioSealed() {
    await confermaQuantitaScambioSealed(0);
}

async function _applicaQuantitaScambioSealed(prodottoId, quantita) {
    await unoPerVolta('scambio ' + prodottoId, async () => {
        const offerti = Math.min(quantita, prodottiSealedReali.find(p => p.id === prodottoId).qty);
        const errore = await _scaMetti(_scaffaleScambio().id, prodottoId, offerti > 0, offerti);
        if (errore) { mostraAvviso(`❌ Offerta non salvata: ${motivoErrore(errore)}.`); return; }
        _aggiornaBottoneScambioSealed();
        _sealedDisegna();
    });
}

// Il pulsante nella finestra di modifica di un sealed.
function _aggiornaBottoneScambioSealed() {
    const offerti = _sealedInModifica ? _offertiInScambio(_sealedInModifica.id) : 0;
    document.getElementById('btnOffriScambioSealed').innerHTML = `<i class="fa-solid fa-right-left"></i> ${offerti ? `In Scambio: ${offerti}` : 'Offri in Scambio'}`;
}

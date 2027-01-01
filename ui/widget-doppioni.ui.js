// Pagina e tessera Doppioni: le carte e i box che si hanno in più copie, e le copie spostate da un posto all'altro.

const _DOPPIONI_ORDINI = {
    quantita: (a, b) => b.copie - a.copie,
    valore: (a, b) => b.valore - a.valore,
    alfabetico: (a, b) => a.nome.localeCompare(b.nome),
};
const _DOPPIONI_SCAMBIO = { id: 'scambio', nome: 'Scambio' };

let _doppioniModalita = 'carte';                    // o 'box'
const _doppioniVista = { carte: { ordine: 'quantita', cerca: '' }, box: { ordine: 'quantita', cerca: '' } };
let _doppioniBoxLetti = null;                       // null finché non si leggono, false se non ci si riesce
let _doppioniGruppi = [];
let _doppioniAperto = null;                         // la chiave del gruppo aperto: su PC di fianco, sul telefono in una finestra
let _doppioniMostrato = '';                         // che cosa se ne vede
let _doppioniPosizioni = [];                        // dove sono le sue copie
let _doppioniPartenza = null;                       // la posizione da cui se ne spostano
let _doppioniDestinazioni = [];

CATALOGO_WIDGET.doppioni = {
    titolo: 'Doppioni', icona: 'fa-clone', tab: 'doppioni',
    preview: () => {
        const gruppi = _doppioniRaggruppa('carte'), n = gruppi.length;
        return {
            righe: [n ? `${n} cart${n === 1 ? 'a' : 'e'} in più copie` : 'Nessun doppione'],
            dati: {
                titoli: n, ..._doppioniInPiu(gruppi),
                lista: gruppi.slice(0, 3).map(g => ({ nome: g.nome, qty: g.copie, id: g.righe[0].id, immagine: g.immagine, rarita: g.righe[0].rarita })),
            },
        };
    },
};

// La pagina di Cardmarket di una carta, 'espansione/carta': come _pagina_carta del DB (sql/226).
function _doppioniPaginaCarta(link) {
    const pagina = /^https?:\/\/(?:www\.)?cardmarket\.com\/[a-z]{2}\/Pokemon\/Products\/Singles\/([^/?#]+\/[^/?#]+)/i.exec(link);
    return pagina ? pagina[1].toLowerCase() : '';
}

// Le righe della stessa carta, o dello stesso box, che insieme fanno più di una copia. Versioni diverse di una carta possono
// avere lo stesso codice (V1 e V2): le distingue la pagina di Cardmarket; le righe che non ce l'hanno vanno con la prima.
function _doppioniRaggruppa(tipo) {
    const carte = tipo === 'carte', uguali = new Map(), gruppi = [];
    (carte ? carteReali.filter(c => c.tabella === 'carte') : prodottiSealedReali).forEach(r => {
        const chiave = (carte
            ? [r.name, r.code, r.lang, r.cond, r.reverseHolo, r.firstEd, r.variante, r.sigillataOriginale]
            : [r.name, r.codice, r.setEspansione, r.lingua, r.integrita]).join('||');
        if (!uguali.has(chiave)) uguali.set(chiave, []);
        uguali.get(chiave).push(r);
    });
    uguali.forEach((tutte, chiave) => {
        const pagina = r => carte ? _doppioniPaginaCarta(r.link) : '';
        const pagine = [...new Set(tutte.map(pagina))].filter(Boolean);
        (pagine.length ? pagine : ['']).forEach((questa, i) => {
            const righe = tutte.filter(r => (pagina(r) || pagine[0] || '') === questa);
            const copie = righe.reduce((t, r) => t + r.qty, 0), valore = righe.reduce((t, r) => t + r.price * r.qty, 0);
            if (copie < 2) return;
            const { name, code, codice, lang, lingua, cond } = righe[0];
            gruppi.push({
                carte, righe, copie, valore, prezzo: valore / copie,
                chiave: i ? `${chiave}||${questa}` : chiave,
                nome: name || '—', codice: code || codice, sotto: [code || codice, lang || lingua, cond].filter(Boolean).join(' · '),
                immagine: righe.find(r => r.immagine)?.immagine,
            });
        });
    });
    return gruppi;
}

function _doppioniInPiu(gruppi) {
    return {
        copieExtra: gruppi.reduce((t, g) => t + g.copie - 1, 0),
        valoreExtra: gruppi.reduce((t, g) => t + g.prezzo * (g.copie - 1), 0),
    };
}

function _doppioniEPC() { return document.getElementById('doppioni').clientWidth >= 780; }

async function renderPaginaDoppioni() {
    Object.entries(_doppioniVista).forEach(([tipo, vista]) => {
        vista.ordine = prefFiltroPaginaScegli('doppioni', 'ordine_' + tipo, Object.keys(_DOPPIONI_ORDINI), 'quantita');
        vista.cerca = '';
    });
    _doppioniCambiaModalita('carte');
    await _doppioniLeggiBox();
}

async function _doppioniLeggiBox() {
    const [scaffaliLetti] = await Promise.all([_scaffaliPronti(), caricaProdottiSealedReali()]);
    _doppioniBoxLetti = scaffaliLetti && !_sealedLetturaFallita;
    _doppioniAggiorna();
}

function _doppioniCambiaModalita(modalita) {
    _doppioniModalita = modalita;
    document.getElementById('doppioniCerca').value = _doppioniVista[modalita].cerca;
    _doppioniChiudi();
    _doppioniAggiorna();
}

function _doppioniImpostaOrdinamento(ordine) {
    _doppioniVista[_doppioniModalita].ordine = ordine;
    prefFiltroPaginaSet('doppioni', 'ordine_' + _doppioniModalita, ordine);
    _doppioniAggiorna();
}

function _doppioniCercaInput(testo) {
    _doppioniVista[_doppioniModalita].cerca = testo;
    _doppioniAggiorna();
}

// La pagina com'è adesso. La chiama anche chi cambia le carte (_aggiornaVisteDopoCarte) o i box (_sealedRinfrescaDopoModifica).
function _doppioniAggiorna() {
    if (!paginaAperta('doppioni')) return;
    const carte = _doppioniModalita === 'carte', { ordine, cerca } = _doppioniVista[_doppioniModalita];
    const premuto = (voci, scelto) => document.querySelectorAll(voci).forEach(v => {
        v.classList.toggle('attivo', scelto(v.dataset));
        v.setAttribute('aria-pressed', scelto(v.dataset));
    });
    premuto('#doppioniToggleModalita .dp-seg-voce', d => d.mod === _doppioniModalita);
    premuto('#doppioniChips .dp-chip', d => d.ord === ordine);

    const letti = !carte ? _doppioniBoxLetti : carteReali.length ? true : _carteNonCaricate() ? false : _caricamentoCarteInCorso ? null : true;
    _doppioniGruppi = letti ? _doppioniRaggruppa(_doppioniModalita) : [];
    document.getElementById('doppioniRiepilogo').innerHTML = letti === null ? 'Caricamento…' : _doppioniRiassunto();
    document.getElementById('doppioniCorpo').hidden = !_doppioniGruppi.length;
    document.getElementById('doppioniVuoto').innerHTML = letti === false
        ? (carte ? nonLetto('le carte', 'caricaCarteReali().then(_doppioniAggiorna)') : nonLetto('i box', '_doppioniLeggiBox()'))
        : letti && !_doppioniGruppi.length ? `<div class="stato-vuoto"><i class="fa-solid fa-clone"></i><br>Nessun doppione tra ${carte ? 'le carte' : 'i box'} al momento.</div>` : '';

    const cercato = cerca.trim().toLowerCase();
    const trovati = _doppioniGruppi.filter(g => `${g.nome} ${g.codice}`.toLowerCase().includes(cercato)).sort(_DOPPIONI_ORDINI[ordine]);
    if (!_doppioniGruppi.some(g => g.chiave === _doppioniAperto)) _doppioniChiudi();
    if (!_doppioniAperto && _doppioniEPC() && trovati.length) _doppioniAperto = trovati[0].chiave;     // di fianco c'è sempre qualcosa
    _doppioniDisegnaElenco(trovati);
    _doppioniDisegnaAperto();
}

function _doppioniRiassunto() {
    const n = _doppioniGruppi.length, { copieExtra, valoreExtra } = _doppioniInPiu(_doppioniGruppi);
    if (!n) return '';
    const cosa = _doppioniModalita === 'carte' ? (n === 1 ? 'carta doppia' : 'carte doppie') : (n === 1 ? 'box doppio' : 'box doppi');
    return `<b>${n} ${cosa}</b> &middot; ${copieExtra} copi${copieExtra === 1 ? 'a' : 'e'} in più &middot; valore extra ${formattaEuro(valoreExtra)}`;
}

function _doppioniFotoHtml(g, larghezza) {
    const foto = _urlImmagineVisualizzabile(g.immagine, larghezza);
    return foto ? `<img src="${foto}" alt="" loading="lazy" onerror="this.remove();">` : `<i class="fa-solid ${g.carte ? 'fa-image' : 'fa-box'}"></i>`;
}
function _doppioniApreCarta(g) {
    return g.carte ? `role="button" tabindex="0" aria-label="Apri la carta" onclick="event.stopPropagation(); apriFlipCardHome('${escapeJsAttr(g.righe[0].id)}', { nascondiVaiAlBinder: true })"` : '';
}

function _doppioniDisegnaElenco(gruppi) {
    const pc = _doppioniEPC();
    document.getElementById('doppioniGriglia').innerHTML = gruppi.map(g => {
        const i = _doppioniGruppi.indexOf(g);
        return `
            <div class="dp-riga${g.chiave === _doppioniAperto ? ' sel' : ''}" data-i="${i}" role="link" tabindex="0" onclick="_doppioniApri(${i})">
                <div class="dp-fig${g.carte ? '' : ' dp-fig-box'}" ${pc ? _doppioniApreCarta(g) : ''}>${_doppioniFotoHtml(g, 120)}</div>
                <div class="dp-riga-testo">
                    <b>${escapeHtml(g.nome)}</b>
                    <span>${escapeHtml(g.sotto)}</span>
                    <span class="dp-badge">×${g.copie} · ${g.copie - 1} in più</span>
                </div>
                <div class="dp-riga-destra"><b>${formattaEuro(g.valore)}</b><span>${formattaEuro(g.prezzo)} cad.</span></div>
                <i class="fa-solid fa-chevron-right dp-freccia"></i>
            </div>`;
    }).join('') || '<p class="dp-suggerimento">Nessun risultato per la ricerca.</p>';
}

// ── Il gruppo aperto ──

function _doppioniApri(indice) {
    _doppioniAperto = _doppioniGruppi[indice].chiave;
    _doppioniMostrato = '';
    document.querySelectorAll('#doppioniGriglia .dp-riga').forEach(r => r.classList.toggle('sel', r.dataset.i === String(indice)));
    if (!_doppioniEPC()) document.getElementById('doppioniModal').style.display = 'flex';
    _doppioniDisegnaAperto();
}

function _doppioniChiudi() {
    document.getElementById('doppioniModal').style.display = 'none';
    document.getElementById('doppioniPannelloPc').innerHTML = '';
    _doppioniAperto = _doppioniPartenza = null;
    _doppioniMostrato = '';
}

// Dove sono le copie: una carta in Scambio o nella sua location, un box anche su più scaffali insieme.
function _doppioniPosizioniDi(gruppo) {
    const posizioni = new Map();
    gruppo.righe.forEach(r => {
        const luoghi = !gruppo.carte
            ? _scaffaliElenco.filter(s => _scaffaliRighe.some(x => x.scaffale_id === s.id && x.prodotto_id === r.id)).map(s => ({ id: s.id, nome: _scaNomeScaffale(s) }))
            : _idsInScambio.has(String(r.id)) ? [_DOPPIONI_SCAMBIO] : r.location ? [{ id: 'in ' + r.location, nome: r.location }] : [];
        const chiave = luoghi.map(l => l.id).join();
        if (!posizioni.has(chiave)) posizioni.set(chiave, { luoghi, nome: luoghi.map(l => l.nome).join(', ') || (gruppo.carte ? 'Nessuna location' : 'Nessuno scaffale'), copie: 0, righe: [] });
        const posizione = posizioni.get(chiave);
        posizione.copie += r.qty;
        posizione.righe.push(r);
    });
    return [...posizioni.values()];
}

// Se non è cambiato niente non si tocca: uno spostamento cominciato resta dov'è.
function _doppioniDisegnaAperto() {
    const g = _doppioniGruppi.find(x => x.chiave === _doppioniAperto);
    if (!g) return;
    const numero = (b, testo) => `<div><b>${b}</b><span>${testo}</span></div>`;
    const posizioni = _doppioniPosizioniDi(g);
    const html = `
        <div class="dp-p-testa">
            <span class="dp-p-fig${g.carte ? '' : ' dp-p-box'}" ${_doppioniApreCarta(g)}>${_doppioniFotoHtml(g, 300)}</span>
            <div class="dp-p-testo">
                <div class="dp-p-nome">${escapeHtml(g.nome)}</div>
                <div class="dp-p-sotto">${escapeHtml(g.sotto)}</div>
                <button type="button" class="dp-p-btn" onclick="${g.carte ? 'apriModificaCarta' : 'apriModificaSealed'}('${escapeJsAttr(g.righe[0].id)}')"><i class="fa-solid fa-pen"></i> Modifica</button>
                ${g.carte ? '<div class="dp-p-nota">Apri la carta per vederla a tutto schermo e girarla</div>' : ''}
            </div>
        </div>
        <div class="dp-p-stat">${numero(g.copie, 'copie')}${numero(formattaEuro(g.valore), 'valore')}${numero(formattaEuro(g.prezzo * (g.copie - 1)), 'in più')}</div>
        <div class="dp-p-titolo">Dove sono le copie</div>
        ${posizioni.map((p, i) => `
            <div class="dp-p-pos" onclick="_doppioniSpostaDa(${i})">
                <span><i class="fa-solid fa-location-dot"></i> ${escapeHtml(p.nome)}</span><b>${p.copie} copi${p.copie === 1 ? 'a' : 'e'}</b>
                <button type="button">Sposta da qui</button>
            </div>`).join('')}
        <div id="doppioniSposta"></div>`;

    const inFinestra = document.getElementById('doppioniModal').style.display === 'flex';
    const mostrato = JSON.stringify([inFinestra, html, posizioni.map(p => p.righe.map(r => [r.id, r.qty]))]);
    if (mostrato === _doppioniMostrato) return;
    _doppioniMostrato = mostrato;
    _doppioniPosizioni = posizioni;
    _doppioniPartenza = null;
    document.getElementById(inFinestra ? 'doppioniPannelloPc' : 'doppioniModalCorpo').innerHTML = '';
    document.getElementById(inFinestra ? 'doppioniModalCorpo' : 'doppioniPannelloPc').innerHTML = html;
}

// ── Spostare le copie: da dove, quante, dove. ──

const _DOPPIONI_ATTESA = '<p class="dp-p-sposta"><i class="fa-solid fa-spinner fa-spin"></i> Un attimo…</p>';

function _doppioniSpostaDa(indice) {
    if (eInCorso('sposta copie')) return;
    _doppioniPartenza = _doppioniPosizioni[indice];
    const { copie } = _doppioniPartenza;
    if (copie === 1) { _doppioniScegliDove(1); return; }
    document.getElementById('doppioniSposta').innerHTML = `
        <div class="dp-p-sposta">
            <label for="doppioniQuante">Quante ne sposti? Qui ce ne sono ${copie}.</label>
            <input type="number" id="doppioniQuante" min="1" max="${copie}" value="${copie}">
            <button type="button" class="btn-main" onclick="_doppioniScegliDove(document.getElementById('doppioniQuante').value)">Avanti: scegli dove</button>
        </div>`;
}

async function _doppioniScegliDove(quante) {
    const partenza = _doppioniPartenza, sposta = document.getElementById('doppioniSposta');
    const quantita = Math.min(Math.max(1, parseInt(quante, 10) || 1), partenza.copie);
    sposta.innerHTML = _DOPPIONI_ATTESA;
    const { data, error } = await _doppioniDoveSiPuo();
    if (partenza !== _doppioniPartenza) return;         // intanto ha scelto un'altra posizione
    if (error) { sposta.innerHTML = nonLetto('le location', `_doppioniScegliDove(${quantita})`); return; }

    // dove sono già non si propone
    _doppioniDestinazioni = data.filter(d => !partenza.luoghi.some(l => l.id === d.id));
    sposta.innerHTML = `
        <div class="dp-p-sposta">
            <p>Dove sposti ${quantita === 1 ? 'la copia' : `le ${quantita} copie`}?</p>
            <div class="dp-p-dove">${_doppioniDestinazioni.map((d, i) => `<button type="button" onclick="_doppioniSposta(${i}, ${quantita})">${escapeHtml(d.nome)}</button>`).join('') || 'Non c\'è nessun altro posto.'}</div>
        </div>`;
}

async function _doppioniDoveSiPuo() {
    if (_doppioniModalita === 'box') {
        const scambio = _scaffaleScambio();
        return { data: [scambio, ..._scaffaliElenco.filter(s => s !== scambio)].filter(Boolean).map(s => ({ id: s.id, nome: _scaNomeScaffale(s) })) };
    }
    const { data, error } = await locationsScambioAutomatico(await authGetUserId());
    return { data: [_DOPPIONI_SCAMBIO, ...(data || []).map(l => ({ id: 'in ' + l.nome, nome: l.nome, scambioAutomatico: l.scambio_automatico }))], error };
}

async function _doppioniSposta(indice, quantita) {
    const destinazione = _doppioniDestinazioni[indice], { righe } = _doppioniPartenza, carte = _doppioniModalita === 'carte';
    await unoPerVolta('sposta copie', async () => {
        document.getElementById('doppioniSposta').innerHTML = _DOPPIONI_ATTESA;
        let restano = quantita, errore = null;
        for (const riga of righe) {
            const copie = Math.min(restano, riga.qty);
            if (!copie) break;
            ({ error: errore } = await (carte ? _doppioniSpostaCarta : _doppioniSpostaBox)(riga, copie, destinazione));
            if (errore) break;
            restano -= copie;
        }
        if (errore) mostraAvviso(`❌ ${restano < quantita ? `Spostate solo ${quantita - restano} copie su ${quantita}` : 'Copie non spostate'}: ${motivoErrore(errore)}.`);
        _doppioniMostrato = '';
        await (carte ? caricaCarteReali() : _sealedRinfrescaDopoModifica());
        _doppioniAggiorna();
    });
}

// Le copie da spostare: se non sono tutte, il DB le mette prima in una riga nuova (sql/224).
async function _doppioniRigaDaSpostare(tipo, riga, quantita) {
    if (quantita >= riga.qty) return { data: riga.id, error: null };
    return dividiCopie(tipo, riga.id, quantita, riga.qty);
}

async function _doppioniSpostaCarta(riga, quantita, destinazione) {
    if (destinazione === _DOPPIONI_SCAMBIO) return scambioOffriCarta(riga.id, quantita, riga.qty);

    const { data: cartaId, error } = await _doppioniRigaDaSpostare('carta', riga, quantita);
    if (error) return { error };
    const { error: errLocation } = await cardsUpdateCampo('carte', cartaId, 'location', destinazione.nome);
    // una location che va in Scambio da sola (sql/129) ce l'ha appena messa: lì resta
    if (errLocation || destinazione.scambioAutomatico || !_idsInScambio.has(String(cartaId))) return { error: errLocation };
    return binderCarteDeleteOne(await authGetUserId(), _binderScambioId, cartaId);
}

async function _doppioniSpostaBox(riga, quantita, destinazione) {
    const { data: prodottoId, error } = await _doppioniRigaDaSpostare('sealed', riga, quantita);
    if (error) return { error };
    const inScambio = destinazione.id === _scaffaleScambio()?.id;
    const errore = await _scaMetti(destinazione.id, prodottoId, true, inScambio ? quantita : 0);
    return errore || inScambio ? { error: errore } : scaffaleProdottoSoloQui(await authGetUserId(), destinazione.id, prodottoId);
}

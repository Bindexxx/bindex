// Widget e pagina Location. La pagina ha due viste: le location, cioè il gruppo di una carta (un binder, una scatola…), e
// i contenitori (sql/162), cioè dove sta fisicamente: facoltativi, e in uno possono stare carte di più location.

const _LOC_RISERVATE = ['?', 'SCAMBIO', 'WISHLIST', '—'];      // «?»: in attesa di una location, «—»: senza
const _LOC_ICONE = { '?': 'fa-circle-question', '—': 'fa-circle-question', SCAMBIO: 'fa-right-left', WISHLIST: 'fa-heart' };
const _LOC_ORDINI = {
    valore: (a, b) => (b.n > 0) - (a.n > 0) || b.valore - a.valore || b.n - a.n || a.nome.localeCompare(b.nome, 'it'),
    carte: (a, b) => b.n - a.n || b.valore - a.valore || a.nome.localeCompare(b.nome, 'it'),
    az: (a, b) => a.nome.localeCompare(b.nome, 'it'),
};
const _LOC_VISTE = {
    location: { titolo: 'Location', una: 'Location', icona: 'fa-map-pin', nuova: 'Nuova location', vuota: 'Nessuna carta ha ancora una location: creane una con «Nuova location».' },
    contenitori: { titolo: 'Contenitori', una: 'Contenitore', icona: 'fa-box-archive', nuova: 'Nuovo contenitore', vuota: 'Nessun contenitore. Creane uno, oppure scegline uno dalle carte (Modifica, selezione multipla, Inserimento, Import CSV).' },
};
const _LOC_RIGHE = 100;        // le carte elencate nella scheda: le altre si vedono in Collezione

let _locLette = null;          // { nomi, automatiche, binder, contenitori }, quello che non sta sulle carte; null: in arrivo, false: non lette
let _locVista = 'location', _locOrdine = 'valore';
let _locVoci = [];             // le tessere della vista, nell'ordine in cui si vedono
let _locScelta = null;         // quella della scheda; '' = «Senza contenitore»
let _locSpuntate = null;       // con «Seleziona»: i nomi spuntati
let _locDaSpostare = [];       // in «Sposta le carte»: le location di partenza

const _locationDi = (c) => c.location || '—';
const _locInAttesa = (nome) => nome === '?' || nome === '—';
const _locQuante = (n) => numeroDi(n, 'carta', 'carte');
function _locRiservata(nome) { return _LOC_RISERVATE.includes(nome.trim().toUpperCase()); }

// Le carte divise per nome: quante sono e quanto valgono, dalle più preziose. nomi: quelli da mettere anche se vuoti.
function _locGruppi(carte, nomeDi, nomi = []) {
    const gruppi = new Map(nomi.map(nome => [nome, []]));
    carte.forEach(c => {
        const nome = nomeDi(c);
        if (!gruppi.has(nome)) gruppi.set(nome, []);
        gruppi.get(nome).push(c);
    });
    return [...gruppi].map(([nome, sue]) => ({ nome, carte: sue, n: sue.length, valore: valoreDi(sue) })).sort(_LOC_ORDINI.valore);
}

CATALOGO_WIDGET.location = {
    titolo: 'Location', icona: 'fa-map-pin',
    preview: () => {
        const gruppi = _locGruppi(carteInCollezione(), _locationDi), voci = gruppi.filter(g => !_locInAttesa(g.nome));
        const inAttesa = gruppi.find(g => g.nome === '?')?.n || 0, totale = voci.length;
        if (!totale && !inAttesa) return { righe: ['Nessuna carta'] };
        return {
            righe: [`${totale} location${inAttesa ? ` · ${inAttesa} in “?”` : ''}`],
            dati: { voci, totale, inAttesa },
        };
    },
    tab: 'location',
};

// ── Lettura ──

async function renderPaginaLocation() {
    _locVista = prefFiltroPaginaScegli('location', 'vista', Object.keys(_LOC_VISTE), 'location');
    _locOrdine = prefFiltroPaginaScegli('location', 'ordine', Object.keys(_LOC_ORDINI), 'valore');
    _locSpuntate = null;
    _locLette = null;
    _locDisegna();
    await _locLeggi();
    _locDisegna();
}

async function _locLeggi() {
    const userId = await authGetUserId();
    const [location, binders, contenitori] = await Promise.all([locationsList(userId), bindersQueryTutti(userId), contenitoriList(userId)]);
    const errore = location.error || binders.error || contenitori.error;
    if (errore) {
        console.error('[location] lettura:', errore.message);
        _locLette = false;
        return;
    }
    if (_bindersElenco.length) _bindersElenco = binders.data;       // li usano anche altre pagine: che siano questi
    const binder = await Promise.all(binders.data.filter(b => b.tipo === 'location')
        .map(async b => [b.location_valore, { ...b, copertina: await _risolviCopertinaBinder(userId, b) }]));
    _locLette = {
        nomi: location.data.map(l => l.nome),
        automatiche: new Set(location.data.filter(l => l.scambio_automatico).map(l => l.nome)),
        binder: new Map(binder),
        contenitori: contenitori.data.map(c => c.nome),
    };
}

// Dopo una modifica: prima gli elenchi e poi le carte, che ridisegnano la pagina.
async function _locRileggi() {
    _locationInvalida();
    _contenitoriInvalida();
    await _locLeggi();
    await caricaCarteReali();
    _locDisegna();
}

// ── Pagina ──

// La pagina com'è adesso. La chiama anche chi cambia le carte (_aggiornaVisteDopoCarte).
function _locDisegna() {
    if (!paginaAperta('location')) return;
    const box = document.getElementById('locationContenuto'), lette = carteLette();
    if (!_locLette || !lette) {
        box.innerHTML = _locLette === false ? nonLetto('le tue location', 'renderPaginaLocation()')
            : lette === false ? nonLetto('le carte', 'caricaCarteReali().then(_locDisegna)')
            : '<p class="pg-sotto">Caricamento…</p>';
        return;
    }
    const perLocation = _locVista === 'location', vista = _LOC_VISTE[_locVista];
    _locVoci = perLocation ? _locGruppi(carteInCollezione(), _locationDi, _locLette.nomi).sort(_LOC_ORDINI[_locOrdine])
        : _locGruppi(carteInCollezione(), c => c.locationSecondaria, _locLette.contenitori).sort((a, b) => !a.nome - !b.nome);      // «Senza contenitore» in fondo
    const ceAncora = (nome) => _locVoci.some(v => v.nome === nome);
    if (!ceAncora(_locScelta)) {
        _locChiudiFinestra();
        _locScelta = _locVoci.length ? _locVoci[0].nome : null;
    }
    if (_locSpuntate) _locSpuntate = new Set([..._locSpuntate].filter(ceAncora));

    const prima = _locVoci.filter(v => !_locInAttesa(v.nome)).sort(_LOC_ORDINI.valore)[0], massimo = Math.max(..._locVoci.map(v => v.valore));
    const pastiglia = (attiva, clic, testo) => `<span class="loc-chip${attiva ? ' attivo' : ''}" role="button" tabindex="0" aria-pressed="${attiva}" onclick="${clic}">${testo}</span>`;
    const ordine = (o, testo) => pastiglia(o === _locOrdine, `_locImpostaOrdine('${o}')`, testo);
    const elenco = box.querySelector('.loc-p-lista'), scorso = elenco && { di: elenco.dataset.di, alto: elenco.scrollTop };
    box.innerHTML = `
        <div class="pg-pagina">
            <div class="page-header loc-testa">
                <span class="page-title">${vista.titolo}</span>
                <button type="button" class="loc-btn loc-btn-pieno" onclick="_locCrea()"><i class="fa-solid fa-plus"></i> ${vista.nuova}</button>
            </div>
            <div class="loc-chips">${Object.entries(_LOC_VISTE).map(([v, { titolo, icona }]) => pastiglia(v === _locVista, `_locImpostaVista('${v}')`, `<i class="fa-solid ${icona}"></i> ${titolo}`)).join('')}</div>
            ${!perLocation ? '<div class="loc-riga-sopra"><div class="pg-sotto">Dove stanno fisicamente le carte. È facoltativo: la location (il gruppo) non cambia, e in un contenitore possono stare carte di più location.</div></div>'
            : _locVoci.length ? `<div class="loc-riga-sopra">
                <div class="pg-sotto"><b>${_locVoci.length} location</b>${prima && prima.valore ? ` &middot; la più preziosa è ${escapeHtml(prima.nome)}` : ''}</div>
                <button type="button" class="loc-btn" onclick="_locToggleSeleziona()"><i class="fa-solid fa-square-check"></i> ${_locSpuntate ? 'Fine' : 'Seleziona'}</button>
            </div>
            <div class="loc-chips">${ordine('valore', 'Per valore')}${ordine('carte', 'Per numero di carte')}${ordine('az', 'A → Z')}</div>
            <div class="loc-barra" id="locBarra"></div>` : ''}
            ${_locVoci.length ? `<div class="loc-layout">
                <div class="loc-grid">${_locVoci.map((v, i) => (perLocation ? _locTessera(v, i, massimo) : _contTessera(v, i))).join('')}</div>
                <div class="loc-pannello" id="locPannello"></div>
            </div>` : `<div class="stato-vuoto"><i class="fa-solid ${vista.icona}"></i><br>${vista.vuota}</div>`}
        </div>`;
    if (_locVoci.length) _locDisegnaScheda();
    if (_locSpuntate) _locAggiornaSpunte();
    const nuovo = box.querySelector('.loc-p-lista');
    if (scorso && nuovo && nuovo.dataset.di === scorso.di) nuovo.scrollTop = scorso.alto;
}

function _locImpostaVista(v) {
    _locVista = v;
    prefFiltroPaginaSet('location', 'vista', v);
    _locSpuntate = null;
    _locDisegna();
}

function _locImpostaOrdine(o) {
    _locOrdine = o;
    prefFiltroPaginaSet('location', 'ordine', o);
    _locDisegna();
}

// La copertina del binder collegato sopra l'icona, che resta se manca o non si carica.
function _locCopertina(nome) {
    const binder = _locLette.binder.get(nome);
    return `<i class="fa-solid ${_LOC_ICONE[nome.toUpperCase()] || 'fa-box-open'}"></i>`
        + (binder && binder.copertina ? `<img src="${escapeHtml(binder.copertina)}" alt="" loading="lazy" onerror="this.remove()">` : '');
}
const _contIcona = (nome) => `<i class="fa-solid ${nome ? 'fa-box-archive' : 'fa-circle-question'}"></i>`;

function _locTessera({ nome, n, valore }, i, massimo) {
    const titolo = escapeHtml(nome), riservata = _locRiservata(nome), vuota = !n && !riservata, spunta = _locSpuntate && !riservata;
    const binder = _locLette.binder.get(nome);
    const segno = (classe, spiega, icona) => `<span class="loc-segno ${classe}" title="${spiega}"><i class="fa-solid ${icona}"></i></span>`;
    return `<div class="loc-tile${vuota ? ' loc-vuota' : ''}" title="${titolo}"${spunta ? '' : ' role="button" tabindex="0"'} onclick="_locTocca(${i})">
        ${vuota ? '<span class="loc-badge-vuota">VUOTA</span>' : ''}
        ${_locLette.automatiche.has(nome) ? segno('loc-segno-auto', 'Va in Scambio da sola', 'fa-right-left') : ''}
        ${riservata ? segno('', 'Nome di sistema', 'fa-lock') : ''}
        ${spunta ? `<span class="loc-segno loc-segno-spunta"><input type="checkbox" aria-label="Seleziona ${titolo}"></span>` : ''}
        ${binder && binder.nome_in_attesa ? segno('loc-segno-attesa', escapeHtml(`Binder: ${binder.nome} (${binder.nome_in_attesa}, in attesa di approvazione)`), 'fa-hourglass-half') : ''}
        <div class="loc-cover">${_locCopertina(nome)}</div>
        <div class="loc-nome">${titolo}</div>
        <div class="loc-meta">${n ? `<b>${n}</b> ${n === 1 ? 'carta' : 'carte'} &middot; ${formattaEuro(valore)}` : nome === '?' ? '0 carte<br>in attesa di una location' : '0 carte'}</div>
        ${n ? `<div class="loc-bar"><span style="width:${valore > 0 ? Math.max(3, Math.round(valore / massimo * 100)) : 0}%;"></span></div>` : ''}
    </div>`;
}

function _contTessera({ nome, carte, n, valore }, i) {
    const titolo = escapeHtml(nome || 'Senza contenitore'), location = _locGruppi(carte, _locationDi).sort(_LOC_ORDINI.carte);
    return `<div class="loc-tile${n ? '' : ' loc-vuota'}" title="${titolo}" role="button" tabindex="0" onclick="_locTocca(${i})">
        ${n ? '' : '<span class="loc-badge-vuota">VUOTO</span>'}
        <div class="loc-cover">${_contIcona(nome)}</div>
        <div class="loc-nome">${titolo}</div>
        <div class="loc-meta"><b>${n}</b> ${n === 1 ? 'carta' : 'carte'}${n ? ` &middot; ${formattaEuro(valore)}` : ''}</div>
        ${n ? `<div class="loc-meta">${location.slice(0, 3).map(l => `${escapeHtml(l.nome)} ${l.n}`).join(' · ')}${location.length > 3 ? ` · +${location.length - 3}` : ''}</div>` : ''}
    </div>`;
}

// ── Scheda: di fianco sul PC, in una finestra sul telefono ──

function _locTocca(i) {
    const { nome } = _locVoci[i];
    if (_locSpuntate) {
        if (!_locRiservata(nome) && !_locSpuntate.delete(nome)) _locSpuntate.add(nome);
        _locAggiornaSpunte();
        return;
    }
    _locScelta = nome;
    if (!document.getElementById('locPannello').offsetParent) _locApriFinestra('scheda', _LOC_VISTE[_locVista].una, '');
    _locDisegnaScheda();
}

function _locDisegnaScheda() {
    document.querySelectorAll('#location .loc-tile').forEach((t, i) => t.classList.toggle('loc-attiva', _locVoci[i].nome === _locScelta));
    const scelta = _locVoci.find(v => v.nome === _locScelta), html = _locVista === 'location' ? _locScheda(scelta) : _contScheda(scelta);
    document.getElementById('locPannello').innerHTML = html;
    const finestra = document.getElementById('locationModal');
    if (finestra.style.display === 'flex' && finestra.dataset.cosa === 'scheda') document.getElementById('locationModalCorpo').innerHTML = html;
}

// La finestra: la scheda sul telefono, e «Sposta le carte».
function _locApriFinestra(cosa, titolo, html) {
    const finestra = document.getElementById('locationModal');
    finestra.dataset.cosa = cosa;
    finestra.style.display = 'flex';
    document.getElementById('locationModalTitolo').textContent = titolo;
    document.getElementById('locationModalCorpo').innerHTML = html;
}
function _locChiudiFinestra() { document.getElementById('locationModal').style.display = 'none'; }

const _locTestaScheda = (copertina, nome, righe) => `
    <div class="loc-p-testa">
        <div class="loc-p-cover">${copertina}</div>
        <div><div class="loc-p-nome">${escapeHtml(nome)}</div>${righe.filter(Boolean).map(r => `<div class="loc-p-meta">${r}</div>`).join('')}</div>
    </div>`;
const _locPulsante = (clic, icona, testo, classe = '') => `<button type="button" class="loc-btn ${classe}" onclick="${clic}"><i class="fa-solid ${icona}"></i> ${testo}</button>`;
const _locParagrafo = (titolo, nota) => `<div class="loc-p-titolo"><b>${titolo}</b><span>${nota}</span></div>`;

function _locScheda({ nome, carte, n, valore }) {
    const j = escapeJsAttr(nome), riservata = _locRiservata(nome), binder = _locLette.binder.get(nome);
    const quota = Math.round(valore / valoreDi(carteInCollezione()) * 100);
    const inAttesa = binder && binder.nome_in_attesa ? ` (in attesa: ${escapeHtml(binder.nome_in_attesa)})` : '';
    return _locTestaScheda(_locCopertina(nome), nome, [
        `<b>${_locQuante(n)}</b> · ${formattaEuro(valore)}${quota ? ` · ${quota}% del valore` : ''}`,
        binder && `<i class="fa-solid fa-book"></i> collegata al binder “${escapeHtml(binder.nome)}”${inAttesa}`,
    ]) + `
    <div class="loc-p-azioni">
        ${n && nome !== '—' ? _locPulsante(`collApriCon({ location: '${j}' })`, 'fa-eye', 'Vedi in Collezione', 'loc-btn-pieno') : ''}
        ${riservata ? '' : _locPulsante(`_locRinomina('${j}')`, 'fa-pen', 'Rinomina')
            + (n ? _locPulsante(`_locApriSposta(['${j}'])`, 'fa-arrow-right', 'Sposta tutte le carte')
                : _locPulsante(`_locElimina(['${j}'])`, 'fa-trash', 'Elimina (è vuota)', 'loc-btn-rosso'))}
    </div>
    ${riservata ? '' : _locScambioAuto(nome)}
    ${_locNeiContenitori(nome, carte)}
    ${n ? _locParagrafo('Carte in questa location', 'per valore') + `<div class="loc-p-lista" data-di="${escapeHtml(nome)}">${_locRighe(carte)}</div>` : ''}
    <p class="loc-p-nota">${nome === '?' ? 'Qui finiscono le carte in attesa di una location: non si rinomina né si elimina.'
        : nome === '—' ? 'Carte senza una location: sceglila da «Modifica».'
        : riservata ? 'Nome di sistema: non si rinomina né si elimina.'
        : 'Elimina compare solo quando la location è vuota. Le location vuote non spariscono mai da sole.'}</p>`;
}

function _locRighe(carte) {
    const righe = carte.slice().sort((a, b) => b.price * b.qty - a.price * a.qty).slice(0, _LOC_RIGHE).map(c => {
        const foto = _urlImmagineVisualizzabile(c.immagine, 96);
        return `<div class="loc-p-riga" role="button" tabindex="0" onclick="apriFlipCardHome('${escapeJsAttr(c.id)}')">
            <span class="loc-p-fig">${foto ? `<img src="${foto}" alt="" loading="lazy" onerror="this.remove()">` : ''}</span>
            <div><b>${escapeHtml(c.name || '—')}</b><span>${[escapeHtml(c.code), c.qty > 1 && `x${c.qty} · ${formattaEuro(c.price)} cad.`].filter(Boolean).join(' · ')}</span></div>
            <b>${formattaEuro(c.price * c.qty)}</b></div>`;
    });
    const altre = carte.length - righe.length;
    return righe.join('') + (altre ? `<p class="loc-p-nota">${altre === 1 ? 'Un\'altra carta' : `Altre ${altre} carte`} in «Vedi in Collezione».</p>` : '');
}

// Una location in quali contenitori ha le sue carte; niente se nessuna ne ha uno.
function _locNeiContenitori(nome, carte) {
    if (!carte.some(c => c.locationSecondaria)) return '';
    const contenitori = _locGruppi(carte, c => c.locationSecondaria).sort((a, b) => !a.nome - !b.nome || b.n - a.n);
    return _locParagrafo('Nei contenitori', 'tocca per vedere le carte') + `<div class="loc-chips loc-p-chips">${contenitori.map(({ nome: dove, n }) =>
        `<span class="loc-chip" role="button" tabindex="0" onclick="_contVediCarte('${escapeJsAttr(dove)}', '${escapeJsAttr(nome)}')" title="Vedi queste carte">${dove ? '📦 ' + escapeHtml(dove) : 'senza contenitore'} <b>${n}</b></span>`).join('')}</div>`;
}

function _contScheda({ nome, carte, n, valore }) {
    const j = escapeJsAttr(nome), location = _locGruppi(carte, _locationDi);
    return _locTestaScheda(_contIcona(nome), nome || 'Senza contenitore', [`<b>${_locQuante(n)}</b>${n ? ` · ${formattaEuro(valore)} · ${location.length} location` : ''}`]) + `
    <div class="loc-p-azioni">
        ${n ? _locPulsante(`_contVediCarte('${j}')`, 'fa-eye', 'Vedi in Collezione', 'loc-btn-pieno') : ''}
        ${nome ? _locPulsante(`_locRinomina('${j}')`, 'fa-pen', 'Rinomina')
            + (n ? _locPulsante(`_contSvuota('${j}', false)`, 'fa-eraser', 'Svuota') : '')
            + _locPulsante(`_contSvuota('${j}', true)`, 'fa-trash', 'Elimina', 'loc-btn-rosso') : ''}
    </div>
    ${n ? _locParagrafo('Per location', 'tocca per vedere le carte') + `<div class="loc-p-lista" data-di="${escapeHtml(nome)}">${location.map(l => `
        <div class="loc-p-riga" role="button" tabindex="0" onclick="_contVediCarte('${j}', '${escapeJsAttr(l.nome)}')">
            <span class="loc-p-fig loc-p-spillo"><i class="fa-solid fa-map-pin"></i></span>
            <div><b>${escapeHtml(l.nome)}</b><span>${_locQuante(l.n)}</span></div>
            <b>${formattaEuro(l.valore)}</b></div>`).join('')}</div>` : ''}
    <p class="loc-p-nota">${nome ? 'Svuota toglie il contenitore dalle carte (restano nella loro location). Elimina fa lo stesso e toglie il contenitore dall\'elenco.'
        : 'Le carte della collezione che non hanno un contenitore.'}</p>`;
}

// La Collezione con le sole carte di un contenitore ('' = quelle che non ne hanno), volendo di una location sola.
function _contVediCarte(nome, location) { collApriCon({ location, contenitore: nome || FILTRO_SENZA_CONTENITORE }); }

// ── Seleziona ──

function _locToggleSeleziona() {
    _locSpuntate = _locSpuntate ? null : new Set();
    _locDisegna();
}

const _locSpuntabili = () => _locVoci.map(v => v.nome).filter(nome => !_locRiservata(nome));
const _locTutteSpuntate = () => _locSpuntabili().every(nome => _locSpuntate.has(nome));
function _locSelezionaTutte() {
    _locSpuntate = new Set(_locTutteSpuntate() ? [] : _locSpuntabili());
    _locAggiornaSpunte();
}
function _locAnnullaSelezione() {
    _locSpuntate.clear();
    _locAggiornaSpunte();
}

// Le caselle delle tessere, e i comandi per quelle spuntate.
function _locAggiornaSpunte() {
    document.querySelectorAll('#location .loc-tile').forEach((t, i) => {
        const casella = t.querySelector('input'), spuntata = _locSpuntate.has(_locVoci[i].nome);
        t.classList.toggle('loc-sel', spuntata);
        if (casella) casella.checked = spuntata;
    });
    const n = _locSpuntate.size;
    document.getElementById('locBarra').innerHTML = `
        <div class="loc-barra-hint">Tocca le location da spostare o eliminare in blocco.</div>
        <button type="button" onclick="_locSelezionaTutte()">${n && _locTutteSpuntate() ? 'Deseleziona tutte' : 'Seleziona tutte'}</button>
        ${n ? `<button type="button" onclick="_locApriSposta([..._locSpuntate])"><i class="fa-solid fa-arrow-right"></i> Sposta carte (${n})</button>
        <button type="button" class="loc-btn-rosso" onclick="_locElimina([..._locSpuntate])"><i class="fa-solid fa-trash"></i> Elimina (${n})</button>
        <button type="button" onclick="_locAnnullaSelezione()">Annulla</button>` : ''}`;
}

// ── Modifiche: una alla volta ──

// «Nuova location» e «Nuovo contenitore»: la scheda passa a quella nuova, o a quella che c'era già con quel nome.
async function _locCrea() {
    const nome = await (_locVista === 'location' ? locationNuova() : contenitoreNuovo());
    if (!nome) return;
    if (_locVoci.some(v => v.nome === nome)) avvisoBreve(`"${nome}" c'è già.`);
    _locScelta = nome;
    await _locLeggi();
    _locDisegna();
}

async function _locRinomina(nome) {
    const perLocation = _locVista === 'location', { n } = _locVoci.find(v => v.nome === nome);
    const nuovo = ((await chiediTesto({
        titolo: perLocation ? 'Rinomina location' : 'Rinomina contenitore', valore: nome, conferma: 'Rinomina', maxLength: 60,
        testo: `Nuovo nome per "${nome}"${n ? `, che cambia anche ${n === 1 ? 'sulla sua carta' : `sulle sue ${n} carte`}` : ''}.${perLocation && _locLette.binder.has(nome) ? ' Il nome del binder collegato cambia dopo l\'approvazione di un admin.' : ''}`,
    })) || '').trim();
    if (!nuovo || nuovo === nome) return;
    if (_locRiservata(nuovo)) { mostraAvviso(`"${nuovo}" è un nome di sistema: scegline un altro.`); return; }
    const uguale = _locVoci.find(v => v.nome !== nome && v.nome.toLowerCase() === nuovo.toLowerCase());
    if (uguale) { mostraAvviso(`"${uguale.nome}" esiste già: scegli un altro nome${perLocation ? ', oppure uniscile con «Sposta tutte le carte»' : ''}.`); return; }

    await unoPerVolta('location', async () => {
        const { data, error } = await (perLocation ? locationRinomina(nome, nuovo) : contenitoreRinomina(nome, nuovo));
        if (error) { mostraAvviso('❌ Nome non cambiato: ' + motivoErrore(error)); return; }
        const motivo = data && data.proposta_nome ? await _chiediApprovazione(await authGetUserId(), 'binder_nome', { binder_id: data.binder_id, nome_proposto: nuovo }) : '';
        _locScelta = nuovo;
        await _locRileggi();
        if (motivo) mostraAvviso(`⚠️ "${nome}" adesso si chiama "${nuovo}". Per il nome del binder serve un admin, ma la richiesta non è partita (${motivo}): riparte quando apri le impostazioni di quel binder.`);
        else avvisoBreve(`"${nome}" adesso si chiama "${nuovo}".`, { tipo: 'ok' });
    });
}

function _locScambioAuto(nome) {
    const attivo = _locLette.automatiche.has(nome);
    return `<label class="loc-scambio-auto${attivo ? ' attivo' : ''}">
        <input type="checkbox" ${attivo ? 'checked' : ''} onchange="_locCambiaScambioAuto('${escapeJsAttr(nome)}', this)">
        <div><b><i class="fa-solid fa-right-left"></i> Va in Scambio da sola</b>
        <span>${attivo ? 'Le carte di questa location sono in Scambio con tutte le copie, anche quelle che arrivano.' : 'Le carte che stanno qui vanno in Scambio con tutte le copie; quelle che escono ne escono.'}</span></div>
    </label>`;
}

async function _locCambiaScambioAuto(nome, casella) {
    const attivo = casella.checked, { n } = _locVoci.find(v => v.nome === nome);
    const ok = !eInCorso('location') && await chiediConferma(attivo
        ? { titolo: `Mandare "${nome}" in Scambio?`, testo: `${n ? `${numeroDi(n, 'carta va', 'carte vanno')} in Scambio con tutte le copie. ` : ''}Da ora ci vanno anche le carte che arrivano in "${nome}", e ne escono quelle che sposti altrove.`, conferma: 'Attiva' }
        : { titolo: `Togliere "${nome}" dallo Scambio?`, testo: n ? `${numeroDi(n, 'carta esce', 'carte escono')} dallo Scambio, anche quelle che avevi messo a mano.` : 'Le carte che arrivano non ci andranno più.', conferma: 'Togli', pericolo: true });
    if (!ok) { casella.checked = !attivo; return; }
    await unoPerVolta('location', async () => {
        const { error } = await locationImpostaScambioAutomatico(nome, attivo);
        if (error) { casella.checked = !attivo; mostraAvviso('❌ Location non cambiata: ' + motivoErrore(error)); return; }
        await _locRileggi();
        avvisoBreve(attivo ? `"${nome}" va in Scambio da sola.` : `"${nome}" non va più in Scambio.`, { tipo: 'ok' });
    });
}

function _locApriSposta(nomi) {
    const da = _locVoci.filter(v => v.n && nomi.includes(v.nome));
    if (!da.length) { mostraAvviso('Nessuna carta da spostare: le location scelte sono vuote.'); return; }
    _locDaSpostare = da.map(v => v.nome);
    const verso = _locVoci.map(v => v.nome).filter(nome => (nome === '?' || !_locRiservata(nome)) && !_locDaSpostare.includes(nome));
    _locApriFinestra('sposta', 'Sposta le carte', `
        <p class="loc-p-meta">${_locQuante(da.reduce((t, v) => t + v.n, 0))} da ${_locDaSpostare.map(nome => `<b>${escapeHtml(nome)}</b>`).join(', ')} in:</p>
        <select id="locVerso" class="pg-cerca" aria-label="Location di arrivo">
            <option value="">— scegli una location —</option>${verso.map(nome => `<option value="${escapeHtml(nome)}">${escapeHtml(nome)}</option>`).join('')}
        </select>
        <input id="locVersoNuova" class="pg-cerca" type="text" maxlength="60" aria-label="Nome di una nuova location" placeholder="oppure scrivi il nome di una nuova" onkeydown="if (event.key === 'Enter') { event.preventDefault(); _locConfermaSposta(); }">
        <p class="loc-p-nota">Le location di partenza non vengono eliminate: restano, vuote e ben evidenziate.</p>
        <button type="button" class="btn-main" onclick="_locConfermaSposta()">Sposta</button>
        <button type="button" class="btn-secondary" onclick="_locChiudiFinestra()">Annulla</button>`);
    document.getElementById('locVerso').focus();
}

async function _locConfermaSposta() {
    const scritta = document.getElementById('locVersoNuova').value.trim(), da = _locDaSpostare;
    if (scritta && _locRiservata(scritta)) { mostraAvviso(`"${scritta}" è un nome di sistema${scritta === '?' ? ': sceglila dalla tendina' : ''}.`); return; }
    const uguale = _locVoci.find(v => v.nome.toLowerCase() === scritta.toLowerCase());
    let verso = uguale ? uguale.nome : scritta || document.getElementById('locVerso').value;
    if (!verso) { mostraAvviso('Scegli una location di destinazione oppure scrivine una nuova.'); return; }
    if (da.includes(verso)) { mostraAvviso('La destinazione è una delle location di partenza.'); return; }
    const prima = carteInCollezione().filter(c => da.includes(c.location)).map(({ id, location }) => ({ id, location }));
    if (!prima.length) { mostraAvviso('Nel frattempo non ci sono più carte da spostare.'); return; }
    if (!(await chiediConferma({ titolo: 'Spostare le carte?', testo: `${_locQuante(prima.length)} da ${da.map(nome => `"${nome}"`).join(', ')} in "${verso}".`, conferma: 'Sposta' }))) return;

    await unoPerVolta('location', async () => {
        if (scritta && !uguale) verso = await locationCrea(scritta);
        if (!verso) return;
        const { error } = await locationSpostaCarte(await authGetUserId(), da, verso);
        if (error) { mostraAvviso('❌ Carte non spostate: ' + motivoErrore(error)); return; }
        _locChiudiFinestra();
        if (_locSpuntate) _locSpuntate.clear();
        await _locRileggi();
        avvisoBreve(`${_locQuante(prima.length)} in "${verso}".`, { tipo: 'ok', durata: 6000, azione: { etichetta: 'Annulla', fn: () => _locAnnullaSposta(prima) } });
    });
}

// «Annulla» dopo «Sposta»: ogni carta torna dov'era. prima = [{ id, location }]
async function _locAnnullaSposta(prima) {
    const nomi = [...new Set(prima.map(c => c.location))];
    const esiti = await Promise.all(nomi.map(nome => cardsUpdateLocationBatch('carte', prima.filter(c => c.location === nome).map(c => c.id), nome)));
    await _locRileggi();
    const errore = esiti.map(e => e.error).find(Boolean);
    if (errore) mostraAvviso('❌ Annullamento non riuscito: ' + motivoErrore(errore));
    else avvisoBreve('Spostamento annullato.', { tipo: 'ok' });
}

// Solo quelle vuote, con il loro binder: senza la location non si riempirebbe più, e non c'è altro modo di toglierlo.
async function _locElimina(nomi) {
    const voci = _locVoci.filter(v => nomi.includes(v.nome)), vuote = voci.filter(v => !v.n).map(v => v.nome);
    const piene = voci.filter(v => v.n).map(v => `\n- ${v.nome} (${_locQuante(v.n)})`).join('');
    if (!vuote.length) { mostraAvviso(`Si eliminano solo le location vuote: prima sposta le carte.${piene}`); return; }
    const conBinder = vuote.filter(nome => _locLette.binder.has(nome)).length;
    if (!(await chiediConferma({
        titolo: vuote.length === 1 ? `Eliminare "${vuote[0]}"?` : `Eliminare ${vuote.length} location vuote?`,
        testo: (vuote.length === 1 ? 'La location è vuota.' : vuote.map(nome => `- ${nome}`).join('\n'))
            + (conBinder ? `\n\nSi ${conBinder === 1 ? 'elimina anche il suo binder' : 'eliminano anche i loro binder'}, con la copertina e il link.` : '')
            + (piene ? `\n\nRestano quelle che hanno carte:${piene}` : ''),
        conferma: 'Elimina', pericolo: true,
    }))) return;

    await unoPerVolta('location', async () => {
        const userId = await authGetUserId();
        const { error } = await locationDeleteBatch(userId, vuote);
        if (error) { mostraAvviso('❌ Location non eliminate: ' + motivoErrore(error)); return; }
        const { error: errBinder } = await binderLocationElimina(userId, vuote);
        await _locRileggi();
        if (errBinder) mostraAvviso('⚠️ Location eliminate, ma i loro binder no: ' + motivoErrore(errBinder));
        else avvisoBreve(vuote.length === 1 ? `"${vuote[0]}" eliminata.` : `${vuote.length} location eliminate.`, { tipo: 'ok' });
    });
}

// Toglie il contenitore dalle carte; con elimina anche dall'elenco.
async function _contSvuota(nome, elimina) {
    const { n } = _locVoci.find(v => v.nome === nome);
    if (!(await chiediConferma({
        titolo: elimina ? `Eliminare "${nome}"?` : `Svuotare "${nome}"?`, conferma: elimina ? 'Elimina' : 'Svuota', pericolo: true,
        testo: !n ? 'Il contenitore è vuoto.' : `${numeroDi(n, 'carta lo perde e resta', 'carte lo perdono e restano')} nella loro location.${elimina ? '' : ' Il contenitore resta nell\'elenco, vuoto.'}`,
    }))) return;
    await unoPerVolta('location', async () => {
        const userId = await authGetUserId();
        const svuotato = n ? await contenitoreSvuota(userId, nome) : {};
        const { error } = elimina && !svuotato.error ? await contenitoreElimina(userId, nome) : svuotato;
        await _locRileggi();
        if (error) mostraAvviso(`❌ Contenitore non ${elimina ? 'eliminato' : 'svuotato'}: ` + motivoErrore(error));
        else avvisoBreve(`Contenitore "${nome}" ${elimina ? 'eliminato' : 'svuotato'}.`, { tipo: 'ok' });
    });
}

// Tessere e pagine Valore collezione e Variazione valore. I sealed contano solo nella seconda, come nei movimenti.

// L'istantanea da cui partono gli ultimi n giorni: l'ultima di almeno n giorni fa, o la più vecchia. undefined se non ce
// n'è prima di oggi: il valore di oggi è sempre quello di adesso (carteNelValore).
function _valInizio(storico, n) {
    const oggi = giornoISO(), limite = giornoISO(new Date(Date.now() - n * 86400000));
    const prima = storico.filter(r => r.giorno < oggi);
    return prima.filter(r => r.giorno <= limite).pop() || prima[0];
}
function _valDa(inizio) {
    return {
        variazione: valoreDi(carteNelValore()) - Number(inizio.valore_totale),
        quando: 'in ' + numeroDi(Math.round((new Date(giornoISO()) - new Date(inizio.giorno)) / 86400000), 'giorno', 'giorni'),
    };
}

// Per la tessera Variazione: lo storico, e le carte entrate e uscite da allora. Si rilegge ogni 15 minuti, e se le copie
// sono cambiate. null se non si riesce.
let _variazioneLetta = null;
async function _variazioneLeggi() {
    const copie = copieDi(carteNelValore());
    if (_variazioneLetta && _variazioneLetta.copie === copie && Date.now() - _variazioneLetta.quando < 15 * 60000) return _variazioneLetta;
    const userId = await authGetUserId();
    const storico = await storicoValoreUltimiGiorni(userId, 30);
    if (storico.error) return null;
    const inizio = _valInizio(storico.data, 7);
    const mossi = inizio ? await movimentiEntrateUscite(userId, inizio.registrato_il) : { data: [] };
    if (mossi.error) { console.error('[variazione valore] movimenti:', mossi.error.message); return null; }
    _variazioneLetta = { quando: Date.now(), copie, inizio, mossi: mossi.data };
    return _variazioneLetta;
}

CATALOGO_WIDGET.valore_collezione = {
        titolo: 'Valore collezione', icona: 'fa-sack-dollar', emblema: 'monete', breve: 'Valore', tab: 'valore',
        preview: () => {
            const coll = carteNelValore(), valore = valoreDi(coll), pezzi = copieDi(coll);
            const top = coll.slice().sort((a, b) => b.price - a.price).slice(0, 3)
                .map(c => ({ nome: c.name || '—', id: c.id, immagine: c.immagine, rarita: c.rarita }));
            return { righe: [formattaEuroTondo(valore)], dati: { valore, media: pezzi ? valore / pezzi : 0, pezzi, top } };
        },
};

CATALOGO_WIDGET.variazione_valore = {
        titolo: 'Variazione valore', icona: 'fa-arrow-trend-up', emblema: 'trend', breve: 'Variazione', tab: 'variazione',
        tagliaDefault: '6x5',
        preview: async () => {
            const letta = carteReali.length ? await _variazioneLeggi() : null;
            if (!letta) return { righe: ['—'] };
            const valore = valoreDi(carteNelValore());
            if (!letta.inizio) return { righe: ['In raccolta', 'serve un secondo giorno'], dati: { valore } };
            const { variazione, quando } = _valDa(letta.inizio);
            const gruppo = (si) => _movimentiNelValore(letta.mossi).filter(m => si(m.quantita_delta))
                .reduce((t, m) => ({ copie: t.copie + Math.abs(m.quantita_delta), valore: t.valore + Number(m.valore_delta) }), { copie: 0, valore: 0 });
            const entrate = gruppo(q => q > 0), uscite = gruppo(q => q < 0);
            return {
                righe: [`${formattaEuroVariazione(variazione)} ${quando}`],
                dati: { valore, variazione, quando, entrate, uscite, prezzi: variazione - entrate.valore - uscite.valore },
            };
        },
};

// undefined = ancora da leggere, null = non si riesce. I movimenti sono gli stessi per le due pagine, dal più recente.
let _valStorico, _movimenti;
const _MOVIMENTI_LETTI = 1000;
let _valPeriodo = '30';

async function _movimentiLeggi() {
    const { data, error } = await movimentiCollezioneListMie(await authGetUserId(), _MOVIMENTI_LETTI);
    if (error) console.error('[movimenti] lettura:', error.message);
    _movimenti = error ? _movimenti || null : data;
}
// Quello che succede alle carte dei binder fuori dal valore non lo cambia.
function _movimentiNelValore(lista) {
    const fuori = new Set(carteReali.filter(c => c.esclusoValore).map(c => c.id));
    return lista.filter(m => !fuori.has(m.oggetto_id));
}
// Ci sono anche altri movimenti, più vecchi, dentro il periodo?
const _movimentiTroncati = (inizio) => _movimenti.length >= _MOVIMENTI_LETTI && (!inizio || new Date(_movimenti.at(-1).avvenuto_il) > inizio);

const _valAttesa = '<div class="val-vuoto"><i class="fa-solid fa-spinner fa-spin"></i> Carico…</div>';

function _valImpostaPeriodo(p) { _valPeriodo = p; _valRender(); }

// I punti del grafico: lo storico del periodo e, in fondo, il valore di adesso.
function _valSerie() {
    const oggi = giornoISO(), da = _valPeriodo === 'tutto' ? '' : giornoISO(new Date(Date.now() - _valPeriodo * 86400000));
    return [...(_valStorico || []).filter(r => r.giorno >= da && r.giorno < oggi).map(r => ({ giorno: r.giorno, valore: Number(r.valore_totale) })),
        { giorno: oggi, valore: valoreDi(carteNelValore()) }];
}

const _valDataBreve = (g) => new Date(g).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }).replace('.', '');

// A che altezza sta ogni punto: 0 in cima, 1 in fondo.
function _valAltezze(serie) {
    const v = serie.map(p => p.valore), min = Math.min(...v), max = Math.max(...v), margine = (max - min) * 0.18 || 1;
    return { min, max, y: (valore) => (max + margine - valore) / (max - min + 2 * margine) };
}

function _valGraficoHtml(serie) {
    if (serie.length < 2) return '<div class="val-vuoto">Il valore si segna da solo, un punto al giorno: dal secondo giorno qui c’è l’andamento.</div>';
    const W = 600, H = 200, { min, max, y } = _valAltezze(serie);
    const linea = 'M' + serie.map((p, i) => `${(i / (serie.length - 1) * W).toFixed(1)},${(y(p.valore) * H).toFixed(1)}`).join(' L');
    const griglia = [0.25, 0.5, 0.75].map(f => `<line x1="0" x2="${W}" y1="${H * f}" y2="${H * f}" class="val-g-griglia"/>`).join('');
    const etichette = [max, (max + min) / 2, min].map((v, i) => `<span style="top:${[8, 46, 84][i]}%">${formattaEuroTondo(v).replace(' €', '')}</span>`).join('');
    return `
        <div class="val-grafico" onmousemove="_valGraficoPunta(event)" onmouseleave="_valGraficoVia()" ontouchstart="_valGraficoPunta(event)" ontouchmove="_valGraficoPunta(event)">
            <div class="val-g-assey">${etichette}</div>
            <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
                ${griglia}
                <path d="${linea} L${W},${H} L0,${H} Z" class="val-g-area"/>
                <path d="${linea}" class="val-g-linea" vector-effect="non-scaling-stroke"/>
            </svg>
            <div class="val-g-cursore" hidden><span class="val-g-punto"></span></div>
            <div class="val-g-tip" hidden></div>
        </div>
        <div class="val-g-assex"><span>${_valDataBreve(serie[0].giorno)}</span><span class="val-solo-pc">${_valDataBreve(serie[Math.floor(serie.length / 2)].giorno)}</span><span>oggi</span></div>`;
}

function _valGraficoPunta(evt) {
    const box = evt.currentTarget, serie = _valSerie(), r = box.getBoundingClientRect();
    const cx = (evt.touches ? evt.touches[0].clientX : evt.clientX) - r.left;
    const i = Math.max(0, Math.min(serie.length - 1, Math.round(cx / r.width * (serie.length - 1))));
    const px = i / (serie.length - 1) * r.width, py = _valAltezze(serie).y(serie[i].valore) * r.height;
    const cur = box.querySelector('.val-g-cursore'), tip = box.querySelector('.val-g-tip');
    cur.hidden = false; tip.hidden = false;
    cur.style.left = px + 'px';
    cur.querySelector('.val-g-punto').style.top = py + 'px';
    const giorno = new Date(serie[i].giorno).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' }).replace('.', '');
    let salto = '';
    if (i) {
        const prima = serie[i].valore - serie[i - 1].valore;
        salto = `<span class="${_varSegno(prima)}">${prima > 0 ? '▲ ' : prima < 0 ? '▼ ' : ''}${formattaEuro(Math.abs(prima))} sul punto prima</span>`;
    }
    tip.innerHTML = `<b>${formattaEuro(serie[i].valore)}</b><span>${giorno}</span>${salto}`;
    const sx = px > r.width * 0.6;
    tip.style.left = sx ? '' : (px + 12) + 'px';
    tip.style.right = sx ? (r.width - px + 12) + 'px' : '';
    tip.style.top = Math.max(0, py - 30) + 'px';
}
function _valGraficoVia() {
    document.querySelectorAll('#valore .val-g-cursore, #valore .val-g-tip').forEach(el => { el.hidden = true; });
}

function _valPerLocation() {
    const mappa = new Map();
    carteNelValore().forEach(c => { const k = c.location || '?'; mappa.set(k, (mappa.get(k) || 0) + c.price * c.qty); });
    const righe = [...mappa].map(([nome, valore]) => ({ nome, valore })), sealed = valoreDi(prodottiSealedReali);
    if (sealed) righe.push({ nome: 'Sealed', valore: sealed, nota: 'a parte, non nel totale' });
    return righe.sort((a, b) => b.valore - a.valore);
}

const _VAL_MOSSO = { mercato: ['variazione', 'variazioni'], aggiunte: ['carta', 'carte'], scambi: ['scambio', 'scambi'], rimozioni: ['rimozione', 'rimozioni'], manuali: ['modifica', 'modifiche'] };

function _valMossoHtml() {
    if (!_movimenti) return _movimenti === null ? nonLetto('i movimenti', 'renderPaginaValoreCollezione()') : _valAttesa;
    const inizio = new Date(); inizio.setHours(0, 0, 0, 0); inizio.setDate(inizio.getDate() - 7);
    const somme = _varSomme(_movimentiNelValore(_movimenti).filter(m => new Date(m.avvenuto_il) >= inizio));
    const righe = _GRUPPI_MOVIMENTO.filter(g => somme[g.id].n).map(g => `
        <div class="val-mosso-riga" role="button" tabindex="0" onclick="apriDettaglioWidget('variazione', event)">
            <span class="val-mosso-ico"><i class="fa-solid ${g.icona}"></i></span>
            <div class="val-mosso-testo"><b>${g.label}</b><span>${numeroDi(somme[g.id].n, ..._VAL_MOSSO[g.id])}</span></div>
            <b class="val-mosso-delta ${_varSegno(somme[g.id].somma)}">${formattaEuroVariazione(somme[g.id].somma)}</b>
        </div>`).join('');
    return (righe || '<div class="val-vuoto">Nessun movimento negli ultimi 7 giorni.</div>')
        + (_movimentiTroncati(inizio) ? `<div class="val-vuoto">Contati solo gli ultimi ${_MOVIMENTI_LETTI} movimenti, dal ${_valDataBreve(_movimenti.at(-1).avvenuto_il)}.</div>` : '');
}

function _valRender() {
    const coll = carteNelValore(), valore = valoreDi(coll), pezzi = copieDi(coll);

    let pillola = '';
    const inizio = _valStorico && _valInizio(_valStorico, 7);
    if (inizio) {
        const { variazione, quando } = _valDa(inizio);
        pillola = `<span class="val-pillola ${variazione >= 0 ? 'su' : 'giu'}">${variazione >= 0 ? '▲' : '▼'} ${formattaEuroTondo(Math.abs(variazione))} ${quando}</span>`;
    }

    const loc = _valPerLocation();
    const maxLoc = loc.length ? loc[0].valore : 0;
    const righeLoc = loc.map(l => `
        <div class="val-loc">
            <div class="val-loc-testa"><b>${escapeHtml(l.nome)}${l.nota ? ` <small>· ${l.nota}</small>` : ''}</b><span>${formattaEuro(l.valore)}</span></div>
            <div class="val-loc-pista"><div style="width:${maxLoc > 0 ? Math.max(1.5, l.valore / maxLoc * 100).toFixed(1) : 0}%"></div></div>
        </div>`).join('');

    const top = coll.slice().sort((a, b) => b.price - a.price).slice(0, 4);
    const righeTop = top.map((c, i) => {
        const src = c.immagine ? (_urlImmagineVisualizzabile(c.immagine, 96) || '') : '';
        const v = c.variazioneNumerica;
        const sotto = [c.code, c.lang, c.cond].filter(Boolean).join(' · ');
        return `
            <div class="val-top${i === 3 ? ' val-solo-pc-flex' : ''}" role="button" tabindex="0" onclick="apriFlipCardHome('${escapeJsAttr(String(c.id))}', { origine: 'top_valore' })">
                ${src ? `<img class="val-top-fig" src="${src}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">` : '<span class="val-top-fig"></span>'}
                <div class="val-top-testo"><b>${escapeHtml(c.name || '—')}</b><span>${escapeHtml(sotto)}<em class="val-solo-pc"> · ${escapeHtml(c.location || '')}${c.qty > 1 ? ' · ×' + c.qty : ''}</em></span></div>
                ${c.location ? `<span class="val-chip val-solo-tel">${escapeHtml(c.location)}</span>` : ''}
                <div class="val-top-destra"><b>${formattaEuro(c.price)}</b>${v ? `<span class="${v > 0 ? 'bx-su' : 'bx-giu'}">${v > 0 ? '▲ +' : '▼ −'}${formattaEuro(Math.abs(v)).replace(' €', '')}</span>` : ''}</div>
            </div>`;
    }).join('');

    const tab = (id, t) => `<button type="button" class="val-tab ${_valPeriodo === id ? 'attivo' : ''}" onclick="_valImpostaPeriodo('${id}')">${t}</button>`;

    document.getElementById('valoreContenuto').innerHTML = `
        <div class="val-pagina">
            <div class="val-testa">
                <div class="val-testa-sx">
                    <span class="page-title">Valore collezione</span>
                    <div class="val-riga-valore">
                        <div class="val-grande">${formattaEuro(valore)}</div>
                        <div class="val-sotto">${pillola}<span>${numeroDi(pezzi, 'pezzo', 'pezzi')}${pezzi ? ` · media ${formattaEuro(valore / pezzi)}` : ''}</span></div>
                    </div>
                </div>
                <button type="button" class="val-btn" onclick="apriDettaglioWidget('prezzi', event)">Vai a Prezzi</button>
            </div>
            <div class="val-layout">
                <div class="val-sinistra">
                    <div class="val-scheda">
                        <div class="val-scheda-testa"><b>Andamento</b><div class="val-tabs">${tab('7', '7 g')}${tab('30', '30 g')}${tab('tutto', 'Tutto')}</div></div>
                        ${_valStorico ? _valGraficoHtml(_valSerie()) : _valStorico === null ? nonLetto('lo storico del valore', 'renderPaginaValoreCollezione()') : _valAttesa}
                    </div>
                    ${loc.length ? `<div class="val-scheda"><div class="val-scheda-testa"><b>Per location</b></div><div class="val-loc-griglia">${righeLoc}</div></div>` : ''}
                </div>
                <div class="val-destra">
                    ${top.length ? `
                    <div class="val-blocco">
                        <div class="val-titoletto"><span>Le più preziose</span><small class="val-solo-pc">top ${top.length}</small></div>
                        <div class="val-scheda val-scheda-lista">${righeTop}
                            <div class="val-link" role="button" tabindex="0" onclick="apriDettaglioWidget('visualizzazione', event)">Mostra tutte →</div></div>
                    </div>` : ''}
                    <div class="val-blocco">
                        <div class="val-titoletto"><span>Cosa l’ha mosso <small>· ultimi 7 giorni</small></span></div>
                        <div class="val-scheda val-scheda-lista">${_valMossoHtml()}
                            <div class="val-link" role="button" tabindex="0" onclick="apriDettaglioWidget('variazione', event)">Tutti i movimenti →</div></div>
                    </div>
                </div>
            </div>
        </div>`;
}

async function renderPaginaValoreCollezione() {
    _valRender();
    const [storico] = await Promise.all([storicoValoreUltimiGiorni(await authGetUserId(), 400), _movimentiLeggi()]);
    _valStorico = storico.error ? _valStorico || null : storico.data;
    _valRender();
}

const _ETICHETTE_TIPO_MOVIMENTO = {
    aggiunta:            { label: 'Aggiunte alla collezione',   icona: 'fa-plus',            gruppo: 'aggiunte' },
    rimozione:           { label: 'Rimozioni',                  icona: 'fa-minus',           gruppo: 'rimozioni' },
    vendita_scambio:     { label: 'Scambi conclusi',            icona: 'fa-right-left',      gruppo: 'scambi' },
    prezzo_automatico:   { label: 'Oscillazione di mercato',    icona: 'fa-chart-line',      gruppo: 'mercato' },
    prezzo_manuale:      { label: 'Modifiche a mano',           icona: 'fa-pen',             gruppo: 'manuali' },
    variazione_quantita: { label: 'Modifiche a mano',           icona: 'fa-layer-group',     gruppo: 'manuali' },
    correzione:          { label: 'Modifiche a mano',           icona: 'fa-wrench',          gruppo: 'manuali' },
};
const _GRUPPI_MOVIMENTO = [
    { id: 'mercato',   label: 'Oscillazione di mercato', chip: 'Mercato',          icona: 'fa-chart-line' },
    { id: 'aggiunte',  label: 'Aggiunte alla collezione', chip: 'Aggiunte',        icona: 'fa-plus' },
    { id: 'rimozioni', label: 'Rimozioni',               chip: 'Rimozioni',        icona: 'fa-minus' },
    { id: 'scambi',    label: 'Scambi conclusi',         chip: 'Scambi',           icona: 'fa-right-left' },
    { id: 'manuali',   label: 'Modifiche a mano',        chip: 'Modifiche a mano', icona: 'fa-pen' },
];
let _varPeriodo = '7';
let _varFiltro = 'tutti';
let _varSelId = null;

function _varGruppoDi(m) { return (_ETICHETTE_TIPO_MOVIMENTO[m.tipo_evento] || {}).gruppo || 'manuali'; }

// Per ogni gruppo: quanti movimenti e quanto valore.
function _varSomme(eventi) {
    const somme = Object.fromEntries(_GRUPPI_MOVIMENTO.map(g => [g.id, { somma: 0, n: 0 }]));
    eventi.forEach(m => { const s = somme[_varGruppoDi(m)]; s.n++; s.somma += Number(m.valore_delta); });
    return somme;
}

// A ogni movimento si attaccano la sua carta (o sealed) di oggi, se c'è ancora, e le copie che c'erano in quel momento:
// quelle di oggi, tornando indietro un movimento alla volta.
function _varAbbina() {
    const perId = new Map([...carteReali.filter(c => c.tabella === 'carte'), ...prodottiSealedReali].map(x => [x.id, x])), copie = new Map();
    _movimenti.forEach(m => {
        m.oggetto = perId.get(m.oggetto_id) || null;
        m.copie = copie.get(m.oggetto_id) ?? (m.oggetto ? m.oggetto.qty : 0);
        copie.set(m.oggetto_id, m.copie - m.quantita_delta);
    });
}

function _varPeriodoDati() {
    let inizio = null;
    if (_varPeriodo !== 'tutto') {
        inizio = new Date(); inizio.setHours(0, 0, 0, 0);
        inizio.setDate(inizio.getDate() - Number(_varPeriodo));
    }
    const eventi = _movimentiNelValore(_movimenti).filter(m => !inizio || new Date(m.avvenuto_il) >= inizio);
    if (!inizio) { inizio = new Date(_movimenti.at(-1).avvenuto_il); inizio.setHours(0, 0, 0, 0); }
    return { eventi, inizio };
}

// Il prezzo di prima di un cambio di prezzo, dalle copie di allora. null se non si può sapere.
function _varPrezzoPrima(m) {
    if (!/^prezzo_/.test(m.tipo_evento) || !Number(m.valore_delta) || m.copie < 1) return null;
    return Number(m.prezzo_unitario) - Number(m.valore_delta) / m.copie;
}

function _varOra(iso) { return new Date(iso).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }); }
function _varGiornoEtichetta(iso) {
    const d = new Date(iso); const oggi = new Date();
    const k = (x) => x.getFullYear() * 10000 + x.getMonth() * 100 + x.getDate();
    const ieri = new Date(); ieri.setDate(oggi.getDate() - 1);
    if (k(d) === k(oggi)) return 'Oggi';
    if (k(d) === k(ieri)) return 'Ieri';
    return d.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'short' }).replace('.', '');
}
function _varSegno(v) { return v > 0 ? 'bx-su' : (v < 0 ? 'bx-giu' : ''); }

function _varMeta(m) {
    const q = m.quantita_delta != null ? Math.abs(Number(m.quantita_delta)) : null;
    const pz = m.prezzo_unitario != null ? formattaEuro(m.prezzo_unitario) : null;
    const ora = _varOra(m.avvenuto_il);
    switch (m.tipo_evento) {
        case 'prezzo_automatico':
        case 'prezzo_manuale': {
            const prima = _varPrezzoPrima(m);
            const base = m.tipo_evento === 'prezzo_automatico' ? 'Mercato' : 'Prezzo a mano';
            if (prima !== null) return `${base} · ${formattaEuro(prima)} → ${formattaEuro(m.prezzo_unitario)}${m.copie > 1 ? ` ×${m.copie}` : ''} · ${ora}`;
            return `${base}${pz ? ' · ' + pz : ''} · ${ora}`;
        }
        case 'aggiunta': return `Aggiunta${q ? ` · ×${q}` : ''}${pz ? ' a ' + pz : ''} · ${ora}`;
        case 'rimozione': return `Rimossa${q ? ` · ×${q}` : ''}${pz ? ' a ' + pz : ''}${m.oggetto ? '' : ' · non più in collezione'} · ${ora}`;
        case 'vendita_scambio': return `Scambio concluso${q ? ` · ×${q}` : ''}${pz ? ' a ' + pz : ''} · ${ora}`;
        case 'variazione_quantita': return `Quantità ${Number(m.quantita_delta) > 0 ? '+' : ''}${m.quantita_delta != null ? m.quantita_delta : ''} · ${ora}`;
        default: return `${(_ETICHETTE_TIPO_MOVIMENTO[m.tipo_evento] || {}).label || m.tipo_evento} · ${ora}`;
    }
}

function _varMiniatura(m, grande) {
    const info = _ETICHETTE_TIPO_MOVIMENTO[m.tipo_evento] || { icona: 'fa-circle-question' };
    const o = m.oggetto, carta = o && m.oggetto_tipo === 'carta', dim = grande ? 'var-mini-grande' : '';
    const src = o && o.immagine ? _urlImmagineVisualizzabile(o.immagine, grande ? 240 : 96) : '';
    if (!src) return `<span class="var-ico${o ? '' : ' var-ico-rimossa'} ${dim}" title="${o ? '' : 'Non più in collezione'}"><i class="fa-solid ${o && !carta ? 'fa-box' : info.icona}"></i></span>`;
    const img = `<img class="var-img ${dim}" src="${src}" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'var-ico',innerHTML:'<i class=&quot;fa-solid fa-image&quot;></i>'}))">`;
    return !carta ? img
        : `<span class="bx-lente" role="button" tabindex="0" aria-label="Apri la carta" onclick="event.stopPropagation(); apriFlipCardHome('${escapeJsAttr(o.id)}')" title="Apri la carta">${img}</span>`;
}

function _varImpostaPeriodo(p) { _varPeriodo = p; _varSelId = null; _varRender(); }
function _varImpostaFiltro(f) { _varFiltro = f; _varSelId = null; _varRender(); }
function _varSeleziona(id) {
    _varSelId = id;
    document.querySelectorAll('#variazione .var-riga').forEach(r => r.classList.toggle('sel', r.dataset.mid === String(id)));
    const det = document.getElementById('varDettaglio');
    const m = _movimenti.find(x => String(x.id) === String(id));
    if (m) det.innerHTML = _varDettaglioHtml(m);
}

function _varDettaglioHtml(m) {
    const info = _ETICHETTE_TIPO_MOVIMENTO[m.tipo_evento] || { label: m.tipo_evento, icona: 'fa-circle-question' };
    const o = m.oggetto, carta = m.oggetto_tipo === 'carta' ? o : null;
    const prima = _varPrezzoPrima(m), dopo = Number(m.prezzo_unitario);
    const delta = m.valore_delta != null ? Number(m.valore_delta) : null;
    const sub = o ? [o.code, o.location, `×${o.qty}`].filter(Boolean).join(' · ') : 'Non più in collezione';
    let prezzi = '';
    if (prima !== null) {
        const perc = prima > 0 ? (dopo - prima) / prima * 100 : null;
        prezzi = `<div class="var-det-prezzi"><s>${formattaEuro(prima)}</s><i class="fa-solid fa-arrow-right"></i><b>${formattaEuro(dopo)}</b></div>
            <div class="var-det-delta ${_varSegno(delta)}">${formattaEuroVariazione(delta)}${perc !== null ? ` · ${perc > 0 ? '+' : '−'}${Math.abs(perc).toFixed(1).replace('.', ',')}%` : ''}</div>`;
    } else {
        prezzi = `<div class="var-det-delta var-det-delta-solo ${_varSegno(delta)}">${delta != null ? formattaEuroVariazione(delta) : '—'}</div>`;
    }
    const righe = [];
    if (m.fonte === 'estensione') righe.push(`<div class="var-det-info"><i class="fa-solid fa-puzzle-piece"></i><div><b>Prezzo aggiornato dall'estensione</b><span>${_varGiornoEtichetta(m.avvenuto_il).toLowerCase()} alle ${_varOra(m.avvenuto_il)}</span></div></div>`);
    if (carta) {
        const tot = valoreCarteESealed(), valoreRiga = carta.price * carta.qty;
        if (valoreRiga) righe.push(`<div class="var-det-info"><i class="fa-solid fa-chart-simple"></i><div><b>Pesa il ${Math.round(valoreRiga / tot * 100)}% della collezione</b><span>valore attuale di questa carta: ${formattaEuro(valoreRiga)}</span></div></div>`);
    }
    const bottoni = carta ? `
        <div class="var-det-azioni">
            <button type="button" class="ric-btn ric-btn-pieno" onclick="apriFlipCardHome('${escapeJsAttr(carta.id)}')"><i class="fa-solid fa-expand"></i> Tutto schermo</button>
            <button type="button" class="ric-btn" onclick="apriModificaCarta('${escapeJsAttr(carta.id)}')"><i class="fa-solid fa-pen"></i> Modifica carta</button>
        </div>` : '';
    return `
        <div class="var-det-card">
            <div class="var-det-testa">
                ${_varMiniatura(m, true)}
                <div class="var-det-testo">
                    <div class="var-det-nome">${escapeHtml(m.nome_snapshot || '—')}</div>
                    <div class="pg-sotto">${escapeHtml(sub)}</div>
                    <span class="var-chip-tipo"><i class="fa-solid ${info.icona}"></i> ${info.label}</span>
                    ${prezzi}
                </div>
            </div>
            ${righe.join('')}
            ${bottoni}
        </div>`;
}

function _varRender() {
    const container = document.getElementById('variazioneContenuto');
    const testata = `
        <div class="page-header">
            <span class="page-title">Variazione valore</span>
            <span class="page-azione attiva" role="button" tabindex="0" onclick="apriDettaglioWidget('valore', event)">Vai a Valore</span>
        </div>`;
    if (!_movimenti || !_movimenti.length) {
        container.innerHTML = testata + (_movimenti === undefined ? '<div class="stato-vuoto"><i class="fa-solid fa-spinner fa-spin"></i><br>Carico i movimenti…</div>'
            : !_movimenti ? nonLetto('i movimenti', 'renderPaginaVariazioneValore()')
            : '<div class="stato-vuoto">Ancora nessun movimento registrato.<br>Aggiunte, scambi e variazioni di prezzo da qui in poi compariranno qui.</div>');
        return;
    }
    _varAbbina();
    const { eventi, inizio } = _varPeriodoDati();
    const somme = _varSomme(eventi), totale = Object.values(somme).reduce((t, s) => t + s.somma, 0);
    const oggi = valoreCarteESealed();
    const partenza = oggi - totale;

    const gr = _GRUPPI_MOVIMENTO.filter(g => somme[g.id].n > 0);
    const livelli = [partenza]; let cum = partenza;
    gr.forEach(g => { cum += somme[g.id].somma; livelli.push(cum); });
    livelli.push(oggi);
    const minL = Math.min(...livelli), maxL = Math.max(...livelli);
    const span = (maxL - minL) || Math.max(1, Math.abs(maxL) * 0.05);
    let base = minL - span * 0.6;
    base = base >= 100 ? Math.floor(base / 10) * 10 : Math.floor(base);
    const dom = (maxL - base) || 1;
    const pos = (a, b) => {
        const l = (Math.min(a, b) - base) / dom * 100, w = Math.max(1.5, Math.abs(b - a) / dom * 100);
        return `left:${l.toFixed(2)}%; width:${w.toFixed(2)}%;`;
    };
    cum = partenza;
    const righeGradini = gr.map(g => {
        const s = somme[g.id]; const da = cum; cum += s.somma;
        return `<div class="var-gradino">
            <div class="var-gradino-testa"><span><i class="fa-solid ${g.icona}"></i> ${g.label} <small>· ${s.n}</small></span><b class="${_varSegno(s.somma)}">${formattaEuroVariazione(s.somma)}</b></div>
            <div class="var-pista"><div class="var-barra ${s.somma >= 0 ? 'var-barra-su' : 'var-barra-giu'}" style="${pos(da, cum)}"></div></div></div>`;
    }).join('');
    const etichettaInizio = _varPeriodo === 'tutto' ? 'Valore prima dei movimenti' : `Valore il ${_valDataBreve(inizio)}`;

    const conteggio = { tutti: eventi.length };
    _GRUPPI_MOVIMENTO.forEach(g => { conteggio[g.id] = somme[g.id].n; });
    const filtriDisponibili = _GRUPPI_MOVIMENTO.filter(g => ['mercato', 'aggiunte', 'scambi', 'manuali'].includes(g.id) || somme[g.id].n > 0);
    if (_varFiltro !== 'tutti' && !filtriDisponibili.some(g => g.id === _varFiltro)) _varFiltro = 'tutti';
    const chips = [{ id: 'tutti', chip: 'Tutti' }, ...filtriDisponibili].map(g =>
        `<button type="button" class="ric-filtro ${_varFiltro === g.id ? 'attivo' : ''}" onclick="_varImpostaFiltro('${g.id}')">${g.chip} &middot; ${conteggio[g.id]}</button>`).join('');
    const lista = eventi.filter(m => _varFiltro === 'tutti' || _varGruppoDi(m) === _varFiltro);
    if (lista.length && !lista.some(m => String(m.id) === String(_varSelId))) _varSelId = lista[0].id;
    let html = '', ultimoGiorno = '';
    lista.forEach(m => {
        const g = _varGiornoEtichetta(m.avvenuto_il);
        if (g !== ultimoGiorno) { html += `<div class="var-giorno">${g}</div>`; ultimoGiorno = g; }
        const d = m.valore_delta != null ? Number(m.valore_delta) : null;
        html += `<div class="var-riga ${String(m.id) === String(_varSelId) ? 'sel' : ''}" data-mid="${m.id}" role="link" tabindex="0" onclick="_varSeleziona('${m.id}')">
            ${_varMiniatura(m, false)}
            <div class="var-riga-testo"><div class="var-riga-nome">${escapeHtml(m.nome_snapshot || '—')}</div><div class="var-riga-meta">${_varMeta(m)}</div></div>
            <div class="var-riga-delta ${_varSegno(d)}">${d != null ? formattaEuroVariazione(d) : '—'}</div></div>`;
    });
    if (!lista.length) html = '<p class="match-vuoto" style="text-align:center; color:var(--text-muted); font-size:0.9rem; padding:1.5rem 0;">Nessun movimento in questo periodo.</p>';

    const selM = lista.find(m => String(m.id) === String(_varSelId));
    const periodoTxt = _varPeriodo === 'tutto' ? `dal ${_valDataBreve(inizio)}` : `in ${_varPeriodo} giorni`;
    const tab = (id, t) => `<button type="button" class="match-tabbtn ${_varPeriodo === id ? 'attivo' : ''}" onclick="_varImpostaPeriodo('${id}')">${t}</button>`;
    const troncato = _movimentiTroncati(_varPeriodo === 'tutto' ? null : inizio)
        ? `<div class="pg-sotto" style="margin-top:4px;">Sono contati solo gli ultimi ${_MOVIMENTI_LETTI} movimenti, dal ${_valDataBreve(_movimenti.at(-1).avvenuto_il)}.</div>` : '';

    container.innerHTML = `${testata}
        <div class="var-pagina">
            <div class="var-testa">
                <div>
                    <div class="var-grande ${_varSegno(totale)}">${formattaEuroVariazione(totale)}</div>
                    <div class="pg-sotto">${periodoTxt} &middot; da ${formattaEuro(partenza)} a ${formattaEuro(oggi)} &middot; ${numeroDi(eventi.length, 'movimento', 'movimenti')}</div>
                    ${troncato}
                </div>
                <div class="match-tabs var-periodi">${tab('7', '7 g')}${tab('30', '30 g')}${tab('tutto', 'Tutto')}</div>
            </div>
            <div class="var-layout">
                <div class="var-sinistra">
                    <div class="var-scheda">
                        <div class="var-titolo">Da dove arriva la differenza</div>
                        <div class="var-gradino var-gradino-estremo"><div class="var-gradino-testa"><b>${etichettaInizio}</b><b>${formattaEuro(partenza)}</b></div>
                            <div class="var-pista"><div class="var-barra var-barra-neutra" style="left:0; width:${Math.max(1.5, (partenza - base) / dom * 100).toFixed(2)}%;"></div></div></div>
                        ${righeGradini}
                        <div class="var-gradino var-gradino-estremo"><div class="var-gradino-testa"><b>Valore oggi</b><b>${formattaEuro(oggi)}</b></div>
                            <div class="var-pista"><div class="var-barra var-barra-oggi" style="left:0; width:${Math.max(1.5, (oggi - base) / dom * 100).toFixed(2)}%;"></div></div></div>
                        <div class="pg-sotto" style="margin-top:8px; font-size:0.74rem;">La barra parte da ${formattaEuroTondo(base)} per far vedere le differenze &middot; somma dei movimenti = variazione del valore</div>
                    </div>
                    <div class="var-scheda">
                        <div class="var-titolo">Movimenti &middot; ${eventi.length}</div>
                        <div class="ric-filtri var-filtri">${chips}</div>
                        <div class="var-elenco">${html}</div>
                    </div>
                </div>
                <div class="var-dettaglio" id="varDettaglio">${selM ? _varDettaglioHtml(selM) : ''}</div>
            </div>
        </div>`;
}

async function renderPaginaVariazioneValore() {
    _varPeriodo = '7'; _varFiltro = 'tutti'; _varSelId = null;
    _varRender();
    await _movimentiLeggi();
    _varRender();
}

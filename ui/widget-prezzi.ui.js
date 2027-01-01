// Le tessere dei prezzi nella home e la pagina Prezzi aggiornati. Il controllo prezzi è in ui/prices.ui.js.

function _cardeConAllertaPrezzo() {
    return carteReali.filter(c => c.tabella === 'wishlist' && c.prezzoObiettivo != null && c.price > 0 && c.price <= c.prezzoObiettivo);
}

CATALOGO_WIDGET.prezzi = {
        titolo: 'Controllo prezzi', icona: 'fa-chart-line',
        preview: () => {
            const lista = (typeof _elencoPrezziScaduti !== 'undefined' && _elencoPrezziScaduti) ? _elencoPrezziScaduti : [];
            const inCollezione = carteReali.filter(c => c.stato === 'collezione');
            const conPrezzo = inCollezione.filter(c => c.price != null).length;
            const valore = inCollezione.reduce((tot, c) => tot + (Number(c.price) || 0) * (Number(c.qty) || 1), 0);
            const dati = {
                scaduti: lista.length,
                totale: Math.max(conPrezzo, lista.length),
                valore,
                lista: lista.slice(0, 3).map(v => ({ nome: v.name || '—', quando: v.ultimoTesto || '' }))
            };
            if (lista.length === 0) return { righe: ['tutti aggiornati'], stato: 'ok', dati };
            return { righe: [`${lista.length} da aggiornare`, lista[0].name || ''], stato: 'allerta', azioni: lista.length, dati };
        },
};

CATALOGO_WIDGET.prezzi_recenti = {
        titolo: 'Prezzi aggiornati', icona: 'fa-clock-rotate-left',
        tagliaDefault: '6x5',
        preview: () => {
            const lista = _ultimiPrezziAggiornati(5).map(({ carta: c, letto }) => ({
                id: c.id,
                nome: c.name || '—',
                variante: c.variation || '',
                quando: new Date(letto).toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' }),
                immagine: c.immagine,
                rarita: c.rarita,
            }));
            if (!lista.length) return { righe: ['Nessun controllo ancora'], dati: { lista } };
            return { righe: lista.slice(0, 3).map(r => `${r.nome} · ${r.quando}`), badge: false, dati: { lista } };
        },
        tab: 'prezziagg',
};

let _pagPeriodo = 'oggi';
let _pagCache = {};                 // periodo → prezzo di allora di ogni carta cambiata; null = non si è potuto leggere
let _pagUltimoControllo;            // undefined = non letto, null = mai fatto

function _pagDaISO(periodo) {
    const d = new Date();
    if (periodo === 'oggi') d.setHours(0, 0, 0, 0);
    else d.setDate(d.getDate() - Number(periodo));
    return d.toISOString();
}

async function renderPaginaPrezziAggiornati() {
    const c = document.getElementById('prezziaggContenuto');
    if (!c) return;
    _pagPeriodo = 'oggi';
    _pagCache = {};
    _pagSelId = null;
    _pagInvariateAperte = false;
    c.innerHTML = '<p style="text-align:center; color:var(--text-muted); font-size:0.85rem; padding:1rem 0;">Caricamento…</p>';
    const { data, error } = await ordiniUltimoCompletato(await authGetUserId());
    if (error) console.error('[prezzi aggiornati] ultimo controllo:', error.message);
    else _pagUltimoControllo = data[0]?.completato_il || null;
    await _pagCarica();
}

async function _pagCarica() {
    const periodo = _pagPeriodo, cache = _pagCache;
    const inVista = () => _pagPeriodo === periodo && _pagCache === cache;   // intanto se ne può scegliere un altro
    if (!cache[periodo]) {
        const { data, error } = await variazioniPrezziDa(_pagDaISO(periodo));
        if (error) console.error('[prezzi aggiornati] variazioni:', error.message);
        cache[periodo] = error ? null : new Map(data.filter(r => r.tabella === 'carte').map(r => [String(r.oggetto_id), Number(r.prezzo_base)]));
    }
    if (inVista()) _pagDisegna();
}

function _pagImpostaPeriodo(p) {
    _pagPeriodo = p;
    _pagCarica();
}

function _pagQuando(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    const ora = d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
    const oggi = new Date();
    if (d.toDateString() === oggi.toDateString()) return `oggi alle ${ora}`;
    return d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }) + ` alle ${ora}`;
}

let _pagSelId = null;
let _pagInvariateAperte = false;

function _pagEPC() {
    const s = document.getElementById('prezziagg');
    return !!s && s.clientWidth >= 780;
}

function _pagTocca(id) {
    if (!_pagEPC()) { apriFlipCardHome(id); return; }
    _pagSelId = id;
    document.querySelectorAll('#prezziagg .pa-riga').forEach(r => r.classList.toggle('sel', r.dataset.id === String(id)));
    _pagDettaglio();
}

function _pagMostraInvariate() { _pagInvariateAperte = !_pagInvariateAperte; _pagDisegna(); }

function _pagLineaSvg(valori) {
    const W = 400, H = 150, pad = 6;
    let min = Math.min(...valori), max = Math.max(...valori);
    if (max === min) { max += 1; min -= 1; }
    const x = i => (i / (valori.length - 1)) * W;
    const y = v => pad + (1 - (v - min) / (max - min)) * (H - 2 * pad);
    const linea = 'M' + valori.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' L');
    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
        <path d="${linea} L${W},${H} L0,${H} Z" class="pa-g-area"/><path d="${linea}" class="pa-g-linea" vector-effect="non-scaling-stroke"/></svg>`;
}

async function _pagDettaglio() {
    const box = document.getElementById('pagDettaglio');
    if (!box) return;
    const r = carteReali.find(c => String(c.id) === String(_pagSelId));
    if (!r) {
        box.innerHTML = `<div class="pa-invito"><i class="fa-regular fa-hand-pointer"></i><b>Clicca una carta per vedere il suo prezzo nel tempo</b><span>Clicca la miniatura per aprire la carta intera</span></div>`;
        return;
    }
    const base = (_pagCache[_pagPeriodo] || new Map()).get(String(r.id));
    const delta = base != null ? (Number(r.price) || 0) - base : null;
    const src = r.immagine ? (_urlImmagineVisualizzabile(r.immagine, 240) || '') : '';
    const testa = `
        <div class="pa-det-testa">
            <span class="bx-lente pa-det-fig" role="button" tabindex="0" aria-label="Apri la carta" onclick="apriFlipCardHome('${escapeJsAttr(String(r.id))}')">${src ? `<img src="${src}" alt="">` : '<i class="fa-solid fa-image"></i>'}</span>
            <div class="pa-det-testo">
                <div class="pa-det-nome">${escapeHtml(r.name || '—')}</div>
                <div class="pa-det-sotto">${escapeHtml([r.code, r.location].filter(Boolean).join(' · '))}</div>
                <div class="pa-det-prezzi">${base != null ? `<span>${formattaEuro(base)}</span> → ` : ''}<b>${formattaEuro(r.price)}</b>${delta ? ` <b class="${delta > 0 ? 'pa-su' : 'pa-giu'}">${delta > 0 ? '▲ +' : '▼ −'}${formattaEuro(Math.abs(delta))}</b>` : ''}</div>
            </div>
        </div>`;
    box.innerHTML = `<div class="pa-det">${testa}<div class="pa-det-titolo"><b>Prezzo nel tempo</b><span>ultimi 30 giorni</span></div><div class="pa-det-grafico pa-det-carico">Carico lo storico…</div></div>`;
    const idRichiesto = r.id;
    const { data: righe, error } = await storicoPrezziGrafico(r.id, 'carte');
    if (String(_pagSelId) !== String(idRichiesto)) return;
    if (error) {
        console.error('[prezzi aggiornati] storico carta:', error.message);
        box.querySelector('.pa-det-grafico').outerHTML = nonLetto('lo storico', '_pagDettaglio()');
        return;
    }
    const da = Date.now() - 30 * 86400000;
    const ultimi = righe.filter(x => new Date(x.registrato_il).getTime() >= da);
    const serie = ultimi.length >= 2 ? ultimi : righe.slice(-30);
    const g = box.querySelector('.pa-det-grafico');
    if (!g) return;
    if (serie.length < 2) {
        g.classList.add('pa-det-carico');
        g.textContent = 'Non ci sono ancora abbastanza controlli per un grafico: lo storico cresce a ogni controllo prezzi.';
        return;
    }
    const valori = serie.map(x => Number(x.prezzo) || 0);
    const giorno = iso => new Date(iso).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }).replace('.', '');
    g.classList.remove('pa-det-carico');
    g.innerHTML = _pagLineaSvg(valori);
    g.insertAdjacentHTML('afterend', `
        <div class="pa-det-assex"><span>${giorno(serie[0].registrato_il)} · ${formattaEuro(valori[0])}</span><span>oggi · ${formattaEuro(valori[valori.length - 1])}</span></div>
        <div class="pa-det-righe">
            <span>Controlli</span><b>${righe.length}</b>
            <span>Minimo / massimo</span><b>${formattaEuro(Math.min(...valori))} / ${formattaEuro(Math.max(...valori))}</b>
        </div>
        <div class="pa-det-nota">Clicca la carta per vederla a tutto schermo</div>`);
}

function _pagDisegna() {
    const c = document.getElementById('prezziaggContenuto');
    if (!c) return;
    const letti = _pagCache[_pagPeriodo], mappa = letti || new Map();
    const eur = (v) => formattaEuro(v);
    const inizio = new Date(_pagDaISO(_pagPeriodo));
    const collezione = carteReali.filter(r => r.stato === 'collezione' && r.tabella === 'carte');
    const righe = [];
    collezione.forEach(r => {
        const base = mappa.get(String(r.id));
        if (base == null) return;
        const delta = (Number(r.price) || 0) - base;
        if (Math.abs(delta) < 0.005) return;
        righe.push({ r, delta, base });
    });
    const cambiate = new Set(righe.map(x => String(x.r.id)));
    const controllate = collezione.filter(r => r.ultimoControllo && new Date(r.ultimoControllo) >= inizio);
    const invariate = controllate.filter(r => !cambiate.has(String(r.id)));
    const nControllate = Math.max(controllate.length, righe.length);
    const effetto = righe.reduce((t, x) => t + x.delta * (Number(x.r.qty) || 1), 0);
    const salite = righe.filter(x => x.delta > 0).sort((a, b) => b.delta - a.delta);
    const scese = righe.filter(x => x.delta < 0).sort((a, b) => a.delta - b.delta);
    if (_pagSelId && !carteReali.some(r => String(r.id) === String(_pagSelId))) _pagSelId = null;

    const riga = ({ r, delta, base }) => {
        const src = r.immagine ? (_urlImmagineVisualizzabile(r.immagine, 120) || '') : '';
        const qty = Number(r.qty) || 1;
        const sotto = [r.code, r.lang, r.cond, qty > 1 ? `×${qty}` : null].filter(Boolean).join(' · ');
        const sottoPc = [r.location, qty > 1 ? `x${qty}` : null].filter(Boolean).join(' · ');
        const su = delta > 0;
        const perc = base ? delta / base * 100 : null;
        const percTxt = perc != null && isFinite(perc) ? `${su ? '+' : '−'}${Math.abs(perc).toFixed(1).replace('.', ',')}%` : '';
        const segno = su ? '+' : '−';
        return `
            <div class="pa-riga${String(r.id) === String(_pagSelId) ? ' sel' : ''}" data-id="${escapeHtml(String(r.id))}" role="link" tabindex="0" onclick="_pagTocca('${escapeJsAttr(String(r.id))}')">
                <div class="pa-fig"${_pagEPC() ? ' role="button" tabindex="0" aria-label="Apri la carta"' : ''} onclick="if (_pagEPC()) { event.stopPropagation(); apriFlipCardHome('${escapeJsAttr(String(r.id))}'); }">${src ? `<img src="${src}" alt="" loading="lazy" onerror="this.remove();">` : '<i class="fa-solid fa-image"></i>'}</div>
                <div class="pa-testo"><b>${escapeHtml(r.name || '—')}</b><span class="pa-solo-tel">${escapeHtml(sotto)}</span><span class="pa-solo-pc">${escapeHtml(sottoPc)}</span></div>
                ${r.location ? `<span class="pa-loc pa-solo-tel">${escapeHtml(r.location)}</span>` : ''}
                <div class="pa-prima pa-solo-pc"><span>${eur(base).replace(' €', '')}</span> → <b>${eur(Number(r.price) || 0)}</b></div>
                <div class="pa-destra">
                    <b class="pa-solo-tel">${eur(Number(r.price) || 0)}</b><span class="pa-solo-tel ${su ? 'pa-su' : 'pa-giu'}">${su ? '▲ +' : '▼ −'}${eur(Math.abs(delta)).replace(' €', '')}</span>
                    <b class="pa-solo-pc ${su ? 'pa-su' : 'pa-giu'}">${segno}${eur(Math.abs(delta))}</b>
                    <span class="pa-solo-pc ${su ? 'pa-su' : 'pa-giu'}">${percTxt}${qty > 1 ? ` · x${qty} = ${segno}${eur(Math.abs(delta * qty)).replace(' €', '')}` : ''}</span>
                </div>
            </div>`;
    };
    const rigaInvariata = r => {
        const src = r.immagine ? (_urlImmagineVisualizzabile(r.immagine, 120) || '') : '';
        return `<div class="pa-riga pa-riga-inv${String(r.id) === String(_pagSelId) ? ' sel' : ''}" data-id="${escapeHtml(String(r.id))}" role="button" tabindex="0" onclick="_pagTocca('${escapeJsAttr(String(r.id))}')">
            <div class="pa-fig">${src ? `<img src="${src}" alt="" loading="lazy" onerror="this.remove();">` : '<i class="fa-solid fa-image"></i>'}</div>
            <div class="pa-testo"><b>${escapeHtml(r.name || '—')}</b><span>${escapeHtml(r.location || '')}</span></div>
            <div class="pa-destra"><b>${eur(Number(r.price) || 0)}</b><span>invariata</span></div></div>`;
    };
    const blocco = (cls, titolo, elenco, extra) => `
        <div class="pa-blocco ${cls}">
            <div class="pa-gruppo"><span>${titolo}</span><small class="pa-solo-pc">prima → ora</small></div>
            ${elenco.length ? elenco.map(riga).join('') : '<div class="pa-nessuna">Nessuna carta.</div>'}
            ${extra || ''}
        </div>`;
    const invHtml = invariate.length ? `
        <div class="pa-invariate"><span>${invariate.length} invariat${invariate.length === 1 ? 'a' : 'e'}</span>
            <button type="button" onclick="_pagMostraInvariate()">${_pagInvariateAperte ? 'Nascondi ↑' : 'Mostra ↓'}</button></div>
        ${_pagInvariateAperte ? invariate.map(rigaInvariata).join('') : ''}` : '';
    const tab = (p, e) => `<span class="pa-tab${_pagPeriodo === p ? ' attivo' : ''}" role="button" tabindex="0" aria-pressed="${_pagPeriodo === p}" onclick="_pagImpostaPeriodo('${p}')">${e}</span>`;
    const quando = _pagUltimoControllo ? _pagQuando(_pagUltimoControllo) : '';

    c.innerHTML = `
        <div class="pa-pagina">
            <div class="pa-testa">
                <div class="pa-testa-sx">
                    <span class="page-title">Prezzi aggiornati</span>
                    <span class="pa-quando pa-solo-pc">${[quando ? `ultimo controllo ${quando}` : _pagUltimoControllo === null ? 'nessun controllo completato ancora' : '', nControllate ? numeroDi(nControllate, 'carta', 'carte') : ''].filter(Boolean).join(' · ')}</span>
                </div>
                ${quando ? `<span class="pa-quando pa-solo-tel">${quando}</span>` : ''}
                <div class="pa-tabs pa-solo-pc">${tab('oggi', 'Oggi')}${tab('7', '7 giorni')}${tab('30', '30 giorni')}</div>
                <button type="button" class="pa-btn pa-solo-pc" onclick="apriDettaglioWidget('prezzi', event)">Vai a Prezzi</button>
            </div>
            ${letti ? `<div class="pa-stat">
                <div><b>${nControllate}</b><span>controllate</span></div>
                <div><b class="pa-su">${salite.length}</b><span>salite</span></div>
                <div><b class="pa-giu">${scese.length}</b><span>scese</span></div>
                <div class="pa-solo-pc-blocco"><b>${invariate.length}</b><span>invariate</span></div>
                <div class="pa-solo-pc-blocco"><b class="${effetto > 0 ? 'pa-su' : (effetto < 0 ? 'pa-giu' : '')}">${effetto ? formattaEuroVariazione(effetto) : eur(0)}</b><span>effetto sul valore</span></div>
            </div>` : ''}
            <div class="pa-tabs pa-solo-tel">${tab('oggi', 'Oggi')}${tab('7', '7 giorni')}${tab('30', '30 giorni')}</div>
            ${!letti ? nonLetto('le variazioni', '_pagCarica()') : righe.length === 0 && !invariate.length
                ? '<div class="stato-vuoto"><i class="fa-solid fa-clock-rotate-left"></i><br>Nessun prezzo è cambiato in questo periodo.</div>'
                : `<div class="pa-layout">
                    <div class="pa-colonne">
                        ${blocco('pa-blocco-su', '<i class="pa-solo-pc">▲ </i>Salite', salite)}
                        ${blocco('pa-blocco-giu', '<i class="pa-solo-pc">▼ </i>Scese', scese, invHtml)}
                    </div>
                    <div class="pa-dettaglio" id="pagDettaglio"></div>
                </div>`}
        </div>`;
    _pagDettaglio();
}

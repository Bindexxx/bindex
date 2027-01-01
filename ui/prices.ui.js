// Pagina Controllo prezzi: che cosa controllare, gli ordini per l'estensione e com'è andato ognuno.
// In fondo, la finestra col grafico del prezzo di una carta.

// Parte un ordine per ogni riquadro spuntato. uguali = come si dicono i prezzi che non sono cambiati.
const CONTROLLI_PREZZI = {
    controlla_prezzi: { nome: 'Collezione', casella: 'pzCollezione', uguali: 'invariate' },
    controlla_prezzi_wishlist: { nome: 'Wishlist', casella: 'pzWishlist', uguali: 'invariate' },
    controlla_prezzi_sealed: { nome: 'Sealed', casella: 'pzSealed', uguali: 'invariati' },
};

const _pzScelte = { pzLocation: new Set(), pzScaffali: new Set() };     // nessuna scelta = tutte
let _pzUltimo;                  // l'ultimo controllo finito: undefined = non letto, null = mai fatto
let _pzAlLavoro = null;         // c'è un dispositivo che sta controllando? null = non ancora letto
let _pzControlli = null;        // gli ordini degli ultimi 7 giorni, null = non letti
let _pzGiro = 0;                // cambia a ogni lettura degli ordini: una risposta in ritardo non si mostra
let _pzTimer = null;

const _pzCarteColl = () => carteReali.filter(c => c.tabella === 'carte' && c.stato === 'collezione');
const _pzWishlist = () => carteReali.filter(c => c.tabella === 'wishlist');

async function apriPaginaPrezzi() {
    document.getElementById('pzEsito').textContent = '';
    prezziAggiorna();
    _pzLeggiRiepilogo();
    _pzLeggiControlli();
    await _scaffaliLeggi();
    prezziAggiorna();
}

// Si rifà quando cambiano le carte, i sealed o gli scaffali.
function prezziAggiorna() {
    if (!paginaAperta('prezzi')) return;
    const carte = _pzCarteColl(), perLocation = new Map();
    carte.forEach(c => { if (c.location) perLocation.set(c.location, (perLocation.get(c.location) || 0) + 1); });
    const scrivi = (id, testo) => { document.getElementById(id).textContent = testo; };
    scrivi('pzContaColl', `${numeroDi(carte.length, 'carta', 'carte')} · ${perLocation.size} location`);
    scrivi('pzContaWish', numeroDi(_pzWishlist().length, 'carta', 'carte'));
    scrivi('pzContaSealed', numeroDi(prodottiSealedReali.length, 'prodotto', 'prodotti')
        + (_scaffaliElenco.length ? ` · ${numeroDi(_scaffaliElenco.length, 'scaffale', 'scaffali')}` : ''));

    _pzDisegnaPastiglie('pzLocation', 'Tutte', [...perLocation].sort((a, b) => a[0].localeCompare(b[0], 'it')).map(([nome, n]) => [nome, `${nome} · ${n}`]));
    _pzDisegnaPastiglie('pzScaffali', 'Tutti', _scaffaliElenco.map(s => [s.id, `${_scaNomeScaffale(s)} · ${_scaProdottiDi(s).length}`]));

    scrivi('pzDiChiTesto', prefAmbitoPrezziGet() === 'gruppo' ? 'tutto il gruppo' : 'solo le tue carte');
    document.getElementById('pzSoglia').value = prefSogliaPrezziGet() || '';
    _pzDisegnaAvvio();
    _pzDisegnaRiepilogo();
}

// ── Che cosa controllare ──

// voci = [valore, testo]. Una scelta che non c'è più (location rinominata, scaffale eliminato) si dimentica.
function _pzDisegnaPastiglie(id, tutte, voci) {
    const scelte = _pzScelte[id];
    scelte.forEach(v => { if (!voci.some(([valore]) => valore === v)) scelte.delete(v); });
    document.getElementById(id).innerHTML = [['', tutte], ...voci].map(([valore, testo]) =>
        `<button type="button" class="pz-chip" data-valore="${escapeHtml(valore)}" onclick="_pzScegli('${id}', this.dataset.valore)">${escapeHtml(testo)}</button>`).join('');
    _pzSegnaPastiglie(id);
}

function _pzSegnaPastiglie(id) {
    const scelte = _pzScelte[id];
    for (const p of document.getElementById(id).children) {
        const si = p.dataset.valore ? scelte.has(p.dataset.valore) : !scelte.size;
        p.classList.toggle('attivo', si);
        p.setAttribute('aria-pressed', si);
    }
}

function _pzScegli(id, valore) {
    const scelte = _pzScelte[id];
    if (!valore) scelte.clear();
    else if (!scelte.delete(valore)) scelte.add(valore);
    _pzSegnaPastiglie(id);
    _pzDisegnaAvvio();
}

// Gli ordini che partirebbero adesso: un riquadro spuntato che non ha niente da controllare non ne fa partire. Con «tutto il
// gruppo» ci sono anche le carte degli altri; se si sceglie una location o uno scaffale solo le proprie (regola del DB).
function _pzDaFare() {
    const gruppo = prefAmbitoPrezziGet() === 'gruppo', soglia = prefSogliaPrezziGet();
    const locations = [..._pzScelte.pzLocation], scaffali = [..._pzScelte.pzScaffali];
    const sugliScaffali = new Set(_scaffaliRighe.filter(r => scaffali.includes(r.scaffale_id)).map(r => r.prodotto_id));
    return [
        { tipo: 'controlla_prezzi', quanti: _pzCarteColl().filter(c => !locations.length || locations.includes(c.location)).length,
          diTutti: gruppo && !locations.length, parametri: { locations, aiutaGruppo: gruppo } },
        { tipo: 'controlla_prezzi_wishlist', quanti: _pzWishlist().length, parametri: {} },
        { tipo: 'controlla_prezzi_sealed', quanti: prodottiSealedReali.filter(p => !scaffali.length || sugliScaffali.has(p.id)).length,
          diTutti: gruppo && !scaffali.length, parametri: { scaffali, aiutaGruppo: gruppo } },
    ].filter(x => document.getElementById(CONTROLLI_PREZZI[x.tipo].casella).checked && (x.quanti || x.diTutti))
        .map(x => (soglia ? { ...x, parametri: { ...x.parametri, sogliaVariazione: soglia } } : x));
}

function _pzDisegnaAvvio() {
    const caselle = [...document.querySelectorAll('#prezzi .pz-opz input')];
    caselle.forEach(c => c.closest('.pz-opz').classList.toggle('attivo', c.checked));
    document.getElementById('pzBloccoColl').hidden = !document.getElementById('pzCollezione').checked;
    document.getElementById('pzBloccoSealed').hidden = !document.getElementById('pzSealed').checked;

    const ordini = _pzDaFare(), totale = ordini.reduce((t, x) => t + x.quanti, 0);
    const sealed = ordini.filter(x => x.tipo === 'controlla_prezzi_sealed').length;
    document.getElementById('pzAvvia').disabled = !ordini.length || eInCorso('controllo prezzi');
    document.getElementById('pzAvviaTesto').textContent = !caselle.some(c => c.checked) ? 'Scegli cosa controllare'
        : !ordini.length ? 'Niente da controllare'
        : ordini.some(x => x.diTutti) ? 'Controlla i prezzi del gruppo'
        : 'Controlla ' + (!sealed ? numeroDi(totale, 'carta', 'carte') : sealed === ordini.length ? numeroDi(totale, 'prodotto', 'prodotti') : `${totale} oggetti`);
}

// ── Gli ordini: si creano, si riprovano e si annullano uno alla volta. ──

async function prezziAvviaSelezionati() {
    const userId = await authGetUserId();
    if (!userId) { await assicuraLoginSupabase(); return; }
    await unoPerVolta('controllo prezzi', async () => {
        const ordini = _pzDaFare();
        _pzDisegnaAvvio();
        const falliti = await _pzCrea(userId, ordini), partiti = ordini.length - falliti.length;
        document.getElementById('pzEsito').textContent = falliti.length
            ? `❌ Controllo non avviato (${falliti.map(x => CONTROLLI_PREZZI[x.tipo].nome).join(', ')}): ${motivoErrore(falliti[0].error)}.`
            : partiti === 1 ? 'Controllo avviato.' : `${partiti} controlli avviati insieme.`;
    });
    _pzDisegnaAvvio();
}

// Crea gli ordini e rilegge l'elenco. Restituisce quelli che non sono riusciti, col loro errore.
async function _pzCrea(userId, ordini) {
    const esiti = await Promise.all(ordini.map(async x => ({ tipo: x.tipo, error: (await ordiniCreaControllo(userId, x.tipo, x.parametri)).error })));
    const falliti = esiti.filter(x => x.error);
    falliti.forEach(x => console.error(`[controllo prezzi] ${x.tipo}:`, x.error.message));
    if (falliti.length < ordini.length) {
        missioniEstensioneFunzioneUsataRegistra(userId).then(({ error }) => { if (error) console.error('[missioni] uso estensione:', error.message); });
    }
    await _pzLeggiControlli();
    return falliti;
}

const _pzAperto = (o) => o.stato === 'pending' || o.stato === 'in_corso';

// Finché un controllo è aperto l'elenco si rilegge da solo, più spesso appena creato. Con la pagina chiusa o nascosta no.
async function _pzLeggiControlli() {
    clearTimeout(_pzTimer);
    const giro = ++_pzGiro;
    const { data, error } = await ordiniControlliRecentiUtente(await authGetUserId(), 7);
    if (giro !== _pzGiro) return;
    if (error) console.error('[controllo prezzi] elenco:', error.message);
    else {
        const erano = new Set((_pzControlli || []).filter(_pzAperto).map(o => o.id));
        _pzControlli = data || [];
        if (_pzControlli.some(o => erano.has(o.id) && !_pzAperto(o))) _pzLeggiRiepilogo();
    }
    _pzDisegnaControlli();
    const aperti = (_pzControlli || []).filter(_pzAperto);
    if (aperti.length) _pzTimer = setTimeout(_pzSegui, !error && aperti.some(o => o.stato === 'pending' && !_pzFermo(o)) ? 3000 : 15000);
}
function _pzSegui() {
    if (paginaAperta('prezzi') && !document.hidden) _pzLeggiControlli();
}
document.addEventListener('visibilitychange', _pzSegui);

// In attesa da più di 10 minuti, senza che nessuno l'abbia cominciato.
const _pzFermo = (o) => !o.iniziato_il && Date.now() - Date.parse(o.creato_il) > 10 * 60000;

// Com'è andato un controllo. Quello che nel risultato non è un numero vale 0.
function _pzComeVa(o) {
    const r = o.risultato, n = (campo) => Number(r[campo]) || 0;
    if (o.stato === 'in_corso') return 'in corso · un dispositivo sta leggendo Cardmarket';
    if (o.stato === 'annullato') return 'annullato';
    if (o.stato === 'errore') return escapeHtml(o.errore_msg || 'non riuscito');
    if (o.stato === 'completato') {
        if (!r) return 'completato';
        return r.totale === 0 ? 'niente da controllare'
            : `<span class="pz-su">▲ ${n('salite')}</span> · <span class="pz-giu">▼ ${n('scese')}</span> · ${n('invariate')} ${CONTROLLI_PREZZI[o.tipo].uguali}`;
    }
    if (o.iniziato_il) return 'in pausa · riprende da dove era arrivato';
    return _pzFermo(o) ? 'ancora in attesa: serve un PC del gruppo con l’estensione aperta' : 'in attesa che un dispositivo lo prenda';
}

const _PZ_ICONE = { completato: ['ok', 'fa-check'], errore: ['ko', 'fa-xmark'], annullato: ['ko', 'fa-ban'], in_corso: ['att', 'fa-spinner'] };

function _pzDisegnaControlli() {
    const pulsante = (o, testo, azione) => `<button type="button" class="pz-riprova" onclick="${azione}('${escapeJsAttr(o.id)}')">${testo}</button>`;
    document.getElementById('pzControlli').innerHTML = !_pzControlli ? nonLetto('i controlli', '_pzLeggiControlli()')
        : _pzControlli.map(o => {
            const [classe, icona] = _PZ_ICONE[o.stato] || ['att', 'fa-hourglass-half'];
            return `<div class="pz-controllo"><span class="pz-controllo-ico ${classe}"><i class="fa-solid ${icona}"></i></span>
                <div class="pz-controllo-info"><b>${CONTROLLI_PREZZI[o.tipo].nome}</b><span>${_pzComeVa(o)}</span></div>
                ${_pzAperto(o) ? pulsante(o, 'Annulla', 'prezziAnnullaControllo')
                    : o.stato === 'completato' ? `<span class="pz-quando">${_pzQuandoBreve(o.completato_il)}</span>`
                    : pulsante(o, 'Riprova', 'prezziRiprovaControllo')}</div>`;
        }).join('') || '<p class="pz-nota">Nessun controllo negli ultimi 7 giorni.</p>';
}

function _pzQuandoBreve(iso) {
    const d = new Date(iso);
    const oggi = new Date(); const ieri = new Date(); ieri.setDate(oggi.getDate() - 1);
    const ora = d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
    if (Date.now() - d.getTime() < 15 * 60000) return 'ora';
    if (d.toDateString() === oggi.toDateString()) return ora;
    if (d.toDateString() === ieri.toDateString()) return `ieri ${ora}`;
    return d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }).replace('.', '') + ` ${ora}`;
}

async function prezziAnnullaControllo(ordineId) {
    const o = _pzControlli.find(x => x.id === ordineId);
    const testo = o.stato === 'in_corso'
        ? 'Un dispositivo lo sta già eseguendo: si ferma il prima possibile.'
        : 'Nessun dispositivo lo eseguirà.';
    if (!(await chiediConferma({ titolo: 'Annullare il controllo?', testo, conferma: 'Annulla controllo', annulla: 'Indietro', pericolo: true }))) return;
    const { error } = await ordiniAnnulla(o.id);
    document.getElementById('pzEsito').textContent = !error ? 'Controllo annullato.'
        : /ORDINE_NON_ANNULLABILE/.test(error.message) ? 'Questo controllo è già chiuso: niente da annullare.'
        : `❌ Controllo non annullato: ${motivoErrore(error)}.`;
    _pzLeggiControlli();
}

// Lo stesso controllo, con le stesse scelte. Le location sono salvate a parte, perché le legge solo chi lo ha chiesto.
async function prezziRiprovaControllo(ordineId) {
    await unoPerVolta('controllo prezzi', async () => {
        const o = _pzControlli.find(x => x.id === ordineId), userId = await authGetUserId();
        const { data, error } = o.tipo === 'controlla_prezzi' ? await ordiniLocationPrivateLeggi(o.id) : {};
        const errore = error || (await _pzCrea(userId, [{ tipo: o.tipo, parametri: { ...o.parametri, locations: data?.locations } }]))[0]?.error;
        document.getElementById('pzEsito').textContent = errore ? `❌ Non sono riuscito a riprovare: ${motivoErrore(errore)}.` : 'Controllo rimesso in coda.';
    });
}

// ── I riquadri in alto ──

async function _pzLeggiRiepilogo() {
    const [{ data, error }, dispositivi] = await Promise.all([ordiniUltimoCompletato(await authGetUserId()), _dispositiviAlLavoro()]);
    if (error) console.error('[controllo prezzi] ultimo controllo:', error.message);
    else _pzUltimo = data[0] || null;
    if (dispositivi !== null) _pzAlLavoro = dispositivi > 0;
    _pzDisegnaRiepilogo();
}

function _pzDisegnaRiepilogo() {
    const r = _pzUltimo?.risultato, scadute = _aggiornaElencoPrezziScaduti().length;
    const ultimo = _pzUltimo ? _pzQuandoBreve(_pzUltimo.completato_il).replace(/^ieri /, 'ieri, ') : _pzUltimo === null ? 'mai' : '—';
    document.getElementById('pzStat').innerHTML = `
            <div class="pz-box"><span>Ultimo<em class="pz-solo-pc"> controllo</em></span><b>${ultimo}</b>
                ${r ? `<small><span class="pz-su">▲ ${Number(r.salite) || 0}</span> <span class="pz-giu">▼ ${Number(r.scese) || 0}</span></small>` : ''}</div>
            <div class="pz-box"><span>Da aggiornare</span><b class="${scadute ? 'pz-allerta' : ''}">${numeroDi(scadute, 'carta', 'carte')}</b>
                ${scadute ? `<a class="pz-link-sotto" role="button" tabindex="0" onclick="apriModalePrezziScaduti()"><em class="pz-solo-tel">vedi</em><em class="pz-solo-pc">mai controllate o più vecchie di ${SOGLIA_GIORNI_PREZZO_SCADUTO} giorni</em></a>` : '<small>tutte aggiornate</small>'}</div>
            <div class="pz-box"><span><em class="pz-solo-tel">Pronti</em><em class="pz-solo-pc">Chi sta controllando adesso</em></span>
                <b>${_pzAlLavoro == null ? '…' : (_pzAlLavoro ? '<i class="pz-pallino on"></i> al lavoro' : '<i class="pz-pallino"></i> nessuno')}</b>
                <small><em class="pz-solo-tel">${_pzAlLavoro ? 'del gruppo' : 'al momento'}</em><em class="pz-solo-pc">${_pzAlLavoro ? 'un dispositivo del gruppo' : 'parte con l’estensione aperta'}</em></small></div>`;

    const n = _pzCarteConEsito().length;
    document.getElementById('pzEsiti').innerHTML = n ? `
        <div class="pz-esiti">
            <i class="fa-solid fa-triangle-exclamation"></i>
            <span><b>${numeroDi(n, 'carta', 'carte')} senza prezzo</b> · il controllo non l${n === 1 ? "'ha trovata" : 'e ha trovate'} su Cardmarket</span>
            <button type="button" class="pz-riprova" onclick="prezziApriEsiti()">Sistema</button>
        </div>` : '';
}

// Le carte che l'ultimo controllo non ha trovato su Cardmarket.
function _pzCarteConEsito() {
    return _pzCarteColl().filter(c => c.esitoControllo && !/^Timeout/i.test(c.esitoControllo))
        .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'it'));
}

function prezziApriEsiti() {
    const lista = document.getElementById('esitiPrezziLista');
    if (!lista) return;
    const carte = _pzCarteConEsito();
    lista.innerHTML = carte.length === 0
        ? '<p style="text-align:center; color:var(--text-muted); padding:1rem 0;">Nessuna carta da sistemare.</p>'
        : carte.map(c => {
            const link = urlEsternoSicuro(c.link);
            const quando = c.esitoControlloIl ? new Date(c.esitoControlloIl).toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' }) : '';
            return `
                <div style="display:flex; align-items:center; gap:0.6rem; padding:0.55rem 0; border-bottom:1px solid var(--border-color);">
                    <div style="flex:1; min-width:0; text-align:left;">
                        <div style="font-size:0.85rem; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;"><strong>${escapeHtml(c.name)}</strong> <code style="font-size:0.72rem;">${escapeHtml(c.code)}</code></div>
                        <div style="font-size:0.72rem; color:var(--text-muted);">${escapeHtml(c.lang || '—')} · ${escapeHtml(c.cond || '—')}${c.location ? ' · ' + escapeHtml(c.location) : ''}</div>
                        <div style="font-size:0.72rem; color:var(--danger);">${escapeHtml(c.esitoControllo)}${quando ? ' · ' + quando : ''}</div>
                    </div>
                    ${link ? `<a href="${link}" target="_blank" rel="noopener noreferrer" class="btn-secondary" style="flex-shrink:0; padding:0.4rem 0.6rem;" title="Apri su Cardmarket"><i class="fa-solid fa-arrow-up-right-from-square"></i></a>` : ''}
                    <button type="button" class="btn-secondary" style="flex-shrink:0; font-size:0.75rem; padding:0.4rem 0.7rem;" onclick="prezziSistemaCarta('${escapeJsAttr(String(c.id))}')"><i class="fa-solid fa-pen"></i> Sistema</button>
                </div>`;
        }).join('');
    document.getElementById('esitiPrezziModal').style.display = 'flex';
}

function prezziChiudiEsiti() {
    const m = document.getElementById('esitiPrezziModal');
    if (m) m.style.display = 'none';
}

function prezziSistemaCarta(id) {
    prezziChiudiEsiti();
    apriModificaCarta(id);
}

function apriModalePrezziScaduti() {
    document.getElementById('prezziScadutiSottotitolo').textContent = `Mai controllate o con ultimo controllo più vecchio di ${SOGLIA_GIORNI_PREZZO_SCADUTO} giorni.`;
    const lista = document.getElementById('prezziScadutiLista');
    if (_elencoPrezziScaduti.length === 0) {
        lista.innerHTML = '<p style="text-align:center; color:var(--text-muted); padding:1rem 0;">Nessuna carta da aggiornare al momento.</p>';
    } else {
        lista.innerHTML = _elencoPrezziScaduti.map(c => `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:0.6rem; padding:0.5rem 0; border-bottom:1px solid var(--border-color);">
                <span style="font-size:0.85rem; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;"><strong>${escapeHtml(c.name)}</strong> <code style="font-size:0.72rem;">${escapeHtml(c.code)}</code></span>
                <span style="font-size:0.75rem; color:var(--text-muted); flex-shrink:0;">${c.ultimoTesto}</span>
            </div>`).join('');
    }
    document.getElementById('prezziScadutiModal').style.display = 'flex';
}

function chiudiModalePrezziScaduti() {
    document.getElementById('prezziScadutiModal').style.display = 'none';
}

// ── Il grafico del prezzo ──

const CHART_JS_URL = 'vendor/chart-js-4.5.1.umd.min.js';
let _chartJsPromise = null;
function _caricaChartJs() {
    if (typeof Chart !== 'undefined') return Promise.resolve();
    if (_chartJsPromise) return _chartJsPromise;
    _chartJsPromise = new Promise((resolve, reject) => {
        const tag = document.createElement('script');
        tag.src = CHART_JS_URL;
        tag.onload = () => resolve();
        tag.onerror = () => { _chartJsPromise = null; tag.remove(); reject(new Error('Impossibile scaricare la libreria dei grafici.')); };
        document.head.appendChild(tag);
    });
    return _chartJsPromise;
}

let _graficoPrezzoGiro = 0;   // cambia a ogni apertura e chiusura: una risposta in ritardo non si disegna

async function apriGraficoPrezzo(id, tabella, nome) {
    chiudiGraficoPrezzo();
    const giro = _graficoPrezzoGiro;
    const container = document.getElementById('graficoPrezzoContainer');
    container.innerHTML = '<p style="color:var(--text-muted); font-size:0.85rem;">Caricamento…</p>';
    document.getElementById('graficoPrezzoNome').textContent = nome;
    document.getElementById('graficoModal').style.display = 'flex';

    const { data, error } = await storicoPrezziGrafico(id, tabella);
    if (giro !== _graficoPrezzoGiro) return;
    if (error) {
        container.innerHTML = `<p style="color:var(--danger); font-size:0.85rem;">Errore: ${escapeHtml(error.message)}</p>`;
        return;
    }
    if (!data || data.length < 2) {
        container.innerHTML = `<p style="color:var(--text-muted); font-size:0.85rem; text-align:center;">Non ci sono ancora abbastanza dati per un grafico.<br>Il prezzo viene registrato ad ogni controllo prezzi — da qui in poi lo storico crescerà da solo.</p>`;
        return;
    }
    try {
        await _caricaChartJs();
    } catch (e) {
        console.error('[grafico prezzo]', e);
        if (giro === _graficoPrezzoGiro) container.innerHTML = `<p style="color:var(--danger); font-size:0.85rem;">${escapeHtml(e.message)} Controlla la connessione e riprova.</p>`;
        return;
    }
    if (giro !== _graficoPrezzoGiro) return;
    container.innerHTML = '<canvas id="graficoPrezzoCanvas"></canvas>';

    const etichette = data.map(r => new Date(r.registrato_il).toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' }));
    const valori = data.map(r => Number(r.prezzo));

    _graficoPrezzoChart = new Chart(document.getElementById('graficoPrezzoCanvas'), {
        type: 'line',
        data: {
            labels: etichette,
            datasets: [{
                label: 'Prezzo (€)',
                data: valori,
                borderColor: '#7c4dff',
                backgroundColor: 'rgba(124, 77, 255, 0.12)',
                tension: 0.25,
                fill: true,
                pointRadius: 3,
            }],
        },
        options: {
            responsive: true,
            plugins: { legend: { display: false } },
            scales: { y: { ticks: { callback: v => formattaEuro(v) } } },
        },
    });
}

function chiudiGraficoPrezzo() {
    _graficoPrezzoGiro++;
    document.getElementById('graficoModal').style.display = 'none';
    if (_graficoPrezzoChart) { _graficoPrezzoChart.destroy(); _graficoPrezzoChart = null; }
}

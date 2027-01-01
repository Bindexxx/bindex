// Widget Centro operativo e pagina Da fare.

// Le voci dell'ultimo giro (id → testo): quelle che non ci sono più sono state fatte, e la pagina le mostra per 24 ore.
let _daFareAttive = new Map();
let _daFareSalvataggio = Promise.resolve();         // un salvataggio alla volta, e la pagina li aspetta
const FINESTRA_STORICO_DAFARE_MS = 24 * 60 * 60 * 1000;

// nonLette = le voci che stavolta non si sono potute leggere: restano com'erano.
function _daFareSegnaFatte(segnali, nonLette) {
    const prima = _daFareAttive, fatte = {};
    _daFareAttive = new Map(segnali.map(s => [s.id, s.testo]));
    prima.forEach((testo, id) => {
        if (nonLette.includes(id)) _daFareAttive.set(id, testo);
        else if (!_daFareAttive.has(id)) fatte[id] = { testo, risoltoIl: new Date().toISOString() };
    });
    if (Object.keys(fatte).length) _daFareSalvataggio = _daFareSalvataggio.then(() => _daFareSalvaFatte(fatte));
}

const _daFareLeggiFatte = (preferenze) => {
    try { return JSON.parse(preferenze.dafare_risolti) || {}; } catch (_) { return {}; }
};
async function _daFareSalvaFatte(fatte) {
    const userId = await authGetUserId();
    const { data, error } = await userSettingsGet(userId);
    const esito = error ? { error } : await userSettingsUpsertDaFareRisolti(userId, { ..._daFareLeggiFatte(data), ...fatte });
    if (esito.error) console.error('[da fare] salvataggio:', esito.error.message);
}

CATALOGO_WIDGET.suggerimento = {
    titolo: 'Centro operativo', icona: 'fa-lightbulb', tab: 'dafare',
    preview: async () => {
        const [scambi, daCorreggere, { dati: oggi }, dispositivi, billSpento] = await Promise.all([
            _anteprimaWidget('richieste'), _contaCodaErrori(), _anteprimaWidget('missioni'), _dispositiviAlLavoro(), _billSpento(),
        ]);
        const scaduti = _elencoPrezziScaduti || [];
        const match = CATALOGO_WIDGET.match.preview().dati, nMatch = match.scambio + match.wishlist;
        const sottoObiettivo = carteReali.filter(c => c.tabella === 'wishlist' && c.prezzoObiettivo != null && c.price > 0 && c.price <= c.prezzoObiettivo);
        const senzaPosto = carteReali.filter(c => c.tabella === 'carte' && c.location === '?');
        const missioni = oggi && oggi.totali ? {
            fatte: oggi.fatte, totali: oggi.totali,
            inPalio: oggi.voci.filter(v => !v.fatta && v.ricompensa && v.ricompensa.tipo === 'polvere').reduce((t, v) => t + (v.ricompensa.quantita || 1), 0),
        } : null;
        const mancanti = missioni ? missioni.totali - missioni.fatte : 0;
        const foto = (lista) => lista.map(c => c.immagine).filter(Boolean).slice(0, 3);

        // Le voci, in ordine. tab = la pagina che si apre; gruppo = la sezione (le missioni hanno il loro riquadro).
        const segnali = [
            scambi.dati && scambi.dati.totale && {
                id: 'richieste_da_gestire', gruppo: 'fare', tab: 'richieste', icona: 'fa-handshake', bottone: 'Gestisci', bottoneIcona: 'fa-arrow-right',
                testo: `${numeroDi(scambi.dati.totale, 'scambio', 'scambi')} da gestire`, sotto: `${scambi.dati.totale === 1 ? 'aspetta' : 'aspettano'} una tua risposta`,
                immagini: scambi.dati.immagini.slice(0, 3), righe: scambi.dati.righeInAttesa, valore: scambi.dati.valore,
            },
            daCorreggere && {
                id: 'coda_errori', gruppo: 'fare', tab: 'inserimento', icona: 'fa-triangle-exclamation', bottone: 'Correggi', bottoneIcona: 'fa-wrench',
                testo: `${numeroDi(daCorreggere, 'carta', 'carte')} da correggere`, sotto: `${daCorreggere === 1 ? 'non trovata' : 'non trovate'} su Cardmarket`, quante: daCorreggere,
            },
            scaduti.length && {
                id: 'prezzi_scaduti', gruppo: 'fare', tab: 'prezzi', icona: 'fa-tags', bottone: 'Controlla prezzi', bottoneIcona: 'fa-arrow-right',
                testo: `${numeroDi(scaduti.length, 'prezzo', 'prezzi')} da aggiornare`, sotto: `mai ${scaduti.length === 1 ? 'controllato o più vecchio' : 'controllati o più vecchi'} di ${SOGLIA_GIORNI_PREZZO_SCADUTO} giorni`,
                immagini: foto(scaduti), quante: scaduti.length,
            },
            nMatch && {
                id: 'match_trovati', gruppo: 'opportunita', tab: 'match', icona: 'fa-heart', bottone: 'Vedi Match',
                testo: `${numeroDi(nMatch, 'corrispondenza', 'corrispondenze')} nel gruppo`, sotto: 'carte che cerchi o che cercano da te', match,
            },
            sottoObiettivo.length && {
                id: 'wishlist_obiettivo', gruppo: 'opportunita', tab: 'wishlist', icona: 'fa-arrow-trend-down', bottone: 'Vedi Wishlist',
                testo: `${sottoObiettivo.length} in wishlist sotto obiettivo`, sotto: 'al prezzo che volevi o meno', immagini: foto(sottoObiettivo), carte: sottoObiettivo,
            },
            senzaPosto.length && {
                id: 'elementi_senza_location', gruppo: 'opportunita', tab: 'location', icona: 'fa-circle-question', bottone: 'Sposta', bottoneIcona: 'fa-arrow-right',
                testo: `${numeroDi(senzaPosto.length, 'carta', 'carte')} ancora in “?”`, sotto: `scegli dove ${senzaPosto.length === 1 ? 'metterla' : 'metterle'}`, immagini: foto(senzaPosto), carte: senzaPosto,
            },
            mancanti > 0 && { id: 'missioni_da_fare', gruppo: 'missioni', testo: `${mancanti === 1 ? 'Ti manca' : 'Ti mancano'} ${numeroDi(mancanti, 'missione', 'missioni')} oggi` },
        ].filter(Boolean);
        const nonLette = [
            !scambi.dati && ['richieste_da_gestire', 'gli scambi'],
            daCorreggere === null && ['coda_errori', 'le carte da correggere'],
            !nMatch && _matchLetturaFallita && ['match_trovati', 'i Match'],
            (!oggi || oggi.placeholder) && ['missioni_da_fare', 'le missioni'],
        ].filter(Boolean);
        _daFareSegnaFatte(segnali, nonLette.map(([id]) => id));

        const daFare = segnali.filter(s => s.gruppo === 'fare'), opportunita = segnali.filter(s => s.gruppo === 'opportunita');
        return {
            righe: [daFare.length ? `${daFare.length} da fare adesso` : opportunita.length ? `${opportunita.length} opportunità` : nonLette.length ? '—' : 'Tutto in ordine'],
            stato: daFare.length ? 'allerta' : 'ok',
            azioni: daFare.length,
            provvisoria: nonLette.length > 0,
            dati: { segnali, daFare, opportunita, missioni, dispositivi, billSpento, nonLette: nonLette.map(([, nome]) => nome).join(', ') },
        };
    },
};

function _daFareMiniature(immagini, totale) {
    const lista = (immagini || []).map(i => _urlImmagineVisualizzabile(i, 80)).filter(Boolean).slice(0, 3);
    if (!lista.length) return '';
    const altre = (totale || 0) - lista.length;
    return `<div class="co-mini">${lista.map(src => `<img src="${src}" alt="" loading="lazy" onerror="this.remove();">`).join('')}${altre > 0 ? `<span class="co-mini-altre">+${altre}</span>` : ''}</div>`;
}

function _daFareQuando(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return '';
    const ora = d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
    const oggi = new Date(); oggi.setHours(0, 0, 0, 0);
    const giorno = new Date(d); giorno.setHours(0, 0, 0, 0);
    const diff = Math.round((oggi - giorno) / 86400000);
    if (diff === 0) return `oggi ${ora}`;
    if (diff === 1) return `ieri ${ora}`;
    return `${d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' })} ${ora}`;
}

// «Pikachu, Mew», «Pikachu, Mew e un'altra», «Pikachu, Mew e altre 4».
function _daFareElenco(nomi, uno, piu) {
    const resto = nomi.length - 2;
    return escapeHtml(nomi.slice(0, 2).join(', ')) + (resto > 1 ? ` e ${piu} ${resto}` : resto === 1 ? ` e ${uno}` : '');
}

const _daFareNomi = (carte) => _daFareElenco((carte || []).map(c => c.name).filter(Boolean), 'un\'altra', 'altre');

function _daFareTesti(s, nickname) {
    const titolo = escapeHtml(s.testo);
    if (s.id === 'richieste_da_gestire') {
        const righe = s.righe || [];
        const _chiRiga = (r) => { const rs = r.richieste_scambio || {}; return rs.richiedente_id || (rs.codice_rq ? 'ospite:' + rs.codice_rq : null); };
        const persone = [...new Set(righe.map(_chiRiga).filter(Boolean))];
        const oggetti = righe.map(r => (r.snapshot || {}).nome || (r.snapshot || {}).codice).filter(Boolean);
        const pezzi = [];
        if (oggetti.length) pezzi.push(_daFareElenco(oggetti, 'un altro', 'altri'));
        if (s.valore > 0) pezzi.push(formattaEuro(s.valore));
        pezzi.push(persone.length > 1 ? `da ${persone.length} persone` : 'aspetta una tua risposta');
        if (persone.length === 1) {
            const rsOspite = persone[0].startsWith('ospite:') ? ((righe[0] || {}).richieste_scambio || {}) : null;
            const chi = rsOspite
                ? escapeHtml((rsOspite.ospite_nome || 'Un ospite') + ' (ospite)')
                : (nickname[persone[0]] ? escapeHtml(nickname[persone[0]]) : 'Qualcuno del gruppo');
            if (righe.some(r => r._proposta)) {
                const proposte = new Set(righe.filter(r => r._proposta).map(r => r.richiesta_id)).size;
                return { titolo: `${chi} aspetta te per ${proposte === 1 ? 'uno scambio' : `${proposte} scambi`}`, sotto: pezzi.join(' · ') };
            }
            return { titolo: `${chi} ti ha chiesto ${numeroDi(righe.length, 'oggetto', 'oggetti')}`, sotto: pezzi.join(' · ') };
        }
        return { titolo, sotto: pezzi.join(' · ') };
    }
    if (s.id === 'coda_errori') return { titolo, sotto: `L'estensione non ${s.quante === 1 ? 'l’ha trovata' : 'le ha trovate'} su Cardmarket` };
    if (s.id === 'match_trovati') return { titolo, sotto: [s.match.wishlist && `${s.match.wishlist} che cerchi`, s.match.scambio && `${s.match.scambio} che cercano da te`].filter(Boolean).join(' · ') };
    if (s.id === 'wishlist_obiettivo' && s.carte.length === 1) {
        const c = s.carte[0];
        return { titolo: `${escapeHtml(c.name || 'Una carta')} è sotto il tuo obiettivo`, sotto: `${formattaEuro(c.price)} · obiettivo ${formattaEuro(c.prezzoObiettivo)}` };
    }
    if (s.id === 'elementi_senza_location') return { titolo, sotto: `${_daFareNomi(s.carte)} · ${s.sotto}` };
    return { titolo, sotto: _daFareNomi(s.carte) || s.sotto };
}

function _daFareScheda(s, nickname) {
    const t = _daFareTesti(s, nickname);
    const fare = s.gruppo === 'fare';
    const totaleImg = s.id === 'prezzi_scaduti' ? s.quante : (s.carte ? s.carte.length : (s.righe ? s.righe.length : 0));
    const btn = s.bottone ? `<button type="button" class="co-btn${fare ? ' co-btn-pieno' : ''}" onclick="apriDettaglioWidget('${s.tab}', event)">${s.bottoneIcona ? `<i class="fa-solid ${s.bottoneIcona}"></i> ` : ''}${s.bottone}</button>` : '';
    return `
        <div class="co-scheda${fare ? ' co-fare' : ''} co-${s.id}">
            <div class="co-ico"><i class="fa-solid ${s.icona || 'fa-circle-info'}"></i></div>
            <div class="co-corpo">
                <div class="co-tit">${t.titolo}</div>
                ${t.sotto ? `<div class="co-sotto">${t.sotto}</div>` : ''}
                ${_daFareMiniature(s.immagini, totaleImg)}
            </div>
            ${btn}
        </div>`;
}

async function renderPaginaDaFare() {
    const container = document.getElementById('daFareLista');
    container.innerHTML = '<div class="co-vuoto"><i class="fa-solid fa-spinner fa-spin"></i>Carico…</div>';
    const { dati: d } = await CATALOGO_WIDGET.suggerimento.preview();
    const { segnali, daFare, opportunita } = d;
    await _daFareSalvataggio;

    const scambi = daFare.find(s => s.id === 'richieste_da_gestire');
    const persone = scambi ? [...new Set(scambi.righe.map(r => r.richieste_scambio.richiedente_id).filter(Boolean))] : [];
    const [nomi, preferenze] = await Promise.all([persone.length ? chatOttieniNicknames(persone) : { data: [] }, userSettingsGet(await authGetUserId())]);
    if (nomi.error) console.error('[da fare] nomi:', nomi.error.message);
    if (preferenze.error) console.error('[da fare] cose fatte:', preferenze.error.message);
    const nickname = Object.fromEntries((nomi.data || []).map(n => [n.owner_id, n.nickname]));
    const fatte = Object.entries(_daFareLeggiFatte(preferenze.data))
        .filter(([id, v]) => !segnali.some(s => s.id === id) && Date.now() - new Date(v.risoltoIl) < FINESTRA_STORICO_DAFARE_MS)
        .map(([, v]) => v).sort((x, y) => new Date(y.risoltoIl) - new Date(x.risoltoIl));

    document.getElementById('daFareRiepilogo').innerHTML = [
        daFare.length ? `<b class="co-rosso">${numeroDi(daFare.length, 'cosa', 'cose')} da fare adesso</b>` : d.nonLette ? '' : '<b class="co-verde">Niente da fare adesso</b>',
        opportunita.length ? `${opportunita.length} opportunità` : '',
    ].filter(Boolean).join(' · ');

    const sezione = (icona, titolo, voci) => voci.length ? `
        <div class="co-sez"><i class="fa-solid ${icona}"></i> ${titolo} <span class="co-conta">${voci.length}</span></div>
        <div class="co-elenco${titolo.startsWith('Opportunità') ? ' co-elenco-due' : ''}">${voci.map(s => _daFareScheda(s, nickname)).join('')}</div>` : '';

    const principale = (d.nonLette ? nonLetto(d.nonLette, 'renderPaginaDaFare()') : '')
        + sezione('fa-bolt', 'Da fare adesso', daFare) + sezione('fa-lightbulb', 'Opportunità e sistemazioni', opportunita)
        || '<div class="co-vuoto"><i class="fa-solid fa-circle-check"></i>Niente da fare, tutto in ordine.</div>';

    let oggi = '';
    if (d.missioni) {
        const m = d.missioni;
        const perc = Math.round((m.fatte / m.totali) * 100);
        oggi = `
            <div class="co-riquadro">
                <div class="co-sez co-sez-piccola"><i class="fa-solid fa-calendar-day"></i> Oggi</div>
                <div class="co-riga-miss"><b>Missioni del giorno</b><span><b>${m.fatte}</b> di ${m.totali}${m.inPalio ? ` · +${m.inPalio} ✧ in palio` : ''}</span></div>
                <div class="co-barra"><div style="width:${perc}%"></div></div>
                <button type="button" class="co-btn" onclick="apriDettaglioWidget('missioni', event)"><i class="fa-solid fa-bullseye"></i> Vai alle missioni</button>
            </div>`;
    }

    const gruppo = `
        <div class="co-riquadro">
            <div class="co-sez co-sez-piccola"><i class="fa-solid fa-users"></i> Il gruppo adesso</div>
            ${d.dispositivi
                ? `<div class="co-gruppo"><span class="co-pallino"></span><b>${numeroDi(d.dispositivi, 'dispositivo', 'dispositivi')}</b> al lavoro sui prezzi</div>`
                : `<div class="co-gruppo co-spento"><span class="co-pallino"></span>${d.dispositivi === null ? 'Non riesco a sapere se qualcuno è al lavoro' : 'Nessuno sta controllando i prezzi adesso'}</div>`}
            ${d.billSpento ? `<div class="co-gruppo co-spento"><span class="co-pallino"></span>${TESTO_BILL_SPENTO}</div>` : ''}
        </div>`;

    const fatto = fatte.length ? `
        <div class="co-riquadro">
            <div class="co-sez co-sez-piccola"><i class="fa-solid fa-clock-rotate-left"></i> Fatto nelle ultime 24 ore</div>
            ${fatte.map(v => `<div class="co-fatto"><i class="fa-solid fa-circle-check"></i><s>${escapeHtml(v.testo)}</s><span>${_daFareQuando(v.risoltoIl)}</span></div>`).join('')}
        </div>` : '';

    container.innerHTML = `
        <div class="co-pagina">
            <div class="co-principale">${principale}</div>
            <div class="co-lato">${oggi}${gruppo}${fatto}</div>
        </div>`;
}


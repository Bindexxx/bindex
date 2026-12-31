// Impostazioni → Importa da CSV: in blocchi alla coda dell'estensione.

const _IMPORT_CSV_BLOCCO = 100;
const _IMPORT_CSV_MAX_RIGHE = 2000;
const _IMPORT_CSV_CAMPI = [
    ['', '— non usare —'], ['nome', 'Nome'], ['codice', 'Codice'], ['qty', 'Quantità'], ['lingua', 'Lingua'],
    ['condizione', 'Condizione'], ['location', 'Location'], ['location_secondaria', 'Contenitore'], ['nota', 'Note'], ['reverse', 'Reverse'],
    ['first_ed', 'Prima edizione'], ['sigillata_originale', 'Sigillata'], ['destinazione', 'Destinazione'],
    ['url', 'Link Cardmarket'],
];
const _IMPORT_CSV_ALIAS = {
    nome: ['nome', 'name', 'carta', 'card', 'titolo', 'nome_carta', 'card_name'],
    codice: ['codice', 'code', 'cod', 'numero', 'number', 'set_code'],
    lingua: ['lingua', 'lang', 'language', 'idioma'],
    condizione: ['condizione', 'cond', 'condiz', 'condition', 'stato'],
    qty: ['qty', 'quantita', "quantita'", 'quantità', 'quantity', 'q', 'qt', 'qta', 'qtà', 'pezzi', 'n'],
    reverse: ['reverse', 'rev', 'reverse_holo'],
    first_ed: ['first_ed', 'first', 'prima_edizione', 'firsted', '1st'],
    sigillata_originale: ['sigillata_originale', 'sigillata', 'sig'],
    nota: ['nota', 'note', 'notes', 'commento'],
    location: ['location', 'ubicazione', 'posizione', 'dove', 'binder', 'scatola'],
    location_secondaria: ['contenitore', 'contenitori', 'box', 'location_secondaria', 'location_2', 'location2', 'loc_2', 'loc2', 'seconda_location'],
    destinazione: ['destinazione', 'dest'],
    url: ['link', 'url', 'cardmarket', 'link_cardmarket', 'url_cardmarket'],
};
const _IMPORT_CSV_LINGUE = { IT: 'IT', ITA: 'IT', ITALIANO: 'IT', EN: 'EN', ENG: 'EN', INGLESE: 'EN', ENGLISH: 'EN', JP: 'JP', JA: 'JP', JPN: 'JP', JAP: 'JP', GIAPPONESE: 'JP', JAPANESE: 'JP', KOR: 'KOR', KO: 'KOR', KR: 'KOR', COREANO: 'KOR', KOREAN: 'KOR',
    DE: 'DE', DEU: 'DE', GER: 'DE', TEDESCO: 'DE', GERMAN: 'DE', FR: 'FR', FRA: 'FR', FRANCESE: 'FR', FRENCH: 'FR', ES: 'ES', ESP: 'ES', SPA: 'ES', SPAGNOLO: 'ES', SPANISH: 'ES',
    PT: 'PT', POR: 'PT', PORTOGHESE: 'PT', PORTUGUESE: 'PT', CHN: 'CHN', 'CHN-S': 'CHN', ZH: 'CHN', CN: 'CHN', CINESE: 'CHN', CHINESE: 'CHN', 'CHN-T': 'CHN-T', 'CINESE-T': 'CHN-T', TW: 'CHN-T',
    IND: 'IND', ID: 'IND', INDONESIANO: 'IND', INDONESIAN: 'IND', THAI: 'THAI', TH: 'THAI', TAILANDESE: 'THAI', RU: 'RU', RUS: 'RU', RUSSO: 'RU', RUSSIAN: 'RU' };
const _IMPORT_CSV_COND = {
    MT: 'MT', MINT: 'MT', NM: 'NM', 'NEAR MINT': 'NM', EX: 'EX', EXCELLENT: 'EX', GD: 'GD', GOOD: 'GD',
    LP: 'LP', 'LIGHT PLAYED': 'LP', PL: 'PL', PLAYED: 'PL', PO: 'PO', POOR: 'PO',
};

let _impCsv = null;

// Excel in italiano salva i CSV in Windows-1252: se il file non è UTF-8 valido si legge così, o le accentate si rovinano.
async function _importCsvTesto(file) {
    const byte = await file.arrayBuffer();
    try { return new TextDecoder('utf-8', { fatal: true }).decode(byte); } catch (e) { return new TextDecoder('windows-1252').decode(byte); }
}

function _importCsvParse(testo) {
    const primaRiga = testo.split(/\r?\n/, 1)[0] || '';
    const sep = (primaRiga.match(/;/g) || []).length > (primaRiga.match(/,/g) || []).length ? ';' : ',';
    const righe = [];
    let riga = [], cella = '', fra = false;
    for (let i = 0; i < testo.length; i++) {
        const c = testo[i];
        if (fra) {
            if (c === '"') {
                if (testo[i + 1] === '"') { cella += '"'; i++; } else fra = false;
            } else cella += c;
        } else if (c === '"') fra = true;
        else if (c === sep) { riga.push(cella); cella = ''; }
        else if (c === '\n' || c === '\r') {
            if (c === '\r' && testo[i + 1] === '\n') i++;
            riga.push(cella); cella = '';
            if (riga.some(x => x.trim() !== '')) righe.push(riga);
            riga = [];
        } else cella += c;
    }
    riga.push(cella);
    if (riga.some(x => x.trim() !== '')) righe.push(riga);
    return righe;
}

function _importCsvLink(v) {
    let u;
    try { u = new URL(String(v || '').trim()); } catch (e) { return null; }
    if (u.protocol !== 'https:' || !/^(www\.)?cardmarket\.com$/i.test(u.hostname) || !/\/Products\//i.test(u.pathname)) return null;
    return {
        url: u.origin + u.pathname,
        reverse: u.searchParams.get('isReverseHolo') === 'Y',
        first_ed: u.searchParams.get('isFirstEd') === 'Y',
    };
}

function _importCsvBool(v) {
    return ['true', '1', 'si', 'sì', 'x', 'yes', 'y', 'vero'].includes(String(v || '').trim().toLowerCase());
}

function _importCsvMappaAuto(intest) {
    const usati = new Set();
    return intest.map(h => {
        const k = String(h || '').trim().toLowerCase().replace(/[.:]+$/, '').replace(/\s+/g, '_');
        const campo = Object.keys(_IMPORT_CSV_ALIAS).find(c => !usati.has(c) && _IMPORT_CSV_ALIAS[c].includes(k));
        if (campo) usati.add(campo);
        return campo || '';
    });
}

function _importCsvGia(nome) {
    const n = String(nome || '').toLowerCase();
    if (n.length < 3 || typeof carteReali === 'undefined' || !Array.isArray(carteReali)) return null;
    const uguali = carteReali.filter(c => c.tabella === 'carte' && c.stato === 'collezione' &&
        ((c.name && c.name.toLowerCase() === n) || (c.code && c.name && n.includes(c.code.toLowerCase()) && n.includes(c.name.toLowerCase().split(' ')[0]))));
    if (!uguali.length) return null;
    return {
        qty: uguali.reduce((t, c) => t + (Number(c.qty) || 1), 0),
        dove: [...new Set(uguali.map(c => c.location).filter(Boolean))].join(', '),
    };
}

function _importCsvValuta() {
    const s = _impCsv;
    const col = (campo) => s.mappa.indexOf(campo);
    const idx = {}; Object.keys(_IMPORT_CSV_ALIAS).forEach(k => { idx[k] = col(k); });
    const val = (r, k) => (idx[k] >= 0 ? String(r[idx[k]] || '').trim() : '');
    const titoloNome = idx.nome >= 0 ? String(s.tabella[0][idx.nome] || '').trim().toLowerCase() : '';
    s.righe = s.tabella.slice(1).filter(r => !titoloNome || val(r, 'nome').toLowerCase() !== titoloNome).map(r => {
        const nomeGrezzo = val(r, 'nome');
        const codice = val(r, 'codice');
        const nome = nomeGrezzo && codice && !nomeGrezzo.toLowerCase().includes(codice.toLowerCase())
            ? `${nomeGrezzo} ${codice}` : nomeGrezzo;
        const avvisi = [];
        const linguaGrezza = val(r, 'lingua');
        let lingua = _IMPORT_CSV_LINGUE[linguaGrezza.toUpperCase()] || 'IT';
        if (linguaGrezza && !_IMPORT_CSV_LINGUE[linguaGrezza.toUpperCase()]) avvisi.push(`lingua "${linguaGrezza}" non riconosciuta → IT`);
        const condGrezza = val(r, 'condizione');
        const condSu = condGrezza.toUpperCase().replace(/\s+([+-])$/, '$1');
        const condSegno = /[+-]$/.test(condSu) ? condSu.slice(-1) : '';
        const condBase = _IMPORT_CSV_COND[condSegno ? condSu.slice(0, -1).trim() : condSu];
        const cond = condBase ? (condSegno && condBase !== 'MT' && !(condBase === 'PO' && condSegno === '-') ? condBase + condSegno : condBase) : 'NM';
        if (condGrezza && !condBase) avvisi.push(`condizione "${condGrezza}" non riconosciuta → NM`);
        const qtyGrezza = val(r, 'qty');
        const qty = Math.min(100000, Math.max(1, parseInt(qtyGrezza, 10) || 1));   // sql/215
        if (qtyGrezza && String(qty) !== qtyGrezza) avvisi.push(`quantità "${qtyGrezza}" → ${qty}`);
        const loc = val(r, 'location');
        const loc2 = val(r, 'location_secondaria');   // sql/162: contenitore, solo carte in collezione
        const linkGrezzo = val(r, 'url');
        const link = _importCsvLink(linkGrezzo);
        if (linkGrezzo && !link) avvisi.push('link non di Cardmarket: ignorato, si cerca per nome');
        // sealed col nome proprio come nel catalogo sealed (Sealed fase C): parte col link del prodotto
        const delCatalogo = !link && s.tipo === 'sealed' && s.sealedTrovati ? s.sealedTrovati.get(nome) : null;
        const destGrezza = val(r, 'destinazione').toLowerCase();
        const dest = idx.destinazione >= 0 && destGrezza ? (destGrezza === 'wishlist' ? 'wishlist' : 'collezione') : s.dest;
        const db = {
            nome: delCatalogo ? delCatalogo.nome : nome, lingua, condizione: cond,
            reverse: idx.reverse >= 0 ? _importCsvBool(val(r, 'reverse')) : !!(link && link.reverse),
            first_ed: idx.first_ed >= 0 ? _importCsvBool(val(r, 'first_ed')) : !!(link && link.first_ed),
            sigillata_originale: _importCsvBool(val(r, 'sigillata_originale')),
            nota: val(r, 'nota') || null,
            location: (loc && loc !== '?') ? loc : null,
            location_secondaria: (s.tipo !== 'sealed' && dest !== 'wishlist' && loc2 && loc2 !== '?') ? loc2.slice(0, 60) : null,
            destinazione: dest, qty,
            ...(link ? { url_diretto: link.url } : delCatalogo ? { url_diretto: delCatalogo.url } : {}),
            ...(s.tipo === 'sealed' ? { tipo: 'sealed' } : {}),
        };
        let stato = 'ok', nota = '';
        if (!nome) { stato = 'saltata'; nota = 'senza nome: saltata'; }
        else {
            const gia = dest === 'collezione' && s.tipo !== 'sealed' ? _importCsvGia(nome) : null;
            if (gia) { stato = 'gia'; nota = `già in collezione${gia.dove ? ' (' + gia.dove + ')' : ''} → diventerebbe ×${gia.qty + qty}`; }
            else if (avvisi.length) { stato = 'avviso'; nota = avvisi.join(' · '); }
            else if (delCatalogo) nota = 'trovato nel catalogo sealed';
        }
        return { db, stato, nota, linguaGrezza, condGrezza };
    });
}

// Sealed: cerca nel catalogo sealed i nomi senza link (una volta per nome), poi ricalcola il controllo.
function _importCsvCercaSealed() {
    const s = _impCsv;
    if (!s || s.tipo !== 'sealed' || !s.righe || s.invio || typeof ssCollegaPerNome !== 'function') return null;
    if (!s.sealedTrovati) s.sealedTrovati = new Map();
    if (!s.sealedCercati) s.sealedCercati = new Set();
    const nomi = [...new Set(s.righe.filter(r => r.db.nome && !r.db.url_diretto).map(r => r.db.nome))].filter(n => !s.sealedCercati.has(n));
    if (!nomi.length) return s.sealedPromessa || null;
    nomi.forEach(n => s.sealedCercati.add(n));
    const prima = s.sealedPromessa || Promise.resolve();
    s.sealedPromessa = prima.then(() => ssCollegaPerNome(nomi)).then(trovati => {
        if (_impCsv !== s) return;
        trovati.forEach((p, n) => s.sealedTrovati.set(n, p));
        if (trovati.size && !s.invio) { _importCsvValuta(); _importCsvRender(); }
    }).catch(e => console.warn('[import-csv] catalogo sealed:', e));
    return s.sealedPromessa;
}

function _importCsvDaInviare() {
    if (!_impCsv || !_impCsv.righe) return [];
    return _impCsv.righe.filter(r => r.stato !== 'saltata' && !(r.stato === 'gia' && _impCsv.saltaGia));
}

// Da quando parte il primo blocco l'elenco resta quello: ripartendo dopo un errore non salta e non ripete nessuna riga.
const _importCsvFermo = () => !!(_impCsv && (_impCsv.invio || _impCsv.partite));

function importCsvApri() {
    if (!_importCsvFermo() || _impCsv.finito) _impCsv = { file: '', tabella: null, mappa: [], dest: 'collezione', tipo: 'carta', saltaGia: true, righe: null, partite: null, inviate: 0, errore: '', invio: false, mostraTutte: false };
    document.getElementById('impostazioni')?.classList.add('imp-csv-aperto');
    _importCsvRender();
    const cont = document.querySelector('.container');
    if (cont && typeof cont.scrollTo === 'function') cont.scrollTo(0, 0);
}

function importCsvChiudi() {
    if (_impCsv && _impCsv.invio) return;
    document.getElementById('impostazioni')?.classList.remove('imp-csv-aperto');
    const v = document.getElementById('importCsvVista');
    if (v) v.innerHTML = '';
}

// Dopo un errore a metà: quelle già in coda restano, le altre non partono.
function importCsvLasciaPerdere() {
    if (!_impCsv || _impCsv.invio) return;
    _impCsv = null;
    importCsvApri();
}

function importCsvIndietro() {
    if (!_impCsv || _importCsvFermo()) return;
    _impCsv.tabella = null; _impCsv.righe = null; _impCsv.file = ''; _impCsv.inviate = 0; _impCsv.errore = '';
    _importCsvRender();
}

async function importaCsvDaFile(input) {
    const file = input && input.files && input.files[0];
    if (input) input.value = '';
    if (file) await _importCsvLeggi(file);
}

async function _importCsvLeggi(file) {
    if (!_impCsv) importCsvApri();
    try {
        const tabella = _importCsvParse(await _importCsvTesto(file));
        _impCsv.file = file.name || 'file.csv';
        _impCsv.errore = '';
        if (tabella.length < 2) { _impCsv.errore = 'Il file è vuoto o ha solo l\'intestazione.'; _importCsvRender(); return; }
        if (tabella.length - 1 > _IMPORT_CSV_MAX_RIGHE) {
            _impCsv.errore = `Il file ha ${tabella.length - 1} righe: il massimo per volta è ${_IMPORT_CSV_MAX_RIGHE}. Dividilo in più file.`;
            _importCsvRender(); return;
        }
        _impCsv.tabella = tabella;
        _impCsv.mappa = _importCsvMappaAuto(tabella[0]);
        _impCsv.inviate = 0;
        _impCsv.sealedTrovati = null; _impCsv.sealedCercati = null; _impCsv.sealedPromessa = null;
        _importCsvValuta();
        _importCsvRender();
        _importCsvCercaSealed();
    } catch (e) {
        console.error('[import-csv]', e);
        _impCsv.errore = 'Impossibile leggere il file: ' + (e.message || e);
        _importCsvRender();
    }
}

function _importCsvTrascina(ev, entra) {
    ev.preventDefault();
    ev.currentTarget.classList.toggle('sopra', !!entra);
}

function _importCsvRilascia(ev) {
    ev.preventDefault();
    ev.currentTarget.classList.remove('sopra');
    const file = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0];
    if (file) _importCsvLeggi(file);
}

function importCsvScaricaModello() {
    const testo = 'nome;codice;qty;lingua;condizione;location;contenitore;nota;reverse;first_ed;sigillata_originale\n' +
        'Charizard ex;OBF 125;1;IT;NM;Binder 1;;;no;no;no\n';
    const blob = new Blob(['﻿' + testo], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'modello_bindex.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function _importCsvCambiaColonna(i, campo) {
    if (!_impCsv || _importCsvFermo()) return;
    if (campo) _impCsv.mappa = _impCsv.mappa.map((c, k) => (k !== i && c === campo ? '' : c));
    _impCsv.mappa[i] = campo;
    _importCsvValuta();
    _importCsvRender();
    _importCsvCercaSealed();
}

function _importCsvImposta(chiave, valore) {
    if (!_impCsv || (_importCsvFermo() && chiave !== 'mostraTutte')) return;
    _impCsv[chiave] = valore;
    if (chiave !== 'saltaGia' && chiave !== 'mostraTutte') _importCsvValuta();
    _importCsvRender();
    if (chiave === 'tipo') _importCsvCercaSealed();
}

async function _importCsvCreaLocation(userId, righe) {
    const tipo = _impCsv && _impCsv.tipo === 'sealed' ? 'sealed' : 'carta';
    const nomi = [...new Set(righe.map(r => r.location).filter(Boolean))];
    if (!nomi.length) return null;
    const { data, error } = await locationsList(userId, tipo);
    if (error) return { nome: nomi[0], messaggio: error.message };
    const esistenti = new Map((data || []).map(l => [String(l.nome).toLowerCase(), l.nome]));
    for (const nome of nomi) {
        const giaPresente = esistenti.get(nome.toLowerCase());
        if (giaPresente) {
            if (giaPresente !== nome) righe.forEach(r => { if (r.location === nome) r.location = giaPresente; });
            continue;
        }
        if (typeof _locRiservata === 'function' && _locRiservata(nome)) continue;
        const { error: errIns } = await locationInsert(userId, nome, tipo);
        if (errIns) return { nome, messaggio: errIns.message };
        esistenti.set(nome.toLowerCase(), nome);
    }
    return null;
}

async function importCsvInvia() {
    const s = _impCsv;
    if (!s || s.invio) return;
    const userId = await authGetUserId();
    if (!userId || s.invio) return;   // un secondo tocco mentre si aspettava
    if (s.tipo === 'sealed' && s.sealedPromessa && !s.partite) {   // i link del catalogo sealed, se la ricerca è ancora in corso
        if (s.attesaSealed) return;
        s.attesaSealed = true;
        try { await s.sealedPromessa; } finally { s.attesaSealed = false; }
        if (s.invio) return;
    }
    const righe = s.partite || _importCsvDaInviare().map(r => ({ owner_id: userId, ...r.db }));
    if (!righe.length) return;
    s.invio = true; s.errore = ''; s.totale = righe.length;
    _importCsvRender();
    const errLoc = await _importCsvCreaLocation(userId, righe);
    if (errLoc) {
        s.invio = false;
        s.errore = `Non è stato possibile creare la location "${errLoc.nome}" (${errLoc.messaggio}). ${s.inviate ? 'I blocchi già partiti restano in coda' : 'Nessuna carta è stata messa in coda'}: riprova.`;
        _importCsvRender();
        return;
    }
    for (let i = s.inviate; i < righe.length; i += _IMPORT_CSV_BLOCCO) {
        const blocco = righe.slice(i, i + _IMPORT_CSV_BLOCCO);
        const { error } = await queueInsertRighe(blocco);
        if (error) {
            s.invio = false;
            s.errore = s.inviate ? `Il blocco ${Math.floor(i / _IMPORT_CSV_BLOCCO) + 1} non è partito (${error.message}). I blocchi prima sono già in coda: riprova da qui.`
                : `Nessuna carta è stata messa in coda (${error.message}): riprova.`;
            _importCsvRender();
            return;
        }
        s.inviate = i + blocco.length;
        s.partite = righe;
        _importCsvRender();
    }
    s.invio = false; s.finito = true;
    _importCsvRender();
    if (typeof insAggiornaPagina === 'function') insAggiornaPagina();
}

function _importCsvPassi(attivo) {
    const passi = ['File', 'Colonne', 'Controllo'];
    return `<div class="csv-passi">${passi.map((p, i) => {
        const n = i + 1;
        const fatto = n < attivo;
        return `<span class="${fatto ? 'fatto' : n === attivo ? 'attivo' : ''}"><b>${fatto ? '<i class="fa-solid fa-check"></i>' : n}</b>${p}</span>`;
    }).join('')}</div>`;
}

function _importCsvRender() {
    const v = document.getElementById('importCsvVista');
    if (!v || !_impCsv) return;
    const s = _impCsv;
    const fermo = _importCsvFermo();
    const esc = (t) => escapeHtml(String(t == null ? '' : t));

    if (!s.tabella) {
        v.innerHTML = `
            <div class="csv-testa">
                <div><span class="page-title">Importa da CSV</span><p>Hai la collezione segnata altrove? Caricala in un colpo solo</p></div>
                ${_importCsvPassi(1)}
            </div>
            <div class="csv-card csv-passo1">
                <div class="csv-drop" ondragover="_importCsvTrascina(event, true)" ondragleave="_importCsvTrascina(event, false)" ondrop="_importCsvRilascia(event)">
                    <i class="fa-solid fa-file-csv"></i>
                    <b>Trascina qui il file CSV</b>
                    <span>oppure</span>
                    <button type="button" class="btn-secondary" onclick="document.getElementById('importCsvFile').click()">Scegli un file</button>
                </div>
                ${s.errore ? `<p class="csv-errore">${esc(s.errore)}</p>` : ''}
                <p class="csv-nota">Va bene un foglio Excel/Google salvato come CSV, e anche il CSV esportato da Bindex. Serve almeno una colonna col nome della carta.</p>
                <div class="csv-azioni-riga">
                    <button type="button" class="btn-secondary" onclick="importCsvScaricaModello()"><i class="fa-solid fa-download"></i> Scarica un modello</button>
                    <button type="button" class="btn-secondary" onclick="importCsvChiudi()">Torna alle impostazioni</button>
                </div>
            </div>`;
        return;
    }

    const intest = s.tabella[0];
    const colonne = intest.map((h, i) => `
        <div class="csv-col">
            <span class="csv-col-file">${esc(h || '(senza nome)')}</span>
            <i class="fa-solid fa-arrow-right"></i>
            <select onchange="_importCsvCambiaColonna(${i}, this.value)" ${fermo ? 'disabled' : ''}>
                ${_IMPORT_CSV_CAMPI.map(([k, et]) => `<option value="${k}"${s.mappa[i] === k ? ' selected' : ''}>${et}</option>`).join('')}
            </select>
        </div>`).join('');
    const seg = (chiave, opzioni) => `<div class="csv-seg">${opzioni.map(([k, et]) =>
        `<button type="button" class="${s[chiave] === k ? 'attivo' : ''}" onclick="_importCsvImposta('${chiave}', '${k}')" ${fermo ? 'disabled' : ''}>${et}</button>`).join('')}</div>`;

    const righe = s.righe || [];
    const n = { ok: 0, gia: 0, avviso: 0, saltata: 0 };
    righe.forEach(r => { n[r.stato]++; });
    const daInviare = _importCsvDaInviare().length;
    const senzaNome = s.mappa.indexOf('nome') < 0;
    const icona = { ok: 'fa-circle-check', gia: 'fa-clone', avviso: 'fa-triangle-exclamation', saltata: 'fa-ban' };
    const MOSTRA = 8;
    const visibili = s.mostraTutte ? righe : righe.slice(0, MOSTRA);
    const tabella = senzaNome
        ? '<p class="csv-errore">Abbina una colonna a "Nome": senza il nome della carta non si può cercare niente.</p>'
        : `<div class="csv-tabella-wrap"><table class="csv-tabella">
            <thead><tr><th></th><th>Nome</th><th>Qtà</th><th>Lingua</th><th>Cond.</th><th>Location</th><th></th></tr></thead>
            <tbody>${visibili.map(r => `
                <tr class="st-${r.stato}${r.stato === 'gia' && s.saltaGia ? ' esclusa' : ''}">
                    <td><i class="fa-solid ${icona[r.stato]}"></i></td>
                    <td class="csv-nome">${esc(r.db.nome || '—')}${r.db.reverse ? ' <small>RH</small>' : ''}${r.db.first_ed ? ' <small>1ª ed.</small>' : ''}${r.db.url_diretto ? ' <i class="fa-solid fa-link" title="Link Cardmarket"></i>' : ''}</td>
                    <td>${r.db.qty}</td>
                    <td>${esc(r.linguaGrezza && r.stato === 'avviso' ? r.linguaGrezza : r.db.lingua)}</td>
                    <td>${esc(r.db.condizione)}</td>
                    <td>${esc(r.db.location || '?')}${r.db.location_secondaria ? ` <small>· 📦 ${esc(r.db.location_secondaria)}</small>` : ''}</td>
                    <td class="csv-nota-riga">${esc(r.nota)}</td>
                </tr>`).join('')}
            </tbody></table></div>
            ${righe.length > MOSTRA ? `<button type="button" class="csv-altre" onclick="_importCsvImposta('mostraTutte', ${!s.mostraTutte})">${s.mostraTutte ? 'Mostra solo le prime' : `… e altre ${righe.length - MOSTRA} righe`}</button>` : ''}
            ${n.gia ? `<label class="csv-salta"><input type="checkbox" ${s.saltaGia ? 'checked' : ''} ${fermo ? 'disabled' : ''} onchange="_importCsvImposta('saltaGia', this.checked)"> <b>Salta i ${n.gia} già presenti</b> — toglila se sono davvero copie in più</label>` : ''}`;

    let piede;
    if (s.invio || s.inviate > 0 || s.finito) {
        const tot = s.totale || daInviare;
        const blocchi = Math.max(1, Math.ceil(tot / _IMPORT_CSV_BLOCCO));
        const bloccoOra = Math.min(blocchi, Math.floor(s.inviate / _IMPORT_CSV_BLOCCO) + (s.finito ? 0 : 1));
        const perc = tot ? Math.round((s.inviate / tot) * 100) : 0;
        piede = `
            <div class="csv-prog">
                <div class="csv-prog-testa"><b>${s.finito ? `In coda: ${s.inviate} carte` : `In coda: ${s.inviate} di ${tot}`}</b><span>${s.finito ? 'fatto' : `blocco ${bloccoOra} di ${blocchi} · da ${_IMPORT_CSV_BLOCCO} righe`}</span></div>
                <div class="pg-barra-track"><div class="pg-barra-fill" style="width:${perc}%"></div></div>
                ${s.errore ? `<p class="csv-errore">${esc(s.errore)}</p><div class="csv-azioni-riga"><button type="button" class="btn-main" onclick="importCsvInvia()"><i class="fa-solid fa-rotate"></i> Riprova da qui</button><button type="button" class="btn-secondary" onclick="importCsvLasciaPerdere()">Lascia perdere le altre</button></div>`
                    : s.finito ? `<p class="csv-nota">Fatto: le trovi in Inserimento, in "Ultimo invio". L'estensione cerca codici e prezzi come sempre.</p><div class="csv-azioni-riga"><button type="button" class="btn-secondary" onclick="importCsvChiudi(); _impCsv = null;">Chiudi</button></div>`
                    : '<p class="csv-nota">Puoi chiudere la pagina: i blocchi già inviati restano in coda. Se un blocco non parte, lo riprovi da qui.</p>'}
            </div>`;
    } else {
        piede = `${s.errore ? `<p class="csv-errore">${esc(s.errore)}</p>` : ''}
            <div class="csv-piede">
                <p class="csv-nota">Finiscono nella stessa coda di Inserimento: l'estensione cerca codici e prezzi come sempre, e le trovi in "Ultimo invio".</p>
                <button type="button" class="btn-secondary" onclick="importCsvIndietro()">Indietro</button>
                <button type="button" class="btn-main" onclick="importCsvInvia()" ${daInviare && !senzaNome ? '' : 'disabled'}><i class="fa-solid fa-file-import"></i> Metti in coda ${daInviare} ${s.tipo === 'sealed' ? (daInviare === 1 ? 'prodotto' : 'prodotti') : (daInviare === 1 ? 'carta' : 'carte')}</button>
            </div>`;
    }

    v.innerHTML = `
        <div class="csv-testa">
            <div><span class="page-title">Importa da CSV</span><p>${esc(s.file)} · ${righe.length} righe lette</p></div>
            ${_importCsvPassi(3)}
        </div>
        <div class="csv-layout">
            <div class="csv-sx">
                <div class="csv-card">
                    <h4>Colonne abbinate</h4>
                    ${colonne}
                    <p class="csv-nota">Riconosciute da sole; puoi cambiarle. Le colonne che mancano prendono il valore di Inserimento (IT, NM, 1, "?").</p>
                </div>
                <div class="csv-card">
                    <h4>Dove vanno</h4>
                    ${seg('dest', [['collezione', 'Collezione'], ['wishlist', 'Wishlist']])}
                    ${seg('tipo', [['carta', 'Carte'], ['sealed', 'Sealed']])}
                </div>
            </div>
            <div class="csv-card csv-dx">
                <div class="csv-controllo-testa"><h4>Controllo</h4>
                    <span><em class="c-ok">${n.ok} pronte</em>${n.gia ? ` <em class="c-gia">${n.gia} già presenti</em>` : ''}${n.avviso ? ` <em class="c-avviso">${n.avviso} da controllare</em>` : ''}${n.saltata ? ` <em class="c-saltata">${n.saltata} saltate</em>` : ''}</span></div>
                ${tabella}
                ${piede}
            </div>
        </div>`;
}

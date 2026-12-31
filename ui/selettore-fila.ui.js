// Carte di fila (23/12/2026): in Inserimento "mez 1-19" compila 19 righe, ognuna con la sua carta del catalogo.
// Tra novembre e dicembre 7 codici su 10 scritti a mano erano numeri di fila dello stesso set. Si può scrivere:
//   mez 1-19 · mez001-mez019 · mez 1 a 19 · ba24 p1-p59 · TK5 1e-30e · tk10 l1-l30 · brs tg1-tg30 · mez 1-5, 8, 12-15
// Legge i codici come il selettore (ui/selettore-carte.ui.js, caricato prima di questo file), che lo chiama quando
// cerca la carta di una riga. Sotto la riga compaiono tutte le carte: si tolgono quelle che non hai e si compila.

const _SEL_FILA_MAX = 100;                                   // righe compilate in una volta
const _SEL_FILA_TRA = /\s*(?:-|–|—|\.{2,}|\s+al?\s+)\s*/gi;  // quello che si scrive tra il primo e l'ultimo numero

function _selFilaPulisci(s) { return String(s || '').toUpperCase().replace(/[\s#.-]+/g, ''); }

// Un pezzo dell'elenco: "mez 1-19" o "mez 8" → { testa, lettera, cifre, da, a }, null se non è scritto così.
// testa = quello che sta prima del numero nel primo pezzo: nei pezzi dopo ("…, 8, 12-15") può mancare.
function _selFilaPezzo(pezzo, testa) {
    const estremo = (s) => /^(.*?)(\d{1,3})([a-z]?)$/i.exec(s.trim());
    const stessa = (scritta, intera) => !scritta || _selFilaPulisci(intera).endsWith(_selFilaPulisci(scritta));
    const unito = (da, a) => {
        const prima = testa ?? da[1];
        if (testa != null && !stessa(da[1], testa)) return null;
        if (a !== da && !stessa(a[1], prima)) return null;
        if (da[3] && a[3] && da[3].toUpperCase() !== a[3].toUpperCase()) return null;
        const zeri = [da[2], a[2]].filter(x => x[0] === '0').map(x => x.length);
        return { testa: prima, lettera: da[3] || a[3], cifre: Math.max(0, ...zeri), da: parseInt(da[2], 10), a: parseInt(a[2], 10) };
    };
    // il trattino può stare anche nella sigla ("30th-P 028-030"): si prova ogni punto, dall'ultimo
    for (const m of [...pezzo.matchAll(_SEL_FILA_TRA)].reverse()) {
        const da = estremo(pezzo.slice(0, m.index)), a = estremo(pezzo.slice(m.index + m[0].length));
        const p = da && a && unito(da, a);
        if (p && p.da > 0 && p.da < p.a) return p;
    }
    const solo = estremo(pezzo);
    const p = solo && unito(solo, solo);
    return p && p.da > 0 ? p : null;
}

// "mez 1-3, 8" → ['mez 1', 'mez 2', 'mez 3', 'mez 8'], come li scriveresti uno per riga. null se non è una fila.
function _selFilaTesti(testo) {
    const pezzi = String(testo || '').trim().replace(/\bdal?\s+(?=[a-z]?\d)/gi, '').split(/\s*[,;+]\s*/).filter(Boolean);
    const testi = new Set();
    let testa = null, lettera = '', cifre = 0;
    for (const pezzo of pezzi) {
        const p = _selFilaPezzo(pezzo, testa);
        if (!p) return null;
        if (testa == null) { if (!/[a-z]/i.test(p.testa)) return null; testa = p.testa; }
        lettera = p.lettera || lettera;
        cifre = Math.max(cifre, p.cifre);
        for (let n = p.da; n <= p.a; n++) testi.add(testa + String(n).padStart(cifre, '0') + lettera);
    }
    return testi.size > 1 ? [...testi] : null;
}

// Le carte della fila, o null se il testo non è una fila di codici dello stesso set ("altaria 74", "sv1-5"): allora
// la riga si legge come sempre. Il risultato ha la forma di quello di _selEsegui, con in più "fila".
async function _selFilaCerca(testo, indice, lingua) {
    const testi = _selFilaTesti(testo);
    if (!testi) return null;
    const letti = testi.slice(0, 999).map(t => ({ testo: t, q: _selLeggiTesto(t, indice, lingua) }));
    const q = letti[0].q, set = q.codici.join('+');
    if (!letti.every(x => (x.q.preciso || x.q.aMeta || x.q.dalNome) && x.q.numero != null && !x.q.nome && x.q.codici.join('+') === set)) return null;
    const linguaSet = _SEL_LINGUA_SET[String(lingua || '').toUpperCase()] || 'INT';
    const esito = { carte: [], trovate: 0, errore: false, fuoriCatalogo: null, poco: false, sigle: null, linguaSet, q };
    const fila = esito.fila = { voci: [], mancano: [], troppe: letti.length > _SEL_FILA_MAX ? letti.length : 0, lingue: null, quale: null, sigla: q.codici[0] };
    // "pa 1-20", "evoluzioni 1-20": prima si sceglie il set tra le proposte (ui/selettore-completa.ui.js)
    if ((q.aMeta || q.dalNome) && q.codici.length > 1) { fila.quale = q.codici; return esito; }
    if (fila.troppe) return esito;
    let sigle;
    if (q.linguaSigla || q.siglaCardmarket) {
        const voci = ricercaIndiceVociDelCodice(_selRic, set, q.linguaSigla || lingua);
        const inBindex = [...voci.values()].map(g => ricercaIndiceTerne(_selRic, g).map(t => t.sigla)).filter(l => l.length);
        if (!inBindex.length) { _selFilaDalCatalogo(letti, q, voci, fila); return esito; }
        // "sv03 1-5": Bindex ha quell'espansione con un'altra sigla (OBF). Se il codice vale per due, si legge come sempre
        sigle = inBindex[0].filter(s => inBindex.every(l => l.includes(s))).slice(0, 1);
        if (!sigle.length) return null;
    } else {
        const scritte = q.famiglia ? (indice.famiglie[q.famiglia] || []).filter(c => q.codici.includes(c)) : q.codici;
        if (q.famiglia && scritte.length !== 1) return null;       // "ba p1-p20": manca l'anno
        sigle = _selSiglePerCodici(scritte, linguaSet, indice);
    }
    if (!sigle.length) return null;
    if (sigle.length > 1) { fila.lingue = sigle.map(s => s.split('@')[1] || 'INT'); return esito; }
    esito.sigle = sigle;
    const carte = await _selFilaCarteDelSet(sigle[0]);
    if (!carte) { esito.errore = true; return esito; }
    for (const x of letti) {
        const sue = carte.filter(c => _selFilaCombacia(c, x.q)), basi = sue.filter(c => c.base);
        if (!basi.length) { fila.mancano.push(x.testo); continue; }
        // supplementi ("xpre 1-20") e carte con più versioni alla pari: la riga si compila col codice e si sceglie lì
        const chiara = basi.length === 1 && !x.q.supplemento && _selVersioneChiara({ carte: sue }, basi[0]);
        const codici = new Set(basi.map(c => _selFilaCodice(c, x.q)));
        fila.voci.push({ testo: chiara || codici.size > 1 ? x.testo : [...codici][0], carta: basi[0], daScegliere: !chiara });
    }
    return esito;
}

// Le carte del set, null se la lettura non riesce. L'ultimo letto resta da parte: mentre scrivi "mez 1-19" la ricerca
// parte più volte.
let _selFilaSet = { sigla: null, carte: null, quando: 0 };
async function _selFilaCarteDelSet(sigla) {
    if (_selFilaSet.sigla === sigla && Date.now() - _selFilaSet.quando < 10 * 60000) return _selFilaSet.carte;
    const { data, error } = await catalogoCarteDiSet(sigla);
    if (error) { console.warn('[selettore carte] carte di fila:', error.message); return null; }
    const carte = _selRighePerPagine(data || []).map(_selCarta);
    _selFilaSet = { sigla, carte, quando: Date.now() };
    return carte;
}

// Il codice di una riga da scegliere, scritto come lo trova l'estensione se la salvi così: "XPRE 001", "MEP 083".
function _selFilaCodice(c, q) {
    if (q.supplemento) return `${q.supplemento === 'PR' ? 'PR ' : 'X'}${q.codici[0]} ${String(q.numero).padStart(3, '0')}`;
    return `${c.siglaVista} ${_selCodiceSenzaSigla(c) || c.numeroTesto}`;
}

// Una carta del set è quella scritta: icona delle Battle Academy, codice del kit, set d'origine delle raccolte promo
// ("boo24 pal 050") o il numero stampato.
function _selFilaCombacia(c, q) {
    if (q.icona) return _selChiaveCodice(c.codice) === _selChiaveCodice(q.icona);
    if (q.codiceCarta) return c.codice === q.codiceCarta;
    if (q.serie) return _selAltreSigle(q.serie).some(s => _selChiaveCodice(c.codice) === _selChiaveCodice(s + ' ' + q.numero));
    if (q.famiglia === 'CC') return c.numero === q.numero;       // "cel-cc 1-25": i numeri stampati non sono di fila
    return _selNumeroDellaCarta(c) === q.numero;
}

// Espansioni che Bindex non ha ("m7 1-40"): i numeri che il catalogo non conosce si compilano lo stesso, il set può
// essere incompleto. Il testo è scritto come lo cerca l'estensione ("M7 030").
function _selFilaDalCatalogo(letti, q, voci, fila) {
    for (const x of letti) {
        const g = voci.get(String(x.q.numero));
        const carta = g != null ? _selCartaSoloCatalogo({ ...ricercaIndiceVoce(_selRic, g), g }, x.q) : null;
        const numero = q.linguaSigla && q.linguaSigla !== 'IT' ? String(x.q.numero).padStart(3, '0') : x.q.numero;
        fila.voci.push({ testo: carta ? _selTestoCoda(carta) : `${q.siglaCardmarket || q.codici[0]} ${numero}`, carta, daScegliere: !carta });
    }
}

// ───────────────────────── pannello ─────────────────────────

// ['ba24 p5', 'ba24 p19', 'ba24 p20'] → "p5, p19, p20"
function _selFilaMancano(testi) {
    const corti = testi.map(t => t.trim().split(/\s+/).pop());
    return corti.length > 12 ? corti.slice(0, 11).join(', ') + ` e altre ${corti.length - 11}` : corti.join(', ');
}

function _selFilaBottone(fila) {
    const n = fila.voci.filter(v => !v.tolta).length;
    return `<i class="fa-solid fa-list-ol"></i> Compila ${n} rig${n === 1 ? 'a' : 'he'}`;
}

function _selFilaPannelloHtml(esito) {
    const f = esito.fila, sigla = escapeHtml(f.sigla);
    if (f.troppe) return { testa: `<span>Sono ${f.troppe} carte: se ne compilano al massimo ${_SEL_FILA_MAX} alla volta.</span>`, corpo: '' };
    if (f.quale) return { testa: `<span>Di quale set? <b>${f.quale.slice(0, 4).map(escapeHtml).join('</b>, <b>')}</b>${f.quale.length > 4 ? '…' : ''}: scegli qui sopra e compilo le righe.</span>`, corpo: '' };
    if (f.lingue) return { testa: `<span><b>${sigla}</b> c'è in più lingue (${escapeHtml(f.lingue.join(', '))}): scegli la lingua della riga.</span>`, corpo: '' };
    const manca = f.mancano.length ? `<div class="sel-altre">Bindex non ha ${escapeHtml(_selFilaMancano(f.mancano))}: se le hai scrivile una per riga, le cerca l'estensione.</div>` : '';
    if (!f.voci.length) return { testa: `<span>Nessuna carta di <b>${sigla}</b> con questi numeri.</span>`, corpo: manca };
    const n = f.voci.length;
    return {
        testa: `<span><b>${n} cart${n === 1 ? 'a' : 'e'}</b> per “${escapeHtml(esito.testo)}” · tocca quelle che non hai per toglierle<span class="ins-solo-pc"> · Invio compila le righe</span></span>`,
        azione: `<button type="button" class="sel-compila" onclick="selFilaCompila()"${f.voci.some(v => !v.tolta) ? '' : ' disabled'}>${_selFilaBottone(f)}</button>`,
        corpo: `<div class="sel-griglia sel-fila">${f.voci.map(_selFilaTesseraHtml).join('')}</div>${manca}`,
    };
}

function _selFilaTesseraHtml(v, i) {
    const c = v.carta;
    const nota = !c ? 'non è nel catalogo: la cerca l\'estensione' : v.daScegliere ? 'più versioni: la scegli nella riga' : c.soloCatalogo ? 'non ancora in Bindex: la cerca l\'estensione' : '';
    return `
        <button type="button" class="sel-carta${v.tolta ? ' sel-tolta' : ''}" onclick="selFilaTogli(${i})" aria-pressed="${v.tolta ? 'false' : 'true'}">
            ${_selMiniaturaHtml(c && c.immagine, 160)}
            <span class="sel-testo">
                <b>${escapeHtml(c ? c.nome || '(senza nome)' : v.testo)}</b>
                <span class="sel-cod">${escapeHtml(c ? _selCodiceVisibile(c) : '')}</span>
                ${nota ? `<span class="sel-nolink">${nota}</span>` : ''}
            </span>
            <i class="fa-solid fa-check sel-fila-si" aria-hidden="true"></i>
        </button>`;
}

function selFilaTogli(i) {
    const tr = _selRigaDelPannello();
    const fila = tr && tr._selEsito && tr._selEsito.fila;
    if (!fila || !fila.voci[i]) return;
    fila.voci[i].tolta = !fila.voci[i].tolta;
    const pannello = tr.nextElementSibling, tessera = pannello.querySelectorAll('.sel-fila .sel-carta')[i];
    tessera?.classList.toggle('sel-tolta', fila.voci[i].tolta);
    tessera?.setAttribute('aria-pressed', fila.voci[i].tolta ? 'false' : 'true');
    const bottone = pannello.querySelector('.sel-compila');
    if (bottone) { bottone.innerHTML = _selFilaBottone(fila); bottone.disabled = !fila.voci.some(v => !v.tolta); }
    selRiepilogo();
}

// ───────────────────────── righe ─────────────────────────

// La riga della fila diventa la prima carta, le altre si aggiungono subito sotto con la stessa lingua, condizione,
// quantità, location e note. Restituisce quante righe ha compilato.
async function selFilaCompila(tr = _selRigaDelPannello()) {
    const fila = tr && tr._selEsito && tr._selEsito.fila;
    const voci = fila ? fila.voci.filter(v => !v.tolta) : [];
    if (!voci.length || tr.dataset.blocco) return 0;
    const scritto = _selInput(tr).value, tipo = tr._selEsito.q;
    // carte che Bindex non ha ma il catalogo sì: col link, se c'è (una lettura per espansione)
    await Promise.all(voci.filter(v => v.carta && v.carta.soloCatalogo).map(async v => {
        const trovato = ricercaDettagliLink(await _selDettagliSolo(v.carta));
        if (trovato) v.carta = { ...v.carta, sigla: v.carta.siglaVista || 'catalogo', link: trovato.link, immagine: trovato.foto || v.carta.immagine };
    }));
    if (!tr.isConnected || tr.dataset.blocco || _selInput(tr).value !== scritto) return 0;     // nel frattempo hai cambiato la riga
    const lingua = tr.querySelector('td:nth-child(2) select');
    const comune = {
        lang: lingua.value, cond: tr.querySelector('td:nth-child(3) select').value,
        rev: tr.querySelector('td:nth-child(4) input').checked, first: tr.querySelector('td:nth-child(5) input').checked,
        sig: tr.querySelector('td:nth-child(6) input').checked, qty: tr.querySelector('.qty-input').value,
        loc: tr.querySelector('td:nth-child(8) select').value, loc2: tr.querySelector('td.ins-td-loc2 select')?.value || '',
        notes: tr.querySelector('td.ins-td-note input').value,
    };
    // le hai già viste tutte qui sopra: righe compatte, come quelle scelte a mano
    const blocco = (v) => (v.carta && v.carta.sigla && !v.daScegliere ? _selDatiBlocco(v.carta, { testo: v.testo }) : null);
    _selChiudiPannello();
    clearTimeout(tr._selTimer);
    const corpo = document.getElementById('entryTableBody');
    let ultima = tr;
    voci.forEach((v, i) => {
        const b = blocco(v);
        // una carta giapponese, coreana o cinese porta la lingua della riga, se non l'hai scelta tu (come _selBlocca)
        const lang = (!lingua.dataset.manuale && _SEL_LINGUA_RIGA[v.carta ? v.carta.lingua : tipo.linguaSigla]) || comune.lang;
        if (!i) {
            tr._selEsito = null;
            tr._selGiro = (tr._selGiro || 0) + 1;
            _selInput(tr).value = v.testo;
            lingua.value = lang;
            if (b) selMostraBlocco(tr, b);
            _insSommario(tr);
            return;
        }
        addNewEntryRow({ ...comune, lang, name: v.testo, blocco: b });
        const nuova = corpo.lastElementChild;
        if (lingua.dataset.manuale) nuova.querySelector('td:nth-child(2) select').dataset.manuale = '1';
        ultima.after(nuova);
        ultima = nuova;
    });
    let vuota = corpo.lastElementChild;
    if (_selInput(vuota)?.value.trim()) { addNewEntryRow(); vuota = corpo.lastElementChild; }
    saveEntryDraft();
    _selInput(vuota)?.focus();
    _selFilaProposte();
    return voci.length;
}

// Le righe compilate ancora da scegliere mostrano le loro proposte ("3 carte possibili · scegli"), quattro alla volta.
async function _selFilaProposte() {
    const righe = _selRigheDati().filter(tr => !tr.dataset.blocco && !tr._selEsito && _selInput(tr)?.value.trim());
    for (let i = 0; i < righe.length; i += 4) {
        await Promise.all(righe.slice(i, i + 4).map(tr => _selAggiornaRiga(tr, { mostra: false }).catch(() => null)));
    }
}

// Invio nel campo: se hai scritto una fila la compila, anche prima che compaiano le carte. true se ci pensa lei.
function selFilaDaTastiera(tr) {
    const testo = tr ? _selInput(tr)?.value : '';
    if (!testo || tr.dataset.blocco || !_selFilaTesti(testo)) return false;
    clearTimeout(tr._selTimer);
    _selAggiornaRiga(tr).then(esito => {
        if (esito && esito.fila) { if (esito.fila.voci.length) selFilaCompila(tr); return; }
        // non era una fila: Invio fa quello di sempre
        const dopo = _selRigheDati()[_selRigheDati().indexOf(tr) + 1];
        if (document.activeElement === _selInput(tr)) _selInput(dopo)?.focus();
    });
    return true;
}

// Salva con una fila non ancora compilata: prima si compilano le righe e si guardano, poi si salva di nuovo.
// Restituisce l'avviso da mostrare al posto del salvataggio, '' se non c'erano file da compilare.
let _selFilaAvviso = { testo: '', quando: 0 };
async function selFilaPrimaDiSalvare() {
    let compilate = 0;
    for (const tr of _selRigheDati()) {
        if (tr.dataset.blocco || !_selFilaTesti(_selInput(tr)?.value)) continue;
        const esito = await _selAggiornaRiga(tr, { mostra: false });
        if (!esito || !esito.fila || tr._selEsito !== esito) continue;
        if (esito.errore) return 'Il catalogo non risponde: riprova tra poco, o scrivi le carte una per riga';
        const fatte = await selFilaCompila(tr);
        if (!fatte) { _selMostraPannello(tr, esito); return `“${esito.testo}” non si può compilare così: guarda sotto la riga`; }
        compilate += fatte;
    }
    if (compilate) _selFilaAvviso = { testo: `Ho compilato ${compilate} righ${compilate === 1 ? 'a' : 'e'}: controllale e premi di nuovo Salva`, quando: Date.now() };
    // doppio click su Salva: il secondo non deve inviare le righe appena compilate
    return Date.now() - _selFilaAvviso.quando < 700 ? _selFilaAvviso.testo : '';
}

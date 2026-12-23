// Selettore carte: mentre scrivi nell'Inserimento propone le carte del catalogo (set_carte) con la
// miniatura; quella scelta resta "bloccata" sulla riga e va in coda col link diretto di Cardmarket.
// In più "Indovino la tua carta" (ricerca guidata) usata anche da Carte con problemi.
// Se la ricerca sul DB non c'è ancora (sql/132 non eseguita) il selettore resta spento e
// l'Inserimento funziona come prima.

const _SEL_FAMIGLIE = {
    BOO: { nome: 'BOO', lungo: 'BOO (Trick or Trade)', parole: /\btrick\s*or\s*trade\b/gi, aiuto: 'Masterset a parte (BOO, BOO23, BOO24…), solo in inglese.' },
    PPS: { nome: 'PPS', lungo: 'PPS (bustine premio)', parole: /\bprize\s*pack\b/gi, aiuto: 'Masterset a parte per ogni serie PPS.' },
    BA:  { nome: 'Battle Academy', lungo: 'Battle Academy', parole: /\bbattle\s*academy\b/gi, aiuto: 'In basso a destra hanno un piccolo Pokémon con un numero: conta quello, non il numero del set.' },
    MCD: { nome: "McDonald's", lungo: "McDonald's", parole: /\bmc\s*donald(?:'?s)?\b/gi, aiuto: "Promo McDonald's: un masterset per anno." },
    WCD: { nome: 'WCD', lungo: 'WCD (mazzi dei Mondiali)', parole: /\bworld\s*championships?(?:\s*decks?)?\b/gi, aiuto: 'Mazzi dei Mondiali: masterset a parte per anno.' },
    TK:  { nome: 'Trainer Kit', lungo: 'Trainer Kit', parole: /\btrainer\s*kit\b/gi, aiuto: 'Non serve sapere né il kit né il mazzo.' },
    MFB: { nome: 'My First Battle', lungo: 'My First Battle', parole: /\bmy\s*first\s*battle\b/gi, aiuto: 'Mazzi per bambini col logo in basso a destra: un masterset per mazzo.' },
};
const _SEL_LINGUA_SET = { JP: 'JP', KOR: 'KOR', CHN: 'CHN', 'CHN-T': 'CHN-T' };
const _SEL_LINGUA_RIGA = { JP: 'JP', KOR: 'KOR', CHN: 'CHN', 'CHN-T': 'CHN-T' };
const _SEL_ATTESA_MS = 260;

let _selSpento = false;      // true se il DB non ha la ricerca: niente suggerimenti, tutto come prima
let _selSigle = null;        // sigle note, lette una volta da set_espansioni
let _selUltimoTocco = 0;     // ultimo tocco dentro il pannello (per non bloccare da soli mentre scegli)

// ───────────────────────── sigle note ─────────────────────────

async function _selCaricaSigle() {
    if (_selSigle) return _selSigle;
    const righe = (typeof setEspansioniLeggiTutte === 'function' ? await setEspansioniLeggiTutte() : null) || [];
    const codici = new Map();
    righe.forEach(r => {
        if (!r.sigla) return;
        const codice = String(r.sigla).split('@')[0].toUpperCase();
        if (!codici.has(codice)) codici.set(codice, []);
        codici.get(codice).push({ sigla: r.sigla, lingua: r.lingua || 'INT', totale: r.carte_totali || null });
    });
    const famiglie = {};
    Object.keys(_SEL_FAMIGLIE).forEach(f => {
        const re = f === 'MFB' ? /^MFB/ : new RegExp('^' + f + '(?:\\d|$)');
        famiglie[f] = [...codici.keys()].filter(c => re.test(c));
    });
    const indice = { codici, famiglie };
    if (righe.length) _selSigle = indice;
    return indice;
}

function _selCodiceAttaccato(P, indice) {
    for (let i = P.length - 1; i >= 2; i--) {
        const testa = P.slice(0, i).replace(/-$/, '');
        const coda = P.slice(i);
        if (/^\d{1,4}$/.test(coda) && parseInt(coda, 10) > 0 && indice.codici.has(testa)) return { codice: testa, numero: parseInt(coda, 10) };
    }
    return null;
}

// Numeri come sono stampati sulle carte, oltre a "8/12" e "054" (23/12/2026):
//   TG10/TG30, GG38/GG70, SV045/SV122, RC5/RC25   serie speciale dentro un'espansione (BRS-TG, CRZ-GG, SHF-SV)
//   013/XY-P, 192/S-P                             promo giapponesi: al posto del totale c'è la sigla
//   SM126, SWSH090, XY152                         promo internazionali: la sigla è attaccata al numero
//   BRSTG10                                       il codice di Cardmarket
// Restituisce { numero, totale, serie, codici } o null. "codici" può contenere sigle che Bindex non ha:
// le usa la ricerca a punti sui file del catalogo.
const _SEL_SERIE = 'TG|GG|SV|RC|CC|SL|SH|RT|H';
const _SEL_RE_SERIE_TOTALE = new RegExp('^(' + _SEL_SERIE + ')0*(\\d{1,3})[A-Z]?/(?:\\1)?0*(\\d{1,3})$');
const _SEL_RE_SERIE = new RegExp('^(?:(?!SV)(' + _SEL_SERIE + ')0*(\\d{1,3})|(SV)(0\\d\\d|1[01]\\d|12[0-2]))$');   // "SV10" è un set giapponese
const _SEL_RE_SERIE_CODICE = /^([A-Z][A-Z0-9]{1,3})-?(TG|GG|SV)0*(\d{1,3})(?:\/(?:\2)?0*(\d{1,3}))?$/;
const _SEL_RE_PROMO_ASIA = /^0*(\d{1,3})[A-Z]?\/([A-Z]{1,4})(-?)P$/;
const _SEL_RE_PROMO = /^(SWSH|HGSS|SM|XY|BW|DP)0*(\d{1,3})[A-Z]?$/;

// conSV = nel testo c'è anche la sigla del set con i tesori ("shf sv15"): allora "SV15" è il numero, non il set.
// conNumero = nel testo c'è un altro numero ("sm12 100"): allora "SM12" è un'espansione, non la promo n. 12.
function _selNumeroStampato(P, indice, conSV, conNumero) {
    let m = P.match(_SEL_RE_SERIE_TOTALE);
    if (m) return { serie: m[1], numero: parseInt(m[2], 10), totale: parseInt(m[3], 10), codici: [] };
    m = P.match(_SEL_RE_PROMO_ASIA);
    if (m) {
        const conTrattino = m[2] + '-P', senza = m[2] + 'P';
        const codice = m[3] || indice.codici.has(conTrattino) || !indice.codici.has(senza) ? conTrattino : senza;
        return { serie: null, numero: parseInt(m[1], 10), totale: null, codici: [codice] };
    }
    m = P.match(/^0*(\d{1,3})[A-Z]\/(\d{1,4})$/);          // "85a/100", seconda stampa dello stesso numero
    if (m) return { serie: null, numero: parseInt(m[1], 10), totale: parseInt(m[2], 10), codici: [] };
    m = conSV && P.match(/^SV0*(\d{1,3})$/);
    if (m) return { serie: 'SV', numero: parseInt(m[1], 10), totale: null, codici: [] };
    if (indice.codici.has(P)) return null;                    // "SM10", "SV3": è la sigla di un set
    m = P.match(_SEL_RE_SERIE_CODICE);
    if (m && indice.codici.has(m[1] + '-' + m[2])) return { serie: m[2], numero: parseInt(m[3], 10), totale: m[4] ? parseInt(m[4], 10) : null, codici: [m[1]] };
    m = P.match(_SEL_RE_SERIE);
    if (m) return { serie: m[1] || m[3], numero: parseInt(m[2] || m[4], 10), totale: null, codici: [] };
    m = !conNumero && P.match(_SEL_RE_PROMO);
    if (m && indice.codici.has(m[1] + 'P')) {
        // "XY12" può essere anche la carta n. 12 del set XY scritta attaccata: tutte e due, si sceglie
        const numero = parseInt(m[2], 10);
        const set = (indice.codici.get(m[1]) || []).some(v => !v.totale || numero <= v.totale);
        return { serie: null, numero, totale: null, codici: set ? [m[1] + 'P', m[1]] : [m[1] + 'P'] };
    }
    return null;
}

// "PAL IT 054/193": sulle carte da Scarlatto e Violetto tra sigla e numero c'è la lingua, che non è un nome.
function _selTogliLinguaStampata(pezzi, indice) {
    return pezzi.filter((x, i) => !(i > 0 && /^(?:EN|IT|FR|DE|ES|PT)$/i.test(x) && /^\d/.test(pezzi[i + 1] || '')
        && indice.codici.has(pezzi[i - 1].toUpperCase().replace(/^[#(\[]+/, ''))));
}

// "jigglypuff 8", "svi 054", "PAL054", "zubat tk 11", "8/12", "TG10/TG30", "013/XY-P" → cosa cercare nel catalogo.
function _selLeggiTesto(testo, indice) {
    let t = ' ' + String(testo || '') + ' ';
    Object.entries(_SEL_FAMIGLIE).forEach(([f, d]) => { t = t.replace(d.parole, ' ' + f + ' '); });
    t = t.replace(/\b(TG|GG)\s+(\d{1,2})\b/gi, '$1$2');       // "tg 10" = "tg10"
    const q = { nome: null, numero: null, totale: null, codici: [], famiglia: null, icona: null, alternativa: null, alternativaSempre: false, preciso: false, serieStampata: null };
    const parole = [];          // le parole del nome
    const tutte = [];           // parole e sigle nell'ordine in cui le hai scritte
    const sigleScritte = [];    // le sigle scritte staccate ("mew", "pal")
    const sigleInTesta = [];    // quelle scritte prima di ogni altra parola
    const pezzi = _selTogliLinguaStampata(t.split(/[\s,;]+/).filter(Boolean), indice);
    const conSV = pezzi.some(x => indice.codici.has(x.toUpperCase() + '-SV'));
    const conNumero = pezzi.some(x => /^[#(\[]*\d{1,4}(?:\/\d{1,4})?[)\].]*$/.test(x));
    pezzi.forEach(pezzo => {
        const P = pezzo.toUpperCase().replace(/^[#(\[]+|[)\].]+$/g, '');
        if (!P) return;
        const m = P.match(/^(\d{1,4})\/(\d{1,4})$/);
        if (m) { if (parseInt(m[1], 10) > 0) q.numero = parseInt(m[1], 10); q.totale = parseInt(m[2], 10) || null; return; }
        if (/^\d{1,4}$/.test(P)) { if (parseInt(P, 10) > 0) q.numero = parseInt(P, 10); return; }
        const stampato = _selNumeroStampato(P, indice, conSV, conNumero);
        if (stampato && stampato.numero > 0) {
            q.numero = stampato.numero;
            if (stampato.totale) q.totale = stampato.totale;
            q.serieStampata = stampato.serie;
            stampato.codici.forEach(c => { if (!q.codici.includes(c)) q.codici.push(c); });
            return;
        }
        const famiglia = (P.match(/^(BOO|PPS|WCD|BA|MFB|MCD|TK)(?=\d|$)/) || [])[1];
        // "boo" da solo è la famiglia (non sai l'anno), anche se il Trick or Trade 2022 ha proprio la sigla BOO
        if (famiglia && P === famiglia) { q.famiglia = famiglia; return; }
        if (indice.codici.has(P)) {
            // "boo24", "mcd16": un set di una famiglia promo, scritto con l'anno
            if (famiglia && (indice.famiglie[famiglia] || []).includes(P)) { q.famiglia = famiglia; q.codici.push(P); return; }
            q.codici.push(P); sigleScritte.push(pezzo); tutte.push(pezzo);
            if (!parole.length) sigleInTesta.push(P);
            return;
        }
        if (famiglia && /^[A-Z]+\d{0,2}$/.test(P)) { q.famiglia = famiglia; return; }
        const attaccato = _selCodiceAttaccato(P, indice);
        if (attaccato) { q.codici.push(attaccato.codice); q.numero = attaccato.numero; return; }
        // "a42": l'icona delle Battle Academy (lettera del mazzo + numero), anche senza scrivere "ba".
        // Nel catalogo le lettere sono A, C e P (28/11). "p26" vale come icona solo dopo "ba":
        // da sola potrebbe essere altro.
        if ((/^[A-D]\d{1,3}$/.test(P) || (q.famiglia === 'BA' && /^P\d{1,3}$/.test(P))) && (q.famiglia === 'BA' || (indice.famiglie.BA || []).length)) { q.famiglia = 'BA'; q.icona = P; q.numero = parseInt(P.slice(1), 10); return; }
        parole.push(pezzo); tutte.push(pezzo);
    });
    // "p26 ba": la "ba" scritta dopo l'icona del mazzo Pikachu
    if (q.famiglia === 'BA' && !q.icona) {
        const i = parole.findIndex(x => /^p\d{1,3}$/i.test(x));
        if (i >= 0) {
            q.icona = parole[i].toUpperCase();
            q.numero = parseInt(q.icona.slice(1), 10);
            tutte.splice(tutte.indexOf(parole[i]), 1);
            parole.splice(i, 1);
        }
    }
    // "TG10": in Bindex le serie speciali sono espansioni a parte. Con la sigla ("brs tg10") una sola,
    // senza ("houndoom TG10/TG30": sulla carta la sigla non c'è) tutte quelle con le TG.
    if (q.serieStampata) {
        const serie = [...indice.codici.keys()].filter(c => c.endsWith('-' + q.serieStampata));
        const scritte = serie.filter(c => q.codici.some(x => c === x || c.startsWith(x + '-')));
        if (scritte.length) q.codici = scritte;
        else if (serie.length) {
            // "mew GG10/GG70": il set MEW non ha le GG, "mew" è il nome
            if (q.codici.length) parole.splice(0, parole.length, ...tutte);
            q.codici = serie;
        }
        q.soloIndice = !q.codici.some(c => serie.includes(c));     // RC, H, SL…: Bindex non le ha, le cerca solo l'indice
    }
    const pulisci = (lista) => lista.join(' ').toLowerCase().replace(/[%_\\"()\[\]]/g, ' ').replace(/\s+/g, ' ').trim();
    // Senza numero, una sigla scritta per prima ("mew", "mew ex") è più facilmente l'inizio di un nome;
    // dopo un nome ("pikachu pal") è il set.
    if (q.numero == null && !q.famiglia && sigleInTesta.length) {
        q.codici = q.codici.filter(c => !sigleInTesta.includes(c));
        q.nome = pulisci(tutte.filter(x => parole.includes(x) || sigleInTesta.includes(x.toUpperCase()))) || null;
        return q;
    }
    q.nome = pulisci(parole) || null;
    // "tyranitar ex 66": EX è anche il set Expedition, ma dopo un nome di solito è la sigla della carta.
    // Si cercano tutti e due e non si blocca niente da solo.
    const soloSuffisso = parole.length > 0 && q.codici.length > 0 && q.codici.every(c => _SEL_SUFFISSI.has(c));
    // "mew 8" può essere il set MEW n. 8 oppure un Mew col numero 8: si cercano tutti e due.
    // "mew ex 232" (il set MEW non arriva a 232): se nel set non c'è niente, si riprova come nome.
    if (q.codici.length && q.numero != null && !q.famiglia && !q.serieStampata && sigleScritte.length === q.codici.length && sigleScritte.every(x => /^[A-Za-z]+$/.test(x))) {
        q.alternativa = pulisci(tutte) || null;
        q.alternativaSempre = !parole.length || soloSuffisso;
    }
    // Preciso = basta a indicare una carta sola: "svi 054", "mcd16 8", "boo24 pal 050", ma anche
    // "boo pal 050" e "ba a42" (famiglia + set d'origine o icona + numero, senza sapere l'anno).
    const dellaFamiglia = q.famiglia ? q.codici.filter(c => (indice.famiglie[q.famiglia] || []).includes(c)) : [];
    const origine = q.famiglia ? q.codici.filter(c => !dellaFamiglia.includes(c)) : [];
    q.serie = origine.length === 1 ? origine[0] : null;
    q.preciso = q.numero != null && (q.famiglia
        ? (dellaFamiglia.length === 1 || !!q.serie || !!q.icona)
        : q.codici.length === 1 && !soloSuffisso);
    return q;
}

function _selSiglePerCodici(codici, linguaSet, indice) {
    const sigle = [];
    codici.forEach(c => {
        const voci = indice.codici.get(c) || [];
        const dellaLingua = voci.filter(v => v.lingua === linguaSet);
        (dellaLingua.length ? dellaLingua : voci).forEach(v => sigle.push(v.sigla));
    });
    return sigle;
}

// ───────────────────────── carte del catalogo ─────────────────────────

function _selNumeroTesto(numero, uscita, sigla) {
    const s = String(sigla || '').split('@')[0];
    // Su Cardmarket il numero ha tre cifre dai set di metà 2021 in poi (CRE 045); prima no (HS 72),
    // e mai per McDonald's e Trainer Kit.
    const treCifre = uscita && String(uscita) >= '2021-06-01' && !/^(?:MCD|TK|B\d)/.test(s);
    return treCifre ? String(numero).padStart(3, '0') : String(numero);
}

function _selEtichettaVariante(variante) {
    const v = String(variante || '');
    if (!v || v === 'normale' || v === 'reverse') return '';
    if (v === 'reverse-pokeball') return 'Poké Ball';
    if (v === 'reverse-masterball') return 'Master Ball';
    return v.replace(/^(?:normale|reverse)-/, '').replace(/-/g, ' ');
}

function _selCarta(r) {
    const siglaVista = String(r.sigla || '').split('@')[0];
    const numeroTesto = _selNumeroTesto(r.numero, r.data_uscita, r.sigla);
    const link = r.cardmarket_url || (r.cardmarket_id ? 'https://www.cardmarket.com/it/Pokemon/Products?idProduct=' + r.cardmarket_id : null);
    // la stessa carta può esserci più volte (mazzi diversi dei WCD, holo e non holo delle PPS, timbri delle
    // promo giapponesi): V1, V2… come nel nome della pagina Cardmarket ("Dedenne-V5-XY-P013", "Cofagrigus-V2")
    const v = (/-V(\d+)(?:-[^/]*)?$/.exec(r.cardmarket_url || '') || [])[1];
    return {
        sigla: r.sigla, siglaVista, numero: r.numero, numeroTesto, variante: r.variante || 'normale',
        nome: r.nome || '', immagine: r.immagine || null, link,
        setNome: r.set_nome || siglaVista, lingua: r.lingua || 'INT',
        base: r.base !== false, versioni: r.versioni || 1, carteBase: r.carte_base ?? null,
        versione: _selEtichettaVariante(r.variante) || (v ? 'V' + v : ''),
        codice: r.codice || null,      // masterset promo: "PAL 050" in BOO24, "A42" in BA24
    };
}

// Il numero stampato: è in fondo al codice ("BTV 011"), nei set asiatici "numero" è la posizione nell'elenco.
function _selNumeroDellaCarta(c) {
    return parseInt((/(\d+)[A-Za-z]?$/.exec(c.codice || '') || [])[1], 10) || c.numero;
}

// Nei set asiatici il codice comincia già con la sigla ("BTV 011"): non si ripete.
function _selCodiceSenzaSigla(c) {
    const sigla = String(c.siglaVista || '').toUpperCase() + ' ';
    return c.codice && c.codice.toUpperCase().startsWith(sigla) ? c.codice.slice(sigla.length) : c.codice;
}

function _selCodiceVisibile(c) {
    if (c.codice) return `${c.siglaVista} · ${_selCodiceSenzaSigla(c)}`;
    // serie speciali: come sulla carta ("BRS · TG10/TG30", "SHF · SV045/SV122"), non "BRS-TG · 010/30"
    const s = /^(.+)-(TG|GG|SV)$/.exec(c.siglaVista || '');
    if (s && c.numero && c.carteBase) return `${s[1]} · ${s[2]}${String(c.numero).padStart(String(c.carteBase).length, '0')}/${s[2]}${c.carteBase}`;
    return `${c.siglaVista} · ${c.numeroTesto}${c.carteBase ? '/' + c.carteBase : ''}`;
}

// Il testo che va in coda: nome + codice come lo scriveresti a mano (serve se il link manca).
function _selTestoCoda(c) {
    return `${c.nome ? c.nome + ' ' : ''}${c.siglaVista} ${_selCodiceSenzaSigla(c) || c.numeroTesto}`.trim();
}

async function _selChiama(parametri) {
    if (_selSpento || typeof catalogoCerca !== 'function') return { carte: [], trovate: 0, errore: true };
    const { data, error } = await catalogoCerca(parametri);
    if (error) {
        // funzione non ancora sul DB (sql/132): si spegne e non si riprova a ogni tasto
        if (error.code === 'PGRST202' || error.code === '42883' || /catalogo_cerca/.test(error.message || '')) _selSpento = true;
        console.error('[selettore carte] ricerca nel catalogo:', error.message);
        return { carte: [], trovate: 0, errore: true };
    }
    const righe = data || [];
    return { carte: righe.map(_selCarta), trovate: righe.length ? Number(righe[0].trovate) || righe.length : 0, errore: false };
}

function _selChiaveCodice(codice) {
    return String(codice || '').toUpperCase().replace(/[\s\-_]/g, '').replace(/^(.*?)0*(\d+)$/, '$1$2');
}

// q = quello che esce da _selLeggiTesto (o dal modulo di Indovino); linguaRiga = IT, EN, JP…
async function _selEsegui(q, linguaRiga, indice, { limite = 12, conIndice = false } = {}) {
    const linguaSet = _SEL_LINGUA_SET[String(linguaRiga || '').toUpperCase()] || 'INT';
    const esito = { carte: [], trovate: 0, errore: false, fuoriCatalogo: null, poco: false, sigle: null, linguaSet };
    let sigle = null;
    let serie = null;
    if (q.famiglia) {
        // "mcd 8" cerca in tutti i McDonald's; "mcd16 8" solo in quello scritto
        const tutta = indice.famiglie[q.famiglia] || [];
        if (!tutta.length) { esito.fuoriCatalogo = q.famiglia; return esito; }
        const scritti = tutta.filter(c => q.codici.includes(c));
        sigle = _selSiglePerCodici(scritti.length ? scritti : tutta, linguaSet, indice);
        // quello che resta è il set d'origine della carta ("pal" in "boo pal 050")
        const origine = q.codici.filter(c => !tutta.includes(c));
        if (origine.length === 1) serie = origine[0];
    } else if (q.codici.length) {
        sigle = _selSiglePerCodici(q.codici, linguaSet, indice);
    }
    const haNome = !!(q.nome && q.nome.replace(/\s/g, '').length >= 2);
    if (!sigle && !haNome && !(q.numero != null && q.totale != null)) { esito.poco = true; return esito; }
    const parametri = {
        nome: q.nome || null, numero: q.numero, sigle,
        lingue: sigle ? null : [linguaSet], totale: q.totale, limite, serie,
    };
    // sigle che Bindex non ha ("RC5", "BW-P"): inutile chiederle al DB, le conosce solo l'indice del catalogo
    let primo = q.soloIndice || (sigle && !sigle.length) ? { carte: [], trovate: 0, errore: false } : await _selChiama(parametri);
    // il totale non torna: nei set asiatici Bindex non ha quello stampato ("011/021"). Si riprova senza.
    if (!primo.errore && !primo.carte.length && q.totale != null && !q.soloIndice && (sigle ? sigle.length : haNome)) {
        primo = await _selChiama({ ...parametri, totale: null });
    }
    esito.carte = primo.carte; esito.trovate = primo.trovate; esito.errore = primo.errore; esito.sigle = sigle;
    // Battle Academy: "a42" è lettera del mazzo + numero; il DB cerca il numero, qui si tiene la lettera giusta
    if (q.icona) {
        esito.carte = esito.carte.filter(c => _selChiaveCodice(c.codice) === _selChiaveCodice(q.icona));
        esito.trovate = esito.carte.length;
    }
    if (q.alternativa && !primo.errore && (q.alternativaSempre || !primo.carte.length)) {
        const secondo = await _selChiama({ nome: q.alternativa, numero: q.numero, sigle: null, lingue: [linguaSet], totale: null, limite: 6 });
        const gia = new Set(esito.carte.map(c => c.sigla + '|' + c.numero + '|' + c.variante));
        const nuove = secondo.carte.filter(c => !gia.has(c.sigla + '|' + c.numero + '|' + c.variante));
        esito.carte = esito.carte.concat(nuove);
        esito.trovate += nuove.length;
        esito.alternative = nuove.length;
    }
    // Ricerca a punti sui file del catalogo (fase 2B): nomi in tutte le lingue, errori tollerati.
    // Non serve quando il codice preciso ("svi 054") o la famiglia promo hanno già trovato le carte.
    if (conIndice && !((q.preciso || q.famiglia) && esito.carte.length)) {
        try { await _selAggiungiDaIndice(q, linguaRiga, esito); } catch (e) { console.warn('[selettore carte] ricerca a punti:', e); }
    }
    return esito;
}

// ───────────────────────── ricerca a punti sui file del catalogo ─────────────────────────
// (16/12/2026, fase 2B) L'indice di tutte le carte del catalogo (ricerca/, vedi
// data/ricerca-file.repository.js e utils/ricerca-indice.js) dà a ogni carta un punteggio invece di
// escluderla. Le carte che Bindex ha si leggono da set_carte (link e foto di Bindex); quelle che il
// catalogo conosce e Bindex non ha ancora si propongono in fondo: le cerca l'estensione.
// Finché i file non sono pronti (prima apertura) resta la ricerca di sempre.

const _SEL_SUFFISSI = new Set(['EX', 'GX', 'V', 'VMAX', 'VSTAR', 'BREAK', 'LV', 'PRIME']);
let _selRic = null;                 // indice aperto
let _selRicStato = 'fermo';         // fermo | carico | pronto | assente
let _selRicRiprova = 0;

function _selRicPrepara() {
    if (_selRicStato === 'carico' || _selRicStato === 'pronto') return;
    if (_selRicStato === 'assente' && Date.now() < _selRicRiprova) return;
    if (typeof ricercaFileCarica !== 'function' || typeof ricercaIndiceApri !== 'function') { _selRicStato = 'assente'; _selRicRiprova = Infinity; return; }
    _selRicStato = 'carico';
    ricercaFileCarica().then(f => {
        if (!f) { _selRicStato = 'assente'; _selRicRiprova = Date.now() + 5 * 60000; return; }
        try {
            _selRic = ricercaIndiceApri(f.indice, f.terne, f.specie, f.espansioni);
            _selRicStato = 'pronto';
        } catch (e) {
            console.warn('[selettore carte] indice del catalogo non leggibile:', e);
            _selRicStato = 'assente'; _selRicRiprova = Infinity;
        }
    });
}

// Le righe di set_carte raggruppate come fa catalogo_cerca: versioni con la stessa pagina Cardmarket
// (normale e reverse) sono una proposta sola; quelle con una pagina loro sono proposte a parte.
function _selRighePerPagine(righe) {
    const ord = (v) => v === 'normale' ? 0 : v === 'reverse' ? 1 : 2;
    const perCarta = new Map();
    for (const r of righe) {
        const k = r.sigla + '|' + r.numero;
        if (!perCarta.has(k)) perCarta.set(k, []);
        perCarta.get(k).push(r);
    }
    const uscita = [];
    for (const lista of perCarta.values()) {
        lista.sort((a, b) => ord(a.variante) - ord(b.variante) || String(a.variante).localeCompare(String(b.variante)));
        const primo = lista[0].cardmarket_id;
        const pagine = new Map();
        for (const r of lista) {
            const k = r.cardmarket_id == null || r.cardmarket_id === primo ? 0 : r.cardmarket_id;
            if (!pagine.has(k)) pagine.set(k, []);
            pagine.get(k).push(r);
        }
        const fotoCarta = (lista.find(r => r.immagine) || {}).immagine || null;
        for (const [k, gruppo] of [...pagine.entries()].sort((a, b) => (a[0] === 0 ? -1 : 0) - (b[0] === 0 ? -1 : 0))) {
            const e = gruppo[0].set_espansioni || {};
            uscita.push({
                sigla: gruppo[0].sigla, numero: gruppo[0].numero, variante: gruppo[0].variante,
                nome: (gruppo.find(r => r.nome) || {}).nome || '',
                immagine: (gruppo.find(r => r.immagine) || {}).immagine || fotoCarta,
                cardmarket_id: gruppo.reduce((m, r) => (r.cardmarket_id != null && (m == null || r.cardmarket_id > m) ? r.cardmarket_id : m), null),
                cardmarket_url: (gruppo.find(r => r.cardmarket_url) || {}).cardmarket_url || null,
                set_nome: e.nome || null, lingua: e.lingua || null, data_uscita: e.data_uscita || null, carte_base: e.carte_base ?? null,
                base: k === 0, versioni: gruppo.length, codice: (gruppo.find(r => r.codice) || {}).codice || null,
            });
        }
    }
    return uscita;
}

async function _selAggiungiDaIndice(q, linguaRiga, esito) {
    _selRicPrepara();
    if (_selRicStato !== 'pronto' || typeof catalogoCartePerNumeri !== 'function') return;
    // "ex", "v", "gx"... scritti dopo il nome sono la sigla della carta, non un'espansione
    // (Bindex ha anche un set "EX"): per la ricerca a punti tornano nel nome
    const suffissi = q.codici.filter(c => _SEL_SUFFISSI.has(c));
    const qi = { ...q, codici: q.codici.filter(c => !_SEL_SUFFISSI.has(c)) };
    if (suffissi.length) qi.nome = [q.nome, ...suffissi.map(x => x.toLowerCase())].filter(Boolean).join(' ');
    const voci = ricercaIndiceCerca(_selRic, qi, { lingua: linguaRiga });
    if (!voci.length) return;
    const ordine = [], viste = new Map(), solo = [], soloViste = new Set();
    voci.forEach((v, i) => {
        if (ordine.length >= 24) return;
        const terne = ricercaIndiceTerne(_selRic, v.g);
        if (!terne.length) {
            // nel catalogo ma non (ancora) in Bindex: solo tra le più probabili, al massimo 4
            // (espansione nota e numero, così l'estensione ha un testo da cercare)
            if (i < 12 && solo.length < 4) {
                const x = ricercaIndiceVoce(_selRic, v.g);
                const k = (x.nome + '|' + x.sigla + '|' + x.numero).toLowerCase();
                if (x.setNoto && x.numero && !x.nome.includes('(') && ricercaIndiceLinguaDellaRiga(linguaRiga, x.lingua) && !soloViste.has(k)) { soloViste.add(k); solo.push({ ...x, g: v.g }); }
            }
            return;
        }
        for (const t of terne) {
            const k = t.sigla + '|' + t.numero;
            if (!Number.isInteger(t.numero)) continue;
            if (viste.has(k)) { viste.get(k).push(v.g); continue; }
            viste.set(k, [v.g]);
            ordine.push({ sigla: t.sigla, numero: t.numero });
        }
    });
    const chiave = (c) => c.sigla + '|' + c.numero;
    const gia = new Set(esito.carte.map(chiave));
    const mancanti = ordine.filter(o => !gia.has(chiave(o)));
    let nuove = [];
    if (mancanti.length) {
        const { data, error } = await catalogoCartePerNumeri(mancanti);
        if (error) console.warn('[selettore carte] carte del catalogo per la ricerca a punti:', error.message);
        // un collegamento che porta a un altro Pokémon è sbagliato: quella carta non si propone
        else nuove = _selRighePerPagine(data || []).map(_selCarta)
            .filter(c => !c.nome || viste.get(chiave(c)).some(g => ricercaIndiceStessaCarta(_selRic, g, c.nome)));
        // hai scritto anche un nome e questa ha solo la sigla e il numero giusti: si propone, ma non si blocca da sola
        if (qi.nome) {
            const punti = new Map(voci.map(v => [v.g, v.punti]));
            nuove.forEach(c => { c.altroNome = !viste.get(chiave(c)).some(g => punti.get(g) > _RI_MANCA / 2); });
        }
    }
    const rango = new Map(ordine.map((o, i) => [chiave(o), i]));
    // Carte trovate solo dal DB (espansioni che il catalogo non ha ancora). Con un numero hanno nome e
    // numero giusti: stanno subito dopo l'ultima trovata da tutti e due, non in fondo, dove si tagliano.
    const fuoriIndice = q.numero != null ? Math.max(-1, ...esito.carte.map(c => rango.get(chiave(c)) ?? -1)) + 0.5 : 1e6;
    const r = (c) => (rango.has(chiave(c)) ? rango.get(chiave(c)) : fuoriIndice);
    let tutte;
    if (qi.codici.length || q.famiglia) {
        // hai scritto una sigla: prima quello che ha trovato il codice, poi il resto
        tutte = esito.carte.concat(nuove.map((c, i) => [c, i]).sort((a, b) => r(a[0]) - r(b[0]) || a[1] - b[1]).map(x => x[0]));
    } else {
        tutte = esito.carte.concat(nuove).map((c, i) => [c, i]).sort((a, b) => r(a[0]) - r(b[0]) || a[1] - b[1]).map(x => x[0]);
    }
    // una carta che Bindex ha già tra le proposte non si ripete come "solo catalogo": stessa sigla e
    // stesso numero stampato (la n. 10 di BRS-TG è la TG10 di BRS)
    const mostrate = new Set(tutte.map(c => {
        const [, base, serie] = /^(.+)-(TG|GG|SV|CC)$/.exec(c.siglaVista) || [null, c.siglaVista, ''];
        return `${base}|${serie}${_selNumeroDellaCarta(c)}`.toUpperCase();
    }));
    const soloCarte = solo.filter(x => !mostrate.has(`${x.sigla}|${_riNumeroStampato(x.numero)}`.toUpperCase())).map(x => ({
        soloCatalogo: true, g: x.g, sigla: null, siglaVista: x.sigla, numero: null, numeroTesto: x.numero, variante: '',
        nome: x.nome, immagine: null, link: null, setNome: x.setNome || x.sigla, lingua: x.lingua || 'INT',
        base: false, versioni: 1, carteBase: parseInt(x.totale, 10) || null, versione: '', codice: null,
    }));
    esito.carte = tutte.slice(0, 18).concat(soloCarte);
    esito.trovate = Math.max(esito.trovate, esito.carte.length);
    if (esito.carte.length) esito.errore = false;
    esito.daIndice = true;
}

// Codice preciso ("svi 054") e una sola carta di quel set con quel numero: è lei. Le versioni con
// una pagina Cardmarket loro (Poké Ball, timbri) e le carte trovate "per nome" non contano.
function _selUnicaPrecisa(esito) {
    if (!esito || !esito.q || !esito.q.preciso || esito.errore) return null;
    const cercate = esito.sigle || [];
    const basi = esito.carte.filter(c => c.base && !c.altroNome && cercate.includes(c.sigla) && _selNumeroDellaCarta(c) === esito.q.numero);
    // "mew 151/165" su una riga giapponese: MEW è un set internazionale, la carta è un'altra
    if (basi.length !== 1 || (esito.linguaSet && esito.linguaSet !== 'INT' && basi[0].lingua === 'INT')) return null;
    return basi[0];
}

// ───────────────────────── pezzi di pagina ─────────────────────────

function _selMiniaturaHtml(immagine, larghezza) {
    const src = immagine && typeof _urlImmagineVisualizzabile === 'function' ? _urlImmagineVisualizzabile(immagine, larghezza || 160) : null;
    const vuota = '<span class="sel-mini-vuota" aria-hidden="true"><i></i><b></b><i></i></span>';
    if (!src) return `<span class="sel-mini">${vuota}</span>`;
    return `<span class="sel-mini"><img src="${src}" alt="" loading="lazy" onerror="this.parentNode.classList.add('sel-mini-rotta'); this.remove();">${vuota}</span>`;
}

function _selTesseraHtml(c, i, { scelta = false, azione = '_selScegliDaPannello' } = {}) {
    const linguaSet = c.lingua && c.lingua !== 'INT' ? ` · ${c.lingua}` : '';
    return `
        <button type="button" class="sel-carta${i === 0 && c.base ? ' sel-top' : ''}${scelta ? ' sel-scelta' : ''}" onclick="${azione}(${i})" aria-pressed="${scelta ? 'true' : 'false'}">
            ${_selMiniaturaHtml(c.immagine, 160)}
            <span class="sel-testo">
                <b>${escapeHtml(c.nome || '(senza nome)')}</b>
                <span class="sel-cod">${escapeHtml(_selCodiceVisibile(c))}</span>
                <span class="sel-set">${escapeHtml(c.setNome)}${escapeHtml(linguaSet)}</span>
                ${c.versione ? `<span class="sel-versione">versione ${escapeHtml(c.versione)}</span>` : ''}
                ${c.soloCatalogo ? '<span class="sel-nolink">non ancora in Bindex: la cerca l\'estensione</span>' : c.link ? '' : '<span class="sel-nolink">senza link: la cerca l\'estensione dal codice</span>'}
            </span>
        </button>`;
}

function _selInput(tr) { return tr ? tr.querySelector('.ins-td-nome input') : null; }
function _selLinguaRiga(tr) { return tr?.querySelector('td:nth-child(2) select')?.value || 'IT'; }
function _selRigheDati() { return [...document.querySelectorAll('#entryTableBody tr:not(.ins-sugg-riga)')]; }

function _selChiudiPannello() {
    document.querySelectorAll('#entryTableBody tr.ins-sugg-riga').forEach(r => r.remove());
    document.querySelectorAll('#entryTableBody tr.ins-con-pannello').forEach(r => r.classList.remove('ins-con-pannello'));
}

function _selRigaDelPannello() {
    const pannello = document.querySelector('#entryTableBody tr.ins-sugg-riga');
    return pannello ? pannello.previousElementSibling : null;
}

function _selAggiornaScelta(tr) {
    const box = tr ? tr.querySelector('.ins-scelta') : null;
    if (!box) return;
    const e = tr._selEsito;
    const aperto = tr.classList.contains('ins-con-pannello');
    if (tr.dataset.blocco || !e || aperto || !e.carte.length || !_selInput(tr).value.trim()) { box.innerHTML = ''; return; }
    box.innerHTML = `<button type="button" onclick="selApriSuggerimenti(this)"><i class="fa-solid fa-layer-group"></i> ${e.trovate} cart${e.trovate === 1 ? 'a possibile' : 'e possibili'} · scegli</button>`;
}

function _selMostraPannello(tr, esito) {
    if (!tr || !tr.isConnected || tr.dataset.blocco) return;
    _selChiudiPannello();
    const testo = esito.testo || '';
    let corpo = '';
    let testa = '';
    if (esito.fuoriCatalogo) {
        const f = _SEL_FAMIGLIE[esito.fuoriCatalogo];
        testa = `<span>Le carte <b>${escapeHtml(f ? f.lungo : esito.fuoriCatalogo)}</b> non sono ancora nel catalogo: salvala così e la cerca l'estensione.</span>`;
    } else if (esito.errore || esito.poco) {
        return;
    } else if (!esito.carte.length) {
        testa = `<span>Nessuna carta nel catalogo per “${escapeHtml(testo)}”. Puoi salvarla lo stesso: la cerca l'estensione.</span>`;
    } else {
        const unica = !!_selUnicaPrecisa(esito);
        testa = `<span><b>${esito.trovate} cart${esito.trovate === 1 ? 'a' : 'e'} nel catalogo</b> per “${escapeHtml(testo)}” · ${unica ? 'Invio (o esci dal campo) e la prima si blocca da sola' : 'clicca quella giusta (o ↓ e Invio) per bloccarla'}</span>`;
        corpo = `<div class="sel-griglia">${esito.carte.map((c, i) => _selTesseraHtml(c, i)).join('')}</div>${esito.trovate > esito.carte.length ? `<div class="sel-altre">Ce ne sono altre ${esito.trovate - esito.carte.length}: aggiungi il numero o la sigla del set per restringere.</div>` : ''}`;
    }
    const riga = document.createElement('tr');
    riga.className = 'ins-sugg-riga';
    riga.innerHTML = `
        <td colspan="10" class="ins-sugg-td">
            <div class="ins-sugg" onmousedown="_selUltimoTocco = Date.now()" ontouchstart="_selUltimoTocco = Date.now()">
                <div class="ins-sugg-testa">
                    ${testa}
                    <span class="ins-sugg-azioni">
                        <button type="button" class="sel-aiuto" onclick="selApriIndovinoDaRiga()"><i class="fa-regular fa-circle-question"></i> Non la trovo, aiutami</button>
                        <button type="button" class="sel-chiudi" onclick="selChiudiSuggerimenti()" aria-label="Chiudi i suggerimenti"><i class="fa-solid fa-xmark"></i></button>
                    </span>
                </div>
                ${corpo}
            </div>
        </td>`;
    tr.after(riga);
    tr.classList.add('ins-con-pannello');
    _selRigheDati().forEach(_selAggiornaScelta);
}

function selChiudiSuggerimenti() {
    _selChiudiPannello();
    _selRigheDati().forEach(_selAggiornaScelta);
}

function selApriSuggerimenti(btn) {
    const tr = btn.closest('tr');
    if (tr && tr._selEsito) _selMostraPannello(tr, tr._selEsito);
}

// ───────────────────────── ricerca della riga ─────────────────────────

async function _selAggiornaRiga(tr, { mostra = true } = {}) {
    if (_selSpento || !tr || !tr.isConnected || tr.dataset.blocco) return null;
    if (typeof _tipoInserimento !== 'undefined' && _tipoInserimento === 'sealed') return null;
    const input = _selInput(tr);
    if (!input) return null;
    const testo = input.value.trim();
    if (testo.length < 2) {
        tr._selEsito = null;
        tr._selGiro = (tr._selGiro || 0) + 1;
        if (_selRigaDelPannello() === tr) _selChiudiPannello();
        _selAggiornaScelta(tr);
        return null;
    }
    const lingua = _selLinguaRiga(tr);
    const chiave = lingua + '|' + testo.toLowerCase();
    if (tr._selEsito && tr._selEsito.chiave === chiave) {
        if (mostra) _selMostraPannello(tr, tr._selEsito);
        return tr._selEsito;
    }
    const giro = (tr._selGiro = (tr._selGiro || 0) + 1);
    const indice = await _selCaricaSigle();
    const q = _selLeggiTesto(testo, indice);
    const esito = await _selEsegui(q, lingua, indice, { conIndice: true });
    if (tr._selGiro !== giro || !tr.isConnected || tr.dataset.blocco) return null;   // nel frattempo hai scritto altro
    esito.chiave = chiave; esito.testo = testo; esito.q = q;
    tr._selEsito = esito;
    if (mostra && document.activeElement === input) _selMostraPannello(tr, esito);
    else _selAggiornaScelta(tr);
    selRiepilogo();
    return esito;
}

// Chiamata da handleEntryInput quando cambia il nome/codice di una riga.
function selAlScrivere(input) {
    const tr = input.closest('tr');
    if (!tr || _selSpento) return;
    clearTimeout(tr._selTimer);
    tr._selTimer = setTimeout(() => { _selAggiornaRiga(tr); }, _SEL_ATTESA_MS);
}

// Chiamata quando cambia la lingua della riga: i set giapponesi/coreani/cinesi sono a parte.
function selAlCambioLingua(tr) {
    if (!tr || _selSpento || tr.dataset.blocco) return;
    clearTimeout(tr._selTimer);
    tr._selTimer = setTimeout(() => { _selAggiornaRiga(tr, { mostra: _selRigaDelPannello() === tr }); }, 60);
}

function selEntraCampo(input) {
    _selRicPrepara();
    const tr = input.closest('tr');
    if (!tr || _selSpento || tr.dataset.blocco) return;
    const aperta = _selRigaDelPannello();
    if (aperta && aperta !== tr) selChiudiSuggerimenti();
    if (tr._selEsito && input.value.trim().length >= 2) _selMostraPannello(tr, tr._selEsito);
}

// Uscendo dal campo: se hai scritto un codice preciso e nel catalogo c'è una sola carta, si blocca
// da sola (la vedi con la miniatura e "Non è questa" la sblocca).
function selLasciaCampo(input) {
    const tr = input.closest('tr');
    if (!tr || _selSpento) return;
    setTimeout(() => { _selBloccoDaSolo(tr); }, 200);
}

async function _selBloccoDaSolo(tr) {
    if (!tr.isConnected || tr.dataset.blocco || tr.dataset.selManuale) return;
    const input = _selInput(tr);
    if (!input || document.activeElement === input) return;                 // sei tornato a scrivere
    if (Date.now() - _selUltimoTocco < 600) return;                         // stai scegliendo dal pannello
    if (document.activeElement && document.activeElement.closest && document.activeElement.closest('.ins-sugg-riga, #selIndovino')) return;
    clearTimeout(tr._selTimer);
    const esito = await _selAggiornaRiga(tr, { mostra: false });
    if (!esito || !tr.isConnected || tr.dataset.blocco || document.activeElement === input) return;
    const unica = _selUnicaPrecisa(esito);
    if (unica) _selBlocca(tr, unica, { daSolo: true, testo: esito.testo });
}

// Al salvataggio (19/11/2026): le righe ancora scollegate con il codice preciso di una sola carta del
// catalogo si collegano come all'uscita dal campo (_selBloccoDaSolo), così vanno in coda col link e
// l'estensione non le cerca su Cardmarket. Servono per le righe incollate o salvate senza uscire dal
// campo: a novembre ~1 riga scritta a codice su 3 aveva la sua carta, unica, nel catalogo.
// Le righe con "Non è questa" (selManuale) restano come sono. Restituisce quante ne ha collegate.
async function selBloccaRigheDaCodice() {
    if (_selSpento) return 0;
    if (typeof _tipoInserimento !== 'undefined' && _tipoInserimento === 'sealed') return 0;
    const daGuardare = _selRigheDati().filter(tr => {
        if (!tr.isConnected || tr.dataset.blocco || tr.dataset.selManuale) return false;
        const input = _selInput(tr);
        return !!input && input.value.trim().length >= 2;
    });
    let collegate = 0;
    const lavora = async (tr) => {
        clearTimeout(tr._selTimer);
        let esito = null;
        try { esito = await _selAggiornaRiga(tr, { mostra: false }); } catch (_) { esito = null; }
        if (!esito || !tr.isConnected || tr.dataset.blocco) return;
        const unica = _selUnicaPrecisa(esito);
        if (!unica || !unica.link) return;
        try {
            _selBlocca(tr, unica, { daSolo: true, testo: esito.testo });
        } catch (e) {
            console.warn('[selettore carte] collegamento al salvataggio:', e);
        }
        if (tr.dataset.blocco) collegate++;
    };
    // quattro righe alla volta: la ricerca nel catalogo è una chiamata al DB per riga
    for (let i = 0; i < daGuardare.length; i += 4) {
        await Promise.all(daGuardare.slice(i, i + 4).map(lavora));
    }
    return collegate;
}

// ───────────────────────── blocco della riga ─────────────────────────

function _selBloccoHtml(b) {
    return `
        ${_selMiniaturaHtml(b.immagine, 160)}
        <div class="ins-blocco-testo">
            <div class="ins-blocco-nome"><i class="fa-solid fa-lock"></i><b>${escapeHtml(b.nome || '(senza nome)')}</b>${b.daSolo ? '<span class="ins-blocco-pill">trovata dal codice</span>' : ''}</div>
            <div class="ins-blocco-cod"><span>${escapeHtml(b.codice)}</span><em>${escapeHtml(b.setNome || '')}${b.versione ? ' · versione ' + escapeHtml(b.versione) : ''}</em></div>
            ${b.daSolo ? `<div class="ins-blocco-nota">hai scritto “${escapeHtml(b.testo || '')}” · unica carta possibile, controlla la miniatura</div>` : ''}
            ${b.soloCatalogo ? '<div class="ins-blocco-nota">non ancora in Bindex: l\'estensione la apre col link del catalogo</div>' : b.link ? '' : '<div class="ins-blocco-nota">senza link nel catalogo: la cerca l\'estensione dal codice</div>'}
        </div>
        <button type="button" class="ins-blocco-cambia" onclick="selSblocca(this)">${b.daSolo ? 'Non è questa' : 'Cambia'}</button>`;
}

// Disegna il blocco su una riga (anche quando la riga torna dalla bozza).
function selMostraBlocco(tr, b) {
    const cella = tr ? tr.querySelector('.ins-td-nome') : null;
    const input = _selInput(tr);
    if (!cella || !input || !b || !b.sigla) return;
    tr.dataset.blocco = JSON.stringify(b);
    tr.classList.add('ins-bloccata');
    tr.classList.toggle('ins-bloccata-sola', !!b.daSolo);
    input.value = b.testoCoda || input.value;
    let box = cella.querySelector('.ins-blocco');
    if (!box) { box = document.createElement('div'); box.className = 'ins-blocco'; input.after(box); }
    box.innerHTML = _selBloccoHtml(b);
    _selAggiornaScelta(tr);
}

function _selBlocca(tr, c, { daSolo = false, testo = '' } = {}) {
    const input = _selInput(tr);
    if (!tr || !input) return;
    const b = {
        sigla: c.sigla, numero: c.numero, variante: c.variante, nome: c.nome, immagine: c.immagine, link: c.link,
        setNome: c.setNome, codice: _selCodiceVisibile(c), versione: c.versione || '', lingua: c.lingua,
        testoCoda: _selTestoCoda(c), testo: testo || input.value.trim(), daSolo: !!daSolo,
        soloCatalogo: !!c.soloCatalogo,
    };
    if (_selRigaDelPannello() === tr) _selChiudiPannello();
    selMostraBlocco(tr, b);
    // una carta di un set giapponese/coreano/cinese porta la lingua della riga, se non l'hai scelta tu
    const sel = tr.querySelector('td:nth-child(2) select');
    const linguaCarta = _SEL_LINGUA_RIGA[c.lingua];
    if (sel && linguaCarta && sel.value !== linguaCarta && !sel.dataset.manuale) sel.value = linguaCarta;
    if (typeof handleEntryInput === 'function') handleEntryInput(tr.querySelector('.qty-input') || input);
    selRiepilogo();
}

function selSblocca(btn) {
    const tr = btn.closest('tr');
    const input = _selInput(tr);
    if (!tr || !input) return;
    let b = null;
    try { b = JSON.parse(tr.dataset.blocco || 'null'); } catch (_) {}
    delete tr.dataset.blocco;
    tr.dataset.selManuale = '1';           // dopo "Non è questa" la riga non si blocca più da sola
    tr.classList.remove('ins-bloccata', 'ins-bloccata-sola');
    tr.querySelector('.ins-blocco')?.remove();
    input.value = (b && b.testo) || input.value;
    tr._selEsito = null;
    if (typeof handleEntryInput === 'function') handleEntryInput(tr.querySelector('.qty-input') || input);
    input.focus();
    _selAggiornaRiga(tr);
    selRiepilogo();
}

function _selScegliDaPannello(i) {
    const tr = _selRigaDelPannello();
    const c = tr && tr._selEsito ? tr._selEsito.carte[i] : null;
    if (!tr || !c) return;
    if (c.soloCatalogo) {
        _selScegliSoloCatalogo(tr, c);
        return;
    }
    _selBlocca(tr, c, { testo: tr._selEsito.testo });
    // avanti con la riga dopo, come con Invio
    const dopo = _selRigheDati()[_selRigheDati().indexOf(tr) + 1];
    _selInput(dopo)?.focus();
}

// Carta che Bindex non ha ancora (fase 4, 16/12/2026): se il catalogo ha la sua pagina Cardmarket o il
// suo numero di prodotto, la riga si blocca con quel link (l'estensione ci va dritta e, se il numero
// porta a un'altra carta, cerca per nome); altrimenti in coda va solo il testo, come prima.
async function _selScegliSoloCatalogo(tr, c) {
    const testo = tr._selEsito ? tr._selEsito.testo : '';
    let trovato = null;
    try {
        if (_selRic && c.g != null && typeof ricercaFileDettagli === 'function') {
            const { set, ids } = ricercaIndiceCarteDellaVoce(_selRic, c.g);
            const dettagli = await ricercaFileDettagli(set);
            if (dettagli) trovato = ricercaDettagliLink(ids.flatMap(id => dettagli[String(id)] || []));
        }
    } catch (e) { console.warn('[selettore carte] dettagli della carta dal catalogo:', e); }
    if (!tr.isConnected) return;
    if (trovato) {
        _selBlocca(tr, { ...c, sigla: c.siglaVista || 'catalogo', link: trovato.link, immagine: trovato.foto || null }, { testo });
    } else {
        // nessun link nel catalogo: niente blocco, in coda va il testo giusto e la cerca l'estensione
        const input = _selInput(tr);
        if (input) input.value = _selTestoCoda(c);
        tr.dataset.selManuale = '1';
        tr._selEsito = null;
        _selChiudiPannello();
        if (typeof handleEntryInput === 'function') handleEntryInput(tr.querySelector('.qty-input') || input);
        selRiepilogo();
    }
    // avanti con la riga dopo, come con Invio
    const dopo = _selRigheDati()[_selRigheDati().indexOf(tr) + 1];
    _selInput(dopo)?.focus();
}

// Tastiera sui suggerimenti (30/11/2026): dal campo nome, ↑/↓ scorrono le tessere del pannello aperto
// sotto la riga e Invio sceglie quella evidenziata, come un click. Vale per le carte e per il sealed
// (ui/selettore-sealed.ui.js usa le stesse tessere .sel-carta). Senza tessera evidenziata Invio fa
// quello di sempre. Restituisce true se il tasto è stato usato qui.
function selTastoNelCampo(e, input) {
    if (!e || e.ctrlKey || e.metaKey || e.altKey) return false;
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Enter') return false;
    const pannello = input && input.closest('tr') ? input.closest('tr').nextElementSibling : null;
    if (!pannello || !pannello.classList.contains('ins-sugg-riga')) return false;
    const tessere = [...pannello.querySelectorAll('.sel-griglia .sel-carta')];
    if (!tessere.length) return false;
    const attuale = tessere.findIndex(b => b.classList.contains('sel-evid'));
    if (e.key === 'Enter') {
        if (attuale < 0) return false;
        e.preventDefault();
        tessere[attuale].click();
        return true;
    }
    e.preventDefault();
    const passo = e.key === 'ArrowDown' ? 1 : -1;
    const nuova = attuale < 0 ? (passo > 0 ? 0 : tessere.length - 1) : (attuale + passo + tessere.length) % tessere.length;
    tessere.forEach((b, i) => b.classList.toggle('sel-evid', i === nuova));
    tessere[nuova].scrollIntoView({ block: 'nearest' });
    return true;
}

// Riepilogo in fondo alla tabella: quante righe sono bloccate e quante hanno ancora più carte possibili.
function selRiepilogo() {
    const el = document.getElementById('insSelRiepilogo');
    if (!el) return;
    const righe = _selRigheDati().filter(tr => (_selInput(tr)?.value || '').trim());
    const bloccate = righe.filter(tr => tr.dataset.blocco);
    const daSole = bloccate.filter(tr => tr.classList.contains('ins-bloccata-sola')).length;
    const daScegliere = righe.filter(tr => !tr.dataset.blocco && tr._selEsito && tr._selEsito.carte.length > 0).length;
    const pezzi = [];
    if (bloccate.length) pezzi.push(`<b>${bloccate.length} bloccat${bloccate.length === 1 ? 'a' : 'e'}</b>${daSole ? ` (${daSole} da sol${daSole === 1 ? 'a' : 'e'})` : ''}`);
    if (daScegliere) pezzi.push(`<b>${daScegliere}</b> con più carte possibili`);
    el.innerHTML = pezzi.join(' · ');
}

document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (document.getElementById('selAkinator')?.style.display === 'flex') { selRicercaChiudi(); return; }
    if (document.getElementById('selIndovino')?.style.display === 'flex') { selChiudiIndovino(); return; }
    if (document.querySelector('#entryTableBody tr.ins-sugg-riga')) selChiudiSuggerimenti();
});

// ───────────────────────── Indovino la tua carta ─────────────────────────

let _selInd = null;   // stato della schermata aperta

function _selIndovinoCrea() {
    let el = document.getElementById('selIndovino');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'selIndovino';
    el.className = 'modal-overlay sel-ind-overlay';
    el.onclick = (e) => { if (e.target === el) selChiudiIndovino(); };
    el.innerHTML = `
        <div class="sel-ind" role="dialog" aria-modal="true" aria-labelledby="selIndTitolo">
            <button type="button" class="close-modal-btn" onclick="selChiudiIndovino()" aria-label="Chiudi"><i class="fa-solid fa-xmark"></i></button>
            <h3 id="selIndTitolo">Indovino la tua carta</h3>
            <p class="sel-ind-sotto">Scrivi quello che vedi sulla carta: le carte che combaciano compaiono mentre scrivi. Clicca quella giusta.</p>
            <div class="sel-ind-corpo">
                <div class="sel-ind-modulo">
                    <label for="selIndNome">Nome del Pokémon o della carta</label>
                    <input type="text" id="selIndNome" placeholder="es. Pikachu" autocomplete="off" oninput="_selIndovinoCambia()">
                    <label for="selIndSigla">Sigla del set <small>(in basso a sinistra, se c'è)</small></label>
                    <input type="text" id="selIndSigla" placeholder="es. PAL, SVI, TWM" autocomplete="off" oninput="_selIndovinoCambia()">
                    <span class="sel-ind-etichetta">Numero</span>
                    <div class="sel-ind-numero">
                        <input type="text" id="selIndNumero" inputmode="numeric" placeholder="059" aria-label="Numero della carta" autocomplete="off" oninput="_selIndovinoCambia()">
                        <span>/</span>
                        <input type="text" id="selIndTotale" inputmode="numeric" placeholder="totale (se c'è)" aria-label="Totale del set" autocomplete="off" oninput="_selIndovinoCambia()">
                    </div>
                    <span class="sel-ind-etichetta">C'è un simbolo particolare sulla carta?</span>
                    <div class="sel-ind-chip" id="selIndSimboli"></div>
                    <div class="sel-ind-aiuto" id="selIndAiuto"></div>
                    <div class="sel-ind-ba" id="selIndBA" style="display:none;">
                        <label for="selIndIcona">Numero sull'icona in basso a destra</label>
                        <input type="text" id="selIndIcona" inputmode="numeric" placeholder="42" autocomplete="off" oninput="_selIndovinoCambia()">
                        <span class="sel-ind-etichetta">Lettera del mazzo <small>(se la sai)</small></span>
                        <div class="sel-ind-chip" id="selIndMazzi"></div>
                    </div>
                    <label for="selIndLingua">Lingua</label>
                    <select id="selIndLingua" onchange="_selIndovinoCambia()"></select>
                </div>
                <div class="sel-ind-risultati">
                    <div class="sel-ind-testa" id="selIndTesta"></div>
                    <div class="sel-griglia sel-griglia-grande" id="selIndGriglia"></div>
                    <div class="sel-ind-conferma" id="selIndConferma" style="display:none;"></div>
                    <div class="sel-ind-nota">Nessuna è giusta? Togli un dato (per esempio il numero) e guarda di nuovo, oppure chiudi e lasciala com'è: la cerca l'estensione.</div>
                </div>
            </div>
        </div>`;
    document.body.appendChild(el);
    return el;
}

// opz: { testo, lingua, alScelta(carta) , alTesto(testo) }
// Dal 16/12/2026 (fasi 2-3) "Non la trovo, aiutami" e "Carte con problemi" aprono la finestra con la
// carta disegnata e l'akinator (akinator/index.html). Questa è la finestra di prima: resta come riserva
// automatica quando l'altra non si carica (file del catalogo mancanti, rete).
async function _selApriIndovinoVecchio(opz = {}) {
    const el = _selIndovinoCrea();
    const indice = await _selCaricaSigle();
    const q = _selLeggiTesto(opz.testo || '', indice);
    _selInd = { simbolo: q.famiglia || 'nessuno', mazzo: q.icona ? q.icona[0] : '', carte: [], scelta: -1, giro: 0, alScelta: opz.alScelta || null, alTesto: opz.alTesto || null };
    document.getElementById('selIndNome').value = q.nome || '';
    document.getElementById('selIndSigla').value = q.codici.join(' ');
    document.getElementById('selIndNumero').value = q.numero != null ? String(q.numero) : '';
    document.getElementById('selIndTotale').value = q.totale != null ? String(q.totale) : '';
    document.getElementById('selIndIcona').value = q.icona ? q.icona.slice(1) : '';
    const lingue = (typeof _INS_LINGUE !== 'undefined' ? _INS_LINGUE : ['IT', 'EN', 'JP']);
    const selLingua = document.getElementById('selIndLingua');
    selLingua.innerHTML = lingue.map(l => `<option value="${l}">${l}</option>`).join('');
    selLingua.value = lingue.includes(opz.lingua) ? opz.lingua : 'IT';
    el.style.display = 'flex';
    _selIndovinoDisegnaChip();
    _selIndovinoCerca();
    setTimeout(() => document.getElementById('selIndNome')?.focus(), 50);
}

function selChiudiIndovino() {
    const el = document.getElementById('selIndovino');
    if (el) el.style.display = 'none';
    _selInd = null;
}

function _selIndovinoDisegnaChip() {
    if (!_selInd) return;
    const voci = [['nessuno', 'Nessuno'], ...Object.entries(_SEL_FAMIGLIE).map(([k, v]) => [k, v.nome])];
    document.getElementById('selIndSimboli').innerHTML = voci.map(([k, nome]) =>
        `<button type="button" class="${_selInd.simbolo === k ? 'attivo' : ''}" aria-pressed="${_selInd.simbolo === k}" onclick="_selIndovinoSimbolo('${k}')">${escapeHtml(nome)}</button>`).join('');
    document.getElementById('selIndMazzi').innerHTML = ['A', 'C', 'P', ''].map(m =>
        `<button type="button" class="${_selInd.mazzo === m ? 'attivo' : ''}" aria-pressed="${_selInd.mazzo === m}" onclick="_selIndovinoMazzo('${m}')">${m || 'Non lo so'}</button>`).join('');
    const f = _SEL_FAMIGLIE[_selInd.simbolo];
    document.getElementById('selIndAiuto').textContent = f ? f.aiuto : 'Nessun simbolo: cerco nei set normali.';
    document.getElementById('selIndBA').style.display = _selInd.simbolo === 'BA' ? '' : 'none';
}

function _selIndovinoSimbolo(k) {
    if (!_selInd) return;
    _selInd.simbolo = k;
    // le BOO esistono solo in inglese
    if (k === 'BOO') document.getElementById('selIndLingua').value = 'EN';
    _selIndovinoDisegnaChip();
    _selIndovinoCerca();
}

function _selIndovinoMazzo(m) {
    if (!_selInd) return;
    _selInd.mazzo = m;
    _selIndovinoDisegnaChip();
    _selIndovinoCerca();
}

function _selIndovinoCambia() {
    if (!_selInd) return;
    clearTimeout(_selInd.timer);
    _selInd.timer = setTimeout(_selIndovinoCerca, _SEL_ATTESA_MS);
}

function _selIndovinoCampi() {
    const v = (id) => (document.getElementById(id)?.value || '').trim();
    const num = (t) => { const n = parseInt(String(t).replace(/\D/g, ''), 10); return n > 0 ? n : null; };
    return { nome: v('selIndNome'), sigla: v('selIndSigla').toUpperCase(), numero: num(v('selIndNumero')), totale: num(v('selIndTotale')), icona: num(v('selIndIcona')), lingua: v('selIndLingua') || 'IT' };
}

// Per i simboli che il catalogo non ha ancora: il testo migliore da dare all'estensione.
function _selIndovinoTesto() {
    if (!_selInd) return '';
    const c = _selIndovinoCampi();
    const tre = (n) => (n != null ? String(n).padStart(3, '0') : '');
    const pezzi = [c.nome];
    switch (_selInd.simbolo) {
        case 'BOO': pezzi.push('boo', c.sigla, tre(c.numero)); break;
        case 'PPS': pezzi.push('pps', c.sigla, c.numero != null ? String(c.numero) : ''); break;
        case 'WCD': pezzi.push('wcd', tre(c.numero)); break;
        case 'BA':  pezzi.push('ba', c.icona != null && _selInd.mazzo ? _selInd.mazzo + c.icona : ''); break;
        case 'MFB': pezzi.push('mfb'); break;
        case 'MCD': pezzi.push('mcd', c.numero != null ? String(c.numero) : ''); break;
        case 'TK':  pezzi.push('tk', c.numero != null ? String(c.numero) : ''); break;
        default:    pezzi.push(c.sigla, c.numero != null ? String(c.numero) : '');
    }
    return pezzi.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
}

async function _selIndovinoCerca() {
    if (!_selInd) return;
    const stato = _selInd;
    const giro = ++stato.giro;
    const c = _selIndovinoCampi();
    const indice = await _selCaricaSigle();
    const codici = c.sigla.split(/[\s,]+/).filter(Boolean);
    const noti = codici.filter(x => indice.codici.has(x));
    const q = {
        nome: c.nome.toLowerCase().replace(/[%_\\"()\[\]]/g, ' ').replace(/\s+/g, ' ').trim() || null,
        numero: c.numero, totale: c.totale, codici: noti,
        famiglia: stato.simbolo !== 'nessuno' ? stato.simbolo : null, alternativa: null,
        icona: null,
    };
    if (stato.simbolo === 'BA' && c.icona != null) {
        q.numero = c.icona;
        if (stato.mazzo) q.icona = stato.mazzo + c.icona;
    }
    const testa = document.getElementById('selIndTesta');
    const griglia = document.getElementById('selIndGriglia');
    const conferma = document.getElementById('selIndConferma');
    let esito;
    if (codici.length && !noti.length && !q.famiglia) esito = { carte: [], trovate: 0, siglaIgnota: codici.join(' ') };
    else esito = await _selEsegui(q, c.lingua, indice, { limite: 18 });
    if (_selInd !== stato || stato.giro !== giro) return;
    stato.carte = esito.carte || [];
    stato.scelta = -1;
    conferma.style.display = 'none';
    griglia.innerHTML = '';
    const testoPerEstensione = _selIndovinoTesto();
    const bottoneTesto = stato.alTesto && testoPerEstensione
        ? `<button type="button" class="btn-secondary sel-ind-usa-testo" onclick="_selIndovinoUsaTesto()">Usa “${escapeHtml(testoPerEstensione)}” e falla cercare all'estensione</button>` : '';
    if (esito.fuoriCatalogo) {
        const f = _SEL_FAMIGLIE[esito.fuoriCatalogo];
        testa.innerHTML = `<b>Le carte ${escapeHtml(f ? f.lungo : esito.fuoriCatalogo)} non sono ancora nel catalogo.</b><span>Compila quello che sai: preparo io il testo giusto per l'estensione.</span>${bottoneTesto}`;
    } else if (esito.siglaIgnota) {
        testa.innerHTML = `<b>La sigla “${escapeHtml(esito.siglaIgnota)}” non è tra i set del catalogo.</b><span>Controlla com'è scritta, oppure toglila e cerca per nome e numero.</span>${bottoneTesto}`;
    } else if (esito.poco) {
        testa.innerHTML = '<b>Scrivi almeno il nome, oppure sigla e numero.</b>';
    } else if (esito.errore) {
        testa.innerHTML = '<b>La ricerca nel catalogo non risponde.</b><span>Riprova tra poco.</span>';
    } else if (!stato.carte.length) {
        testa.innerHTML = `<b>Nessuna carta combacia.</b><span>Togli un dato e riprova.</span>${bottoneTesto}`;
    } else {
        testa.innerHTML = `<b>${esito.trovate} cart${esito.trovate === 1 ? 'a combacia' : 'e combaciano'}</b><span>dal catalogo Bindex${esito.trovate > stato.carte.length ? ` · vedi le prime ${stato.carte.length}` : ''}</span>`;
        griglia.innerHTML = stato.carte.map((x, i) => _selTesseraHtml(x, i, { azione: '_selIndovinoScegli' })).join('');
    }
}

function _selIndovinoScegli(i) {
    if (!_selInd || !_selInd.carte[i]) return;
    _selInd.scelta = i;
    document.querySelectorAll('#selIndGriglia .sel-carta').forEach((b, n) => { b.classList.toggle('sel-scelta', n === i); b.setAttribute('aria-pressed', n === i ? 'true' : 'false'); });
    const c = _selInd.carte[i];
    const conferma = document.getElementById('selIndConferma');
    conferma.innerHTML = `<span><b>${escapeHtml(c.nome)} · ${escapeHtml(_selCodiceVisibile(c))}</b> · ${c.link ? 'va in coda col link diretto' : 'va in coda col suo codice'}</span><button type="button" class="btn-main" onclick="_selIndovinoConferma()">Usa questa carta</button>`;
    conferma.style.display = 'flex';
}

function _selIndovinoConferma() {
    if (!_selInd || _selInd.scelta < 0) return;
    const c = _selInd.carte[_selInd.scelta];
    const fatto = _selInd.alScelta;
    const lingua = _selIndovinoCampi().lingua;
    selChiudiIndovino();
    if (typeof fatto === 'function') fatto(c, lingua);
}

function _selIndovinoUsaTesto() {
    if (!_selInd) return;
    const testo = _selIndovinoTesto();
    const fatto = _selInd.alTesto;
    const lingua = _selIndovinoCampi().lingua;
    selChiudiIndovino();
    if (testo && typeof fatto === 'function') fatto(testo, lingua);
}

// "Non la trovo, aiutami" dal pannello di una riga dell'Inserimento.
function selApriIndovinoDaRiga() {
    const tr = _selRigaDelPannello();
    if (!tr) return;
    const input = _selInput(tr);
    const impostaLingua = (lingua) => {
        const sel = tr.querySelector('td:nth-child(2) select');
        // la lingua è quella della carta scelta, anche se in Bindex la stessa carta è registrata in un'altra (S12 coreana e giapponese)
        if (sel && lingua && [...sel.options].some(o => o.value === lingua)) { sel.value = lingua; sel.dataset.manuale = '1'; }
    };
    selApriIndovino({
        testo: input.value, lingua: _selLinguaRiga(tr),
        alScelta: (c, lingua) => { if (!tr.isConnected) return; impostaLingua(lingua); _selBlocca(tr, c, { testo: input.value.trim() }); },
        alTesto: (testo, lingua) => {
            if (!tr.isConnected) return;
            impostaLingua(lingua);
            input.value = testo;
            tr.dataset.selManuale = '1';
            selChiudiSuggerimenti();
            if (typeof handleEntryInput === 'function') handleEntryInput(input);
        },
    });
}


// ───────────────────────── finestra akinator (16/12/2026, fasi 2-3) ─────────────────────────
// La pagina akinator/index.html (carta disegnata, simboli, domande) in una finestra dello stesso sito.
// opz: { testo, lingua, alScelta(carta, lingua), alTesto(testo, lingua) } come la finestra di prima.
// Con "Usa questa carta" la pagina chiama selRicercaScelta: la carta si cerca in set_carte e, se ha
// più versioni con pagine Cardmarket diverse, si chiede quale. Se la pagina non si carica entro
// _SEL_AK_ATTESA_MS (o dice di non avere i file) si apre la finestra di prima con gli stessi dati.

const _SEL_AK_ATTESA_MS = 40000;
const _SEL_AK_LINGUA = { INT: 'EN', EN: 'EN', IT: 'IT', FR: 'FR', DE: 'DE', ES: 'ES', PT: 'PT', JP: 'JP', KOR: 'KOR', CHN: 'CHN', 'CHN-T': 'CHN-T', ID: 'IND', TH: 'THAI' };
let _selAk = null;     // { opz, timer, pronta, versioni }

function selApriIndovino(opz = {}) {
    selRicercaChiudi();
    _selRicPrepara();          // l'indice di Bindex serve a collegare la carta scelta
    let el = document.getElementById('selAkinator');
    if (!el) {
        el = document.createElement('div');
        el.id = 'selAkinator';
        el.className = 'modal-overlay sel-ak-overlay';
        el.onclick = (e) => { if (e.target === el) selRicercaChiudi(); };
        document.body.appendChild(el);
    }
    const parametri = new URLSearchParams({ testo: opz.testo || '', lingua: opz.lingua || '' });
    el.innerHTML = `
        <div class="sel-ak" role="dialog" aria-modal="true" aria-labelledby="selAkTitolo">
            <div class="sel-ak-testa">
                <h3 id="selAkTitolo">Trova la carta</h3>
                <span class="sel-ak-stato" id="selAkStato">Preparo il catalogo…</span>
                <button type="button" class="close-modal-btn" onclick="selRicercaChiudi()" aria-label="Chiudi"><i class="fa-solid fa-xmark"></i></button>
            </div>
            <iframe class="sel-ak-pagina" id="selAkPagina" title="Trova la carta" src="akinator/index.html?${parametri}"></iframe>
            <div class="sel-ak-versioni" id="selAkVersioni" hidden></div>
        </div>`;
    el.style.display = 'flex';
    _selAk = { opz, pronta: false, timer: setTimeout(() => { if (_selAk && !_selAk.pronta) _selAkRiserva(); }, _SEL_AK_ATTESA_MS) };
}

function _selAkRiserva() {
    const opz = _selAk ? _selAk.opz : null;
    console.warn('[selettore carte] finestra akinator non disponibile: apro la ricerca guidata di prima');
    selRicercaChiudi();
    if (opz) _selApriIndovinoVecchio(opz);
}

function selRicercaChiudi() {
    if (_selAk) clearTimeout(_selAk.timer);
    _selAk = null;
    const el = document.getElementById('selAkinator');
    if (el) { el.style.display = 'none'; el.innerHTML = ''; }
}

// chiamate dalla pagina akinator
function selRicercaPronta() {
    if (!_selAk) return;
    _selAk.pronta = true;
    clearTimeout(_selAk.timer);
    const st = document.getElementById('selAkStato');
    if (st) st.textContent = '';
}
function selRicercaNonDisponibile() { if (_selAk && !_selAk.pronta) _selAkRiserva(); }

async function selRicercaScelta(s) {
    if (!_selAk || !s) return;
    const opz = _selAk.opz;
    const linguaCarta = _SEL_AK_LINGUA[String(s.lingua || '').toUpperCase()] || opz.lingua || '';
    // Quale carta di Bindex è? Lo dicono solo i collegamenti del catalogo: la pagina manda la posizione
    // della carta scelta (s.voce) nello stesso indice che ha Bindex, che prende il collegamento anche
    // dalla stessa stampa inglese. Fino al 23/12/2026, se mancava, si ricercava il testo della carta e
    // valeva la prima trovata: da "Houndoom BRS tg10" si finiva su un altro Houndoom.
    for (let i = 0; i < 25 && _selRicStato === 'carico'; i++) await new Promise(r => setTimeout(r, 200));
    const voce = _selRicStato === 'pronto' && Number.isInteger(s.voce) && s.generato && s.generato === _selRic.generato ? s.voce : null;
    let terne = voce != null ? ricercaIndiceTerne(_selRic, voce) : [];
    if (!terne.length) terne = s.terne || [];
    terne = terne.filter(t => t && t.sigla && Number.isInteger(t.numero));
    let carte = [];
    if (terne.length && typeof catalogoCartePerNumeri === 'function') {
        const { data, error } = await catalogoCartePerNumeri(terne.map(t => ({ sigla: t.sigla, numero: t.numero })));
        if (error) console.warn('[selettore carte] carta scelta nella finestra:', error.message);
        else carte = _selRighePerPagine(data || []).map(_selCarta);
        // un collegamento che porta a un altro Pokémon è sbagliato: meglio il link del catalogo
        if (_selRicStato === 'pronto') {
            carte = carte.filter(c => !c.nome || (voce != null ? ricercaIndiceStessaCarta(_selRic, voce, c.nome) : ricercaIndiceStessoNome(_selRic, s.nome, c.nome)));
        }
    }
    if (!_selAk) return;
    if (!carte.length) {
        selRicercaChiudi();
        const link = typeof s.link === 'string' && /^https:\/\/www\.cardmarket\.com\//.test(s.link) ? s.link : null;
        if (link && opz.alScelta) {
            // non è in Bindex ma il catalogo ha il suo link: in coda col link (fase 4)
            opz.alScelta({
                soloCatalogo: true, sigla: s.sigla || 'catalogo', siglaVista: s.sigla || '', numero: parseInt(s.numero, 10) || null,
                numeroTesto: String(s.numero || ''), variante: '', nome: s.nome || '', immagine: s.immagine || null, link,
                setNome: s.sigla || '', lingua: linguaCarta, base: false, versioni: 1, carteBase: null, versione: '', codice: null,
            }, linguaCarta);
        } else if (opz.alTesto) {
            // non è in Bindex: in coda va il testo, la cerca l'estensione
            opz.alTesto(s.testo || '', linguaCarta);
        }
        return;
    }
    if (carte.length === 1) {
        selRicercaChiudi();
        if (opz.alScelta) opz.alScelta(carte[0], linguaCarta);
        return;
    }
    // più versioni con pagine Cardmarket diverse: quale hai?
    _selAk.versioni = { carte, lingua: linguaCarta };
    const box = document.getElementById('selAkVersioni');
    const pagina = document.getElementById('selAkPagina');
    if (!box) return;
    box.innerHTML = `
        <p class="sel-ak-domanda"><b>Quale versione hai?</b> <span>Hanno prezzi diversi su Cardmarket.</span></p>
        <div class="sel-griglia sel-griglia-grande">${carte.map((c, i) => _selTesseraHtml(c, i, { azione: '_selAkScegliVersione' })).join('')}</div>
        <button type="button" class="btn-secondary" onclick="_selAkTornaAllaRicerca()">Torna alla ricerca</button>`;
    box.hidden = false;
    if (pagina) pagina.hidden = true;
}

function _selAkScegliVersione(i) {
    if (!_selAk || !_selAk.versioni) return;
    const { carte, lingua } = _selAk.versioni;
    const opz = _selAk.opz;
    selRicercaChiudi();
    if (carte[i] && opz.alScelta) opz.alScelta(carte[i], lingua);
}

function _selAkTornaAllaRicerca() {
    const box = document.getElementById('selAkVersioni');
    const pagina = document.getElementById('selAkPagina');
    if (box) { box.hidden = true; box.innerHTML = ''; }
    if (pagina) pagina.hidden = false;
    if (_selAk) _selAk.versioni = null;
}

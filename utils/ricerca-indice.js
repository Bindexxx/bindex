// Ricerca a punti sull'indice del catalogo (16/12/2026, fase 2B). Solo funzioni pure: i file li legge
// data/ricerca-file.repository.js, il selettore (ui/selettore-carte.ui.js) decide cosa mostrare.
//
// L'indice (formato AKN2, lo stesso dell'akinator di ricercaDB) ha una voce per stampa del catalogo
// in tutte le lingue: nome, specie, espansione, lingua, numero, totale... Ogni dato scritto dà o toglie
// punti a ogni voce invece di escluderla: un numero sbagliato o un nome in tedesco non fanno perdere
// la carta giusta. Il nome vale in qualunque lingua (stessa specie) e tollera un errore di battitura.

const _RI_COLONNE = ['name', 'sp', 'set', 'lang', 'num', 'den', 'kind', 'type', 'stage', 'cat', 'hp', 'rar', 'reg', 'fin', 'illus',
    'idStart', 'idVals', 'markStart', 'markVals'];
const _RI_MANCA = -8;            // dato scritto che la voce non ha
const _RI_IGNOTO = Math.log(0.4); // dato che il catalogo non registra per quella voce
const _RI_REFUSO = -1.5;         // nome trovato solo con un errore di battitura
const _RI_SERIE = -0.4;          // scritto "10" e la carta è la TG10: possibile, ma prima le n. 10

function _riPiega(s) {
    return String(s || '').normalize('NFKC').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC');
}
function _riParole(s) { return _riPiega(s).split(/[^\p{L}\p{N}\p{M}'.-]+/u).filter(Boolean); }
// "GRA", "LIG"… le energie senza numero dei set asiatici hanno al suo posto l'inizio del tipo; "" per tutte le altre.
function _riStampaEnergia(s) { return /^[a-z]{3}$/i.test(String(s || '')) ? String(s).toLowerCase() : ''; }
function _riNumero(s) { return String(s || '').replace(/\D/g, '').replace(/^0+(?=\d)/, ''); }

// Il numero com'è stampato, senza zeri davanti (23/12/2026): "TG10" → "tg10", "SV045" → "sv45",
// "13a" → "13a". Le serie speciali (gallerie, tesori) ricominciano da 1 dentro la stessa espansione:
// tenendo solo le cifre l'Houndoom TG10 di Astri Lucenti diventava la carta n. 10, un'altra.
// La sigla attaccata delle promo ("SWSH090", "SM126") è quella dell'espansione: si toglie.
// "" se la carta non ha un numero stampato (nel catalogo "nan1", "unnumbered:27323").
const _RI_SIGLE_PROMO = new Set(['swsh', 'sm', 'xy', 'bw', 'hgss', 'dp', 'svp', 'mep']);
function _riNumeroStampato(s) {
    const m = /^([a-z]*)0*(\d+)([a-z]?)$/.exec(String(s || '').toLowerCase().replace(/[^a-z0-9:]/g, ''));
    if (!m || m[1] === 'nan') return '';
    return (_RI_SIGLE_PROMO.has(m[1]) ? '' : m[1]) + m[2] + m[3];
}

// Distanza di modifica tra a e b, fermandosi appena supera "max".
function _riDistanza(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prec = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
        const riga = [i];
        let minimo = i;
        for (let j = 1; j <= b.length; j++) {
            riga[j] = Math.min(prec[j] + 1, riga[j - 1] + 1, prec[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
            if (riga[j] < minimo) minimo = riga[j];
        }
        if (minimo > max) return max + 1;
        prec = riga;
    }
    return prec[b.length];
}

// buffer: contenuto di indice.bin.gz già decompresso; terne, specie, espansioni: i JSON accanto.
function ricercaIndiceApri(buffer, terne, specie, espansioni) {
    if (new TextDecoder().decode(new Uint8Array(buffer, 0, 4)) !== 'AKN2') throw new Error('indice del catalogo non valido');
    const lung = new DataView(buffer).getUint32(4, true);
    const testa = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, lung)));
    const T = { u8: Uint8Array, u16: Uint16Array, u32: Uint32Array };
    const ind = { n: testa.groups, dict: testa.dict, generato: testa.generated, terne: terne || {}, specie: specie || {} };
    for (const nome of _RI_COLONNE) {
        const [t, inizio, n] = testa.cols[nome];
        ind[nome] = new T[t](buffer, 8 + lung + inizio, n);
    }
    ind.numStampato = testa.dict.num.map(_riNumeroStampato);
    ind.chiaveNum = ind.numStampato.map(_riNumero);
    ind.chiaveTot = testa.dict.den.map(_riNumero);
    ind.posLingua = new Map(testa.dict.lang.map((l, i) => [l, i]));
    // sigla scritta (OBF, PAL, SV2A, sv03...) → posizioni dell'espansione nell'indice
    // lo stesso codice può comparire scritto in modi diversi (S8B e S8b): tutte le posizioni
    const posSet = new Map();
    testa.dict.set.forEach((s, i) => { const k = String(s).toUpperCase(); if (!posSet.has(k)) posSet.set(k, []); posSet.get(k).push(i); });
    ind.setPerCodice = new Map();
    const aggiungi = (codice, pos) => {
        const scritto = String(codice || '').toUpperCase();
        if (!scritto || pos == null) return;
        // le serie speciali nel catalogo sono "BRS:TG", in Bindex "BRS-TG"
        for (const k of new Set([scritto, scritto.replace(':', '-')])) {
            if (!ind.setPerCodice.has(k)) ind.setPerCodice.set(k, new Set());
            ind.setPerCodice.get(k).add(pos);
        }
    };
    posSet.forEach((lista, k) => lista.forEach(pos => aggiungi(k, pos)));
    ind.canonDelSet = new Map();     // stessa espansione registrata con codici diversi (HS e HGSS1)
    ind.abbrDelSet = new Map();      // espansione dell'indice → sigla da scrivere (SV03 → OBF)
    ind.nomeDelSet = new Map();
    ind.serieDelSet = new Map();     // espansione a parte di una serie speciale (SWSH9TG) → { base: 'SWSH9', serie: 'tg' }
    const codiciNoti = new Set((espansioni || []).map(e => e.code));
    for (const e of (espansioni || [])) {
        const serie = /^(.+?)(TG|GG|SV)$/.exec(String(e.code || ''));
        const codici = [e.code, e.abbr, ...(e.codes || [])].filter(Boolean);
        const posizioni = codici.flatMap(c => posSet.get(String(c).toUpperCase()) || []);
        for (const c of codici) for (const p of posizioni) aggiungi(c, p);
        for (const p of posizioni) {
            if (!ind.canonDelSet.has(p)) ind.canonDelSet.set(p, e.code);
            if (serie && codiciNoti.has(serie[1]) && !ind.serieDelSet.has(p)) ind.serieDelSet.set(p, { base: serie[1], serie: serie[2].toLowerCase() });
            if (!ind.abbrDelSet.has(p)) ind.abbrDelSet.set(p, e.abbr || e.code);
            if (!ind.nomeDelSet.has(p)) ind.nomeDelSet.set(p, e.it || e.name || '');
        }
    }
    ind.paroleNomi = null;           // calcolate alla prima ricerca per nome
    return ind;
}

function _riPrepNomi(ind) {
    if (ind.paroleNomi) return;
    ind.paroleNomi = ind.dict.name.map(_riParole);
    const tutte = new Set();
    ind.paroleNomi.forEach(p => p.forEach(x => tutte.add(x)));
    ind.vocabolario = [...tutte];
}

// Specie nominata nel testo (in qualunque lingua), 0 se nessuna.
function _riSpecie(ind, parole) {
    for (let i = 0; i < parole.length; i++) {
        for (const n of [3, 2, 1]) {
            const pezzo = parole.slice(i, i + n);
            if (pezzo.length === n && ind.specie[pezzo.join(' ')]) return ind.specie[pezzo.join(' ')];
        }
    }
    return 0;
}

// Punteggio per ogni nome del dizionario: 0 = tutte le parole trovate, _RI_REFUSO per ogni parola
// trovata solo con un errore di battitura, null = no.
function _riPuntiNomi(ind, scritte) {
    _riPrepNomi(ind);
    const sostituti = scritte.map(t => {
        if (ind.vocabolario.some(v => v.startsWith(t))) return null;      // c'è così com'è
        if (t.length < 4) return [];
        const max = t.length >= 8 ? 2 : 1;
        return ind.vocabolario.filter(v => _riDistanza(t, v.slice(0, Math.max(t.length, Math.min(v.length, t.length + max))), max) <= max
            || _riDistanza(t, v, max) <= max);
    });
    const punti = new Array(ind.dict.name.length);
    for (let k = 0; k < punti.length; k++) {
        const nw = ind.paroleNomi[k];
        let p = 0;
        for (let j = 0; j < scritte.length && p !== null; j++) {
            if (nw.some(x => x.startsWith(scritte[j]))) continue;
            const alt = sostituti[j];
            if (alt && alt.length && nw.some(x => alt.includes(x))) p += _RI_REFUSO;
            else p = null;
        }
        punti[k] = p;
    }
    return punti;
}

// Lingue dell'indice da preferire per la lingua della riga: prima quella, poi le altre.
function _riLinguePreferite(linguaRiga) {
    const l = String(linguaRiga || 'IT').toUpperCase();
    const mappa = { EN: ['INT'], IT: ['IT', 'INT'], JP: ['JP'], KOR: ['KOR'], KO: ['KOR'], CHN: ['CHN'], 'CHN-T': ['CHN-T'], ZH: ['CHN'] };
    return mappa[l] || [l, 'INT'];
}

// q: { nome, numero, totale, codici, serieStampata } come li legge il selettore (_selLeggiTesto).
// serieStampata = "TG" se hai scritto "TG10": allora vale solo il numero 10 di quella serie.
// Restituisce le voci più probabili: [{ g, punti }], le migliori prima (al massimo "limite").
function ricercaIndiceCerca(ind, q, { lingua = 'IT', limite = 80 } = {}) {
    if (!ind) return [];
    const scritte = _riParole(q.nome || '');
    const numero = q.numero != null ? _riNumero(q.numero) : '';
    const energia = q.energia ? String(q.energia).toLowerCase() : '';
    const conSerie = numero && q.serieStampata ? String(q.serieStampata).toLowerCase() + numero : '';
    const totale = q.totale != null ? _riNumero(q.totale) : '';
    const setOk = new Set(), setAsia = new Set();
    (q.codici || []).map(c => String(c).toUpperCase()).forEach(c => {
        (ind.setPerCodice.get(c) || []).forEach(p => setOk.add(p));
        // le promo asiatiche sono registrate sia "XY-P" sia "XYP", che per le carte inglesi sono altre promo
        if (c.endsWith('-P')) (ind.setPerCodice.get(c.slice(0, -2) + 'P') || []).forEach(p => setAsia.add(p));
    });
    const conSet = (q.codici || []).length > 0 && setOk.size + setAsia.size > 0;
    const europea = ind.dict.lang.map(l => _RI_EUROPEE.has(l));
    if (!scritte.length && !(numero && (conSet || totale)) && !(energia && conSet)) return [];
    const puntiNomi = scritte.length ? _riPuntiNomi(ind, scritte) : null;
    // un punteggio per ogni modo di scrivere il numero (il primo del dizionario è "nessun numero")
    const puntiNum = energia ? ind.dict.num.map(n => (_riStampaEnergia(n) === energia ? 0 : _RI_MANCA)) : numero ? ind.numStampato.map((n, k) => {
        if (!k) return _RI_IGNOTO;
        if (conSerie) return n === conSerie ? 0 : _RI_MANCA;
        return ind.chiaveNum[k] !== numero ? _RI_MANCA : /^[a-z]/.test(n) ? _RI_SERIE : 0;
    }) : null;
    const specie = scritte.length ? _riSpecie(ind, scritte) : 0;
    // un nome che non somiglia a nessuna carta, senza sigla: meglio nessuna proposta che carte a caso
    // con lo stesso numero (resta la ricerca di sempre)
    if (puntiNomi && !specie && !conSet && !puntiNomi.some(p => p !== null)) return [];
    const preferite = _riLinguePreferite(lingua).map(l => ind.posLingua.get(l)).filter(x => x != null);
    // su una riga JP, KOR o CHN la lingua l'hai scelta tu (di partenza è IT): conta più di un totale ignoto
    const pesoLingua = _RI_EUROPEE.has(_riLinguePreferite(lingua)[0]) ? 0.3 : 1.2;
    const punti = new Float32Array(ind.n);
    let migliore = -Infinity;
    for (let i = 0; i < ind.n; i++) {
        let v = 0;
        if (puntiNomi) {
            const p = puntiNomi[ind.name[i]];
            v += p !== null ? p : (specie && ind.sp[i] === specie ? 0 : _RI_MANCA);
        }
        if (conSet) v += setOk.has(ind.set[i]) || (setAsia.has(ind.set[i]) && !europea[ind.lang[i]]) ? 0 : _RI_MANCA;
        if (puntiNum) v += puntiNum[ind.num[i]];
        // "RC10/RC32": il totale è quello della serie, il catalogo a volte ha quello dell'espansione (83)
        if (totale) v += ind.chiaveTot[ind.den[i]] === totale ? 0 : (ind.den[i] && !conSerie ? _RI_MANCA : _RI_IGNOTO);
        punti[i] = v;
        if (v > migliore) migliore = v;
    }
    // restano le voci vicine alla migliore (come l'akinator): se il dato sbagliato è uno di quelli
    // scritti, la migliore lo ha già pagato e le altre carte con lo stesso errore restano
    const soglia = migliore - 4.5;
    const scelte = [];
    for (let i = 0; i < ind.n; i++) {
        let v = punti[i];
        if (v < soglia) continue;
        // a parità: prima la lingua della riga, poi il nome identico a quello scritto
        const pl = preferite.indexOf(ind.lang[i]);
        v += pl < 0 ? 0 : pesoLingua * (preferite.length - pl) / preferite.length;
        if (scritte.length && ind.paroleNomi[ind.name[i]].join(' ') === scritte.join(' ')) v += 0.2;
        scelte.push({ g: i, punti: v });
    }
    scelte.sort((a, b) => b.punti - a.punti || a.g - b.g);
    return scelte.slice(0, limite);
}

// In Bindex una carta europea (inglese, italiano, francese...) è una riga sola per tutte le lingue:
// se il catalogo ha collegato a Bindex la versione inglese e non quella italiana della stessa stampa
// (stessa espansione e numero), vale lo stesso collegamento. Il numero è quello stampato con la sua
// serie: la TG10 di Astri Lucenti è la stessa stampa registrata sia in BRS sia nella sua galleria.
const _RI_EUROPEE = new Set(['INT', 'IT', 'FR', 'DE', 'ES', 'PT', 'NL', 'ES-LA']);
// Anche le lingue asiatiche hanno la stessa numerazione e la stessa pagina Cardmarket (S12, SV2A...): una
// carta coreana o thailandese senza collegamento prende quello della giapponese. Controllato il 23/12/2026
// sul catalogo: stesso Pokémon in 6.702 casi su 6.704. Non le promo (S-P, SM-P...): lì ogni lingua ha i
// suoi numeri, e il Pokémon è quasi sempre un altro.
const _RI_ASIATICHE = ['JP', 'KOR', 'CHN-T', 'CHN', 'TH', 'ID'];     // in ordine di preferenza
function _riChiaveStampa(ind, g) {
    const set = ind.set[g], lingua = ind.dict.lang[ind.lang[g]];
    let numero = ind.numStampato[ind.num[g]];
    if (!numero) return '';
    if (_RI_ASIATICHE.includes(lingua)) {
        const codice = String(ind.dict.set[set]).toUpperCase();
        return codice.endsWith('-P') || (codice.endsWith('P') && !/\d/.test(codice)) ? '' : 'asia|' + codice + '|' + numero;
    }
    if (!_RI_EUROPEE.has(lingua)) return '';
    const s = ind.serieDelSet.get(set);
    if (s && /^\d/.test(numero)) numero = s.serie + numero;
    return (s ? s.base : ind.canonDelSet.get(set) || set) + '|' + numero;
}
function _riPrepSorelle(ind) {
    if (ind.sorelle) return;
    ind.sorelle = new Map();         // stampa → [[totale stampato, specie, terne], ...]
    for (const k of Object.keys(ind.terne)) {
        const g = Number(k);
        const chiave = _riChiaveStampa(ind, g);
        if (!chiave) continue;
        if (!ind.sorelle.has(chiave)) ind.sorelle.set(chiave, []);
        ind.sorelle.get(chiave).push([ind.chiaveTot[ind.den[g]], ind.sp[g], ind.terne[k]]);
    }
}
// Il codice "G1" è sia Generazioni (83 carte) sia Gym Heroes (132): con un totale diverso non è la stessa stampa.
function _riDaSorelle(ind, g) {
    _riPrepSorelle(ind);
    const chiave = _riChiaveStampa(ind, g), totale = ind.chiaveTot[ind.den[g]];
    const terne = (chiave && ind.sorelle.get(chiave) || []).filter(([t, sp]) => (!t || !totale || t === totale) && _riStessaSpecie(sp, ind.sp[g]))
        .flatMap(x => x[2].split(';'));
    if (!chiave.startsWith('asia|')) return terne.join(';');
    // in Bindex la stessa carta asiatica può esserci in più lingue, con la stessa pagina: ne basta una
    const lingua = _RI_ASIATICHE.find(l => terne.some(t => t.split('|')[0].endsWith('@' + l)));
    return terne.filter(t => t.split('|')[0].endsWith('@' + lingua)).join(';');
}

// Lingue in cui il catalogo ha carte di un'espansione ("M2A" → JP, KOR, CHN-T); [] se non conosce il codice.
// Serve per le sigle che Bindex non ha ancora.
function ricercaIndiceLingueDelCodice(ind, codice) {
    const posizioni = ind ? ind.setPerCodice.get(String(codice || '').toUpperCase()) : null;
    if (!posizioni) return [];
    if (!ind.lingueDelSet) {
        ind.lingueDelSet = new Map();
        for (let g = 0; g < ind.n; g++) {
            if (!ind.lingueDelSet.has(ind.set[g])) ind.lingueDelSet.set(ind.set[g], new Set());
            ind.lingueDelSet.get(ind.set[g]).add(ind.dict.lang[ind.lang[g]]);
        }
    }
    return [...new Set([...posizioni].flatMap(p => [...(ind.lingueDelSet.get(p) || [])]))];
}

// Le carte di un'espansione nella lingua della riga: numero stampato ("30") → voce dell'indice.
// Per le espansioni che Bindex non ha ancora, scritte di fila ("m7 1-40", ui/selettore-fila.ui.js).
function ricercaIndiceVociDelCodice(ind, codice, linguaRiga) {
    const posizioni = ind ? ind.setPerCodice.get(String(codice || '').toUpperCase()) : null, voci = new Map();
    if (!posizioni) return voci;
    const lingue = _riLinguePreferite(linguaRiga);
    for (let g = 0; g < ind.n; g++) {
        const l = posizioni.has(ind.set[g]) ? lingue.indexOf(ind.dict.lang[ind.lang[g]]) : -1, n = ind.numStampato[ind.num[g]];
        if (l < 0 || !/^\d+$/.test(n) || ind.dict.name[ind.name[g]].includes('(')) continue;
        if (!voci.has(n) || l < voci.get(n).l) voci.set(n, { g, l });
    }
    return new Map([...voci].map(([n, v]) => [n, v.g]));
}

// true se la voce g è proprio la carta scritta con sigla e numero (o sigla ed energia), non una che ha solo il numero giusto.
function ricercaIndiceHaCodice(ind, g, q) {
    if (!(q.codici || []).some(c => ind.setPerCodice.get(String(c).toUpperCase())?.has(ind.set[g]))) return false;
    if (q.energia) return _riStampaEnergia(ind.dict.num[ind.num[g]]) === String(q.energia).toLowerCase();
    return q.numero == null || ind.chiaveNum[ind.num[g]] === _riNumero(q.numero);
}

// Tutte le carte del catalogo che corrispondono a quello che è scritto (nome, numero, totale, sigla) nella lingua
// della riga: "SIGLA|NUMERO" se Bindex le ha, altrimenti la stampa del catalogo. Con lo stesso Pokémon scritto in
// un'altra forma ("raichu" per Raichu di Alola) conta anche quella: nel dubbio sono due.
// "altroTotale": quelle con nome e numero giusti ma un altro totale stampato ("011/021").
function ricercaIndicePossibili(ind, q, linguaRiga) {
    const possibili = new Set(), altroTotale = new Set();
    const scritte = _riParole(q.nome || '');
    if (!ind || !scritte.length) return { possibili, altroTotale };
    _riPrepNomi(ind);
    const specie = _riSpecie(ind, scritte), numero = q.numero != null ? _riNumero(q.numero) : '';
    const totale = q.totale != null ? _riNumero(q.totale) : '';
    const posizioni = (q.codici || []).length ? new Set(q.codici.flatMap(c => [...(ind.setPerCodice.get(String(c).toUpperCase()) || [])])) : null;
    const riga = _riLinguePreferite(linguaRiga)[0], europea = _RI_EUROPEE.has(riga);
    const linguaOk = ind.dict.lang.map(l => (europea ? _RI_EUROPEE.has(l) : l === riga));
    // "Bastiodon (21/123 … Special Print)": è una stampa particolare di una carta che c'è già
    const stampa = ind.dict.name.map(n => n.includes('('));
    const nomeOk = ind.paroleNomi.map(nomi => scritte.every(t => nomi.some(x => x.startsWith(t))));
    for (let g = 0; g < ind.n; g++) {
        if (!linguaOk[ind.lang[g]] || (numero && ind.chiaveNum[ind.num[g]] !== numero)) continue;
        if (stampa[ind.name[g]] || (posizioni && !posizioni.has(ind.set[g]))) continue;
        if (!nomeOk[ind.name[g]] && !(specie && ind.sp[g] === specie)) continue;
        const terne = ricercaIndiceTerne(ind, g).map(t => t.sigla + '|' + t.numero);
        if (totale && ind.den[g] && ind.chiaveTot[ind.den[g]] !== totale) terne.forEach(t => altroTotale.add(t));
        else (terne.length ? terne : ['catalogo ' + (_riChiaveStampa(ind, g) || g)]).forEach(t => possibili.add(t));
    }
    return { possibili, altroTotale };
}

// Terne Bindex ("SIGLA|NUMERO|VARIANTE") di una voce dell'indice; [] se il catalogo non l'ha collegata.
function ricercaIndiceTerne(ind, g) {
    if (!ind) return [];
    let t = ind.terne[String(g)];
    if (!t) t = _riDaSorelle(ind, g);
    if (!t) return [];
    const viste = new Set();
    return t.split(';').filter(x => !viste.has(x) && viste.add(x))
        .map(x => { const [sigla, numero, variante] = x.split('|'); return { sigla, numero: parseInt(numero, 10), variante }; });
}

// Rete di sicurezza: false solo se la carta di Bindex ("nome") è di sicuro un altro Pokémon rispetto
// alla voce g. Un collegamento sbagliato nel catalogo non deve far aggiungere un'altra carta.
const _RI_CONFUSE = [[29, 32], [137, 233, 474]];   // Nidoran♀/♂ e Porygon/2/Z: dal nome non si distinguono
function ricercaIndiceStessaCarta(ind, g, nome) { return !ind || _riStessaSpecie(ind.sp[g], _riSpecie(ind, _riParole(nome))); }
function ricercaIndiceStessoNome(ind, nome, altro) { return !ind || _riStessaSpecie(_riSpecie(ind, _riParole(nome)), _riSpecie(ind, _riParole(altro))); }
function _riStessaSpecie(a, b) { return !a || !b || a === b || _RI_CONFUSE.some(f => f.includes(a) && f.includes(b)); }

// Dati da mostrare per una voce che Bindex non ha ancora (la cercherà l'estensione).
function ricercaIndiceVoce(ind, g) {
    const set = ind.set[g];
    return {
        nome: ind.dict.name[ind.name[g]] || '',
        // "BRS:TG" + "tg10" si scrive "BRS TG10", come su Cardmarket
        sigla: String(ind.abbrDelSet.get(set) || ind.dict.set[set] || '').split(':')[0],
        setNome: ind.nomeDelSet.get(set) || '',
        numero: String(ind.dict.num[ind.num[g]] || '').replace(/^[a-z]+(?=\d)/, m => m.toUpperCase()),
        totale: ind.dict.den[ind.den[g]] || '',
        lingua: ind.dict.lang[ind.lang[g]] || '',
        setNoto: ind.abbrDelSet.has(set),
    };
}

// true se una voce in "linguaVoce" va bene per una riga in "linguaRiga" (le carte "solo nel catalogo"
// si propongono solo nella lingua della riga: le altre lingue arrivano già dalle carte di Bindex)
function ricercaIndiceLinguaDellaRiga(linguaRiga, linguaVoce) {
    return _riLinguePreferite(linguaRiga).includes(String(linguaVoce || '').toUpperCase());
}

// Carte del catalogo (numeri interni) di una voce dell'indice e posizione della sua espansione: servono
// per leggere i suoi dettagli (ricerca/dettagli/<espansione>.json).
function ricercaIndiceCarteDellaVoce(ind, g) {
    const ids = [];
    for (let k = ind.idStart[g]; k < ind.idStart[g + 1]; k++) ids.push(ind.idVals[k]);
    return { set: ind.set[g], ids };
}

// Link Cardmarket e foto di una carta dalle sue voci nei dettagli del catalogo: pagina della carta se
// c'è, altrimenti il numero di prodotto (Cardmarket porta da solo alla pagina giusta). null se niente.
function ricercaDettagliLink(righe) {
    let url = null, id = null, foto = null;
    for (const r of righe || []) {
        const u = r.cardmarket_url || (r.cards && r.cards.link_cardmarket) || '';
        if (!url && /^https:\/\/www\.cardmarket\.com\/[^?#]*\/Products\/Singles\//.test(u)) url = u.split(/[?#]/)[0];
        if (!id && /^\d+$/.test(String(r.cardmarket_id || ''))) id = String(r.cardmarket_id);
        if (!foto) foto = r.image_url || (r.cards && r.cards.image_url) || null;
    }
    const link = url || (id ? 'https://www.cardmarket.com/it/Pokemon/Products?idProduct=' + id : null);
    return link ? { link, foto } : null;
}

// Foto di una carta dalle sue voci nei dettagli del catalogo, anche quando non ha un link. null se non c'è.
function ricercaDettagliFoto(righe) {
    const r = (righe || []).find(x => x.image_url || (x.cards && x.cards.image_url));
    return r ? r.image_url || r.cards.image_url : null;
}

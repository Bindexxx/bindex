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

function _riPiega(s) {
    return String(s || '').normalize('NFKC').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC');
}
function _riParole(s) { return _riPiega(s).split(/[^\p{L}\p{N}\p{M}'.-]+/u).filter(Boolean); }
function _riNumero(s) { return String(s || '').replace(/\D/g, '').replace(/^0+(?=\d)/, ''); }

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
    ind.chiaveNum = testa.dict.num.map(_riNumero);
    ind.chiaveTot = testa.dict.den.map(_riNumero);
    ind.posLingua = new Map(testa.dict.lang.map((l, i) => [l, i]));
    // sigla scritta (OBF, PAL, SV2A, sv03...) → posizioni dell'espansione nell'indice
    // lo stesso codice può comparire scritto in modi diversi (S8B e S8b): tutte le posizioni
    const posSet = new Map();
    testa.dict.set.forEach((s, i) => { const k = String(s).toUpperCase(); if (!posSet.has(k)) posSet.set(k, []); posSet.get(k).push(i); });
    ind.setPerCodice = new Map();
    const aggiungi = (codice, pos) => {
        const k = String(codice || '').toUpperCase();
        if (!k || pos == null) return;
        if (!ind.setPerCodice.has(k)) ind.setPerCodice.set(k, new Set());
        ind.setPerCodice.get(k).add(pos);
    };
    posSet.forEach((lista, k) => lista.forEach(pos => aggiungi(k, pos)));
    ind.canonDelSet = new Map();     // stessa espansione registrata con codici diversi (HS e HGSS1)
    ind.abbrDelSet = new Map();      // espansione dell'indice → sigla da scrivere (SV03 → OBF)
    ind.nomeDelSet = new Map();
    for (const e of (espansioni || [])) {
        const codici = [e.code, e.abbr, ...(e.codes || [])].filter(Boolean);
        const posizioni = codici.flatMap(c => posSet.get(String(c).toUpperCase()) || []);
        for (const c of codici) for (const p of posizioni) aggiungi(c, p);
        for (const p of posizioni) {
            if (!ind.canonDelSet.has(p)) ind.canonDelSet.set(p, e.code);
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

// q: { nome, numero, totale, codici } come li legge il selettore (_selLeggiTesto).
// Restituisce le voci più probabili: [{ g, punti }], le migliori prima (al massimo "limite").
function ricercaIndiceCerca(ind, q, { lingua = 'IT', limite = 80 } = {}) {
    if (!ind) return [];
    const scritte = _riParole(q.nome || '');
    const numero = q.numero != null ? _riNumero(q.numero) : '';
    const totale = q.totale != null ? _riNumero(q.totale) : '';
    const setOk = new Set();
    (q.codici || []).forEach(c => (ind.setPerCodice.get(String(c).toUpperCase()) || []).forEach(p => setOk.add(p)));
    const conSet = (q.codici || []).length > 0 && setOk.size > 0;
    if (!scritte.length && !(numero && (conSet || totale))) return [];
    const puntiNomi = scritte.length ? _riPuntiNomi(ind, scritte) : null;
    const specie = scritte.length ? _riSpecie(ind, scritte) : 0;
    // un nome che non somiglia a nessuna carta, senza sigla: meglio nessuna proposta che carte a caso
    // con lo stesso numero (resta la ricerca di sempre)
    if (puntiNomi && !specie && !conSet && !puntiNomi.some(p => p !== null)) return [];
    const preferite = _riLinguePreferite(lingua).map(l => ind.posLingua.get(l)).filter(x => x != null);
    const punti = new Float32Array(ind.n);
    let migliore = -Infinity;
    for (let i = 0; i < ind.n; i++) {
        let v = 0;
        if (puntiNomi) {
            const p = puntiNomi[ind.name[i]];
            v += p !== null ? p : (specie && ind.sp[i] === specie ? 0 : _RI_MANCA);
        }
        if (conSet) v += setOk.has(ind.set[i]) ? 0 : _RI_MANCA;
        if (numero) v += ind.chiaveNum[ind.num[i]] === numero ? 0 : (ind.num[i] ? _RI_MANCA : _RI_IGNOTO);
        if (totale) v += ind.chiaveTot[ind.den[i]] === totale ? 0 : (ind.den[i] ? _RI_MANCA : _RI_IGNOTO);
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
        v += pl < 0 ? 0 : 0.3 * (preferite.length - pl) / preferite.length;
        if (scritte.length && ind.paroleNomi[ind.name[i]].join(' ') === scritte.join(' ')) v += 0.2;
        scelte.push({ g: i, punti: v });
    }
    scelte.sort((a, b) => b.punti - a.punti || a.g - b.g);
    return scelte.slice(0, limite);
}

// In Bindex una carta europea (inglese, italiano, francese...) è una riga sola per tutte le lingue:
// se il catalogo ha collegato a Bindex la versione inglese e non quella italiana della stessa stampa
// (stessa espansione e numero), vale lo stesso collegamento.
const _RI_EUROPEE = new Set(['INT', 'IT', 'FR', 'DE', 'ES', 'PT', 'NL', 'ES-LA']);
function _riChiaveStampa(ind, g) { return (ind.canonDelSet.get(ind.set[g]) || ind.set[g]) + '|' + ind.chiaveNum[ind.num[g]]; }
function _riPrepSorelle(ind) {
    if (ind.sorelle) return;
    ind.sorelle = new Map();
    for (const k of Object.keys(ind.terne)) {
        const g = Number(k);
        if (!_RI_EUROPEE.has(ind.dict.lang[ind.lang[g]]) || !ind.chiaveNum[ind.num[g]]) continue;
        const chiave = _riChiaveStampa(ind, g);
        const prima = ind.sorelle.get(chiave);
        ind.sorelle.set(chiave, prima ? prima + ';' + ind.terne[k] : ind.terne[k]);
    }
}

// Terne Bindex ("SIGLA|NUMERO|VARIANTE") di una voce dell'indice; [] se il catalogo non l'ha collegata.
function ricercaIndiceTerne(ind, g) {
    if (!ind) return [];
    let t = ind.terne[String(g)];
    if (!t && _RI_EUROPEE.has(ind.dict.lang[ind.lang[g]])) { _riPrepSorelle(ind); t = ind.sorelle.get(_riChiaveStampa(ind, g)); }
    if (!t) return [];
    const viste = new Set();
    return t.split(';').filter(x => !viste.has(x) && viste.add(x))
        .map(x => { const [sigla, numero, variante] = x.split('|'); return { sigla, numero: parseInt(numero, 10), variante }; });
}

// Dati da mostrare per una voce che Bindex non ha ancora (la cercherà l'estensione).
function ricercaIndiceVoce(ind, g) {
    const set = ind.set[g];
    return {
        nome: ind.dict.name[ind.name[g]] || '',
        sigla: ind.abbrDelSet.get(set) || ind.dict.set[set] || '',
        setNome: ind.nomeDelSet.get(set) || '',
        numero: ind.dict.num[ind.num[g]] || '',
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

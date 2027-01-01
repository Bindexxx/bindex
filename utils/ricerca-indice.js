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
const _RI_ALTRO_NOME = -10;      // senza sigla il nome conta più del numero: "siking 54" (non c'è) dà i Seaking, non le n. 54
const _RI_IGNOTO = Math.log(0.4); // dato che il catalogo non registra per quella voce
const _RI_REFUSO = -1;           // nome trovato solo con un errore di battitura, più quanto è diverso (mezzo punto o più)
const _RI_DENTRO = -0.3;         // un pezzo in mezzo al nome: "zard" per Charizard, "saur" per Bulbasaur
const _RI_SUONO = -0.5;          // nome scritto a orecchio: "pica" per Pikachu
const _RI_ALTRI = -0.6;           // "giar" è l'inizio di Giardino, ma suona come Gyarados: prima il Pokémon
const _RI_STRANIERA = -0.6;      // parola che c'è solo in nomi di altre lingue: "pica" per Picassaut (Pikipek in francese)
const _RI_FORESTIERO = -0.3;     // nome mai stampato nella lingua della riga: "melo" trova anche Mélofée (Clefairy), ma dopo
const _RI_SOLO_SPECIE = -0.5;    // "raichu alola": gli altri Raichu vengono dopo quello di Alola
const _RI_SERIE = -0.4;          // scritto "10" e la carta è la TG10: possibile, ma prima le n. 10
const _RI_IDENTICO = 0.2;        // a parità, prima chi si chiama proprio come hai scritto

function _riPiega(s) {
    return String(s || '').normalize('NFKC').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC');
}
function _riParole(s) { return _riPiega(s).split(/[^\p{L}\p{N}\p{M}'.-]+/u).filter(Boolean); }
// "GRA", "LIG"… le energie senza numero dei set asiatici hanno al suo posto l'inizio del tipo; "" per tutte le altre.
function _riStampaEnergia(s) { return /^[a-z]{3}$/i.test(String(s || '')) ? String(s).toLowerCase() : ''; }
function _riNumero(s) { return String(s || '').replace(/\D/g, '').replace(/^0+(?=\d)/, ''); }

// Come suona una parola, per chi scrive a orecchio: "pica" = "pika", "raiciu" = "raichu", "vartortle" = "wartortle",
// "miutu" = "mewtwo". Restano diverse "sh", "ch" e "j" ("scia" è Shaymin prima di Salamence); _riSuonoSemplice le
// confonde con s, c e g: "carizard" = "charizard".
function _riSuono(s) {
    return _riPiega(s).replace(/[^a-z]/g, '').replace(/ph/g, 'f').replace(/gh/g, 'g').replace(/x/g, 'cs').replace(/s(?:c?h|ci(?=[aou])|c(?=[eiy]))/g, 'x')
        .replace(/ew/g, 'iu').replace(/[vw]/g, 'u').replace(/y/g, 'i').replace(/ck|k|q/g, 'c').replace(/ch|ci(?=[aou])/g, 'k').replace(/gi(?=[aou])/g, 'j')
        .replace(/h/g, '').replace(/(.)\1+/g, '$1');
}
function _riSuonoSemplice(suono) { return suono.replace(/[xz]/g, 's').replace(/k/g, 'c').replace(/j/g, 'g').replace(/(.)\1+/g, '$1'); }

// Quanto sono diversi due suoni (semplici), contando del secondo solo la parte che serve. Le vocali pesano la metà: in
// inglese si leggono in un altro modo ("siking" per Seaking, "ambreon" per Umbreon). Si ferma appena supera "max".
const _RI_PESI = Array.from({ length: 128 }, (_, c) => ('aeiou'.includes(String.fromCharCode(c)) ? 0.5 : 1));
function _riStonatura(scritta, nome, max) {
    const m = scritta.length, n = Math.min(nome.length, m + 4);
    let prec = [0], riga = [], minimo = 0;
    for (let j = 1; j <= n; j++) prec[j] = prec[j - 1] + _RI_PESI[nome.charCodeAt(j - 1)];
    for (let i = 1; i <= m; i++) {
        const x = scritta.charCodeAt(i - 1), px = _RI_PESI[x];
        minimo = riga[0] = prec[0] + px;
        for (let j = 1; j <= n; j++) {
            const y = nome.charCodeAt(j - 1), py = _RI_PESI[y];
            let v = prec[j - 1] + (x === y ? 0 : px + py === 1 ? 0.5 : 1);
            if (prec[j] + px < v) v = prec[j] + px;
            if (riga[j - 1] + py < v) v = riga[j - 1] + py;
            riga[j] = v;
            if (v < minimo) minimo = v;
        }
        if (minimo > max) return max + 1;
        const t = prec; prec = riga; riga = t;
    }
    return minimo;
}
// Quanto si accetta per una parola: niente fino a tre lettere, poi un po' di più ogni volta che si allunga.
function _riTolleranza(scritta) { return [0, 0, 0, 0, 0.5, 1, 1, 1.5][scritta.length] ?? 2; }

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

// Espansioni che per Cardmarket hanno un'altra sigla: con quella del catalogo ("TR") sarebbe un altro set (Team Rocket).
const _RI_SIGLE_CARDMARKET = { GYM1: 'GH', GYM2: 'GC', EX7: 'TRR', EX16: 'PK', POP6: 'POP6', POP8: 'POP8' };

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
    ind.altriDelSet = new Map();     // due espansioni registrate con lo stesso codice ("G1": Generazioni e Gym Heroes)
    ind.abbrDelSet = new Map();      // espansione dell'indice → sigla da scrivere (SV03 → OBF)
    ind.nomeDelSet = new Map();
    ind.annoDelSet = new Map();
    ind.nomiDelCodice = new Map();   // sigla (OBF, SV03) → nomi dell'espansione, in italiano e in inglese
    ind.serieDelSet = new Map();     // espansione a parte di una serie speciale (SWSH9TG) → { base: 'SWSH9', serie: 'tg' }
    const codiciNoti = new Set((espansioni || []).map(e => e.code));
    const nomiInglesi = new Set((espansioni || []).filter(e => (e.langs || []).includes('INT')).map(e => e.name));
    for (const e of (espansioni || [])) {
        const it = e.it !== e.name && nomiInglesi.has(e.it) ? '' : e.it;      // Supreme Victors in italiano è registrato come "Arceus", che è un altro set
        const serie = /^(.+?)(TG|GG|SV)$/.exec(String(e.code || '')), sigla = _RI_SIGLE_CARDMARKET[e.code] || e.abbr;
        const codici = [e.code, e.abbr, sigla, ...(e.codes || [])].filter(Boolean);
        const posizioni = codici.flatMap(c => posSet.get(String(c).toUpperCase()) || []);
        for (const c of codici) if (!ind.nomiDelCodice.has(String(c).toUpperCase())) ind.nomiDelCodice.set(String(c).toUpperCase(), [it, e.name].filter(Boolean));
        for (const c of codici) for (const p of posizioni) aggiungi(c, p);
        for (const p of posizioni) {
            if (!ind.canonDelSet.has(p)) ind.canonDelSet.set(p, e.code);
            else if (ind.canonDelSet.get(p) !== e.code) ind.altriDelSet.set(p, [...(ind.altriDelSet.get(p) || []), e.code]);
            if (serie && codiciNoti.has(serie[1]) && !ind.serieDelSet.has(p)) ind.serieDelSet.set(p, { base: serie[1], serie: serie[2].toLowerCase() });
            if (!ind.abbrDelSet.has(p)) ind.abbrDelSet.set(p, sigla || e.code);
            if (!ind.nomeDelSet.has(p)) ind.nomeDelSet.set(p, it || e.name || '');
            if (!ind.annoDelSet.has(p)) ind.annoDelSet.set(p, String(e.year || ''));
        }
    }
    ind.paroleNomi = null;           // calcolate alla prima ricerca per nome
    return ind;
}

// Le espansioni che Bindex ha e il catalogo non ha ancora collegato, perché messe direttamente nel DB (sql/198): la carta si
// riconosce dall'espansione (tcgdex_id) e dal numero, "LTR rc5" è la n. 5 di LTR-RC. Solo dove il catalogo non collega quasi
// niente (e allora per nome, a un'altra carta: Turtwig di POP Serie 6 a quello di POP Serie 9) e ogni numero è lo stesso Pokémon
// in tutte le lingue (nella Collezione Classica del 30° no). Che la carta in Bindex ci sia lo dice poi il DB
// (_selAggiungiDaIndice). sigle = [{ sigla, lingua, tcgdex, stampato }].
function ricercaIndiceCollega(ind, sigle) {
    const note = new Set(sigle.map(s => s.sigla)), delCodice = new Map(sigle.filter(s => s.tcgdex && s.lingua === 'INT').map(s => [String(s.tcgdex).toUpperCase(), s]));
    const europea = ind.dict.lang.map(l => _RI_EUROPEE.has(l)), numeri = ind.numStampato.map(n => /^([a-z]*)(\d+)$/.exec(n)), gruppi = new Map();
    // le espansioni di Bindex di ogni codice dell'indice, quasi sempre una; se sono due decide il totale stampato ("96/132")
    const delSet = ind.dict.set.map((_, p) => [ind.canonDelSet.get(p), ...(ind.altriDelSet.get(p) || [])].map(c => delCodice.get(String(c).toUpperCase())).filter(Boolean)
        .map(s => ({ sigla: s.sigla, totale: String(s.stampato || ''), serie: new Map() })));
    // le lettere del numero dicono la serie speciale; null se Bindex non ce l'ha
    const gruppo = (suo, serie) => {
        const sigla = !serie || suo.endsWith('-' + serie) ? suo : `${suo}-${serie}`;
        if (note.has(sigla) && !gruppi.has(sigla)) gruppi.set(sigla, { voci: [], stampe: new Map(), diversa: false });
        return gruppi.get(sigla) || null;
    };
    for (let g = 0; g < ind.n; g++) {
        const sue = delSet[ind.set[g]], n = sue.length && europea[ind.lang[g]] ? numeri[ind.num[g]] : null;
        if (!n) continue;
        const set = sue.length > 1 ? sue.find(s => s.totale === ind.chiaveTot[ind.den[g]]) || sue[0] : sue[0];
        if (!set.serie.has(n[1])) set.serie.set(n[1], gruppo(set.sigla, n[1].toUpperCase()));
        const x = set.serie.get(n[1]);
        if (!x) continue;
        const stampa = x.stampe.get(n[2]) || { specie: ind.sp[g], collegata: false };
        x.stampe.set(n[2], stampa);
        if (!_riStessaSpecie(stampa.specie, ind.sp[g])) x.diversa = true;
        stampa.specie = stampa.specie || ind.sp[g];
        if (ind.terne[g]) stampa.collegata = true;
        x.voci.push(g);
    }
    ind.presunte = new Map();
    gruppi.forEach(({ voci, stampe, diversa }, sigla) => {
        if (!diversa && [...stampe.values()].filter(s => s.collegata).length < stampe.size / 5) voci.forEach(g => ind.presunte.set(g, `${sigla}|${numeri[ind.num[g]][2]}|normale`));
    });
    // le carte delle Collezioni Classiche registrate col numero di allora o in un altro ordine (utils/collezioni-classiche.js)
    const feste = ind.dict.set.map(s => /^(?:CEL|30C)$/i.test(s));
    for (let g = 0; g < ind.n; g++) {
        const c = feste[ind.set[g]] ? classicaDelCatalogo(ind.dict.set[ind.set[g]], ind.numStampato[ind.num[g]], ind.chiaveTot[ind.den[g]], ind.dict.name[ind.name[g]]) : null;
        if (c && note.has(c.sigla)) ind.presunte.set(g, `${c.sigla}|${c.numero}|normale`);
    }
}

// Le tabelle che servono alla prima ricerca, da preparare una alla volta appena l'indice è aperto.
function ricercaIndicePreparativi(ind, linguaRiga = 'IT') {
    return [() => _riElencoNomi(ind, linguaRiga), () => ricercaIndiceLingueDelCodice(ind, ''), () => _riPrepSorelle(ind)];
}

function _riPrepNomi(ind) {
    if (ind.paroleNomi) return;
    ind.paroleNomi = ind.dict.name.map(_riParole);
    const tutte = new Set();
    ind.paroleNomi.forEach(p => p.forEach(x => tutte.add(x)));
    ind.vocabolario = [...tutte];
}

// true se una parola di un nome comincia così, anche dopo un trattino o un apostrofo ("ex" in "Zacian-ex", "z" in
// "Porygon-Z") o senza il trattino ("hooh" = "Ho-Oh").
function _riComincia(parola, t) {
    return parola.startsWith(t) || parola.includes('-' + t) || parola.includes("'" + t) || (t.length > 2 && parola.includes('-') && parola.replace(/-/g, '').startsWith(t));
}

// Specie nominata nel testo (in qualunque lingua), 0 se nessuna. "ho oh" = "ho-oh".
function _riSpecie(ind, parole) {
    for (let i = 0; i < parole.length; i++) {
        for (const n of [3, 2, 1]) {
            const pezzo = parole.slice(i, i + n);
            const trovata = pezzo.length === n && (ind.specie[pezzo.join(' ')] || ind.specie[pezzo.join('-')]);
            if (trovata) return trovata;
        }
    }
    return 0;
}

// Le parole e i nomi che si usano per una riga: quelli della sua lingua e quelli inglesi (il nome internazionale); su
// una riga asiatica anche gli italiani, perché si scrive in lettere latine. Calcolati una volta per lingua.
function _riNomiDellaRiga(ind, linguaRiga) {
    _riPrepNomi(ind);
    const lingue = _riLinguePreferite(linguaRiga), tutte = [...new Set([...lingue, 'INT', ...(_RI_EUROPEE.has(lingue[0]) ? [] : ['IT'])])];
    const chiave = tutte.join();
    if (!ind.nomiPerRiga) ind.nomiPerRiga = new Map();
    if (!ind.nomiPerRiga.has(chiave)) {
        const ok = ind.dict.lang.map(l => tutte.includes(l)), sua = ind.posLingua.get(lingue[0]);
        const conta = new Uint32Array(ind.dict.name.length), sue = new Uint8Array(ind.dict.name.length), specieDelNome = new Uint16Array(ind.dict.name.length), dellaSpecie = [];
        for (let g = 0; g < ind.n; g++) {
            if (!ok[ind.lang[g]]) continue;
            conta[ind.name[g]]++;
            specieDelNome[ind.name[g]] = ind.sp[g];
            dellaSpecie[ind.sp[g]] = (dellaSpecie[ind.sp[g]] || 0) + 1;
            if (ind.lang[g] === sua) sue[ind.name[g]] = 1;
        }
        const parole = new Set();
        conta.forEach((n, k) => { if (n) ind.paroleNomi[k].forEach(x => parole.add(x)); });
        ind.nomiPerRiga.set(chiave, { ok, conta, sue, specieDelNome, dellaSpecie, parole: [...parole], suoni: null, sentite: new Map(), elenco: null });
    }
    return ind.nomiPerRiga.get(chiave);
}

// Le parole dei nomi di una riga per una scritta a orecchio, da tre lettere in su: "simili" suonano uguale ("pica" →
// pikachu) o la contengono ("zard" → charizard), "vicine" quasi ("siking" → seaking). null se non servono: è una parola
// intera o l'inizio di un Pokémon. Se cominciano così solo altri nomi ("giar": Giardiniere) si aggiungono i Pokémon
// (Gyarados) e nostra = true. Le ultime risposte restano da parte: per la stessa ricerca servono più volte.
function _riDiPokemon(ind, parola) { return !!(ind.specie[parola] || ind.specie[parola.split(/['-]/)[0]]); }
function _riAOrecchio(ind, nostri, scritta) {
    if (!nostri.sentite.has(scritta)) {
        if (nostri.sentite.size > 100) nostri.sentite.clear();
        nostri.sentite.set(scritta, _riSentite(ind, nostri, scritta));
    }
    return nostri.sentite.get(scritta);
}
function _riSentite(ind, nostri, scritta) {
    const cosi = nostri.parole.filter(v => _riComincia(v, scritta));
    if (cosi.some(v => v === scritta || _riDiPokemon(ind, v))) return null;
    const r = { nostra: cosi.length > 0, simili: new Map(), vicine: new Map() }, suono = scritta.length >= 3 && !/\d/.test(scritta) ? _riSuono(scritta) : '', semplice = _riSuonoSemplice(suono);
    if (!nostri.suoni) nostri.suoni = nostri.parole.map(v => { const x = _riSuono(v); return { v, suono: x, semplice: _riSuonoSemplice(x), pokemon: _riDiPokemon(ind, v) }; });
    const dentro = punti => nostri.suoni.forEach(x => { if (scritta.length > 2 && x.pokemon && x.v.includes(scritta)) r.simili.set(x.v, punti); });
    if (!r.nostra) dentro(_RI_DENTRO);
    if (r.simili.size || semplice.length < (scritta.length > 3 ? 2 : 3)) { if (r.nostra) dentro(_RI_SUONO - 0.2); return r; }
    let pokemon = false;
    nostri.suoni.forEach(x => {
        if (!x.semplice.startsWith(semplice) || (r.nostra && !x.pokemon)) return;
        r.simili.set(x.v, x.suono.startsWith(suono) ? _RI_SUONO : _RI_SUONO - 0.2);
        pokemon = pokemon || x.pokemon;
    });
    if (r.nostra && !pokemon) dentro(_RI_SUONO - 0.2);      // "chu" è anche l'inizio di Chuck: prima lui, poi Pikachu e Raichu
    // "raiku" suona come Raichu e Rayquaza ma può essere Raikou
    if (r.nostra || (pokemon && scritta.length < 5)) return r;
    const max = _riTolleranza(scritta);
    if (max) nostri.suoni.forEach(x => {
        const d = r.simili.has(x.v) ? 0 : _riStonatura(semplice, x.semplice, max);
        if (d && d <= max) r.vicine.set(x.v, _RI_REFUSO - d - (x.pokemon ? 0 : 0.25));
    });
    // un errore di battitura in un nome di un'altra lingua
    const errori = scritta.length >= 8 ? 2 : 1;
    if (scritta.length >= 4 && !r.simili.size && !r.vicine.size && !ind.vocabolario.some(v => v.startsWith(scritta))) {
        ind.vocabolario.forEach(v => {
            if (_riDistanza(scritta, v.slice(0, Math.max(scritta.length, Math.min(v.length, scritta.length + errori))), errori) <= errori || _riDistanza(scritta, v, errori) <= errori) r.vicine.set(v, _RI_REFUSO - 0.5);
        });
    }
    return r;
}

// Punteggio per ogni nome del dizionario: 0 = tutte le parole trovate; _RI_SUONO, _RI_STRANIERA, _RI_REFUSO per ogni
// parola trovata solo a orecchio, in un'altra lingua o con un errore di battitura; null = no. Due o tre lettere valgono
// solo per i nomi della lingua della riga: nelle altre lingue ce n'è sempre qualcuno che comincia così.
function _riPuntiNomi(ind, scritte, linguaRiga) {
    const nostri = _riNomiDellaRiga(ind, linguaRiga);
    const sostituti = scritte.map(t => _riAOrecchio(ind, nostri, t));
    const punti = new Array(ind.dict.name.length), corto = scritte.join('').length <= 3;
    for (let k = 0; k < punti.length; k++) {
        const nw = ind.paroleNomi[k], nostro = nostri.conta[k] > 0;
        let p = nostro ? 0 : corto ? null : _RI_FORESTIERO;
        for (let j = 0; j < scritte.length && p !== null; j++) {
            const alt = sostituti[j];
            if (nw.some(x => _riComincia(x, scritte[j]))) { if (alt) p += !alt.nostra ? _RI_STRANIERA : alt.simili.size ? _RI_ALTRI : 0; }
            else if (alt && nw.some(x => alt.simili.has(x) || alt.vicine.has(x))) p += Math.max(...nw.map(x => alt.simili.get(x) ?? alt.vicine.get(x) ?? -9));
            else p = null;
        }
        punti[k] = p;
    }
    return punti;
}

// true se c'è una carta con un nome che ha tutte queste parole, anche solo cominciate ("mew ex", "charizard bra"), e con
// quel numero, se c'è; false se no, null se l'indice non c'è ancora. Le ultime risposte restano da parte: per le carte di
// fila la stessa domanda si ripete a ogni numero.
function ricercaIndiceNomeEsiste(ind, parole, linguaRiga, numero = null) {
    if (!ind) return null;
    const scritte = parole.flatMap(_riParole), { ok, conta } = _riNomiDellaRiga(ind, linguaRiga), chiave = linguaRiga + '|' + scritte.join(' ');
    if (!scritte.length) return false;
    if (!ind.nomiChiesti || ind.nomiChiesti.size > 200) ind.nomiChiesti = new Map();
    if (!ind.nomiChiesti.has(chiave)) {
        const nomi = new Set();
        ind.paroleNomi.forEach((suoi, k) => { if (conta[k] && scritte.every(t => suoi.some(x => _riComincia(x, t))) && !ind.dict.name[k].includes('(')) nomi.add(k); });
        ind.nomiChiesti.set(chiave, { nomi, numeri: null });
    }
    const r = ind.nomiChiesti.get(chiave);
    if (numero == null || !r.nomi.size) return r.nomi.size > 0;
    if (!r.numeri) {
        r.numeri = new Set();
        for (let g = 0; g < ind.n; g++) if (ok[ind.lang[g]] && r.nomi.has(ind.name[g])) r.numeri.add(ind.chiaveNum[ind.num[g]]);
    }
    return r.numeri.has(_riNumero(numero));
}

// I nomi di carta di una riga, uno per ogni modo di chiamarla: "Pikachu-ex" = "Pikachu ex", "Charizard e Braixen GX" =
// "Charizard & Braixen GX", "V ASTRO" = "VSTAR". Il nome che si mostra è il più stampato.
function _riChiaveNome(s) {
    return _riPiega(s).replace(/[’`]/g, "'").replace(/[-–]/g, ' ').replace(/ & /g, ' e ').replace(/\bv astro\b/g, 'vstar').replace(/\bv unione\b/g, 'v union').replace(/ (?=[♀♂])/g, '').replace(/\s+/g, ' ').trim();
}
function _riUnito(s) { return s.replace(/[ .']/g, ''); }      // "ho oh" = "hooh", "mr mime" = "mr. mime"
function _riElencoNomi(ind, linguaRiga) {
    const nostri = _riNomiDellaRiga(ind, linguaRiga);
    if (!nostri.elenco) {
        nostri.elenco = new Map();
        nostri.conta.forEach((quante, k) => {
            const nome = ind.dict.name[k];
            if (!quante || !nome || /[([]/.test(nome)) return;
            const chiave = _riChiaveNome(nome), specie = ind.specie[chiave] || ind.specie[_riPiega(nome)] || 0;      // "ho oh" o "ho-oh"
            const e = nostri.elenco.get(chiave) || { chiave, nome, forma: 0, stampe: 0, sua: false, pokemon: specie > 0, specie: specie || nostri.specieDelNome[k], unito: _riUnito(chiave), suono: _riSuono(chiave) };
            if (quante > e.forma) { e.nome = nome; e.forma = quante; }
            e.stampe += quante;
            e.sua = e.sua || nostri.sue[k] > 0;
            nostri.elenco.set(chiave, e);
        });
        // chi c'è solo in una forma ("Obstagoon di Galar", "Ogerpon Maschera Turchese-ex"): vale la più stampata
        const forme = new Map(), nomi = [...nostri.elenco.values()], conNome = new Set(nomi.filter(e => e.pokemon).map(e => e.specie));
        nomi.sort((a, b) => b.sua - a.sua || b.stampe - a.stampe).forEach(e => { if (e.specie && !conNome.has(e.specie) && !forme.has(e.specie)) forme.set(e.specie, e); });
        forme.forEach(e => { e.pokemon = true; });
        // un Pokémon vale per tutte le sue carte, anche "Charizard-ex" e "Dark Charizard"
        nomi.forEach(e => { e.semplice = _riSuonoSemplice(e.suono); if (e.pokemon) e.stampe = Math.max(e.stampe, nostri.dellaSpecie[e.specie] || 0); });
    }
    return nostri.elenco;
}

// I nomi per completare il testo mentre lo scrivi. Prima i Pokémon che cominciano così, da quello con più carte ("char" →
// Charizard, Charmander…), poi gli altri nomi, anche se comincia così una parola in mezzo ("koko" → Tapu Koko), poi chi
// suona uguale e chi ha il testo in mezzo. Se nessun Pokémon comincia così, questi vanno per primi ("pica" → Pikachu,
// "giar" → Gyarados prima di Giardiniere, "zard" → Charizard), a meno che sia una parola intera ("ball"). Se non c'è
// niente di tutto questo, quelli che suonano quasi uguale ("siking" → Seaking, "charzard" → Charizard). Un nome straniero
// intero dà il nostro ("glurak" → Charizard). Con orecchio = false solo chi comincia proprio così. Basta una lettera.
// [{ nome, certo, vero, pokemon }], certo = false per i quasi uguali, vero = comincia proprio così (il nome o una parola).
function ricercaIndiceNomi(ind, testo, linguaRiga, limite = 5, { orecchio = true } = {}) {
    const scritto = _riChiaveNome(testo);
    if (!ind || !scritto) return [];
    const finito = /\s$/.test(testo), t = finito ? scritto + ' ' : scritto, unito = _riUnito(scritto);
    const elenco = _riElencoNomi(ind, linguaRiga), straniero = elenco.has(scritto) ? 0 : ind.specie[scritto] || 0;
    const suono = !orecchio || finito || scritto.length < 3 || ind.specie[scritto] ? '' : _riSuono(scritto), semplice = _riSuonoSemplice(suono);
    const sente = semplice.length >= (scritto.length > 3 ? 2 : 3);
    const nomi = [...elenco.values()].filter(e => scritto.length < 2 || !scritto.startsWith(e.chiave));      // non quello già scritto, tranne "N"
    const pokemon = [], altri = [], sentiti = [], sentitiAltri = [], lontani = [], dentro = [];
    let intera = false;
    for (const e of nomi) {
        const inizio = e.chiave.startsWith(t) || (!finito && unito.length > 2 && e.unito.startsWith(unito));
        if (e.pokemon && (inizio || (straniero && e.specie === straniero))) pokemon.push([e, 1]);
        else if (inizio || (scritto.length > 2 && e.chiave.includes(' ' + t))) { altri.push([e, inizio]); intera = intera || (' ' + e.chiave + ' ').includes(' ' + scritto + ' '); }
        else if (sente && e.semplice.startsWith(semplice)) (e.pokemon ? sentiti : sentitiAltri).push([e, e.suono.startsWith(suono)]);
        else if (e.pokemon && orecchio && !finito && unito.length > 2 && e.unito.includes(unito)) dentro.push([e, 1]);
    }
    const quasi = tipo => nomi.filter(e => e.pokemon === tipo).map(e => [e, -_riStonatura(semplice, e.semplice, max)]).filter(([, x]) => x && -x <= max)
        .sort(([a, x], [b, y]) => y - x || b.stampe - a.stampe).slice(0, 6);
    const max = sente && !pokemon.length && !altri.length && !dentro.length && (!sentiti.length || scritto.length > 4) ? _riTolleranza(scritto) : 0;
    // "eevi" è Eevee prima di Eviolite, ma "cristalo" è Cristallo prima di Crustle
    if (max) quasi(true).forEach(x => (x[1] < -0.5 && sentitiAltri.length ? lontani : sentiti).push(x));
    if (max && !sentiti.length && !sentitiAltri.length) sentitiAltri.push(...quasi(false));
    if (!pokemon.length) sentiti.unshift(...dentro.splice(0));
    // i Pokémon dal più stampato, gli altri prima nella lingua della riga
    const ordina = l => l.sort(([a, x], [b, y]) => b.pokemon - a.pokemon || (a.pokemon ? y - x || b.stampe - a.stampe || b.sua - a.sua : b.sua - a.sua || y - x || b.stampe - a.stampe)).map(([e, x]) => ({ nome: e.nome, certo: x >= 0, vero: l === pokemon || l === altri, pokemon: e.pokemon }));
    const secondi = [altri, sentiti].map(ordina);
    if (!pokemon.length && !intera) secondi.reverse();
    return [...ordina(pokemon), ...secondi.flat(), ...ordina(sentitiAltri), ...ordina(lontani), ...ordina(dentro)].slice(0, limite);
}

// Il Pokémon che hai cominciato a scrivere, se può essere solo lui: "chari" → "charizard", a orecchio "pica" → "pikachu".
// null se non si sa ancora ("char": Charmander, Charizard…) o se il nome è già intero.
function ricercaIndiceNomeUnico(ind, testo, linguaRiga) {
    const [parola, altra] = _riParole(testo);
    if (!ind || altra || !parola || parola.length < 3 || ind.specie[parola]) return null;
    const nostri = _riNomiDellaRiga(ind, linguaRiga), cosi = nostri.parole.filter(v => _riComincia(v, parola));
    const possibili = cosi.length ? cosi : [..._riAOrecchio(ind, nostri, parola).simili.keys()].filter(v => _riDiPokemon(ind, v));
    const nome = possibili.filter(v => ind.specie[v]).sort((a, b) => a.length - b.length)[0];
    return nome && possibili.every(v => v.startsWith(nome)) ? nome : null;
}

// true se una carta si chiama proprio così ("Pikachu", "Ricerca Accademica").
function ricercaIndiceNomeIntero(ind, testo, linguaRiga) {
    const scritto = _riChiaveNome(testo);
    return !!ind && !!scritto && (!!ind.specie[scritto] || _riElencoNomi(ind, linguaRiga).has(scritto));
}

// I set in cui c'è una carta con quel nome: le sigle di Bindex, più i codici del catalogo per le carte che Bindex non ha.
// Passa tutto l'indice (qualche decina di millisecondi): gli ultimi nomi restano da parte e con "subito" si risponde
// solo per quelli, null se non si sa ancora.
function ricercaIndiceSetDelNome(ind, nome, linguaRiga, { subito = false } = {}) {
    if (!ind) return null;
    const chiave = linguaRiga + '|' + _riParole(nome).join(' ');
    if (!ind.setDelNome) ind.setDelNome = new Map();
    if (subito || ind.setDelNome.has(chiave)) return ind.setDelNome.get(chiave) || null;
    _riPrepNomi(ind);
    const scritte = _riParole(nome), specie = ind.specie[scritte.join(' ')] || 0, set = new Set();
    const riga = _riLinguePreferite(linguaRiga)[0], europea = _RI_EUROPEE.has(riga);
    const nomeOk = ind.paroleNomi.map(nomi => scritte.length > 0 && scritte.every(t => nomi.some(x => _riComincia(x, t))));
    for (let g = 0; g < ind.n; g++) {
        if (!nomeOk[ind.name[g]] && !(specie && ind.sp[g] === specie)) continue;
        const lingua = ind.dict.lang[ind.lang[g]];
        if (europea ? !_RI_EUROPEE.has(lingua) : lingua !== riga) continue;
        const terne = ricercaIndiceTerne(ind, g);
        terne.forEach(t => set.add(t.sigla));
        if (!terne.length) set.add(String((europea && ind.canonDelSet.get(ind.set[g])) || ind.dict.set[ind.set[g]]).toUpperCase());
    }
    if (ind.setDelNome.size > 30) ind.setDelNome.clear();
    ind.setDelNome.set(chiave, set);
    return set;
}

// Le espansioni che il catalogo ha in una lingua e che non sono collegate a Bindex: { codici, nomi, anno }. codici =
// quello delle carte ("M2A", "SV9A"); in inglese prima l'abbreviazione ("LTR") e poi il codice dell'espansione ("BW11").
function ricercaIndiceEspansioniSole(ind, lingua) {
    if (!ind) return [];
    const inglese = lingua === 'INT', sue = ind.dict.lang.map(l => l === lingua || (inglese && l === 'IT')), espansioni = new Map();
    for (let g = 0; g < ind.n; g++) {
        if (!sue[ind.lang[g]]) continue;
        const pos = ind.set[g], codice = String((inglese ? ind.canonDelSet.get(pos) : ind.dict.set[pos]) || '').toUpperCase();
        if (!espansioni.has(codice)) espansioni.set(codice, { codici: inglese ? [String(ind.abbrDelSet.get(pos)).toUpperCase(), codice] : [codice], nomi: ind.nomiDelCodice.get(codice) || [], anno: ind.annoDelSet.get(pos) || '', carte: 0, collegate: 0 });
        const e = espansioni.get(codice);
        e.carte++;
        if (ind.terne[g] || (ind.presunte && ind.presunte.has(g))) e.collegate++;
    }
    return [...espansioni.values()].filter(e => e.codici[e.codici.length - 1] && e.collegate < e.carte / 5);
}

// Lingue dell'indice da preferire per la lingua della riga: prima quella, poi le altre.
function _riLinguePreferite(linguaRiga) {
    const l = String(linguaRiga || 'IT').toUpperCase();
    const mappa = { EN: ['INT'], IT: ['IT', 'INT'], JP: ['JP'], KOR: ['KOR'], KO: ['KOR'], CHN: ['CHN'], 'CHN-T': ['CHN-T'], ZH: ['CHN'] };
    return mappa[l] || [l, 'INT'];
}

// q: { nome, numero, totale, codici, serieStampata } come li legge il selettore (_selLeggiTesto).
// serieStampata = "TG" se hai scritto "TG10": allora vale solo il numero 10 di quella serie. lettera = "a" se hai scritto "121a".
// Restituisce le voci più probabili: [{ g, punti }], le migliori prima (al massimo "limite").
function ricercaIndiceCerca(ind, q, { lingua = 'IT', limite = 80 } = {}) {
    if (!ind) return [];
    const scritte = _riParole(q.nome || '');
    const numero = q.numero != null ? _riNumero(q.numero) : '';
    const energia = q.energia ? String(q.energia).toLowerCase() : '';
    const conSerie = numero && q.serieStampata ? String(q.serieStampata).toLowerCase() + numero : '';
    const conLettera = numero && q.lettera ? numero + q.lettera : '';
    const totale = q.totale != null ? _riNumero(q.totale) : '';
    const setOk = new Set(), setAsia = new Set();
    (q.codici || []).map(c => String(c).toUpperCase()).forEach(c => {
        (ind.setPerCodice.get(c) || []).forEach(p => setOk.add(p));
        // le promo asiatiche sono registrate sia "XY-P" sia "XYP", che per le carte inglesi sono altre promo
        if (c.endsWith('-P')) (ind.setPerCodice.get(c.slice(0, -2) + 'P') || []).forEach(p => setAsia.add(p));
    });
    const conSet = (q.codici || []).length > 0 && setOk.size + setAsia.size > 0;
    const europea = ind.dict.lang.map(l => _RI_EUROPEE.has(l));
    if (!scritte.length && !(numero && (conSet || totale || conSerie)) && !(energia && conSet)) return [];
    const puntiNomi = scritte.length ? _riPuntiNomi(ind, scritte, lingua) : null;
    // un punteggio per ogni modo di scrivere il numero (il primo del dizionario è "nessun numero")
    const puntiNum = energia ? ind.dict.num.map(n => (_riStampaEnergia(n) === energia ? 0 : _RI_MANCA)) : numero ? ind.numStampato.map((n, k) => {
        if (!k) return conSerie || conLettera ? _RI_MANCA : _RI_IGNOTO;        // le carte senza numero non sono la "RC6"
        if (conSerie) return n === conSerie ? 0 : _RI_MANCA;
        if (conLettera) return n === conLettera ? 0 : ind.chiaveNum[k] === numero ? _RI_SERIE : _RI_MANCA;       // "121a": poi la n. 121
        return ind.chiaveNum[k] !== numero ? _RI_MANCA : /^[a-z]/.test(n) ? _RI_SERIE : 0;
    }) : null;
    const specie = scritte.length ? _riSpecie(ind, scritte) : 0;
    // un nome che non somiglia a nessuna carta, senza sigla: meglio nessuna proposta che carte a caso
    // con lo stesso numero (resta la ricerca di sempre)
    if (puntiNomi && !specie && !conSet && !puntiNomi.some(p => p !== null)) return [];
    const soloSpecie = scritte.length > 1 && puntiNomi.some(p => p === 0) ? _RI_SOLO_SPECIE : 0;
    const preferite = _riLinguePreferite(lingua).map(l => ind.posLingua.get(l)).filter(x => x != null);
    const pesoLingua = _riPesoLingua(lingua);
    const punti = new Float32Array(ind.n);
    let migliore = -Infinity;
    for (let i = 0; i < ind.n; i++) {
        let v = 0;
        if (puntiNomi) {
            const p = puntiNomi[ind.name[i]];
            v += p !== null ? p : (specie && ind.sp[i] === specie ? soloSpecie : conSet ? _RI_MANCA : _RI_ALTRO_NOME);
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
    const soglia = migliore - 4.5, scritto = _riSenzaTrattini(scritte);
    // tra le parole il segno non c'è: con "nidoran♀" prima i suoi, poi quelli maschi
    const altroSegno = /♀/.test(q.nome) ? '♂' : /♂/.test(q.nome) ? '♀' : '';
    const scelte = [];
    for (let i = 0; i < ind.n; i++) {
        let v = punti[i];
        if (v < soglia) continue;
        // a parità: prima la lingua della riga, poi il nome identico a quello scritto
        const pl = preferite.indexOf(ind.lang[i]);
        v += pl < 0 ? 0 : pesoLingua * (preferite.length - pl) / preferite.length;
        if (scritto && _riSenzaTrattini(ind.paroleNomi[ind.name[i]]) === scritto) v += _RI_IDENTICO;
        if (altroSegno && ind.dict.name[ind.name[i]].includes(altroSegno)) v -= 1;
        scelte.push({ g: i, punti: v });
    }
    scelte.sort((a, b) => b.punti - a.punti || a.g - b.g);
    return scelte.slice(0, limite);
}

// Su una riga JP, KOR o CHN la lingua l'hai scelta tu (di partenza è IT): conta più di un totale ignoto.
function _riPesoLingua(lingua) { return _RI_EUROPEE.has(_riLinguePreferite(lingua)[0]) ? 0.3 : 1.2; }
function _riSenzaTrattini(parole) { return parole.join(' ').replace(/-/g, ' '); }

// I punti che ricercaIndiceCerca darebbe a una carta che l'indice non ha ancora, se è della lingua della riga e hai scritto
// solo il nome; null se non si chiama così. nomi = quello di Bindex e quello inglese. I set nuovi asiatici valgono come gli
// altri; su una riga europea sono quasi tutte ristampe (PPS, WCD): dopo le carte italiane e inglesi che si chiamano uguale.
function ricercaIndicePuntiNuova(nomi, scritto, lingua) {
    const scritte = _riParole(scritto), sue = nomi.map(_riParole), peso = _riPesoLingua(lingua);
    if (!scritte.every(t => sue.flat().some(x => _riComincia(x, t)))) return null;
    return (peso > 1 ? peso : 0.12) + (sue.some(x => _riSenzaTrattini(x) === _riSenzaTrattini(scritte)) ? _RI_IDENTICO : 0);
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
    if (!ind) return [];
    if (!ind.lingueDelSet) {
        ind.lingueDelSet = new Map();
        for (let g = 0; g < ind.n; g++) {
            if (!ind.lingueDelSet.has(ind.set[g])) ind.lingueDelSet.set(ind.set[g], new Set());
            ind.lingueDelSet.get(ind.set[g]).add(ind.dict.lang[ind.lang[g]]);
        }
    }
    const posizioni = ind.setPerCodice.get(String(codice || '').toUpperCase());
    if (!posizioni) return [];
    return [...new Set([...posizioni].flatMap(p => [...(ind.lingueDelSet.get(p) || [])]))];
}

// Le carte di un'espansione nella lingua della riga: numero stampato ("30") → voce dell'indice.
// Per le espansioni che Bindex non ha ancora, scritte di fila ("m7 1-40", ui/selettore-fila.ui.js). Con "serie" anche i
// numeri con le lettere davanti ("sv1", "rc10").
function ricercaIndiceVociDelCodice(ind, codice, linguaRiga, { serie = false } = {}) {
    const posizioni = ind ? ind.setPerCodice.get(String(codice || '').toUpperCase()) : null, voci = new Map();
    if (!posizioni) return voci;
    const lingue = _riLinguePreferite(linguaRiga);
    for (let g = 0; g < ind.n; g++) {
        const l = posizioni.has(ind.set[g]) ? lingue.indexOf(ind.dict.lang[ind.lang[g]]) : -1, n = ind.numStampato[ind.num[g]];
        if (l < 0 || !(serie ? /\d/ : /^\d+$/).test(n) || ind.dict.name[ind.name[g]].includes('(')) continue;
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
    // "giov 57" è Giovanni, se nessun Pokémon che suona così ha quel numero. "pica 15": è Pikachu scritto a orecchio o
    // Picassaut (Pikipek in francese)? Decide chi scrive.
    const nostri = _riNomiDellaRiga(ind, linguaRiga), sentite = scritte.map(t => _riAOrecchio(ind, nostri, t));
    const suona = (r, x) => !!r && r.simili.has(x) && (!r.nostra || r.simili.get(x) === _RI_SUONO);
    const nomeOk = ind.paroleNomi.map(nomi => scritte.every((t, j) => nomi.some(x => _riComincia(x, t) || suona(sentite[j], x))));
    if (sentite.some(r => r && !r.nostra && r.simili.size)) possibili.add('a orecchio');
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

// Terne Bindex ("SIGLA|NUMERO|VARIANTE") di una voce dell'indice; [] se il catalogo non l'ha collegata. Quelle in
// ind.presunte (ricercaIndiceCollega) sono da controllare sul DB.
function ricercaIndiceTerne(ind, g) {
    if (!ind) return [];
    let t = (ind.presunte && ind.presunte.get(g)) || ind.terne[String(g)];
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

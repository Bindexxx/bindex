// Libreria dei set e lettura delle sigle.

const _ballLIBRERIA_MANUALE = {
    ASC: { nome: 'Ascesa Eroica', base: 217, totale: 295 }
};

let _ballLIBRERIA_SET = Object.assign(
    {},
    _ballLIBRERIA_MANUALE,
    (typeof CARDSYNC_SET_LIBRARY !== 'undefined' && CARDSYNC_SET_LIBRARY) ? CARDSYNC_SET_LIBRARY : {}
);

async function _ballCaricaLibreriaDaDb() {
    if (typeof setEspansioniLeggiTutte !== 'function') return;
    try {
        const righe = await setEspansioniLeggiTutte();
        if (!righe || !righe.length) return;

        const daDb = {};
        righe.forEach(r => {
            if (!r.sigla || !r.carte_totali) return;
            daDb[String(r.sigla).toUpperCase()] = {
                nome: r.nome || r.sigla,
                base: r.carte_base ?? null,
                totale: r.carte_totali,
                lingua: r.lingua || 'INT'
            };
        });
        _ballLIBRERIA_SET = Object.assign({}, _ballLIBRERIA_SET, daDb);
        renderWidgetHome({ daSola: true });
    } catch (e) {
        console.error('Libreria set da DB:', e);
    } finally {
        if (typeof setAvviaMotore === 'function') setAvviaMotore();
    }
}

function _ballSetBase(testa) {
    const mX = testa.match(/^X(?!Y)([A-Z0-9]{2,6})(-.*)?$/);     // "X30C" è una versione speciale di 30C, "XYA" è un set
    if (mX) return { set: mX[1] + (mX[2] || ''), variante: 'ball' };

    const mPPS = testa.match(/^PPS\d+-(.+)$/);
    if (mPPS) return { set: mPPS[1], variante: 'stampata' };

    const mBOO = testa.match(/^BOO\d+-(.+)$/);
    if (mBOO) return { set: mBOO[1], variante: 'halloween' };

    return { set: testa, variante: null };
}

// Sigle che Cardmarket scrive in un altro modo: la stessa tabella è in ui/selettore-carte.ui.js
// (_SEL_SIGLE_CARDMARKET, per la ricerca). La prova tools/test-sito/prova-set-sigle.js controlla che siano uguali.
const _ballALIAS_TESTA = {
    'TM': 'TRI', 'STF': 'SF', 'UD': 'UND', 'CL': 'COL', 'TR': 'RO', 'EPO': 'EP',
    'FL': 'RG',      // Cardmarket scrive "FL" per EX RossoFuoco e VerdeFoglia (Bulbasaur-FL55); Legami Inossidabili è UNB
    'NG': 'N1', 'NDI': 'N2', 'NR': 'N3', 'NDE': 'N4',
    'POP1': 'P1', 'POP2': 'P2', 'POP3': 'P3', 'POP4': 'P4', 'POP5': 'P5', 'POP6': 'P6', 'POP7': 'P7', 'POP8': 'P8', 'POP9': 'P9',
    'SM': 'SMP', 'SWSH': 'SWSHP', 'BW': 'BWP', 'XYPR': 'XYP', 'HGSS': 'HGSSP', 'DPPR': 'DPP', 'MCD25': 'MCD21', 'M23': 'MCD23', 'M24': 'MCD24',
    'DPPR-DP': 'DPP',                       // "DPPR DP01"
    'CL-SL': 'COL-SL', 'STF-SH': 'SF-SH',   // "CL SL7", "STF SH1": le cromatiche di due espansioni che Cardmarket scrive in un altro modo
    'TK7-B': 'TK7A', 'TK7-W': 'TK7B',       // Bisharp e Wigglytuff: per Bindex sono i mazzi A e B
};

function _ballSetBaseConAlias(testa) {
    // "TK10-L" → "TK10L": il mazzo di un Trainer Kit fa parte della sigla
    return _ballSetBase(_ballALIAS_TESTA[testa] || testa.replace(/^(TK\d{1,2})-([A-Z])$/, '$1$2'));
}

// Set in altre lingue (sql/131): sigla "CODICE@LINGUA" (es. "SV2A@JP", "SV2A@KOR", "CBB2C@CHN"),
// perché lo stesso codice esiste in più lingue. Una carta va nel set della sua lingua; se manca,
// in quello internazionale; se manca anche quello, nel primo set con quel codice in un'altra lingua.
const _BALL_LINGUE_SET = { JP: 'JP', JA: 'JP', KOR: 'KOR', KO: 'KOR', CHN: 'CHN', 'CHN-S': 'CHN', 'CHN-T': 'CHN-T' };
const _BALL_ETICHETTE_LINGUA = { INT: 'Internazionali', JP: 'Giapponesi', KOR: 'Coreane', CHN: 'Cinesi', 'CHN-T': 'Cinesi tradizionali' };

function _ballSiglaPerLingua(set, linguaCarta) {
    if (!set) return set;
    const lib = _ballLIBRERIA_SET || {};
    const l = _BALL_LINGUE_SET[String(linguaCarta || '').toUpperCase().trim()];
    if (l && lib[set + '@' + l]) return set + '@' + l;
    if (lib[set]) return set;
    for (const alt of ['JP', 'KOR', 'CHN', 'CHN-T']) if (lib[set + '@' + alt]) return set + '@' + alt;
    // "CSVH2C A001": in qualche mazzo asiatico la lettera sta davanti al numero e non fa parte della sigla
    const senza = l ? set.replace(/-[A-Z]$/, '') : set;
    if (senza !== set) for (const alt of [l, 'JP', 'KOR', 'CHN', 'CHN-T']) if (lib[senza + '@' + alt]) return senza + '@' + alt;
    return set;
}

function _ballSiglaVisibile(sigla) {
    return String(sigla || '').split('@')[0];
}

function _ballLinguaSet(sigla) {
    const info = (_ballLIBRERIA_SET || {})[sigla];
    if (info && info.lingua) return info.lingua;
    const i = String(sigla || '').indexOf('@');
    return i > 0 ? String(sigla).slice(i + 1) : 'INT';
}

// Masterset promo (BOO, PPS, WCD, Battle Academy): la carta "BOO24 PAL 012" conta per BOO24, non per
// PAL; "BA24 A19" per BA24; "WCD25 086" per WCD25. Dentro quei set la carta si riconosce dal codice
// ("PAL 012" → chiave "PAL12"), perché due carte possono avere lo stesso numero.
function _ballPromo(testa, numero) {
    const m = testa.match(/^(BOO\d{0,2}|PPS\d{1,2}|WCD\d{2}|BA\d{2})(?:-(.+))?$/);
    if (!m) return null;
    // le BOO hanno sempre il set d'origine nel codice: "BOO24" da solo è il set, non la carta n. 24 di BOO
    if (!m[2] && m[1].startsWith('BOO')) return null;
    return { set: m[1], codice: (m[2] || '').replace(/-/g, '') + String(numero) };
}

// Una carta senza numero (le energie dei mazzi) ha come codice solo la sigla del set ("WCD25", "BA22"), a volte
// con delle lettere ("BA24 DAR", "BA22 EVE", "WCD22 BRS"). Nel masterset si riconosce dalla sua pagina Cardmarket.
function _ballPromoSenzaNumero(t) {
    const m = t.replace(/[\s\-_]/g, '').match(/^(BOO\d{0,2}|PPS\d{1,2}|WCD\d{2}|BA\d{2})$/)
        || t.match(/^(PPS\d{1,2}|WCD\d{2}|BA\d{2})[\s\-_]+([A-Z]{2,4})$/);
    return m ? { set: m[1], codice: m[2] || '' } : null;
}

// "PAL 050" → "PAL50", "A42" → "A42", "086" → "86": stessa chiave per il catalogo e per le tue carte.
function _ballChiaveCodice(codice) {
    return String(codice || '').toUpperCase().replace(/[\s\-_]/g, '').replace(/^(.*?)0*(\d+)$/, '$1$2');
}

// "CEL BS 73" e "30C DS 11" sono delle Collezioni Classiche: la n. 4 di CEL-CC e la n. 3 di 30C-CC (utils/collezioni-classiche.js)
function _ballClassica(testa, numero) {
    const m = testa.match(/^(CEL|30C)-(.+)$/), c = m ? classicheStampate(numero, { sigle: [m[1] + '-CC'], origini: [m[2]] })[0] : null;
    return c ? { set: c.sigla, variante: null, numero: c.numero } : null;
}

function _ballLeggiCodice(codice) {
    if (!codice) return null;
    const t = String(codice).trim().toUpperCase()
        .replace(/^(TK(?:1[01]|[1-46-9]))[\s\-_]*([1-9]\d?)([A-Z])$/, '$1 $3$2');     // "TK1 10A", "TK6 15S": nei primi kit la lettera del mazzo va dopo il numero

    // Trainer Kit Nero e Bianco: un set solo coi due mazzi dentro ("TK5 10E", "TK5 10Z"), la carta si riconosce dal codice intero
    if (/^TK5[\s\-_]*\d{1,2}[EZ]$/.test(t)) return { set: 'TK5', variante: null, numero: null };

    const m = t.match(/^(.*?)[\s\-_]*(\d{1,3})$/);
    if (m) {
        const testa = m[1].trim().replace(/^[\s\-_]+|[\s\-_]+$/g, '').replace(/[\s\-_]+/g, '-');
        if (testa && /[A-Z]/.test(testa)) {
            const b = _ballSetBaseConAlias(testa);
            const numero = parseInt(m[2], 10);
            const classica = _ballClassica(testa, numero);
            if (classica) return classica;
            const promo = _ballPromo(testa, numero) || _ballPromoSenzaNumero(t);
            return { set: b.set, variante: b.variante, numero, ...(promo ? { promo } : {}) };
        }
    }

    // senza numero: "MFB", "S-P", "S8B", "S10B DAR", "BA24 DAR". Il set è la prima parte, la carta si riconosce dalla sua pagina
    const n = t.match(/^((?=[^-]*[A-Z])[A-Z0-9][A-Z0-9.]{0,7}(?:-[A-Z]+)?)(?:[\s_]+[A-Z]{2,4})?$/);
    if (n) {
        const b = _ballSetBaseConAlias(n[1]);
        const promo = _ballPromoSenzaNumero(t);
        return { set: b.set, variante: b.variante, numero: null, ...(promo ? { promo } : {}) };
    }
    return null;
}

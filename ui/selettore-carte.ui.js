// Selettore carte: mentre scrivi nell'Inserimento propone le carte del catalogo (set_carte) con la
// miniatura; quella scelta resta "bloccata" sulla riga e va in coda col link diretto di Cardmarket.
// In più "Indovino la tua carta" (ricerca guidata) usata anche da Carte con problemi.
// Se la ricerca sul DB non c'è ancora (sql/132 non eseguita) il selettore resta spento e
// l'Inserimento funziona come prima.

// "segno" = come si riconosce la ristampa di una carta di un'altra espansione, che ha lo stesso codice stampato.
const _SEL_FAMIGLIE = {
    BOO: { nome: 'BOO', lungo: 'BOO (Trick or Trade)', segno: 'zucca di Pikachu', parole: /\btrick\s*or\s*trade\b/gi, aiuto: 'Masterset a parte (BOO, BOO23, BOO24…), solo in inglese.' },
    PPS: { nome: 'PPS', lungo: 'PPS (bustine premio)', segno: 'timbro Play! Pokémon', parole: /\bprize\s*pack\b/gi, aiuto: 'Masterset a parte per ogni serie PPS.' },
    BA:  { nome: 'Battle Academy', lungo: 'Battle Academy', segno: 'simbolo in basso a destra', parole: /\bbattle\s*academy\b/gi, aiuto: 'In basso a destra hanno un piccolo Pokémon con un numero: conta quello, non il numero del set.' },
    MCD: { nome: "McDonald's", lungo: "McDonald's", parole: /\bmc\s*donald(?:'?s)?(?:\s+collection)?\b/gi, aiuto: "Promo McDonald's: un masterset per anno." },
    WCD: { nome: 'WCD', lungo: 'WCD (mazzi dei Mondiali)', segno: 'firma e retro diverso', parole: /\bworld\s*championships?(?:\s*decks?)?\b/gi, aiuto: 'Mazzi dei Mondiali: masterset a parte per anno.' },
    TK:  { nome: 'Trainer Kit', lungo: 'Trainer Kit', parole: /\btrainer\s*kit\b/gi, aiuto: 'Non serve sapere né il kit né il mazzo.' },
    MFB: { nome: 'My First Battle', lungo: 'My First Battle', parole: /\bmy\s*first\s*battle\b/gi, aiuto: 'Mazzi per bambini col logo in basso a destra: un masterset per mazzo.' },
    // CEL-CC e 30C-CC (utils/collezioni-classiche.js)
    CC:  { nome: 'Collezione Classica', lungo: 'della Collezione Classica', segno: { 'CEL-CC': 'logo dei 25 anni', '30C-CC': 'logo dei 30 anni' }, parole: /\b(?:collezione\s*classica|classic\s*collection)\b/gi, aiuto: 'Carte di una volta ristampate in Gran Festa (col logo dei 25 anni) e nel 30° Anniversario (bordo dorato e logo dei 30 anni): sigla e numero sono quelli di allora.' },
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
        codici.get(codice).push({ sigla: r.sigla, lingua: r.lingua || 'INT', totale: r.carte_totali || null, stampato: r.carte_base || null, nome: r.nome || '', uscita: String(r.data_uscita || ''), tcgdex: r.tcgdex_id || null });
    });
    const famiglie = {};
    Object.keys(_SEL_FAMIGLIE).forEach(f => {
        const re = f === 'MFB' ? /^MFB/ : f === 'CC' ? /-CC$/ : new RegExp('^' + f + '(?:\\d|$)');
        famiglie[f] = [...codici.keys()].filter(c => re.test(c));
    });
    const indice = { codici, famiglie };
    if (righe.length) _selSigle = indice;
    _selCollega();
    return indice;
}

// Appena ci sono sia le sigle sia l'indice: le carte delle espansioni che il catalogo non ha ancora collegato (sql/198).
function _selCollega() {
    if (_selSigle && _selRicStato === 'pronto' && !_selRic.presunte) ricercaIndiceCollega(_selRic, [..._selSigle.codici.values()].flat());
}

// Sigle che Cardmarket scrive in un altro modo: "tm51" è la n. 51 di TRI (23/12/2026). È la tabella
// _SIGLE_CATALOGO_CARDMARKET dell'estensione (background.js) letta al contrario: se cambia una cambia l'altra.
const _SEL_SIGLE_CARDMARKET = {
    TM: 'TRI', STF: 'SF', UD: 'UND', CL: 'COL', TR: 'RO', FL: 'RG', EPO: 'EP',
    NG: 'N1', NDI: 'N2', NR: 'N3', NDE: 'N4',
    POP1: 'P1', POP2: 'P2', POP3: 'P3', POP4: 'P4', POP5: 'P5', POP6: 'P6', POP7: 'P7', POP8: 'P8', POP9: 'P9',
    SM: 'SMP', SWSH: 'SWSHP', BW: 'BWP', XYPR: 'XYP', HGSS: 'HGSSP', DPPR: 'DPP', MCD25: 'MCD21', M23: 'MCD23', M24: 'MCD24',
    GH: 'GYM1', GC: 'GYM2', TRR: 'EX7', PK: 'EX16',     // per quando Bindex non le aveva (fino alla sql/198): le conosce l'indice del catalogo
    SMA: 'HIF-SV',                                      // il Tesoro Lucente di Destino Sfuggente, com'era in Bindex e com'è per TCGdex
};
const _SEL_SIGLE_ASIA = ['JP', 'KOR', 'CHN', 'CHN-T'];
// Tutti i modi di scrivere un set: TRI e TM. "SV" da sola è Supreme Victors (PL3) solo su Cardmarket.
function _selAltreSigle(codice) { return [codice, ...Object.keys(_SEL_SIGLE_CARDMARKET).filter(k => _SEL_SIGLE_CARDMARKET[k] === codice), ...(codice === 'PL3' ? ['SV'] : [])]; }

// Le sigle uguali a quella scritta, a meno del trattino ("XYP": XYP e XY-P).
function _selUguali(P, indice) {
    if (!indice.piane) {
        indice.piane = new Map();
        indice.codici.forEach((_, c) => { const p = c.replace(/-/g, ''); indice.piane.set(p, [...(indice.piane.get(p) || []), c]); });
    }
    return indice.piane.get(P.replace(/-/g, '')) || [];
}

// La sigla scritta come la chiama Bindex, o null se non la conosce. Le sigle di Cardmarket valgono per le
// righe europee: su una riga giapponese "M24" sarebbe un'altra espansione.
// Le promo asiatiche hanno il trattino ("XY-P", "S-P"), che scrivendo spesso si salta: su una riga giapponese "XYP" è
// XY-P, su una italiana sono le promo XY. Chi il trattino lo scrive vuole quelle: "sv-p" non è mai SVP.
// "SV" è Supreme Victors, ma quasi sempre è l'inizio di SVI, SVP o SV5A: resta una sigla a metà, e Supreme Victors la prima
// proposta (_selSiglaAMeta).
function _selSigla(P, indice, linguaRiga) {
    if (P === 'SV') return null;
    const asiatica = _SEL_SIGLE_ASIA.includes(linguaRiga), uguali = _selUguali(P, indice);
    if (asiatica) {
        const sua = c => indice.codici.get(c).some(v => v.lingua === linguaRiga);
        const trovata = uguali.includes(P) && sua(P) ? P : uguali.find(sua);
        if (trovata) return trovata;
        const conTrattino = P.replace(/-?P$/, '-P');
        if (/P$/.test(P) && _selLinguaSoloCatalogo(conTrattino, linguaRiga) === linguaRiga) return conTrattino;
    }
    if (uguali.length) return uguali.includes(P) ? P : _selPromoAsiatica(P, linguaRiga) ? null : uguali[0];
    const nostra = asiatica ? null : _SEL_SIGLE_CARDMARKET[P];
    return nostra && (indice.codici.has(nostra) || _selLinguaSoloCatalogo(nostra, linguaRiga)) ? nostra : null;
}

function _selPromoAsiatica(P, linguaRiga) { return /-P$/.test(P) && _SEL_SIGLE_ASIA.includes(_selLinguaSoloCatalogo(P, linguaRiga)); }

// Versioni speciali che Cardmarket tiene a parte: i Supplementi (Poké Ball, Master Ball, cosmos…) hanno la sigla del
// set con una x davanti ("xPRE 004"), le promo di un set hanno PR ("PR CRI 049").
function _selSupplemento(P, indice) {
    const m = /^(X|PR)([A-Z0-9]{2,4})$/.exec(P);
    return m && !indice.codici.has(P) && indice.codici.has(m[2]) ? { codice: m[2], supplemento: m[1] } : null;
}

// Le espansioni che Bindex non ha e il catalogo sì, per lingua: M2A in giapponese, LTR (Legendary Treasures) in inglese.
function _selSoloCatalogo(linguaSet, indice) {
    if (_selRicStato !== 'pronto') return [];
    if (!indice.soloCatalogo) indice.soloCatalogo = {};
    if (indice.soloCatalogo[linguaSet]) return indice.soloCatalogo[linguaSet];
    const inglese = linguaSet === 'INT', nostri = [...indice.codici.keys()], voci = [];
    const nomiNostri = new Set([...indice.codici.values()].flat().filter(v => v.lingua === linguaSet).map(v => v.nome));     // Supreme Victors in italiano è registrato come "Arceus"
    ricercaIndiceEspansioniSole(_selRic, linguaSet).forEach(({ codici, nomi, anno }) => {
        if (codici.some(c => _selUguali(c, indice).some(k => indice.codici.get(k).some(v => v.lingua === linguaSet)))) return;
        // il codice, se la sigla è anche l'inizio di un'altra ("SV" di Supreme Victors)
        const codice = codici.find(c => !inglese || c.length > 2 || !nostri.some(k => k.startsWith(c))), suoi = nomi.filter(n => !nomiNostri.has(n));
        if ((inglese && !anno) || !/^[A-Z0-9]{1,6}(?:-P)?$/.test(codice || '')) return;
        voci.push({ codice, codici, sigla: null, lingua: linguaSet, nome: suoi[0] || '', nomi: suoi, uscita: anno });
    });
    return indice.soloCatalogo[linguaSet] = voci;
}

// Espansioni che Bindex non ha ma il catalogo sì ("M2A", "SV9A"): la lingua in cui cercarle, o null.
// Per una riga europea la sigla deve avere una cifra o essere una di quelle inglesi: potrebbe essere una parola del nome.
function _selLinguaSoloCatalogo(P, linguaRiga) {
    if (_selRicStato !== 'pronto' || !/^(?=.*[A-Z])[A-Z0-9.]{1,6}(?:-P)?$/.test(P) || P.length < 2) return null;
    const lingue = ricercaIndiceLingueDelCodice(_selRic, P);
    if (_SEL_SIGLE_ASIA.includes(linguaRiga)) return [linguaRiga, ..._SEL_SIGLE_ASIA].find(l => lingue.includes(l)) || null;
    if (!/\d|-P$/.test(P) && !(_selSigle && _selSoloCatalogo('INT', _selSigle).some(x => x.codice === P))) return null;
    return lingue.some(l => l === 'INT' || l === 'IT') ? 'IT' : _SEL_SIGLE_ASIA.find(l => lingue.includes(l)) || null;
}

// "PAL054", "tm51", "xpre004", "m2a198": sigla e numero attaccati. Le sigle di Bindex prima delle altre:
// "pl31" è la n. 31 di PL, non la n. 1 di "PL3". conNumero = c'è già un altro numero ("sm12 100"): allora "SM12"
// è un'espansione, non la promo n. 12.
function _selCodiceAttaccato(P, indice, linguaRiga, conNumero) {
    const divisioni = [];
    for (let i = P.length - 1; i >= 2 && /^\d{1,4}$/.test(P.slice(i)); i--) {
        const numero = parseInt(P.slice(i), 10);
        if (numero > 0) divisioni.push([P.slice(0, i).replace(/-$/, ''), numero]);
    }
    for (const [testa, numero] of divisioni) {
        const codice = conNumero && !indice.codici.has(testa) ? null : _selSigla(testa, indice, linguaRiga);
        if (codice) return { codice, numero, siglaCardmarket: indice.codici.has(codice) ? null : testa };
    }
    for (const [testa, numero] of divisioni) {
        const speciale = _selSupplemento(testa, indice);
        if (speciale) return { ...speciale, numero };
    }
    for (const [testa, numero] of divisioni) {
        const lingua = _selLinguaSoloCatalogo(testa, linguaRiga);
        if (lingua) return { codice: testa, numero, lingua };
    }
    return null;
}

// Trainer Kit come li scrive Cardmarket: la lettera del mazzo sta prima del numero ("TK10 A04", "TK9 S-24") o
// dopo ("TK5 10E", "TK7 16B"). In Bindex ogni mazzo è un set ("TK10A"); i due del TK5 stanno insieme e la
// carta si riconosce dal codice "TK5 10E".
const _SEL_MAZZI_KIT = { TK7B: 'TK7A', TK7W: 'TK7B' };      // per Cardmarket B è Bisharp e W Wigglytuff
function _selCartaDelKit(kit, P, indice) {
    const prima = /^([A-Z])-?0*(\d{1,2})$/.exec(P), dopo = /^0*(\d{1,2})([A-Z])$/.exec(P);
    if (!prima && !dopo) return null;
    const lettera = prima ? prima[1] : dopo[2], numero = parseInt(prima ? prima[2] : dopo[1], 10);
    if (!numero) return null;
    if (indice.codici.has(kit)) return { codice: kit, numero, codiceCarta: `${kit} ${numero}${lettera}` };
    const set = (dopo && _SEL_MAZZI_KIT[kit + lettera]) || kit + lettera;
    return indice.codici.has(set) ? { codice: set, numero } : null;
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
const _SEL_RE_SERIE_CODICE = /^([A-Z][A-Z0-9]{1,3})-?(TG|GG|SV|RC|H|SL|SH|RT|AR)0*(\d{1,3})(?:\/(?:\2)?0*(\d{1,3}))?$/;
const _SEL_RE_PROMO_ASIA = /^0*(\d{1,3})[A-Z]?\/([A-Z]{1,4})(-?)P$/;
const _SEL_RE_PROMO = /^(SWSH|HGSS|SM|XY|BW|DP)0*(\d{1,3})([A-Z]?)$/;
// Il Tesoro Lucente di Destino Sfuggente (HIF, da SV1 a SV94, mai con tre cifre): in Bindex era SMA, con la sql/198 è HIF-SV
const _SEL_SERIE_DI = { SMA: { serie: 'SV', di: 'HIF' }, 'HIF-SV': { serie: 'SV', di: 'HIF' } };
// Le serie fatte di poche carte di un'espansione, col numero stampato senza zeri: "RC5/RC25", "H14/H32", "SL7" (sql/198)
const _SEL_RE_PICCOLA = /^(.+)-(RC|H|SL|SH|RT|AR)$/;
const _selHaSerie = (codice, serie) => codice.endsWith('-' + serie) || (_SEL_SERIE_DI[codice] || {}).serie === serie;

// conSerie = le serie della sigla che c'è nel testo ("shf sv15", "ar ar3"): allora "SV15" e "AR3" sono il numero, non il set.
// conNumero = nel testo c'è un altro numero ("sm12 100"): allora "SM12" è un'espansione, non la promo n. 12.
// "lettera" = "121a/145" e "SM103a": un'altra carta con lo stesso numero (disegno diverso, altra pagina Cardmarket).
function _selNumeroStampato(P, indice, conSerie, conNumero) {
    let m = P.match(_SEL_RE_SERIE_TOTALE);
    if (m) return { serie: m[1], numero: parseInt(m[2], 10), totale: parseInt(m[3], 10), codici: [] };
    m = P.match(_SEL_RE_PROMO_ASIA);
    if (m) {
        const conTrattino = m[2] + '-P', senza = m[2] + 'P';
        const codice = m[3] || indice.codici.has(conTrattino) || !indice.codici.has(senza) ? conTrattino : senza;
        return { serie: null, numero: parseInt(m[1], 10), totale: null, codici: [codice] };
    }
    m = P.match(/^0*(\d{1,3})([A-Z])(?:\/(\d{1,4}))?$/);      // "85a/100", seconda stampa dello stesso numero
    if (m && (m[3] || (/[AB]/.test(m[2]) && !indice.codici.has(P)))) return { serie: null, numero: parseInt(m[1], 10), totale: m[3] ? parseInt(m[3], 10) : null, codici: [], lettera: m[2] };
    m = P.match(/^(SV|AR)0*(\d{1,3})$/);
    if (m && conSerie.includes(m[1])) return { serie: m[1], numero: parseInt(m[2], 10), totale: null, codici: [] };
    if (indice.codici.has(P)) return null;                    // "SM10", "SV3": è la sigla di un set
    m = P.match(_SEL_RE_SERIE_CODICE);
    const base = m && [m[1], _SEL_SIGLE_CARDMARKET[m[1]]].find(c => indice.codici.has(c + '-' + m[2]));      // "CLSL7": per Bindex COL-SL
    if (base) return { serie: m[2], numero: parseInt(m[3], 10), totale: m[4] ? parseInt(m[4], 10) : null, codici: [base] };
    m = P.match(_SEL_RE_SERIE);         // con tre cifre, "SV045", è di Destino Splendente: in Destino Sfuggente c'è scritto "SV45"
    if (m) return { serie: m[1] || m[3], numero: parseInt(m[2] || m[4], 10), totale: null, codici: [], treCifre: !!m[3] };
    m = (!conNumero || /\d{3}/.test(P)) && P.match(_SEL_RE_PROMO);      // con tre cifre non è mai un'espansione: "swsh061 307"
    if (m && indice.codici.has(m[1] + 'P')) {
        // "XY12" può essere anche la carta n. 12 del set XY scritta attaccata: tutte e due, si sceglie
        const numero = parseInt(m[2], 10);
        const set = (indice.codici.get(m[1]) || []).some(v => !v.totale || numero <= v.totale);
        return { serie: null, numero, totale: null, codici: set ? [m[1] + 'P', m[1]] : [m[1] + 'P'], lettera: /[AB]/.test(m[3]) ? m[3] : null };
    }
    return null;
}

// "PAL IT 054/193": sulle carte da Scarlatto e Violetto tra sigla e numero c'è la lingua, che non è un nome.
function _selTogliLinguaStampata(pezzi, indice) {
    return pezzi.filter((x, i) => !(i > 0 && /^(?:EN|IT|FR|DE|ES|PT)$/i.test(x) && /^\d/.test(pezzi[i + 1] || '')
        && indice.codici.has(pezzi[i - 1].toUpperCase().replace(/^[#(\[]+/, ''))));
}

// Energie senza numero dei set asiatici, come le scrive Cardmarket: "mcGRA", "S10B FIR" → { codice, energia } o null.
function _selEnergia(P, indice, linguaRiga) {
    const m = _SEL_SIGLE_ASIA.includes(linguaRiga) && /^([A-Z0-9]{2,6}?)[ -]?(GRA|FIR|WAT|LIG|PSY|FIG|DAR|MET)$/.exec(P);
    return m && (indice.codici.has(m[1]) || _selLinguaSoloCatalogo(m[1], linguaRiga)) ? { codice: m[1], energia: m[2] } : null;
}

// Numeri scritti in un altro modo (24/12/2026): "125 / 197", "125 su 197" = "125/197"; "obf n.125", "obf n125", "obf_125" =
// "obf 125". "n 105" da solo è la carta N.
function _selRiscriviNumeri(testo, indice, linguaRiga) {
    const sigla = s => _selSigla(s.toUpperCase(), indice, linguaRiga);
    return testo.replace(/(\d[a-z]?)\s*[/\\]\s*(?=[a-z]{0,3}-?\d|[a-z]{1,4}-?p\b)/gi, '$1/').replace(/\b(\d{1,3})\s+(?:su|di|of)\s+(\d{1,3})\b/gi, '$1/$2')
        .replace(/(\S\s+)(?:(?:n|nr|no|num|numero)\s*[.:°º]+|nr|num|numero)\s*(?=\d)/gi, '$1').replace(/(\S+)(\s+)n\s*(?=\d)/gi, (x, prima, spazio) => (sigla(prima) && !_SEL_SUFFISSI.has(prima.toUpperCase()) ? prima + spazio : x))
        .replace(/\b([a-z0-9][a-z0-9-]{0,5})(?:_|\.(?=\d\d))(?=\d{1,3}\b)/gi, (x, s) => (sigla(s) ? s + ' ' : x));
}

// L'anno o la serie staccati dalla sigla: "pps 4 pal 185" → PPS4, "boo 24" → BOO24, "pop serie 5 8" → POP5. Per McDonald's e
// kit serve un altro numero: "mcd 12" e "zubat tk 11" sono il numero della carta.
function _selUnisciSerie(testo, indice, linguaRiga) {
    return testo.replace(/\b(PPS|POP|BOO|WCD|BA|MCD|TK)\s+(?:series?\s+)?(\d{1,2}[a-z]?)(?=\s)/gi, (x, f, n, dove) => {
        const codice = (f + n).toUpperCase(), kit = codice.startsWith('TK') && indice.famiglie.TK.some(c => c.slice(0, -1) === codice);
        const altro = /\d/.test(testo.slice(0, dove) + testo.slice(dove + x.length)) || /[a-z]$/i.test(n) || parseInt(n, 10) > 15;
        return (kit || codice === 'BOO22' || _selSigla(codice, indice, linguaRiga)) && (altro || !/^(?:MCD|TK)/.test(codice)) ? codice : x;
    }).replace(/\b(TK\d{1,2}|BA\d\d)\s+([a-z])\s+(\d{1,3})\b/gi, '$1 $2$3');      // "tk10 l 1", "ba24 a 19"
}

// "SV49" su una riga europea è il numero del Tesoro Lucente (SV49/SV94), non la n. 9 di un set giapponese SV4. Fino a "SV11" può essere
// anche l'inizio di una sigla: è il numero solo se c'è una carta con quel nome ("charmander sv6"). 0 = no.
function _selTesoro(P, altri, indice, linguaRiga) {
    const m = /^SV([1-9]\d?)$/.exec(P), n = m ? parseInt(m[1], 10) : 0;
    if (!n || n > 94 || indice.codici.has(P) && n > 11 || _SEL_LINGUA_SET[String(linguaRiga || '').toUpperCase()]) return 0;
    if (n > 11) return n;
    return altri.length && _selRicStato === 'pronto' && ricercaIndiceCerca(_selRic, { nome: altri.join(' '), numero: n, serieStampata: 'SV', codici: [] }, { lingua: linguaRiga, limite: 1 }).some(v => v.punti > _RI_MANCA / 2) ? n : 0;
}

// Due numeri di fila: il secondo è il totale stampato ("obf 125 197", "charizard 125 197", senza sigla anche "4-102"). Se non
// lo è ("obf 125 2", "mez 1 2 3") vale il primo, e la carta non si sceglie da sola: { testo, incerto }.
function _selDueNumeri(testo, indice, linguaRiga) {
    const m = /(\s)(\d{1,3})(\s+|\s*-\s*)(\d{1,3})((?:\s+\d{1,3})*)(?=\s)/.exec(testo);
    if (!m) return { testo, incerto: false };
    const con = scritto => testo.slice(0, m.index) + m[1] + scritto + testo.slice(m.index + m[0].length), numero = parseInt(m[2], 10), totale = parseInt(m[4], 10);
    const altre = con('').split(/[\s,;]+/).filter(x => x && !/^\d+$/.test(x)), set = altre.map(x => _selSigla(x.toUpperCase(), indice, linguaRiga)).filter(c => c && !_SEL_SUFFISSI.has(c) && !_SEL_FAMIGLIE[c]);
    const nome = altre.filter(x => !_SEL_FAMIGLIE[x.toUpperCase().replace(/\d+$/, '')]);      // "tk10 12 30", "mcd 8 12"
    if (m[3].includes('-') && set.length) return { testo, incerto: false };      // "mez 1-19" sono carte di fila
    // il totale dei set asiatici Bindex non ce l'ha: lo dice il catalogo
    const stampati = set.flatMap(c => indice.codici.get(c) || []).map(v => v.stampato).filter(Boolean), pronto = _selRicStato === 'pronto';
    const nelCatalogo = () => pronto && ricercaIndiceCerca(_selRic, { codici: set, numero, totale }, { lingua: linguaRiga }).some(v => ricercaIndiceHaCodice(_selRic, v.g, { codici: set, numero }) && parseInt(ricercaIndiceVoce(_selRic, v.g).totale, 10) === totale);
    const conTotale = set.length ? (stampati.length ? stampati.includes(totale) : nelCatalogo())
        : !nome.length || (pronto && ricercaIndicePossibili(_selRic, { nome: nome.join(' '), numero, totale }, linguaRiga).possibili.size > 0);
    if (conTotale) return { testo: con(m[2] + '/' + m[4]), incerto: !!m[5] };
    return { testo: set.length || _selNomeEsiste(nome, linguaRiga, numero) ? con(m[2]) : testo, incerto: true };
}

// Il nome intero di un set nel testo diventa la sua sigla, anche se contiene altre sigle o un numero: "ex smeraldo 7" →
// "EM 7", "xy promo" → XYP, "pop serie 5 12" → "P5 12", "151" → MEW. { testo, solo }, solo = la sigla se non hai scritto
// altro; null se non c'è, se una carta si chiama così o se il numero può essere quello della carta ("base set 2").
const _SEL_PAROLINE = new Set(['a', 'd', 'e', 'i', 'l', 's', 'di', 'il', 'la', 'le', 'lo', 'dei', 'del', 'gli', 'della', 'and', 'of', 'the', 'vol']);
function _selStampato(codice, numero, indice) { return (indice.codici.get(codice) || []).some(v => v.stampato === parseInt(numero, 10)); }
function _selChiaveNomeSet(nome) { return _selParoleDelSet(nome).map(p => p.w).filter(w => !_SEL_PAROLINE.has(w)).join(' '); }
function _selNomiInteri(linguaSet, indice) {
    const chi = linguaSet + _selRicStato, nomi = new Map();
    if (!indice.nomiInteri) indice.nomiInteri = new Map();
    if (indice.nomiInteri.has(chi)) return indice.nomiInteri.get(chi);
    const metti = (tutti, codice) => new Set(tutti.filter(Boolean).map(_selChiaveNomeSet)).forEach(k => { if (k) nomi.set(k, nomi.has(k) ? null : codice); });      // null = due set con lo stesso nome
    indice.codici.forEach((voci, codice) => { const v = voci.find(x => x.lingua === linguaSet); if (v) metti(_selNomiDelSet(codice, v, linguaSet), codice); });
    _selSoloCatalogo(linguaSet, indice).forEach(x => metti(x.nomi, x.codice));
    indice.nomiInteri.set(chi, nomi);
    return nomi;
}
function _selNomeInSigla(testo, indice, linguaRiga) {
    const linguaSet = _SEL_LINGUA_SET[String(linguaRiga || '').toUpperCase()] || 'INT', numero = x => /^\d{1,3}$/.test(x || '');
    const parole = testo.trim().split(/\s+/);
    if (parole.length < 2 && !numero(parole[0])) return null;      // una parola sola la legge _selLeggiSetAMeta
    // su una riga europea anche i set asiatici: "mega dream ex 5"
    for (const lingua of linguaSet === 'INT' ? ['INT', ..._SEL_SIGLE_ASIA] : [linguaSet]) {
        const nomi = _selNomiInteri(lingua, indice);
        for (let quante = parole.length; quante >= 1; quante--) {
            for (let i = 0; i + quante <= parole.length; i++) {
                const pezzo = parole.slice(i, i + quante), codice = nomi.get(_selChiaveNomeSet(pezzo.join(' ')));
                if (!codice || (quante === 1 && !numero(pezzo[0]))) continue;
                // il set che si chiama "151": con un altro numero ("151 25", "charizard 6 151"), se non è il suo totale ("151 165" è la n. 151
                // su 165), o scritto per primo ("151 charizard"). "charizard 151" lo legge _selLeggiTesto
                if (quante === 1 && (parole.some((x, k) => k !== i && numero(x)) ? _selStampato(codice, parole[i + 1], indice) || parole.some(x => _selSigla(x.toUpperCase(), indice, linguaRiga)) : i)) continue;
                if (quante > 1 && numero(pezzo[quante - 1]) && nomi.has(_selChiaveNomeSet(pezzo.slice(0, -1).join(' ')))) return null;
                if (quante > 1 && !/^ex$/i.test(pezzo[0]) && _selNomeEsiste(pezzo, linguaRiga)) return null;      // "ex drago" non è Dragonite ex
                // "sole e luna 5" può essere anche un suo Trainer Kit: li propone _selLeggiSetAMeta, se nel nome non ci sono sigle o numeri
                if (quante < parole.length && !pezzo.some(x => /\d/.test(x) || _selSigla(x.toUpperCase(), indice, linguaRiga)) && _selSenzaPiccole(_selSetDalNome(pezzo, indice, linguaRiga).filter(x => x.inizio)).length > 1) return null;
                // "151 149" può essere anche la segreta 151/149 di Sole e Luna
                const segreta = quante === 1 && [...indice.codici.values()].flat().some(v => v.stampato === parseInt(parole[i + 1], 10) && v.totale >= parseInt(pezzo[0], 10));
                return { testo: [...parole.slice(0, i), codice, ...parole.slice(i + quante)].join(' '), solo: quante === parole.length ? codice : null, incerto: segreta };
            }
        }
    }
    return null;
}

// Le posizioni delle parole che da sole sarebbero un numero o una sigla ma qui stanno nel nome intero di una carta: "energy
// removal 2", "rotom dex", "holon energy wp", "ancient mew". "mew ex" e "mew v" no: li legge _selLeggiTesto.
function _selEPokemon(sigla) { return _selRicStato === 'pronto' && !!_selRic.specie[String(sigla).toLowerCase()]; }
function _selPezziDelNome(pezzi, indice, linguaRiga) {
    const trovati = new Set(), suffisso = x => _SEL_SUFFISSI.has(x.toUpperCase());
    const dubbio = x => /^\d{1,3}$/.test(x) || (!suffisso(x) && !!_selSigla(x.toUpperCase(), indice, linguaRiga)), sicura = x => /[a-z]{3}/i.test(x) && !suffisso(x) && !dubbio(x);
    if (_selRicStato !== 'pronto' || pezzi.length < 2 || !pezzi.some(dubbio)) return trovati;
    const intero = f => ricercaIndiceNomeIntero(_selRic, f, linguaRiga) || f.toLowerCase() === 'distruzione di energia 2';      // questo in italiano il catalogo non ce l'ha
    for (let i = 0; i < pezzi.length; i++) {
        for (let j = pezzi.length; j > i + 1; j--) {
            const frase = pezzi.slice(i, j);
            if (!frase.some(dubbio) || !frase.some(sicura) || !intero(frase.join(' '))) continue;
            for (let k = i; k < j; k++) trovati.add(k);
            break;
        }
    }
    return trovati;
}

// Il testo con sigle e numeri scritti come sempre: { testo, solo, conNome, incerto }. solo = la sigla, se hai scritto solo il nome di un set.
function _selTestoChiaro(testo, indice, linguaRiga) {
    const scritto = _selRiscriviNumeri(String(testo || ''), indice, linguaRiga), conNome = _selNomeInSigla(scritto, indice, linguaRiga);
    let t = ' ' + (conNome ? conNome.testo : scritto) + ' ';
    Object.entries(_SEL_FAMIGLIE).forEach(([f, d]) => { t = t.replace(d.parole, ' ' + f + ' '); });
    t = t.replace(/\b(BA|BOO|MCD|WCD)\s*20(\d\d)\b/gi, (x, f, anno) => (/^BOO22$/i.test(f + anno) || indice.codici.has(f.toUpperCase() + anno) ? f + anno : x));      // "wcd 2010" = "wcd10"
    t = _selUnisciSerie(t, indice, linguaRiga).replace(/\b(TG|GG)\s+(\d{1,2})\b/gi, '$1$2');       // "tg 10" = "tg10"
    const due = _selDueNumeri(t, indice, linguaRiga);
    return { testo: due.testo, incerto: due.incerto || !!conNome?.incerto, solo: conNome?.solo || null, conNome: !!conNome };
}

// Gem Pack cinesi (1/1/2027): sulla carta c'è "CBB4 C 04 07/07", la n. 4 nella versione 7 delle 7 che ha (V7 su Cardmarket), non la
// n. 7. Vale anche "cbb4c 0407/07" e "cbb4c 04 v7"; su una riga cinese la sigla può mancare ("eevee 04 07/07"), perché gli altri set
// non scrivono due numeri. { testo, versione, versioni, codici }: nel testo la versione non c'è più, la sceglie _selEsegui; codici =
// i Gem Pack in cui cercare se non hai scritto quale.
const _SEL_RE_GEM_PACK = /^CBB\d+C$/;
function _selGemPack(testo, indice, linguaRiga) {
    const t = testo.replace(/\bCBB(\d)(?:\s+C)?(?=\s)/i, 'CBB$1C'), senzaSigla = !/\bCBB\d+C/i.test(t);
    const m = /(\D\d\d?)(?:\s+|(?=\d\d\/|v))(?:(\d\d?)\/(\d{0,2})|v(\d\d?))(?=\s)/i.exec(t), versioni = (m && parseInt(m[3], 10)) || null;
    const altroSet = x => { const c = _selSigla(x.toUpperCase(), indice, linguaRiga); return !!c && !_SEL_SUFFISSI.has(c) && !_selEPokemon(c); };
    if (!m || (senzaSigla && (linguaRiga !== 'CHN' || !versioni || versioni > 15 || parseInt(m[2], 10) > versioni || t.split(/\s+/).some(altroSet)))) return { testo: t, versione: null, versioni: null, codici: [] };
    return {
        testo: t.slice(0, m.index) + m[1] + ' ' + t.slice(m.index + m[0].length), versione: parseInt(m[2] || m[4], 10), versioni,
        codici: senzaSigla ? [...indice.codici.keys()].filter(c => _SEL_RE_GEM_PACK.test(c)) : [],
    };
}

// "jigglypuff 8", "svi 054", "PAL054", "zubat tk 11", "8/12", "TG10/TG30", "013/XY-P", "ba24 p13", "TK5 10e"
// → cosa cercare nel catalogo. linguaRiga serve per le sigle: "m2a 198" su una riga JP è un'espansione giapponese.
function _selLeggiTesto(testo, indice, linguaRiga = 'IT') {
    const chiaro = _selTestoChiaro(testo, indice, linguaRiga), gemPack = _selGemPack(chiaro.testo, indice, linguaRiga);
    let t = gemPack.testo.replace(/\b[a-z0-9]{2,6}\s(?:gra|fir|wat|lig|psy|fig|dar|met)\b/gi, x => (_selEnergia(x.toUpperCase(), indice, linguaRiga) ? x.replace(/\s/, '') : x));   // "mc gra" = "mcgra"
    // "xy p 13" = "xy-p 13": le promo asiatiche col trattino
    t = t.replace(/\b([a-z0-9]{1,5})\s+p(?=\s|$)/gi, (x, s) => (indice.codici.has(s.toUpperCase() + '-P') || _selLinguaSoloCatalogo(s.toUpperCase() + '-P', linguaRiga) ? s + '-p' : x));
    const q = { nome: null, numero: null, totale: null, codici: gemPack.codici, famiglia: null, icona: null, alternativa: null, alternativaSempre: false, preciso: false, serieStampata: null,
        codiceCarta: null, energia: null, supplemento: null, linguaSigla: null, siglaCardmarket: null, aMeta: null, dalNome: false, setDiRiserva: [], altriSet: [], anteprima: null, setForse: null, conSigle: null,
        versione: gemPack.versione, versioni: gemPack.versioni,
        lettera: null, ancheCatalogo: false,        // ancheCatalogo = può essere una carta che ha solo il catalogo: si guarda sempre anche lì
        incerto: chiaro.incerto };      // incerto = la carta non si sceglie mai da sola
    if (chiaro.solo) return { ...q, codici: [chiaro.solo], famiglia: Object.keys(indice.famiglie).find(f => indice.famiglie[f].includes(chiaro.solo)) || null, anteprima: { codici: [chiaro.solo], esatta: true } };
    const parole = [];          // le parole del nome
    const tutte = [];           // parole e sigle nell'ordine in cui le hai scritte
    const sigleScritte = [];    // le sigle scritte staccate ("mew", "pal")
    const sigleInTesta = [];    // quelle scritte prima di ogni altra parola
    const codiciInTesta = [];   // …come le chiama Bindex ("swsh" → SWSHP)
    const pezzi = _selTogliLinguaStampata(t.split(/[\s,;]+/).filter(Boolean), indice);
    const conSerie = ['SV', 'AR'].filter(s => pezzi.some(x => indice.codici.has(x.toUpperCase() + '-' + s) || Object.entries(_SEL_SERIE_DI).some(([c, y]) => y.serie === s && [c, y.di].includes(x.toUpperCase()))));
    const conSV = conSerie.includes('SV'), svCerta = chiaro.conNome || pezzi.some(x => /^SH\d{1,2}$/i.test(x));       // "supreme victors 5" e "yanma sv sh9": SV non è l'inizio di SVI
    const conNumero = pezzi.some(x => /^[#(\[]*\d{1,4}(?:\/\d{1,4})?[)\].]*$/.test(x));
    // "ltr rc9", "gym1 12a": anche questi sono numeri, quindi "ltr" è un'espansione e non una parola del nome
    const conStampato = conNumero || pezzi.some(x => _SEL_RE_SERIE.test(x.toUpperCase()) || _SEL_RE_SERIE_TOTALE.test(x.toUpperCase()) || /^\d{1,3}[ab](?:\/\d{1,4})?$/i.test(x));
    let treCifre = false;
    // nelle Battle Academy e nei kit la lettera attaccata al numero è il mazzo: "ba24 p13" non è la n. 3 di P1
    const conBA = pezzi.some(x => /^BA(?:\d{2})?$/i.test(x));
    const kit = (pezzi.find(x => /^TK\d{1,2}$/i.test(x)) || '').toUpperCase();
    let nelCodice = false;      // il numero è già scritto insieme alla sigla: "svi054", "tg10", "ba24 a19"
    const delNome = _selPezziDelNome(pezzi, indice, linguaRiga);
    const leggi = (pezzo, i) => {
        const P = pezzo.toUpperCase().replace(/^[#(\[]+|[)\].]+$/g, '');
        if (!P) return;
        if (delNome.has(i)) { parole.push(pezzo); tutte.push(pezzo); return; }
        const m = P.match(/^(\d{1,4})\/(\d{1,4})$/);
        if (m) { if (parseInt(m[1], 10) > 0) q.numero = parseInt(m[1], 10); q.totale = parseInt(m[2], 10) || null; return; }
        if (/^\d{1,4}$/.test(P)) {
            // "svi054 198", "tg10 30": quello dopo è il totale, o non si sa
            if (nelCodice) { if (q.codici.some(c => _selStampato(q.serieStampata ? `${c}-${q.serieStampata}` : c, P, indice))) q.totale = parseInt(P, 10); else q.incerto = true; } else if (parseInt(P, 10) > 0) q.numero = parseInt(P, 10);
            return;
        }
        if (conBA && /^[ACP]\d{1,3}$/.test(P)) { q.famiglia = 'BA'; q.icona = P; q.numero = parseInt(P.slice(1), 10); return; }
        // il mazzo delle Battle Academy scritto come su Cardmarket ("zorua BA22 EVE"): non è una parola del nome
        if (conBA && pezzi.length > 2 && /^(?:EVE|DAR|MWT)$/.test(P)) return;
        const delKit = kit ? _selCartaDelKit(kit, P, indice) : null;
        if (delKit) {
            q.famiglia = 'TK'; q.numero = delKit.numero; q.codiceCarta = delKit.codiceCarta || null;
            q.codici = q.codici.filter(c => !(indice.famiglie.TK || []).includes(c)).concat(delKit.codice);
            return;
        }
        const energia = _selEnergia(P, indice, linguaRiga);
        if (energia) {
            q.codici = [energia.codice]; q.energia = energia.energia; q.codiceCarta = `${energia.codice} ${energia.energia}`;
            if (!indice.codici.has(energia.codice)) q.linguaSigla = _selLinguaSoloCatalogo(energia.codice, linguaRiga);
            return;
        }
        const tesoro = conSV || conNumero ? 0 : _selTesoro(P, pezzi.filter((_, k) => k !== i), indice, linguaRiga);
        const stampato = tesoro ? { serie: 'SV', numero: tesoro, totale: null, codici: [] } : _selNumeroStampato(P, indice, conSerie, conNumero);
        if (stampato && stampato.numero > 0 && !(conBA && stampato.lettera && !stampato.totale)) {
            q.numero = stampato.numero;
            if (stampato.totale) q.totale = stampato.totale;
            q.serieStampata = stampato.serie;
            treCifre = !!stampato.treCifre;
            // "121a/145", "SM103a": la carta col numero uguale ma senza lettera è un'altra, non si sceglie da sola
            if (stampato.lettera) { q.lettera = stampato.lettera.toLowerCase(); q.incerto = q.ancheCatalogo = true; }
            stampato.codici.forEach(c => { if (!q.codici.includes(c)) q.codici.push(c); });
            return;
        }
        const famiglia = (P.match(/^(BOO|PPS|WCD|BA|MFB|MCD|TK|CC)(?=\d|$)/) || [])[1];
        // "boo" da solo è la famiglia (non sai l'anno), anche se il Trick or Trade 2022 ha proprio la sigla BOO: lui è "boo22"
        if (famiglia && P === famiglia) { q.famiglia = famiglia; return; }
        if (P === 'BOO22' && indice.codici.has('BOO')) { q.famiglia = 'BOO'; q.codici.push('BOO'); return; }
        const sigla = P === 'SV' && svCerta && indice.codici.has('SV') ? 'SV' : _selSigla(P, indice, linguaRiga);
        if (sigla) {
            // "boo24", "mcd16": un set di una famiglia promo, scritto con l'anno
            const f = Object.keys(indice.famiglie).find(x => indice.famiglie[x].includes(sigla) && sigla !== x);
            if (f) { q.famiglia = f; if (!q.codici.includes(sigla)) q.codici.push(sigla); return; }
            if (!indice.codici.has(sigla)) {
                if (/-P$/.test(sigla)) q.linguaSigla = _selLinguaSoloCatalogo(sigla, linguaRiga);      // "svp 10" su una riga giapponese: SV-P
                else q.siglaCardmarket = P;       // "TRR": per il catalogo è EX7, per Cardmarket TRR
            }
            q.codici.push(sigla); sigleScritte.push(pezzo); tutte.push(pezzo);
            if (!parole.length) { sigleInTesta.push(P); codiciInTesta.push(sigla); }
            return;
        }
        if (famiglia && /^[A-Z]+\d{0,2}$/.test(P)) {
            // "tk10 12": il kit senza il mazzo, tutti e due
            q.famiglia = famiglia;
            if (famiglia === 'TK' && P === kit && !q.codici.length) q.codici.push(...indice.famiglie.TK.filter(c => c.length === P.length + 1 && c.startsWith(P) && /[A-Z]$/.test(c)));
            return;
        }
        const speciale = _selSupplemento(P, indice);
        if (speciale) { q.codici.push(speciale.codice); q.supplemento = speciale.supplemento; return; }
        if (P === 'PR' && conNumero && pezzi[i + 1] && indice.codici.has(pezzi[i + 1].toUpperCase())) { q.supplemento = 'PR'; return; }
        // un'espansione che Bindex non ha: con un numero accanto, altrimenti può essere una parola del nome
        const linguaCatalogo = conStampato ? _selLinguaSoloCatalogo(P, linguaRiga) : null;
        if (linguaCatalogo) { q.codici.push(P); q.linguaSigla = linguaCatalogo; return; }
        const attaccato = _selCodiceAttaccato(P, indice, linguaRiga, conNumero);
        if (attaccato) {
            q.codici.push(attaccato.codice); q.numero = attaccato.numero;
            if (/^AR[1-9]$/.test(P)) q.incerto = q.ancheCatalogo = true;       // la n. 8 di Arceus, o proprio la carta "AR8" (Arceus)
            if (attaccato.supplemento) q.supplemento = attaccato.supplemento;
            if (attaccato.lingua) q.linguaSigla = attaccato.lingua;
            if (attaccato.siglaCardmarket) q.siglaCardmarket = attaccato.siglaCardmarket;
            return;
        }
        // "csvh2c a012": in un set asiatico la lettera fa parte del numero stampato
        const conLettera = /^([A-Z])0*([1-9]\d{0,2})$/.exec(P);
        if (conLettera && !q.famiglia && q.codici.length === 1 && (indice.codici.get(q.codici[0]) || [{ lingua: 'INT' }]).every(v => v.lingua !== 'INT')) {
            q.numero = parseInt(conLettera[2], 10); q.codiceCarta = `${q.codici[0]} ${conLettera[1]}${conLettera[2].padStart(3, '0')}`;
            return;
        }
        // "a42": l'icona delle Battle Academy (lettera del mazzo + numero), anche senza scrivere "ba".
        // Nel catalogo le lettere sono A, C e P (28/11). "p26" vale come icona solo dopo "ba":
        // da sola potrebbe essere altro.
        if ((/^[A-D]\d{1,3}$/.test(P) || (q.famiglia === 'BA' && /^P\d{1,3}$/.test(P))) && (q.famiglia === 'BA' || (indice.famiglie.BA || []).length) && (!q.famiglia || q.famiglia === 'BA')) { q.famiglia = 'BA'; q.icona = P; q.numero = parseInt(P.slice(1), 10); return; }
        parole.push(pezzo); tutte.push(pezzo);
    };
    pezzi.forEach((pezzo, i) => { const prima = q.numero; leggi(pezzo, i); if (q.numero !== prima && /[a-z]/i.test(pezzo)) nelCodice = true; });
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
    const tieni = lista => parole.splice(0, parole.length, ...lista);
    // "premura di komor holo 168/172": com'è la tua copia non sta nel nome della carta ("reverse valley" sì)
    const copia = x => /^(?:holo|olo|holofoil|foil|reverse|rev|olografic[ao])$/i.test(x);
    if (parole.some(copia) && (parole.every(copia) ? q.numero != null : _selNomeEsiste(parole, linguaRiga) === false)) {
        tieni(parole.filter(x => !copia(x)));
        tutte.splice(0, tutte.length, ...tutte.filter(x => !copia(x)));
        q.incerto = true;
    }
    // "mew fst", "mew v crz 60", "mew ex wcd24": se c'è un altro set, "mew" è il Pokémon. "wcd24 mew 151" è il codice della ristampa.
    // Lo è anche se il totale non è quello del set 151 (165): "mew 11/25" è quello di Gran Festa
    const altroSet = () => q.codici.some(c => !_selEPokemon(c) && !_SEL_SUFFISSI.has(c)) || (q.totale != null && !q.codici.some(c => _selStampato(c, q.totale, indice)));
    const pokemon = q.codici.some(_selEPokemon) && (q.famiglia ? q.numero == null : altroSet());
    if (pokemon) {
        const dove = sigleInTesta.findIndex(_selEPokemon);
        if (dove >= 0) { sigleInTesta.splice(dove); codiciInTesta.splice(dove); }
        q.codici = q.codici.filter(c => !_selEPokemon(c));
        tieni(tutte.filter(x => parole.includes(x) || _selEPokemon(x)));
    }
    if (parole.length && (q.famiglia || q.codici.some(c => !_SEL_SUFFISSI.has(c)))) {
        // "reshiram ex pps8", "mew ex lm": dopo un nome, e con un altro set, EX è della carta. Nei mazzi dei Mondiali "ex 138" è il codice di una carta di Expedition
        const suffissi = q.codici.filter(c => _SEL_SUFFISSI.has(c) && !(q.famiglia === 'WCD' && q.numero != null && new RegExp(`\\b${c} 0*${q.numero}\\b`, 'i').test(t)));
        q.codici = q.codici.filter(c => !suffissi.includes(c));
        tieni(tutte.filter(x => parole.includes(x) || suffissi.includes(x.toUpperCase())));
        if (q.famiglia) q.conSigle = tutte.join(' ');
        // "sv 056 wcd10": Supreme Victors, che da sola non è una sigla
        if (q.famiglia === 'WCD' && q.numero != null && parole.some(x => /^sv$/i.test(x))) { tieni(parole.filter(x => !/^sv$/i.test(x))); q.codici.push('PL3'); }
    }
    // "cel collezione classica 4": è CEL-CC. "cel bs 73", "30c ds 11": Cardmarket scrive così quelle carte, con la sigla di allora
    if (q.famiglia === 'CC') q.codici = q.codici.map(c => indice.famiglie.CC.includes(c + '-CC') ? c + '-CC' : c);
    const festa = !q.famiglia && q.numero != null && q.codici.find(c => indice.famiglie.CC.includes(c + '-CC')), sv = parole.find(x => /^sv$/i.test(x));      // "cel sv 145": Supreme Victors
    const diAllora = festa && (q.codici.length === 2 ? q.codici.find(c => c !== festa) : q.codici.length === 1 && sv ? 'SV' : null);
    if (diAllora && classicheStampate(q.numero, { sigle: [festa + '-CC'], origini: _selAltreSigle(diAllora) }).length) {
        q.famiglia = 'CC'; q.codici = [festa + '-CC', diAllora];
        if (diAllora === 'SV') tieni(parole.filter(x => x !== sv));
    }
    // "TG10": in Bindex le serie speciali sono espansioni a parte. Con la sigla ("brs tg10") una sola,
    // senza ("houndoom TG10/TG30": sulla carta la sigla non c'è) tutte quelle con le TG.
    if (q.serieStampata) {
        // il totale dice di quale espansione è: "SV49/SV94" è di Destino Sfuggente, "SV049/SV122" di Destino Splendente
        const serie = [...indice.codici.keys()].filter(c => _selHaSerie(c, q.serieStampata) && !(treCifre && _SEL_SERIE_DI[c]) && (q.totale == null || _selStampato(c, q.totale, indice)));
        const scritte = serie.filter(c => q.codici.some(x => c === x || c.startsWith(x + '-') || (_SEL_SERIE_DI[c] || {}).di === x));
        if (scritte.length) q.codici = scritte;
        else if (serie.length) {
            // "mew GG10/GG70": il set MEW non ha le GG, "mew" è il nome
            if (q.codici.length) tieni(tutte);
            q.codici = serie;
            // "SV49" senza altro è scritto così in Destino Sfuggente (in Destino Splendente SV049), ma può essere anche la n. 49 di Supreme Victors
            if (q.serieStampata === 'SV' && !treCifre && q.totale == null) q.codici = [...serie.filter(c => _SEL_SERIE_DI[c]), ...serie.filter(c => !_SEL_SERIE_DI[c]), ...(indice.codici.has('SV') ? ['SV'] : [])];
        }
        q.soloIndice = !q.codici.some(c => serie.includes(c));     // una serie che Bindex non ha: la cerca solo l'indice
    }
    const pulisci = (lista) => lista.join(' ').toLowerCase().replace(/[%_\\"()\[\]]/g, ' ').replace(/\s+/g, ' ').trim();
    // Senza numero, una sigla scritta per prima ("mew", "mew ex") è più facilmente l'inizio di un nome;
    // dopo un nome ("pikachu pal") è il set.
    // "paf charizard": nessuna carta si chiama così, PAF è il set (e se lì non c'è si prova come nome).
    const setENome = parole.length > 0 && sigleInTesta.length > 0 && _selNomeEsiste(tutte, linguaRiga) === false;
    if (setENome && q.numero == null) q.alternativa = pulisci(tutte);
    if (q.numero == null && !q.energia && !q.famiglia && sigleInTesta.length && !setENome) {
        q.codici = q.codici.filter(c => !codiciInTesta.includes(c));
        q.nome = pulisci(tutte.filter(x => parole.includes(x) || sigleInTesta.includes(x.toUpperCase()))) || null;
        // "ro rattata": Rattata del Team Rocket, o quello del set RO
        const davanti = codiciInTesta.filter(c => !_selEPokemon(c) && !_SEL_SUFFISSI.has(c));
        if (parole.length && davanti.length) q.setForse = { codici: davanti, nome: pulisci(parole) };
        // "mew" è anche un Pokémon: si vedono le sue carte, il set MEW è tra le proposte (ui/selettore-completa.ui.js)
        if (_selRicStato === 'pronto' && _selRic.specie[q.nome]) return q;
        // "par", "swsh": la sigla e basta. Si vedono le prime carte del set, più quelle che si chiamano così ("par": Paras)
        if (tutte.length === 1 && !_SEL_SUFFISSI.has(codiciInTesta[0])) _selAnteprima(q, codiciInTesta.slice(), true, linguaRiga);
        return q;
    }
    // "xy 152": il set XY arriva alla 146, la 152 è una promo (sulla carta c'è scritto XY152)
    q.codici = q.codici.map(c => {
        if (q.numero == null || !/^(?:XY|DP)$/.test(c)) return c;
        const [set, promo] = [c, c + 'P'].map(x => (indice.codici.get(x) || []).find(v => v.lingua === 'INT'));
        return set && promo && set.totale && q.numero > set.totale && !(q.numero > promo.totale) ? c + 'P' : c;
    });
    q.nome = pulisci(parole) || null;
    // "pps" e basta: le prime carte delle ultime serie; "pps8": le sue. "pal pps8" sono le sue carte che vengono da PAL
    if (q.famiglia && !q.nome && q.numero == null && !q.icona && q.codici.every(c => (indice.famiglie[q.famiglia] || []).includes(c))) _selAnteprima(q, q.codici.length ? q.codici.slice() : q.famiglia === 'CC' ? indice.famiglie.CC.slice() : _selSetCheIniziano(q.famiglia, 'INT', indice).map(x => x.codice), q.codici.length === 1, linguaRiga);
    // "charizard 151": è anche il nome di un set. Se un Charizard è la n. 151 si vedono tutti e due
    const setNumero = q.nome && q.numero != null && q.totale == null && !q.codici.length && !q.famiglia && !q.serieStampata
        ? _selNomiInteri(_SEL_LINGUA_SET[String(linguaRiga || '').toUpperCase()] || 'INT', indice).get(String(q.numero)) : null;
    if (setNumero) {
        q.incerto = true;
        if (_selNomeEsiste(parole, linguaRiga, q.numero)) q.setForse = { codici: [setNumero], nome: q.nome };
        else { q.codici = [setNumero]; q.numero = null; }
    }
    if (!q.codici.length && !q.famiglia && !q.serieStampata && parole.length && !pokemon) _selLeggiSetAMeta(q, parole, indice, linguaRiga);
    // "tyranitar ex 66": EX è anche il set Expedition, ma dopo un nome di solito è la sigla della carta.
    // Si cercano tutti e due e non si blocca niente da solo.
    const soloSuffisso = parole.length > 0 && q.codici.length > 0 && q.codici.every(c => _SEL_SUFFISSI.has(c));
    // "mew 8" può essere il set MEW n. 8 oppure un Mew col numero 8: si cercano tutti e due.
    // "mew ex 232" (il set MEW non arriva a 232): se nel set non c'è niente, si riprova come nome.
    if (q.codici.length && q.numero != null && !chiaro.conNome && !q.famiglia && !q.serieStampata && sigleScritte.length === q.codici.length && sigleScritte.every(x => /^[A-Za-z]+$/.test(x))
        && (parole.length || _selNomeEsiste(tutte, linguaRiga) !== false)) {      // "svi 54": nessuna carta si chiama "svi…"
        q.alternativa = pulisci(tutte) || null;
        q.alternativaSempre = !parole.length || soloSuffisso;
    } else if (soloSuffisso && q.numero == null && !q.famiglia) {
        // "mewtwo ex": il DB cercherebbe solo i Mewtwo del set Expedition
        q.alternativa = pulisci(tutte);
        q.alternativaSempre = true;
    }
    // "si 125": Southern Islands ha 18 carte. Se lì non c'è si guardano i set che cominciano così (SIT), come per una sigla a metà
    if (sigleScritte.length === 1 && q.codici.length === 1 && q.numero != null && !q.nome && !q.famiglia && !q.serieStampata && !_SEL_LINGUA_SET[String(linguaRiga || '').toUpperCase()]) {
        q.altriSet = _selSetCheIniziano(sigleScritte[0].toUpperCase(), 'INT', indice).filter(x => x.sigla && x.codice !== q.codici[0]).map(x => x.codice);
    }
    // Preciso = basta a indicare una carta sola: "svi 054", "mcd16 8", "boo24 pal 050", ma anche
    // "boo pal 050" e "ba a42" (famiglia + set d'origine o icona + numero, senza sapere l'anno).
    const dellaFamiglia = q.famiglia ? q.codici.filter(c => (indice.famiglie[q.famiglia] || []).includes(c)) : [];
    const origine = q.famiglia ? q.codici.filter(c => !dellaFamiglia.includes(c)) : [];
    q.serie = origine.length === 1 ? origine[0] : null;
    // "chari": può essere solo Charizard, si cerca già lui; finendo di scriverlo non si richiede niente al DB
    if (_selRicStato === 'pronto' && q.nome && q.numero == null && !q.codici.length && !q.famiglia && !q.anteprima) q.nome = ricercaIndiceNomeUnico(_selRic, q.nome, linguaRiga) || q.nome;
    q.preciso = q.numero != null && (q.famiglia
        ? (dellaFamiglia.length === 1 || !!q.serie || !!q.icona)
        : q.codici.length === 1 && !soloSuffisso) && !q.aMeta || !!q.energia;
    return q;
}

// Hai scritto solo una sigla, intera o no, o il nome di un set: si fanno vedere le prime carte. Il testo si cerca anche
// come nome se qualche carta si chiama così ("par": Paras, "swsh" no); con due lettere sarebbero troppe.
function _selAnteprima(q, codici, esatta, linguaRiga) {
    q.anteprima = { codici, esatta };
    if (_selRicStato === 'pronto' && q.nome && (q.nome.length < 3 || _selNomeEsiste([q.nome], linguaRiga) === false)) { q.nome = null; q.codici = codici; }
}

// true se ogni parola scritta è l'inizio di una parola del nome: il DB cerca anche in mezzo ("ltr" → Moltres).
function _selComincia(nome, scritto) {
    const sue = _riParole(nome);
    return _riParole(scritto).every(t => sue.some(x => _riComincia(x, t)));
}

// true se nel catalogo c'è una carta con un nome fatto di queste parole, false se no, null se non si sa ancora.
function _selNomeEsiste(parole, linguaRiga, numero) {
    return _selRicStato === 'pronto' ? ricercaIndiceNomeEsiste(_selRic, parole, linguaRiga, numero) : null;
}

// Il nome di un set dalla sigla; '' se non si conosce.
function _selNomeDelSet(codice, indice) {
    const suo = ((indice && indice.codici.get(codice)) || []).map(v => v.nome).find(Boolean);
    return suo || (_selRicStato === 'pronto' && (_selRic.nomiDelCodice.get(codice) || [])[0]) || '';
}

// Set ordinati dal più recente: { codice, sigla, nome, uscita }.
function _selPiuRecenti(set) {
    return set.sort((a, b) => b.uscita.localeCompare(a.uscita) || a.codice.localeCompare(b.codice));
}

// I set la cui sigla comincia così ("pa" → PAF, PAR, PAL), dal più recente; dopo quelli che ha solo il catalogo. Il
// trattino non conta; per i set internazionali valgono anche le sigle di Cardmarket ("st" → STF, cioè SF).
function _selSetCheIniziano(P, linguaSet, indice, minimo = 2) {
    const senza = P.replace(/-/g, ''), trovati = new Map();
    if (senza.length < minimo || !/^[A-Z0-9.]*[A-Z][A-Z0-9.]*$/.test(senza)) return [];
    const aggiungi = (codice, voce) => { if (voce && !trovati.has(codice)) trovati.set(codice, { codice, sigla: voce.sigla, lingua: linguaSet, nome: voce.nome, uscita: voce.uscita }); };
    const della = (codice) => (indice.codici.get(codice) || []).find(v => v.lingua === linguaSet);
    indice.codici.forEach((_, codice) => { if (codice.replace(/-/g, '').startsWith(senza)) aggiungi(codice, della(codice)); });
    if (linguaSet === 'INT') Object.entries(_SEL_SIGLE_CARDMARKET).forEach(([cardmarket, codice]) => { if (cardmarket.startsWith(senza)) aggiungi(codice, della(codice)); });
    const inBindex = _selPiuRecenti([...trovati.values()]);
    const solo = _selSoloCatalogo(linguaSet, indice).filter(x => x.codici.some(c => c.replace(/-/g, '').startsWith(senza)));
    return inBindex.concat(_selPiuRecenti(solo));
}

// Una sigla non finita, con o senza il numero attaccato ("pa", "pa54"): { set, numero } o null. Prima i set della lingua
// della riga; se non ce ne sono, su una riga europea, quelli asiatici ("m1" → M1L e M1S).
function _selSiglaAMeta(P, indice, linguaRiga, conNumero) {
    const linguaSet = _SEL_LINGUA_SET[String(linguaRiga || '').toUpperCase()] || 'INT';
    const attaccata = conNumero ? null : /^([A-Z]{2,4})0*([1-9]\d{0,2})$/.exec(P);
    if (!indice.codici.has(P) && _selPromoAsiatica(P, linguaRiga)) return { set: [{ codice: P, lingua: _selLinguaSoloCatalogo(P, linguaRiga) }], numero: null };
    for (const lingua of linguaSet === 'INT' ? ['INT', ..._SEL_SIGLE_ASIA] : [linguaSet]) {
        const intera = _selSetCheIniziano(P, lingua, indice);        // "sv2" su una riga giapponese è SV2A, SV2D e SV2P
        const set = !intera.length && attaccata ? _selSetCheIniziano(attaccata[1], lingua, indice) : [];
        if (lingua === 'INT' && /^SV\d*$/.test(P)) {
            // "sv 56" e "sv5": prima Supreme Victors, poi SVI e SVP. "SV5" può essere anche la SV5/SV94 di Destino Sfuggente
            [intera, set].forEach(l => l.sort((a, b) => (b.codice === 'SV') - (a.codice === 'SV')));
            if (set.length && indice.codici.has('HIF-SV')) set.unshift({ codice: 'HIF-SV', sigla: 'HIF-SV', lingua });
        }
        if (intera.length) return { set: intera, numero: null };
        if (set.length) return { set, numero: parseInt(attaccata[2], 10) };
    }
    return _selLinguaSoloCatalogo(P, linguaRiga) ? { set: [{ codice: P }], numero: null } : null;      // un altro codice del catalogo ("p6", "sv03")
}

// Le parole di un nome di set, ognuna anche con il suo suono ("ossidiana" = "osidiana"). Restano da parte: i set si
// guardano tutti a ogni lettera.
const _selParoleViste = new Map();
function _selParoleDelSet(nome) {
    if (!_selParoleViste.has(nome)) {
        const parole = String(nome || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
        _selParoleViste.set(nome, parole.map(w => ({ w, numero: /^\d+$/.test(w), suono: typeof _riSuono === 'function' ? _riSuonoSemplice(_riSuono(w)) : w })));
    }
    return _selParoleViste.get(nome);
}

// I nomi con cui si può scrivere un set: in italiano e in inglese; le Prize Pack anche col numero.
function _selNomiDelSet(codice, voce, linguaSet) {
    const inglesi = linguaSet === 'INT' && _selRicStato === 'pronto' ? _selRic.nomiDelCodice.get(codice) || _selRic.nomiDelCodice.get(String(voce.tcgdex).toUpperCase()) || [] : [], serie = /^PPS(\d+)$/.exec(codice);
    return [voce.nome, ...inglesi, ...(serie ? [`Prize Pack Serie ${serie[1]}`, `Prize Pack Series ${serie[1]}`] : []), ...(/^\d+$/.test(voce.nome) ? [`Pokémon ${voce.nome}`] : [])];
}

// I set dal nome, in italiano o in inglese, anche non finito: "paradosso", "evoluzioni prism", "obsidian", "osidiana".
// Le parole corte (di, a, e) si possono saltare: "destino paldea"; i numeri contano sempre: "pop serie 5" è solo POP
// Serie 5. inizio = il nome comincia proprio così, intero = è tutto il nome: "sole e luna" è prima il set Sole e Luna,
// poi i suoi Trainer Kit. Se nessuno si chiama così, con "asia" su una riga europea anche i set asiatici ("terastal"),
// con "orecchio" anche quelli che suonano così ("osidiana").
function _selSetDalNome(parole, indice, linguaRiga, { asia = false, orecchio = false } = {}) {
    const linguaSet = _SEL_LINGUA_SET[String(linguaRiga || '').toUpperCase()] || 'INT';
    for (const suono of orecchio ? [false, true] : [false]) {
        for (const l of asia && linguaSet === 'INT' ? ['INT', ..._SEL_SIGLE_ASIA] : [linguaSet]) {
            const trovati = _selSetDellaLingua(parole, indice, l, suono);
            if (trovati.length) return trovati;
        }
    }
    return [];
}
// "platino 5" è la n. 5 di Platino: "Platino Cromatici" sono tre carte dello stesso set, col numero scritto "SH4".
function _selSenzaPiccole(set) { return set.filter(x => !set.some(y => y.codice === (_SEL_RE_PICCOLA.exec(x.codice) || [])[1])); }
function _selSetDellaLingua(parole, indice, linguaSet, orecchio) {
    const tutto = parole.join(' ');
    const utili = (l, ultima) => l.filter((x, i) => x.w.length > 2 || x.numero || x.w === ultima);
    const lette = _selParoleDelSet(tutto), ultima = lette.length ? lette[lette.length - 1].w : '', scritte = utili(lette, ultima), unite = scritte.map(x => x.w).join('');
    if (_selParoleViste.size > 5000) _selParoleViste.clear();
    if (unite.length < 3) return [];
    const uguale = (x, t) => !!x && (t.numero && t.w.length < 3 ? x.w === t.w : x.w.startsWith(t.w) || (orecchio && t.suono.length > 3 && x.suono.startsWith(t.suono)));
    const fine = scritte[scritte.length - 1], prime = scritte.slice(0, -1);
    const dove = (nome) => {
        const w = utili(_selParoleDelSet(nome), ultima), unito = w.map(x => x.w).join('');
        // -1 = no; -2 = il nome è proprio quello; "mega evoluzione" = "Megaevoluzione"
        if (unito === unite) return -2;
        if (!fine.numero && unito.startsWith(unite)) return 0;
        // "mcdonald 2021" = "McDonald's Collection 2021"
        if (fine.numero && prime.length && prime.every((t, k) => uguale(w[k], t)) && w.some(x => uguale(x, fine))) return 0;
        const i = w.findIndex((_, j) => scritte.every((t, k) => uguale(w[j + k], t)));
        return i > 0 && w.slice(0, i).every(x => x.numero) ? 0 : i;      // "anniversario" = "30° Anniversario"
    };
    const trovati = [], solo = [];
    const prova = (lista, x, nomi) => {
        const posti = nomi.map(dove).filter(i => i !== -1);
        if (posti.length) lista.push({ ...x, inizio: posti.some(i => i <= 0), intero: posti.includes(-2) });
    };
    indice.codici.forEach((voci, codice) => {
        const v = voci.find(x => x.lingua === linguaSet);
        if (v) prova(trovati, { codice, sigla: v.sigla, lingua: linguaSet, nome: v.nome, uscita: v.uscita }, _selNomiDelSet(codice, v, linguaSet));
    });
    _selSoloCatalogo(linguaSet, indice).forEach(x => prova(solo, x, x.nomi));
    return _selPiuRecenti(trovati).concat(_selPiuRecenti(solo)).sort((a, b) => b.intero - a.intero);
}

// Il set scritto a metà o col suo nome: "pa 54" (PAF, PAR e PAL), "pa54", "charizard ob", "paradosso temporale 54".
// Con altre parole vale solo se nessuna carta si chiama così: "charizard bra" è Charizard e Braixen.
function _selLeggiSetAMeta(q, parole, indice, linguaRiga) {
    const n = parole.length, esiste = _selNomeEsiste(parole, linguaRiga), unisci = l => l.join(' ').toLowerCase();
    // il resto è il nome di una carta: valgono solo i set in cui c'è ("charizard ob" è OBF, non OP)
    const conLaCarta = (set, resto) => {
        const dove = resto.length ? ricercaIndiceSetDelNome(_selRic, resto.join(' '), linguaRiga) : null;
        return dove ? set.filter(x => dove.has(x.sigla) || (x.codici || [x.codice]).some(c => dove.has(c))) : set;
    }, codiciDi = set => {
        // un set giapponese su una riga italiana: l'indice lo cerca in giapponese
        if (!_SEL_SIGLE_ASIA.includes(linguaRiga) && set.length && set.every(x => _SEL_SIGLE_ASIA.includes(x.lingua))) q.linguaSigla = set[0].lingua;
        return set.map(x => x.codice);
    };
    if (esiste && parole.join('').length >= 5) {
        const set = q.numero == null || !_selNomeEsiste(parole, linguaRiga, q.numero) ? _selSenzaPiccole(_selSetDalNome(parole, indice, linguaRiga)) : [];
        // "team rocket": è anche tutto il nome di un set, si vedono le sue prime carte e quelle che si chiamano così.
        // "arceus" è prima un Pokémon: il set è tra le proposte
        if (q.numero == null && _selRic.specie[parole.join(' ').toLowerCase()]) return;
        if (q.numero == null && set.some(x => x.intero)) { q.anteprima = { codici: codiciDi(set.filter(x => x.intero)), esatta: true }; return; }
        // "team rocket 5": nessuna carta che si chiama così ha quel numero nel catalogo. Se non la trova nemmeno il DB
        // si guarda il set (_selEsegui).
        if (q.numero != null) q.setDiRiserva = codiciDi(set.filter(x => x.inizio).slice(0, 8));
    }
    for (let k = n; k >= 1 && esiste === false; k--) {
        for (const [suo, resto] of k === n ? [[parole, []]] : [[parole.slice(-k), parole.slice(0, -k)], [parole.slice(0, k), parole.slice(k)]]) {
            if (suo.join('').length < (resto.length ? 3 : 5)) continue;
            const carta = _selNomeEsiste(suo, linguaRiga);      // "pikachu" non è Detective Pikachu
            const set = conLaCarta(_selSenzaPiccole(_selSetDalNome(suo, indice, linguaRiga).filter(x => !carta || x.inizio)), resto);
            if (!set.length) continue;
            q.codici = codiciDi(set.slice(0, 8)); q.dalNome = true;
            q.alternativa = q.nome; q.nome = unisci(resto) || null;
            if (!q.nome && q.numero == null) q.anteprima = { codici: q.codici, esatta: set.length === 1 };
            return;
        }
    }
    // "terastal festival" su una riga italiana: è un set giapponese
    const asiatici = esiste === false && parole.join('').length >= 5 ? _selSetDalNome(parole, indice, linguaRiga, { asia: true }).slice(0, 8) : [];
    if (asiatici.length) {
        Object.assign(q, { codici: codiciDi(asiatici), dalNome: true, alternativa: q.nome, nome: null });
        if (q.numero == null) q.anteprima = { codici: q.codici, esatta: asiatici.length === 1 };
        return;
    }
    for (const [parola, resto] of n === 1 ? [[parole[0], []]] : [[parole[n - 1], parole.slice(0, -1)], [parole[0], parole.slice(1)]]) {
        if (resto.length && esiste !== false) continue;
        const letta = _selSiglaAMeta(parola.toUpperCase(), indice, linguaRiga, q.numero != null);
        const codici = letta ? codiciDi(conLaCarta(letta.set, resto)) : [];
        if (!codici.length) continue;
        if (letta.numero) q.numero = letta.numero;
        if (!resto.length && q.numero == null) { _selAnteprima(q, codici, codici.length === 1 && letta.set[0].codice === parola.toUpperCase(), linguaRiga); return; }
        q.aMeta = parola;
        q.alternativa = letta.numero ? null : q.nome;
        q.alternativaSempre = !resto.length && !letta.numero;
        q.codici = codici; q.nome = unisci(resto) || null;
        return;
    }
    // "osidiana 125": suona come un set, e non come un Pokémon ("raiku" è Raichu, non il suo Trainer Kit)
    if (esiste === false && parole.join('').length >= 5 && !ricercaIndiceNomi(_selRic, parole.join(' '), linguaRiga, 1).some(x => x.certo)) {
        const set = _selSenzaPiccole(_selSetDalNome(parole, indice, linguaRiga, { orecchio: true })).slice(0, 8);
        if (set.length) { Object.assign(q, { codici: codiciDi(set), dalNome: true, alternativa: q.nome, nome: null }); if (q.numero == null) q.anteprima = { codici: q.codici, esatta: set.length === 1 }; return; }
    }
    // "charizard o": con una lettera sola non si sa ancora di che set, le carte sono quelle di "charizard"
    if (n > 1 && esiste === false && parole[n - 1].length === 1 && _selNomeEsiste(parole.slice(0, -1), linguaRiga)) q.nome = unisci(parole.slice(0, -1));
}

function _selSiglePerCodici(codici, linguaSet, indice) {
    const sigle = [];
    codici.forEach(c => {
        const voci = indice.codici.get(c) || [];
        let dellaLingua = voci.filter(v => v.lingua === linguaSet);
        // "mee010" su una riga giapponese: sulla carta c'è scritto MEE, ma il set giapponese è MEEV (come su Cardmarket)
        if (!dellaLingua.length && linguaSet !== 'INT' && voci.length && !_SEL_SUFFISSI.has(c)) {
            const simili = [...indice.codici].filter(([k]) => k.length === c.length + 1 && k.startsWith(c)).flatMap(([, v]) => v.filter(x => x.lingua === linguaSet));
            if (simili.length === 1) dellaLingua = simili;
        }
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
    const palla = /^reverse-([a-z]+)ball$/.exec(v);      // Ascesa Eroica: Dusk, Friend, Love, Quick Ball
    if (palla) return palla[1].charAt(0).toUpperCase() + palla[1].slice(1) + ' Ball';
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
        codice: r.codice || classicaCodice(r.sigla, r.numero),      // masterset promo: "PAL 050" in BOO24, "A42" in BA24; Collezioni Classiche: "BS 73"
        pagina: r.cardmarket_id || null,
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
    if (c.codiceLink != null) return c.codiceLink;      // dall'indirizzo della pagina (ui/selettore-link.ui.js)
    if (c.codice) return `${c.siglaVista} · ${_selCodiceSenzaSigla(c)}`;
    // serie speciali: come sulla carta ("BRS · TG10/TG30", "SHF · SV045/SV122", "HIF · SV5/SV94", "RR · RT2"), non "BRS-TG · 010/30"
    const piccola = _SEL_RE_PICCOLA.exec(c.siglaVista || ''), s = piccola || /^(.+)-(TG|GG|SV)$/.exec(c.siglaVista || '');
    if (s && c.numero && (piccola || c.carteBase)) return `${s[1]} · ${s[2]}${String(c.numero).padStart(piccola || s[1] === 'HIF' ? 0 : String(c.carteBase).length, '0')}${c.carteBase ? `/${s[2]}${c.carteBase}` : ''}`;
    return `${c.siglaVista} · ${c.numeroTesto}${c.carteBase ? '/' + c.carteBase : ''}`;
}

// Il codice come lo scrive Cardmarket, per le espansioni che l'estensione non traduce: "HIF SV49", "CL SL7", "BW 04" e, delle
// Collezioni Classiche, "CEL BS 73". Le altre sigle di Bindex le traduce lei (_SIGLE_CATALOGO_CARDMARKET).
function _selCodiceCardmarket(c) {
    if (_selFamigliaRistampa(c) === 'CC') return `${c.siglaVista.replace('-CC', '')} ${c.codice}`;
    const s = c.siglaVista === 'HIF-SV' ? [null, 'HIF', 'SV'] : _SEL_RE_PICCOLA.exec(c.siglaVista || '');
    if (s) return `${_selAltreSigle(s[1])[1] || s[1]} ${s[2]}${c.numero}`;
    return /^(?:BWP|XYP)$/.test(c.siglaVista) ? `${c.siglaVista === 'BWP' ? 'BW' : 'XYP'} ${String(c.numero).padStart(2, '0')}` : null;
}

// Il testo che va in coda: nome + codice come lo scriveresti a mano (serve se il link manca).
function _selTestoCoda(c) {
    if (c.codiceLink != null) return `${c.nome} ${c.codiceLink}`.trim();
    // carta asiatica solo nel catalogo: il nome è in giapponese o coreano e Cardmarket non lo trova, il codice sì
    const nome = c.soloCatalogo && /[\u3000-\u9fff\uac00-\ud7af\uff00-\uffef]/.test(c.nome) ? '' : c.nome;
    if (c.soloCatalogo && /^[A-Z]{3}$/.test(c.numeroTesto)) return c.siglaVista + c.numeroTesto;     // energie: "MCGRA"
    return `${nome ? nome + ' ' : ''}${(!c.soloCatalogo && _selCodiceCardmarket(c)) || `${c.siglaVista} ${_selCodiceSenzaSigla(c) || c.numeroTesto}`}`.trim();
}

// I nomi inglesi il DB li cerca nell'indirizzo della pagina Cardmarket, che non ha apostrofi ("Mistys-Psyduck"); le carte senza
// pagina hanno solo il nome ("Steven's Advice"). Con "misty psyduck" e "steven advice" si trovano tutte e due.
function _selSenzaGenitivo(nome) { return nome.replace(/['’`]s?(?=\s|$)/gi, ''); }

async function _selChiama(parametri) {
    if (_selSpento || typeof catalogoCerca !== 'function') return { carte: [], trovate: 0, errore: true };
    const { data, error } = await catalogoCerca(parametri.nome ? { ...parametri, nome: _selSenzaGenitivo(parametri.nome) } : parametri);
    if (error) {
        // funzione non ancora sul DB (sql/132): si spegne e non si riprova a ogni tasto
        if (error.code === 'PGRST202' || error.code === '42883' || /catalogo_cerca/.test(error.message || '')) _selSpento = true;
        console.error('[selettore carte] ricerca nel catalogo:', error.message);
        return { carte: [], trovate: 0, errore: true };
    }
    const righe = data || [];
    return { carte: righe.map(_selCarta), trovate: righe.length ? Number(righe[0].trovate) || righe.length : 0, errore: false };
}

function _selChiaveCarta(c) { return c.sigla + '|' + c.numero; }

function _selChiaveCodice(codice) {
    return String(codice || '').toUpperCase().replace(/[\s\-_]/g, '').replace(/^(.*?)0*(\d+)$/, '$1$2');
}

// Carta con un codice preciso che la ricerca del DB non trova perché il numero ha una lettera in fondo ("TK5 10E"), o le
// carte che hanno uno di questi codici (le ristampe).
async function _selCercaCodice(sigle, codice) {
    if (typeof catalogoCartePerCodice !== 'function' || !sigle.length) return { carte: [], trovate: 0, errore: false };
    const { data, error } = await catalogoCartePerCodice(sigle, codice);
    if (error) console.warn('[selettore carte] carta dal codice:', error.message);
    const carte = _selRighePerPagine(data || []).map(_selCarta);
    return { carte, trovate: carte.length, errore: !!error };
}

// Prize Pack, Trick or Trade, mazzi dei Mondiali e Battle Academy ristampano carte di altre espansioni lasciando sigla e
// numero (24/12/2026): su una Prize Pack c'è scritto "PAL 185" come sulla carta di Evoluzioni a Paldea, ma è un altro
// prodotto con un altro prezzo. Chi non lo sa scrive "pal 185" e deve vederle. In Bindex il loro codice è "PAL 185". Lo stesso
// vale per le Collezioni Classiche: il Charizard 4/102 può essere quello di Gran Festa (31/12/2026).
const _SEL_RISTAMPE = ['CC', 'PPS', 'BOO', 'WCD', 'BA'];
function _selFamigliaRistampa(c) { return _SEL_RISTAMPE.find(f => (f === 'CC' ? /-CC$/ : new RegExp('^' + f + '\\d*$')).test(c.siglaVista || '')) || null; }
function _selSegno(c) { const segno = _SEL_FAMIGLIE[_selFamigliaRistampa(c)]?.segno; return (segno && segno[c.siglaVista]) || segno; }

// Le carte [{ sigla, numero }] lette da Bindex, nello stesso ordine.
async function _selCartePerNumeri(coppie) {
    if (!coppie.length || typeof catalogoCartePerNumeri !== 'function') return [];
    const { data, error } = await catalogoCartePerNumeri(coppie), posto = c => coppie.findIndex(x => x.sigla === c.sigla && x.numero === c.numero);
    if (error) console.warn('[selettore carte] carte per numero:', error.message);
    return _selRighePerPagine(data || []).map(_selCarta).sort((a, b) => posto(a) - posto(b));
}

// Le ristampe delle carte [sigla, numero]. Nei mazzi dei Mondiali la sigla può essere quella di Cardmarket ("TM 051" è la
// n. 51 di TRI, "SV 056" quella di Supreme Victors, che per il catalogo è PL3) e qualche carta ha solo il numero ("177"):
// quelle valgono se si chiamano come la carta trovata.
async function _selCercaRistampe(coppie, indice) {
    const sigle = _SEL_RISTAMPE.filter(f => f !== 'CC').flatMap(f => indice.famiglie[f] || []), codici = new Set(), classiche = new Set();
    coppie.forEach(([sigla, numero]) => {
        classicheStampate(numero, { sigle: indice.famiglie.CC, origini: _selAltreSigle(sigla) }).forEach(c => classiche.add(c));
        const tre = String(numero).padStart(3, '0');
        _selAltreSigle(sigla).forEach(s => [String(numero), String(numero).padStart(2, '0'), tre].forEach(n => codici.add(`${s} ${n}`)));
        codici.add(tre);
    });
    const [vecchie, promo] = await Promise.all([_selCartePerNumeri([...classiche]), codici.size ? _selCercaCodice(sigle, [...codici]) : { carte: [] }]);
    return vecchie.concat(promo.carte);
}

// Le carte delle Collezioni Classiche dal numero stampato, che il DB non ha: "cel bs 73", "charizard cel-cc 4". Senza la sigla di
// allora, "cel-cc 4" può essere anche la quarta dell'elenco: in Bindex si scriveva così fino al 31/12/2026. Si sceglie a mano.
async function _selCercaClassiche(esito, q, scritti, serie, indice) {
    esito.sigle = scritti.length ? scritti : indice.famiglie.CC;
    const stampate = classicheStampate(q.numero, { sigle: esito.sigle, origini: serie ? _selAltreSigle(serie) : null, totale: q.totale });
    const elenco = serie || q.totale != null ? [] : scritti.filter(s => !stampate.some(c => c.sigla === s && c.numero === q.numero)).map(sigla => ({ sigla, numero: q.numero }));
    const carte = await _selCartePerNumeri([...stampate, ...elenco]), sue = q.nome ? carte.filter(c => _selComincia(c.nome, q.nome)) : carte;
    esito.carte = sue.length ? sue : carte;
    esito.trovate = esito.carte.length;
    esito.daScegliere = !sue.length || sue.some(c => _selNumeroDellaCarta(c) !== q.numero);
    return esito;
}

// "cel 73", "charizard gran festa 4": di Gran Festa e del 30° c'è anche la Collezione Classica, col numero di allora. true = il
// set non ha quel numero, sono loro quelle che cerchi; altrimenti si vedono dopo la sua.
async function _selAggiungiClassiche(esito, q, sigle) {
    const stampate = classicheStampate(q.numero, { sigle, totale: q.totale }), chiavi = new Set(stampate.map(_selChiaveCarta));
    const sua = c => chiavi.has(_selChiaveCarta(c)) && (!q.nome || _selComincia(c.nome, q.nome)), gia = esito.carte.filter(sua);
    const nuove = (await _selCartePerNumeri(stampate.filter(c => !gia.some(x => _selChiaveCarta(x) === _selChiaveCarta(c))))).filter(sua), classiche = gia.concat(nuove);
    if (!classiche.length) return false;
    const delSet = c => !sua(c) && q.codici.includes(c.siglaVista) && !c.altroNome && _selNumeroDellaCarta(c) === q.numero && (q.totale == null || c.carteBase === q.totale);
    const prime = esito.carte.filter(delSet);
    classiche.forEach(c => { c.altroNome = false; if (esito.possibili) esito.possibili.add(_selChiaveCarta(c)); });
    esito.carte = [...prime, ...classiche, ...esito.carte.filter(c => !sua(c) && !delSet(c))];
    esito.trovate += nuove.length;
    if (!prime.length) esito.sigle = sigle;
    return !prime.length;
}

// true per le carte trovate che hanno proprio la sigla, o il totale, e il numero che hai scritto: hanno loro le ristampe.
function _selProprioLei(c, q) {
    const numero = c.soloCatalogo ? parseInt(c.numeroTesto, 10) : _selNumeroDellaCarta(c), codici = q.codici.filter(x => !q.nome || !_SEL_SUFFISSI.has(x));      // "mew ex 81": EX è della carta
    return !_selFamigliaRistampa(c) && !c.altroNome && numero === q.numero && !_SEL_SIGLE_ASIA.includes(c.lingua)
        && (!codici.length || codici.includes(c.siglaVista) || (c.soloCatalogo && ricercaIndiceHaCodice(_selRic, c.g, q))) && (q.totale == null || c.carteBase == null || c.carteBase === q.totale);
}

// Mette le ristampe subito dopo la carta dell'espansione, una serie dopo l'altra dalla più recente. esito.ristampe =
// { da, quante }: con quelle non si sceglie niente da solo uscendo dal campo (_selBloccoDaSolo).
async function _selAggiungiRistampe(esito, trovate, q, indice) {
    const sue = esito.carte.filter(c => _selProprioLei(c, q)), nomi = new Set(sue.map(c => c.nome));
    let ristampe = trovate.filter(c => /\s/.test(c.codice) || nomi.has(c.nome));
    if (q.nome && !sue.length) {      // il nome lo hanno solo loro
        ristampe = esito.carte.filter(c => _selFamigliaRistampa(c) && /^\S+ \d+$/.test(c.codice || '') && _selNumeroDellaCarta(c) === q.numero);
        sue.push(...await _selCarteOriginali(ristampe, indice));
    }
    if (!ristampe.length) return;
    const posto = c => _SEL_RISTAMPE.indexOf(_selFamigliaRistampa(c)), anno = c => parseInt(c.siglaVista.replace(/\D/g, ''), 10) || 22;      // "BOO" è quella del 2022, come Gran Festa
    ristampe.sort((a, b) => posto(a) - posto(b) || anno(b) - anno(a) || a.numero - b.numero);
    // "versione trick or trade" di OBF 130 è la stessa pagina Cardmarket di BOO24 OBF 130: si vede una volta
    const pagine = new Set(ristampe.map(c => c.pagina).filter(Boolean)), prime = sue.filter(c => c.base || !pagine.has(c.pagina)), messe = new Set([...sue, ...ristampe].map(_selChiaveCarta));
    esito.carte = [...prime, ...ristampe, ...esito.carte.filter(c => !messe.has(_selChiaveCarta(c)))];
    esito.trovate = Math.max(esito.trovate, esito.carte.length);
    if (!prime.length) return;
    esito.ristampe = { da: prime.length, quante: ristampe.length };
    if (esito.possibili) ristampe.forEach(c => esito.possibili.delete(_selChiaveCarta(c)));
}

// Le carte delle espansioni da cui vengono, se si chiamano in un altro modo: "ordini del capo ghecis 172" trova solo le
// ristampe, in Bindex quella di PAL è "Ordini del Capo".
async function _selCarteOriginali(ristampe, indice) {
    const coppie = new Map();
    ristampe.forEach(c => { const [sigla, numero] = String(c.codice).split(' '), sua = numero && _selSigla(sigla, indice, 'IT'); if (sua) coppie.set(sua, { sigla: sua, numero: parseInt(numero, 10) }); });
    if (!coppie.size || typeof catalogoCartePerNumeri !== 'function') return [];
    const { data, error } = await catalogoCartePerNumeri([...coppie.values()].slice(0, 4));
    if (error) console.warn('[selettore carte] carta delle ristampe:', error.message);
    return _selRighePerPagine(data || []).map(_selCarta);
}

// "PPS4, PPS5 e WCD23": dove si trova la stessa carta.
function _selElencoRistampe({ carte, ristampe }) {
    const sigle = ristampe ? [...new Set(carte.slice(ristampe.da, ristampe.da + ristampe.quante).map(c => c.siglaVista))] : [];
    if (sigle.length > 6) sigle.splice(5, sigle.length, 'altre');
    return sigle.length > 1 ? sigle.slice(0, -1).join(', ') + ' e ' + sigle[sigle.length - 1] : sigle.join('');
}

// Una versione speciale è un Supplemento se la sua pagina sta in un'espansione "…-Additionals", una promo del set se
// sta in "Promos"; se la pagina non si conosce, tutte tranne le Prize Pack (che sono un set a parte) e le carte giganti.
function _selDaiSupplementi(c, supplemento) {
    if (c.base) return false;
    const espansione = (/\/Singles\/([^/]+)\//.exec(c.link || '') || [])[1];
    if (espansione) return supplemento === 'PR' ? espansione === 'Promos' : /-Additionals$/.test(espansione);
    return !/player-rewards|jumbo|staff|championships/.test(c.variante);
}

// Le prime carte dei set la cui sigla comincia come quello che hai scritto: dodici se la sigla è finita ("par"), tre per
// ognuno dei quattro più recenti se no ("pa"). Di quelli che Bindex non ha, o ha ancora vuoti, le dà l'indice del
// catalogo. Restano da parte: scrivendo e cancellando non si rileggono.
const _selPrime = new Map();
async function _selPrimeCarte({ codici, esatta }, linguaSet, indice, linguaRiga) {
    if (typeof catalogoPrimeCarte !== 'function') return [];
    const quante = esatta ? 12 : 3;
    // prima i set nella lingua della riga; uno che c'è solo in giapponese e in coreano ("m1l") si vede una volta sola
    const tutti = codici.map(c => ({ codice: c, sigla: _selSiglePerCodici([c], linguaSet, indice)[0] || null }));
    const suoi = tutti.filter(x => (x.sigla ? (x.sigla.split('@')[1] || 'INT') === linguaSet : _selSoloCatalogo(linguaSet, indice).some(y => y.codice === x.codice || y.codici.includes(x.codice)))), set = (suoi.length ? suoi : tutti).slice(0, esatta ? 1 : 4);
    const sigle = set.map(x => x.sigla).filter(Boolean), chiave = sigle.join() + '|' + quante;
    if (sigle.length && !_selPrime.has(chiave)) {
        const { data, error } = await catalogoPrimeCarte(sigle, quante);
        if (error) { console.warn('[selettore carte] prime carte dei set:', error.message); return []; }
        let prime = _selRighePerPagine(data || []).map(_selCarta);
        if (esatta && !prime.length) prime = (await _selChiama({ sigle, limite: quante })).carte;      // un set che non parte da 1 (XYA)
        _selPrime.set(chiave, _selConLinkPrima(prime).filter((c, i, tutte) => tutte.findIndex(x => _selChiaveCarta(x) === _selChiaveCarta(c)) === i));
    }
    const carte = _selPrime.get(chiave) || [];
    return set.flatMap(x => {
        const sue = carte.filter(c => c.sigla === x.sigla).sort((a, b) => a.numero - b.numero).slice(0, quante);
        return sue.length ? sue : _selPrimeDalCatalogo(x.codice, linguaRiga, quante);
    });
}

function _selPrimeDalCatalogo(codice, linguaRiga, quante) {
    if (_selRicStato !== 'pronto') return [];
    const chiave = codice + '|' + linguaRiga;
    if (!_selPrime.has(chiave)) {
        const lingue = ricercaIndiceLingueDelCodice(_selRic, codice), europea = lingue.includes('INT') || lingue.includes('IT');
        const lingua = europea || lingue.includes(linguaRiga) ? linguaRiga : _SEL_SIGLE_ASIA.find(l => lingue.includes(l));
        const voci = lingua ? ricercaIndiceVociDelCodice(_selRic, codice, lingua, { serie: true }) : new Map(), cifre = n => parseInt(n.replace(/\D/g, ''), 10);
        const numeri = [...voci.keys()].sort((a, b) => /^\d/.test(b) - /^\d/.test(a) || cifre(a) - cifre(b)).slice(0, 12);
        _selPrime.set(chiave, numeri.map(n => _selCartaSoloCatalogo({ ...ricercaIndiceVoce(_selRic, voci.get(n)), g: voci.get(n) }, {})));
    }
    return _selPrime.get(chiave).slice(0, quante);
}

// Di una carta che non ha la versione normale si vede prima una stampa col link, se c'è: nel Set Base la Unlimited, non quella
// inglese del 1999-2000, più rara e senza link.
function _selConLinkPrima(carte) {
    const posti = new Map(), ordinate = carte.slice();
    carte.forEach((c, i) => { if (c.sigla) posti.set(_selChiaveCarta(c), [...(posti.get(_selChiaveCarta(c)) || []), i]); });
    posti.forEach(suoi => {
        const versioni = suoi.map(i => carte[i]);
        if (!versioni[0].link && !/^(?:normale|reverse)$/.test(versioni[0].variante)) versioni.filter(c => c.link).concat(versioni.filter(c => !c.link)).forEach((c, k) => { ordinate[suoi[k]] = c; });
    });
    return ordinate;
}

// q = quello che esce da _selLeggiTesto (o dal modulo di Indovino); linguaRiga = IT, EN, JP…
async function _selEsegui(q, linguaRiga, indice, { limite = 12, conIndice = false } = {}) {
    const linguaSet = _SEL_LINGUA_SET[String(linguaRiga || '').toUpperCase()] || 'INT';
    const esito = { carte: [], trovate: 0, errore: false, fuoriCatalogo: null, poco: false, sigle: null, linguaSet, linguaRiga };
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
        if (q.famiglia === 'CC' && q.numero != null) return _selCercaClassiche(esito, q, scritti, serie, indice);
    } else if (q.codici.length) {
        sigle = _selSiglePerCodici(q.codici, linguaSet, indice);
    }
    const unaLettera = q.nome && q.nome.length < 2, haNome = !!q.nome && (!unaLettera || (conIndice && ricercaIndiceNomeIntero(_selRic, q.nome, linguaRiga)));      // "n 105": la carta N
    if (!sigle && !haNome && !(q.numero != null && (q.totale != null || q.serieStampata))) { esito.poco = true; return esito; }
    const parametri = {
        nome: q.nome || null, numero: q.numero, sigle, lingue: sigle ? null : [linguaSet], totale: q.totale,
        // con dodici carte non si vedevano: le versioni V, VMAX e speciali dei Gem Pack (fino a 15 per carta), interi set scrivendo
        // solo un nome ("applin" su una riga cinese), quella dell'espansione fra le ristampe più recenti ("iono 185")
        limite: q.codici.some(c => _SEL_RE_GEM_PACK.test(c)) || (conIndice && haNome && q.numero == null) ? 60 : conIndice && haNome ? 40 : limite, serie,
    };
    // Al DB non si chiedono le sigle che Bindex non ha ("RC5", "BW-P", "M2A": le conosce solo l'indice del catalogo), né
    // le prime due o tre lettere di un nome: lì cerca anche in mezzo alle parole ("pa" → Nosepass), l'indice solo all'inizio.
    const pronto = conIndice && _selRicStato === 'pronto';
    const corto = !sigle && pronto && haNome && (unaLettera || (q.numero == null && q.nome.replace(/\s/g, '').length <= 3 && !_selRic.specie[q.nome]));
    const soloAnteprima = q.anteprima && sigle && !q.nome;
    // "pal 185": insieme alla carta si cercano le sue ristampe. Se c'è un nome, o il totale al posto della sigla, prima serve la carta
    const conRistampe = conIndice && linguaSet === 'INT' && q.numero != null && !q.famiglia && !q.aMeta && !q.serieStampata && !q.supplemento && !q.codiceCarta;
    // nelle ristampe la sigla può essere quella di Cardmarket: "wcd11 tm 090" è di TRI
    const cerca = async (p) => {
        if (!serie) return _selChiama(p);
        const giri = await Promise.all(_selAltreSigle(serie).map(s => _selChiama({ ...p, serie: s })));
        return { carte: giri.flatMap(x => x.carte), trovate: giri.reduce((n, x) => n + x.trovate, 0), errore: giri.every(x => x.errore) };
    };
    const [giro, prime, diQuesti] = await Promise.all([
        q.soloIndice || corto || soloAnteprima || (sigle && !sigle.length) ? { carte: [], trovate: 0, errore: false }
            : q.codiceCarta ? _selCercaCodice(sigle, q.codiceCarta) : cerca(parametri),
        q.anteprima && conIndice ? _selPrimeCarte(q.anteprima, linguaSet, indice, linguaRiga) : [],
        conRistampe && !q.nome && q.codici.length ? _selCercaRistampe(q.codici.map(c => [c, q.numero]), indice) : null,
    ]);
    let primo = giro;
    // il totale non torna: nei set asiatici Bindex non ha quello stampato ("011/021"). Si riprova senza.
    if (!primo.errore && !primo.carte.length && q.totale != null && !q.soloIndice && (sigle ? sigle.length : haNome)) {
        primo = await cerca({ ...parametri, totale: null });
        esito.senzaTotale = true;
    }
    // "energia holon fl wcd06": FL è nel nome, non il set RossoFuoco e VerdeFoglia
    if (!primo.errore && !primo.carte.length && serie && q.numero == null && q.nome) primo = await _selChiama({ ...parametri, nome: q.conSigle, serie: null });
    esito.carte = primo.carte; esito.trovate = primo.trovate; esito.errore = primo.errore; esito.sigle = sigle;
    // "cbb4c 04 07/07": di quella carta resta solo la V7. Se non c'è, o se le sue versioni non sono 7, si sceglie a mano
    const stampata = q.versione ? esito.carte.filter(c => c.versione === 'V' + q.versione) : [];
    if (q.versione) esito.daScegliere = !stampata.length || !q.preciso || (!!q.versioni && !q.nome && new Set(esito.carte.map(c => c.pagina)).size !== q.versioni);
    if (stampata.length) { esito.carte = stampata; esito.trovate = stampata.length; }
    // "sole e luna 5": prima il set che si chiama proprio così, poi i Trainer Kit. "sv 56": prima Supreme Victors
    if (q.dalNome || (linguaSet === 'INT' && (q.serieStampata === 'SV' || /^sv\d*$/i.test(q.aMeta || '')))) esito.carte.sort((a, b) => sigle.indexOf(a.sigla) - sigle.indexOf(b.sigla));
    // Battle Academy: "a42" è lettera del mazzo + numero; il DB cerca il numero, qui si tiene la lettera giusta
    if (q.icona) {
        esito.carte = esito.carte.filter(c => _selChiaveCodice(c.codice) === _selChiaveCodice(q.icona));
        esito.trovate = esito.carte.length;
    }
    if (q.supplemento) {
        // "xpre004": solo le versioni speciali di quella carta. Se Bindex non ne ha si dice di quale carta si tratta
        // e resta il testo: la carta normale ha un altro prezzo, non si propone al suo posto.
        esito.supplementoDi = esito.carte.find(c => c.base) || null;
        esito.carte = esito.carte.filter(c => _selDaiSupplementi(c, q.supplemento));
        esito.trovate = esito.carte.length;
        return esito;
    }
    // "me 5": prima MEP, MEG e MEW, poi le carte che si chiamano così (le trova l'indice, qui sotto)
    const nomiInCoda = q.aMeta && !q.nome && pronto;
    if (q.alternativa && !primo.errore && !nomiInCoda && (q.alternativaSempre || !primo.carte.length)) {
        // il DB cerca anche in mezzo ai nomi: se ne chiedono il doppio e si tengono quelle che si chiamano così, in italiano o in inglese
        const conNumero = q.numero != null, secondo = await _selChiama({ nome: q.alternativa, numero: q.numero, sigle: null, lingue: [linguaSet], totale: null, limite: conNumero ? 12 : 60 });
        const gia = new Set(esito.carte.map(c => c.sigla + '|' + c.numero + '|' + c.variante));
        const nuove = secondo.carte.filter(c => !gia.has(c.sigla + '|' + c.numero + '|' + c.variante) && (!pronto || _selPuntiNuova(c, q.alternativa, linguaRiga) !== null)).slice(0, conNumero ? 6 : 60);
        esito.carte = esito.carte.concat(nuove);
        esito.trovate += nuove.length + (conNumero ? 0 : secondo.trovate - secondo.carte.length);
        esito.alternative = nuove.length;
    }
    // Ricerca a punti sui file del catalogo (fase 2B): nomi in tutte le lingue, errori tollerati.
    // Non serve quando il codice preciso ("svi 054") o la famiglia promo hanno già trovato le carte.
    // Se il DB ha trovato solo carte che si chiamano così ("mew bw98": Mewtwo), il codice si cerca anche nel catalogo e si sceglie a mano.
    const soloAlternative = !!esito.alternative && esito.alternative === esito.carte.length && !q.dalNome && q.codici.some(c => !_SEL_SUFFISSI.has(c));
    if (soloAlternative) esito.daScegliere = true;
    if (conIndice && !soloAnteprima && !stampata.length && (q.ancheCatalogo || soloAlternative || !((q.preciso || q.famiglia) && esito.carte.length))) {
        try {
            await _selAggiungiDaIndice(q, q.linguaSigla || linguaRiga, esito);
            if (nomiInCoda && q.alternativa) await _selAggiungiDaIndice({ ...q, nome: q.alternativa, codici: [], inCoda: true }, linguaRiga, esito);
        } catch (e) { console.warn('[selettore carte] ricerca a punti:', e); }
    } else if (q.famiglia && !primo.errore) {
        esito.possibili = new Set(esito.carte.map(_selChiaveCarta));      // le famiglie promo le ha tutte il DB
    }
    // "ro rattata", "gyarados 151": anche quello del set, dopo i primi trovati col nome
    if (q.setForse && !esito.errore) {
        const delSet = (await _selChiama({ nome: q.setForse.nome, sigle: _selSiglePerCodici(q.setForse.codici, linguaSet, indice), limite: 8 })).carte, sue = new Set(delSet.map(_selChiaveCarta));
        const altre = esito.carte.filter(c => !sue.has(_selChiaveCarta(c)));
        esito.carte = altre.slice(0, 6).concat(delSet, altre.slice(6));
        esito.trovate = Math.max(esito.trovate, esito.carte.length);
    }
    const delNumero = c => (c.soloCatalogo ? parseInt(_riNumero(c.numeroTesto), 10) : _selNumeroDellaCarta(c)) === q.numero;
    if ((q.altriSet || []).length && !esito.errore && !esito.carte.some(c => q.codici.includes(c.siglaVista) && delNumero(c))) {
        const degliAltri = await _selEsegui({ ...q, codici: q.altriSet, altriSet: [] }, linguaRiga, indice, { limite, conIndice });
        if (degliAltri.carte.some(c => q.altriSet.includes(c.siglaVista))) return { ...degliAltri, daScegliere: true };
    }
    if ((q.setDiRiserva || []).length && !esito.errore && esito.carte.every(c => c.altroNome)) {
        const dalSet = await _selEsegui({ ...q, nome: null, codici: q.setDiRiserva, dalNome: true, setDiRiserva: [] }, linguaRiga, indice, { limite, conIndice });
        return { ...dalSet, daScegliere: true };
    }
    // "gengar 15": il catalogo e Bindex numerano le Collezioni Classiche a modo loro, sulla carta c'è scritto 94. In fondo, e si sceglie a mano
    const altroNumero = q.numero != null && q.famiglia !== 'CC' ? esito.carte.filter(c => _selFamigliaRistampa(c) === 'CC' && _selNumeroDellaCarta(c) !== q.numero) : [];
    altroNumero.forEach(c => { c.altroNome = true; if (esito.possibili) esito.possibili.delete(_selChiaveCarta(c)); });
    if (altroNumero.length) esito.carte = esito.carte.filter(c => !altroNumero.includes(c)).concat(altroNumero);
    const feste = conIndice && q.numero != null && !q.famiglia && !q.serieStampata && !esito.errore ? indice.famiglie.CC.filter(s => q.codici.some(c => c === s || c + '-CC' === s)) : [];
    const sonoLoro = feste.length > 0 && await _selAggiungiClassiche(esito, q, feste);
    if (conRistampe && !sonoLoro && !esito.errore) {
        const dalle = () => [...new Map(esito.carte.filter(c => _selProprioLei(c, q)).map(c => [c.siglaVista, [c.siglaVista, q.numero]])).values()].slice(0, 6);
        await _selAggiungiRistampe(esito, diQuesti || await _selCercaRistampe(dalle(), indice), q, indice);
    }
    if (prime.length) {
        const gia = new Set(prime.filter(c => c.sigla).map(_selChiaveCarta));
        esito.carte = prime.concat(esito.carte.filter(c => !gia.has(_selChiaveCarta(c))));
        esito.trovate += prime.length;
        esito.anteprima = prime.length;
    }
    // la stessa pagina una volta sola: la versione "player rewards" di PGO 30 è la carta della Prize Pack
    const pagine = new Set(esito.carte.filter(c => c.base && c.pagina).map(c => c.pagina)), uniche = esito.carte.filter(c => c.base || !pagine.has(c.pagina));
    esito.trovate -= esito.carte.length - uniche.length;
    if (esito.ristampe) esito.ristampe.da = uniche.indexOf(esito.carte[esito.ristampe.da]);
    esito.carte = _selConLinkPrima(uniche);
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
            _selCollega();
            setTimeout(_selRicPronto, 0);
        } catch (e) {
            console.warn('[selettore carte] indice del catalogo non leggibile:', e);
            _selRicStato = 'assente'; _selRicRiprova = Infinity;
        }
    });
}

// Nomi, codici e collegamenti si preparano subito, uno alla volta, così la prima lettera non aspetta. La riga in cui
// stai scrivendo, cercata fin qui solo sul DB, si cerca di nuovo.
function _selRicPronto() {
    const nomiDeiSet = ['INT', ..._SEL_SIGLE_ASIA].map(l => () => { if (_selSigle) _selNomiInteri(l, _selSigle); });
    [...ricercaIndicePreparativi(_selRic), ...nomiDeiSet].forEach((f, i) => setTimeout(f, i * 60));
    const tr = document.activeElement?.closest?.('#entryTableBody tr');
    if (!tr || document.activeElement !== _selInput(tr)) return;
    if (typeof selCompletaAggiorna === 'function') selCompletaAggiorna(tr);
    if (!tr._selEsito || tr._selEsito.fila) return;
    tr._selEsito = null;
    _selAggiornaRiga(tr);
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
        for (const [k, gruppo] of [...pagine.entries()].sort((a, b) => a[0] - b[0])) {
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

// "Pawmi-V1-PAL074" → Pawmi, V1, PAL074. Il codice viene dopo la versione; se non c'è è l'ultimo pezzo, o gli ultimi due
// ("Ducklett-TK9S-24", "Pikachu-XY-P031"). "Porygon2" e "Bidoof-Lv10" sono solo nomi.
function _selLinkParti(carta) {
    const p = carta.split('-'), n = p.length, v = p.findIndex((x, i) => i > 0 && /^V\d+$/.test(x));
    const codice = x => /\d/.test(x) && /[a-z]/i.test(x) && !/^[A-Z][a-z]+\d+$/.test(x);
    const inDue = n > 2 && (/^P\d+$/.test(p[n - 1]) || (/^\d+$/.test(p[n - 1]) && (codice(p[n - 2]) || /^[A-Z]{3,}$/.test(p[n - 2]))));
    const da = v > 0 ? v + 1 : inDue ? n - 2 : n > 1 && codice(p[n - 1]) ? n - 1 : n;
    return { nome: p.slice(0, v > 0 ? v : da).join(' '), versione: v > 0 ? p[v] : '', codice: p.slice(da).join(' ') };
}

// I punti di una carta che ha trovato solo il DB (ricercaIndicePuntiNuova), dal suo nome e da quello inglese, che è nell'indirizzo
// della pagina ("Mistys-Psyduck-V1-CBB7C03"). Lì l'apostrofo di "misty's" non c'è.
function _selPuntiNuova(c, scritto, linguaRiga) {
    const pagina = (/\/Singles\/[^/]+\/([^/?#]+)/.exec(c.link || '') || [])[1], senza = nome => nome.replace(/['’`](?=s?(?:\s|$))/gi, '');
    return ricercaIndicePuntiNuova([senza(c.nome), pagina ? _selLinkParti(pagina).nome : ''], senza(scritto), linguaRiga);
}

// Le prime carte da mostrare. Le versioni di una stessa carta ("CBB2C 01" ne ha 15) valgono per una, se no riempiono l'elenco da
// sole e quelle degli altri set non si vedono.
const _SEL_CARTE_DIVERSE = 24;
function _selPrimeDiverse(carte) {
    const diverse = new Set();
    return carte.filter(c => {
        const k = c.sigla + '|' + (/\d/.test(c.codice || '') ? c.codice : c.numero);
        return diverse.has(k) || (diverse.size < _SEL_CARTE_DIVERSE && !!diverse.add(k));
    }).slice(0, 60);
}

// Una carta che c'è solo nel catalogo, con la forma di quelle di Bindex. x = ricercaIndiceVoce + g.
function _selCartaSoloCatalogo(x, q) {
    return {
        soloCatalogo: true, g: x.g, sigla: null, numero: null, variante: '',
        // "trr 28": per il catalogo è EX7, per Cardmarket (e per l'estensione) TRR
        siglaVista: q.siglaCardmarket && ricercaIndiceHaCodice(_selRic, x.g, q) ? q.siglaCardmarket : x.sigla,
        numeroTesto: (_SEL_LINGUA_RIGA[x.lingua] && /^\d+$/.test(x.numero) ? x.numero.padStart(3, '0') : x.numero).toUpperCase(),   // "M2A 003", "MC GRA"
        nome: x.nome, immagine: null, link: null, setNome: x.setNome || x.sigla, lingua: x.lingua || 'INT',
        base: false, versioni: 1, carteBase: parseInt(x.totale, 10) || null, versione: '', codice: null,
    };
}

async function _selAggiungiDaIndice(q, linguaRiga, esito) {
    _selRicPrepara();
    if (_selRicStato !== 'pronto' || typeof catalogoCartePerNumeri !== 'function') return;
    // "ex", "v", "gx"... scritti dopo il nome sono la sigla della carta, non un'espansione
    // (Bindex ha anche un set "EX"): per la ricerca a punti tornano nel nome
    const suffissi = q.codici.filter(c => _SEL_SUFFISSI.has(c));
    // "LTR-RC" e "HIF-SV" per il catalogo sono carte di LTR e di HIF
    const delCatalogo = c => (!q.serieStampata ? c : _SEL_SERIE_DI[c] ? [c, _SEL_SERIE_DI[c].di] : _selRic.setPerCodice.has(c) ? c : c.replace('-' + q.serieStampata, ''));
    const qi = { ...q, codici: q.codici.filter(c => !_SEL_SUFFISSI.has(c)).flatMap(delCatalogo) };
    if (suffissi.length) qi.nome = [q.nome, ...suffissi.map(x => x.toLowerCase())].filter(Boolean).join(' ');
    let voci = ricercaIndiceCerca(_selRic, qi, { lingua: linguaRiga });
    // se il DB ha già trovato la carta, quelle che non corrispondono (altro numero, altro nome) non servono
    // "RC8/RC32": lo stesso per le serie che Bindex non ha, altrimenti prima verrebbero carte che ha ma con un altro numero
    const corrisponde = v => v.punti > _RI_MANCA / 2;
    if (esito.carte.length || q.inCoda || (q.serieStampata && voci.some(corrisponde))) voci = voci.filter(corrisponde);
    // "m7 087": se il catalogo non ha ancora la carta, le n. 87 di altre espansioni non servono
    if (q.linguaSigla && !qi.nome) voci = voci.filter(v => ricercaIndiceHaCodice(_selRic, v.g, qi));
    // tutte le carte che corrispondono a quello che hai scritto, per il DB o per il catalogo: se è una sola non c'è da scegliere.
    // Il DB può averle cercate senza il totale: quelle di un'altra espansione non contano
    const { possibili, altroTotale } = ricercaIndicePossibili(_selRic, qi, linguaRiga);
    const delTotale = c => !esito.senzaTotale || (c.carteBase != null ? c.carteBase === q.totale : !altroTotale.has(_selChiaveCarta(c)));
    esito.possibili = new Set([...esito.carte.filter(delTotale).map(_selChiaveCarta), ...possibili]);
    if (!voci.length) return;
    const ordine = [], viste = new Map(), solo = [], soloViste = new Map(), senza = [];
    voci.forEach((v, i) => {
        if (ordine.length >= _SEL_CARTE_DIVERSE) return;
        const terne = ricercaIndiceTerne(_selRic, v.g);
        if (i < 12 && (!terne.length || _selRic.presunte?.has(v.g))) senza.push({ g: v.g, terne });
        for (const t of terne) {
            const k = t.sigla + '|' + t.numero;
            if (!Number.isInteger(t.numero)) continue;
            if (viste.has(k)) { viste.get(k).push(v.g); continue; }
            viste.set(k, [v.g]);
            ordine.push({ sigla: t.sigla, numero: t.numero, punti: v.punti });
        }
    });
    const chiave = (c) => c.sigla + '|' + c.numero;
    const soloNome = q.numero == null && !!qi.nome && !qi.codici.length && !q.famiglia && !q.inCoda;
    // se il DB si è fermato prima della fine, di una carta può mancare qualche versione (Gyarados del Set Base senza la Unlimited):
    // quelle che l'indice conosce si rileggono tutte
    const aMeta = soloNome && esito.trovate > esito.carte.length;
    const gia = new Set(aMeta ? [] : esito.carte.map(chiave));
    const mancanti = ordine.filter(o => !gia.has(chiave(o)));
    let nuove = [];
    if (mancanti.length) {
        const { data, error } = await catalogoCartePerNumeri(mancanti);
        if (error) console.warn('[selettore carte] carte del catalogo per la ricerca a punti:', error.message);
        // un collegamento che porta a un altro Pokémon è sbagliato: quella carta non si propone
        else nuove = _selRighePerPagine(data || []).map(_selCarta)
            .filter(c => !c.nome || viste.get(chiave(c)).some(g => ricercaIndiceStessaCarta(_selRic, g, c.nome)));
        if (aMeta) { const lette = new Set(nuove.map(chiave)); esito.carte = esito.carte.filter(c => !lette.has(chiave(c))); }
        // hai scritto anche un nome e questa ha solo la sigla e il numero giusti: si propone, ma non si blocca da sola
        if (qi.nome) {
            const punti = new Map(voci.map(v => [v.g, v.punti]));
            nuove.forEach(c => { c.altroNome = !viste.get(chiave(c)).some(g => punti.get(g) > _RI_MANCA / 2); });
        }
    }
    // nel catalogo ma non (ancora) in Bindex, anche se la sua espansione c'è: solo tra le più probabili, al massimo 4
    // (espansione nota e numero, così l'estensione ha un testo da cercare)
    const inBindex = new Set(esito.carte.concat(nuove).map(chiave));
    for (const { g, terne } of senza) {
        if (solo.length >= 4) break;
        if (terne.some(t => inBindex.has(chiave(t)))) continue;
        const x = ricercaIndiceVoce(_selRic, g);
        // la stessa stampa in italiano e in inglese, o registrata come "152" e "XY152"
        if (_SEL_SERIE_DI[x.sigla]) x.sigla = _SEL_SERIE_DI[x.sigla].di;         // su Cardmarket è "HIF SV49"
        const sigla = q.siglaCardmarket && ricercaIndiceHaCodice(_selRic, g, q) ? q.siglaCardmarket : x.sigla;
        const k = `${sigla}|${_riNumeroStampato(x.numero) || x.numero}`.toLowerCase(), specie = _selRic.sp[g], uguali = soloViste.get(k) || [];
        if (x.setNoto && x.numero && !x.nome.includes('(') && ricercaIndiceLinguaDellaRiga(linguaRiga, x.lingua) && !uguali.some(s => _riStessaSpecie(s, specie))) { soloViste.set(k, [...uguali, specie]); solo.push({ ...x, g }); }
    }
    const rango = new Map(ordine.map((o, i) => [chiave(o), i]));
    // Carte trovate solo dal DB (espansioni che il catalogo non ha ancora). Con un numero hanno nome e
    // numero giusti: stanno subito dopo l'ultima trovata da tutti e due, non in fondo, dove si tagliano.
    // Col solo nome stanno dove le metterebbe l'indice, e comunque prima delle carte di altre lingue. Lo stesso per quelle che
    // l'indice conosce solo col nome asiatico: "umbreon ex" su una riga giapponese, per lui, è un Umbreon qualsiasi.
    const fuoriIndice = q.numero != null ? Math.max(-1, ...esito.carte.map(c => rango.get(chiave(c)) ?? -1)) + 0.5 : 1e6;
    const r = (c) => {
        const suo = rango.get(chiave(c)), punti = soloNome && (c.lingua || 'INT') === esito.linguaSet ? _selPuntiNuova(c, qi.nome, linguaRiga) : null;
        if (punti === null || (suo != null && ordine[suo].punti >= punti)) return suo ?? fuoriIndice;
        const dopo = ordine.findIndex(o => o.punti < punti || (o.sigla.split('@')[1] || 'INT') !== esito.linguaSet);
        return dopo < 0 ? ordine.length : dopo - 0.5;
    };
    const inOrdine = carte => carte.map((c, i) => [c, i, r(c)]).sort((a, b) => a[2] - b[2] || a[1] - b[1]).map(x => x[0]);
    // se hai scritto una sigla: prima quello che ha trovato il codice, poi il resto
    const tutte = qi.codici.length || q.famiglia || q.inCoda ? esito.carte.concat(inOrdine(nuove)) : inOrdine(esito.carte.concat(nuove));
    // una carta che Bindex ha già tra le proposte non si ripete come "solo catalogo": stessa sigla e
    // stesso numero stampato (la n. 10 di BRS-TG è la TG10 di BRS)
    const mostrate = new Set(tutte.map(c => {
        const [, base, serie] = /^(.+)-(TG|GG|SV|CC)$/.exec(c.siglaVista) || [null, c.siglaVista, ''];
        return `${base}|${serie}${serie === 'CC' ? c.numero : _selNumeroDellaCarta(c)}`.toUpperCase();
    }));
    const soloCarte = solo.filter(x => !mostrate.has(`${x.sigla}|${_riNumeroStampato(x.numero)}`.toUpperCase())).map(x => _selCartaSoloCatalogo(x, qi));
    // "xyp 13" su una riga italiana: le promo XY le ha solo il catalogo, ma vengono prima delle XY-P giapponesi
    const delSet = c => (c.lingua || 'INT') === esito.linguaSet && (!esito.sigle || esito.sigle.includes(c.sigla));
    const giuste = new Set(voci.filter(v => v.punti > _RI_MANCA / 2).map(v => v.g));
    const scritte = q.lettera ? soloCarte.filter(c => c.numeroTesto.toLowerCase().endsWith(q.numero + q.lettera))
        : qi.codici.length && !tutte.some(delSet) ? soloCarte.filter(c => giuste.has(c.g) && ricercaIndiceHaCodice(_selRic, c.g, qi)) : [];
    esito.carte = scritte.concat(_selPrimeDiverse(tutte), soloCarte.filter(c => !scritte.includes(c)));
    esito.trovate = Math.max(esito.trovate, esito.carte.length);
    if (esito.carte.length) esito.errore = false;
    esito.daIndice = true;
}

// Codice preciso ("svi 054") e una sola carta di quel set con quel numero: è lei. Le versioni con
// una pagina Cardmarket loro (Poké Ball, timbri) e le carte trovate "per nome" non contano.
function _selUnicaPrecisa(esito) {
    if (esito && esito.link) return esito.carte[0] || null;
    if (!esito || !esito.q || esito.errore || esito.daScegliere || esito.q.supplemento || esito.q.incerto) return null;
    if (!esito.q.preciso) return _selUnicaPossibile(esito);
    const cercate = esito.sigle || [];
    const basi = esito.carte.filter(c => c.base && !c.altroNome && cercate.includes(c.sigla)
        && (esito.q.codiceCarta ? c.codice === esito.q.codiceCarta : _selNumeroDellaCarta(c) === esito.q.numero));
    // "obf 125/165": il totale non è quello di OBF, uno dei due è sbagliato. Decide chi scrive ("cel 4/102": è quello di allora)
    if (basi.length && esito.senzaTotale && basi[0].carteBase != null && basi[0].carteBase !== esito.q.totale && (basi[0].lingua || 'INT') === 'INT' && _selFamigliaRistampa(basi[0]) !== 'CC') return null;
    // "mew 151/165" su una riga giapponese: MEW è un set internazionale, la carta è un'altra
    if (basi.length !== 1 || (esito.linguaSet && esito.linguaSet !== 'INT' && basi[0].lingua === 'INT')) return null;
    return _selVersioneChiara(esito, basi[0]) ? basi[0] : null;
}

// La stessa carta può avere più pagine Cardmarket con prezzi diversi. Se c'è la versione normale è lei; se ci sono
// solo versioni particolari (holo e non holo del McDonald's 2021, Unlimited e Shadowless del Set Base, STAFF e non
// STAFF delle promo) sceglie chi ha la carta in mano, tranne quando le altre sono solo STAFF o giganti (23/12/2026).
function _selVersioneChiara(esito, c) {
    if (c.variante === 'normale' || c.variante === 'reverse') return true;
    const altre = esito.carte.filter(x => !x.base && _selChiaveCarta(x) === _selChiaveCarta(c));
    return !altre.length || (!/staff/.test(c.variante) && altre.every(x => /staff|jumbo/.test(x.variante)));
}

// Nome e numero ("altaria 74"), o nome e set ("zorua ba22"), che corrispondono a una carta sola (23/12/2026).
// Vale se lo dicono sia il DB sia l'indice del catalogo, che conosce anche le carte che Bindex non ha: con una
// seconda carta possibile, anche solo nel catalogo, si sceglie a mano.
function _selUnicaPossibile(esito) {
    const q = esito.q;
    if ((q.aMeta && !/^sv$/i.test(q.aMeta)) || !q.nome || q.nome.replace(/\s/g, '').length < 3 || (q.numero == null && !q.codici.length)) return null;
    if (/^energ/.test(q.nome)) return null;       // le energie base ci sono in quasi tutti i set e nei kit, spesso senza numero
    if (esito.alternative && q.codici.some(c => !_SEL_SUFFISSI.has(c))) return null;      // "la ricerca" letta come nome: non è una carta del set LA
    if (!esito.possibili || esito.possibili.size !== 1) return null;
    const basi = esito.carte.filter(c => c.base && !c.altroNome && esito.possibili.has(_selChiaveCarta(c)));
    // "ltr 10": per il DB è anche Moltres, ma nessuna carta con quel numero comincia così
    if (basi.length === 1 && !_selComincia(basi[0].nome, q.nome) && !_selNomeEsiste(q.nome.split(' '), esito.linguaRiga, q.numero)) return null;
    return basi.length === 1 && (basi[0].lingua || 'INT') === (esito.linguaSet || 'INT') && _selVersioneChiara(esito, basi[0]) ? basi[0] : null;
}

// ───────────────────────── pezzi di pagina ─────────────────────────

function _selMiniaturaHtml(immagine, larghezza) {
    const src = immagine && typeof _urlImmagineVisualizzabile === 'function' ? _urlImmagineVisualizzabile(immagine, larghezza || 160) : null;
    const vuota = '<span class="sel-mini-vuota" aria-hidden="true"><i></i><b></b><i></i></span>';
    if (!src) return `<span class="sel-mini">${vuota}</span>`;
    return `<span class="sel-mini"><img src="${src}" alt="" loading="lazy" onerror="this.parentNode.classList.add('sel-mini-rotta'); this.remove();">${vuota}</span>`;
}

function _selTesseraHtml(c, i, { scelta = false, azione = '_selScegliDaPannello', prima = i === 0 && c.base } = {}) {
    const linguaSet = c.lingua && c.lingua !== 'INT' ? ` · ${c.lingua}` : '', segno = _selSegno(c);
    return `
        <button type="button" class="sel-carta${prima ? ' sel-top' : ''}${scelta ? ' sel-scelta' : ''}" onclick="${azione}(${i})" aria-pressed="${scelta ? 'true' : 'false'}">
            ${_selMiniaturaHtml(c.immagine, 160)}
            <span class="sel-testo">
                <b>${escapeHtml(c.nome || '(senza nome)')}</b>
                <span class="sel-cod">${escapeHtml(_selCodiceVisibile(c))}</span>
                <span class="sel-set">${escapeHtml(c.setNome)}${escapeHtml(linguaSet)}</span>
                ${c.versione ? `<span class="sel-versione">versione ${escapeHtml(c.versione)}</span>` : ''}
                ${segno ? `<span class="sel-segno">${escapeHtml(segno)}</span>` : ''}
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
    if (tr.dataset.blocco || !e || aperto || !(e.carte.length || e.fila) || !_selInput(tr).value.trim()) { box.innerHTML = ''; return; }
    if (e.anteprima) {
        box.innerHTML = '<button type="button" onclick="selApriSuggerimenti(this)"><i class="fa-solid fa-layer-group"></i> manca il numero · guarda le carte</button>';
        return;
    }
    if (e.fila) {
        const n = e.fila.voci.length;
        box.innerHTML = `<button type="button" onclick="selApriSuggerimenti(this)"><i class="fa-solid fa-list-ol"></i> ${n ? `${n} cart${n === 1 ? 'a' : 'e'} di fila · compila le righe` : 'carte di fila · guarda'}</button>`;
        return;
    }
    box.innerHTML = `<button type="button" onclick="selApriSuggerimenti(this)"><i class="fa-solid fa-layer-group"></i> ${e.trovate} cart${e.trovate === 1 ? 'a possibile' : 'e possibili'} · scegli</button>`;
}

// La riga sotto quella in cui scrivi, con le proposte per completare (ui/selettore-completa.ui.js) e le carte trovate.
// Se è già aperta si tiene: rifarla a ogni lettera farebbe sfarfallare le foto.
function _selPannello(tr) {
    if (_selRigaDelPannello() === tr) return tr.nextElementSibling;
    _selChiudiPannello();
    const riga = document.createElement('tr');
    riga.className = 'ins-sugg-riga';
    riga.innerHTML = `
        <td colspan="10" class="ins-sugg-td">
            <div class="ins-sugg" onmousedown="_selUltimoTocco = Date.now()" ontouchstart="_selUltimoTocco = Date.now()">
                <div class="sel-completa" onmousedown="event.preventDefault()" onscroll="selCompletaAltre(this)"></div>
                <div class="ins-sugg-testa">${_selTestaHtml('<span>Cerco le carte…</span>')}</div>
                <div class="ins-sugg-corpo"></div>
            </div>
        </td>`;
    tr.after(riga);
    tr.classList.add('ins-con-pannello');
    _selRigheDati().forEach(_selAggiornaScelta);
    return riga;
}

function _selTestaHtml(testa, azione = '<button type="button" class="sel-aiuto" onclick="selApriIndovinoDaRiga()"><i class="fa-regular fa-circle-question"></i> Non la trovo, aiutami</button>') {
    return `
        ${testa}
        <span class="ins-sugg-azioni">
            ${azione}
            <button type="button" class="sel-chiudi" onclick="selChiudiSuggerimenti()" aria-label="Chiudi i suggerimenti"><i class="fa-solid fa-xmark"></i></button>
        </span>`;
}

// Hai scritto solo la sigla: di che set si tratta e cosa aggiungere.
function _selTestaAnteprima(esito, testo) {
    const { codici, esatta } = esito.q.anteprima, famiglia = _SEL_FAMIGLIE[esito.q.famiglia];
    if (famiglia && !esatta) return `<span><b>${escapeHtml(famiglia.lungo)}</b> · aggiungi il numero della carta o scegli la serie</span>`;
    if (!esatta && codici.length > 1) return `<span><b>${codici.length} set</b> cominciano con “${escapeHtml(testo)}” · aggiungi il numero (<b>${escapeHtml(testo)} 54</b>) o scegli il set</span>`;
    const nome = _selNomeDelSet(codici[0], _selSigle), mazzo = esito.q.famiglia === 'BA' ? 'a' : '';      // nelle Battle Academy il numero ha la lettera del mazzo
    const scritto = escapeHtml(testo), set = `<b>${escapeHtml(esito.q.siglaCardmarket || codici[0])}${nome ? ' · ' + escapeHtml(nome) : ''}</b>`;
    // le ristampe hanno il codice della carta originale ("PAL 185"): il numero da solo dice poco, e non ce ne sono di fila
    const codice = !mazzo && (esito.carte.find(c => _selFamigliaRistampa(c) && /^\S+ \d+$/.test(c.codice || '')) || {}).codice;
    if (codice) return `<span>${set} · aggiungi il codice scritto sulla carta (<b>${scritto} ${escapeHtml(codice.toLowerCase())}</b>)</span>`;
    return `<span>${set} · aggiungi il numero (<b>${scritto} ${mazzo}54</b>) o più carte di fila (<b>${scritto} ${mazzo}1-${mazzo}20</b>)</span>`;
}

// Una carta che il catalogo non ha: dove cercarla, e cosa farne (il link lo legge ui/selettore-link.ui.js).
function _selInvitoLink(testo) {
    return `<a href="https://www.cardmarket.com/it/Pokemon/Products/Search?searchMode=v2&amp;searchString=${encodeURIComponent(testo)}" target="_blank" rel="noopener noreferrer">Cercala su Cardmarket</a>, apri quella giusta e incolla qui il suo link`;
}

function _selMostraPannello(tr, esito) {
    if (!tr || !tr.isConnected || tr.dataset.blocco) return;
    const testo = esito.testo || '';
    let corpo = '';
    let testa = '';
    let azione;
    if (esito.fila) {
        if (esito.errore) { _selChiudiPannello(); return; }
        ({ testa, azione = '', corpo } = _selFilaPannelloHtml(esito));      // ui/selettore-fila.ui.js
    } else if (esito.link) {
        testa = _selLinkTesta(esito);      // ui/selettore-link.ui.js
        azione = '';
        corpo = esito.carte.length ? `<div class="sel-griglia">${_selTesseraHtml(esito.carte[0], 0)}</div>` : '';
    } else if (esito.fuoriCatalogo) {
        const f = _SEL_FAMIGLIE[esito.fuoriCatalogo];
        testa = `<span>Le carte <b>${escapeHtml(f ? f.lungo : esito.fuoriCatalogo)}</b> non sono ancora nel catalogo: salvala così e la cerca l'estensione.</span>`;
    } else if (esito.errore || esito.poco) {
        // niente da dire sulle carte: restano le proposte per completare, se ce ne sono
        if (_selRigaDelPannello() !== tr || !(tr._selProposte || []).length) { _selChiudiPannello(); return; }
    } else if (esito.q?.supplemento && !esito.carte.length) {
        const c = esito.supplementoDi;
        testa = `<span>“${escapeHtml(testo)}” è una versione speciale ${c ? `di <b>${escapeHtml(c.nome)}</b> (${escapeHtml(_selCodiceVisibile(c))}) ` : ''}che Bindex non ha ancora. ${_selInvitoLink(c ? c.siglaVista + c.numeroTesto : testo)}.</span>`;
    } else if (esito.q?.anteprima) {
        testa = _selTestaAnteprima(esito, testo);
        corpo = esito.carte.length ? `<div class="sel-griglia">${esito.carte.map((c, i) => _selTesseraHtml(c, i, { prima: false })).join('')}</div>` : '';
    } else if (!esito.carte.length) {
        testa = `<span>Nessuna carta nel catalogo per “${escapeHtml(testo)}”. ${_selInvitoLink(testo)}. Puoi anche salvarla così: la cerca l'estensione.</span>`;
    } else {
        const unica = !!_selUnicaPrecisa(esito), { da, quante } = esito.ristampe || { da: esito.carte.length, quante: 0 };
        const tessere = esito.carte.map((c, i) => _selTesseraHtml(c, i)), griglia = (l) => (l.length ? `<div class="sel-griglia">${l.join('')}</div>` : '');
        testa = `<span><b>${esito.trovate} cart${esito.trovate === 1 ? 'a' : 'e'} nel catalogo</b> per “${escapeHtml(testo)}” · ${!unica ? 'clicca quella giusta (o ↓ e Invio) per bloccarla' : quante ? 'Invio blocca la prima; se la tua ha un timbro o una firma clicca la sua' : 'Invio (o esci dal campo) e la prima si blocca da sola'}</span>`;
        const altre = griglia(tessere.slice(da + quante));
        // su PC le ristampe hanno un titolo; su telefono sono tutte in fila, così la seconda si vede accanto alla prima
        const gruppi = quante ? `<div class="sel-gruppi">${griglia(tessere.slice(0, da))}<div class="sel-ristampe"><b>Stesso codice, ma con un segno in più sulla carta:</b> hanno un altro prezzo, guarda bene la tua.</div>${griglia(tessere.slice(da, da + quante))}${altre ? `<div class="sel-ristampe"><b>Altre carte possibili</b></div>${altre}` : ''}</div>` : '';
        corpo = `${gruppi || griglia(tessere)}${esito.trovate > esito.carte.length ? `<div class="sel-altre">Ce ne sono altre ${esito.trovate - esito.carte.length}: aggiungi il numero o la sigla del set per restringere.</div>` : ''}`;
    }
    const riga = _selPannello(tr), box = riga.querySelector('.ins-sugg-corpo');
    riga.querySelector('.ins-sugg-testa').innerHTML = _selTestaHtml(testa, azione);
    if (box._html !== corpo) { box._html = corpo; box.innerHTML = corpo; }
    if (typeof selCompletaAggiorna === 'function') selCompletaAggiorna(tr, { conCarte: true });
    _selFotoSoloCatalogo(tr, esito);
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

// Le ultime ricerche (come si è letto il testo → cosa si è trovato), per non rifarle scrivendo e cancellando. Non le
// carte di fila, dove si tolgono quelle che non hai, né quelle fatte senza l'indice del catalogo.
const _selUltime = new Map();
function _selRicorda(chiave, esito) {
    if (esito.fila || esito.link || esito.errore || _selRicStato !== 'pronto') return;
    _selUltime.set(chiave, { esito, quando: Date.now() });
    if (_selUltime.size > 60) _selUltime.delete(_selUltime.keys().next().value);
}
function _selRicordata(chiave) {
    const r = _selUltime.get(chiave);
    return r && Date.now() - r.quando < 10 * 60000 ? { ...r.esito, carte: r.esito.carte.slice() } : null;
}

async function _selAggiornaRiga(tr, { mostra = true } = {}) {
    if (_selSpento || !tr || !tr.isConnected || tr.dataset.blocco) return null;
    if (typeof _tipoInserimento !== 'undefined' && _tipoInserimento === 'sealed') return null;
    const input = _selInput(tr);
    if (!input) return null;
    const testo = input.value.trim();
    if (testo.length < 2 && (!testo || typeof _selSoloNomi !== 'function' || _selSoloNomi(tr))) {
        const nomi = testo && document.activeElement === input && (tr._selProposte || []).length;      // restano i nomi che cominciano così
        tr._selEsito = null;
        if (!nomi) tr._selProposte = [];
        tr._selGiro = (tr._selGiro || 0) + 1;
        if (!nomi && _selRigaDelPannello() === tr) _selChiudiPannello();
        _selAggiornaScelta(tr);
        return null;
    }
    const lingua = _selLinguaRiga(tr);
    // la sigla scelta tra le proposte è il set anche se un Pokémon si chiama così ("MEW")
    const scelta = !!tr._selSiglaScelta && testo.toUpperCase() === tr._selSiglaScelta;
    const chiave = lingua + '|' + testo.toLowerCase() + (scelta ? '|set' : '');
    if (tr._selEsito && tr._selEsito.chiave === chiave) {
        if (mostra) _selMostraPannello(tr, tr._selEsito);
        return tr._selEsito;
    }
    const giro = (tr._selGiro = (tr._selGiro || 0) + 1);
    const indice = await _selCaricaSigle();
    // il link di Cardmarket di una carta (ui/selettore-link.ui.js), o "mez 1-19": tutte le carte della fila, una riga per
    // carta (ui/selettore-fila.ui.js)
    const pronto = (typeof _selLinkCerca === 'function' && await _selLinkCerca(testo, indice)) || (typeof _selFilaCerca === 'function' && await _selFilaCerca(testo, indice, lingua)) || null;
    const q = pronto ? pronto.q : _selLeggiTesto(testo, indice, lingua);
    if (scelta) { q.nome = null; q.codici = [tr._selSiglaScelta]; q.anteprima = { codici: q.codici, esatta: true }; }
    const lettura = lingua + JSON.stringify(q);
    const esito = pronto || _selRicordata(lettura) || await _selEsegui(q, lingua, indice, { conIndice: true });
    if (tr._selGiro !== giro || !tr.isConnected || tr.dataset.blocco) return null;   // nel frattempo hai scritto altro
    esito.chiave = chiave; esito.testo = testo; esito.q = q;
    // quella che si sceglie da sola sta per prima
    const unica = _selUnicaPrecisa(esito);
    if (unica) esito.carte = [unica, ...esito.carte.filter(c => c !== unica)];
    _selRicorda(lettura, esito);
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
    if (typeof selCompletaAggiorna === 'function') selCompletaAggiorna(tr);      // subito, senza chiamate
    tr._selTimer = setTimeout(() => { _selAggiornaRiga(tr); }, _SEL_ATTESA_MS);
}

// Chiamata quando cambia la lingua della riga: i set giapponesi/coreani/cinesi sono a parte.
function selAlCambioLingua(tr) {
    if (!tr || _selSpento || tr.dataset.blocco) return;
    clearTimeout(tr._selTimer);
    tr._selTimer = setTimeout(() => {
        if (_selRicStato === 'pronto') ricercaIndicePreparativi(_selRic, _selLinguaRiga(tr))[0]();      // i nomi di quella lingua
        _selAggiornaRiga(tr, { mostra: _selRigaDelPannello() === tr });
    }, 60);
}

function selEntraCampo(input) {
    _selRicPrepara();
    if (!_selSigle) _selCaricaSigle();
    const tr = input.closest('tr');
    if (!tr || _selSpento || tr.dataset.blocco) return;
    const aperta = _selRigaDelPannello();
    if (aperta && aperta !== tr) selChiudiSuggerimenti();
    if (tr._selEsito && input.value.trim().length >= 2) _selMostraPannello(tr, tr._selEsito);
    else if (input.value.trim().length === 1 && typeof selCompletaAggiorna === 'function') selCompletaAggiorna(tr);
}

// Uscendo dal campo: se hai scritto un codice preciso e nel catalogo c'è una sola carta, si blocca
// da sola (la vedi con la miniatura e "Non è questa" la sblocca).
function selLasciaCampo(input) {
    const tr = input.closest('tr');
    if (!tr || _selSpento) return;
    if (typeof selFantasma === 'function') selFantasma(tr);
    setTimeout(() => { _selBloccoDaSolo(tr); }, 200);
}

// true se per questo testo hai detto "Non è questa", o hai scelto di lasciarlo scritto: la riga non si blocca più da sola,
// nemmeno dopo aver ricaricato la pagina. Se poi scrivi un'altra carta riparte come le altre.
function _selRifiutata(tr) { return !!tr.dataset.selManuale && tr.dataset.selManuale === _selInput(tr)?.value.trim(); }

async function _selBloccoDaSolo(tr) {
    if (!tr.isConnected || tr.dataset.blocco || _selRifiutata(tr)) return;
    const input = _selInput(tr);
    if (!input || document.activeElement === input) return;                 // sei tornato a scrivere
    if (Date.now() - _selUltimoTocco < 600) return;                         // stai scegliendo dal pannello
    if (document.activeElement && document.activeElement.closest && document.activeElement.closest('.ins-sugg-riga, #selIndovino')) return;
    clearTimeout(tr._selTimer);
    const invio = Date.now() - (tr._selInvio || 0) < 2000;
    const esito = await _selAggiornaRiga(tr, { mostra: false });
    if (!esito || !tr.isConnected || tr.dataset.blocco || document.activeElement === input) return;
    const unica = _selUnicaPrecisa(esito);
    // con lo stesso codice ci sono anche delle ristampe: uscendo dal campo si sceglie a mano, con Invio è la prima
    if (unica && (!esito.ristampe || invio)) _selBlocca(tr, unica, { daSolo: !esito.link, daNome: !esito.q.preciso, testo: esito.testo, ristampe: _selElencoRistampe(esito) });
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
        if (!tr.isConnected || tr.dataset.blocco || _selRifiutata(tr)) return false;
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
        // con un codice preciso e delle ristampe vale la carta dell'espansione, che è quella che troverebbe l'estensione
        if (!unica || !unica.link || (esito.ristampe && !esito.q.preciso)) return;
        try {
            _selBlocca(tr, unica, { daSolo: !esito.link, daNome: !esito.q.preciso, testo: esito.testo, ristampe: _selElencoRistampe(esito) });
        } catch (e) {
            console.warn('[selettore carte] collegamento al salvataggio:', e);
        }
        if (tr.dataset.blocco && !esito.link) collegate++;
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
            <div class="ins-blocco-nome"><i class="fa-solid fa-lock"></i><b>${escapeHtml(b.nome || '(senza nome)')}</b>${b.daSolo ? `<span class="ins-blocco-pill">trovata dal ${b.daNome ? 'nome' : 'codice'}</span>` : ''}</div>
            <div class="ins-blocco-cod"><span>${escapeHtml(b.codice)}</span><em>${escapeHtml(b.setNome || '')}${b.versione ? ' · versione ' + escapeHtml(b.versione) : ''}</em></div>
            ${b.daSolo ? `<div class="ins-blocco-nota">hai scritto “${escapeHtml(b.testo || '')}” · ${b.ristampe ? `lo stesso codice c'è anche in ${escapeHtml(b.ristampe)}: se ha un timbro o una firma non è questa` : 'unica carta possibile, controlla la miniatura'}</div>` : ''}
            ${b.daLink ? '<div class="ins-blocco-nota">dal link che hai incollato</div>' : b.soloCatalogo ? '<div class="ins-blocco-nota">non ancora in Bindex: l\'estensione la apre col link del catalogo</div>' : b.link ? '' : '<div class="ins-blocco-nota">senza link nel catalogo: la cerca l\'estensione dal codice</div>'}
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

// Una carta di un set giapponese/coreano/cinese porta la lingua della riga, se non l'hai scelta tu.
function _selLinguaDellaCarta(tr, c) {
    const sel = tr.querySelector('td:nth-child(2) select');
    const linguaCarta = _SEL_LINGUA_RIGA[c.lingua];
    if (sel && linguaCarta && sel.value !== linguaCarta && !sel.dataset.manuale) sel.value = linguaCarta;
}

// Quello che la riga ricorda della carta scelta (va anche nella bozza).
function _selDatiBlocco(c, { daSolo = false, daNome = false, testo = '', ristampe = '' } = {}) {
    return {
        sigla: c.sigla, numero: c.numero, variante: c.variante, nome: c.nome, immagine: c.immagine, link: c.link,
        setNome: c.setNome, codice: _selCodiceVisibile(c), versione: c.versione || '', lingua: c.lingua,
        testoCoda: _selTestoCoda(c), testo, daSolo: !!daSolo, ...(daNome ? { daNome: true } : {}), ...(ristampe ? { ristampe } : {}),
        soloCatalogo: !!c.soloCatalogo, ...(c.daLink ? { daLink: true } : {}),
    };
}

function _selBlocca(tr, c, { daSolo = false, daNome = false, testo = '', ristampe = '' } = {}) {
    const input = _selInput(tr);
    if (!tr || !input) return;
    const b = _selDatiBlocco(c, { daSolo, daNome, testo: testo || input.value.trim(), ristampe });
    if (_selRigaDelPannello() === tr) _selChiudiPannello();
    selMostraBlocco(tr, b);
    _selLinguaDellaCarta(tr, c);
    // i filtri del link ("?isReverseHolo=Y") sono le spunte della riga, come nell'import CSV
    if (c.reverse) tr.querySelector('td:nth-child(4) input').checked = true;
    if (c.primaEdizione) tr.querySelector('td:nth-child(5) input').checked = true;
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
    tr.classList.remove('ins-bloccata', 'ins-bloccata-sola');
    tr.querySelector('.ins-blocco')?.remove();
    input.value = (b && b.testo) || input.value;
    if (!b?.daLink) tr.dataset.selManuale = input.value.trim();      // un link porta sempre alla sua carta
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
    const trovato = ricercaDettagliLink(await _selDettagliSolo(c));
    if (!tr.isConnected) return;
    if (trovato) {
        _selBlocca(tr, { ...c, sigla: c.siglaVista || 'catalogo', link: trovato.link, immagine: trovato.foto || null }, { testo });
    } else {
        // nessun link nel catalogo: niente blocco, in coda va il testo giusto e la cerca l'estensione
        const input = _selInput(tr);
        if (input) input.value = _selTestoCoda(c);
        _selLinguaDellaCarta(tr, c);
        tr.dataset.selManuale = _selTestoCoda(c);
        tr._selEsito = null;
        _selChiudiPannello();
        if (typeof handleEntryInput === 'function') handleEntryInput(tr.querySelector('.qty-input') || input);
        selRiepilogo();
    }
    // avanti con la riga dopo, come con Invio
    const dopo = _selRigheDati()[_selRigheDati().indexOf(tr) + 1];
    _selInput(dopo)?.focus();
}

// Le voci dei dettagli del catalogo per una carta che Bindex non ha (link e foto), [] se non ci sono.
async function _selDettagliSolo(c) {
    if (!_selRic || c.g == null || typeof ricercaFileDettagli !== 'function') return [];
    try {
        const { set, ids } = ricercaIndiceCarteDellaVoce(_selRic, c.g);
        const dettagli = await ricercaFileDettagli(set);
        return dettagli ? ids.flatMap(id => dettagli[String(id)] || []) : [];
    } catch (e) {
        console.warn('[selettore carte] dettagli della carta dal catalogo:', e);
        return [];
    }
}

// Le carte che Bindex non ha si riconoscono dalla foto (il nome può essere in giapponese): sta nei dettagli della loro
// espansione, che si scaricano solo adesso. Quando arriva si aggiorna la tessera già disegnata.
async function _selFotoSoloCatalogo(tr, esito) {
    const carte = esito.fila ? esito.fila.voci.map(v => v.carta) : esito.carte;
    const senzaFoto = carte.filter(c => c && c.soloCatalogo && !c.immagine);
    if (!senzaFoto.length) return;
    await Promise.all(senzaFoto.map(async c => { c.immagine = ricercaDettagliFoto(await _selDettagliSolo(c)); }));
    if (tr._selEsito !== esito || _selRigaDelPannello() !== tr) return;
    const tessere = tr.nextElementSibling.querySelectorAll('.sel-griglia .sel-carta');
    senzaFoto.forEach(c => {
        const mini = c.immagine && tessere[carte.indexOf(c)]?.querySelector('.sel-mini');
        if (mini) mini.outerHTML = _selMiniaturaHtml(c.immagine, 160);
    });
}

// Tastiera sui suggerimenti (30/11/2026): dal campo nome, ↑/↓ scorrono le tessere del pannello aperto
// sotto la riga e Invio sceglie quella evidenziata, come un click. Vale per le carte e per il sealed
// (ui/selettore-sealed.ui.js usa le stesse tessere .sel-carta). Senza tessera evidenziata Invio fa
// quello di sempre. Restituisce true se il tasto è stato usato qui.
function selTastoNelCampo(e, input) {
    if (!e || e.ctrlKey || e.metaKey || e.altKey) return false;
    if (e.key === 'ArrowRight' && !e.shiftKey && typeof selCompletaDaTastiera === 'function' && selCompletaDaTastiera(input)) { e.preventDefault(); return true; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Enter') return false;
    const tr = input ? input.closest('tr') : null;
    const pannello = tr && tr.nextElementSibling && tr.nextElementSibling.classList.contains('ins-sugg-riga') ? tr.nextElementSibling : null;
    const tessere = pannello ? [...pannello.querySelectorAll('.sel-griglia .sel-carta')] : [];
    const attuale = tessere.findIndex(b => b.classList.contains('sel-evid'));
    if (e.key === 'Enter') {
        if (attuale >= 0) {
            e.preventDefault();
            tessere[attuale].click();
            // nelle carte di fila Invio toglie o rimette quella evidenziata; il prossimo Invio compila le righe
            if (tessere[attuale].closest('.sel-fila')) tessere[attuale].classList.remove('sel-evid');
            return true;
        }
        if (typeof selCompletaDaTastiera === 'function' && !tr?.closest('#entryTableBodySealed') && selCompletaDaTastiera(input, true)) { e.preventDefault(); return true; }
        if (tr) tr._selInvio = Date.now();
        if (typeof selFilaDaTastiera !== 'function' || tr?.closest('#entryTableBodySealed') || !selFilaDaTastiera(tr)) return false;
        e.preventDefault();
        return true;
    }
    if (!tessere.length) return false;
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
    const diFila = righe.reduce((t, tr) => t + (!tr.dataset.blocco && tr._selEsito && tr._selEsito.fila ? tr._selEsito.fila.voci.filter(v => !v.tolta).length : 0), 0);
    if (diFila) pezzi.push(`<b>${diFila}</b> di fila da compilare`);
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
    const q = _selLeggiTesto(opz.testo || '', indice, opz.lingua || 'IT');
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
        case 'CC':  return '';      // Bindex le ha tutte, e "charizard bs 4" sarebbe quello di allora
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
            tr.dataset.selManuale = testo.trim();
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
    const testo = _selSigle ? _selTestoChiaro(opz.testo, _selSigle, opz.lingua || 'IT').testo.trim() : opz.testo || '';
    const parametri = new URLSearchParams({ testo, lingua: opz.lingua || '' });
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

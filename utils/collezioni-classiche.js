// Le Collezioni Classiche di Gran Festa (CEL-CC, 2021) e del 30° Anniversario (30C-CC, 2026): carte di una volta ristampate
// lasciando la sigla e il numero di allora. Sulla carta c'è scritto "73/102" e Cardmarket la chiama "CEL BS 73"; in Bindex
// (set_carte) sono numerate di fila. Fino al 31/12/2026 in coda andava "CEL-CC 004": l'estensione apriva la pagina giusta, ci
// leggeva 73 e la scartava. Chi scriveva quello che legge sulla carta trovava solo quella di allora, che ha un altro prezzo.
//
// Qui c'è il codice stampato, nell'ordine di Bindex: la quarta di CEL-CC è la n. 4. Le sigle sono quelle di Cardmarket (TR è
// il nostro RO, NG N1…: _SEL_SIGLE_CARDMARKET in ui/selettore-carte.ui.js). Ognuna controllata con la carta di allora, che in
// Bindex ha lo stesso nome e lo stesso numero.
const COLLEZIONI_CLASSICHE = {
    'CEL-CC': ['BS 2/102', 'BS 4/102', 'BS 15/102', 'BS 73/102', 'TR 8/82', 'TR 15/82', 'GC 15/132', 'WP 24', 'NG 20/111', 'NR 66/64', 'MA 9/95', 'TRR 86/109', 'LM 88/92',
        'DF 93/101', 'POP5 17/17', 'GE 15/106', 'RR 109/111', 'SV 145/147', 'HS 107/123', 'BLW 113/114', 'BLW 114/114', 'NXD 54/99', 'XY 97/146', 'ROS 76/108', 'GRI 60/145'],
    '30C-CC': ['BS 4/102', 'RS 5/109', 'DS 11/113', 'PLB 11/101', 'GH 18/132', 'TRR 19/109', 'NG 25/111', 'TEU 33/181', 'BKP 41/122', 'LA 43/146', 'PL 47/127', 'VIV 50/185',
        'CIN 57/111', 'BS 58/102', 'GC 69/132', 'DRX 85/124', 'SUM 89/149', 'TM 94/102', 'TM 99/102', 'TM 100/102', 'NVI 101/101', 'GE 106/106', 'PRC 106/160', 'NDE 106/105',
        'UF 108/115', 'FST 114/264', 'BRS 123/172', 'SSH 138/202', 'AQ 149/147', 'PAL 203/193'],
};
// Il catalogo ha quelle del 30° anche nell'ordine in cui sono uscite la prima volta: la sua "30C CC11", Metagross, è la nostra n. 3.
const _CLASSICHE_30_PER_USCITA = [14, 1, 5, 15, 7, 24, 29, 2, 6, 25, 3, 22, 10, 11, 18, 19, 20, 21, 16, 4, 23, 9, 17, 13, 8, 28, 12, 26, 27, 30];

// { sigla: 'CEL-CC', numero: 4, codice: 'BS 73', origine: 'BS', stampato: 73, totale: 102 }
const _CLASSICHE = Object.entries(COLLEZIONI_CLASSICHE).flatMap(([sigla, codici]) => codici.map((scritto, i) => {
    const [, origine, stampato, totale] = /^(\S+) (\d+)(?:\/(\d+))?$/.exec(scritto);
    return { sigla, numero: i + 1, codice: `${origine} ${stampato}`, origine, stampato: Number(stampato), totale: totale ? Number(totale) : null };
}));

// Il codice stampato di una carta di Bindex: ('CEL-CC', 4) → "BS 73"; null se non è di una Collezione Classica.
function classicaCodice(sigla, numero) {
    const c = _CLASSICHE.find(x => x.sigla === sigla && x.numero === numero);
    return c ? c.codice : null;
}

// Le carte con quel numero stampato. sigle = di quale collezione, origini = le sigle possibili dell'espansione di allora,
// totale = il secondo numero ("73/102"): quello che non si sa resta null e non conta.
function classicheStampate(stampato, { sigle = null, origini = null, totale = null } = {}) {
    return _CLASSICHE.filter(c => c.stampato === stampato && (!sigle || sigle.includes(c.sigla)) && (!origini || origini.includes(c.origine))
        && (totale == null || c.totale == null || c.totale === totale));
}

// Una voce del catalogo (utils/ricerca-indice.js) che è una di queste carte ma non lo dice: "CEL" 73/102, collegata a quella
// di allora o a niente, e "30C" CC11. nome = "_____'s Pikachu", l'unica senza totale. null se non lo è.
function classicaDelCatalogo(set, numero, totale, nome) {
    const base = /^(CEL|30C)$/.exec(String(set).toUpperCase()), uscita = /^cc(\d+)$/.exec(numero);
    if (!base) return null;
    if (uscita) return base[1] === '30C' && _CLASSICHE_30_PER_USCITA[uscita[1] - 1] ? { sigla: '30C-CC', numero: _CLASSICHE_30_PER_USCITA[uscita[1] - 1] } : null;
    const trovate = /^\d+$/.test(numero) ? _CLASSICHE.filter(c => c.sigla === base[1] + '-CC' && c.stampato === Number(numero) && (totale ? c.totale === Number(totale) : c.totale == null && /^_/.test(nome))) : [];
    return trovate.length === 1 ? { sigla: trovate[0].sigla, numero: trovate[0].numero } : null;
}

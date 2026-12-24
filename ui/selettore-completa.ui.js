// Completamento (23/12/2026): mentre scrivi in Inserimento compaiono subito, sotto la riga, i set la cui sigla o il cui
// nome comincia così ("pa" → PAF, PAR, PAL; "evoluzioni pr" → PRE) e i nomi di carta ("pica" → Pikachu). Un tocco, o la
// freccia → in fondo al testo, li scrive nel campo. Usa quello che il sito ha già in memoria, le sigle di set_espansioni
// e l'indice del catalogo: nessuna chiamata al DB. Le carte le cerca ui/selettore-carte.ui.js, caricato prima di questo.

const _SEL_COMPLETA_MAX = 8;

// Le proposte per il testo di una riga: [{ sigla, nome, testo }], testo = quello che si scrive nel campo. sigla manca
// per i nomi di carta. "conCarte" calcola anche in quali set c'è la carta scritta: è più lento, si fa con la ricerca.
function _selCompletaProposte(testo, lingua, indice, { conCarte = false } = {}) {
    const scritto = String(testo || '').trimStart(), parole = scritto.split(/\s+/).filter(Boolean), n = parole.length;
    if (!indice) return [];
    // "pa 1-20", "pa1-pa20": manca solo il set
    const fila = _selFilaTesti(scritto);
    if (fila) {
        const q = _selLeggiTesto(fila[0], indice, lingua), staccati = /\s\d/.test(fila[0]);
        const pezzo = (staccati ? /^.*?[a-z]\S*\s+(\d.*)$/i : /^([a-z]{2,4})\d/i).exec(scritto);      // i numeri, o le lettere del set
        if (!pezzo || q.nome || !(q.aMeta || q.dalNome) || q.codici.length < 2) return [];
        const con = codice => (staccati ? `${codice} ${pezzo[1]}` : scritto.replace(new RegExp('\\b' + pezzo[1] + '(?=\\d)', 'gi'), codice));
        return q.codici.slice(0, _SEL_COMPLETA_MAX).map(codice => ({ sigla: codice, nome: _selNomeDelSet(codice, indice), testo: con(codice) }));
    }
    if (parole.join('').length < 2 || n > 10) return [];
    const set = (davanti, trovati) => trovati.map(x => ({ sigla: x.codice, nome: x.nome, testo: [...davanti, x.codice].join(' ') + ' ' }));
    // con un numero si cerca già la carta, se non è nel nome di un set: "pop serie 5", "battle academy 2024", "151"
    let perNome = _selSetDalNome(parole, indice, lingua);
    if (parole.some(p => /^[#(]?\d{1,4}(?:[/-].*)?$/.test(p))) return set([], perNome.slice(0, _SEL_COMPLETA_MAX));
    const ric = _selRicStato === 'pronto' ? _selRic : null, finita = /\s$/.test(scritto), prima = parole[0].toUpperCase();
    const linguaSet = _SEL_LINGUA_SET[String(lingua || '').toUpperCase()] || 'INT';
    const inizianoCosi = (P, minimo) => {
        // col trattino sono le promo asiatiche: "xy-p" non è XYP
        for (const l of linguaSet !== 'INT' ? [linguaSet] : /-P?$/.test(P) ? [..._SEL_SIGLE_ASIA, 'INT'] : ['INT', ..._SEL_SIGLE_ASIA]) {
            const trovati = _selSetCheIniziano(P, l, indice, minimo);
            if (trovati.length) return trovati;
        }
        return [];
    };
    const intero = ricercaIndiceNomeIntero(ric, scritto, lingua);
    const sigle = [], dalNome = [], ultimi = [];
    const sigla = n === 1 ? _selSigla(prima, indice, linguaSet === 'INT' ? 'IT' : linguaSet) : null, esatta = x => x.codice === (sigla || prima) && (!!x.sigla || !indice.codici.has(x.codice));
    const cominciano = n === 1 ? inizianoCosi(prima) : [];
    // "par " è già il set; "mew " può essere anche il Pokémon
    sigle.push(...set([], cominciano.filter(x => !(finita && sigla) || (intero && esatta(x))).sort((a, b) => esatta(b) - esatta(a))));
    // "pps", "wcd", "mcd": tutte le serie, basta la sigla
    const serie = sigle.length > 5 && Object.entries(indice.famiglie).some(([f, sue]) => !/^(?:TK|MFB)$/.test(f) && cominciano.every(x => sue.includes(x.codice)));
    if (serie) sigle.forEach(x => { x.nome = ''; });
    // dopo un nome intero ("pikachu pa") manca il set: si completano solo i nomi che cominciano proprio così
    const dopoIlNome = parole.some((_, k) => k > 0 && ricercaIndiceNomeIntero(ric, parole.slice(0, k).join(' '), lingua)), cerca = !dopoIlNome && !sigle.length;
    let trovati = ricercaIndiceNomi(ric, scritto, lingua, _SEL_COMPLETA_MAX, { orecchio: false });
    // un set giapponese su una riga italiana ("terastal f"), se niente comincia proprio così
    if (cerca && !perNome.length && !trovati.length) perNome = _selSetDalNome(parole, indice, lingua, { asia: true });
    // a orecchio solo se non può essere un set: "svi" non è Suicune, "base set" non è Bastiodon
    if (cerca && !perNome.some(x => x.inizio)) trovati = ricercaIndiceNomi(ric, scritto, lingua, _SEL_COMPLETA_MAX);
    // "osidiana" suona come un set: prima dei nomi che ci assomigliano soltanto
    if (cerca && !perNome.length && !trovati.some(x => x.certo)) { perNome = _selSetDalNome(parole, indice, lingua, { orecchio: true }); if (perNome.length) trovati = []; }
    const nomi = trovati.map(({ nome }) => ({ nome, testo: nome + ' ' }));
    // se ci sono carte che si chiamano così, solo i set il cui nome comincia così: "pika" non è Detective Pikachu
    if (!(finita && sigla)) dalNome.push(...set([], perNome.filter(x => (intero ? x.intero : x.inizio || !nomi.length))));
    // dopo il nome della carta, solo i set in cui c'è: "charizard ob" è OBF e non OP
    const conLaCarta = (carta) => ricercaIndiceSetDelNome(ric, carta.join(' '), lingua, { subito: !conCarte });
    for (let k = n - 1; k >= 1 && !finita; k--) {
        const carta = parole.slice(0, k), resto = parole.slice(k), dove = _selNomeEsiste(carta, lingua) ? conLaCarta(carta) : null;
        if (!dove) continue;
        const suoi = l => set(carta, l.filter(x => dove.has(x.sigla) || (x.codici || [x.codice]).some(c => dove.has(c))));
        // una lettera sola può essere la sigla o il resto del nome ("charizard e"): se ci sono nomi, bastano quelli
        if (resto.length === 1 && (resto[0].length > 1 || nomi.length < 2)) sigle.push(...suoi(inizianoCosi(resto[0].toUpperCase(), 1)));
        dalNome.push(...suoi(_selSetDalNome(resto, indice, lingua)));
    }
    // "charizard": gli ultimi set in cui c'è
    const dove = intero ? conLaCarta(parole) : null;
    if (dove) {
        const promo = new Set(Object.values(indice.famiglie).flat()), trovati = [];
        indice.codici.forEach((voci, codice) => {
            const v = !promo.has(codice) && voci.find(x => x.lingua === linguaSet && dove.has(x.sigla));
            if (v) trovati.push({ codice, sigla: v.sigla, nome: v.nome, uscita: v.uscita });
        });
        ultimi.push(...set(parole, _selPiuRecenti(trovati).slice(0, 5)));
    }
    // due o tre lettere sono più spesso una sigla; se sono di più, prima i nomi
    const corto = n === 1 && prima.length <= 3, massimo = serie ? sigle.length : _SEL_COMPLETA_MAX, quanti = serie ? massimo : nomi.length ? 5 : _SEL_COMPLETA_MAX;
    const lista = corto ? [...sigle.slice(0, quanti), ...nomi, ...dalNome, ...ultimi] : [...nomi.slice(0, 5), ...sigle.slice(0, quanti), ...dalNome, ...ultimi, ...nomi.slice(5)];
    const viste = new Set(), chi = x => x.sigla || ' ' + x.nome;
    return (serie ? sigle : lista).filter(x => !viste.has(chi(x)) && viste.add(chi(x))).slice(0, massimo);
}

function _selCompletaHtml(proposte) {
    return proposte.map((x, i) => `<button type="button" class="sel-prop" onclick="selCompletaScegli(${i})">${x.sigla ? `<b>${escapeHtml(x.sigla)}</b>${x.nome ? `<span>${escapeHtml(x.nome)}</span>` : ''}` : escapeHtml(x.nome)}${i ? '' : '<kbd class="ins-solo-pc" title="Freccia a destra per scriverla" aria-hidden="true">→</kbd>'}</button>`).join('');
}

// A ogni lettera: aggiorna le proposte della riga, aprendo il pannello se ce n'è qualcuna. I set in cui c'è la carta si
// guardano un attimo dopo, quando la lettera è già sullo schermo.
let _selCompletaTimer = null;
function selCompletaAggiorna(tr, { conCarte = false } = {}) {
    const input = _selInput(tr);
    clearTimeout(_selCompletaTimer);
    if (!input || tr.dataset.blocco || (document.activeElement !== input && _selRigaDelPannello() !== tr)) return;
    if (!conCarte) _selCompletaTimer = setTimeout(() => selCompletaAggiorna(tr, { conCarte: true }), 40);
    const scelta = tr._selSiglaScelta && input.value.trim().toUpperCase() === tr._selSiglaScelta;      // manca solo il numero
    const proposte = tr._selProposte = scelta ? [] : _selCompletaProposte(input.value, _selLinguaRiga(tr), _selSigle, { conCarte });
    const aperto = _selRigaDelPannello() === tr;
    if (!aperto && !proposte.length) return;
    const box = _selPannello(tr).querySelector('.sel-completa'), html = _selCompletaHtml(proposte);
    if (box._html !== html) { box._html = html; box.innerHTML = html; box.scrollLeft = 0; }
}

function selCompletaScegli(i) {
    const tr = _selRigaDelPannello(), scelta = tr && tr._selProposte ? tr._selProposte[i] : null, input = _selInput(tr);
    if (!scelta || !input || tr.dataset.blocco) return;
    // "MEW" scelto tra i set è il set, non il Pokémon
    tr._selSiglaScelta = scelta.sigla === scelta.testo.trim() ? scelta.sigla : null;
    input.value = scelta.testo;
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
    handleEntryInput(input);                 // bozza e riga vuota in fondo, come se l'avessi scritto
    clearTimeout(tr._selTimer);
    _selAggiornaRiga(tr);
}

// → col cursore in fondo al testo: scrive la prima proposta. true se l'ha fatto.
function selCompletaDaTastiera(input) {
    const tr = input.closest('tr');
    if (!tr || _selRigaDelPannello() !== tr || !(tr._selProposte || []).length) return false;
    if (input.selectionStart !== input.value.length || input.selectionEnd !== input.value.length) return false;
    selCompletaScegli(0);
    return true;
}

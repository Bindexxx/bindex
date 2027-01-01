// Completamento (23/12/2026): mentre scrivi in Inserimento compaiono subito, sotto la riga, i set la cui sigla o il cui
// nome comincia così ("pa" → PAF, PAR, PAL; "evoluzioni pr" → PRE) e i nomi di carta ("pica" → Pikachu). Un tocco, o la
// freccia → in fondo al testo, li scrive nel campo. Usa quello che il sito ha già in memoria, le sigle di set_espansioni
// e l'indice del catalogo: nessuna chiamata al DB. Le carte le cerca ui/selettore-carte.ui.js, caricato prima di questo.
// Dal 24/12/2026 i nomi partono dalla prima lettera e ci sono tutti ("p": i Pokémon con la P e poi le altre carte), e il
// primo si completa in grigio dentro il campo ("pik" + "achu") senza cambiare quello che hai scritto.

const _SEL_COMPLETA_MAX = 8;       // le sigle, e i nomi che ci assomigliano soltanto: quelli che cominciano così ci sono tutti
const _SEL_COMPLETA_GIRO = 60;     // quante proposte si disegnano per volta: le altre scorrendo l'elenco

// Le proposte per il testo di una riga: [{ sigla, nome, testo }], testo = quello che si scrive nel campo. sigla manca
// per i nomi di carta, che hanno "pokemon". "conCarte" calcola anche in quali set c'è la carta scritta: è più lento, si
// fa con la ricerca.
function _selCompletaProposte(testo, lingua, indice, { conCarte = false } = {}) {
    const scritto = String(testo || '').trimStart(), parole = scritto.split(/\s+/).filter(Boolean), n = parole.length;
    if (!indice || (typeof selLinkLeggi === 'function' && selLinkLeggi(scritto))) return [];      // un link incollato (ui/selettore-link.ui.js)
    const daScrivere = codice => (codice === 'SV' ? 'Supreme Victors' : codice);      // "SV" può essere anche l'inizio di SVI e SVP
    // "pa 1-20", "pa1-pa20": manca solo il set
    const fila = _selFilaTesti(scritto);
    if (fila) {
        const q = _selLeggiTesto(fila[0], indice, lingua), staccati = /\s\d/.test(fila[0]);
        const pezzo = (staccati ? /^.*?[a-z]\S*\s+(\d.*)$/i : /^([a-z]{2,4})\d/i).exec(scritto);      // i numeri, o le lettere del set
        if (!pezzo || q.nome || !(q.aMeta || q.dalNome) || q.codici.length < 2) return [];
        const con = codice => (staccati || codice === 'SV' ? `${daScrivere(codice)} ${staccati ? pezzo[1] : scritto.replace(/[a-z]+(?=\d)/gi, '')}` : scritto.replace(new RegExp('\\b' + pezzo[1] + '(?=\\d)', 'gi'), codice));
        return q.codici.slice(0, _SEL_COMPLETA_MAX).map(codice => ({ sigla: codice, nome: _selNomeDelSet(codice, indice), testo: con(codice) }));
    }
    if (!n || n > 10) return [];
    const set = (davanti, trovati) => trovati.map(x => ({ sigla: x.codice, nome: x.nome, testo: [...davanti, daScrivere(x.codice)].join(' ') + ' ' }));
    let perNome = _selSetDalNome(parole, indice, lingua);
    const ric = _selRicStato === 'pronto' ? _selRic : null, finita = /\s$/.test(scritto), prima = parole[0].toUpperCase();
    const inNomi = l => l.map(({ nome, vero, pokemon }) => ({ nome, testo: nome + ' ', vero, pokemon }));
    if (parole.join('').length < 2) return inNomi(ricercaIndiceNomi(ric, scritto, lingua, Infinity));      // una sigla ha almeno due lettere
    // con un numero si cerca già la carta, se non è nel nome di un set ("pop serie 5", "battle academy 2024", "151") o di una carta ("pokégear 3")
    // "gri 121a", "SV49/SV94" sono numeri anche loro: altrimenti si proponevano nomi che suonano come "sv"
    if (parole.some(p => /^[#(]?\d{1,4}[ab]?(?:[/-].*)?$|^[a-z]{1,4}\d{1,3}\//i.test(p))) return [...set([], perNome.slice(0, _SEL_COMPLETA_MAX)), ...inNomi(ricercaIndiceNomi(ric, scritto, lingua, _SEL_COMPLETA_MAX, { orecchio: false }).filter(x => x.vero))];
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
    let trovati = ricercaIndiceNomi(ric, scritto, lingua, Infinity, { orecchio: false });
    // un set giapponese su una riga italiana ("terastal f"), se niente comincia proprio così
    if (cerca && !perNome.length && !trovati.length) perNome = _selSetDalNome(parole, indice, lingua, { asia: true });
    // a orecchio solo se non può essere un set: "svi" non è Suicune, "base set" non è Bastiodon
    if (cerca && !perNome.some(x => x.inizio)) trovati = ricercaIndiceNomi(ric, scritto, lingua, Infinity);
    // "osidiana" suona come un set: prima dei nomi che ci assomigliano soltanto
    if (cerca && !perNome.length && !trovati.some(x => x.certo)) { perNome = _selSetDalNome(parole, indice, lingua, { orecchio: true }); if (perNome.length) trovati = []; }
    const tuttiINomi = inNomi(trovati), nomi = tuttiINomi.slice(0, _SEL_COMPLETA_MAX);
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
    const senzaDoppi = l => { const viste = new Set(), chi = x => x.sigla || ' ' + x.nome; return l.filter(x => !viste.has(chi(x)) && viste.add(chi(x))); };
    // prima le più probabili, poi tutti gli altri nomi che cominciano così
    return senzaDoppi([...senzaDoppi(serie ? sigle : lista).slice(0, massimo), ...tuttiINomi.filter(x => x.vero)]);
}

function _selCompletaHtml(proposte, da = 0) {
    return proposte.slice(da, da + _SEL_COMPLETA_GIRO).map((x, k) => `<button type="button" class="sel-prop" onclick="selCompletaScegli(${da + k})">${x.sigla ? `<b>${escapeHtml(x.sigla)}</b>${x.nome ? `<span>${escapeHtml(x.nome)}</span>` : ''}` : escapeHtml(x.nome)}${da + k ? '' : '<kbd class="ins-solo-pc" title="Freccia a destra per scriverla" aria-hidden="true">→</kbd>'}</button>`).join('');
}

// Se l'elenco non è pieno, o ci si avvicina alla fine scorrendolo, se ne disegnano altre.
function selCompletaAltre(box) {
    const proposte = _selRigaDelPannello()?._selProposte || [];
    const manca = () => Math.max(box.scrollHeight - box.scrollTop - box.clientHeight, box.scrollWidth - box.scrollLeft - box.clientWidth);
    while (box.children.length < proposte.length && manca() < 300) box.insertAdjacentHTML('beforeend', _selCompletaHtml(proposte, box.children.length));
}

// Con una lettera sola non si cercano le carte: si dice quanti nomi ci sono.
function _selTestaNomi(proposte, lettera) {
    const n = proposte.filter(x => x.pokemon).length, altre = proposte.length - n;
    const pezzi = [n && `<b>${n} Pokémon</b>`, altre && `<b>${altre} ${n ? (altre === 1 ? 'altra carta' : 'altre carte') : (altre === 1 ? 'carta' : 'carte')}</b>`].filter(Boolean);
    return `<span>${pezzi.join(' e ')} con la “${escapeHtml(lettera.toUpperCase())}” · continua a scrivere o scegli dall'elenco</span>`;
}

// Quello che manca a un nome dopo quello che hai scritto: "pik" → "achu", "mr mi" → "me", "flabe" → "bé". '' se il nome non
// comincia così o se c'è già tutto. Maiuscole, accenti e punteggiatura non contano.
function _selRestoDelNome(scritto, nome) {
    const conta = c => /[\p{L}\p{N}♀♂]/u.test(c), piana = c => c.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const lettere = [...scritto].filter(conta).map(piana), suo = [...nome];
    let i = 0, k = 0;
    for (; k < suo.length && i < lettere.length; k++) {
        if (!conta(suo[k])) continue;
        if (piana(suo[k]) !== lettere[i]) return '';
        i++;
    }
    const resto = i === lettere.length ? suo.slice(k).join('') : '', coda = /[^\p{L}\p{N}♀♂]*$/u.exec(scritto)[0];
    return !coda ? resto : resto.startsWith(coda) ? resto.slice(coda.length) : resto.replace(/^[^\p{L}\p{N}♀♂]+/u, '');      // "mr." → " Mime", "mr " → "Mime"
}

// Il primo nome proposto, in grigio dentro il campo dopo quello che hai scritto: lo scrive →, o Invio se la parola è a
// metà. Sta sopra al campo e non ne cambia il testo. Niente se la prima proposta è un set, se il nome è già intero o non ci
// sta, o se hai scritto un numero: di solito è quello della carta.
function selFantasma(tr) {
    const input = _selInput(tr), prima = tr && (tr._selProposte || [])[0], scritto = input ? input.value : '';
    let span = tr ? tr.querySelector('.ins-fantasma') : null;
    const serve = prima && !prima.sigla && prima.vero && document.activeElement === input && !tr.dataset.blocco && scritto === scritto.trimStart() && !/(?:^|\s)\d+$/.test(scritto)
        && input.scrollWidth <= input.clientWidth + 1 && (scritto.length < 2 || !ricercaIndiceNomeIntero(_selRic, scritto, _selLinguaRiga(tr)));
    const resto = serve ? _selRestoDelNome(scritto, prima.nome) : '';
    if (tr) tr._selResto = resto;
    if (!resto) { if (span) span.remove(); return; }
    if (!span) {
        span = document.createElement('span');
        span.className = 'ins-fantasma';
        span.setAttribute('aria-hidden', 'true');
        input.after(span);
    }
    const stile = getComputedStyle(input), px = (...x) => x.reduce((t, y) => t + parseFloat(y), 0) + 'px';
    Object.assign(span.style, { left: px(input.offsetLeft), top: px(input.offsetTop), width: px(input.offsetWidth), height: px(input.offsetHeight), paddingLeft: px(stile.paddingLeft, stile.borderLeftWidth), paddingRight: px(stile.paddingRight, stile.borderRightWidth),
        fontFamily: stile.fontFamily, fontSize: stile.fontSize, fontWeight: stile.fontWeight, fontStyle: stile.fontStyle, letterSpacing: stile.letterSpacing });
    span.innerHTML = `<i>${escapeHtml(scritto)}</i>${escapeHtml(resto)}`;
}

// A ogni lettera: aggiorna le proposte della riga, aprendo il pannello se ce n'è qualcuna. I set in cui c'è la carta si
// guardano un attimo dopo, quando la lettera è già sullo schermo.
let _selCompletaTimer = null;
function selCompletaAggiorna(tr, { conCarte = false } = {}) {
    const input = _selInput(tr);
    clearTimeout(_selCompletaTimer);
    if (!input || tr.dataset.blocco || (document.activeElement !== input && _selRigaDelPannello() !== tr)) return;
    if (!conCarte) _selCompletaTimer = setTimeout(() => selCompletaAggiorna(tr, { conCarte: true }), 40);
    const testo = input.value.trim(), scelta = tr._selSiglaScelta && testo.toUpperCase() === tr._selSiglaScelta;      // manca solo il numero
    const proposte = tr._selProposte = scelta ? [] : _selCompletaProposte(input.value, _selLinguaRiga(tr), _selSigle, { conCarte });
    selFantasma(tr);
    const aperto = _selRigaDelPannello() === tr, soloNomi = _selSoloNomi(tr);
    if (!proposte.length && soloNomi && aperto) _selChiudiPannello();
    if (!proposte.length && (soloNomi || !aperto)) return;
    const riga = _selPannello(tr), box = riga.querySelector('.sel-completa'), elenco = proposte.map(x => `${x.sigla || ''} ${x.nome}`).join('|');
    // con una o due lettere conta l'elenco dei nomi: resta alto, da scorrere in giù. Se c'è un set ("pa") contano di più le carte
    box.classList.toggle('sel-completa-elenco', testo.length < 3 && proposte.length > _SEL_COMPLETA_MAX && !proposte[0].sigla);
    if (box._elenco !== elenco) { box._elenco = elenco; box.innerHTML = _selCompletaHtml(proposte); box.scrollLeft = 0; box.scrollTop = 0; selCompletaAltre(box); }
    if (soloNomi) { const corpo = riga.querySelector('.ins-sugg-corpo'); corpo._html = corpo.innerHTML = ''; }
    if (soloNomi || riga._soloNomi) riga.querySelector('.ins-sugg-testa').innerHTML = soloNomi ? _selTestaHtml(_selTestaNomi(proposte, testo), '') : _selTestaHtml('<span>Cerco le carte…</span>');
    riga._soloNomi = soloNomi;
}

// Con una lettera sola ci sono i nomi che cominciano così e non le carte: sarebbero troppe. "N " (con lo spazio, o scelta
// dall'elenco) è la carta N.
function _selSoloNomi(tr) {
    const scritto = _selInput(tr)?.value || '';
    return scritto.trim().length === 1 && !(/\s$/.test(scritto) && ricercaIndiceNomeIntero(_selRic, scritto, _selLinguaRiga(tr)));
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

// → col cursore in fondo al testo: scrive la prima proposta. Invio lo fa solo se finisce la parola che stai scrivendo
// ("pik" → Pikachu): dopo "energia" va alla riga sotto, non a "Energia Psico". true se l'ha fatto.
function selCompletaDaTastiera(input, conInvio) {
    const tr = input.closest('tr');
    if (!tr || _selRigaDelPannello() !== tr || !(tr._selProposte || []).length || (conInvio && !/^\p{L}/u.test(tr._selResto || ''))) return false;
    if (input.selectionStart !== input.value.length || input.selectionEnd !== input.value.length) return false;
    selCompletaScegli(0);
    return true;
}

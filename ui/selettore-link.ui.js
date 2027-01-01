// Link di Cardmarket incollati (1/1/2027): una carta che la ricerca non trova, perché il catalogo non ha ancora la sua
// versione (le cosmos di PAL e PAR) o la sua espansione, si aggiunge incollando al posto del nome l'indirizzo della sua
// pagina. In coda va quel link: l'estensione apre proprio quella pagina, senza cercare. Se il catalogo conosce la pagina
// si vedono il suo nome e la sua foto, se no nome, versione e codice si leggono dall'indirizzo ("Pawmi-V1-PAL074").
// Lo usano ui/selettore-carte.ui.js, caricato prima di questo file, e "Correggi e riprova" di Carte con problemi.

const _SEL_LINK_CM = 'https://www.cardmarket.com/it/Pokemon/Products';
const _SEL_LINK_NON_VA = 'Questo non è il link di una carta: su Cardmarket apri la pagina di quella giusta, copia il suo indirizzo e incollalo qui.';

// Il link scritto in un testo, anche in mezzo ad altre parole; null se non ce n'è. Con url è quello di una carta: la sua
// pagina (espansione e carta) o il suo numero di prodotto (id). Senza url è un'altra pagina, o un altro sito.
function selLinkLeggi(testo) {
    const scritto = (/(?:https?:\/\/|www\.|cardmarket\.com\/)[^\s"<>']+/i.exec(String(testo || '')) || [])[0];
    if (!scritto) return null;
    let u;
    try { u = new URL(/^https?:/i.test(scritto) ? scritto : 'https://' + scritto); } catch (_) { return {}; }
    if (!/^(?:www\.)?cardmarket\.com$/i.test(u.hostname) || !/^(?:\/[a-z]{2})?\/Pokemon\/Products/i.test(u.pathname)) return {};
    const filtri = { reverse: u.searchParams.get('isReverseHolo') === 'Y', primaEdizione: u.searchParams.get('isFirstEd') === 'Y' };
    const pagina = /\/Singles\/([\w-]+)\/([\w-]+)/i.exec(u.pathname), id = parseInt(u.searchParams.get('idProduct'), 10);
    if (pagina) return { ...filtri, url: `${_SEL_LINK_CM}/Singles/${pagina[1]}/${pagina[2]}`, espansione: pagina[1], carta: pagina[2] };
    return id > 0 ? { ...filtri, url: `${_SEL_LINK_CM}?idProduct=${id}`, id } : {};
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

// La lingua delle carte di quell'espansione, dalla sigla con cui comincia il codice ("sv9009": SV9, giapponese).
function _selLinkLingua(codice, indice) {
    for (let n = codice.length - 1; indice && n > 1; n--) {
        const voci = indice.codici.get(codice.slice(0, n).replace(/ /g, '-').toUpperCase());
        if (voci) return _SEL_SIGLE_ASIA.find(l => voci.every(v => v.lingua !== 'INT') && voci.some(v => v.lingua === l)) || 'INT';
    }
    return 'INT';
}

// La carta di un link (selLinkLeggi), con la forma di quelle di Bindex (_selCarta).
async function selLinkCarta(link, indice = _selSigle) {
    const { data, error } = await catalogoCartaPerLink(link);
    if (error) console.warn('[selettore carte] carta del link:', error.message);      // si va avanti con quello che dice l'indirizzo
    const nota = _selRighePerPagine(data || []).map(_selCarta)[0];
    const filtri = { daLink: true, reverse: link.reverse, primaEdizione: link.primaEdizione };
    if (nota) return { ...nota, ...filtri, link: nota.link || link.url };
    // senza numeri nel testo: con un numero di prodotto l'estensione controlla che sia quello della carta
    const { nome, versione, codice } = link.carta ? _selLinkParti(link.carta) : { nome: 'Carta del link di Cardmarket', versione: '', codice: '' };
    return {
        ...filtri, sigla: 'link', siglaVista: '', numero: null, numeroTesto: '', variante: '', nome, immagine: null, link: link.url,
        setNome: (link.espansione || '').replace(/-/g, ' '), lingua: _selLinkLingua(codice, indice), base: true, versioni: 1, carteBase: null,
        versione, codice: null, codiceLink: codice, pagina: link.id || null,
    };
}

// Il risultato della ricerca per una riga in cui c'è un link, con la forma di quello di _selEsegui; null se non c'è.
async function _selLinkCerca(testo, indice) {
    const link = selLinkLeggi(testo);
    if (!link) return null;
    const carte = link.url ? [await selLinkCarta(link, indice)] : [];
    return { link: true, carte, trovate: carte.length, errore: false, sigle: null, q: { preciso: true } };
}

function _selLinkTesta(esito) {
    return `<span>${esito.carte.length ? '<b>È la carta del link</b> · Invio (o esci dal campo) e si blocca da sola' : _SEL_LINK_NON_VA}</span>`;
}

// Salva con il link di un'altra pagina: l'estensione non saprebbe che carta è. Restituisce l'avviso da mostrare al posto del
// salvataggio, '' se non ce ne sono.
async function selLinkPrimaDiSalvare() {
    const tr = _selRigheDati().find(x => { const link = !x.dataset.blocco && selLinkLeggi(_selInput(x)?.value); return link && !link.url; });
    const esito = tr && await _selAggiornaRiga(tr, { mostra: false });
    if (!esito) return '';
    _selMostraPannello(tr, esito);
    return 'Un link non è quello di una carta: guarda sotto la riga';
}

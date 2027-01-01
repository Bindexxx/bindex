// Catalogo delle carte (set_carte): ricerca per il selettore carte (sql/132).

// "serie" è il set d'origine dentro un masterset promo ("PAL" in "boo pal 050", sql/135). Si manda
// solo quando serve; se la funzione sul DB è ancora quella senza p_serie si cerca senza.
let _catalogoSenzaSerie = false;

async function catalogoCerca({ nome = null, numero = null, sigle = null, lingue = null, totale = null, limite = 12, serie = null } = {}) {
    const parametri = { p_nome: nome, p_numero: numero, p_sigle: sigle, p_lingue: lingue, p_totale: totale, p_limite: limite };
    if (serie && !_catalogoSenzaSerie) {
        const r = await supabaseClient.rpc('catalogo_cerca', { ...parametri, p_serie: serie });
        if (!r.error || r.error.code !== 'PGRST202') return r;
        _catalogoSenzaSerie = true;
    }
    return supabaseClient.rpc('catalogo_cerca', parametri);
}

// Miniature già salvate nel catalogo per un elenco di pagine Cardmarket (link senza parametri).
async function catalogoMiniaturePerLink(links) {
    const unici = [...new Set((links || []).filter(Boolean))].slice(0, 40);
    if (!unici.length) return { data: [], error: null };
    return supabaseClient.from('set_carte')
        .select('cardmarket_url, immagine')
        .in('cardmarket_url', unici)
        .not('immagine', 'is', null);
}

// Carte del catalogo per un elenco di (sigla, numero), tutte le versioni (16/12/2026, fase 2B):
// le usa il selettore quando la ricerca a punti sui file del catalogo indica delle terne.
// Restituisce anche nome, lingua, data e carte_base dell'espansione, come catalogo_cerca.
async function catalogoCartePerNumeri(coppie) {
    const unici = [...new Map((coppie || [])
        .filter(c => c && c.sigla && Number.isInteger(c.numero))
        .map(c => [c.sigla + '|' + c.numero, c])).values()].slice(0, 40);
    if (!unici.length) return { data: [], error: null };
    // sigle e numeri arrivano dai file del catalogo: tra virgolette, come vuole PostgREST
    const q = (s) => '"' + String(s).replace(/["\\]/g, '') + '"';
    const filtro = unici.map(c => `and(sigla.eq.${q(c.sigla)},numero.eq.${c.numero})`).join(',');
    return supabaseClient.from('set_carte')
        .select('sigla, numero, variante, nome, immagine, cardmarket_id, cardmarket_url, codice, set_espansioni(nome, lingua, data_uscita, carte_base)')
        .or(filtro);
}

// Le righe di una pagina Cardmarket, dal suo indirizzo o dal numero di prodotto: un link incollato nell'Inserimento (1/1/2027).
async function catalogoCartaPerLink({ url, id }) {
    return supabaseClient.from('set_carte')
        .select('sigla, numero, variante, nome, immagine, cardmarket_id, cardmarket_url, codice, set_espansioni(nome, lingua, data_uscita, carte_base)')
        .eq(id ? 'cardmarket_id' : 'cardmarket_url', id || url)
        .limit(20);
}

// Carta di un set con un codice preciso ("TK5 10E", 23/12/2026): catalogo_cerca guarda solo il numero in fondo
// al codice e quelli con una lettera non li trova. Con più codici, le ristampe di una carta ("PAL 185" nelle Prize Pack).
async function catalogoCartePerCodice(sigle, codici) {
    if (!sigle || !sigle.length || !codici || !codici.length) return { data: [], error: null };
    return supabaseClient.from('set_carte')
        .select('sigla, numero, variante, nome, immagine, cardmarket_id, cardmarket_url, codice, set_espansioni(nome, lingua, data_uscita, carte_base)')
        .in('sigla', sigle)
        .in('codice', [].concat(codici));
}

// Tutte le carte di un set, per le carte di fila ("mez 1-19", 23/12/2026). Il set più grande ha meno di 700 righe.
async function catalogoCarteDiSet(sigla) {
    return supabaseClient.from('set_carte')
        .select('sigla, numero, variante, nome, immagine, cardmarket_id, cardmarket_url, codice, set_espansioni(nome, lingua, data_uscita, carte_base)')
        .eq('sigla', sigla)
        .order('numero').order('variante')
        .limit(1000);
}

// Le prime carte di uno o più set, per l'anteprima mentre scrivi la sigla ("pa" → PAF, PAR, PAL, 23/12/2026).
async function catalogoPrimeCarte(sigle, quante) {
    if (!sigle || !sigle.length) return { data: [], error: null };
    return supabaseClient.from('set_carte')
        .select('sigla, numero, variante, nome, immagine, cardmarket_id, cardmarket_url, codice, set_espansioni(nome, lingua, data_uscita, carte_base)')
        .in('sigla', sigle)
        .lte('numero', quante)
        .limit(400);
}

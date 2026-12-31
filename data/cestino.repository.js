// Cestino (sql/98): elenco, ripristino ed eliminazione definitiva; le righe le scrive solo il
// trigger del database.

// Una pagina di voci eliminate dopo "dal", dalla più recente, con il totale in "count".
async function cestinoLista(dal, inizio, quante) {
    return supabaseClient
        .from('cestino')
        .select('id, tabella, oggetto_id, eliminato_il, nome:riga->>nome, codice:riga->>codice, qty:riga->>qty, set_espansione:riga->>set_espansione, immagine:riga->>immagine', { count: 'exact' })
        .gte('eliminato_il', dal)
        .order('eliminato_il', { ascending: false }).order('id')
        .range(inizio, inizio + quante - 1);
}

async function cestinoRipristina(id) {
    return supabaseClient.rpc('ripristina_dal_cestino', { p_id: id });
}

async function cestinoEliminaDefinitivo(id) {
    return supabaseClient.from('cestino').delete().eq('id', id);
}

async function cestinoSvuota(userId) {
    return supabaseClient.from('cestino').delete().eq('owner_id', userId);
}

// Le voci di un oggetto stanno tutte nello stesso blocco: la prima è sempre la più recente.
async function cestinoVociPerOggetti(tabella, oggettoIds) {
    return _aBlocchi(oggettoIds, blocco => supabaseClient
        .from('cestino')
        .select('id, oggetto_id, eliminato_il')
        .eq('tabella', tabella)
        .in('oggetto_id', blocco)
        .order('eliminato_il', { ascending: false }));
}

async function cestinoPresente() {
    return supabaseClient.from('cestino').select('id').limit(1);
}

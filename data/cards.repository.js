// Tabelle carte e wishlist (stessa struttura di riga): chiamate a Supabase.

function cardsQueryCollezione(userId) {
    return supabaseClient.from('carte').select('*').eq('owner_id', userId).eq('stato', 'collezione').order('nome').order('id');
}
function cardsQueryTutte(userId) {
    return supabaseClient.from('carte').select('*').eq('owner_id', userId).order('id');
}

function wishlistQueryOrdinata(userId) {
    return supabaseClient.from('wishlist').select('*').eq('owner_id', userId).order('nome').order('id');
}
function wishlistQueryTutte(userId) {
    return supabaseClient.from('wishlist').select('*').eq('owner_id', userId).order('id');
}

async function cardsUpdateRecord(isWishlist, id, aggiornamento) {
    return supabaseClient.from(isWishlist ? 'wishlist' : 'carte').update(aggiornamento).eq('id', id);
}

async function cardsInsertNellaCollezione(record) {
    return supabaseClient.from('carte').insert(record).select();
}

async function wishlistDelete(id) {
    return supabaseClient.from('wishlist').delete().eq('id', id);
}

async function cardsDeleteById(isWishlist, id) {
    return supabaseClient.from(isWishlist ? 'wishlist' : 'carte').delete().eq('id', id);
}

// Divide le copie di una riga di carte o prodotti sealed: quella quantità passa in una riga nuova, tutto insieme (sql/223).
// copieViste = quante ne mostrava la pagina: se nel frattempo sono cambiate il DB si rifiuta. Restituisce l'id della riga nuova.
async function dividiCopie(tipo, id, quantita, copieViste) {
    return supabaseClient.rpc('dividi_copie', { p_tipo: tipo, p_id: id, p_quantita: quantita, p_copie_viste: copieViste });
}

async function cardsUpdateCampo(tabella, id, campo, valore) {
    return supabaseClient.from(tabella).update({ [campo]: valore }).eq('id', id);
}

async function cardsAzzeraEsitoControllo(id) {
    return supabaseClient.from('carte').update({ esito_controllo: null, esito_controllo_il: null }).eq('id', id);
}

// Su più righe insieme: a blocchi, vedi _aBlocchi. Restituiscono { error, fatti }.
async function cardsDeleteBatch(tabella, ids) {
    return _aBlocchi(ids, blocco => supabaseClient.from(tabella).delete().in('id', blocco));
}

async function cardsUpdateLocationBatch(tabella, ids, valore) {
    return _aBlocchi(ids, blocco => supabaseClient.from(tabella).update({ location: valore || null }).in('id', blocco));
}

// Location secondaria (sql/158): solo carte, la wishlist non ce l'ha.
async function cardsUpdateLocationSecondariaBatch(ids, valore) {
    return _aBlocchi(ids, blocco => supabaseClient.from('carte').update({ location_secondaria: valore || null }).in('id', blocco));
}

function cardsRealtimeSubscribe(userId, onChange) {
    return supabaseClient
        .channel('carte-realtime-' + userId)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'carte', filter: `owner_id=eq.${userId}` }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'wishlist', filter: `owner_id=eq.${userId}` }, onChange)
        .subscribe();
}

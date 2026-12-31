// Prodotti sealed: chiamate a Supabase.

async function sealedListMie(userId) {
    return _selectTuttePagine(supabaseClient.from('prodotti_sealed').select('*').eq('owner_id', userId).eq('stato', 'collezione').order('created_at', { ascending: false }).order('id'));
}

// Tutti gli stati: per l'esportazione.
async function sealedListTutti(userId) {
    return _selectTuttePagine(supabaseClient.from('prodotti_sealed').select('*').eq('owner_id', userId).order('id'));
}

async function sealedUpdate(id, aggiornamento) {
    return supabaseClient.from('prodotti_sealed').update(aggiornamento).eq('id', id);
}

async function sealedDelete(id) {
    return supabaseClient.from('prodotti_sealed').delete().eq('id', id);
}

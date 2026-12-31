// Funzioni pubbliche usate da binder-pubblico.html.

async function binderPubblicoLeggiInfo(binderId) {
    return supabaseClient.rpc('leggi_binder_pubblico_info', { p_binder_id: binderId });
}

async function binderPubblicoLeggiCarte(binderId) {
    return _selectTuttePagine(supabaseClient.rpc('leggi_binder_pubblico', { p_binder_id: binderId }).order('nome').order('id'));
}

async function binderPubblicoLeggiMedia(binderId) {
    return supabaseClient.rpc('leggi_media_binder_pubblico', { p_binder_id: binderId });
}

// Il binder Scambio di una persona: è sempre pubblico, e da Match trovati si conosce solo la persona.
async function binderPubblicoScambioDi(ownerId) {
    const { data } = await supabaseClient.rpc('leggi_binder_id_owner', { p_owner_id: ownerId, p_tipo: 'scambio', p_location_valore: null });
    return data || null;
}

// Le missioni contano la visita per chi ha il binder e, se è entrato nel sito, per chi lo guarda (sql/218).
async function binderPubblicoRegistraApertura(binderId) {
    const token = await accessoSalvato();
    const richiesta = supabaseClient.rpc('registra_apertura_binder_pubblico', { p_binder_id: binderId });
    return token ? richiesta.setHeader('Authorization', 'Bearer ' + token) : richiesta;
}

function binderPubblicoUrlFile(bucket, percorso) {
    const { data } = supabaseClient.storage.from(bucket).getPublicUrl(percorso);
    return data?.publicUrl || null;
}

async function binderPubblicoFotoCarte(cartaIds) {
    return supabaseClient.rpc('leggi_foto_carte', { p_carta_ids: cartaIds });
}

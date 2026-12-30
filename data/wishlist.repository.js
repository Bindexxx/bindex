// Query della pagina pubblica wishlist.html.

async function wishlistLeggiCondivisa(ownerUserId) {
    return _selectTuttePagine(supabaseClient.rpc('leggi_wishlist_condivisa', { p_owner_id: ownerUserId }).order('nome').order('id'));
}

async function wishlistSealedLeggiCondivisa(ownerUserId) {
    return _selectTuttePagine(supabaseClient.rpc('leggi_wishlist_sealed_condivisa', { p_owner_id: ownerUserId }).order('nome').order('id'));
}

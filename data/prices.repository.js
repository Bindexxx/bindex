// Ordini di controllo prezzi per l'estensione, storico prezzi e match tra amici.

async function ordiniInsert(payload) {
    return supabaseClient.from('ordini').insert(payload).select().single();
}

// soglia (euro, facoltativa): l'estensione scrive il prezzo solo se cambia almeno di tanto (sql/147)
async function ordiniCreaControlloPrezzi(locations, aiutaGruppo, soglia) {
    const parametri = {
        p_locations: Array.isArray(locations) ? locations : [],
        p_aiuta_gruppo: !!aiutaGruppo,
    };
    if (soglia > 0) parametri.p_soglia = soglia;
    return supabaseClient.rpc('crea_ordine_controllo_prezzi', parametri);
}

async function ordiniLocationPrivateLeggi(ordineId) {
    return supabaseClient.from('ordini_parametri_privati').select('locations').eq('ordine_id', ordineId).maybeSingle();
}

async function ordiniAnnulla(ordineId) {
    return supabaseClient.rpc('annulla_ordine', { p_ordine_id: ordineId });
}

async function ordiniLeggiStato(ordineId) {
    return supabaseClient.from('ordini').select('stato, risultato, errore_msg').eq('id', ordineId).single();
}

async function ordiniControlliRecentiUtente(userId, giorni) {
    const da = new Date(Date.now() - giorni * 86400000).toISOString();
    return supabaseClient
        .from('ordini')
        .select('id, tipo, stato, parametri, creato_il, completato_il, errore_msg')
        .eq('creato_da', userId)
        .in('tipo', ['controlla_prezzi', 'controlla_prezzi_wishlist', 'controlla_prezzi_sealed'])
        .gte('creato_il', da)
        .order('creato_il', { ascending: false })
        .limit(30);
}

async function ordiniUltimoCompletato(userId) {
    return supabaseClient
        .from('ordini')
        .select('completato_il, risultato')
        .eq('tipo', 'controlla_prezzi')
        .eq('stato', 'completato')
        .eq('creato_da', userId)
        .order('completato_il', { ascending: false })
        .limit(1);
}

async function storicoPrezziGrafico(cartaId, tabella) {
    return _selectTuttePagine(supabaseClient
        .from('storico_prezzi')
        .select('prezzo, registrato_il')
        .eq('carta_id', cartaId)
        .eq('tabella', tabella)
        .order('registrato_il').order('id'));
}

async function claimGruppoStato(sogliaMinuti) {
    return supabaseClient.rpc('leggi_stato_claim_gruppo', { p_soglia_minuti: sogliaMinuti });
}

// Le due colonne che insieme distinguono una riga di ogni ricerca: con un ordine fisso si legge a pagine.
const _MATCH_CHIAVI = {
    trova_match_scambio_wishlist: ['mia_carta_id', 'altra_wishlist_id'],
    trova_match_wishlist_scambio: ['mia_wishlist_id', 'altra_carta_id'],
    trova_match_scambio_wishlist_sealed: ['mio_prodotto_id', 'altra_wishlist_sealed_id'],
    trova_match_wishlist_scambio_sealed: ['mia_wishlist_sealed_id', 'altro_prodotto_id'],
};
// Il nome con cui un match si ricorda come già visto, avvisato o nascosto.
function matchChiave(nomeFunzioneRpc, m) {
    const [mia, altra] = _MATCH_CHIAVI[nomeFunzioneRpc];
    return `${nomeFunzioneRpc.endsWith('_sealed') ? 's_' : ''}${m[mia]}_${m[altra]}`;
}
async function trovaMatch(nomeFunzioneRpc, userId) {
    const [mia, altra] = _MATCH_CHIAVI[nomeFunzioneRpc];
    return _selectTuttePagine(supabaseClient.rpc(nomeFunzioneRpc, { p_owner_id: userId }).order('mio_nome').order(mia).order(altra));
}

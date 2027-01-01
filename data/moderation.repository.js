// Richieste da approvare (pending_requests): cambio nome, foto.

async function creaRichiestaPendente(userId, type, payload) {
    return supabaseClient.from('pending_requests').insert({
        user_id: userId,
        type,
        status: 'pending',
        payload
    });
}

// Ce n'è già una in attesa, con gli stessi dati? (anche tolta dall'elenco da un admin)
async function richiestePendentiConta(userId, type, payload) {
    return supabaseClient.from('pending_requests').select('id', { count: 'exact', head: true })
        .eq('user_id', userId).eq('type', type).eq('status', 'pending').contains('payload', payload);
}

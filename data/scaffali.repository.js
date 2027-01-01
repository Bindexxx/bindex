// Scaffali dei prodotti sealed: chiamate a Supabase.

async function scaffaliList(userId) {
    return supabaseClient.from('scaffali').select('*').eq('owner_id', userId).order('created_at');
}

function scaffaleGarantisciVetrina(userId) {
    return _garantisciUnoPerTipo('scaffali', userId, { tipo: 'vetrina', nome: 'Vetrina' });
}

async function scaffaleInsert(userId, nome) {
    return supabaseClient.from('scaffali').insert({ owner_id: userId, tipo: 'libero', nome }).select().single();
}

async function scaffaleDelete(userId, scaffaleId) {
    return supabaseClient.from('scaffali').delete().eq('owner_id', userId).eq('id', scaffaleId);
}

async function scaffaleImpostaPubblicazione(userId, scaffaleId, pubblico) {
    return supabaseClient.from('scaffali')
        .update({ stato_pubblicazione: pubblico ? 'pubblico' : 'privato', condivisibile: pubblico })
        .eq('owner_id', userId).eq('id', scaffaleId);
}

// Mette dei prodotti su uno scaffale, in una richiesta sola. righe: { prodotto_id } e, se servono, ordine e
// quantita_offerta (i pezzi offerti, solo in Scambio). Per i prodotti che ci sono già cambiano solo questi campi.
async function scaffaleProdottiSalva(userId, scaffaleId, righe) {
    return supabaseClient.from('scaffale_prodotti')
        .upsert(righe.map(r => ({ owner_id: userId, scaffale_id: scaffaleId, ...r })), { onConflict: 'owner_id,scaffale_id,prodotto_id' });
}

async function scaffaleProdottoRimuovi(userId, scaffaleId, prodottoId) {
    return supabaseClient.from('scaffale_prodotti').delete().eq('owner_id', userId).eq('scaffale_id', scaffaleId).eq('prodotto_id', prodottoId);
}

// Il prodotto resta solo su quello scaffale.
async function scaffaleProdottoSoloQui(userId, scaffaleId, prodottoId) {
    return supabaseClient.from('scaffale_prodotti').delete().eq('owner_id', userId).eq('prodotto_id', prodottoId).neq('scaffale_id', scaffaleId);
}

async function scaffaleProdottiTuttiUtente(userId) {
    return _selectTuttePagine(supabaseClient.from('scaffale_prodotti').select('scaffale_id, prodotto_id, quantita_offerta, ordine, aggiunta_il').eq('owner_id', userId).order('scaffale_id').order('prodotto_id'));
}

function scaffaleScambioGarantisci(userId) {
    return _garantisciUnoPerTipo('scaffali', userId, { tipo: 'scambio', nome: 'Scambio', stato_pubblicazione: 'pubblico', condivisibile: true });
}

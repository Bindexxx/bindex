// Missioni e traguardi: letture e valutazione.

// Conta tutto, segna quello che è completato, dà i premi e dice com'è andata (sql/211).
async function missioniValuta(quantiWidget) {
    return supabaseClient.rpc('missioni_valuta', { p_widget: quantiWidget });
}

async function missioniCompletateIdPerPeriodi(userId, periodi) {
    return supabaseClient.from('missioni_completate').select('missione_id, periodo')
        .eq('owner_id', userId).in('periodo', periodi);
}

async function missioniTraguardiRiscossiIdTotale(userId) {
    return supabaseClient.from('traguardi_riscossi').select('traguardo_id, riscosso_il').eq('owner_id', userId);
}

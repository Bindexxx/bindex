// Missioni: gli eventi che il database conta (activity_log). La data la mette il database.

async function missioniAperturaWidgetRegistra(userId, widgetId) {
    return supabaseClient.from('activity_log').insert({
        user_id: userId, source: 'sito', action: 'apertura_widget', details: { widget: widgetId },
    });
}

async function missioniDettaglioCartaRegistra(userId, cartaId, origine, vecchia) {
    return supabaseClient.from('activity_log').insert({
        user_id: userId, source: 'sito', action: 'apertura_dettaglio_carta',
        details: { cartaId, origine: origine || null, vecchia: !!vecchia },
    });
}

async function missioniRicercaRegistra(userId, nomeCarta) {
    return supabaseClient.from('activity_log').insert({
        user_id: userId, source: 'sito', action: 'ricerca_eseguita', details: { nome: nomeCarta || null },
    });
}

async function missioniEstensioneFunzioneUsataRegistra(userId) {
    return supabaseClient.from('activity_log').insert({
        user_id: userId, source: 'sito', action: 'estensione_funzione_usata', details: {},
    });
}

async function missioniBinderPubblicoVisitatoRegistra(userId, binderId) {
    return supabaseClient.from('activity_log').insert({
        user_id: userId, source: 'sito', action: 'binder_pubblico_visitato',
        details: { binderId: binderId || null },
    });
}

async function missioniQrGeneratoRegistra(userId) {
    return supabaseClient.from('activity_log').insert({
        user_id: userId, source: 'sito', action: 'qr_generato', details: {},
    });
}

async function missioniLayoutModificatoRegistra(userId) {
    return supabaseClient.from('activity_log').insert({
        user_id: userId, source: 'sito', action: 'layout_modificato', details: {},
    });
}

async function missioniAccessoRegistraOggi(userId) {
    const oggiInizio = new Date(); oggiInizio.setHours(0, 0, 0, 0);
    const { count, error: errCheck } = await supabaseClient.from('activity_log')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId).eq('action', 'accesso').gte('created_at', oggiInizio.toISOString());
    if (errCheck) return { error: errCheck };
    if ((count || 0) > 0) return { error: null };

    return supabaseClient.from('activity_log').insert({
        user_id: userId, source: 'sito', action: 'accesso', details: {},
    });
}

// Missioni: gli eventi che il database conta (activity_log). La data la mette il database, che segna anche da solo
// visite ai binder pubblici, binder pubblicati, carte messe in una location e match (sql/211 e 218).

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

// Uno al giorno, con i giorni di Roma come li conta il database: il dispositivo può avere un altro fuso.
async function missioniAccessoRegistraOggi(userId) {
    const { data, error: errCheck } = await supabaseClient.from('activity_log')
        .select('created_at').eq('user_id', userId).eq('action', 'accesso')
        .order('created_at', { ascending: false }).limit(1);
    if (errCheck) return { error: errCheck };
    const giorno = (quando) => new Date(quando).toLocaleDateString('it', { timeZone: 'Europe/Rome' });
    if (data.length && giorno(data[0].created_at) === giorno(Date.now())) return { error: null };

    return supabaseClient.from('activity_log').insert({
        user_id: userId, source: 'sito', action: 'accesso', details: {},
    });
}

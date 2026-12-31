// Chat del widget Match: RPC e letture (nessuna scrittura diretta sulle tabelle).

// Gli ultimi messaggi (o gli ultimi prima di una data), dal più vecchio al più nuovo; altri = ce ne sono di precedenti.
async function chatMessaggiList(conversazioneId, quanti, prima = null) {
    let lettura = supabaseClient
        .from('messaggi')
        .select('*')
        .eq('conversazione_id', conversazioneId);
    if (prima) lettura = lettura.lt('creato_il', prima);
    const { data, error } = await lettura.order('creato_il', { ascending: false }).limit(quanti + 1);
    if (error) return { error };
    return { data: data.slice(0, quanti).reverse(), altri: data.length > quanti };
}

// Le mie conversazioni, con l'ultimo messaggio di ognuna in messaggi[0].
async function chatConversazioniConUltimoList(userId) {
    return supabaseClient
        .from('conversazioni')
        .select('*, messaggi(mittente_id, testo, creato_il)')
        .or(`owner_a.eq.${userId},owner_b.eq.${userId}`)
        .order('creato_il', { ascending: false })
        .order('creato_il', { referencedTable: 'messaggi', ascending: false })
        .limit(1, { referencedTable: 'messaggi' });
}

async function chatBlocchiSet(userId) {
    return supabaseClient
        .from('blocchi_chat')
        .select('bloccato_id')
        .eq('blocca_id', userId);
}

async function chatMessaggiNonLettiList(conversazioneIds, userId) {
    return supabaseClient
        .from('messaggi')
        .select('id, conversazione_id, mittente_id, creato_il')
        .in('conversazione_id', conversazioneIds)
        .neq('mittente_id', userId)
        .is('letto_il', null);
}

// I messaggi non letti di tutte le mie conversazioni, con una lettura sola. Il filtro su chi partecipa serve anche
// con le regole del database: un admin può leggere pure le conversazioni segnalate degli altri.
async function chatNonLettiMiei(userId) {
    return supabaseClient
        .from('messaggi')
        .select('id, conversazione_id, mittente_id, creato_il, conversazioni!inner(id)')
        .or(`owner_a.eq.${userId},owner_b.eq.${userId}`, { referencedTable: 'conversazioni' })
        .neq('mittente_id', userId)
        .is('letto_il', null);
}

async function chatOttieniOCreaConversazione(altroId) {
    return supabaseClient.rpc('ottieni_o_crea_conversazione', { p_altro_id: altroId });
}

async function chatInviaMessaggio(conversazioneId, testo, richiestaId = null) {
    const args = { p_conversazione_id: conversazioneId, p_testo: testo };
    if (richiestaId) args.p_richiesta_id = richiestaId;
    return supabaseClient.rpc('invia_messaggio', args);
}

async function chatSegnaLetti(conversazioneId) {
    return supabaseClient.rpc('segna_letti_conversazione', { p_conversazione_id: conversazioneId });
}

async function chatBloccaUtente(bloccatoId) {
    return supabaseClient.rpc('blocca_utente', { p_bloccato_id: bloccatoId });
}

async function chatSbloccaUtente(bloccatoId) {
    return supabaseClient.rpc('sblocca_utente', { p_bloccato_id: bloccatoId });
}

async function chatSegnalaConversazione(conversazioneId, motivo) {
    return supabaseClient.rpc('segnala_conversazione', { p_conversazione_id: conversazioneId, p_motivo: motivo });
}

async function chatImpostaNickname(nickname) {
    return supabaseClient.rpc('imposta_nickname', { p_nickname: nickname });
}

async function chatOttieniNicknames(ownerIds) {
    return supabaseClient.rpc('ottieni_nicknames', { p_owner_ids: ownerIds });
}

async function chatRestrizioneUtente(userId) {
    return supabaseClient.from('chat_restrizioni_utente').select('minorenne').eq('owner_id', userId).maybeSingle();
}

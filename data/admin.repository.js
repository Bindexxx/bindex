// Chiamate a Supabase della pagina admin: utenti, richieste, media, registro, moderazione.

async function adminAuthLogin(email, password) {
    return supabaseClient.auth.signInWithPassword({ email, password });
}
async function adminAuthLogout() {
    return supabaseClient.auth.signOut({ scope: 'local' });
}
async function adminAuthGetSession() {
    const { data } = await supabaseClient.auth.getSession();
    return data.session || null;
}

async function adminMfaLivello() {
    return supabaseClient.auth.mfa.getAuthenticatorAssuranceLevel();
}
async function adminMfaFattori() {
    return supabaseClient.auth.mfa.listFactors();
}
async function adminMfaIscrivi(nome) {
    return supabaseClient.auth.mfa.enroll({ factorType: 'totp', friendlyName: nome });
}
async function adminMfaVerifica(factorId, codice) {
    return supabaseClient.auth.mfa.challengeAndVerify({ factorId, code: codice });
}
async function adminMfaTogli(factorId) {
    return supabaseClient.auth.mfa.unenroll({ factorId });
}

async function adminProfiloRuolo(userId) {
    return supabaseClient.from('profiles').select('role, username, banned_until, deleted_at').eq('id', userId).single();
}

async function adminListaUtentiPerFiltro() {
    return _selectTuttePagine(supabaseClient.from('profiles').select('id, username').order('username').order('id'));
}

async function adminContaRichiestePendenti() {
    return supabaseClient.from('pending_requests').select('*', { count: 'exact', head: true }).eq('status', 'pending').is('deleted_at', null);
}

function adminQueryRichieste() {
    return supabaseClient.from('pending_requests').select('*').is('deleted_at', null).order('created_at', { ascending: false }).order('id');
}

async function adminProfiliPerIds(ids) {
    return _aBlocchi(ids, blocco => supabaseClient.from('profiles').select('id, username').in('id', blocco));
}

async function adminContestoRichiesta(requestId) {
    return supabaseClient.rpc('admin_contesto_richiesta', { p_request_id: requestId });
}

async function adminUserMediaPerIds(ids) {
    return _aBlocchi(ids, blocco => supabaseClient.from('user_media').select('id, storage_path, slot').in('id', blocco));
}

async function adminProcessaRichiesta(requestId, decisione, payload) {
    return supabaseClient.rpc('admin_process_pending_request', {
        p_request_id: requestId,
        p_decisione: decisione,
        p_payload: payload,
    });
}

async function adminArchiviaRichieste(ids) {
    return _aBlocchi(ids, blocco => supabaseClient.from('pending_requests').update({ deleted_at: new Date().toISOString() }).in('id', blocco));
}

function adminQueryLogAdminEsportazione() {
    return supabaseClient.from('admin_audit_log').select('*').order('created_at', { ascending: false }).order('id');
}

async function adminMediaStoragePath(mediaId) {
    return supabaseClient.from('user_media').select('storage_path, binder_id').eq('id', mediaId).single();
}
async function adminSignedUrlUserMedia(storagePath, scadenzaSecondi) {
    return supabaseClient.storage.from('user-media').createSignedUrl(storagePath, scadenzaSecondi);
}
async function adminUploadImmaginiVisibili(path, blob) {
    return supabaseClient.storage.from('immaginivisibili').upload(path, blob, { upsert: true, contentType: 'image/png' });
}
async function adminMediaApprovatiDaSincronizzare() {
    return _selectTuttePagine(supabaseClient
        .from('user_media')
        .select('id, user_id, slot, binder_id')
        .eq('status', 'approved')
        .eq('source', 'upload')
        .in('slot', ['card_back', 'binder_cover'])
        .order('id'));
}

async function adminDispositiviEstensione() {
    return _selectTuttePagine(supabaseClient.from('dispositivi_estensione').select('owner_id, dispositivo, versione, visto_il').order('visto_il', { ascending: false }).order('owner_id').order('dispositivo'));
}
async function adminVersioneMinimaEstensione() {
    return supabaseClient.from('configurazione_app').select('valore').eq('chiave', 'versione_minima').maybeSingle();
}
async function adminUltimaVersioneEstensione() {
    try {
        const r = await fetch('releases/latest-version.txt?t=' + Date.now(), { cache: 'no-store' });
        return r.ok ? (await r.text()).trim() || null : null;
    } catch (_) { return null; }
}
async function adminListaUtenti() {
    return _selectTuttePagine(supabaseClient.from('profiles').select('*').order('created_at', { ascending: true }).order('id'));
}
async function adminCambiaRuolo(userId, nuovoRuolo) {
    return supabaseClient.from('profiles').update({ role: nuovoRuolo }).eq('id', userId);
}
async function adminAggiornaAnagrafica(userId, payload) {
    return supabaseClient.from('profiles').update(payload).eq('id', userId);
}

async function adminLogAudit(limite) {
    return supabaseClient.from('admin_audit_log').select('*').order('created_at', { ascending: false }).limit(limite);
}
async function adminRegistraAzione(action, target, details) {
    return supabaseClient.rpc('log_admin_action', { p_action: action, p_target: target, p_details: details });
}

async function adminSegnalazioni(tabella) {
    return supabaseClient.from(tabella).select('*').order('creato_il', { ascending: false }).limit(300);
}
async function adminSegnalazioneGestita(tabella, id, gestitaIl) {
    return supabaseClient.from(tabella).update({ gestita_il: gestitaIl }).eq('id', id).select('id');
}
async function adminConversazioniSegnalate(ids) {
    return supabaseClient.from('conversazioni').select('id, owner_a, owner_b').in('id', ids);
}
async function adminMessaggiSegnalati(conversazioneId, limite) {
    return supabaseClient.from('messaggi').select('id, mittente_id, testo, creato_il, richiesta_etichetta')
        .eq('conversazione_id', conversazioneId).order('creato_il', { ascending: false }).limit(limite);
}

async function adminActivityLog(userId, limite) {
    return supabaseClient.from('activity_log').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(limite);
}

async function adminBanUtente(userId, until, reason) {
    return supabaseClient.rpc('admin_ban_user', { p_target: userId, p_until: until, p_reason: reason });
}
async function adminSbannaUtente(userId) {
    return supabaseClient.rpc('admin_unban_user', { p_target: userId });
}
async function adminRevocaSessioni(userId) {
    return supabaseClient.rpc('admin_revoke_sessions', { p_target: userId });
}
async function adminSoftDeleteUtente(userId) {
    return supabaseClient.rpc('admin_soft_delete_user', { p_target: userId });
}
async function adminRipristinaUtente(userId) {
    return supabaseClient.rpc('admin_restore_user', { p_target: userId });
}
async function adminResetPassword(userId, nuovaPassword) {
    return supabaseClient.rpc('admin_reset_password', { p_target: userId, p_new_password: nuovaPassword });
}
async function adminFileUtente(userId) {
    return supabaseClient.rpc('admin_file_utente', { p_target: userId });
}
async function adminEliminaFile(bucket, percorsi) {
    return supabaseClient.storage.from(bucket).remove(percorsi);
}
async function adminHardDeleteUtente(userId) {
    return supabaseClient.rpc('admin_hard_delete_user', { p_target: userId });
}

async function adminChatRestrizioneGet(userId) {
    return supabaseClient.from('chat_restrizioni_utente').select('minorenne').eq('owner_id', userId).maybeSingle();
}
async function adminChatImpostaMinorenne(userId, minorenne) {
    return supabaseClient.from('chat_restrizioni_utente').upsert({ owner_id: userId, minorenne }, { onConflict: 'owner_id' });
}

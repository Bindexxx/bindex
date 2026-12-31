// Segnalazioni di bug: solo inserimento. Errori del sito da guardare: quanti e l'ultimo, solo per l'admin (sql/220).

async function erroriSitoDaGuardare() {
    return supabaseClient.rpc('errori_sito_da_guardare').single();
}

async function segnalazioniBugInvia({ ownerId, descrizione, logDiagnostico, pagina, browser, schermo }) {
    return supabaseClient.from('segnalazioni_bug').insert({
        owner_id: ownerId,
        descrizione,
        log_diagnostico: logDiagnostico || null,
        pagina: pagina || null,
        browser: browser || null,
        schermo: schermo || null,
    });
}

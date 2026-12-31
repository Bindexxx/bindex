// URL e chiave anon di Supabase per tutte le pagine del sito; crea supabaseClient.

const SUPABASE_URL = 'https://xpfibrzsffurdlypxnrw.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhwZmlicnpzZmZ1cmRseXB4bnJ3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODczOTU0MzYsImV4cCI6MjEwMjk3MTQzNn0.k5eELxNA3HkWdslxoqIL_IR8qFZ1W0j_IWZugE2GVCg';

function _authStoragePreferito() {
    let scelta = null;
    try { scelta = window.localStorage.getItem('cardsyncMantieniAccesso'); } catch (_) {   }
    return scelta === 'no' ? window.sessionStorage : window.localStorage;
}
const AUTH_STORAGE_SESSIONE = {
    getItem(chiave) {
        return _authStoragePreferito().getItem(chiave);
    },
    setItem(chiave, valore) {
        const scelto = _authStoragePreferito();
        scelto.setItem(chiave, valore);
        const altro = scelto === window.localStorage ? window.sessionStorage : window.localStorage;
        altro.removeItem(chiave);
    },
    removeItem(chiave) {
        window.localStorage.removeItem(chiave);
        window.sessionStorage.removeItem(chiave);
    },
};

const SUPABASE_TIPO_CLIENT = (document.currentScript && document.currentScript.dataset.client) || '';
const _SUPABASE_OPZIONI_PER_TIPO = {
    app: { auth: { storage: AUTH_STORAGE_SESSIONE } },
    admin: {},
    pubblico: { auth: { persistSession: false, autoRefreshToken: false } },
};
if (!_SUPABASE_OPZIONI_PER_TIPO[SUPABASE_TIPO_CLIENT]) {
    console.error('[config/supabase.js] attributo data-client mancante o sconosciuto ("' + SUPABASE_TIPO_CLIENT + '"): uso le opzioni standard. Valori ammessi: app, admin, pubblico.');
}
// Le risposte che dicono un guasto del database arrivano all'admin da sole (ui/log-diagnostico.ui.js).
async function _supabaseFetch(indirizzo, opzioni) {
    const risposta = await fetch(indirizzo, opzioni);
    if (!risposta.ok) window.avvisaErroreDatabase?.(indirizzo, risposta.clone());
    return risposta;
}
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { ..._SUPABASE_OPZIONI_PER_TIPO[SUPABASE_TIPO_CLIENT], global: { fetch: _supabaseFetch } });

// Per le pagine pubbliche, che girano senza accesso: il token di chi è entrato nel sito da questo browser. Vale un'ora: se
// è scaduto lo rinnova un client con la memoria del sito, che lo risalva (quello vecchio non varrebbe più nemmeno per il sito).
async function accessoSalvato() {
    try {
        const sessione = JSON.parse(AUTH_STORAGE_SESSIONE.getItem(supabaseClient.auth.storageKey));
        if (sessione.expires_at * 1000 > Date.now() + 10000) return sessione.access_token;
        const delSito = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { storage: AUTH_STORAGE_SESSIONE, autoRefreshToken: false, detectSessionInUrl: false } });
        const { data } = await delSito.auth.getSession();
        return data.session ? data.session.access_token : null;
    } catch (_) { return null; }
}

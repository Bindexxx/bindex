// Registro degli ultimi eventi ed errori della pagina, per chi segnala un Caterpie. È il primo script di ogni pagina.
// Sul sito pubblicato i guasti arrivano anche da soli all'admin, nella scheda Segnalazioni (sql/220): che cosa si è rotto,
// dove e con quale browser. Mai a chi: la richiesta parte senza accesso.

const LOG_DIAGNOSTICO_MAX = 200;
let _logDiagnosticoBuffer = [];

function _logDiagnosticoPagina() {
    if (location.pathname.includes('/akinator/')) return 'ricerca carte';
    if (document.querySelector('.view-section')) return document.querySelector('.phone-detail-open .view-section.active')?.id || 'home';
    return location.pathname.split('/').pop() || 'index.html';
}

function _logDiagnosticoAggiungi(livello, messaggio, extra) {
    try {
        _logDiagnosticoBuffer.push({
            livello,
            messaggio: String(messaggio || '').slice(0, 2000),
            pagina: _logDiagnosticoPagina(),
            quando: new Date().toISOString(),
            extra: extra || null,
        });
        if (_logDiagnosticoBuffer.length > LOG_DIAGNOSTICO_MAX) _logDiagnosticoBuffer.shift();
    } catch (_) {   }
}

const _consoleErrorOriginale = console.error.bind(console);
console.error = function (...args) {
    _consoleErrorOriginale(...args);
    const testo = args.map(a => {
        if (a instanceof Error) return (a.stack || a.message);
        if (typeof a === 'object') { try { return JSON.stringify(a); } catch (_) { return String(a); } }
        return String(a);
    }).join(' ');
    _logDiagnosticoAggiungi('errore', testo);
    // uno sbaglio del codice che un catch ha preso: il sito va avanti, ma qualcosa non si è visto
    const sbaglio = args.find(a => a instanceof Error && /^(Type|Reference|Range|Syntax)Error$/.test(a.name));
    if (sbaglio) avvisaErrore(_erroreTesto(sbaglio), sbaglio.stack);
};

window.addEventListener('error', (evt) => {
    const file = evt.target;
    if (file && file !== window) {      // un file che non si è caricato; le immagini hanno già il loro rimedio
        if (file.tagName === 'SCRIPT' || file.tagName === 'LINK') _erroreFileMancato(file.src || file.href);
        return;
    }
    _logDiagnosticoAggiungi('js_non_gestito', evt.message, {
        file: evt.filename, riga: evt.lineno, colonna: evt.colno,
        stack: evt.error && evt.error.stack ? evt.error.stack.slice(0, 1500) : null,
    });
    avvisaErrore(evt.error ? _erroreTesto(evt.error) : evt.message, (evt.error && evt.error.stack) || `${evt.filename}:${evt.lineno}:${evt.colno}`);
}, true);

window.addEventListener('unhandledrejection', (evt) => {
    const motivo = evt.reason;
    _logDiagnosticoAggiungi('promise_non_gestita',
        motivo instanceof Error ? motivo.message : String(motivo),
        { stack: motivo instanceof Error && motivo.stack ? motivo.stack.slice(0, 1500) : null });
    avvisaErrore(_erroreTesto(motivo), motivo && motivo.stack);
});

function _logDiagnosticoTesto(limite = 40) {
    if (_logDiagnosticoBuffer.length === 0) return '(nessun evento registrato in questa sessione)';
    return _logDiagnosticoBuffer.slice(-limite).map(e =>
        `[${e.quando}] (${e.livello}, pagina "${e.pagina}") ${e.messaggio}${e.extra && e.extra.stack ? '\n    ' + e.extra.stack.split('\n').slice(0, 3).join('\n    ') : ''}`
    ).join('\n\n');
}

function _logDiagnosticoInfoDispositivo() {
    return `Pagina: ${_logDiagnosticoPagina()}\n` +
        `Browser: ${navigator.userAgent}\n` +
        `Schermo: ${window.innerWidth}×${window.innerHeight}\n` +
        `URL: ${window.location.href}\n` +
        `Data: ${new Date().toLocaleString('it-IT')}`;
}

// ── L'avviso automatico ─────────────────────────────────────────────────────────────────────────────
const ERRORI_AVVISI_MAX = 5;           // per pagina aperta
const ERRORI_ATTESA_MS = 2000;         // per capire se prima è mancato un file
const _erroriAvvisati = new Set();
let _erroriFileMancato = false;        // un file non è arrivato: quello che si rompe dopo è una conseguenza
// Rete assente, richieste annullate e codice aggiunto dal browser non sono guasti del sito.
const _ERRORI_DA_IGNORARE = /failed to fetch|fetch failed|networkerror|load failed|network request failed|connection was lost|abort|resizeobserver loop|^script error/i;

function _erroreTesto(e) {
    if (!e || !e.message) return String(e || '');
    return (e.name && e.name !== 'Error' ? e.name + ': ' : '') + e.message;
}

// Senza indirizzi interi, codici dei link, id, email e pezzi dei dati che non si leggevano.
function _errorePulito(testo) {
    return String(testo || '').split(location.origin).join('')
        .replace(/[?#][^\s:)'"]*/g, '')
        .replace(/,? ?(\.\.\.)?"[\s\S]*"(\.\.\.)? is not valid JSON/, ' (JSON non valido)')
        .replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, '(id)')
        .replace(/[\w.+-]+@[\w-]+\.[\w.]{2,}/g, '(email)')
        .replace(/[\w-]{40,}/g, '(codice)');
}

function avvisaErrore(messaggio, stack, conseguenza = true) {
    const testo = _errorePulito(messaggio).slice(0, 300);
    if (!testo || _ERRORI_DA_IGNORARE.test(testo) || _erroriAvvisati.has(testo) || _erroriAvvisati.size >= ERRORI_AVVISI_MAX) return;
    const righe = String(stack || '').split('\n').filter(r => /:\d+:\d+/.test(r));
    if (stack && !(righe[0] || '').includes(location.origin)) return;      // codice di un'estensione del browser
    _erroriAvvisati.add(testo);
    const pagina = _logDiagnosticoPagina();
    setTimeout(() => {
        const versione = document.querySelector('meta[name="versione-sito"]')?.content;     // c'è solo sul sito pubblicato
        if (!versione || (conseguenza && _erroriFileMancato)) return;
        _erroreManda({
            p_messaggio: testo, p_dove: righe.slice(0, 5).map(r => _errorePulito(r.trim())).join('\n'),
            p_pagina: pagina, p_browser: navigator.userAgent, p_versione: versione,
        });
    }, ERRORI_ATTESA_MS);
}

function _erroreManda(dati) {
    if (typeof SUPABASE_URL === 'undefined') {       // la ricerca carte sta dentro l'app
        try { if (window.parent !== window) window.parent._erroreManda(dati); } catch (_) {   }
        return;
    }
    fetch(SUPABASE_URL + '/rest/v1/rpc/segnala_errore', {
        method: 'POST', keepalive: true, body: JSON.stringify(dati),
        headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
    }).catch(() => {   });
}

// Un file del sito che manca davvero si avvisa; se era la rete no.
function _erroreFileMancato(indirizzo) {
    if (!String(indirizzo).startsWith(location.origin)) return;
    _erroriFileMancato = true;
    fetch(indirizzo, { method: 'HEAD', cache: 'no-store' })
        .then(r => { if (r.status === 404) avvisaErrore('File mancante: ' + indirizzo, '', false); })
        .catch(() => {   });
}

// Le risposte del database che dicono un guasto (tempo scaduto, funzione o colonna che manca, permesso tolto), viste da
// config/supabase.js. Le altre, come un nome già usato, le gestisce chi ha fatto la domanda.
const _DATABASE_GUASTO = /^(PGRST(10[028]|2)|21|22|23502|42|5[3-8]|XX)/;
const _DATABASE_NON_ATTIVI = new Set(['riscatta_codice', 'codici_riscattati']);      // sql/102 non è attivo, per scelta
async function avvisaErroreDatabase(indirizzo, risposta) {
    const { code, message } = await risposta.json().catch(() => ({}));
    const codice = String(code || risposta.status), testo = String(message || '');
    const [, servizio, , ...pezzi] = new URL(indirizzo.url || indirizzo, location.href).pathname.split('/');
    const nome = servizio === 'rest' ? pezzi.pop() : servizio === 'storage' ? servizio : servizio + ' ' + pezzi[0];
    // 22P02: un link sbagliato. Le regole di accesso che dicono di no fanno il loro lavoro.
    if (_DATABASE_NON_ATTIVI.has(nome) || codice === '22P02' || /row-level security/.test(testo)) return;
    if (risposta.status >= 500 || _DATABASE_GUASTO.test(codice)) avvisaErrore(`Database, ${nome}: ${codice} ${testo}`.trim());
}

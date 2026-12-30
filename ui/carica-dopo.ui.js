// File che non servono per aprire l'app (l'Inserimento: ricerca carte, righe, import CSV). In
// index.html sono segnati type="dopo/inserimento": il browser li salta, e si caricano da qui nello
// stesso ordine quando la home è ferma, o subito se apri una pagina che li usa.

const _dopoCaricati = new Set();   // file già caricati: riprovando non si caricano due volte
let _dopoInCorso = null;
let _dopoAvviato = false;

function _dopoCaricaFile(src) {
    return new Promise((ok, ko) => {
        const s = document.createElement('script');
        s.src = src;
        s.async = false;               // si scaricano insieme, si eseguono in ordine
        s.onload = () => { _dopoCaricati.add(src); ok(); };
        s.onerror = () => { s.remove(); ko(new Error('non caricato: ' + src)); };
        document.head.appendChild(s);
    });
}

// Pronto quando ci sono tutti. Se la rete manca avvisa, e la volta dopo riprova quelli mancanti.
function caricaInserimento(silenzioso) {
    if (!_dopoInCorso) {
        const mancanti = [...document.querySelectorAll('script[type="dopo/inserimento"]')].map(s => s.getAttribute('src')).filter(s => !_dopoCaricati.has(s));
        _dopoInCorso = Promise.all(mancanti.map(_dopoCaricaFile)).then(() => {
            if (!_dopoAvviato) {
                _dopoAvviato = true;
                if (!restoreEntryDraft()) initEntryTable();   // la bozza di prima, o righe vuote
                initEntryTableSealed();
            }
            return true;
        });
        _dopoInCorso.catch(() => { _dopoInCorso = null; });
    }
    return _dopoInCorso.catch(e => {
        console.error('[carica dopo]', e.message);
        if (!silenzioso) mostraAvviso('❌ Non riesco a caricare questa pagina. Controlla la connessione e riprova.');
        return false;
    });
}

window.addEventListener('load', () => {
    const avvia = () => caricaInserimento(true);
    setTimeout(() => { if ('requestIdleCallback' in window) requestIdleCallback(avvia, { timeout: 4000 }); else avvia(); }, 2500);
});

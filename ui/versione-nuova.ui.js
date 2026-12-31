// Una pagina lasciata aperta continua a usare il codice con cui è stata aperta, anche dopo una pubblicazione.
// Ogni tanto, e quando ci si torna sopra, confronta la sua versione (il <meta> di tools/versiona_file.py) con
// quella di sw.js, che il service worker non tiene mai in cache. Fuori dal sito pubblicato non fa niente.

const _VERSIONE_OGNI_MS = 5 * 60 * 1000;
const _VERSIONE_MINIMO_MS = 60 * 1000;
const _VERSIONE_RICARICATA = 'bindexVersioneRicaricata';
let _versioneControllataIl = Date.now();
let _versioneAvvisata = '';

// Appena pubblicato, per qualche minuto GitHub Pages può dare ancora la pagina di prima: non si richiede subito.
function _versioneAppenaRicaricata(online) {
    try {
        const [versione, quando] = (sessionStorage.getItem(_VERSIONE_RICARICATA) || '').split('|');
        return versione === online && Date.now() - quando < 10 * 60 * 1000;
    } catch (_) { return false; }
}

async function versioneControlla() {
    const meta = document.querySelector('meta[name="versione-sito"]');
    if (!meta || document.hidden || Date.now() - _versioneControllataIl < _VERSIONE_MINIMO_MS) return;
    _versioneControllataIl = Date.now();
    let online = '';
    try {
        const risposta = await fetch('sw.js?' + Date.now(), { cache: 'no-store' });
        if (risposta.ok) online = (/const VERSIONE = '([0-9a-f]+)'/.exec(await risposta.text()) || [])[1];
    } catch (_) { return; }
    if (!online || online === meta.content || online === _versioneAvvisata || _versioneAppenaRicaricata(online)) return;
    _versioneAvvisata = online;
    avvisoFisso('versione', 'È uscita una versione nuova di Bindex: ricarica quando hai finito.', {
        tipo: 'info', chiudibile: true,
        azione: {
            etichetta: 'Ricarica',
            fn: () => {
                try { sessionStorage.setItem(_VERSIONE_RICARICATA, online + '|' + Date.now()); } catch (_) {   }
                location.reload();
            },
        },
    });
}

setInterval(versioneControlla, _VERSIONE_OGNI_MS);
window.addEventListener('focus', versioneControlla);
document.addEventListener('visibilitychange', versioneControlla);

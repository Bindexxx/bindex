// Funzioni di formattazione e sicurezza comuni a tutte le pagine.

let _formatoEuroDueDecimali = null;
function formattaEuro(v) {
    if (!_formatoEuroDueDecimali) _formatoEuroDueDecimali = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' });
    return _formatoEuroDueDecimali.format(Number(v) || 0) + ' €';
}

let _formatoEuroIntero = null;
function formattaEuroTondo(v) {
    if (!_formatoEuroIntero) _formatoEuroIntero = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0, useGrouping: 'always' });
    return _formatoEuroIntero.format(Math.round(Number(v) || 0)) + ' €';
}
function formattaEuroVariazione(v) {
    const n = Number(v) || 0;
    if (Math.abs(n) < 0.005) return formattaEuro(0);
    return (n > 0 ? '+' : '−') + formattaEuro(Math.abs(n));
}

// Le tendine di carte e sealed, nell'ordine in cui si vedono.
const LINGUE_CARTE = ['IT', 'EN', 'DE', 'FR', 'ES', 'PT', 'JP', 'KOR', 'CHN', 'CHN-T', 'IND', 'THAI', 'RU'];
const CONDIZIONI_CARTE = ['MT', 'NM+', 'NM', 'NM-', 'EX+', 'EX', 'EX-', 'GD+', 'GD', 'GD-', 'LP+', 'LP', 'LP-', 'PL+', 'PL', 'PL-', 'PO+', 'PO'];
const INTEGRITA_PACKAGING_OPZIONI = [
    { value: 'sigillato_integro', label: 'Sigillato integro' },
    { value: 'sigillo_danneggiato', label: 'Sigillo danneggiato' },
    { value: 'confezione_danneggiata', label: 'Confezione danneggiata' },
    { value: 'aperto_non_sealed', label: 'Aperto (non sealed)' },
];

// "1 carta", "12 carte"
function numeroDi(n, uno, piu) {
    return `${n} ${n === 1 ? uno : piu}`;
}

// Quante copie, e quanto valgono: carte e sealed dell'app hanno sempre qty e price in numero.
function copieDi(lista) {
    return lista.reduce((t, x) => t + x.qty, 0);
}
function valoreDi(lista) {
    return lista.reduce((t, x) => t + x.price * x.qty, 0);
}

// Un importo scritto a mano, in numero: «12,50», «12.5», «1.250», «1.250,50 €», «1,250.50». null se non è un numero.
// Con un punto solo, seguito da tre cifre, il punto separa le migliaia.
function euroDaTesto(testo) {
    let s = String(testo == null ? '' : testo).replace(/[\s€]/g, '');
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g, '').replace(',', '.');
    else if (s.includes(',')) s = s.replace(/,/g, '');
    else if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    return /^\d*\.?\d*$/.test(s) && /\d/.test(s) ? Number(s) : null;
}

// Perché un accesso è stato rifiutato.
function messaggioErroreAccesso(error) {
    if (error.message === 'Invalid login credentials') return 'Nome utente o password errati.';
    if (error.code === 'user_banned') return 'Il tuo account è sospeso o disattivato: scrivi a chi gestisce Bindex.';
    return error.message;
}

function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str == null ? '' : String(str);
    return div.innerHTML.replace(/"/g, '&quot;');
}

function escapeJsAttr(str) {
    return String(str == null ? '' : str)
        .replace(/\\/g, '\\\\')
        .replace(/'/g, "\\'")
        .replace(/\r\n|\r|\n/g, '\\n')
        .replace(/\u2028/g, '\\u2028')
        .replace(/\u2029/g, '\\u2029')
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

// Perché una lettura o un salvataggio non è riuscito, detto a chi usa il sito: senza un codice (o uno stato, per i file)
// è la rete che manca.
function motivoErrore(error) {
    return error.code || error.status ? error.message : 'controlla la connessione';
}

// Finché un lavoro non è finito, un altro con la stessa chiave non parte: due tocchi veloci non salvano due volte.
const _lavoriInCorso = new Set();
function eInCorso(chiave) {
    return _lavoriInCorso.has(chiave);
}
async function unoPerVolta(chiave, lavoro) {
    if (_lavoriInCorso.has(chiave)) return;
    _lavoriInCorso.add(chiave);
    try {
        await lavoro();
    } finally {
        _lavoriInCorso.delete(chiave);
    }
}

// Copia un testo e lo dice sul pulsante, per un attimo. Il pulsante torna com'era prima del primo tocco: con due tocchi
// veloci il secondo trova già scritto «Copiato!».
const _pulsantiCopiati = new Map();      // pulsante → { prima, timer }
async function copiaDalPulsante(testo, pulsante, fatto = '<i class="fa-solid fa-check"></i> Copiato!') {
    try { await navigator.clipboard.writeText(testo); }
    catch (_) { copiaAMano(testo); return; }
    const gia = _pulsantiCopiati.get(pulsante), prima = gia ? gia.prima : pulsante.innerHTML;
    if (gia) clearTimeout(gia.timer);
    pulsante.innerHTML = fatto;
    _pulsantiCopiati.set(pulsante, { prima, timer: setTimeout(() => { pulsante.innerHTML = prima; _pulsantiCopiati.delete(pulsante); }, 1800) });
}

// Il browser non lascia scrivere negli appunti: il testo si mostra, da copiare a mano.
function copiaAMano(testo, titolo = 'Copia il testo') {
    if (typeof chiediTesto !== 'function') { alert(testo); return; }      // pagine pubbliche
    chiediTesto({ titolo, testo: 'Selezionalo e copialo:', valore: testo, multiriga: testo.includes('\n'), conferma: 'Fatto', annulla: 'Chiudi' });
}

// Gli identificativi che arrivano dall'indirizzo della pagina si controllano prima di usarli.
function eUuid(valore) {
    return /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(String(valore == null ? '' : valore));
}

function urlEsternoSicuro(url) {
    if (url == null) return null;
    const valore = String(url).trim();
    if (!valore || valore === '#') return null;
    let indirizzo;
    try {
        indirizzo = new URL(valore);
    } catch (_) {
        return null;
    }
    if (indirizzo.protocol !== 'http:' && indirizzo.protocol !== 'https:') return null;
    return escapeHtml(indirizzo.href);
}

// Reverse holo e prima edizione, scritte da Cardmarket nel link della carta.
function variantiDaLink(link) {
    let p;
    try { p = new URL(link).searchParams; } catch (_) { return ''; }
    return [p.get('isReverseHolo') === 'Y' && 'Reverse holo', p.get('isFirstEd') === 'Y' && 'Prima edizione'].filter(Boolean).join(' · ');
}

function _urlImmagineSicura(url) {
    return String(url).replace(/"/g, '&quot;');
}

// Le foto che non sono nostre passano da images.weserv.nl, che le rimpicciolisce. Se non risponde si prendono
// dall'archivio di partenza, quando la Content-Security-Policy lo ammette (Cardmarket rifiuta gli altri siti).
const _ARCHIVI_FOTO = ['assets.tcgdex.net', 'images.pokemontcg.io', 'images.scrydex.com'];
let _fotoRecuperate = 0;        // di fila: dalla terza si va subito all'archivio, finché images.weserv.nl non torna

document.addEventListener('error', (evento) => {
    const foto = evento.target;
    if (!(foto instanceof HTMLImageElement)) return;
    if (foto.src.startsWith('https://images.weserv.nl/')) {
        const partenza = new URL(new URL(foto.src).searchParams.get('url'));
        if (_ARCHIVI_FOTO.includes(partenza.hostname)) {
            evento.stopPropagation();       // l'onerror della foto la toglierebbe
            foto.src = partenza.href;
            return;
        }
    }
    // La foto non c'è: data-se-manca="togli", "nascondi" o la classe da dare al riquadro che la contiene.
    const cosa = foto.dataset.seManca;
    if (cosa === 'togli') foto.remove();
    else if (cosa === 'nascondi') foto.style.display = 'none';
    else if (cosa) foto.parentNode.classList.add(cosa);
}, true);

document.addEventListener('load', (evento) => {
    if (!(evento.target instanceof HTMLImageElement)) return;
    const host = evento.target.src.split('/')[2];
    if (host === 'images.weserv.nl') _fotoRecuperate = 0;
    else if (_ARCHIVI_FOTO.includes(host)) _fotoRecuperate++;
}, true);

function _urlImmagineVisualizzabile(immagine, larghezza) {
    if (!immagine) return null;
    const valore = String(immagine).trim();

    if (/^data:image\/(png|jpe?g|gif|webp|avif);base64,[A-Za-z0-9+/=\s]+$/i.test(valore)) {
        return _urlImmagineSicura(valore);
    }

    let indirizzo;
    try {
        indirizzo = new URL(valore);
    } catch (_) {
        return null;
    }
    if (indirizzo.protocol !== 'http:' && indirizzo.protocol !== 'https:') return null;

    const host = indirizzo.hostname.toLowerCase();
    if (indirizzo.protocol === 'https:' && (host === 'supabase.co' || host.endsWith('.supabase.co'))) {
        return _urlImmagineSicura(indirizzo.href);
    }
    if (_fotoRecuperate >= 3 && _ARCHIVI_FOTO.includes(host)) return _urlImmagineSicura(indirizzo.href);

    return _urlImmagineSicura(`https://images.weserv.nl/?url=${encodeURIComponent(indirizzo.href)}&w=${larghezza || 64}`);
}

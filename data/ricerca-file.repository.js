// File per la ricerca delle carte nell'Inserimento (16/12/2026, fase 2B).
// Non sono chiamate a Supabase: sono file fissi pubblicati con il sito in ricerca/, preparati dal
// catalogo (tools/prepara_ricerca_bindex.py). Nessuna lettura su Turso.
// versione.json si chiede sempre alla rete; gli altri file hanno ?v=<data del catalogo>-<versione
// della preparazione>: il service worker li tiene in cache finché non cambia uno dei due. La finestra
// "Trova la carta" (akinator/index.html) usa gli stessi indirizzi: i file si scaricano una volta sola.

let _ricercaFilePromessa = null;
let _ricercaFileVersione = '';

async function _ricercaFileScarica(nome, versione, tipo) {
    const r = await fetch('ricerca/' + nome + '?v=' + encodeURIComponent(versione));
    if (!r.ok) throw new Error('ricerca/' + nome + ': HTTP ' + r.status);
    if (tipo === 'json') return r.json();
    let byte = new Uint8Array(await r.arrayBuffer());
    // compresso con gzip, a meno che il server non l'abbia già decompresso
    if (byte[0] === 0x1f && byte[1] === 0x8b) {
        const flusso = new Blob([byte]).stream().pipeThrough(new DecompressionStream('gzip'));
        byte = new Uint8Array(await new Response(flusso).arrayBuffer());
    }
    return byte.buffer.byteLength === byte.byteLength ? byte.buffer : byte.slice().buffer;
}

// { versione, indice: ArrayBuffer, terne, specie, espansioni } oppure null se i file non ci sono.
function ricercaFileCarica() {
    if (_ricercaFilePromessa) return _ricercaFilePromessa;
    _ricercaFilePromessa = (async () => {
        const rv = await fetch('ricerca/versione.json', { cache: 'no-cache' });
        if (!rv.ok) throw new Error('ricerca/versione.json: HTTP ' + rv.status);
        const v = await rv.json();
        const versione = [v.generated, v.preparazione].filter(Boolean).join('-');
        _ricercaFileVersione = versione;
        const [indice, terne, specie, espansioni] = await Promise.all([
            _ricercaFileScarica('indice.bin.gz', versione, 'bin'),
            _ricercaFileScarica('terne.json', versione, 'json'),
            _ricercaFileScarica('specie.json', versione, 'json'),
            _ricercaFileScarica('espansioni.json', versione, 'json'),
        ]);
        return { versione, indice, terne, specie, espansioni };
    })().catch(e => {
        console.warn('[ricerca carte] file del catalogo non disponibili, resta la ricerca di sempre:', e.message);
        _ricercaFilePromessa = null;
        return null;
    });
    return _ricercaFilePromessa;
}

// Dettagli del catalogo per le carte di un'espansione dell'indice (n = posizione nel dizionario "set"):
// { <numero interno della carta>: [voci] }. null se il file non c'è.
const _ricercaDettagliCache = new Map();
function ricercaFileDettagli(n) {
    const chiave = String(n);
    if (!_ricercaDettagliCache.has(chiave)) {
        _ricercaDettagliCache.set(chiave, fetch('ricerca/dettagli/' + encodeURIComponent(chiave) + '.json?v=' + encodeURIComponent(_ricercaFileVersione))
            .then(r => (r.ok ? r.json() : null))
            .catch(() => null)
            .then(d => { if (!d) _ricercaDettagliCache.delete(chiave); return d; }));
    }
    return _ricercaDettagliCache.get(chiave);
}

// Foto reali delle carte (fronte, retro, difetti): funzioni pure.

const FOTO_ETICHETTE = {
    angolo: 'Angolo', bordo: 'Bordo', graffio: 'Graffio',
    centratura: 'Centratura', stampa: 'Stampa', altro: 'Altro',
};

function fotoRealeUrl(storagePath) {
    if (!storagePath) return '';
    const percorso = String(storagePath).split('/').map(encodeURIComponent).join('/');
    return `${SUPABASE_URL}/storage/v1/object/public/foto-carte/${percorso}`;
}

function fotoRealeNome(f) {
    if (!f) return '';
    if (f.tipo === 'fronte') return 'Fronte';
    if (f.tipo === 'retro') return 'Retro';
    return FOTO_ETICHETTE[f.etichetta] || 'Dettaglio';
}

function fotoRealiOrdina(foto) {
    const peso = { fronte: 0, retro: 1, difetto: 2 };
    return (foto || []).slice().sort((a, b) =>
        (peso[a.tipo] ?? 3) - (peso[b.tipo] ?? 3) || String(a.creato_il || '').localeCompare(String(b.creato_il || '')));
}

function fotoRealiStripHtml(foto) {
    const lista = fotoRealiOrdina(foto);
    if (!lista.length) return '';
    const miniature = lista.map(f => {
        const url = fotoRealeUrl(f.storage_path);
        const nome = fotoRealeNome(f);
        return `<button type="button" class="fr-mini" data-clic="fotoGrande" data-arg="${escapeHtml(url)}" data-nome="${escapeHtml(nome)}" aria-label="Apri la foto: ${escapeHtml(nome)}">
            <img src="${escapeHtml(url)}" alt="" loading="lazy" data-se-manca="fr-mini-rotta">
            <span>${escapeHtml(nome)}</span></button>`;
    }).join('');
    return `<div class="fr-sezione">
        <div class="fr-titolo"><i class="fa-solid fa-camera"></i> Foto reali di questa copia · ${lista.length}</div>
        <div class="fr-striscia">${miniature}</div></div>`;
}

function apriFotoRealeGrande(url, titolo) {
    chiudiFotoRealeGrande();
    const velo = document.createElement('div');
    velo.id = 'frVisore';
    velo.className = 'fr-visore';
    velo.innerHTML = `<div class="fr-visore-testa"><span>${escapeHtml(titolo || '')}</span>
        <button type="button" data-clic="chiudiFotoGrande" aria-label="Chiudi"><i class="fa-solid fa-xmark"></i></button></div>
        <img src="${escapeHtml(url)}" alt="${escapeHtml(titolo || 'Foto')}">`;
    velo.addEventListener('click', (e) => { if (e.target === velo) chiudiFotoRealeGrande(); });
    document.addEventListener('keydown', _frSuTasto);
    document.body.appendChild(velo);
}
function _frSuTasto(e) { if (e.key === 'Escape') chiudiFotoRealeGrande(); }
function chiudiFotoRealeGrande() {
    const v = document.getElementById('frVisore');
    if (v) v.remove();
    document.removeEventListener('keydown', _frSuTasto);
}
registraAzioni({
    // il clic si ferma qui: nell'app la miniatura sta dentro riquadri che si cliccano
    fotoGrande: (url, miniatura, evento) => { evento.stopPropagation(); apriFotoRealeGrande(url, miniatura.dataset.nome); },
    chiudiFotoGrande: () => chiudiFotoRealeGrande(),
});

// Una foto scelta o scattata (File, Blob o canvas), pronta da disegnare e già dritta.
async function _fotoApri(sorgente) {
    if (sorgente instanceof HTMLCanvasElement) return sorgente;
    try { return await createImageBitmap(sorgente, { imageOrientation: 'from-image' }); } catch (_) {   }
    const indirizzo = URL.createObjectURL(sorgente), foto = new Image();
    foto.src = indirizzo;
    try { await foto.decode(); return foto; }
    catch (_) { throw new Error('Questa foto ha un formato che il sito non riesce a leggere (capita con quelle HEIC degli iPhone). Su iPhone: Impostazioni → Fotocamera → Formati → "Più compatibile", poi riprova.'); }
    finally { URL.revokeObjectURL(indirizzo); }
}

// Un pezzo della foto (x, y, w, h) in un file largo × alto.
function _fotoDisegna(foto, [x, y, w, h], larga, alta, tipo, qualita) {
    const c = document.createElement('canvas');
    c.width = larga; c.height = alta;
    c.getContext('2d').drawImage(foto, x, y, w, h, 0, 0, larga, alta);
    if (foto.close) foto.close();
    return new Promise((ok, ko) => c.toBlob(b => b ? ok(b) : ko(new Error('Conversione della foto non riuscita')), tipo, qualita));
}

// Intera, rimpicciolita se supera latoMax.
async function fotoComprimi(sorgente, latoMax = 1600, qualita = 0.85) {
    const foto = await _fotoApri(sorgente), { width: w, height: h } = foto;
    const scala = Math.min(1, latoMax / Math.max(w, h));
    return _fotoDisegna(foto, [0, 0, w, h], Math.max(1, Math.round(w * scala)), Math.max(1, Math.round(h * scala)), 'image/jpeg', qualita);
}

// Ritagliata al centro, per riempire larga × alta.
async function fotoRitaglia(sorgente, larga, alta, tipo) {
    const foto = await _fotoApri(sorgente), { width, height } = foto;
    const scala = Math.max(larga / width, alta / height), w = larga / scala, h = alta / scala;
    return _fotoDisegna(foto, [(width - w) / 2, (height - h) / 2, w, h], larga, alta, tipo, 0.85);
}

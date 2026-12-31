// I comandi scritti nell'HTML senza codice: la Content-Security-Policy delle pagine non esegue onclick="…" e simili,
// così uno script infilato in un nome o in una nota non parte. Nel testo c'è solo il nome di quello che si fa:
//   data-clic="nome"     al clic, e con Invio o la barra spaziatrice (utils/tastiera.js)
//   data-cambia="nome"   quando cambia una scelta
//   data-scrivi="nome"   a ogni lettera scritta
//   data-arg="…"         un dato da passare, se serve
// Il nome si registra con registraAzioni({ nome: (arg, elemento, evento) => … }).
// Vale l'elemento più vicino: in una finestra che si chiude cliccando fuori il riquadro ha data-clic="niente".
const _AZIONI = new Map([['niente', () => {}]]);

function registraAzioni(azioni) {
    for (const [nome, fn] of Object.entries(azioni)) _AZIONI.set(nome, fn);
}

function _azioneEsegui(evento, attributo, vecchio) {
    const el = evento.target.closest && evento.target.closest(`[${attributo}], [${vecchio}]`);
    const nome = el && !el.disabled && el.getAttribute(attributo);
    if (!nome) return;
    const fn = _AZIONI.get(nome);
    if (fn) fn(el.dataset.arg, el, evento);
    else console.error('[azioni] nome non registrato:', nome);
}

// In cattura: l'app ha ancora gli onclick, e i suoi riquadri fermano il clic prima che arrivi al documento.
document.addEventListener('click', (e) => _azioneEsegui(e, 'data-clic', 'onclick'), true);
document.addEventListener('change', (e) => _azioneEsegui(e, 'data-cambia', 'onchange'), true);
document.addEventListener('input', (e) => _azioneEsegui(e, 'data-scrivi', 'oninput'), true);

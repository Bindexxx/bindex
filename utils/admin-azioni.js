// Click e scelte del pannello admin senza script dentro l'HTML: la CSP di admin.html non li esegue.
// Nel testo si scrive data-clic="nome" o data-cambia="nome", con data-arg="…" se serve; il nome si
// registra qui sotto con adminAzioni({ nome: (arg, elemento, evento) => … }).
const _ADMIN_AZIONI = new Map();

function adminAzioni(azioni) {
    for (const [nome, fn] of Object.entries(azioni)) _ADMIN_AZIONI.set(nome, fn);
}

function _adminAzioneEsegui(evento, attributo) {
    const el = evento.target.closest && evento.target.closest(`[${attributo}]`);
    if (!el || el.disabled) return;
    const fn = _ADMIN_AZIONI.get(el.getAttribute(attributo));
    if (fn) fn(el.dataset.arg, el, evento);
    else console.error('[admin] azione non registrata:', el.getAttribute(attributo));
}

document.addEventListener('click', (e) => _adminAzioneEsegui(e, 'data-clic'));
document.addEventListener('change', (e) => _adminAzioneEsegui(e, 'data-cambia'));

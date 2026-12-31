// sealed.html: la pagina dei sealed di prima, che manda allo Scaffale Scambio di chi ha mandato il link.
(function () {
    const params = new URLSearchParams(window.location.search);
    const tema = params.get('tema');
    if (tema === 'verde' || tema === 'pokemon') document.body.classList.add('theme-' + tema);
    if (params.get('scuro') === '1') document.body.classList.add('dark-mode');
})();

(async function () {
    const params = new URLSearchParams(window.location.search);
    const testo = document.getElementById('spostataTesto');
    const link = document.getElementById('spostataLink');
    const owner = params.get('u');
    const fallback = 'I prodotti sealed condivisi ora si trovano nello Scaffale Scambio. Chiedi a chi ti ha mandato il link di inviartene uno aggiornato.';
    if (!owner) { testo.textContent = fallback; return; }
    try {
        const { data, error } = await pubblicoScaffaleScambioDaOwner(owner);
        if (error || !data) { testo.textContent = fallback; return; }
        const url = new URL('scaffali-pubblico.html', window.location.href);
        url.searchParams.set('u', owner);
        url.searchParams.set('scaffale', data);
        ['tema', 'scuro'].forEach(k => { if (params.get(k)) url.searchParams.set(k, params.get(k)); });
        link.href = url.href;
        link.hidden = false;
        testo.textContent = 'I prodotti sealed condivisi ora si trovano nello Scaffale Scambio.';
    } catch (e) {
        console.error('[sealed spostata]', e);
        testo.textContent = fallback;
    }
})();

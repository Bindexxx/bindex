// Cornice delle pagine pubbliche.

registraAzioni({
    tornaSu: () => document.getElementById('phoneContenutoScorribile').scrollTo({ top: 0, behavior: 'smooth' }),
});

async function applicaColoreCorniceProprietario(ownerId) {
    if (!ownerId || typeof coloreCorniceProprietarioGet !== 'function' || typeof derivaVariabiliTema !== 'function') return;
    try {
        const { data, error } = await coloreCorniceProprietarioGet(ownerId);
        if (error || !data || !data.colore_principale || !data.colore_secondario) return;
        const scuro = document.body.classList.contains('dark-mode');
        const variabili = derivaVariabiliTema(data.colore_principale, data.colore_secondario, scuro);
        Object.entries(variabili).forEach(([nome, valore]) => {
            document.documentElement.style.setProperty(nome, valore);
        });
    } catch (e) {
        console.error('[colore cornice pubblica] lettura fallita, restano i colori da URL/default', e);
    }
}

// Si parte da qui: è l'ultimo script di binder-pubblico, wishlist e scaffali-pubblico. caricaCatalogo() è nel loro.
applicaTemaCondiviso();
(async () => {
    await caricaCatalogo();
    await applicaColoreCorniceProprietario(_ownerUserId);
    if (typeof CSBar !== 'undefined') CSBar.init({ pubblica: true });
})();

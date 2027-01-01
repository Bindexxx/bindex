// Le pagine dell'app: che cosa si carica aprendone una (apriDettaglioWidget, ui/paginainiziale-dettaglio.ui.js).

// Una voce per ogni sezione di index.html. Con le frecce, perché le funzioni stanno in file caricati dopo questo.
const PAGINE = {
    visualizzazione: () => apriPaginaCollezione(),
    inserimento: async () => {
        if (!(await caricaInserimento())) return;       // i suoi file arrivano dopo (ui/carica-dopo.ui.js)
        if (!_locationComuneCaricata) caricaSelectLocationComune();
        caricaCarteConProblemi();
        insFocusPrimoCampo();
    },
    prezzi: () => {
        if (!_locationCaricate) caricaListaLocationCheckbox();
        if (!_scaffaliSealedCaricati) caricaListaScaffaliCheckboxSealed();
        prezziCaricaControlli();
    },
    achievement: () => renderPaginaAchievement(),
    binder: () => apriWidgetBinders(),
    bustina: () => renderPaginaBustina(),
    chat: () => renderPaginaChat(),
    condividi: () => renderPaginaCondividi(),
    contributi: () => renderPaginaContributi(),
    dafare: () => renderPaginaDaFare(),
    doppioni: () => renderPaginaDoppioni(),
    foto: () => renderPaginaFoto(),
    impostazioni: () => _impostazioniTornaHub(),
    location: () => renderPaginaLocation(),
    match: () => renderPaginaMatch(),
    missioni: () => renderPaginaMissioni(),
    prezziagg: () => renderPaginaPrezziAggiornati(),
    primopiano: () => renderPaginaPrimoPiano(),
    richieste: () => apriPaginaRichieste(),
    scaffali: () => apriPaginaScaffali(),
    sealed: () => renderPaginaSealed(),
    set: () => renderPaginaSet(),
    shop: () => renderPaginaShop(),
    valore: () => renderPaginaValoreCollezione(),
    variazione: () => renderPaginaVariazioneValore(),
    wishlist: () => renderPaginaWishlist(),
};

const paginaAperta = (id) => document.getElementById(id).classList.contains('active');

// Al posto di un elenco che non si è potuto leggere: un errore non deve sembrare un elenco vuoto. riprova = il codice da rifare.
function nonLetto(cosa, riprova) {
    return `<div class="stato-vuoto"><i class="fa-solid fa-triangle-exclamation"></i><br>Non riesco a leggere ${cosa}: controlla la connessione e riprova.<br>
        <button type="button" class="btn-secondary" onclick="this.disabled = true; ${riprova}"><i class="fa-solid fa-rotate-right"></i> Riprova</button></div>`;
}

function handleChangelogClick() {
    changelogClicks++;
    if (changelogClicks >= 3) {
        document.getElementById('bulbasaurModal').style.display = 'flex';
        changelogClicks = 0;
    }
}

function closeBulbasaurModal() {
    document.getElementById('bulbasaurModal').style.display = 'none';
}

// Zoom con le dita permesso ovunque. Su iPhone e iPad Safari ingrandisce da solo la pagina quando
// si tocca un campo piccolo: lì maximum-scale=1 toglie solo quello, le dita funzionano lo stesso.
(function () {
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const meta = document.querySelector('meta[name="viewport"]');
    if (ios && meta && !/maximum-scale/.test(meta.content)) meta.content += ', maximum-scale=1.0';
})();

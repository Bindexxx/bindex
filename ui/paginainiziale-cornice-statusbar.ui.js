// Home: la cornice del telefono, lo spazio delle pagine, i suoni.

let _resizeCorniceTimeout = null;
function _gestisciResizeCornice() {
    clearTimeout(_resizeCorniceTimeout);
    _resizeCorniceTimeout = setTimeout(() => {
        if (document.body.classList.contains('phone-detail-open')) _posizionaContainerNelloSchermo();
        else homeRidisegna();
    }, 100);
}

// Lo spazio di una pagina: lo schermo del telefono sotto la barra di stato.
function _rettangoloPaginaSottoBarra() {
    const schermo = document.getElementById('phoneScreen'), r = schermo.getBoundingClientRect(), stile = getComputedStyle(schermo);
    const barra = document.querySelector('.csb-bar')?.getBoundingClientRect();
    const alto = barra && barra.height > 0 && barra.bottom > r.top && barra.bottom < r.top + r.height / 2 ? barra.bottom - r.top : 0;
    return {
        top: r.top + alto, left: r.left, width: r.width, height: r.height - alto,
        borderRadius: alto ? `0 0 ${stile.borderBottomRightRadius} ${stile.borderBottomLeftRadius}` : stile.borderRadius,
    };
}

function _posizionaContainerNelloSchermo() {
    const container = document.querySelector('.container'), r = _rettangoloPaginaSottoBarra();
    container.style.top = r.top + 'px';
    container.style.left = r.left + 'px';
    container.style.width = r.width + 'px';
    container.style.height = r.height + 'px';
    container.style.borderRadius = r.borderRadius;
    document.documentElement.style.setProperty('--sotto-barra', r.top + 'px');   // le finestre partono da qui
}

async function _aggiornaPokeballStatoEstensione() {
    const versione = await _chiediVersioneEstensione();
    document.getElementById('phoneScreen').classList.toggle('csb-solo-supabase', !versione);
}

let _phoneAudioCtx = null;
function _beep(frequenza, durataMs) {
    if (!prefSuoniWidgetGet()) return;
    try {
        _phoneAudioCtx = _phoneAudioCtx || new (window.AudioContext || window.webkitAudioContext)();
        const osc = _phoneAudioCtx.createOscillator();
        const gain = _phoneAudioCtx.createGain();
        osc.type = 'square';
        osc.frequency.value = frequenza;
        gain.gain.value = 0.025;
        osc.connect(gain);
        gain.connect(_phoneAudioCtx.destination);
        osc.start();
        gain.gain.exponentialRampToValueAtTime(0.0001, _phoneAudioCtx.currentTime + durataMs / 1000);
        osc.stop(_phoneAudioCtx.currentTime + durataMs / 1000 + 0.02);
    } catch (_) { /* senza suono */ }
}

function toggleSuoniWidgetHome() {
    prefSuoniWidgetSet(!prefSuoniWidgetGet());
    _beep(660, 60);
}

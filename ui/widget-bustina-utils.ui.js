// Bustina: la tessera, la finestra, la frase del giorno e il conto alla rovescia. L'apertura è in widget-bustina.ui.js.

// Di riserva: quelle vere stanno nell'archivio (bustinaFrasiUrl).
const _BUSTINA_FRASI_PRONTA = [
    'Catturando Snorlax...', 'Cercando il Pokéflauto...', 'Gettando via la Pietrastante...',
    'Consultando il Pokédex...', 'Svegliando uno Snorlax assonnato...', 'Lucidando le Medaglie...',
    'Ricaricando il Repellente...',
];
const _BUSTINA_FRASI_ATTESA = [
    'Snorlax sta ancora dormendo di traverso sul sentiero.',
    'Il Professor Oak è uscito a catturare qualche Pikachu.',
    'Le Pokéball sono in carica al Centro Pokémon.',
    'La Joy locale sta ancora controllando lo scorsoio.',
    'Team Rocket ha smarrito di nuovo la chiave del magazzino.',
    'Bill sta sistemando il suo PC di archiviazione.',
    'Un Voltorb dorme sopra il distributore di bustine.',
];

let _bustinaGiro = 0;           // cambia quando la finestra si apre e quando si chiude: chi aspettava una risposta da prima si ferma
let _bustinaDaVedere = null;    // la bustina appena aperta, finché non si sono viste tutte le sue carte
let _bustinaConto = null;       // il timer del conto alla rovescia

CATALOGO_WIDGET.bustina = {
    titolo: 'Bustina', icona: 'fa-gift', emblema: 'bustina',
    preview: async () => {
        const { data, error } = await bustinaStatoLeggi();
        if (error) throw error;
        if (data.giornaliera_disponibile) return { righe: ['Bustina pronta!'], stato: 'ok', dati: data };
        if (data.saldo_guadagnate > 0) return { righe: [`${numeroDi(data.saldo_guadagnate, 'bustina', 'bustine')} da aprire`], stato: 'ok', dati: data };
        return { righe: ['Torna domani'], dati: data };
    },
};

async function renderPaginaBustina() {
    const giro = ++_bustinaGiro, pagina = document.getElementById('bustinaContenuto');
    pagina.innerHTML = '<p class="pg-sotto">Caricamento…</p>';
    const { data, error } = await bustinaStatoLeggi();
    if (giro !== _bustinaGiro) return;
    if (error) {
        console.error('[bustina] stato:', error.message);
        pagina.innerHTML = nonLetto('le tue bustine', 'renderPaginaBustina()');
        return;
    }
    pagina.innerHTML = '';
    _bustinaCostruisci();
    document.getElementById('bustinaCutsceneOverlay').classList.add('aperto');
    _bustinaMostraStato(data);
}

// La pagina si chiude, con la ✕ o col tasto indietro, o se ne apre un'altra: si ferma tutto.
function bustinaFerma() {
    _bustinaGiro++;
    const finestra = document.getElementById('bustinaCutsceneOverlay');
    if (!finestra.classList.contains('aperto')) return;
    finestra.classList.remove('aperto');
    clearInterval(_bustinaConto);
    _bustinaFermaFilmato();
    if (_bustinaDaVedere) _bustinaAvvisaCarte(_bustinaDaVedere);
    _bustinaDaVedere = null;
}

// Finestra chiusa prima di vedere le carte: sono già sue e nessun'altra pagina le mostra.
function _bustinaAvvisaCarte({ carte }) {
    avvisoBreve(`Bustina aperta: hai trovato ${carte.map(c => c.nome).join(', ')}.`, { durata: 8000 });
}

function _bustinaMostraSchermata(id) {
    document.querySelectorAll('#bustinaCutsceneOverlay .bs-screen').forEach(s => s.classList.toggle('attiva', s.id === id));
}

function _bustinaMostraStato(stato) {
    const pronta = stato.giornaliera_disponibile || stato.saldo_guadagnate > 0, giro = _bustinaGiro;
    _bustinaMostraSchermata(pronta ? 'bustinaLoaderScreen' : 'bustinaCountdownScreen');
    const frase = document.getElementById(pronta ? 'bustinaPreloadText' : 'bustinaCountdownFrase');
    frase.innerText = '';
    _bustinaFrase(pronta).then(testo => { if (giro === _bustinaGiro && !frase.innerText) frase.innerText = testo; });

    clearInterval(_bustinaConto);
    if (pronta) {
        document.getElementById('bustinaPokeballWrap').className = 'bs-pokeball-wrap pronto';
        return;
    }
    document.getElementById('bustinaCdTotali').innerText = stato.aperte_totali;
    document.getElementById('bustinaCdGiorn').innerText = stato.aperte_giornaliere;
    document.getElementById('bustinaCdGuad').innerText = stato.aperte_guadagnate;
    document.getElementById('bustinaCdSaldo').innerText = stato.saldo_guadagnate;
    _bustinaContoAvvia();
}

async function _bustinaRileggiStato(giro) {
    if (giro !== _bustinaGiro) return;
    const { data, error } = await bustinaStatoLeggi();
    if (giro !== _bustinaGiro) return;
    if (error) setTimeout(() => _bustinaRileggiStato(giro), 30000);
    else _bustinaMostraStato(data);
}

// La frase del giorno: uguale per tutti e per tutto il giorno.
async function _bustinaFrase(pronta) {
    let frasi = null;
    try {
        const risposta = await fetch(bustinaFrasiUrl(pronta));
        if (risposta.ok) frasi = await risposta.json();
    } catch (e) { /* non arrivate: quelle di riserva */ }
    if (!Array.isArray(frasi) || !frasi.length) frasi = pronta ? _BUSTINA_FRASI_PRONTA : _BUSTINA_FRASI_ATTESA;
    const seme = [...MOTORE_MISSIONI.giornoDiRoma()].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 10000000, 0);
    return frasi[seme % frasi.length];
}

// La bustina nuova c'è quando a Roma cambia il giorno (bustine_stato). Si guarda il giorno, non i secondi che mancano:
// vale anche se la scheda è rimasta ferma per ore.
function _bustinaContoAvvia() {
    const giorno = MOTORE_MISSIONI.giornoDiRoma(), giro = _bustinaGiro, numeri = document.getElementById('bustinaCountdownTimer');
    const scatta = () => {
        const finito = MOTORE_MISSIONI.giornoDiRoma() !== giorno;
        const [ore, minuti, secondi] = new Date().toLocaleTimeString('it-IT', { timeZone: 'Europe/Rome' }).split(':').map(Number);
        numeri.innerText = finito ? '00:00:00' : new Date((86399 - ore * 3600 - minuti * 60 - secondi) * 1000).toISOString().slice(11, 19);
        if (!finito) return;
        clearInterval(_bustinaConto);
        setTimeout(() => _bustinaRileggiStato(giro), 3000);     // 3 secondi per gli orologi un po' avanti
    };
    clearInterval(_bustinaConto);
    _bustinaConto = setInterval(scatta, 1000);
    scatta();
}

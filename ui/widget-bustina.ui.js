// Bustina: l'apertura. Nell'ordine la Pokéball, il filmato del giorno, la busta da tagliare, le carte da sollevare e il riepilogo.

let _bustinaScale = 1;              // lo schermo è disegnato largo 480 e poi ingrandito di tanto
let _bustinaFilmatoTimer = null;
let _bustinaUltimoMese = 0;         // l'ultimo mese che ha i filmati: si chiede una volta sola
let _bustinaGesto = null;           // il dito sulla busta o su una carta: { carta, x, y, punti }
let _bustinaAudio = null;

function _bustinaCostruisci() {
    const finestra = document.getElementById('bustinaCutsceneOverlay');
    if (finestra.firstElementChild) return;
    // Con la tastiera non si fa il gesto: Invio taglia la busta e solleva la carta (un clic senza mouse ha detail 0).
    finestra.innerHTML = `
        <div id="bustinaGbFrame">
            <div id="bustinaScreenWrapper">
                <div id="bustinaLoaderScreen" class="bs-screen">
                    <div class="bs-pokeball-wrap" id="bustinaPokeballWrap" role="button" tabindex="0" onclick="_bustinaTocca()">
                        <div class="bs-pokeball" id="bustinaPokeball" role="img" aria-label="Apri la bustina">
                            <div class="bs-pokeball-centro"><div class="bs-pokeball-centro-inner"></div></div>
                        </div>
                        <div id="bustinaPreloadText"></div>
                    </div>
                </div>

                <div id="bustinaCountdownScreen" class="bs-screen">
                    <div class="bs-countdown-icona"><i class="fa-solid fa-clock"></i></div>
                    <div class="bs-countdown-frase" id="bustinaCountdownFrase"></div>
                    <div class="bs-countdown-timer" id="bustinaCountdownTimer">--:--:--</div>
                    <div class="bs-countdown-sotto">alla prossima bustina giornaliera</div>
                    <div class="bs-countdown-stats">
                        <div><b id="bustinaCdTotali">0</b><span>Totali</span></div>
                        <div><b id="bustinaCdGiorn">0</b><span>Giorn.</span></div>
                        <div><b id="bustinaCdGuad">0</b><span>Guad.</span></div>
                        <div><b id="bustinaCdSaldo">0</b><span>Saldo</span></div>
                    </div>
                </div>

                <div id="bustinaCutsceneScreen" class="bs-screen" role="button" tabindex="0" onclick="_bustinaAvanti()">
                    <div id="bustinaCutsceneViewport">
                        <div id="bustinaCutsceneBg"></div>
                        <div id="bustinaSpritesLayer"></div>
                        <div class="bs-stat-box">
                            <div>GIORNO: <span id="bustinaValGiorno"></span>/30 | MESI: <span id="bustinaValMesi"></span></div>
                            <div>POLVERE: <span id="bustinaValPolvere"></span></div>
                        </div>
                        <div class="bs-dialogue-box" id="bustinaDialogueBox">
                            <div class="bs-speaker-name" id="bustinaSpeakerName"></div>
                            <div class="bs-dialogue-text" id="bustinaDialogueText"></div>
                            <div class="bs-dialogue-hint">[TOCCA PER AVANZARE]</div>
                        </div>
                    </div>
                    <audio id="bustinaGbMusic" loop></audio>
                </div>

                <div id="bustinaPackScreen" class="bs-screen">
                    <div id="bustinaBoosterContainer">
                        <div class="bs-istruzione">TRACCIA IL FULMINE SULLA BUSTA (90%)!</div>
                        <div style="position:relative;">
                            <canvas id="bustinaLaserCanvas"></canvas>
                            <div class="bs-booster-pack" id="bustinaBoosterPack" role="button" tabindex="0" aria-label="Taglia la busta" onclick="if (!event.detail) _bustinaTaglia()">
                                <div class="bs-booster-shine"></div>
                                <div class="bs-booster-top">BINDEX</div>
                                <div class="bs-booster-bottom"><img src="favicon.ico" class="bs-booster-logo" alt="" draggable="false"></div>
                            </div>
                        </div>
                    </div>
                    <div id="bustinaCardsArea">
                        <div class="bs-istruzione">SOLLEVA VERSO L'ALTO (SWIPE UP)</div>
                        <div class="bs-card-container" id="bustinaCardsStack"></div>
                    </div>
                    <div id="bustinaSummaryScreen">
                        <div class="bs-summary-titolo">HAI APERTO LA BUSTINA</div>
                        <table class="bs-summary-table">
                            <thead><tr><th>Nome</th><th>Rarità</th><th>Esito</th></tr></thead>
                            <tbody id="bustinaSummaryBody"></tbody>
                        </table>
                        <button type="button" onclick="chiudiDettaglioWidget()">CONTINUA</button>
                    </div>
                </div>
            </div>
            <div id="bustinaCloseBtn" role="button" tabindex="0" aria-label="Chiudi" data-azione="annulla" onclick="chiudiDettaglioWidget()"><i class="fa-solid fa-xmark"></i></div>
        </div>`;
    new ResizeObserver(_bustinaMisura).observe(document.getElementById('bustinaGbFrame'));
    const tavolo = document.getElementById('bustinaPackScreen');
    tavolo.addEventListener('pointerdown', _bustinaGestoInizia);
    tavolo.addEventListener('pointermove', _bustinaGestoContinua);
    tavolo.addEventListener('pointerup', _bustinaGestoFinisce);
    tavolo.addEventListener('pointercancel', _bustinaGestoFinisce);
}

// Sul telefono dritto lo schermo è alto 640 invece di 270. --bs-minimo dice al foglio di stile quanto devono essere grandi
// le scritte per restare di 12 pixel veri.
function _bustinaMisura() {
    const { clientWidth: largo, clientHeight: alto } = document.getElementById('bustinaGbFrame');
    if (!largo) return;
    const schermo = document.getElementById('bustinaScreenWrapper'), dritto = alto > largo;
    _bustinaScale = Math.min(largo / 480, alto / (dritto ? 640 : 270));
    schermo.classList.toggle('bs-dritto', dritto);
    schermo.style.setProperty('--bs-minimo', (12 / _bustinaScale).toFixed(2) + 'px');
    schermo.style.transform = `scale(${_bustinaScale})`;
}

// ── La Pokéball ──

async function _bustinaTocca() {
    const palla = document.getElementById('bustinaPokeballWrap'), testo = document.getElementById('bustinaPreloadText');
    if (!palla.classList.contains('pronto')) return;
    palla.classList.replace('pronto', 'scuote');
    _bustinaSuono('strappare');
    const giro = _bustinaGiro, trema = new Promise(fatto => setTimeout(fatto, 1500));

    const { data, error } = await bustinaApri();
    if (data && data.polvere_totale) aggiornaSaldoPolvere();      // i doppioni
    if (giro !== _bustinaGiro) {
        if (!error) _bustinaAvvisaCarte(data);
        return;
    }
    if (error) {
        await trema;
        if (giro !== _bustinaGiro) return;
        palla.classList.remove('scuote');
        testo.innerText = `Non si apre: ${motivoErrore(error)}`;
        setTimeout(() => _bustinaRileggiStato(giro), 3000);
        return;
    }
    _bustinaDaVedere = data;
    const [filmato, sessione] = await Promise.all([_bustinaFilmato(data), authGetSession(), trema]);
    if (giro !== _bustinaGiro) return;

    palla.classList.remove('scuote');
    testo.innerText = '';
    const sfera = document.getElementById('bustinaPokeball');
    sfera.classList.add('apertura');
    setTimeout(() => {
        sfera.classList.remove('apertura');
        if (giro !== _bustinaGiro) return;
        document.getElementById('bustinaValGiorno').innerText = data.cutscene_giorno;
        document.getElementById('bustinaValMesi').innerText = data.mesi_completati;
        document.getElementById('bustinaValPolvere').innerText = data.polvere_totale;
        _bustinaMostraSchermata('bustinaCutsceneScreen');
        _bustinaProietta(filmato, _nomeDaEmail(sessione?.user.email));
    }, 600);
}

// ── Il filmato ──

// Uno al giorno per 30 giorni, poi si passa al mese dopo; finiti i mesi si rivede l'ultimo.
async function _bustinaFilmato({ mesi_completati, cutscene_giorno }) {
    try {
        if (!_bustinaUltimoMese) {
            const { data } = await bustinaMesiConFilmati();
            _bustinaUltimoMese = Math.max(0, ...(data || []).map(c => Number(c.name.replace('mese', '')) || 0));
        }
        const mese = Math.min(mesi_completati + 1, _bustinaUltimoMese || Infinity);
        const risposta = await fetch(bustinaAssetUrl(`cutscene/mese${mese}/giorno${cutscene_giorno}.json`));
        if (risposta.ok) return await risposta.json();
    } catch (e) { console.error('[bustina] filmato:', e); }
    return { events: [{ type: 'dialogue', speaker: 'BINDEX', text: 'Hai aperto una nuova bustina!' }] };
}

// Un fondo, dei personaggi che si spostano e delle battute: a ogni battuta il tempo si ferma finché non si tocca. I tempi
// sono in secondi, i posti in pixel della scena oppure in percentuale.
function _bustinaProietta(filmato, nome) {
    const meta = filmato.meta || {}, largo = meta.stageBaseWidth || 480, alto = meta.stageBaseHeight || 270;
    const lato = (meta.spriteBaseSize || 48) * (filmato.spriteScalePercentage ?? 100) / 100 + 'px';
    const posto = (pixel, parte) => pixel || (parte && [parte[0] / 100 * largo, parte[1] / 100 * alto]);
    const eventi = (tipo) => (filmato.events || []).filter(e => e.type === tipo)
        .map(e => ({ ...e, start: Number(e.start) || 0, duration: Number(e.duration) || 0 }));

    document.getElementById('bustinaCutsceneBg').style.backgroundImage = filmato.background ? `url('${bustinaAssetUrl(filmato.background)}')` : '';
    if (filmato.music && prefSuoniWidgetGet()) {
        const musica = document.getElementById('bustinaGbMusic');
        musica.src = bustinaAssetUrl(filmato.music);
        musica.play().catch(() => {});
    }

    const sposta = (chi, x, y) => { Object.assign(chi, { x, y }); chi.img.style.left = x + 'px'; chi.img.style.top = y + 'px'; };
    const personaggi = (filmato.actors || []).map(a => {
        const img = document.createElement('img'), chi = { img, nomi: [a.id, a.name].map(n => String(n).toLowerCase()) };
        img.className = 'bs-actor-sprite';
        img.alt = '';
        img.src = a.asset ? (a.asset.startsWith('http') ? a.asset : bustinaAssetUrl(a.asset)) : a.type ? bustinaAssetUrl(`sprite/${a.type}/fallback/standing.png`) : 'favicon.ico';
        img.style.width = img.style.height = lato;
        sposta(chi, ...(posto(a.pos, a.posPercentage) || [100, 100]));
        return chi;
    });
    document.getElementById('bustinaSpritesLayer').replaceChildren(...personaggi.map(p => p.img));

    const muovi = (m, ora) => {
        const chi = personaggi.find(p => p.nomi.includes(String(m.actor).toLowerCase()));
        if (!chi) return;
        m.da = m.da || posto(m.from, m.fromPercentage) || [chi.x, chi.y];
        m.a = m.a || posto(m.to, m.toPercentage) || [m.da[0] + 50, m.da[1]];
        const parte = m.duration ? Math.min((ora - m.start) / m.duration, 1) : 1;
        sposta(chi, m.da[0] + (m.a[0] - m.da[0]) * parte, m.da[1] + (m.a[1] - m.da[1]) * parte);
        m.fatto = parte === 1;
    };
    const riquadro = document.getElementById('bustinaDialogueBox');
    const parla = ({ speaker, text }) => {
        riquadro.classList.toggle('bs-narratore', !speaker || speaker.toLowerCase() === 'narratore');
        document.getElementById('bustinaSpeakerName').innerText = speaker || '';
        document.getElementById('bustinaDialogueText').innerText = (text || '').replace(/\[nome\]/g, () => nome);
        riquadro.style.display = 'block';
    };

    // Senza una durata scritta finisce mezzo secondo dopo l'ultima cosa che succede.
    const movimenti = eventi('move'), battute = eventi('dialogue');
    const fine = Number(filmato.duration) || Math.max(0, ...movimenti.map(m => m.start + m.duration), ...battute.map(b => b.start)) + 0.5;
    let ora = 0;
    riquadro.style.display = 'none';
    clearInterval(_bustinaFilmatoTimer);
    _bustinaFilmatoTimer = setInterval(() => {
        if (riquadro.style.display === 'block') return;
        movimenti.filter(m => !m.fatto && ora >= m.start).forEach(m => muovi(m, ora));
        const prossima = battute.findIndex(b => ora >= b.start);
        if (prossima >= 0) {
            parla(battute.splice(prossima, 1)[0]);
        } else if (ora >= fine) {
            _bustinaFermaFilmato();
            _bustinaMostraBusta();
        }
        ora += 0.05;
    }, 50);
}

function _bustinaAvanti() {
    document.getElementById('bustinaDialogueBox').style.display = 'none';
}

function _bustinaFermaFilmato() {
    clearInterval(_bustinaFilmatoTimer);
    _bustinaFilmatoTimer = null;
    const musica = document.getElementById('bustinaGbMusic');
    musica.pause();
    musica.removeAttribute('src');
}

// ── La busta e le carte ──

function _bustinaMostraParte(id) {
    document.querySelectorAll('#bustinaPackScreen > div').forEach(parte => { parte.style.display = parte.id === id ? '' : 'none'; });
}

function _bustinaMostraBusta() {
    const { carte } = _bustinaDaVedere, pila = document.getElementById('bustinaCardsStack');
    pila.innerHTML = carte.map((c, i) => `
        <div class="bs-card-wrapper" style="z-index:${carte.length - i}" role="button" tabindex="0" aria-label="${escapeHtml(c.nome)}: solleva" onclick="if (!event.detail) _bustinaSolleva(this)">
            <div class="bs-pokemon-card bs-card-glow-reveal">
                <div class="bs-card-inner-frame">
                    <div class="bs-title-container"><span class="bs-card-nome">${escapeHtml(c.nome)}</span></div>
                    <div class="bs-card-image-box">
                        <img src="${bustinaImmagineUrl(c.rarita, c.nome_file)}" alt="${escapeHtml(c.nome)}" onerror="this.onerror=null; this.src='${bustinaImmagineUrl(c.rarita, 'fallback')}';">
                    </div>
                    <div class="bs-card-description-box"><span class="bs-card-description-text">"${escapeHtml(c.rarita)}"</span></div>
                </div>
                ${c.doppione ? '<div class="bs-duplicate-tag">DOPPIONE</div>' : ''}
            </div>
        </div>`).join('');
    pila.querySelectorAll('.bs-card-description-text').forEach(async (scritta, i) => {
        try {
            const risposta = await fetch(bustinaTestoUrl(carte[i].rarita, carte[i].nome_file));
            const testo = risposta.ok && (await risposta.text()).trim();
            if (testo) scritta.innerText = `"${testo}"`;
        } catch (e) { /* resta la rarità */ }
    });
    document.getElementById('bustinaBoosterPack').classList.remove('sliced-open');
    _bustinaMostraSchermata('bustinaPackScreen');
    _bustinaMostraParte('bustinaBoosterContainer');
    _bustinaPulisciTela();
}

function _bustinaGestoInizia(e) {
    const carta = e.target.closest('.bs-card-wrapper'), busta = e.target.closest('.bs-booster-pack:not(.sliced-open)');
    if (_bustinaGesto || e.button || !(carta || busta)) return;
    _bustinaGesto = { carta, x: e.clientX, y: e.clientY, punti: [] };
    e.currentTarget.setPointerCapture(e.pointerId);     // anche se il dito esce dallo schermo
    if (carta) {
        carta.classList.add('trascinamento');
        carta.classList.remove('ritorno');
        return;
    }
    _bustinaPulisciTela();
    _bustinaSuono('strappare');
}

function _bustinaGestoContinua(e) {
    const gesto = _bustinaGesto;
    if (!gesto) return;
    if (gesto.carta) {
        const su = Math.min(0, e.clientY - gesto.y);
        gesto.carta.style.transform = `translateY(${su / _bustinaScale}px) rotate(${su / 40}deg)`;
        return;
    }
    const r = document.getElementById('bustinaBoosterPack').getBoundingClientRect();
    gesto.punti.push([(e.clientX - r.left) / _bustinaScale, (e.clientY - r.top) / _bustinaScale]);
    _bustinaDisegnaFulmine(gesto.punti);
    if (Math.abs(e.clientX - gesto.x) < r.width * 0.9 && Math.abs(e.clientY - gesto.y) < r.height * 0.9) return;
    _bustinaGesto = null;
    _bustinaTaglia();
}

function _bustinaGestoFinisce(e) {
    const gesto = _bustinaGesto;
    _bustinaGesto = null;
    if (!gesto) return;
    if (!gesto.carta) { _bustinaPulisciTela(); return; }
    gesto.carta.classList.remove('trascinamento');
    gesto.carta.style.transform = '';
    if (e.type === 'pointerup' && e.clientY - gesto.y < -80) _bustinaSolleva(gesto.carta);
    else gesto.carta.classList.add('ritorno');
}

// Vuota e grande come la busta, che cambia misura se si gira il telefono.
function _bustinaPulisciTela() {
    const tela = document.getElementById('bustinaLaserCanvas'), busta = document.getElementById('bustinaBoosterPack');
    tela.width = busta.offsetWidth;
    tela.height = busta.offsetHeight;
}

function _bustinaDisegnaFulmine(punti) {
    const tela = document.getElementById('bustinaLaserCanvas'), ctx = tela.getContext('2d');
    const trema = () => Math.random() * 8 - 4;
    ctx.clearRect(0, 0, tela.width, tela.height);
    ctx.beginPath();
    punti.forEach(([x, y], i) => (i ? ctx.lineTo(x + trema(), y + trema()) : ctx.moveTo(x, y)));
    ctx.lineCap = 'round';
    ctx.shadowColor = '#00ffff';
    ctx.shadowBlur = 20;
    for (const [colore, spessore] of [['#ffffff', 6], ['#00ffff', 2]]) {
        ctx.strokeStyle = colore;
        ctx.lineWidth = spessore;
        ctx.stroke();
    }
}

function _bustinaTaglia() {
    const busta = document.getElementById('bustinaBoosterPack'), giro = _bustinaGiro;
    if (busta.classList.contains('sliced-open')) return;
    busta.classList.add('sliced-open');
    _bustinaSuono('strappare');
    setTimeout(() => { if (giro === _bustinaGiro) _bustinaMostraParte('bustinaCardsArea'); }, 700);
}

function _bustinaSolleva(carta) {
    if (carta.classList.contains('bs-card-swipata')) return;
    _bustinaSuono('swush');
    carta.classList.add('bs-card-swipata');
    if (document.querySelector('#bustinaCardsStack .bs-card-wrapper:not(.bs-card-swipata)')) return;
    const giro = _bustinaGiro, { carte } = _bustinaDaVedere;
    _bustinaDaVedere = null;
    setTimeout(() => { if (giro === _bustinaGiro) _bustinaRiepilogo(carte); }, 600);
}

function _bustinaRiepilogo(carte) {
    document.getElementById('bustinaSummaryBody').innerHTML = carte.map(c => `
        <tr><td>${escapeHtml(c.nome)}</td><td>${escapeHtml(c.rarita)}</td><td class="${c.doppione ? 'bs-doppione' : 'bs-nuova'}">${c.doppione ? `+${c.polvere} Polvere` : 'Nuova!'}</td></tr>`).join('');
    _bustinaMostraParte('bustinaSummaryScreen');
}

// ── I suoni ──

// Stanno nell'archivio, registrati piano: qui si alzano. Se uno non parte se ne fa uno simile sul momento.
function _bustinaSuono(quale) {
    if (!prefSuoniWidgetGet()) return;
    const ctx = _bustinaAudio = _bustinaAudio || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    const audio = new Audio(), volume = ctx.createGain();
    audio.crossOrigin = 'anonymous';
    audio.src = bustinaAssetUrl(`sfx/${quale}.mp3`);
    volume.gain.value = 2.5;
    volume.connect(ctx.destination);
    ctx.createMediaElementSource(audio).connect(volume);
    audio.play().catch(() => _bustinaSuonoFinto(quale));
}

function _bustinaSuonoFinto(quale) {
    const ctx = _bustinaAudio, ora = ctx.currentTime, volume = ctx.createGain();
    volume.gain.setValueAtTime(1.2, ora);
    volume.gain.exponentialRampToValueAtTime(0.01, ora + 0.3);
    volume.connect(ctx.destination);
    if (quale === 'swush') {        // una nota che scende
        const nota = ctx.createOscillator();
        nota.frequency.setValueAtTime(400, ora);
        nota.frequency.exponentialRampToValueAtTime(120, ora + 0.3);
        nota.connect(volume);
        nota.start(ora);
        nota.stop(ora + 0.3);
        return;
    }
    const strappo = ctx.createBufferSource(), filtro = ctx.createBiquadFilter();        // un fruscio
    strappo.buffer = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate);
    const onda = strappo.buffer.getChannelData(0);
    onda.forEach((_, i) => { onda[i] = Math.random() * 2 - 1; });
    filtro.type = 'bandpass';
    filtro.frequency.setValueAtTime(1000, ora);
    filtro.frequency.exponentialRampToValueAtTime(300, ora + 0.3);
    strappo.connect(filtro);
    filtro.connect(volume);
    strappo.start(ora);
}

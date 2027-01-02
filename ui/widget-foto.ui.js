// Tessera e pagina Foto carte: le foto vere delle proprie carte (fronte, retro e fino a 4 difetti). Su PC si aggiungono nel
// pannello di fianco all'elenco, sul telefono si scattano una carta dopo l'altra (la sessione).

const _FOTO_MAX_DIFETTI = 4;
const _FOTO_FILTRI = {
    dafare: { nome: 'Da fare', ha: c => !_fotoFatta(c.id) },
    scambio: { nome: 'In Scambio', ha: c => _fotoInScambio(c) },
    preziose: { nome: 'Più preziose' },
    senzaretro: { nome: 'Senza retro', ha: c => _fotoFatta(c.id) && !_fotoDi(c.id).retro },
    fatte: { nome: 'Fatte', ha: c => _fotoFatta(c.id) },
};
let _fotoFiltro = prefFiltroPaginaScegli('foto', 'filtro', Object.keys(_FOTO_FILTRI), 'dafare');
let _fotoLette = { quando: 0, perCarta: null };      // carta → { fronte, retro, difetti }; null finché non si sono lette
let _fotoSelId = null;                              // la carta nel pannello, su PC
let _fotoEtichettaPC = null;
let _fotoPoi = null;                                // cosa fare appena la pagina è pronta, per chi la apre da un altro posto
let _fotoSessione = null;

const _fotoCarteMie = () => carteReali.filter(c => c.tabella === 'carte' && c.stato === 'collezione');
const _fotoCarta = (id) => _fotoCarteMie().find(c => c.id === id);
const _fotoInScambio = (c) => _idsInScambio.has(c.id);

// null se non si sono mai lette. Valgono un minuto, se non si chiedono fresche; quelle salvate o tolte da qui si segnano subito.
async function _fotoCarica(fresche) {
    const ora = Date.now();
    if (_fotoLette.perCarta && !fresche && ora - _fotoLette.quando < 60000) return _fotoLette.perCarta;
    const { data, error } = await fotoCarteMie(await authGetUserId());
    if (error) console.error('[foto] lettura:', error.message);
    else if (_fotoLette.quando < ora) {          // se no, mentre si leggeva se n'è salvata o tolta una: queste sono già vecchie
        _fotoLette = { quando: ora, perCarta: new Map() };
        data.forEach(f => _fotoSegna(f));
    }
    return _fotoLette.perCarta;
}
function _fotoSegna(foto, tolta) {
    const f = _fotoDi(foto.carta_id);
    if (foto.tipo !== 'difetto') f[foto.tipo] = tolta ? null : foto;
    else f.difetti = tolta ? f.difetti.filter(d => d.id !== foto.id) : [...f.difetti, foto];
    _fotoLette.perCarta.set(foto.carta_id, f);
    _fotoLette.quando = Date.now();
}
function _fotoDi(id) {
    return _fotoLette.perCarta.get(id) || { fronte: null, retro: null, difetti: [] };
}
const _fotoTutteDi = (id) => { const f = _fotoDi(id); return [f.fronte, f.retro, ...f.difetti].filter(Boolean); };
const _fotoFatta = (id) => _fotoTutteDi(id).length > 0;

const _fotoOrdinaLavoro = (lista) => lista.sort((a, b) => _fotoInScambio(b) - _fotoInScambio(a) || b.price - a.price || a.name.localeCompare(b.name, 'it'));
const _fotoDaFare = () => _fotoOrdinaLavoro(_fotoCarteMie().filter(_FOTO_FILTRI.dafare.ha));

// Le carte dell'elenco. Quella nel pannello ci resta anche se con la foto appena aggiunta non sarebbe più del gruppo: può
// mancarle ancora il retro.
function _fotoElenco() {
    if (_fotoFiltro === 'preziose') return _fotoCarteMie().sort((a, b) => b.price - a.price).slice(0, 30);
    const { ha } = _FOTO_FILTRI[_fotoFiltro];
    return _fotoOrdinaLavoro(_fotoCarteMie().filter(c => ha(c) || c.id === _fotoSelId));
}

// I file delle foto di carte eliminate: il database ne tiene l'elenco, perché da solo non può cancellarli.
async function _fotoPulisciOrfane() {
    const { data, error } = await fotoDaPulireList();
    if (error || !data.length) return;
    const percorsi = data.map(r => r.storage_path), tolti = await storageFotoCarteRemove(percorsi);
    if (tolti.error) console.error('[foto] file da pulire:', tolti.error.message);
    else await fotoDaPulireTogli(percorsi);
}

CATALOGO_WIDGET.foto = {
    titolo: 'Foto carte', icona: 'fa-camera',
    tab: 'foto',
    tagliaDefault: '6x4',
    preview: async () => {
        if (!await _fotoCarica()) return { righe: ['—'], dati: null };
        const totale = _fotoCarteMie().length, daFare = _fotoDaFare(), fatte = totale - daFare.length;
        return {
            righe: [totale ? `${fatte} / ${totale} con foto` : 'Nessuna carta'],
            dati: {
                fatte, totale, daFare: daFare.length,
                prossime: daFare.slice(0, 3).map(c => ({ name: c.name, scambio: _fotoInScambio(c) })),
            },
        };
    },
};

// ── Chi apre la pagina da un altro posto ──

function fotoAvviaSessioneDaTessera(evt) {
    evt.stopPropagation();
    if (_editModeWidget) return;
    _fotoPoi = () => fotoAvviaSessione();
    apriDettaglioWidget('foto', evt);
}

function fotoApriCarta(id) {
    _fotoPoi = () => _fotoApriRiga(id);
    apriDettaglioWidget('foto', null);
}

// Dal codice QR del pannello: «?apri=foto».
function fotoApriDaLinkSeRichiesto() {
    const u = new URL(window.location.href);
    if (u.searchParams.get('apri') !== 'foto') return;
    u.searchParams.delete('apri');
    history.replaceState(null, '', u.href);
    setTimeout(() => apriDettaglioWidget('foto', null), 600);
}

// ── La pagina ──

const _fotoEPC = () => document.getElementById('foto').clientWidth >= 780;

async function renderPaginaFoto() {
    const wrap = document.getElementById('fotoContenuto');
    wrap.innerHTML = '<p class="ft-nota"><i class="fa-solid fa-spinner fa-spin"></i> Caricamento…</p>';
    _fotoPulisciOrfane();
    if (!await _fotoCarica(true)) { wrap.innerHTML = nonLetto('le foto', 'renderPaginaFoto()'); return; }
    const poi = _fotoPoi;
    _fotoPoi = null;
    _fotoDisegnaPagina();
    if (poi && paginaAperta('foto')) poi();
}

const _fotoCodice = (c) => escapeHtml((c.code || '').replace(/\s+/g, ' ').trim());

function _fotoChipsHtml(c) {
    const f = _fotoDi(c.id), n = f.difetti.length;
    const chip = (foto, testo) => `<span class="ft-chip ${foto ? 'ok' : ''}">${foto ? '<i class="fa-solid fa-check"></i> ' : ''}${testo}</span>`;
    return `${chip(f.fronte, 'Fronte')}${chip(f.retro, 'Retro')}
        ${n ? `<span class="ft-chip ok">${numeroDi(n, 'dettaglio', 'dettagli')}</span>` : ''}
        ${_fotoInScambio(c) ? '<span class="ft-chip scambio">Scambio</span>' : ''}`;
}

function _fotoMiniaturaHtml(c) {
    const src = _urlImmagineVisualizzabile(c.immagine, 96);
    return src ? `<img class="ft-mini" src="${src}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">` : '<span class="ft-mini ft-mini-vuota"><i class="fa-solid fa-image"></i></span>';
}

function _fotoDisegnaPagina() {
    if (!paginaAperta('foto')) return;
    const tutte = _fotoCarteMie(), daFare = _fotoDaFare().length, fatte = tutte.length - daFare;
    const pc = _fotoEPC(), lista = _fotoElenco();
    if (pc && !_fotoCarta(_fotoSelId)) _fotoSelId = lista.length ? lista[0].id : null;

    const chips = Object.entries(_FOTO_FILTRI).map(([k, { nome, ha }]) =>
        `<button type="button" class="ft-filtro ${_fotoFiltro === k ? 'attivo' : ''}" onclick="_fotoImpostaFiltro('${k}')">${k === 'scambio' ? '<i class="fa-solid fa-right-left"></i> ' : ''}${nome}${ha ? ` (${tutte.filter(ha).length})` : ''}</button>`).join('');

    const righe = lista.map(c => {
        const apri = `_fotoApriRiga('${escapeJsAttr(c.id)}')`;
        return `<div class="ft-riga ${pc && c.id === _fotoSelId ? 'sel' : ''}"${pc ? '' : ' role="button" tabindex="0"'} onclick="${apri}">
            ${_fotoMiniaturaHtml(c)}
            <div class="ft-riga-testo"><b>${escapeHtml(c.name || '(senza nome)')}</b>
                <span>${_fotoCodice(c)}${c.price ? ' · ' + formattaEuro(c.price) : ''}</span>
                <div class="ft-chips">${_fotoChipsHtml(c)}</div></div>
            ${pc ? `<button type="button" class="ft-btn" onclick="event.stopPropagation(); ${apri}"><i class="fa-solid fa-camera"></i> Foto</button>` : '<i class="fa-solid fa-chevron-right ft-freccia"></i>'}
        </div>`;
    }).join('') || `<p class="ft-vuoto">${_fotoFiltro === 'dafare' && tutte.length ? 'Tutte le carte hanno almeno una foto. 🎉' : 'Nessuna carta in questo gruppo.'}</p>`;

    document.getElementById('fotoContenuto').innerHTML = `
        <div class="ft-testa">
            <div class="ft-numeri"><b>${fatte}</b><span>/ ${tutte.length}</span><em>carte con foto vere${daFare ? ` · ${daFare} da fare, prima quelle in Scambio` : ''}</em></div>
            <div class="ft-barra"><i style="width:${tutte.length ? Math.round(fatte / tutte.length * 100) : 0}%"></i></div>
            ${daFare ? `<button type="button" class="ft-avvia" onclick="fotoAvviaSessione()"><i class="fa-solid fa-camera"></i> Inizia sessione foto · ${daFare}</button>` : ''}
        </div>
        <div class="ft-layout">
            <div class="ft-colonna">
                <div class="ft-filtri">${chips}</div>
                <div class="ft-elenco">${righe}</div>
            </div>
            ${pc ? '<div class="ft-pannello" id="ftPannello"></div>' : ''}
        </div>`;
    if (pc) _fotoDisegnaPannello();
}

function _fotoImpostaFiltro(k) {
    _fotoFiltro = k;
    prefFiltroPaginaSet('foto', 'filtro', k);
    _fotoMostra(null);
}

function _fotoMostra(id) {
    _fotoSelId = id;
    _fotoEtichettaPC = null;
    _fotoDisegnaPagina();
}

function _fotoApriRiga(id) {
    if (_fotoEPC()) _fotoMostra(id);
    else fotoAvviaSessione([id]);
}

// ── Il pannello, su PC ──

function _fotoSlotHtml(foto, tipo) {
    if (foto) {
        const url = fotoRealeUrl(foto.storage_path), nome = fotoRealeNome(foto);
        return `<div class="ft-slot pieno">
            <img src="${escapeHtml(url)}" alt="" role="button" tabindex="0" aria-label="Ingrandisci la foto: ${nome}" onclick="apriFotoRealeGrande('${escapeJsAttr(url)}', '${nome}')">
            <span class="ft-slot-ok"><i class="fa-solid fa-check"></i></span>
            <button type="button" class="ft-slot-via" onclick="_fotoElimina('${escapeJsAttr(foto.id)}')" aria-label="Elimina la foto"><i class="fa-solid fa-trash"></i></button>
        </div>`;
    }
    const [icona, testo] = tipo !== 'difetto' ? ['fa-cloud-arrow-up', 'Trascina qui la foto<br>o clicca per sceglierla']
        : ['fa-magnifying-glass-plus', _fotoEtichettaPC ? `Aggiungi: ${FOTO_ETICHETTE[_fotoEtichettaPC]}` : 'Aggiungi un dettaglio'];
    return `<label class="ft-slot vuoto" ondragover="event.preventDefault(); this.classList.add('sopra')" ondragleave="this.classList.remove('sopra')" ondrop="event.preventDefault(); _fotoCaricaDaPannello(event.dataTransfer, '${tipo}')">
        <input type="file" accept="image/*" onchange="_fotoCaricaDaPannello(this, '${tipo}')">
        <i class="fa-solid ${icona}"></i><span>${testo}</span></label>`;
}

// Che cosa mostra un difetto (Angolo, Bordo…), un pulsante per ognuno. comando(k) = quello che fa il clic.
function _fotoEtichetteHtml(comando, scelta) {
    return Object.entries(FOTO_ETICHETTE).map(([k, nome]) =>
        `<button type="button" class="ft-etichetta ${scelta === k ? 'attivo' : ''}" onclick="${comando(k)}">${nome}</button>`).join('');
}

function _fotoDisegnaPannello() {
    const c = _fotoCarta(_fotoSelId), pannello = document.getElementById('ftPannello');
    if (!c) { pannello.innerHTML = '<p class="ft-vuoto">Scegli una carta dall’elenco.</p>'; return; }
    const f = _fotoDi(c.id), altri = f.difetti.length < _FOTO_MAX_DIFETTI;
    pannello.innerHTML = `
        <div class="ft-pan-testa">${_fotoMiniaturaHtml(c)}<div><h3>${escapeHtml(c.name || '')}</h3>
            <span>${_fotoCodice(c)} · ${escapeHtml(c.lang || '')} · ${escapeHtml(c.cond || '')}${_fotoInScambio(c) ? ' · in Scambio' : ''}</span></div></div>
        <div class="ft-slots">
            <div><p>Fronte</p>${_fotoSlotHtml(f.fronte, 'fronte')}</div>
            <div><p>Retro</p>${_fotoSlotHtml(f.retro, 'retro')}</div>
            <div><p>Difetti <em>(facoltativo)</em></p><div class="ft-difetti${f.difetti.length ? '' : ' uno'}">${f.difetti.map(d => _fotoSlotHtml(d)).join('')}${altri ? _fotoSlotHtml(null, 'difetto') : ''}</div></div>
        </div>
        ${altri ? `<p class="ft-etichette-tit">Cosa mostra il dettaglio?</p><div class="ft-etichette">${_fotoEtichetteHtml(k => `_fotoScegliEtichettaPC('${k}')`, _fotoEtichettaPC)}</div>` : '<p class="ft-nota">Hai già 4 dettagli per questa carta (il massimo).</p>'}
        <div class="ft-info"><i class="fa-solid fa-eye"></i> Le foto le vedono tutti quelli che aprono un tuo binder pubblico con questa carta. Le salvo già ridotte e leggere.</div>
        <div class="ft-pan-bottoni">
            <button type="button" class="ft-btn" onclick="_fotoPannelloProssima()">Salta</button>
            <button type="button" class="ft-btn pieno" onclick="_fotoPannelloProssima()"><i class="fa-solid fa-arrow-right"></i> Prossima carta</button>
        </div>
        <div class="ft-qr"><div id="ftQr"></div><div><b>Più comodo col telefono</b><span>Inquadra il codice: apri Foto carte sul telefono e continua con la fotocamera.</span></div></div>`;
    _condividiDisegnaQr(document.getElementById('ftQr'), new URL('?apri=foto', window.location.href).href, 96);
}

function _fotoScegliEtichettaPC(k) {
    _fotoEtichettaPC = _fotoEtichettaPC === k ? null : k;
    _fotoDisegnaPannello();
}

// La successiva nell'elenco, e dopo l'ultima la prima.
function _fotoPannelloProssima() {
    const lista = _fotoElenco(), dopo = lista.findIndex(c => c.id === _fotoSelId) + 1;
    const prossima = [...lista.slice(dopo), ...lista].find(c => c.id !== _fotoSelId);
    _fotoMostra(prossima && prossima.id);
}

// Una foto trascinata su un riquadro o scelta dal computer.
async function _fotoCaricaDaPannello({ files: [file] }, tipo) {
    const cartaId = _fotoSelId, etichetta = tipo === 'difetto' ? _fotoEtichettaPC : null;     // mentre si carica si può aprire un'altra carta
    if (file && tipo === 'difetto' && !etichetta) mostraAvviso('Scegli prima cosa mostra il dettaglio (Angolo, Bordo, …).');
    else if (file) {
        document.getElementById('ftPannello').classList.add('in-corso');
        try {
            await _fotoSalva(cartaId, tipo, etichetta, await fotoComprimi(file));
            if (_fotoSelId === cartaId) _fotoEtichettaPC = null;
        } catch (e) { mostraAvviso('❌ ' + e.message); }
    }
    _fotoDisegnaPagina();
}

async function _fotoElimina(fotoId) {
    const foto = _fotoTutteDi(_fotoSelId).find(f => f.id === fotoId);
    if (!await chiediConferma({ titolo: 'Eliminare questa foto?', conferma: 'Elimina', pericolo: true })) return;
    const { error } = await fotoCarteDelete(fotoId);
    if (error) { mostraAvviso(`❌ Foto non eliminata: ${motivoErrore(error)}.`); return; }
    storageFotoCarteRemove([foto.storage_path]);
    _fotoSegna(foto, true);
    _fotoDisegnaPagina();
}

// Carica il file e lo registra. Se non riesce lancia un errore, e la foto che c'era prima resta al suo posto.
async function _fotoSalva(cartaId, tipo, etichetta, blob) {
    const userId = await authGetUserId();
    if (!userId) throw new Error('Accesso scaduto, rientra.');
    const percorso = `${userId}/${cartaId}/${tipo}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
    const caricata = await storageFotoCarteUpload(percorso, blob);
    if (caricata.error) throw new Error(`Foto non caricata: ${motivoErrore(caricata.error)}.`);

    const vecchia = _fotoDi(cartaId)[tipo];
    const { data, error } = await fotoCarteSalva({ carta_id: cartaId, tabella: 'carte', owner_id: userId, storage_path: percorso, tipo, etichetta });
    if (error) { storageFotoCarteRemove([percorso]); throw new Error(`Foto non salvata: ${motivoErrore(error)}.`); }
    if (vecchia) storageFotoCarteRemove([vecchia.storage_path]);
    _fotoSegna(data);
}

// ── La sessione, sul telefono: di ogni carta il fronte, il retro e, se servono, i difetti ──

async function fotoAvviaSessione(carte) {
    if (!await _fotoCarica()) { mostraAvviso('❌ Non riesco a leggere le foto: controlla la connessione e riprova.'); return; }
    const coda = carte || _fotoDaFare().map(c => c.id);
    if (!coda.length) { mostraAvviso('Non ci sono carte da fotografare.'); return; }
    if (_fotoSessione) return;          // due tocchi
    _fotoSessione = { coda, idx: 0, passo: null, etichetta: null, etichettaDopo: null, blob: null, anteprima: null, camera: null, torcia: false };
    const el = document.createElement('div');
    el.id = 'ftSessione';
    el.className = 'ft-sessione';
    document.body.appendChild(el);
    document.addEventListener('keydown', _fotoSessioneTasto);
    document.body.style.overflow = 'hidden';
    _fotoSessioneCarta();
}
function _fotoSessioneTasto(e) { if (e.key === 'Escape' && !document.getElementById('frVisore')) fotoChiudiSessione(); }

// La carta a cui si è arrivati, dal primo passo che le manca.
function _fotoSessioneCarta() {
    const s = _fotoSessione, f = _fotoDi(s.coda[s.idx]);
    _fotoSessionePasso(!f.fronte ? 'fronte' : !f.retro ? 'retro' : 'difetti');
}

// passo: 'fronte', 'retro', 'difetti' (la scelta) o 'difetto' (la foto di quello scelto, l'etichetta).
function _fotoSessionePasso(passo, etichetta = null) {
    Object.assign(_fotoSessione, { passo, etichetta, etichettaDopo: null });
    if (passo === 'difetti') _fotoSessioneDifetti();
    else _fotoSessioneScatto();
}

function _fotoSessioneTestaHtml(sottotitolo, conTorcia) {
    const s = _fotoSessione, id = s.coda[s.idx], f = _fotoDi(id), n = f.difetti.length, prossima = _fotoCarta(s.coda[s.idx + 1]);
    const sotto = sottotitolo || (s.coda.length > 1 ? `${s.idx + 1} di ${s.coda.length}${prossima ? ' · poi ' + escapeHtml(prossima.name) : ''}` : '');
    const passo = (k, testo, fatto) => {
        const attivo = s.passo === k || (k === 'difetti' && s.passo === 'difetto');
        return `<button type="button" class="ft-passo ${attivo ? 'attivo' : ''} ${fatto ? 'fatto' : ''}" onclick="_fotoSessionePasso('${k}')">${fatto && !attivo ? '<i class="fa-solid fa-check"></i> ' : ''}${testo}</button>`;
    };
    return `<div class="ft-ses-testa">
            <button type="button" class="ft-tondo" onclick="fotoChiudiSessione()" aria-label="Chiudi"><i class="fa-solid fa-xmark"></i></button>
            <div class="ft-ses-tit"><b>${escapeHtml(_fotoCarta(id)?.name || '')}</b><span>${sotto}</span></div>
            ${conTorcia ? `<button type="button" class="ft-tondo ${s.torcia ? 'acceso' : ''}" id="ftTorcia" onclick="_fotoTorcia()" aria-label="Torcia" style="display:none;"><i class="fa-solid fa-bolt"></i></button>` : '<span class="ft-tondo-vuoto"></span>'}
        </div>
        <div class="ft-passi">${passo('fronte', '1 · Fronte', f.fronte)}${passo('retro', '2 · Retro', f.retro)}${passo('difetti', `+ Difetti${n ? ` (${n})` : ''}`, n)}</div>`;
}

// Una fotocamera sola per tutta la sessione: chi la chiede mentre si sta accendendo aspetta la stessa.
function _fotoCamera(s) {
    if (!s.camera) {
        s.camera = (async () => navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false }))();
        s.camera.catch(() => { s.camera = null; });         // al prossimo passo si riprova
    }
    return s.camera;
}

async function _fotoSessioneScatto() {
    const s = _fotoSessione;
    document.getElementById('ftSessione').innerHTML = `${_fotoSessioneTestaHtml(null, true)}
        <div class="ft-mirino" id="ftMirino">
            <video id="ftVideo" playsinline muted autoplay></video>
            <div class="ft-sagoma" id="ftSagoma"><i></i><i></i><i></i><i></i></div>
            <p class="ft-mirino-aiuto" id="ftAiuto"><i class="fa-solid fa-crop-simple"></i> Allinea la carta alla sagoma e scatta${s.etichetta ? ` · ${FOTO_ETICHETTE[s.etichetta]}` : ''}</p>
        </div>
        <div class="ft-comandi">
            <label class="ft-comando"><input type="file" accept="image/*" onchange="if (this.files[0]) _fotoPrendi(this.files[0], false)"><i class="fa-regular fa-image"></i><span>Galleria</span></label>
            <button type="button" class="ft-scatto" id="ftScatto" onclick="_fotoScatta()" aria-label="Scatta"></button>
            <button type="button" class="ft-comando" onclick="_fotoSessioneSalta()"><i class="fa-solid fa-forward"></i><span>Salta</span></button>
        </div>`;
    const video = document.getElementById('ftVideo');
    let stream = null;
    try { stream = await _fotoCamera(s); } catch (e) { console.warn('[foto] fotocamera:', e); }
    if (!video.isConnected) return;                          // intanto ha cambiato passo, o ha chiuso
    if (!stream) {
        document.getElementById('ftAiuto').innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Fotocamera non disponibile: usa Galleria';
        document.getElementById('ftScatto').disabled = true;
        return;
    }
    video.srcObject = stream;
    video.play().catch(() => {});
    if (stream.getVideoTracks()[0].getCapabilities?.().torch) document.getElementById('ftTorcia').style.display = '';
}

async function _fotoTorcia() {
    const s = _fotoSessione, accesa = !s.torcia;
    try { await (await s.camera).getVideoTracks()[0].applyConstraints({ advanced: [{ torch: accesa }] }); }
    catch (e) { console.warn('[foto] torcia:', e); return; }
    s.torcia = accesa;
    document.getElementById('ftTorcia')?.classList.toggle('acceso', accesa);
}

// Il pezzo del filmato dentro la sagoma: a schermo il filmato riempie il mirino, e quello che avanza esce dai lati.
function _fotoScatta() {
    const video = document.getElementById('ftVideo'), { videoWidth: vw, videoHeight: vh } = video;
    if (!vw) return;
    const rv = video.getBoundingClientRect(), rs = document.getElementById('ftSagoma').getBoundingClientRect();
    const scala = Math.max(rv.width / vw, rv.height / vh);
    const x = Math.max(0, (rs.left - rv.left + (vw * scala - rv.width) / 2) / scala);
    const y = Math.max(0, (rs.top - rv.top + (vh * scala - rv.height) / 2) / scala);
    const c = document.createElement('canvas');
    c.width = Math.round(Math.min(vw - x, rs.width / scala));
    c.height = Math.round(Math.min(vh - y, rs.height / scala));
    c.getContext('2d').drawImage(video, x, y, c.width, c.height, 0, 0, c.width, c.height);
    _fotoPrendi(c, true);
}

// La foto scattata o scelta dalla galleria, da rivedere prima di salvarla.
async function _fotoPrendi(sorgente, ritagliata) {
    const s = _fotoSessione, video = document.getElementById('ftVideo');
    let blob;
    try { blob = await fotoComprimi(sorgente); } catch (e) { mostraAvviso('❌ ' + e.message); return; }
    if (!video.isConnected) return;                          // intanto ha cambiato passo, o ha chiuso
    URL.revokeObjectURL(s.anteprima);
    Object.assign(s, { blob, anteprima: URL.createObjectURL(blob) });
    const chiedeDifetto = s.passo === 'retro' && _fotoDi(s.coda[s.idx]).difetti.length < _FOTO_MAX_DIFETTI;
    document.getElementById('ftSessione').innerHTML = `${_fotoSessioneTestaHtml(`${fotoRealeNome({ tipo: s.passo, etichetta: s.etichetta })} · ${ritagliata ? 'ritagliata sulla sagoma · ' : ''}puoi rifarla`, false)}
        <div class="ft-revisione"><img src="${s.anteprima}" alt="Anteprima"></div>
        ${chiedeDifetto ? `<p class="ft-domanda">Vuoi aggiungere un difetto da mostrare?</p>
           <div class="ft-etichette scuro" id="ftEtichetteDopo"></div>` : ''}
        <div class="ft-rev-bottoni">
            <button type="button" class="ft-btn grande" onclick="_fotoSessioneScatto()"><i class="fa-solid fa-rotate-left"></i> Rifai</button>
            <button type="button" class="ft-btn grande pieno" id="ftVaBene" onclick="_fotoSessioneVaBene()"><i class="fa-solid fa-check"></i> Va bene</button>
        </div>`;
    if (chiedeDifetto) _fotoEtichettaDopo(null);
}

// Il difetto a cui passare appena salvato il retro; un secondo tocco lo toglie.
function _fotoEtichettaDopo(k) {
    const s = _fotoSessione;
    s.etichettaDopo = s.etichettaDopo === k ? null : k;
    document.getElementById('ftEtichetteDopo').innerHTML = _fotoEtichetteHtml(e => `_fotoEtichettaDopo('${e}')`, s.etichettaDopo);
}

async function _fotoSessioneVaBene() {
    const s = _fotoSessione, btn = document.getElementById('ftVaBene'), prima = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Salvo…';
    try { await _fotoSalva(s.coda[s.idx], s.passo, s.etichetta, s.blob); }
    catch (e) {
        mostraAvviso('❌ ' + e.message);
        btn.disabled = false;
        btn.innerHTML = prima;
        return;
    }
    if (!btn.isConnected) return;                            // intanto ha cambiato passo, o ha chiuso
    if (s.passo === 'fronte') _fotoSessionePasso('retro');
    else if (s.etichettaDopo) _fotoSessionePasso('difetto', s.etichettaDopo);
    else _fotoSessionePasso('difetti');
}

function _fotoSessioneDifetti() {
    const s = _fotoSessione, id = s.coda[s.idx], fatte = _fotoTutteDi(id), ultima = s.idx === s.coda.length - 1;
    document.getElementById('ftSessione').innerHTML = `${_fotoSessioneTestaHtml(null, false)}
        <div class="ft-difetti-sessione">
            ${fatte.length ? fotoRealiStripHtml(fatte) : '<p class="ft-nota chiaro">Nessuna foto ancora per questa carta.</p>'}
            ${_fotoDi(id).difetti.length < _FOTO_MAX_DIFETTI ? `<p class="ft-domanda">Vuoi aggiungere un difetto da mostrare?</p>
            <div class="ft-etichette scuro">${_fotoEtichetteHtml(k => `_fotoSessionePasso('difetto', '${k}')`)}</div>` : '<p class="ft-nota chiaro">Hai già 4 dettagli per questa carta (il massimo).</p>'}
        </div>
        <div class="ft-rev-bottoni">
            <button type="button" class="ft-btn grande pieno" onclick="_fotoSessioneSalta()"><i class="fa-solid ${ultima ? 'fa-check' : 'fa-arrow-right'}"></i> ${ultima ? 'Fine' : 'Prossima carta'}</button>
        </div>`;
}

function _fotoSessioneSalta() {
    const s = _fotoSessione;
    if (s.idx === s.coda.length - 1) { fotoChiudiSessione(); return; }
    s.idx++;
    _fotoSessioneCarta();
}

function fotoChiudiSessione() {
    const s = _fotoSessione;
    _fotoSessione = null;
    s.camera?.then(stream => stream.getTracks().forEach(t => t.stop()), () => {});      // anche se si sta ancora accendendo
    URL.revokeObjectURL(s.anteprima);
    document.getElementById('ftSessione').remove();
    document.removeEventListener('keydown', _fotoSessioneTasto);
    document.body.style.overflow = '';
    _fotoDisegnaPagina();
}

// ── Nella carta a tutto schermo ──

async function fotoRealiInFlipCard(card) {
    const box = document.getElementById('flipCardFotoReali');
    box.innerHTML = '';
    box.dataset.carta = card.id;
    if (card.tabella !== 'carte' || !await _fotoCarica() || box.dataset.carta !== card.id) return;
    box.innerHTML = fotoRealiStripHtml(_fotoTutteDi(card.id));
}

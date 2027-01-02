// Pezzi comuni delle tessere grandi.

// Un tocco dentro la tessera vale per quello che si tocca, e subito: senza l'animazione della Pokéball.
function _ballTocco(evt) {
    evt.stopPropagation();
    _tesseraToccata = null;
    CSBar.vibra(8);
}
const _ballTocca = (azione) => ` role="button" tabindex="0" onclick="_ballTocco(event); ${azione}"`;
const _ballPulsante = (testo, azione) => `<button type="button" class="ball-azione" onclick="_ballTocco(event); ${azione}">${testo}</button>`;

const _ballNota = (testo, classe = '') => `<span class="ball-k-lab ${classe}">${testo}</span>`;
const _ballPill = (testo, acceso) => `<span class="ball-pill${acceso ? ' acceso' : ''}">${testo}</span>`;

// Il dato principale, accanto alla Pokéball. Tono: «su» verde, «giu» rosso, «attento» giallo, «ball-attesa» grigio.
const _ballNumero = (numero, sotto, tono = '') => `<div class="ball-k-big ${tono}">${numero}</div>${_ballNota(sotto)}`;
const _ballTesto = (testo, sotto, tono = '') => `<div class="ball-k-mid ${tono}">${testo}</div>${_ballNota(sotto)}`;

const _ballRiga = (nome, dato, azione) => `<div class="ball-riga${azione ? ' ball-clic' : ''}"${azione ? _ballTocca(azione) : ''}><span class="ball-nome">${nome}</span><span class="ball-dato">${dato}</span></div>`;
const _ballBarra = (percento) => `<div class="ball-barra-out"><div class="ball-barra-in" style="width:${Math.max(0, Math.min(100, percento))}%"></div></div>`;
const _ballRigaBarra = (nome, dato, percento, azione, tono = '') => `<div class="ball-riga-set ${tono}${azione ? ' ball-clic' : ''}"${azione ? _ballTocca(azione) : ''}>${_ballRiga(nome, dato)}${_ballBarra(percento)}</div>`;
const _ballConteggi = (...voci) => `<div class="ball-stat-griglia">${voci.map(([quanti, cosa]) => `<div class="ball-stat"><b>${quanti}</b><span>${cosa}</span></div>`).join('')}</div>`;

const _ballFotine = (immagini) => immagini.map(u => `<img src="${_urlImmagineVisualizzabile(u, 64) || ''}" alt="" onerror="this.remove();">`).join('');

const _ballApriCarta = (id, origine = '') => `apriFlipCardHome('${escapeJsAttr(id)}', { origine: '${origine}' })`;

// Una carta in piccolo: la foto o, se manca, il colore del nome. sopra: quello che ci sta scritto (copie, variazione).
function _ballMiniCarta({ nome, immagine, rarita }, azione, sopra = '') {
    const titolo = escapeHtml(nome), url = _urlImmagineVisualizzabile(immagine, 128);
    return `<span class="ball-mini${rarita ? ' r-' + rarita : ''}" style="background:linear-gradient(150deg, ${_ballTintaDaNome(nome)}, rgba(0,0,0,.35))" title="${titolo}" aria-label="${titolo}"${_ballTocca(azione)}>
            <i></i><u></u>${url ? `<img src="${url}" alt="" loading="lazy" onerror="this.remove();">` : ''}${sopra}
        </span>`;
}

const _ballCifra = (testo, massimo) => String(testo).split('').reduce((h, c) => (h * 31 + c.charCodeAt(0)) % massimo, 0);
const _ballTintaDaNome = (nome) => `hsl(${_ballCifra(nome, 360)}, 52%, 58%)`;

const _BALL_TAVOLOZZA = ['#7c4dff', '#e0457b', '#1f88c9', '#e6a100', '#2f8f6b', '#9a5a2a', '#5aa8d8', '#8a8f98'];
// Il colore scelto per il binder, o uno fisso preso dal nome.
function _binderColore({ colore, nome, tipo }) {
    return /^#[0-9a-f]{6}$/i.test(colore) ? colore : _BALL_TAVOLOZZA[_ballCifra(nome || tipo || '', 2 ** 32) % _BALL_TAVOLOZZA.length];
}
const _ballCopertina = (v) => `<i style="background:${_binderColore(v)}" title="${escapeHtml(v.nome)}">${v.icona ? `<em class="fa-solid ${v.icona}"></em>` : ''}${v.pubblico ? '<b class="fa-solid fa-globe"></b>' : ''}</i>`;

function _ballQuando(iso) {
    if (!iso) return '';
    const giorno = new Date(iso), ieri = new Date();
    ieri.setDate(ieri.getDate() - 1);
    if (giornoISO(giorno) === giornoISO()) return 'oggi';
    if (giornoISO(giorno) === giornoISO(ieri)) return 'ieri';
    return giorno.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' });
}

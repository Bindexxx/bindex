// Widget Vetrina: una carta scelta, con la sua foto.

CATALOGO_WIDGET.ultima_carta = {
        titolo: 'Vetrina', icona: 'fa-star', emblema: 'stella', multiIstanza: true,
        preview: (w) => {
            const carta = _vetrinaCarta(w);
            if (!carta) return { righe: [w.cartaId == null ? 'Scegli una carta' : 'Carta non più disponibile'] };
            return { righe: [carta.name || ''], foto: _vetrinaFoto(carta) };
        },
        azione: (anteprima, punto, w) => {
            const carta = _vetrinaCarta(w);
            if (carta) apriFlipCardHome(carta.id);
            else _apriRicercaCartaVetrina(w.instanceId);
        },
};

const _vetrinaCarta = (w) => carteReali.find(c => c.id === w.cartaId);

function _vetrinaFoto({ name, code, price, variation, variazioneNumerica, immagine }) {
    const url = _urlImmagineVisualizzabile(immagine, 300);
    if (!url) return '';
    const colore = variazioneNumerica > 0 ? '--success' : variazioneNumerica < 0 ? '--danger' : '--text-muted';
    return `<div class="vetrina-foto"><div>
            <img src="${url}" alt="" onerror="this.parentElement.style.background = 'linear-gradient(150deg, ${_ballTintaDaNome(name)}, rgba(0,0,0,.35))'; this.remove();">
            <div class="vetrina-dati">
                <b>${escapeHtml(name)}</b>
                ${code ? `<small>${escapeHtml(code)}</small>` : ''}
                <p>${price != null ? `<b>${formattaEuro(price)}</b>` : ''}${variation ? ` <span style="color:var(${colore})">${escapeHtml(variation)}</span>` : ''}</p>
            </div>
        </div></div>`;
}

// ── La ricerca della carta ──

let _vetrinaRicercaInstanceId = null;

function _apriRicercaCartaVetrina(instanceId) {
    const campo = document.getElementById('vetrinaRicercaInput');
    _vetrinaRicercaInstanceId = instanceId;
    campo.value = '';
    _vetrinaCerca('');
    document.getElementById('vetrinaRicercaModal').style.display = 'flex';
    setTimeout(() => campo.focus(), 50);
}

function _chiudiRicercaCartaVetrina() {
    document.getElementById('vetrinaRicercaModal').style.display = 'none';
}

// Senza niente di scritto propone le più preziose.
function _vetrinaCerca(testo) {
    const cerca = testo.toLowerCase().trim(), nota = (frase) => `<p class="vetrina-nota">${frase}</p>`;
    const clic = (c) => `role="button" tabindex="0" onclick="_selezionaCartaVetrina('${escapeJsAttr(c.id)}')" title="${escapeHtml(c.name)}"`;
    let html;
    if (cerca) {
        html = carteReali.filter(c => (c.name || '').toLowerCase().includes(cerca) || (c.code || '').toLowerCase().includes(cerca)).slice(0, 30).map(c => {
            const url = _urlImmagineVisualizzabile(c.immagine, 64);
            return `<div class="widget-picker-riga" ${clic(c)}>
                    ${url ? `<img src="${url}" alt="" onerror="this.style.visibility = 'hidden';">` : '<i class="fa-solid fa-image"></i>'}
                    <span>${escapeHtml(c.name)}${c.code ? ` <small>· ${escapeHtml(c.code)}</small>` : ''}</span>
                </div>`;
        }).join('') || nota('Nessuna carta trovata.');
    } else {
        html = [['Le tue più preziose', 'carte'], ['Dalla Wishlist', 'wishlist']].map(([titolo, tabella]) => {
            const carte = carteReali.filter(c => c.tabella === tabella).sort((a, b) => b.price - a.price).slice(0, 8);
            return carte.length ? `<div class="vetrina-sugg-tit">${titolo}</div><div class="vetrina-sugg">${carte.map(c => {
                const url = _urlImmagineVisualizzabile(c.immagine, 128), vuota = '<span class="vuota"></span>';
                return `<div class="vetrina-sugg-c" ${clic(c)}>
                        ${url ? `<img src="${url}" alt="" onerror="this.outerHTML='${escapeJsAttr(vuota)}'">` : vuota}
                        <b>${escapeHtml(c.name)}</b><span>${formattaEuro(c.price)}</span>
                    </div>`;
            }).join('')}</div>` : '';
        }).join('') || nota('Scrivi per cercare per nome o codice.');
    }
    document.getElementById('vetrinaRicercaLista').innerHTML = html;
}

function _selezionaCartaVetrina(cardId) {
    const w = _layoutWidget.find(x => x.instanceId === _vetrinaRicercaInstanceId);
    w.cartaId = cardId;
    _salvaLayoutWidget();
    _chiudiRicercaCartaVetrina();
    _leggiTessera(w);
}

// Quello che dice ogni widget nelle tessere grandi: inline accanto alla Pokéball, sotto il titolo; blocco nel resto.

const _ballCORPI = {
    variazione_valore: ({ valore, variazione, quando, entrate, uscite, prezzi }) => {
        if (!entrate) return {
            inline: _ballNumero(formattaEuro(valore), 'primo giorno misurato'),
            blocco: _ballNota('Domani compare la differenza con oggi.', 'ball-attesa'),
        };
        const tono = (v) => (v >= 0 ? 'su' : 'giu'), massimo = Math.max(...[prezzi, entrate.valore, uscite.valore].map(Math.abs), 0.01);
        const riga = (nome, v) => _ballRigaBarra(nome, formattaEuroVariazione(v), Math.max(2, Math.abs(v) / massimo * 100), '', tono(v));
        return {
            inline: _ballNumero(formattaEuroVariazione(variazione), `${quando} · ${formattaEuro(valore)} oggi`, tono(variazione)),
            blocco: riga('Prezzi', prezzi) +
                (entrate.copie ? riga(`Entrate (${entrate.copie})`, entrate.valore) : '') +
                (uscite.copie ? riga(`Uscite (${uscite.copie})`, uscite.valore) : ''),
        };
    },

    contributi: ({ miei, gruppo, personeAiutate }) => {
        if (!gruppo) return { inline: _ballNumero(miei, 'carte controllate per il gruppo'), blocco: _ballNota('Primi contributi in arrivo.', 'ball-attesa') };
        const perc = Math.round(miei / gruppo * 100);
        return {
            inline: _ballNumero(perc + '%', 'dei controlli prezzi del gruppo'),
            blocco: _ballRigaBarra('I tuoi controlli', miei, perc) + _ballRiga('Persone aiutate', personeAiutate),
        };
    },

    primo_piano: (d) => _primoPianoCorpo(d),

    carte_recenti: ({ lista, in7 }) => {
        if (!lista.length) return { inline: _ballTesto('—', 'nessuna carta ancora') };
        return {
            inline: _ballNumero(in7, 'negli ultimi 7 giorni'),
            blocco: `<div class="ball-ul">${lista.map(c => {
                const url = _urlImmagineVisualizzabile(c.immagine, 64), vuota = '<span class="vuota"></span>';
                return `<div class="ball-clic"${_ballTocca(_ballApriCarta(c.id, 'ultime_aggiunte'))}>
                    ${url ? `<img src="${url}" alt="" onerror="this.outerHTML='${escapeJsAttr(vuota)}'">` : vuota}
                    <span class="n"><b>${escapeHtml(c.nome || '—')}</b><small>${_ballQuando(c.creataIl)}</small></span>
                    <b>${formattaEuro(c.prezzo)}</b>
                </div>`;
            }).join('')}</div>`,
        };
    },

    prezzi_recenti: ({ lista }) => {
        if (!lista.length) return { inline: _ballTesto('—', 'nessun controllo ancora') };
        return {
            inline: _ballTesto(escapeHtml(lista[0].nome), `controllata il ${lista[0].quando}`),
            blocco: lista.map(c => _ballRiga(escapeHtml(c.nome) + (c.variante ? ' ' + _ballNota(escapeHtml(c.variante)) : ''), c.quando, _ballApriCarta(c.id, 'prezzi_recenti'))).join(''),
        };
    },

    set_completamento: ({ vuoto, notifica, prima, nCompletati, top, senzaCatalogo }) => {
        if (vuoto) return { inline: _ballTesto('—', 'libreria set vuota') };
        return {
            inline: notifica ? _ballNumero(notifica.soglia + '%', escapeHtml(notifica.nome), 'su') + _ballPill('nuova soglia', true)
                : prima ? _ballNumero(setPercentuale(prima.perc), `il più avanti: ${escapeHtml(prima.nome)} · ${prima.hai} di ${prima.totale}`)
                : _ballTesto('—', nCompletati ? `${nCompletati} completati` : 'nessun set in corso'),
            blocco: top.map(v => _ballRigaBarra(escapeHtml(v.nome), `${v.hai}/${v.totale}`, Math.max(v.perc, v.hai ? 2 : 0), "apriDettaglioWidget('set', event)")).join('') +
                (senzaCatalogo ? _ballNota('Catalogo per carta da caricare: avanzamento sul set base', 'ball-attesa') : ''),
        };
    },

    bustina: ({ giornaliera_disponibile: giornaliera, saldo_guadagnate, aperte_totali: aperte }) => {
        const daAprire = saldo_guadagnate + (giornaliera ? 1 : 0);
        return {
            inline: daAprire ? _ballNumero(daAprire.toLocaleString('it-IT'), daAprire === 1 ? 'bustina da aprire' : 'bustine da aprire', 'su')
                : _ballTesto('Torna domani', 'nessuna bustina da aprire'),
            blocco: _ballPill(giornaliera ? 'giornaliera pronta' : 'giornaliera già aperta', giornaliera) +
                _ballNota(`${aperte.toLocaleString('it-IT')} ${aperte === 1 ? 'aperta' : 'aperte'} finora`),
        };
    },

    foto: ({ fatte, totale, daFare, prossime }) => {
        const pill = (testo) => `<span class="ball-pill" data-corto="${testo[0]}" title="${testo}">${testo}</span>`;
        return {
            inline: _ballNumero(`${fatte}<small class="ball-k-tot"> / ${totale}</small>`, `carte con foto vere${daFare ? ` · ${daFare} da fare` : ''}`) +
                _ballBarra(totale ? fatte / totale * 100 : 0),
            blocco: !daFare ? _ballNota(totale ? 'Tutte le carte hanno almeno una foto.' : 'Nessuna carta in collezione.')
                : `<div class="ball-gruppo">${_ballNota('Prossime da fotografare')}${prossime.map(c =>
                    _ballRiga(escapeHtml(c.name), ['Fronte', 'Retro', ...(c.scambio ? ['Scambio'] : [])].map(pill).join(''), "apriDettaglioWidget('foto', event)")).join('')}</div>` +
                    _ballPulsante('<i class="fa-solid fa-camera"></i> Inizia sessione foto', 'fotoAvviaSessioneDaTessera(event)'),
        };
    },

    polvere: ({ saldo, settimana }) => ({
        inline: _ballNumero(`${saldo.toLocaleString('it-IT')} ✧`, settimana > 0 ? `+${settimana.toLocaleString('it-IT')} ✧ questa settimana` : 'il tuo saldo'),
        blocco: _ballNota('Si guadagna con missioni, traguardi e doppioni della bustina'),
    }),

    missioni: ({ fatte, totali, voci }) => {
        const tutte = fatte === totali;
        const premio = (r) => (r.tipo === 'polvere' ? `+${r.quantita} ✧` : _ricompensaTestoBreve(r));
        return {
            inline: _ballNumero(`${fatte}/${totali}`, tutte ? 'tutte completate oggi' : 'completate oggi', tutte ? 'su' : '') + (tutte ? _ballPill('tutte fatte', true) : ''),
            blocco: voci.map(v => _ballRiga((v.fatta ? '✓ ' : '') + escapeHtml(v.titolo), v.fatta ? 'fatta' : premio(v.ricompensa), "apriDettaglioWidget('missioni', event)")).join(''),
        };
    },

    valore_collezione: ({ valore, media, pezzi, top }) => ({
        inline: _ballNumero(formattaEuroTondo(valore), `${numeroDi(pezzi, 'pezzo', 'pezzi')} · media ${formattaEuroTondo(media)}`),
        blocco: !top.length ? '' : `<div class="ball-strip">${top.map(c => _ballMiniCarta(c, _ballApriCarta(c.id, 'top_valore'))).join('')}</div>${_ballNota('Le più preziose')}`,
    }),

    doppioni: ({ titoli, copieExtra, valoreExtra, lista }) => ({
        inline: _ballNumero(copieExtra, `${copieExtra === 1 ? 'copia' : 'copie'} in più su ${numeroDi(titoli, 'carta', 'carte')}`) +
            (valoreExtra > 0 ? _ballNota(formattaEuroTondo(valoreExtra) + ' scambiabili', 'su') : ''),
        blocco: !lista.length ? '' : `<div class="ball-strip">${lista.map(c => _ballMiniCarta(c, _ballApriCarta(c.id), `<b class="ball-mini-badge">×${c.qty}</b>`)).join('')}</div>${_ballNota('Le carte doppie')}`,
    }),

    wishlist_obiettivi: ({ totale, raggiunte, lista }) => ({
        inline: raggiunte ? _ballNumero(raggiunte, 'sotto il prezzo obiettivo', 'su') + _ballPill('da comprare', true)
            : _ballNumero(totale, totale === 1 ? 'carta desiderata' : 'carte desiderate'),
        blocco: lista.map(c => _ballRigaBarra(escapeHtml(c.nome), `${formattaEuroTondo(c.prezzo)} / ${formattaEuroTondo(c.obiettivo)}`, c.prezzo ? c.obiettivo / c.prezzo * 100 : 0, _ballApriCarta(c.id))).join(''),
    }),

    inserimento: ({ daCorreggere, inCoda, ultimoInvio: u }) => ({
        inline: daCorreggere ? _ballNumero(daCorreggere, 'da correggere' + (inCoda ? ` · ${inCoda} in coda` : ''), 'giu')
            : _ballNumero(inCoda, inCoda ? 'in coda · in lavorazione' : 'in coda · tutto inviato'),
        blocco: `<div class="ball-ins">
            ${u ? _ballNota(`Ultimo invio: ${numeroDi(u.quante, 'carta', 'carte')} ${_ballQuando(u.quando)}, ${u.inCorso ? `${u.inCorso} ancora in coda` : u.errori ? `${u.errori} da correggere` : u.quante === 1 ? 'trovata' : 'tutte trovate'}`) + _ballBarra(u.trovate / u.quante * 100)
                : _ballNota('Nessun invio recente')}
            ${_ballConteggi([inCoda, 'in coda'], [u ? u.trovate : '—', 'trovate'], [daCorreggere, 'da correggere'])}
            ${_ballPulsante(daCorreggere ? 'Correggi' : 'Aggiungi carta', "apriDettaglioWidget('inserimento', event)")}
        </div>`,
    }),

    binder: ({ totale, pubblici, copertine }) => ({
        inline: _ballNumero(totale, 'binder' + (pubblici ? ` · ${numeroDi(pubblici, 'pubblico', 'pubblici')}` : '')),
        blocco: `<div class="ball-cov ball-cov-fill">${copertine.map(v => `<span class="ball-cov-v">${_ballCopertina(v)}<small>${escapeHtml(v.nome)}</small></span>`).join('')}</div>`,
    }),

    condividi: ({ pubbliche, private: privati, copertine }) => ({
        inline: _ballNumero(pubbliche, `${pubbliche === 1 ? 'cosa pubblica' : 'cose pubbliche'} · ${numeroDi(privati, 'privata', 'private')}`),
        blocco: copertine.length ? `<div class="ball-cov">${copertine.map(_ballCopertina).join('')}</div>`
            : _ballNota('Rendi pubblico un binder o uno scaffale per condividerlo.', 'ball-attesa'),
    }),

    richieste: ({ totale, riservate, valore, immagini, oggetti }) => ({
        inline: _ballNumero(totale, 'da gestire' + (riservate ? ` · ${riservate} in corso` : ''), totale ? 'giu' : ''),
        blocco: (immagini.length ? `<div class="ball-th">${_ballFotine(immagini)}<span>${numeroDi(oggetti, 'oggetto', 'oggetti')}${valore ? ' · ' + formattaEuro(valore) : ''}</span></div>` : '') +
            _ballPulsante(totale || riservate ? 'Gestisci' : 'Apri Scambi', "apriDettaglioWidget('richieste', event)"),
    }),

    achievement: ({ posseduti, totale, ultime }) => ({
        inline: _ballNumero(posseduti, `di ${totale}`),
        blocco: !ultime.length ? _ballNota('La prima medaglia arriva con il primo traguardo.', 'ball-attesa')
            : `<div class="ball-medaglie">${ultime.map(u => `<span class="ball-medaglia r-${u.rarita}" title="${escapeHtml(u.titolo)}"><i class="fa-solid fa-trophy"></i></span>`).join('')}</div>` +
                _ballNota(`ultimo: “${escapeHtml(ultime[0].titolo)}”, ${_ballQuando(ultime[0].quando)}`),
    }),

    scaffali: ({ totale, prodotti }) => ({
        inline: _ballNumero(totale, `${totale === 1 ? 'scaffale' : 'scaffali'} · ${numeroDi(prodotti, 'prodotto', 'prodotti')}`),
        blocco: `<div class="ball-ripiano">${[26, 20, 24, 18, 26, 22, 20].slice(0, prodotti).map((alta, i) => `<b style="left:${10 + i * 26}px;height:${alta}px;background:${_BALL_TAVOLOZZA[i]}"></b>`).join('')}</div>`,
    }),

    sealed: ({ totale, valore, lista }) => ({
        inline: _ballNumero(totale, (totale === 1 ? 'prodotto' : 'prodotti') + (valore ? ' · ' + formattaEuroTondo(valore) : '')),
        blocco: !lista.length ? '' : `<div class="ball-riga-set">${lista.map(p => _ballRiga(escapeHtml(p.nome), formattaEuroTondo(p.prezzo))).join('')}</div>`,
    }),

    suggerimento: ({ daFare, opportunita, nonLette, missioni, dispositivi }) => {
        const scheda = (s, urgente) => `<div class="ball-co-it${urgente ? ' al' : ''} ball-clic"${_ballTocca(`apriDettaglioWidget('${s.tab}', event)`)}>
                <span class="ball-co-ic ${urgente ? 'r' : 'p'}"><i class="fa-solid ${s.icona}"></i></span>
                <span class="n"><b>${s.testo}</b><span>${s.sotto}</span></span>
                ${s.immagini && s.immagini.length ? `<span class="th">${_ballFotine(s.immagini)}</span>` : ''}
                <i class="fa-solid fa-chevron-right"></i>
            </div>`;
        const qualcosa = daFare.length || opportunita.length;
        return {
            inline: _ballNumero(daFare.length, qualcosa ? `da fare adesso · ${opportunita.length} opportunità` : nonLette ? 'non tutto si è letto' : 'tutto in ordine', daFare.length ? 'giu' : ''),
            blocco: `<div class="ball-co">
                ${daFare.map(s => scheda(s, true)).join('')}
                ${opportunita.length ? `<div class="ball-co-sez">Opportunità</div>${opportunita.map(s => scheda(s)).join('')}` : ''}
                ${nonLette ? `<div class="ball-co-vuoto">Non riesco a leggere ${nonLette}</div>` : qualcosa ? '' : '<div class="ball-co-vuoto"><i class="fa-solid fa-circle-check"></i> Niente da fare adesso</div>'}
                <div class="ball-co-foot">
                    <div class="ball-clic"${_ballTocca("apriDettaglioWidget('missioni', event)")}><b>Missioni di oggi</b><span>${missioni ? `${missioni.fatte} di ${missioni.totali}` : '—'}</span>${missioni ? _ballBarra(missioni.fatte / missioni.totali * 100) : ''}</div>
                    <div><b>${dispositivi ? '<span class="ball-co-dot"></span>' : ''}Il gruppo adesso</b><span>${dispositivi ? 'qualcuno sta lavorando' : dispositivi === null ? '—' : 'nessuno al lavoro'}</span></div>
                </div>
            </div>`,
        };
    },

    estensione: ({ rilevata, versione, aiutaGruppo, ultima, aggiornamento }) => !rilevata ? {
        inline: _ballTesto('○ Non rilevata', 'serve per aggiornare i prezzi e aiutare il gruppo', 'ball-attesa'),
        blocco: _ballPulsante('Come installarla', '_widgetEstensioneApriIstruzioni(false)'),
    } : {
        inline: _ballTesto('● Attiva', `v${escapeHtml(versione)} · su questo computer`, 'su') + _ballPill(aiutaGruppo ? 'aiuta il gruppo' : 'aiuto disattivo', aiutaGruppo),
        blocco: !aggiornamento ? '' : _ballNota(`<b style="color:var(--primary-text, var(--primary))">Aggiornamento disponibile: v${escapeHtml(ultima)}</b>`) + _ballPulsante('Aggiorna', '_widgetEstensioneApriIstruzioni(true)'),
    },

    prezzi: ({ scaduti, totale }) => {
        const aggiornati = totale - scaduti;
        return {
            inline: scaduti ? _ballNumero(scaduti, 'da aggiornare', 'attento') : _ballNumero(totale, 'tutti aggiornati'),
            blocco: `<div class="ball-prz">
                <div class="ball-quota"><div class="ball-barra-testo"><span>Aggiornati</span><span>${aggiornati} di ${totale}</span></div>${_ballBarra(totale ? aggiornati / totale * 100 : 100)}</div>
                ${_ballConteggi([aggiornati, 'aggiornati'], [scaduti, 'da aggiornare'], [totale, 'totale'])}
                ${_ballPulsante('Apri Controllo prezzi', "apriDettaglioWidget('prezzi', event)")}
            </div>`,
        };
    },

    visualizzazione: ({ totale, valore, nSealed, nWishlist, ultime, aggiunteRecenti }) => ({
        inline: _ballNumero(totale.toLocaleString('it-IT'), `${totale === 1 ? 'carta' : 'carte'} · ${formattaEuro(valore)}`),
        blocco: `<div class="ball-chips"><span>Carte ${totale}</span><span>Sealed ${nSealed}</span><span>Wishlist ${nWishlist}</span></div>` +
            (ultime.length ? `<div class="ball-strip ball-strip-fill">${ultime.map(c => _ballMiniCarta(c, _ballApriCarta(c.id))).join('')}</div>` : '') +
            (aggiunteRecenti ? _ballNota(`+${aggiunteRecenti} negli ultimi 14 giorni`) : ''),
    }),

    location: ({ voci, totale, inAttesa }) => {
        const somma = voci.reduce((t, v) => t + v.valore, 0) || 1;
        return {
            inline: _ballNumero(totale, 'location' + (totale ? ` · la più preziosa è ${escapeHtml(voci[0].nome)}` : '')),
            blocco: (inAttesa ? `<div class="ball-riga ball-clic"${_ballTocca("collApriCon({ location: '?' }, event)")}>${_ballPill(`<i class="fa-solid fa-circle-question"></i> ${numeroDi(inAttesa, 'carta', 'carte')} in “?”`)}</div>` : '') +
                voci.slice(0, 3).map(v => _ballRigaBarra(escapeHtml(v.nome), formattaEuro(v.valore), v.valore / somma * 100, `collApriCon({ location: '${escapeJsAttr(v.nome)}' }, event)`)).join(''),
        };
    },

    match: ({ scambio, wishlist }) => {
        const totale = scambio + wishlist;
        return {
            inline: totale ? _ballNumero(totale, totale === 1 ? 'corrispondenza' : 'corrispondenze', 'su') + _ballPill('da vedere', true) : _ballNumero(0, 'nessuna novità'),
            blocco: _ballConteggi([scambio, 'Scambio'], [wishlist, 'Wishlist']) + (totale ? _ballPulsante('Vedi Match', "apriDettaglioWidget('match', event)") : ''),
        };
    },

    chat: ({ totale, conversazioni }) => ({
        inline: totale ? _ballNumero(totale, totale === 1 ? 'messaggio non letto' : 'messaggi non letti') + _ballPill(numeroDi(totale, 'nuovo', 'nuovi'), true) : _ballNumero(0, 'nessun messaggio'),
        blocco: conversazioni.map(c => _ballRiga(escapeHtml(c.label), c.count, `_chatDaTessera('${c.ownerAltro}', '${escapeJsAttr(c.label)}', event)`)).join(''),
    }),
};

// Senza dati (non ancora letti, non riusciti) la tessera grande dice le stesse righe di quella piccola.
function _ballCorpoWidget(id, { righe, dati }) {
    try {
        if (dati) return _ballCORPI[id](dati);
    } catch (e) {
        console.error(`Tessera ${id}:`, e);
    }
    return { inline: `<div class="ball-righe-testo">${righe.map(r => `<span>${escapeHtml(r)}</span>`).join('')}</div>` };
}

// Cestino (Impostazioni → Account e dati): ripristina o elimina per sempre.

const CESTINO_GIORNI = 30;
const CESTINO_PAGINA = 100;
let _cestinoVoci = [];       // quelle già lette, dalla più recente
let _cestinoTotale = 0;
let _cestinoInCorso = null;

function cestinoAggiorna() {
    if (_cestinoInCorso) return _cestinoInCorso;
    _cestinoInCorso = _cestinoCarica(0).finally(() => { _cestinoInCorso = null; });
    return _cestinoInCorso;
}

async function _cestinoCarica(inizio) {
    const card = document.getElementById('impCestinoCard');
    if (!card) return;
    let risposta;
    try {
        risposta = await cestinoLista(new Date(Date.now() - CESTINO_GIORNI * 86400000).toISOString(), inizio, CESTINO_PAGINA);
    } catch (e) {
        risposta = { data: null, error: e };
    }
    const { data, error, count } = risposta || {};
    if (error) {
        if (_cestinoTabellaAssente(error)) { _cestinoAttivo = false; card.style.display = 'none'; return; }
        console.error('[cestino] lettura:', error.message || error);
        card.style.display = '';
        _cestinoMessaggio('Non riesco a leggere il cestino: riprova tra poco.', true);
        return;
    }
    _cestinoAttivo = true;
    card.style.display = '';
    _cestinoMessaggio('', false);
    const prima = inizio ? _cestinoVoci : [];
    const giaLette = new Set(prima.map(v => v.id));
    _cestinoVoci = prima.concat((data || []).filter(v => !giaLette.has(v.id)));
    _cestinoTotale = Math.max(count || 0, _cestinoVoci.length);
    _cestinoRender();
}

function _cestinoTogli(v) {
    _cestinoVoci = _cestinoVoci.filter(x => x.id !== v.id);
    _cestinoTotale--;
    _cestinoRender();
}

function _cestinoTabellaAssente(error) {
    const codice = String(error && error.code || '');
    const testo = String(error && error.message || '');
    return codice === 'PGRST205' || codice === '42P01' || (/cestino/i.test(testo) && /schema cache|does not exist/i.test(testo));
}

function _cestinoMessaggio(testo, errore) {
    const el = document.getElementById('impCestinoMsg');
    if (!el) return;
    el.textContent = testo || '';
    el.classList.toggle('imp-cestino-msg-errore', !!errore);
    el.style.display = testo ? '' : 'none';
}

function _cestinoRender() {
    const lista = document.getElementById('impCestinoLista');
    const riassunto = document.getElementById('impCestinoRiassunto');
    const svuota = document.getElementById('impCestinoSvuota');
    if (!lista) return;
    const n = _cestinoTotale;
    if (riassunto) {
        riassunto.textContent = n
            ? `${n.toLocaleString('it-IT')} ${n === 1 ? 'elemento' : 'elementi'}: ognuno resta qui ${CESTINO_GIORNI} giorni, poi sparisce`
            : `Le carte e i sealed che elimini restano qui ${CESTINO_GIORNI} giorni`;
    }
    if (svuota) {
        _cestinoAzzeraConferma(svuota);
        svuota.style.display = n ? '' : 'none';
    }
    lista.textContent = '';
    if (!n) {
        const vuoto = document.createElement('p');
        vuoto.className = 'imp-nota';
        vuoto.textContent = 'Nessun elemento eliminato negli ultimi ' + CESTINO_GIORNI + ' giorni.';
        lista.appendChild(vuoto);
        return;
    }
    const frammento = document.createDocumentFragment();
    _cestinoVoci.forEach(v => frammento.appendChild(_cestinoRiga(v)));
    const restano = n - _cestinoVoci.length;
    if (restano > 0) {
        const altri = document.createElement('button');
        altri.type = 'button';
        altri.id = 'impCestinoAltri';
        altri.className = 'btn-secondary imp-btn';
        altri.textContent = restano > CESTINO_PAGINA
            ? `Mostra altri ${CESTINO_PAGINA} (ne restano ${restano.toLocaleString('it-IT')})`
            : `Mostra gli ultimi ${restano}`;
        altri.addEventListener('click', () => {
            altri.disabled = true;
            _cestinoCarica(_cestinoVoci.length).finally(() => { altri.disabled = false; });
        });
        frammento.appendChild(altri);
    }
    lista.appendChild(frammento);
}

function _cestinoIcona(tabella) {
    const i = document.createElement('i');
    i.className = tabella === 'carte' ? 'fa-solid fa-clone' : 'fa-solid fa-box';
    return i;
}

function _cestinoNome(v) {
    return v.nome || (v.tabella === 'carte' ? 'Carta senza nome' : 'Prodotto senza nome');
}

function _cestinoDettagli(v) {
    const carta = v.tabella === 'carte';
    const parti = [carta ? 'Carta' : 'Sealed'];
    if (!carta && v.set_espansione) parti.push(v.set_espansione);
    if (v.codice) parti.push(v.codice);
    const qty = Number(v.qty);
    if (qty > 1) parti.push('×' + qty);
    const quando = new Date(v.eliminato_il);
    if (!isNaN(quando.getTime())) {
        parti.push((carta ? 'eliminata' : 'eliminato') + ' il '
            + quando.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' })
            + ' alle ' + quando.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }));
        const restano = CESTINO_GIORNI - Math.floor((Date.now() - quando.getTime()) / 86400000);
        parti.push(restano > 1 ? `ancora ${restano} giorni` : (restano === 1 ? 'ancora 1 giorno' : 'ultimo giorno'));
    }
    return parti.join(' · ');
}

function _cestinoRiga(v) {
    const riga = document.createElement('div');
    riga.className = 'imp-cestino-riga';

    const mini = document.createElement('span');
    mini.className = 'imp-cestino-mini';
    const src = (v.immagine && typeof _urlImmagineVisualizzabile === 'function') ? _urlImmagineVisualizzabile(v.immagine, 80) : null;
    if (src) {
        const img = document.createElement('img');
        img.alt = '';
        img.loading = 'lazy';
        img.onerror = () => { img.remove(); mini.appendChild(_cestinoIcona(v.tabella)); };
        img.src = src;
        mini.appendChild(img);
    } else {
        mini.appendChild(_cestinoIcona(v.tabella));
    }

    const testo = document.createElement('div');
    testo.className = 'imp-cestino-testo';
    const nome = document.createElement('b');
    nome.textContent = _cestinoNome(v);
    const info = document.createElement('small');
    info.textContent = _cestinoDettagli(v);
    testo.append(nome, info);

    const azioni = document.createElement('div');
    azioni.className = 'imp-cestino-azioni';
    const ripristina = document.createElement('button');
    ripristina.type = 'button';
    ripristina.className = 'btn-main imp-btn';
    ripristina.innerHTML = '<i class="fa-solid fa-rotate-left"></i> Ripristina';
    ripristina.addEventListener('click', () => _cestinoRipristina(v, ripristina));
    const elimina = document.createElement('button');
    elimina.type = 'button';
    elimina.className = 'btn-secondary imp-btn imp-cestino-elimina';
    elimina.title = 'Elimina per sempre';
    elimina.setAttribute('aria-label', 'Elimina per sempre');
    elimina.innerHTML = '<i class="fa-solid fa-xmark"></i>';
    elimina.addEventListener('click', () => _cestinoEliminaUno(v, elimina));
    azioni.append(ripristina, elimina);

    riga.append(mini, testo, azioni);
    return riga;
}

function _cestinoChiediConferma(bottone, testoConferma) {
    if (bottone.dataset.conferma === '1') { _cestinoAzzeraConferma(bottone); return true; }
    bottone._htmlOriginale = bottone.innerHTML;
    bottone.dataset.conferma = '1';
    bottone.classList.add('imp-cestino-conferma');
    bottone.textContent = testoConferma;
    clearTimeout(bottone._timerConferma);
    bottone._timerConferma = setTimeout(() => _cestinoAzzeraConferma(bottone), 4000);
    return false;
}

function _cestinoAzzeraConferma(bottone) {
    clearTimeout(bottone._timerConferma);
    if (bottone.dataset.conferma === '1' && bottone._htmlOriginale != null) bottone.innerHTML = bottone._htmlOriginale;
    delete bottone.dataset.conferma;
    bottone.classList.remove('imp-cestino-conferma');
}

function _cestinoRifiutoPrevisto(error) {
    return /già nella collezione|non trovato nel cestino/i.test(String(error && error.message || ''));
}

async function _cestinoRipristina(v, bottone) {
    if (bottone.disabled) return;
    bottone.disabled = true;
    _cestinoMessaggio('', false);
    let risposta;
    try {
        risposta = await cestinoRipristina(v.id);
    } catch (e) {
        risposta = { error: e };
    }
    const { error } = risposta || {};
    if (error) {
        bottone.disabled = false;
        if (_cestinoRifiutoPrevisto(error)) {
            _cestinoMessaggio(String(error.message) + '.', true);
        } else {
            console.error('[cestino] ripristino:', error.message || error);
            _cestinoMessaggio('Ripristino non riuscito: riprova tra poco.', true);
        }
        return;
    }
    _cestinoTogli(v);
    _cestinoMessaggio('✓ ' + _cestinoNome(v) + (v.tabella === 'carte' ? ' è tornata dov\'era.' : ' è tornato dov\'era.'), false);
    try {
        if (v.tabella === 'carte' && typeof caricaCarteReali === 'function') await caricaCarteReali();
        if (v.tabella === 'prodotti_sealed' && typeof caricaProdottiSealedReali === 'function') await caricaProdottiSealedReali();
    } catch (e) {
        console.error('[cestino] ricarica dopo il ripristino:', e);
    }
}

async function _cestinoEliminaUno(v, bottone) {
    if (bottone.disabled) return;
    if (!_cestinoChiediConferma(bottone, 'Elimina')) return;
    bottone.disabled = true;
    _cestinoMessaggio('', false);
    let risposta;
    try {
        risposta = await cestinoEliminaDefinitivo(v.id);
    } catch (e) {
        risposta = { error: e };
    }
    const { error } = risposta || {};
    if (error) {
        bottone.disabled = false;
        console.error('[cestino] eliminazione:', error.message || error);
        _cestinoMessaggio('Eliminazione non riuscita: riprova tra poco.', true);
        return;
    }
    _cestinoTogli(v);
    _cestinoMessaggio('Eliminato per sempre: ' + _cestinoNome(v) + '.', false);
}

async function cestinoSvuotaChiedi() {
    const bottone = document.getElementById('impCestinoSvuota');
    if (!bottone || bottone.disabled) return;
    if (!_cestinoChiediConferma(bottone, 'Tocca di nuovo per svuotare')) return;
    const userId = await authGetUserId();
    if (!userId) return;
    bottone.disabled = true;
    _cestinoMessaggio('', false);
    let risposta;
    try {
        risposta = await cestinoSvuota(userId);
    } catch (e) {
        risposta = { error: e };
    }
    bottone.disabled = false;
    const { error } = risposta || {};
    if (error) {
        console.error('[cestino] svuota:', error.message || error);
        _cestinoMessaggio('Non riesco a svuotare il cestino: riprova tra poco.', true);
        return;
    }
    _cestinoVoci = [];
    _cestinoTotale = 0;
    _cestinoRender();
    _cestinoMessaggio('Cestino svuotato.', false);
}

let _cestinoAttivo = null;

async function cestinoAttivo() {
    if (_cestinoAttivo !== null) return _cestinoAttivo;
    try {
        const { error } = await cestinoPresente();
        if (!error) _cestinoAttivo = true;
        else if (_cestinoTabellaAssente(error)) _cestinoAttivo = false;
    } catch (_) {   }
    return _cestinoAttivo === true;
}

function cestinoTestoConferma(attivo) {
    return attivo
        ? 'Resta nel cestino per ' + CESTINO_GIORNI + ' giorni (Impostazioni → Account e dati).'
        : 'Questa azione non si può annullare.';
}

function cestinoOffriAnnulla(tabella, oggetti, testo, dopo) {
    const lista = (oggetti || []).filter(o => o && o.id != null);
    if (!lista.length || _cestinoAttivo === false) { avvisoBreve(testo, { tipo: 'ok' }); return; }
    avvisoBreve(testo, {
        tipo: 'ok', durata: 6000,
        azione: { etichetta: 'Annulla', fn: () => cestinoAnnullaEliminazione(tabella, lista, dopo) },
    });
}

async function cestinoAnnullaEliminazione(tabella, oggetti, dopo) {
    const ids = [...new Set(oggetti.map(o => String(o.id)))];
    let voci = null;
    try {
        const { data, error } = await cestinoVociPerOggetti(tabella, ids);
        if (!error) voci = data || [];
        else console.error('[cestino] annulla:', error.message || error);
    } catch (e) {
        console.error('[cestino] annulla:', e);
    }
    if (!voci || !voci.length) {
        mostraAvviso('❌ Non riesco ad annullare: se il cestino è attivo trovi tutto in Impostazioni → Account e dati.');
        return;
    }
    const daRipristinare = new Map();
    voci.forEach(v => { if (!daRipristinare.has(String(v.oggetto_id))) daRipristinare.set(String(v.oggetto_id), v.id); });
    const daFare = [...daRipristinare.values()];
    const attesa = daFare.length > 20 ? avvisoBreve(`Rimetto a posto ${daFare.length} oggetti…`, { tipo: 'info', durata: 120000 }) : null;
    let riusciti = 0;
    for (let i = 0; i < daFare.length; i += 10) {   // dieci alla volta: una per una, con mille carte, ci vorrebbero minuti
        await Promise.all(daFare.slice(i, i + 10).map(async (idVoce) => {
            try {
                const { error } = await cestinoRipristina(idVoce);
                if (error) console.error('[cestino] annulla, ripristino:', error.message || error);
                else riusciti++;
            } catch (e) {
                console.error('[cestino] annulla, ripristino:', e);
            }
        }));
    }
    if (attesa) attesa.chiudi();
    try {
        if (typeof dopo === 'function') await dopo();
        else if (tabella === 'carte' && typeof caricaCarteReali === 'function') await caricaCarteReali();
        else if (tabella === 'prodotti_sealed' && typeof caricaProdottiSealedReali === 'function') await caricaProdottiSealedReali();
    } catch (e) {
        console.error('[cestino] ricarica dopo Annulla:', e);
    }
    const mancanti = ids.length - riusciti;
    if (!riusciti) mostraAvviso('❌ Annullamento non riuscito: trovi tutto nel cestino (Impostazioni → Account e dati).');
    else if (mancanti > 0) avvisoBreve(`Rimesse ${riusciti} su ${ids.length}: le altre sono nel cestino.`, { tipo: 'errore' });
    else avvisoBreve(ids.length === 1 ? 'Eliminazione annullata.' : `Eliminazione annullata: ${riusciti} rimesse a posto.`, { tipo: 'ok' });
}

// Binder: nome, copertina e sleeve, con l'approvazione di un admin. L'editor della sleeve è in ui/binder-sleeve.ui.js.

// Il nome scelto alla creazione gli altri lo leggono solo dopo l'approvazione (la richiesta la manda il DB, sql/213).
function _nomeNonVisto(oggetto, tipo) {
    if (!oggetto || !oggetto.nome_da_approvare) return null;
    const legge = `chi apre il link legge "${tipo === 'scaffale' ? 'Scaffale' : 'Binder'}"`;
    return oggetto.nome_stato === 'rejected'
        ? { titolo: 'Nome non approvato', testo: legge }
        : { titolo: 'Nome in attesa di un admin', testo: 'per ora ' + legge };
}

function _avvisaNomeNonVisto(oggetto, tipo) {
    const nota = _nomeNonVisto(oggetto, tipo);
    if (nota) avvisoBreve(`${nota.titolo}: ${nota.testo}.`, { durata: 7000 });
}

// Un nome o una foto «in revisione» aspetta la richiesta a un admin: parte qui, se non ce n'è già una. Chiamarla di
// nuovo riprova. Restituisce perché non è partita, o '' se è a posto.
async function _chiediApprovazione(userId, tipo, dati) {
    const { count } = await richiestePendentiConta(userId, tipo, dati);
    if (count) return '';
    const { error } = await creaRichiestaPendente(userId, tipo, dati);
    if (!error) return '';
    console.error('[approvazione] richiesta non partita:', tipo, error.message);
    return error.code ? error.message : 'controlla la connessione';
}

const _statoColorato = (colore, testo) => `<span style="color:${colore}; font-weight:600;">${testo}</span>`;
const _statoAttesa = (testo) => _statoColorato('#b8860b', '⏳ ' + testo);
const _statoNo = (testo, nota) => _statoColorato('var(--danger)', '❌ ' + testo + (nota ? ' — ' + escapeHtml(nota) : ''));
const _statoSi = (testo) => _statoColorato('var(--success)', '✅ ' + testo);
const _statoNonPartita = (motivo) => _statoNo('Un admin non è stato ancora avvisato', motivo) + ' <button type="button" class="btn-secondary" style="padding:0.2rem 0.6rem; font-size:0.75rem;" onclick="caricaDesignBinderAttivo()">Riprova</button>';

async function caricaDesignBinderAttivo() {
    await Promise.all([caricaNomeBinderAttivoStato(), _fotoBinderStato('binder_cover'), _fotoBinderStato('card_back')]);
}

async function caricaNomeBinderAttivoStato() {
    const statoEl = document.getElementById('binderNomeStato');
    const binder = _bindersElenco.find(b => String(b.id) === String(_binderAttivo));
    document.getElementById('binderNomeError').style.display = 'none';
    if (!binder) { statoEl.textContent = 'Apri un binder per proporne il nome.'; return; }

    const inRevisione = binder.nome_stato === 'pending';
    document.getElementById('binderNomeInput').value = inRevisione && binder.nome_proposto || binder.nome || '';

    if (inRevisione) {
        const intanto = binder.nome_da_approvare ? 'per ora chi apre il link legge "Binder"' : `nel frattempo resta visibile "${escapeHtml(binder.nome || '')}"`;
        statoEl.innerHTML = _statoAttesa(`"${escapeHtml(binder.nome_proposto || '')}" in revisione da un admin — ${intanto}`);
        const motivo = await _chiediApprovazione(await authGetUserId(), 'binder_nome', { binder_id: binder.id, nome_proposto: binder.nome_proposto });
        if (motivo && String(_binderAttivo) === String(binder.id)) statoEl.innerHTML = _statoNonPartita(motivo);
    } else if (binder.nome_stato === 'rejected') {
        statoEl.innerHTML = _statoNo('Proposta rifiutata', binder.nome_admin_note) + (binder.nome_da_approvare ? _statoColorato('var(--danger)', '. Chi apre il link legge "Binder"') : '');
    } else if (binder.nome_da_approvare) {
        statoEl.innerHTML = binder.stato_pubblicazione === 'pubblico'
            ? _statoAttesa('In attesa di un admin — per ora chi apre il link legge "Binder"')
            : 'Questo nome lo vedi solo tu. Se rendi pubblico il binder, prima di mostrarlo lo approva un admin.';
    } else {
        statoEl.innerHTML = _statoSi('Nome attuale approvato');
    }
}

async function proponiNomeBinderAttivo() {
    const inputEl = document.getElementById('binderNomeInput');
    const errEl = document.getElementById('binderNomeError');
    errEl.style.display = 'none';
    const nuovoNome = (inputEl.value || '').trim();

    const binder = _bindersElenco.find(b => String(b.id) === String(_binderAttivo));
    if (!binder) return;

    if (!nuovoNome) { errEl.textContent = 'Il nome non può essere vuoto.'; errEl.style.display = 'block'; return; }
    if (nuovoNome === binder.nome && !binder.nome_da_approvare) { errEl.textContent = 'È già il nome attuale.'; errEl.style.display = 'block'; return; }

    const userId = await authGetUserId();
    if (!userId) return;

    const { error } = await binderProponiNome(userId, binder.id, nuovoNome);
    if (error) { errEl.textContent = '❌ ' + error.message; errEl.style.display = 'block'; return; }

    binder.nome_proposto = nuovoNome;
    binder.nome_stato = 'pending';
    await caricaNomeBinderAttivoStato();        // manda anche la richiesta a un admin
}

// ── Copertina e sleeve ──

// Si caricano allo stesso modo: cambiano le misure, i testi e gli elementi della pagina (binderCover…, cardBack…).
const _FOTO_BINDER = {
    binder_cover: {
        el: 'binderCover', larga: 1024, alta: 1419, altriDati: {},
        manca: 'Nessuna copertina caricata ancora per questo binder.',
        inRevisione: 'In revisione da un admin — nel frattempo la copertina resta quella di prima (o quella generica)',
    },
    card_back: {
        el: 'cardBack', larga: CARD_BACK_W, alta: CARD_BACK_H, altriDati: { metadata: DEFAULT_STATE_CARD_BACK },
        manca: 'Nessuna sleeve caricata ancora per questo binder — verrà mostrato il retro di sistema.',
        inRevisione: 'In revisione da un admin — la vedi solo tu, gli altri vedono il retro di sistema nel frattempo',
    },
};

// Le foto di tutti i binder si leggono una volta sola, e di nuovo quando ne cambia una o si riapre Binders.
let _fotoBinder = null;

async function _fotoDelBinder(userId, binderId, slot) {
    const letta = _fotoBinder = _fotoBinder || userMediaDeiBinder(userId);
    const { data, error } = await letta;
    if (error) {
        console.error('[binder] copertine e sleeve:', error.message);
        if (_fotoBinder === letta) _fotoBinder = null;      // la prossima volta si riprova
        return null;
    }
    const indirizzi = await userMediaIndirizzi(data);        // tutti insieme: una richiesta sola
    const i = data.findIndex(m => m.slot === slot && String(m.binder_id) === String(binderId));
    return i < 0 ? null : { url: indirizzi[i], metadata: data[i].metadata };
}

// Come sta la foto del binder aperto: anteprima e approvazione. salvata = la sua riga, se è appena cambiata.
async function _fotoBinderStato(slot, salvata) {
    const { el, manca, inRevisione } = _FOTO_BINDER[slot];
    const statoEl = document.getElementById(el + 'Stato'), anteprimaEl = document.getElementById(el + 'Preview');
    document.getElementById(el + 'Error').style.display = 'none';
    statoEl.textContent = 'Caricamento…';
    anteprimaEl.innerHTML = '<i class="fa-solid fa-image" style="color:var(--text-muted);"></i>';
    if (slot === 'card_back') _sleeveEditorMostra(null);

    const binderId = _binderAttivo;
    const userId = await authGetUserId();
    if (!userId || !binderId) return;
    const { data: media, error } = salvata ? { data: salvata } : await userMediaGet(userId, binderId, slot);
    const [indirizzo] = media ? await userMediaIndirizzi([media]) : [];
    const motivo = media && media.status === 'pending' ? await _chiediApprovazione(userId, 'photo_upload', { media_id: media.id }) : '';
    if (_binderAttivo !== binderId) return;
    if (error) { statoEl.textContent = 'Errore nel controllare lo stato: ' + error.message; return; }
    if (!media) { statoEl.textContent = manca; return; }

    if (indirizzo) anteprimaEl.innerHTML = `<img src="${indirizzo}" alt="" style="width:100%; height:100%; object-fit:cover;">`;
    statoEl.innerHTML = media.source === 'default' ? _statoSi('Sfondo predefinito selezionato')
        : motivo ? _statoNonPartita(motivo)
        : media.status === 'pending' ? _statoAttesa(inRevisione)
        : media.status === 'approved' ? _statoSi('Approvata')
        : _statoNo('Rifiutata', media.admin_note);
    if (slot === 'card_back') _sleeveEditorMostra(media, indirizzo);
}

function _fotoBinderErrore(slot, testo) {
    const errEl = document.getElementById(_FOTO_BINDER[slot].el + 'Error');
    errEl.textContent = testo ? '❌ ' + testo : '';
    errEl.style.display = testo ? 'block' : 'none';
}

// Salva la foto nuova del binder aperto. prepara(percorso) dà i dati della sua riga, dopo averla caricata se serve.
async function _fotoBinderCambia(slot, prepara) {
    const binderId = _binderAttivo;   // intanto se ne può aprire un altro
    const userId = await authGetUserId();
    if (!userId || !binderId) return false;
    _fotoBinderErrore(slot, '');
    try {
        const { data: media, error } = await userMediaSalva({
            user_id: userId, binder_id: binderId, slot, admin_note: null, reviewed_at: null, reviewed_by: null,
            ..._FOTO_BINDER[slot].altriDati, ...await prepara(`${userId}/${binderId}/${slot}`),
        });
        if (error) throw error;
        _fotoBinder = null;
        if (_binderAttivo === binderId) {
            await _fotoBinderStato(slot, media);           // manda anche la richiesta a un admin
            if (slot === 'binder_cover') renderBinderContenuto();
        } else if (media.status === 'pending') {
            const motivo = await _chiediApprovazione(userId, 'photo_upload', { media_id: media.id });
            if (motivo) mostraAvviso('❌ Foto salvata, ma un admin non è stato ancora avvisato: ' + motivo + '. Riapri le impostazioni del binder.');
        }
        return true;
    } catch (e) {
        if (_binderAttivo === binderId) _fotoBinderErrore(slot, e.message);
        else mostraAvviso('❌ Foto del binder non salvata: ' + e.message);
        return false;
    }
}

async function caricaFotoBinder(slot, input) {
    const file = input.files && input.files[0];
    input.value = '';                 // così si può riscegliere la stessa foto
    if (!file) return;
    const { larga, alta } = _FOTO_BINDER[slot];
    await _fotoBinderCambia(slot, async (percorso) => {
        const { error } = await storageUploadUserMedia(percorso, await fotoRitaglia(file, larga, alta, 'image/png'));
        if (error) throw error;
        return { storage_path: percorso, source: 'upload', status: 'pending' };
    });
}

async function _fotoBinderScegliPredefinita(slot, file) {
    const fatto = await _fotoBinderCambia(slot, () => ({ storage_path: `${slot}/${file}`, source: 'default', status: 'approved' }));
    if (fatto) document.getElementById(_FOTO_BINDER[slot].el + 'GalleriaWrap').style.display = 'none';
}

async function fotoBinderGalleria(slot) {
    const { el } = _FOTO_BINDER[slot];
    const riquadro = document.getElementById(el + 'GalleriaWrap'), griglia = document.getElementById(el + 'GalleriaGrid');
    const apri = riquadro.style.display === 'none';
    riquadro.style.display = apri ? 'block' : 'none';
    if (!apri) return;
    const nota = (testo, colore) => { griglia.innerHTML = `<span style="font-size:0.75rem; color:var(--${colore});">${escapeHtml(testo)}</span>`; };
    nota('Caricamento…', 'text-muted');

    const { data, error } = await storageListDefaultAssets(slot);
    if (error) { nota('Errore: ' + error.message, 'danger'); return; }
    const file = (data || []).filter(f => f.name && !f.name.startsWith('.'));
    if (!file.length) { nota('Nessun default disponibile ancora.', 'text-muted'); return; }
    griglia.innerHTML = file.map(f => `<img class="bn-predefinita" src="${escapeHtml(storageDefaultAssetPublicUrl(`${slot}/${f.name}`))}" title="${escapeHtml(f.name)}" alt="" tabindex="0" role="button" aria-label="Usa l'immagine ${escapeHtml(f.name)}" onclick="_fotoBinderScegliPredefinita('${slot}', this.title)">`).join('');
}

// Binder: nome, copertina, editor del retro carta.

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

async function caricaDesignBinderAttivo() {
    await caricaNomeBinderAttivoStato();
    await Promise.all([caricaCopertinaBinderAttivoStato(), caricaSleeveBinderAttivoStato()]);
}

async function caricaNomeBinderAttivoStato() {
    const statoEl = document.getElementById('binderNomeStato');
    const inputEl = document.getElementById('binderNomeInput');
    if (!statoEl || !inputEl) return;
    document.getElementById('binderNomeError').style.display = 'none';

    const binder = _bindersElenco.find(b => String(b.id) === String(_binderAttivo));
    if (!binder) { statoEl.textContent = 'Apri un binder per proporne il nome.'; return; }

    inputEl.value = binder.nome_proposto && binder.nome_stato === 'pending' ? binder.nome_proposto : (binder.nome || '');

    if (binder.nome_stato === 'pending') {
        const intanto = binder.nome_da_approvare ? 'per ora chi apre il link legge "Binder"' : `nel frattempo resta visibile "${escapeHtml(binder.nome || '')}"`;
        statoEl.innerHTML = `<span style="color:#b8860b; font-weight:600;">⏳ "${escapeHtml(binder.nome_proposto || '')}" in revisione da un admin — ${intanto}</span>`;
    } else if (binder.nome_stato === 'rejected') {
        statoEl.innerHTML = '<span style="color:var(--danger); font-weight:600;">❌ Proposta rifiutata' + (binder.nome_admin_note ? ' — ' + escapeHtml(binder.nome_admin_note) : '') + (binder.nome_da_approvare ? '. Chi apre il link legge "Binder"' : '') + '</span>';
    } else if (binder.nome_da_approvare) {
        statoEl.innerHTML = binder.stato_pubblicazione === 'pubblico'
            ? '<span style="color:#b8860b; font-weight:600;">⏳ In attesa di un admin — per ora chi apre il link legge "Binder"</span>'
            : 'Questo nome lo vedi solo tu. Se rendi pubblico il binder, prima di mostrarlo lo approva un admin.';
    } else {
        statoEl.innerHTML = '<span style="color:var(--success); font-weight:600;">✅ Nome attuale approvato</span>';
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

    const { error: errProponi } = await binderProponiNome(userId, binder.id, nuovoNome);
    if (errProponi) { errEl.textContent = '❌ ' + errProponi.message; errEl.style.display = 'block'; return; }

    binder.nome_proposto = nuovoNome;
    binder.nome_stato = 'pending';

    const { error: errRichiesta } = await creaRichiestaPendente(userId, 'binder_nome', { binder_id: binder.id, nome_proposto: nuovoNome });
    if (errRichiesta) console.error('Nome proposto ma richiesta non collegata:', errRichiesta.message);

    await caricaNomeBinderAttivoStato();
}

function _convertiImmagineCopertina(file) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            URL.revokeObjectURL(url);
            const canvas = document.createElement('canvas');
            canvas.width = BINDER_COVER_W;
            canvas.height = BINDER_COVER_H;
            const ctx = canvas.getContext('2d');
            const scala = Math.max(BINDER_COVER_W / img.width, BINDER_COVER_H / img.height);
            const wScalata = img.width * scala;
            const hScalata = img.height * scala;
            const dx = (BINDER_COVER_W - wScalata) / 2;
            const dy = (BINDER_COVER_H - hScalata) / 2;
            ctx.drawImage(img, dx, dy, wScalata, hScalata);
            canvas.toBlob((blob) => {
                if (!blob) { reject(new Error('Conversione non riuscita.')); return; }
                resolve(blob);
            }, 'image/png');
        };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('FORMATO_NON_LEGGIBILE')); };
        img.src = url;
    });
}

async function caricaCopertinaBinderAttivoStato() {
    const statoEl = document.getElementById('binderCoverStato');
    const previewEl = document.getElementById('binderCoverPreview');
    const errEl = document.getElementById('binderCoverError');
    if (!statoEl || !previewEl) return;
    errEl.style.display = 'none';
    statoEl.textContent = 'Caricamento…';
    previewEl.innerHTML = '<i class="fa-solid fa-image" style="color:var(--text-muted);"></i>';
    const binderId = _binderAttivo;

    const userId = await authGetUserId();
    if (!userId || !binderId) { statoEl.textContent = 'Apri un binder per gestirne la copertina.'; return; }

    const { data: media, error } = await userMediaGet(userId, binderId, 'binder_cover');
    if (_binderAttivo !== binderId) return;
    if (error) { statoEl.textContent = 'Errore nel controllare lo stato: ' + error.message; return; }

    if (!media) { statoEl.textContent = 'Nessuna copertina caricata ancora per questo binder.'; return; }

    let previewUrl = null;
    if (media.source === 'default') {
        const { data: pub } = storageDefaultAssetPublicUrl(media.storage_path);
        previewUrl = pub?.publicUrl || null;
    } else {
        const { data: signed } = await storageSignedUrlUserMedia(media.storage_path);
        if (_binderAttivo !== binderId) return;
        previewUrl = signed?.signedUrl || null;
    }
    if (previewUrl) previewEl.innerHTML = `<img src="${previewUrl}" style="width:100%; height:100%; object-fit:cover;">`;

    if (media.source === 'default') {
        statoEl.innerHTML = '<span style="color:var(--success); font-weight:600;">✅ Sfondo predefinito selezionato</span>';
    } else if (media.status === 'pending') {
        statoEl.innerHTML = '<span style="color:#b8860b; font-weight:600;">⏳ In revisione da un admin — nel frattempo la copertina resta quella di prima (o quella generica)</span>';
    } else if (media.status === 'approved') {
        statoEl.innerHTML = '<span style="color:var(--success); font-weight:600;">✅ Approvata</span>';
    } else if (media.status === 'rejected') {
        statoEl.innerHTML = '<span style="color:var(--danger); font-weight:600;">❌ Rifiutata' + (media.admin_note ? ' — ' + escapeHtml(media.admin_note) : '') + '</span>';
    }
}

async function gestisciUploadCopertinaBinderAttivo(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const errEl = document.getElementById('binderCoverError');
    errEl.style.display = 'none';
    const binderId = _binderAttivo;   // durante il caricamento se ne può aprire un altro

    if (!binderId) { errEl.textContent = 'Apri un binder prima di caricare una copertina.'; errEl.style.display = 'block'; return; }

    let pngBlob;
    try {
        pngBlob = await _convertiImmagineCopertina(file);
    } catch (e) {
        errEl.textContent = e.message === 'FORMATO_NON_LEGGIBILE'
            ? '❌ Il tuo dispositivo ha salvato questa foto in un formato che il sito non riesce a leggere (capita spesso con le foto scattate su iPhone, formato HEIC). Su iPhone: Impostazioni → Foto → Formato foto → scegli "Più compatibile", oppure scegli "Più piccola" quando condividi/esporti la foto. Poi riprova.'
            : '❌ Errore nella conversione dell\'immagine: ' + e.message;
        errEl.style.display = 'block';
        event.target.value = '';
        return;
    }

    const { error } = await _salvaCopertinaBinder(binderId, pngBlob);
    if (error) { errEl.textContent = '❌ ' + error.message; errEl.style.display = 'block'; event.target.value = ''; return; }

    event.target.value = '';
    await caricaCopertinaBinderAttivoStato();
    await renderGrigliaBinders();
}

async function _salvaCopertinaBinder(binderId, pngBlob) {
    const userId = await authGetUserId();
    if (!userId) return { error: new Error('Sessione non valida.') };

    const path = `${userId}/${binderId}/binder_cover`;
    const { error: errUpload } = await storageUploadUserMedia(path, pngBlob);
    if (errUpload) return { error: errUpload };

    const { data: mediaRow, error: errUpsert } = await userMediaUpsertELeggi({
        user_id: userId,
        binder_id: binderId,
        slot: 'binder_cover',
        storage_path: path,
        source: 'upload',
        status: 'pending',
        admin_note: null,
        reviewed_at: null,
        reviewed_by: null,
    });
    if (errUpsert) return { error: errUpsert };

    const { error: errRichiesta } = await creaRichiestaPendente(userId, 'photo_upload', { media_id: mediaRow.id });
    if (errRichiesta) console.error('Copertina registrata ma richiesta non collegata:', errRichiesta.message);

    _coperturaBinderCache.delete(binderId);
    return { error: null };
}

function toggleGalleriaDefaultCopertinaBinderAttivo() {
    const wrap = document.getElementById('binderCoverGalleriaWrap');
    const show = wrap.style.display === 'none';
    wrap.style.display = show ? 'block' : 'none';
    if (show) _caricaGalleriaDefault('binder_cover', 'binderCoverGalleriaGrid', selezionaDefaultCopertinaBinderAttivo);
}

async function selezionaDefaultCopertinaBinderAttivo(filename) {
    const errEl = document.getElementById('binderCoverError');
    errEl.style.display = 'none';
    const binderId = _binderAttivo;

    const userId = await authGetUserId();
    if (!userId || !binderId) { errEl.textContent = 'Apri un binder prima.'; errEl.style.display = 'block'; return; }

    const { error } = await userMediaUpsert({
        user_id: userId,
        binder_id: binderId,
        slot: 'binder_cover',
        storage_path: `binder_cover/${filename}`,
        source: 'default',
        status: 'approved',
        admin_note: null,
        reviewed_at: null,
        reviewed_by: null,
    });
    if (error) { errEl.textContent = '❌ Errore: ' + error.message; errEl.style.display = 'block'; return; }

    document.getElementById('binderCoverGalleriaWrap').style.display = 'none';
    _coperturaBinderCache.delete(binderId);
    await caricaCopertinaBinderAttivoStato();
    await renderGrigliaBinders();
}

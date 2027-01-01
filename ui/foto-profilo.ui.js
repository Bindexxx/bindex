// Foto profilo e avatar.

let _fpCacheUrl = new Map();

async function fotoProfiloRenderImpostazioni() {
    const box = document.getElementById('fotoProfiloBox');
    if (!box) return;
    const userId = await authGetUserId();
    if (!userId) return;
    const { data: riga } = await fotoProfiloMia(userId);
    const [anteprima] = riga ? await userMediaIndirizzi([riga]) : [];
    const motivo = riga && riga.status === 'pending' ? await _chiediApprovazione(userId, 'photo_upload', { media_id: riga.id }) : '';
    const stato = !riga ? '' : riga.status === 'approved'
        ? '<span class="fp-stato ok"><i class="fa-solid fa-check"></i> Approvata: la vede il gruppo</span>'
        : riga.status === 'rejected'
            ? `<span class="fp-stato ko"><i class="fa-solid fa-xmark"></i> Rifiutata${riga.admin_note ? ': ' + escapeHtml(riga.admin_note) : ''}</span>`
            : motivo
                ? `<span class="fp-stato ko"><i class="fa-solid fa-xmark"></i> L'amministratore non è stato ancora avvisato: ${escapeHtml(motivo)}</span> <button type="button" class="btn-secondary" style="padding:0.2rem 0.6rem; font-size:0.75rem;" onclick="fotoProfiloRenderImpostazioni()">Riprova</button>`
                : '<span class="fp-stato att"><i class="fa-regular fa-clock"></i> In attesa di approvazione</span>';
    box.innerHTML = `
        <div class="fp-riga">
            <div class="fp-avatar" ${anteprima ? `style="background-image:url('${anteprima}')"` : ''}>${anteprima ? '' : '<i class="fa-solid fa-user"></i>'}</div>
            <div class="fp-testo">
                <b>Foto profilo</b>
                <span>La vedono gli altri del gruppo dopo l'approvazione dell'amministratore.</span>
                ${stato}
            </div>
        </div>
        <label class="btn-secondary fp-scegli"><input type="file" accept="image/*" onchange="fotoProfiloCarica(this)"><i class="fa-solid fa-camera"></i> ${riga ? 'Cambia foto' : 'Scegli foto'}</label>
        <p class="fp-errore" id="fotoProfiloErrore" style="display:none;"></p>`;
}

async function fotoProfiloCarica(input) {
    const file = input.files && input.files[0];
    input.value = '';
    if (!file) return;
    const errEl = document.getElementById('fotoProfiloErrore');
    const errore = (t) => { if (errEl) { errEl.textContent = '❌ ' + t; errEl.style.display = ''; } };
    const userId = await authGetUserId();
    if (!userId) return;
    let blob;
    try { blob = await fotoRitaglia(file, 384, 384, 'image/jpeg'); } catch (e) { errore(e.message); return; }
    const path = `${userId}/profilo/foto`;
    const { error: errUp } = await storageUploadUserMedia(path, blob);
    if (errUp) { errore('Caricamento non riuscito: ' + errUp.message); return; }
    const { data: esistente } = await fotoProfiloMia(userId);
    const payload = { storage_path: path, source: 'upload', status: 'pending', admin_note: null, reviewed_at: null, reviewed_by: null };
    const { error: errRiga } = esistente
        ? await fotoProfiloAggiorna(esistente.id, payload)
        : await fotoProfiloInserisci({ ...payload, user_id: userId, slot: 'profilo', binder_id: null, scaffale_id: null });
    if (errRiga) { errore('Foto caricata ma non registrata: ' + errRiga.message); return; }
    _fpCacheUrl.delete(userId);
    await fotoProfiloRenderImpostazioni();      // manda anche la richiesta a un admin
    fotoProfiloAggiornaBarra();
}

// La tua foto nel pulsante del profilo, in alto: la vedi subito, anche prima che sia approvata.
async function fotoProfiloAggiornaBarra() {
    const pulsante = document.getElementById('profiloAvatar');
    const userId = await authGetUserId();
    if (!pulsante || !userId) return;
    try {
        const { data: riga } = await fotoProfiloMia(userId);
        if (!riga || !riga.storage_path || riga.status === 'rejected') return;
        const [foto] = await userMediaIndirizzi([riga]);
        if (!foto) return;
        pulsante.style.backgroundImage = `url('${foto}')`;
        pulsante.classList.add('con-foto');
    } catch (e) { console.warn('[foto profilo] barra:', e); }
}

async function fotoProfiloApplica(contenitore) {
    const radice = contenitore || document;
    const nodi = [...radice.querySelectorAll('[data-avatar-utente]')];
    if (!nodi.length) return;
    const ora = Date.now();
    const ids = [...new Set(nodi.map(n => n.dataset.avatarUtente).filter(id => id && /^[0-9a-f-]{36}$/i.test(id)))];
    const daLeggere = ids.filter(id => { const c = _fpCacheUrl.get(id); return !c || ora - c.quando > 50 * 60 * 1000; });
    if (daLeggere.length) {
        try {
            const { data, error } = await fotoProfiloLeggiAltri(daLeggere);
            if (!error) {
                daLeggere.forEach(id => _fpCacheUrl.set(id, { url: '', quando: ora }));
                const righe = data || [];
                if (righe.length) {
                    const indirizzi = await userMediaIndirizzi(righe);
                    righe.forEach((r, i) => { if (indirizzi[i]) _fpCacheUrl.set(r.user_id, { url: indirizzi[i], quando: ora }); });
                }
            }
        } catch (e) { console.warn('[foto profilo] avatar:', e); }
    }
    nodi.forEach(n => {
        const c = _fpCacheUrl.get(n.dataset.avatarUtente);
        if (c && c.url) { n.style.backgroundImage = `url('${c.url}')`; n.classList.add('con-foto'); }
    });
}

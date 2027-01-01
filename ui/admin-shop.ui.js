// Admin, Shop: articoli, stati, vendite.

const ADM_SHOP_CATEGORIE = {
    sfere: 'Skin sfere', scaffali: 'Skin scaffali', tema: 'Tema sito', cornici: 'Cornici foto',
    retro: 'Retro carta', bustine: 'Bustine', altro: 'Altro',
};
const ADM_SHOP_STATI = { bozza: 'Bozza', in_vendita: 'In vendita', a_tempo: 'A tempo', ritirato: 'Ritirato' };
let _admShop = { articoli: [], numeri: {}, filtro: 'tutto', aperto: null, nuovaImmagine: null };

async function caricaShopAdmin() {
    const [art, acq] = await Promise.all([shopArticoliLeggi(), shopAdminAcquistiLeggi()]);
    const error = art.error || acq.error;
    if (error) {
        document.getElementById('shop-admin-lista').innerHTML = `<div class="empty-state">Errore: ${escapeHtml(error.message)}</div>`;
        return;
    }
    _admShop.articoli = art.data;
    _admShop.numeri = {};
    acq.data.forEach(a => {
        const n = _admShop.numeri[a.articolo_id] || (_admShop.numeri[a.articolo_id] = { venduti: 0, polvere: 0 });
        if (!a.rimborsato_il) { n.venduti++; n.polvere += Number(a.prezzo) || 0; }
    });
    _admShopDisegna();
}

function admShopFiltro(f) { _admShop.filtro = f; _admShopDisegna(); }

function _admShopDisegna() {
    const tutti = _admShop.articoli;
    const per = (s) => tutti.filter(a => a.stato === s).length;
    document.getElementById('shop-admin-conti').textContent = `${numeroDi(tutti.length, 'oggetto', 'oggetti')} · ${per('in_vendita')} in vendita · ${numeroDi(per('bozza'), 'bozza', 'bozze')} · ${per('a_tempo')} a tempo · ${numeroDi(per('ritirato'), 'ritirato', 'ritirati')}`;
    const quanti = (k) => tutti.filter(a => k === 'tutto' || a.categoria === k).length;
    document.getElementById('shop-admin-filtri').innerHTML = Object.entries({ tutto: 'Tutto', ...ADM_SHOP_CATEGORIE }).filter(([k]) => k === 'tutto' || quanti(k)).map(([k, nome]) =>
        `<button class="ash-chip${_admShop.filtro === k ? ' on' : ''}" data-clic="admShopFiltro" data-arg="${k}">${nome} (${quanti(k)})</button>`).join('');
    const lista = tutti.filter(a => _admShop.filtro === 'tutto' || a.categoria === _admShop.filtro);
    document.getElementById('shop-admin-lista').innerHTML = lista.length ? `<div class="ash-griglia">${lista.map(a => {
        const n = _admShop.numeri[a.id] || { venduti: 0 };
        const img = a.immagine_path ? `<img src="${escapeHtml(shopImmagineUrl(a.immagine_path))}" alt="">` : `<span class="ash-noimg">${escapeHtml((a.nome || '?').slice(0, 1))}</span>`;
        const extra = a.stato === 'a_tempo' && a.fino_al ? `fino al ${new Date(a.fino_al).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })}`
            : a.stato === 'bozza' ? 'non visibile' : (a.regalabile ? 'regalabile · ' : '') + numeroDi(n.venduti, 'venduto', 'venduti');
        return `<button class="ash-tessera${_admShop.aperto && _admShop.aperto.id === a.id ? ' sel' : ''}" data-clic="admShopApri" data-arg="${escapeHtml(a.id)}">
            <span class="ash-img"><span class="ash-stato s-${a.stato}">${ADM_SHOP_STATI[a.stato]}</span>${img}</span>
            <b>${escapeHtml(a.nome)}</b>
            <span class="ash-sotto">${ADM_SHOP_CATEGORIE[a.categoria] || a.categoria} · ${escapeHtml(extra)}<em>${a.prezzo} ✧</em></span>
        </button>`;
    }).join('')}</div>` : '<div class="empty-state">Nessun articolo.</div>';
}

function admShopNuovo() {
    _admShop.aperto = { id: '', nome: '', categoria: 'cornici', descrizione: '', prezzo: 100, limite_utente: 1, regalabile: false, stato: 'bozza', fino_al: null, immagine_path: null, stile: {} };
    _admShop.nuovaImmagine = null;
    _admShopPannello();
}

function admShopApri(id) {
    const a = _admShop.articoli.find(x => x.id === id);
    if (!a) return;
    _admShop.aperto = JSON.parse(JSON.stringify(a));
    _admShop.nuovaImmagine = null;
    _admShopPannello();
    _admShopDisegna();
}

function admShopChiudi() {
    document.getElementById('shop-admin-pannello-bg').style.display = 'none';
    _admShop.aperto = null;
    _admShopDisegna();
}

function _admShopPannello() {
    const a = _admShop.aperto;
    const bg = document.getElementById('shop-admin-pannello-bg');
    const corpo = document.getElementById('shop-admin-pannello');
    const n = _admShop.numeri[a.id] || { venduti: 0, polvere: 0 };
    const ritirato = a.stato === 'ritirato';
    const img = _admShop.nuovaImmagine ? URL.createObjectURL(_admShop.nuovaImmagine) : (a.immagine_path ? shopImmagineUrl(a.immagine_path) : '');
    corpo.innerHTML = `
        <div class="ash-p-testa"><div><h2>${escapeHtml(a.nome || 'Nuovo articolo')}</h2>
            <small>${ADM_SHOP_CATEGORIE[a.categoria] || ''}${a.in_vendita_dal ? ' · in vendita dal ' + new Date(a.in_vendita_dal).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }) : ''}</small></div>
            <button class="modal-close" data-clic="admShopChiudi">✕</button></div>
        <h4>Anteprima</h4>
        <div class="ash-p-img"><span>${img ? `<img src="${escapeHtml(img)}" alt="">` : 'nessuna immagine'}</span>
            <label class="btn-secondary ash-carica">⤒ Carica immagine<input type="file" accept="image/png,image/jpeg,image/webp" data-cambia="admShopImmagine" ${ritirato ? 'disabled' : ''}></label>
            <small>PNG trasparente · max 2 MB · la vedono tutti nello Shop</small></div>
        <h4>Dati</h4>
        <div class="ash-campi">
            <input type="text" id="ash-nome" placeholder="Nome" maxlength="60" value="${escapeHtml(a.nome || '')}">
            <select id="ash-cat" data-cambia="admShopCategoria">
                ${Object.keys(ADM_SHOP_CATEGORIE).map(k => `<option value="${k}"${a.categoria === k ? ' selected' : ''}>${ADM_SHOP_CATEGORIE[k]}</option>`).join('')}</select>
            <label class="ash-lab">Prezzo ✧<input type="number" id="ash-prezzo" min="1" max="100000" value="${Number(a.prezzo) || ''}"></label>
            <label class="ash-lab">Limite per utente<input type="number" id="ash-limite" min="1" placeholder="nessuno" value="${a.limite_utente || ''}"></label>
        </div>
        <textarea id="ash-desc" rows="3" maxlength="400" placeholder="Descrizione">${escapeHtml(a.descrizione || '')}</textarea>
        <label class="ash-lab">Effetto (parametri, avanzato)<input type="text" id="ash-stile" value="${escapeHtml(a.stileTesto ?? JSON.stringify(a.stile || {}))}"></label>
        <h4>Vendita</h4>
        <div class="ash-stati">${['bozza', 'in_vendita', 'a_tempo'].map(s => `<button type="button" class="${a.stato === s ? 'on' : ''}" data-clic="admShopStato" data-arg="${s}" ${ritirato ? 'disabled' : ''}>${ADM_SHOP_STATI[s]}</button>`).join('')}<button type="button" class="${ritirato ? 'on' : ''}" disabled>Ritirato</button></div>
        ${a.stato === 'a_tempo' ? `<label class="ash-lab">In vendita fino al<input type="datetime-local" id="ash-fino" value="${a.fino_al ? dataOraCampo(a.fino_al) : ''}"></label>` : ''}
        <div class="ash-riga"><span>Si può regalare<small>solo le bustine</small></span>
            <label class="adm-switch"><input type="checkbox" id="ash-regalo" ${a.regalabile ? 'checked' : ''} ${a.categoria !== 'bustine' || ritirato ? 'disabled' : ''}><span></span></label></div>
        ${a.id ? `<h4>Numeri</h4><div class="ash-campi"><div class="ash-num">Venduti <b>${n.venduti}</b></div><div class="ash-num">Polvere spesa <b>${n.polvere} ✧</b></div></div>` : ''}
        <div class="ash-p-piede">
            ${a.id && !ritirato ? '<button class="btn-small btn-danger" data-clic="admShopRitira">🗄 Ritira dallo Shop</button>' : '<span></span>'}
            ${ritirato ? '<span class="ash-sotto">Ritirato: non si modifica più.</span>' : '<button class="btn-main" id="ash-salva" data-clic="admShopSalva">✓ Salva</button>'}
        </div>`;
    bg.style.display = 'flex';
}

// Quello che è scritto nel pannello, prima di ridisegnarlo o di salvare.
function _admShopLeggiCampi() {
    const a = _admShop.aperto, scritto = (id) => document.getElementById(id).value;
    a.nome = scritto('ash-nome').trim();
    a.prezzo = parseInt(scritto('ash-prezzo'), 10) || 0;
    a.limite_utente = parseInt(scritto('ash-limite'), 10) || null;
    a.descrizione = scritto('ash-desc');
    a.stileTesto = scritto('ash-stile');
    a.regalabile = document.getElementById('ash-regalo').checked;
    const fino = document.getElementById('ash-fino');            // c'è solo se è «A tempo»
    if (fino) a.fino_al = fino.value ? new Date(fino.value).toISOString() : null;
}

function admShopImmagine(file) {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { mostraStatus('Immagine troppo grande (max 2 MB).', false); return; }
    _admShopLeggiCampi();
    _admShop.nuovaImmagine = file;
    _admShopPannello();
}

async function admShopSalva() {
    _admShopLeggiCampi();
    const a = _admShop.aperto;
    let stile;
    try { stile = JSON.parse(a.stileTesto || '{}'); } catch (_) { mostraStatus('Parametri effetto non validi (JSON).', false); return; }
    if (!a.nome) { mostraStatus('Manca il nome.', false); return; }
    if (!(a.prezzo > 0)) { mostraStatus('Prezzo non valido.', false); return; }
    if (a.stato === 'a_tempo' && !a.fino_al) { mostraStatus('"A tempo" vuole una data di fine.', false); return; }
    const btn = document.getElementById('ash-salva');
    btn.disabled = true;
    try {
        let immaginePath;
        if (_admShop.nuovaImmagine) {
            const f = _admShop.nuovaImmagine;
            const est = (f.type.split('/')[1] || 'png').replace('jpeg', 'jpg');
            immaginePath = `${(a.chiave || 'art')}-${Date.now()}.${est}`;
            const { error: eUp } = await shopAdminCaricaImmagine(immaginePath, f);
            if (eUp) { mostraStatus('Caricamento immagine non riuscito: ' + eUp.message, false); return; }
        }
        const dati = {
            id: a.id, chiave: a.chiave || '', nome: a.nome, categoria: a.categoria, descrizione: a.descrizione,
            prezzo: a.prezzo, limite_utente: a.limite_utente || '', regalabile: a.regalabile, stato: a.stato,
            fino_al: a.stato === 'a_tempo' ? a.fino_al : '', stile,
        };
        if (immaginePath) dati.immagine_path = immaginePath;
        const { data, error } = await shopAdminSalva(dati);
        if (error) { mostraStatus('Non salvato: ' + error.message, false); return; }
        mostraStatus('Articolo salvato.', true);
        await caricaShopAdmin();
        if (_admShop.aperto === a) admShopApri(data);            // se intanto non l'hai chiuso
    } finally { btn.disabled = false; }
}

async function admShopRitira() {
    const a = _admShop.aperto;
    const n = (_admShop.numeri[a.id] || { venduti: 0 }).venduti;
    const ok = await adminDialog({
        titolo: 'Ritirare dallo Shop?',
        testo: `"${a.nome}" sparisce dal Negozio.\nChi lo ha nello Zaino riceve indietro la polvere spesa e l'oggetto viene tolto (bustine già consegnate non si rimborsano).\nAcquisti registrati: ${n}.`,
        conferma: 'Ritira e rimborsa', pericolo: true,
    });
    if (!ok) return;
    const { data, error } = await shopAdminRitira(a.id);
    if (error) { mostraStatus('Non riuscito: ' + error.message, false); return; }
    mostraStatus(`Ritirato. Rimborsat${data === 1 ? 'a 1 persona' : 'e ' + (data || 0) + ' persone'}.`, true);
    await caricaShopAdmin();
    if (_admShop.aperto === a) admShopApri(a.id);
}

registraAzioni({
    admShopNuovo: () => admShopNuovo(),
    admShopFiltro: (f) => admShopFiltro(f),
    admShopApri: (id) => admShopApri(id),
    admShopChiudi: () => admShopChiudi(),
    admShopSfondo: (_, sfondo, e) => { if (e.target === sfondo) admShopChiudi(); },
    admShopImmagine: (_, campo) => admShopImmagine(campo.files[0]),
    admShopCategoria: (_, campo) => {
        _admShopLeggiCampi();
        _admShop.aperto.categoria = campo.value;
        if (campo.value !== 'bustine') _admShop.aperto.regalabile = false;
        _admShopPannello();
    },
    admShopStato: (stato) => { _admShopLeggiCampi(); _admShop.aperto.stato = stato; _admShopPannello(); },
    admShopRitira: () => admShopRitira(),
    admShopSalva: () => admShopSalva(),
});

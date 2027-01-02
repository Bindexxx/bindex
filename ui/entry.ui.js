// Inserimento: righe della tabella, bozza, invio alla coda dell'estensione. I suggerimenti dal catalogo stanno in
// ui/selettore-*.ui.js, «Carte con problemi» in ui/queue-correzioni.ui.js.

let _insUtente;                    // di chi sono le righe in pagina; finché non si apre la pagina non ce ne sono
let _insLocationNomi = [];
let _insContenitoriNomi = [];

const _insSealed = () => _tipoInserimento === 'sealed';
const _insWishlist = () => _destinazioneInserimento === 'wishlist';

// Le righe di una tabella, senza il pannello del catalogo che può starci sotto.
const insRighe = (sealed = _insSealed()) => [...document.querySelectorAll(`#entryTableBody${sealed ? 'Sealed' : ''} tr:not(.ins-sugg-riga)`)];
const _insCampoNome = (tr) => tr.querySelector('td:nth-child(1) > input');
const _insCampoNota = (tr) => tr.querySelector('td[data-label="Note"] input');
const _insScritta = (tr) => !!(_insCampoNome(tr).value.trim() || _insCampoNota(tr).value.trim());

// ───────────────────────── la pagina ─────────────────────────

async function insApriPagina() {
    const daVedere = _correzioniDaVedere;       // dalla notifica si va a «Carte con problemi»
    _correzioniDaVedere = false;
    const userId = await authGetUserId();
    if (userId !== _insUtente) { _insUtente = userId; restoreEntryDraft(); }
    if (!daVedere) insFocusPrimoCampo();
    _correzioniRileggi(daVedere);
    await insAggiornaTendine();
}

// La pagina è in vista e sopra non ha niente: né una finestra né un avviso con i pulsanti.
function _insInVista() {
    return paginaAperta('inserimento') && document.body.classList.contains('phone-detail-open') && !document.querySelector('.avviso-fondo')
        && ![...document.querySelectorAll('.modal-overlay')].some(m => getComputedStyle(m).display !== 'none');
}

// Il cursore va nel primo campo vuoto, o nell'ultimo se la bozza li ha riempiti tutti. Se intanto si scrive in una riga resta lì.
function insFocusPrimoCampo() {
    setTimeout(() => {
        if (!_insInVista() || document.activeElement.closest('#inserimento tbody tr')) return;
        const campi = insRighe().map(_insCampoNome);
        (campi.find(c => !c.value.trim()) || campi[campi.length - 1])?.focus({ preventScroll: true });
    }, 80);
}

// Ctrl+Invio (Cmd+Invio su Mac) salva da qualsiasi campo, e il cursore torna dove si scrive.
document.addEventListener('keydown', async (e) => {
    if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey) || e.altKey || e.repeat || !_insInVista()) return;
    e.preventDefault();
    await salvaCarteReali();
    insFocusPrimoCampo();
});

// Righe scritte e non salvate: il browser chiede conferma prima di chiudere (la bozza resta comunque su questo
// dispositivo). Non quando è il sito a ricaricarsi: dopo «Esci», con «Annulla» si restava dentro.
window.addEventListener('beforeunload', (e) => {
    if (paginaInPartenza || ![...insRighe(false), ...insRighe(true)].some(_insScritta)) return;
    e.preventDefault();
    e.returnValue = '';
});

function impostaDestinazioneInserimento(dest) {
    _destinazioneInserimento = dest;
    _insAggiornaComandi();
}

function impostaTipoInserimento(tipo) {
    _tipoInserimento = tipo;
    _insAggiornaComandi();
    insFocusPrimoCampo();
}

function _insAggiornaComandi() {
    const sealed = _insSealed(), wish = _insWishlist();
    const acceso = (id, si) => document.getElementById(id).classList.toggle('active', si);
    const mostra = (id, si) => { document.getElementById(id).style.display = si ? '' : 'none'; };
    acceso('btnDestCollezione', !wish);
    acceso('btnDestWishlist', wish);
    acceso('btnTipoCarta', !sealed);
    acceso('btnTipoSealed', sealed);
    document.getElementById('inserimento').classList.toggle('ins-dest-wishlist', wish);
    document.getElementById('inserimento').classList.toggle('ins-tipo-sealed', sealed);
    mostra('tabellaInserimento', !sealed);
    mostra('tabellaInserimentoSealed', sealed);
    mostra('pannelloLocationComune', !sealed && !wish);
    mostra('pannelloLocation2Comune', !sealed && !wish);
    insAggiornaBottone();
    insAggiornaSommari();
}

// ───────────────────────── location e contenitori ─────────────────────────

const _insVoci = (nomi, scelto, scritta = n => n) => nomi.map(n => `<option value="${escapeHtml(n)}"${n === scelto ? ' selected' : ''}>${escapeHtml(scritta(n))}</option>`).join('');

// Un nome della bozza che intanto è sparito dall'elenco resta sulla sua riga.
function _insOpzioniLocation(scelta) {
    const nomi = ['?', ..._insLocationNomi.filter(n => n !== '?')];
    return _insVoci(nomi.includes(scelta) ? nomi : [...nomi, scelta], scelta, n => (n === '?' ? '? (da decidere)' : n));
}
function _insOpzioniContenitore(scelto) {
    const nomi = !scelto || _insContenitoriNomi.includes(scelto) ? _insContenitoriNomi : [..._insContenitoriNomi, scelto];
    return '<option value="">Contenitore: nessuno</option>' + _insVoci(nomi, scelto, n => '📦 ' + n);
}

// Le tendine «per tutte» e quelle delle righe, ognuna con la scelta che aveva.
async function insAggiornaTendine() {
    [_insLocationNomi, _insContenitoriNomi] = await Promise.all([_locationDisponibili(), _contenitoriDisponibili()]);
    const rifai = (tendina, voci) => { tendina.innerHTML = voci(tendina.value); };
    const perTutte = (nomi) => (v) => '<option value="">per riga</option>' + _insVoci(nomi, v);
    rifai(document.getElementById('selectLocationComune'), perTutte(_insLocationNomi.filter(n => n !== '?')));
    rifai(document.getElementById('selectLocation2Comune'), perTutte(_insContenitoriNomi));
    insRighe(false).forEach(tr => {
        rifai(tr.querySelector('td:nth-child(8) select'), _insOpzioniLocation);
        rifai(tr.querySelector('td.ins-td-loc2 select'), _insOpzioniContenitore);
    });
    insAggiornaSommari();
}

// I «+» accanto alle due tendine: ne creano uno nuovo e lo scelgono per tutte le righe.
async function insNuovaLocation() {
    await _insScegliPerTutte('selectLocationComune', await locationNuova());
}
async function insNuovoContenitore() {
    await _insScegliPerTutte('selectLocation2Comune', await contenitoreNuovo());
}
async function _insScegliPerTutte(id, nome) {
    if (!nome) return;
    await insAggiornaTendine();
    document.getElementById(id).value = nome;
    insAggiornaSommari();
}

// Dove va una carta: la scelta «per tutte» vince su quella della riga, «?» è da decidere, la Wishlist non ha un posto.
function _insPosto(r) {
    if (_insWishlist()) return { location: null, contenitore: null };
    const uno = (id, suo) => { const v = document.getElementById(id).value || suo; return v && v !== '?' ? v : null; };
    return { location: uno('selectLocationComune', r.loc), contenitore: uno('selectLocation2Comune', r.loc2) };
}

// ───────────────────────── righe ─────────────────────────

const _insTendina = (opzioni, scelta) => opzioni.map(o => `<option value="${o.value || o}"${(o.value || o) === scelta ? ' selected' : ''}>${o.label || o}</option>`).join('');
const _insQtaHtml = (qty, cambia, cosa) => `
        <div class="qty-control">
            <button type="button" class="qty-btn" onclick="insCambiaQta(this, -1)" aria-label="${cosa} in meno">-</button>
            <input type="number" value="${qty}" min="1" class="qty-input" aria-label="Quantità" oninput="${cambia}(this)">
            <button type="button" class="qty-btn" onclick="insCambiaQta(this, 1)" aria-label="${cosa} in più">+</button>
        </div>`;

// Una riga in fondo alla tabella, vuota o con quello che ha letto insLeggiRiga.
function addNewEntryRow(r) {
    r = { name: '', lang: 'IT', cond: 'NM', qty: 1, loc: '?', loc2: '', notes: '', ...r };
    const spunta = (campo, testo) => `<label class="ins-chip"><input type="checkbox"${r[campo] ? ' checked' : ''} onchange="handleEntryInput(this)">${testo}</label>`;
    const tr = document.createElement('tr');
    tr.innerHTML = `
        <td data-label="Nome/Codice" class="ins-td-nome">
            <input type="text" aria-label="Nome o codice della carta" placeholder="+ Scrivi nome o codice..." value="${escapeHtml(r.name)}" autocomplete="off" autocorrect="off" spellcheck="false" oninput="handleEntryInput(this)" onkeydown="insTasto(event, this)" onfocus="selEntraCampo(this)" onclick="selEntraCampo(this)" onblur="selLasciaCampo(this)">
            <div class="ins-sommario"></div>
            <div class="ins-gia"></div>
            <div class="ins-scelta"></div>
        </td>
        <td data-label="Lingua" class="ins-td-sel"><select aria-label="Lingua" onchange="handleEntryInput(this)">${_insTendina(LINGUE_CARTE, r.lang)}</select></td>
        <td data-label="Cond." class="ins-td-sel"><select aria-label="Condizione" onchange="handleEntryInput(this)">${_insTendina(CONDIZIONI_CARTE, r.cond)}</select></td>
        <td data-label="REV" class="ins-td-chip">${spunta('rev', 'Reverse')}</td>
        <td data-label="1st" class="ins-td-chip">${spunta('first', '1ª ed.')}</td>
        <td data-label="SIG" class="ins-td-chip" title="Ancora sigillata nella bustina originale">${spunta('sig', 'Sigillata')}</td>
        <td data-label="Quantità" class="ins-td-qty">${_insQtaHtml(r.qty, 'handleEntryInput', 'Una copia')}
            <button type="button" class="ins-apri" onclick="insApriRiga(this)" aria-label="Apri o chiudi la riga"><i class="fa-solid fa-chevron-down"></i></button>
        </td>
        <td data-label="Location" class="ins-td-sel ins-td-loc"><select aria-label="Location" onchange="handleEntryInput(this)">${_insOpzioniLocation(r.loc)}</select></td>
        <td data-label="Contenitore" class="ins-td-sel ins-td-loc ins-td-loc2" title="Contenitore (facoltativo): dove sta fisicamente la carta"><select aria-label="Contenitore" onchange="handleEntryInput(this)">${_insOpzioniContenitore(r.loc2)}</select></td>
        <td data-label="Note" class="ins-td-note"><input type="text" aria-label="Nota" maxlength="5000" placeholder="Nota (facoltativa)" title="La vedi solo tu" value="${escapeHtml(r.notes)}" oninput="handleEntryInput(this)"></td>
        <td class="ins-td-togli">
            <button type="button" class="ins-togli" onclick="insTogliRiga(this)" title="Togli riga"><i class="fa-solid fa-trash"></i><span class="ins-solo-tel"> Togli riga</span></button>
        </td>`;
    document.getElementById('entryTableBody').appendChild(tr);
    if (r.manuale) tr.dataset.selManuale = r.manuale;
    if (r.linguaMia) tr.querySelector('td:nth-child(2) select').dataset.manuale = '1';
    if (r.blocco) selMostraBlocco(tr, r.blocco);
    _insSommario(tr);
    return tr;
}

function addNewEntryRowSealed(r) {
    r = { name: '', lang: 'IT', integrita: 'sigillato_integro', qty: 1, prezzo: '', notes: '', ...r };
    const tr = document.createElement('tr');
    tr.innerHTML = `
        <td data-label="Nome"><input type="text" aria-label="Nome del prodotto" placeholder="Cerca il prodotto (italiano o inglese, anche ETB, box, busta)" title="Scrivi il nome del prodotto in italiano o in inglese — es. ETB Evoluzioni Prismatiche, box Scintille Folgoranti — e scegli dal catalogo. Se non c'è, salvalo così: lo cerca l'estensione per nome." value="${escapeHtml(r.name)}" oninput="handleEntryInputSealed(this)" onfocus="ssEntraCampo(this)" onkeydown="insTasto(event, this)" autocomplete="off"></td>
        <td data-label="Lingua"><select aria-label="Lingua" onchange="handleEntryInputSealed(this)">${_insTendina(LINGUE_CARTE, r.lang)}</select></td>
        <td data-label="Integrità"><select aria-label="Integrità" onchange="handleEntryInputSealed(this)">${_insTendina(INTEGRITA_PACKAGING_OPZIONI, r.integrita)}</select></td>
        <td data-label="Quantità">${_insQtaHtml(r.qty, 'handleEntryInputSealed', 'Un pezzo')}</td>
        <td data-label="Prezzo"><input type="number" step="0.01" min="0" aria-label="Prezzo obiettivo in euro" placeholder="€ obiettivo" value="${escapeHtml(r.prezzo)}" oninput="handleEntryInputSealed(this)"></td>
        <td data-label="Note"><input type="text" aria-label="Note" maxlength="5000" placeholder="Note" title="Le vedi solo tu" value="${escapeHtml(r.notes)}" oninput="handleEntryInputSealed(this)"></td>
        <td style="text-align: center;">
            <button type="button" class="btn-danger" onclick="insTogliRiga(this)" aria-label="Togli riga"><i class="fa-solid fa-trash"></i></button>
        </td>`;
    document.getElementById('entryTableBodySealed').appendChild(tr);
    if (r.blocco) ssMostraBlocco(tr, r.blocco);
    return tr;
}

// Quello che c'è scritto in una riga: serve alla bozza, alle carte di fila, al riassunto sotto il nome e all'invio.
function insLeggiRiga(tr) {
    const campo = (dove) => tr.querySelector(dove);
    const comune = { name: _insCampoNome(tr).value.trim(), lang: campo('td:nth-child(2) select').value, qty: Math.max(1, parseInt(campo('.qty-input').value, 10) || 1), notes: _insCampoNota(tr).value.trim() };
    if (tr.closest('#entryTableBodySealed')) {
        return { ...comune, integrita: campo('td:nth-child(3) select').value, prezzo: campo('td:nth-child(5) input').value, blocco: ssBloccoRiga(tr) };
    }
    return {
        ...comune, cond: campo('td:nth-child(3) select').value,
        rev: campo('td:nth-child(4) input').checked, first: campo('td:nth-child(5) input').checked, sig: campo('td:nth-child(6) input').checked,
        loc: campo('td:nth-child(8) select').value, loc2: campo('td.ins-td-loc2 select').value,
        blocco: _insBloccoRiga(tr),
        manuale: tr.dataset.selManuale,                                    // «Non è questa» (ui/selettore-carte.ui.js)
        linguaMia: !!campo('td:nth-child(2) select').dataset.manuale,      // l'hai scelta tu: la carta non la cambia
    };
}

// La carta scelta dal catalogo per una riga, o null.
function _insBloccoRiga(tr) {
    return tr.dataset.blocco ? JSON.parse(tr.dataset.blocco) : null;
}

// In fondo c'è sempre una riga vuota dove scrivere.
function insRigaInFondo(sealed) {
    const ultima = insRighe(sealed).pop();
    if (!ultima || _insCampoNome(ultima).value.trim()) (sealed ? addNewEntryRowSealed : addNewEntryRow)();
}

function insTogliRighe(righe, sealed = _insSealed()) {
    righe.forEach(tr => {
        if (tr.classList.contains('ins-con-pannello')) { tr.classList.remove('ins-con-pannello'); tr.nextElementSibling.remove(); }
        tr.remove();
    });
    insRigaInFondo(sealed);
    saveEntryDraft();
}
function insTogliRiga(btn) {
    insTogliRighe([btn.closest('tr')]);
}

function insSvuotaBozza() {
    const righe = insRighe().filter(_insScritta), sealed = _insSealed();
    insTogliRighe(insRighe());
    insFocusPrimoCampo();
    if (!righe.length) return;
    avvisoBreve('Bozza svuotata.', { durata: 8000, azione: { etichetta: 'Annulla', fn: () => {
        document.getElementById(sealed ? 'entryTableBodySealed' : 'entryTableBody').prepend(...righe);
        saveEntryDraft();
    } } });
}

// Sul telefono si vede aperta solo la riga in cui stai lavorando.
function _insApri(tr) {
    insRighe(false).forEach(r => r.classList.toggle('aperta', r === tr));
}
function insApriRiga(btn) {
    const tr = btn.closest('tr');
    _insApri(tr.classList.contains('aperta') ? null : tr);
}
document.addEventListener('focusin', (e) => {
    const tr = e.target.closest('#entryTableBody tr:not(.ins-sugg-riga)');
    if (tr && !e.target.closest('.ins-apri')) _insApri(tr);
});

function insCambiaQta(btn, quanto) {
    const campo = btn.parentElement.querySelector('.qty-input');
    campo.value = Math.max(1, (parseInt(campo.value, 10) || 1) + quanto);
    campo.dispatchEvent(new Event('input'));
}

function handleEntryInput(elemento) {
    const tr = elemento.closest('tr');
    _insLinguaPerBoo(tr, elemento);
    _insSommario(tr);
    insRigaInFondo(false);
    saveEntryDraft();
    if (elemento.matches('.ins-td-nome input')) selAlScrivere(elemento);
    else if (elemento.matches('td:nth-child(2) select')) selAlCambioLingua(tr);
}

function handleEntryInputSealed(elemento) {
    insRigaInFondo(true);
    saveEntryDraft();
    if (elemento === _insCampoNome(elemento.closest('tr'))) ssAlScrivere(elemento);
}

// Frecce e Invio scelgono fra le proposte del catalogo; altrimenti Invio va alla riga sotto (Ctrl+Invio salva).
function insTasto(e, campo) {
    if (selTastoNelCampo(e, campo) || e.key !== 'Enter' || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    insAvanti(campo.closest('tr'));
}
function insAvanti(tr) {
    const righe = insRighe();
    _insCampoNome(righe[righe.indexOf(tr) + 1] || tr).focus();
}

// Le carte BOO (Trick or Trade) esistono solo in inglese: scrivendo un codice BOO la lingua passa a EN
// ("mismagius boo 059", "BOO24PAL054"; non "Pumpkaboo" né "Booster"). Se la lingua l'hai scelta tu, resta la tua.
function _insLinguaPerBoo(tr, elemento) {
    const lingua = tr.querySelector('td:nth-child(2) select');
    if (elemento === lingua) { lingua.dataset.manuale = '1'; delete lingua.dataset.auto; return; }
    if (lingua.dataset.manuale) return;
    const boo = _insCampoNome(tr).value.split(/[\s,]+/).some(t => /^BOO(?:\d{2})?(?:[A-Z]{2,4}-?\d{1,3})?$/i.test(t));
    if (boo && lingua.value !== 'EN') { lingua.value = 'EN'; lingua.dataset.auto = '1'; }
    else if (!boo && lingua.dataset.auto) { lingua.value = 'IT'; delete lingua.dataset.auto; }
}

// Sotto il nome: sul telefono, a riga chiusa, come l'hai compilata; e quante copie ne hai già.
function _insSommario(tr) {
    const r = insLeggiRiga(tr), { location, contenitore } = _insPosto(r), gia = _insGiaInCollezione(r.name);
    tr.classList.toggle('ins-vuota', !r.name);
    tr.querySelector('.ins-sommario').textContent = [r.lang, r.cond, r.rev && 'Reverse', r.first && '1ª ed.', r.sig && 'Sigillata', location, contenitore && '📦 ' + contenitore].filter(Boolean).join(' · ');
    tr.querySelector('.ins-gia').innerHTML = gia ? `<i class="fa-solid fa-circle-info"></i> hai già ×${gia.qty}${gia.dove ? ' in ' + escapeHtml(gia.dove) : ''}` : '';
}
function insAggiornaSommari() {
    insRighe(false).forEach(_insSommario);
}

// Le copie che hai già di quello che c'è scritto: il nome, o nome e codice insieme. null se nessuna.
function _insGiaInCollezione(testo) {
    const n = testo.toLowerCase();
    const uguali = n.length < 3 ? [] : carteReali.filter(c => c.tabella === 'carte' && c.name
        && (c.name.toLowerCase() === n || (c.code && n.includes(c.code.toLowerCase()) && n.includes(c.name.toLowerCase().split(' ')[0]))));
    return uguali.length ? { qty: copieDi(uguali), dove: [...new Set(uguali.map(c => c.location).filter(Boolean))].join(', ') } : null;
}

// ───────────────────────── bozza ─────────────────────────
// Le righe scritte e non ancora salvate restano su questo dispositivo, per account: si ritrovano riaprendo il sito.

let _insBozzaSpunta;
function saveEntryDraft() {
    const scritte = (sealed) => insRighe(sealed).filter(_insScritta).map(insLeggiRiga);
    const bozza = { carte: scritte(false), sealed: scritte(true) };
    if (_insUtente) prefEntryDraftSet(_insUtente, bozza.carte.length || bozza.sealed.length ? JSON.stringify(bozza) : null);
    insAggiornaBottone();
    const icona = document.querySelector('#autosaveLabel i');
    clearTimeout(_insBozzaSpunta);
    icona.className = 'fa-solid fa-check';
    _insBozzaSpunta = setTimeout(() => { icona.className = 'fa-solid fa-floppy-disk'; }, 1200);
}

function restoreEntryDraft() {
    let bozza = null;
    try { bozza = JSON.parse(_insUtente && prefEntryDraftGet(_insUtente)); } catch (_) { /* rovinata: si riparte da vuoto */ }
    if (Array.isArray(bozza)) bozza = { carte: bozza.filter(r => r.name || r.notes) };       // fino al 2/1/2027: solo carte, anche le righe vuote
    document.getElementById('entryTableBody').innerHTML = '';
    document.getElementById('entryTableBodySealed').innerHTML = '';
    (bozza?.carte || []).forEach(r => addNewEntryRow(r));
    (bozza?.sealed || []).forEach(r => addNewEntryRowSealed(r));
    insRigaInFondo(false);
    insRigaInFondo(true);
    insAggiornaBottone();
}

function insAggiornaBottone() {
    const btn = document.getElementById('btnSalvaCarte');
    if (btn.disabled) return;
    const n = insRighe().filter(tr => _insCampoNome(tr).value.trim()).length, wish = _insWishlist();
    const quante = !n ? '' : ' ' + (_insSealed() ? numeroDi(n, 'prodotto', 'prodotti') : numeroDi(n, 'carta', 'carte'));
    btn.innerHTML = `<i class="fa-solid ${wish ? 'fa-bookmark' : 'fa-paper-plane'}"></i> Salva${quante}${wish ? ' in Wishlist' : ''}`;
    selRiepilogo();
}

// ───────────────────────── invio ─────────────────────────

async function salvaCarteReali() {
    await unoPerVolta('inserimento', async () => {
        const userId = await authGetUserId();
        if (!userId) { await assicuraLoginSupabase(); return; }
        const btn = document.getElementById('btnSalvaCarte');
        btn.disabled = true;
        try { await (_insSealed() ? _insInviaSealed(userId) : _insInviaCarte(userId)); }
        catch (e) { mostraAvviso('❌ Invio non riuscito: ' + motivoErrore(e)); }
        finally { btn.disabled = false; insAggiornaBottone(); }
    });
}
function _insBottoneDice(testo) {
    document.getElementById('btnSalvaCarte').innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> ${testo}`;
}

async function _insInviaCarte(userId) {
    _insBottoneDice('Controllo i codici...');
    // "mez 1-19" non ancora compilato (ui/selettore-fila.ui.js): prima le righe, così le guardi; poi salvi. O il link di
    // un'altra pagina (ui/selettore-link.ui.js).
    const daGuardare = await selFilaPrimaDiSalvare() || await selLinkPrimaDiSalvare();
    if (daGuardare) { mostraAvviso(daGuardare); return; }
    // Righe scritte a codice e mai uscite dal campo: si collegano al catalogo come all'uscita, così partono col link e
    // l'estensione non le cerca su Cardmarket (ui/selettore-carte.ui.js).
    const trovate = await selBloccaRigheDaCodice();

    const wish = _insWishlist();
    const righe = insRighe(false).filter(tr => _insCampoNome(tr).value.trim());
    if (!righe.length) { mostraAvviso('Non ci sono carte da salvare: scrivi almeno un nome o un codice.'); return; }
    const inviate = await _insMandaInCoda(righe, righe.map(insLeggiRiga).map(r => {
        const posto = _insPosto(r);
        return {
            owner_id: userId, nome: r.name, lingua: r.lang, condizione: r.cond, reverse: r.rev, first_ed: r.first, sigillata_originale: r.sig, qty: r.qty,
            nota: r.notes || null, location: wish ? 'WISHLIST' : posto.location, location_secondaria: posto.contenitore, destinazione: _destinazioneInserimento,
            ...(r.blocco?.link ? { url_diretto: r.blocco.link } : {}),
        };
    }));
    if (inviate) mostraAvviso(`✅ ${numeroDi(righe.length, 'carta inviata', 'carte inviate')} in coda${trovate ? ` · ${numeroDi(trovate, 'codice trovato', 'codici trovati')} nel catalogo` : ''}`);
}

async function _insInviaSealed(userId) {
    _insBottoneDice('Cerco nel catalogo...');
    const wish = _insWishlist();
    const righe = insRighe(true).filter(tr => _insCampoNome(tr).value.trim());
    if (!righe.length) { mostraAvviso('Non ci sono prodotti sealed da salvare: scrivi almeno un nome.'); return; }
    const righeDb = righe.map(insLeggiRiga).map(r => ({
        owner_id: userId, nome: r.blocco ? r.blocco.nome : r.name, lingua: r.lang, integrita_packaging: r.integrita, qty: r.qty, nota: r.notes || null,
        destinazione: _destinazioneInserimento, tipo: 'sealed', url_diretto: r.blocco?.url || null,
        ...(wish && r.prezzo ? { prezzo_obiettivo: Number(r.prezzo) } : {}),
    }));
    // nome scritto proprio come nel catalogo (un solo prodotto): parte col link anche senza sceglierlo
    const scritti = righeDb.filter(r => !r.url_diretto);
    const trovati = scritti.length ? await ssCollegaPerNome(scritti.map(r => r.nome)) : new Map();
    let dalNome = 0;
    scritti.forEach(r => {
        const p = trovati.get(r.nome);
        if (p && p.url) { r.url_diretto = p.url; r.nome = p.nome || r.nome; dalNome++; }
    });
    if (!(await _insMandaInCoda(righe, righeDb))) return;
    const conLink = righeDb.filter(r => r.url_diretto).length, senza = righe.length - conLink;
    const dalCatalogo = `${conLink} dal catalogo${dalNome ? ` (${numeroDi(dalNome, 'trovato', 'trovati')} dal nome)` : ''}, `;
    mostraAvviso(`✅ ${numeroDi(righe.length, 'prodotto sealed inviato', 'prodotti sealed inviati')} in coda · ${senza ? `${conLink ? dalCatalogo : ''}${senza} col nome scritto` : 'tutti dal catalogo'}`);
}

// Intanto le righe in partenza non si toccano; quelle scritte nel frattempo restano in tabella. true se è andata.
async function _insMandaInCoda(righe, righeDb) {
    const sealed = _insSealed();
    _insBottoneDice('Invio in corso...');
    righe.forEach(tr => { tr.inert = true; });
    const { error } = await queueInsertRighe(righeDb);
    righe.forEach(tr => { tr.inert = false; });
    if (error) { mostraAvviso('❌ Invio non riuscito: ' + motivoErrore(error)); return false; }
    insTogliRighe(righe, sealed);
    insAggiornaPagina();
    return true;
}

// ───────────────────────── avvisi e ultimo invio ─────────────────────────

const _INS_RIGHE_LETTE = 60;
const _INS_STESSO_INVIO_MS = 3 * 60000;
let _insGiro = 0;

async function insAggiornaPagina() {
    const giro = ++_insGiro;
    _billSpento().then(spento => { document.getElementById('insBillSpento').style.display = spento ? '' : 'none'; });
    const daCorreggere = [..._correzioniRighe.values()];       // quelle di «Carte con problemi», qui sotto
    document.getElementById('insAvvisoCorrezioni').style.display = daCorreggere.length ? '' : 'none';
    document.getElementById('insAvvisoTesto').textContent = numeroDi(daCorreggere.length, 'carta', 'carte') + ' da correggere';

    const userId = await authGetUserId();
    const { data, error } = await codaCarteUltimoInvio(userId, _INS_RIGHE_LETTE);
    if (error || giro !== _insGiro) return;       // resta quello che si vedeva
    const esiti = { completato: 'fatta', errore: 'errore' };
    const tutte = [...data.map(r => ({ ...r, esito: esiti[r.stato] || 'cerca' })), ...daCorreggere.map(r => ({ ...r, esito: 'correggere' }))]
        .map(r => ({ ...r, quando: new Date(r.creato_il).getTime() })).sort((a, b) => b.quando - a.quando);
    const invio = tutte.filter(r => tutte[0].quando - r.quando <= _INS_STESSO_INVIO_MS);
    const quante = (esito) => invio.filter(r => r.esito === esito).length;
    const conti = { totale: invio.length, fatte: quante('fatta'), daSistemare: quante('errore') + quante('correggere') };
    if (data.length === _INS_RIGHE_LETTE && quante('correggere') + _INS_RIGHE_LETTE === invio.length) {       // ce ne sono altre: le conta il database
        const da = new Date(tutte[0].quando - _INS_STESSO_INVIO_MS).toISOString();
        const [coda, fatte, errori] = await Promise.all([codaCarteConta(userId, { da }), codaCarteConta(userId, { da, stati: ['completato'] }), codaCarteConta(userId, { da, stati: ['errore'] })]);
        if (giro !== _insGiro) return;
        if (!coda.error && !fatte.error && !errori.error) Object.assign(conti, { totale: coda.count + quante('correggere'), fatte: fatte.count, daSistemare: errori.count + quante('correggere') });
    }
    ['insUltimoTel', 'insUltimoPc'].forEach(id => {
        const box = document.getElementById(id);
        box.innerHTML = invio.length ? _insUltimoInvioHtml(invio, conti) : '';
        _insScriviMostra(box);
    });
}

// Sul telefono l'elenco si apre e si chiude.
function insMostraUltimo(btn) {
    const box = btn.closest('.ins-ultimo');
    box.classList.toggle('aperto');
    _insScriviMostra(box);
}
function _insScriviMostra(box) {
    const btn = box.querySelector('.ins-ultimo-sotto button');
    if (btn) btn.textContent = box.classList.contains('aperto') ? 'Nascondi ▴' : 'Mostra ▾';
}

const _INS_ESITI = { fatta: ['ok', 'In collezione'], cerca: ['att', 'In cerca…'], correggere: ['ko', 'da correggere'], errore: ['ko', 'non riuscita'] };
function _insUltimoInvioHtml(invio, { totale, fatte, daSistemare }) {
    const quando = new Date(invio[0].quando), cerca = Math.max(0, totale - fatte - daSistemare), altre = Math.max(0, totale - invio.length);
    const giorno = giornoISO(quando) === giornoISO() ? 'oggi' : quando.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
    const righe = invio.map(r => {
        const [colore, testo] = _INS_ESITI[r.esito];
        return `<div class="ins-ultimo-riga"><div><b>${escapeHtml(r.nome || '—')}</b><span>${escapeHtml(r.location || '')}</span></div><span class="ins-pill ${colore}">${r.esito === 'fatta' && r.destinazione === 'wishlist' ? 'In wishlist' : testo}</span></div>`;
    }).join('');
    return `
        <div class="ins-ultimo-testa"><b>Ultimo invio</b><span>${giorno} ${quando.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })} · ${numeroDi(totale, 'carta', 'carte')}</span></div>
        <div class="ins-ultimo-pista"><div style="width:${Math.round(fatte / totale * 100)}%"></div></div>
        <div class="ins-ultimo-sotto"><span>${numeroDi(fatte, 'fatta', 'fatte')}${cerca ? ` · ${cerca} in cerca` : ''}${daSistemare ? ` · <b class="ins-ko">${daSistemare} da correggere</b>` : ''}</span><button type="button" class="ins-solo-tel" onclick="insMostraUltimo(this)"></button></div>
        <div class="ins-ultimo-lista">${righe}${altre ? `<div class="ins-ultimo-riga"><div><span>… e ${altre === 1 ? 'un’altra carta' : `altre ${altre} carte`} di questo invio</span></div></div>` : ''}</div>`;
}

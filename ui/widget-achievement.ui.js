// Achievement: il widget, la pagina e il riquadro che compare quando se ne ottiene uno. Gli sblocchi li scrive il database.

CATALOGO_WIDGET.achievement = {
    titolo: 'Achievement', icona: 'fa-trophy', emblema: 'coppa',
    preview: async () => {
        const userId = await authGetUserId(), { data, error } = userId ? await missioniTraguardiRiscossiIdTotale(userId) : {};
        if (!data || error) return { righe: ['—'] };
        const rarita = _achievementRaritaCalcolata();
        const sbloccati = data.map(s => ({ ...CATALOGO_TRAGUARDI.find(t => t.id === s.traguardo_id), quando: s.riscosso_il })).filter(t => t.id);
        const ultime = [...sbloccati].sort((a, b) => b.quando.localeCompare(a.quando)).slice(0, 5)
            .map(({ id, titolo, quando }) => ({ titolo, quando, rarita: rarita[id] }));
        const totale = CATALOGO_TRAGUARDI.length, posseduti = sbloccati.length;
        return { righe: [`${posseduti} di ${totale}`], dati: { totale, posseduti, ultime } };
    },
};

const ACHIEVEMENT_VETRINA_MAX = 3;
const _ACHIEVEMENT_RARITA = { leggendaria: 'Leggendarie', rara: 'Rare', comune: 'Comuni' };
const _ACHIEVEMENT_SCHEDE = { tutti: 'Tutti', ottenuti: 'Ottenuti', non_ottenuti: 'Da ottenere' };
const _ACHIEVEMENT_ICONE = {
    inserimento: 'fa-layer-group', prezzi: 'fa-tag', meta: 'fa-crown',
    costanza: 'fa-fire', social: 'fa-user-group', home: 'fa-mobile-screen-button',
};

// scheda: una di quelle sopra, oppure «vetrina» (i tre in evidenza). ottenuti: id → quando.
const _achievement = { scheda: 'tutti', catalogo: [], ottenuti: new Map(), vetrina: [] };

// Fra i traguardi che contano la stessa cosa il più difficile è leggendario e quello prima raro; uno da solo è raro.
function _achievementRaritaCalcolata() {
    const gruppi = {}, rarita = {};
    CATALOGO_TRAGUARDI.forEach(t => (gruppi[t.metrica] ||= []).push(t));
    Object.values(gruppi).forEach(gruppo => gruppo.sort((a, b) => b.valore - a.valore).forEach((t, i) => {
        rarita[t.id] = gruppo.length === 1 ? 'rara' : ['leggendaria', 'rara'][i] || 'comune';
    }));
    return rarita;
}

// Con il titolo e la rarità scelti dall'admin, dove ci sono.
async function _achievementCatalogo() {
    const { data, error } = await achievementCatalogoList(), rarita = _achievementRaritaCalcolata();
    if (error) console.warn('[achievement] catalogo dell\'admin non letto, uso il nostro:', error.message);
    return CATALOGO_TRAGUARDI.map(t => {
        const scelto = (data || []).find(a => a.id === t.id) || { titolo: t.titolo, rarita: rarita[t.id] };
        return { id: t.id, categoria: t.categoria, titolo: scelto.titolo, rarita: scelto.rarita };
    });
}

async function renderPaginaAchievement() {
    const container = document.getElementById('achievementContenuto');
    container.innerHTML = '<p style="text-align:center; color:var(--text-muted); padding:2rem 0;"><i class="fa-solid fa-spinner fa-spin"></i> Caricamento...</p>';
    const userId = await authGetUserId();
    if (!userId) return;
    const [catalogo, { data, error }, vetrina] = await Promise.all([
        _achievementCatalogo(),
        missioniTraguardiRiscossiIdTotale(userId),
        _achievementLeggiVetrina(userId),
    ]);
    if (error) { container.innerHTML = nonLetto('gli achievement', 'renderPaginaAchievement()'); return; }
    Object.assign(_achievement, { scheda: 'tutti', catalogo, ottenuti: new Map(data.map(s => [s.traguardo_id, s.riscosso_il])), vetrina: vetrina || [] });
    _achievementDisegna();
}

function _achievementDisegna() {
    const { scheda, catalogo, ottenuti } = _achievement, totale = catalogo.length, quanti = catalogo.filter(a => ottenuti.has(a.id)).length;
    const perc = Math.round((quanti / totale) * 100), inEvidenza = scheda === 'vetrina';
    const schede = Object.entries(_ACHIEVEMENT_SCHEDE).map(([id, nome]) =>
        `<button type="button" class="ach-filtro${scheda === id ? ' attivo' : ''}" data-atab="${id}" onclick="_achievementApriScheda('${id}')">${nome}</button>`).join('');
    document.getElementById('achievementContenuto').innerHTML = `
        <div class="page-header">
            <span class="page-title">Achievement</span>
            <button type="button" class="ach-btn-evidenza${inEvidenza ? ' attiva' : ''}" onclick="_achievementApriScheda('${inEvidenza ? 'tutti' : 'vetrina'}')" title="Gli achievement che mostri in evidenza (massimo ${ACHIEVEMENT_VETRINA_MAX})"><i class="fa-solid fa-star"></i> In evidenza</button>
        </div>
        <div class="ach-riepilogo">
            <div class="ach-riepilogo-testa"><b>${quanti} su ${totale} ottenuti</b><span>${perc}%</span></div>
            <div class="pg-barra-track"><div class="pg-barra-fill" style="width:${perc}%"></div></div>
        </div>
        <div class="ach-filtri">${schede}</div>
        ${_achievementElenco()}`;
}

function _achievementApriScheda(scheda) {
    _achievement.scheda = scheda;
    _achievementDisegna();
}

function _achievementElenco() {
    const { scheda, catalogo, ottenuti, vetrina } = _achievement;
    const griglia = (voci) => `<div class="ach-griglia">${voci.map(_achievementTessera).join('')}</div>`;
    const nessuno = (testo) => `<p style="text-align:center; color:var(--text-muted); font-size:0.85rem; padding:2rem 0;">${testo}</p>`;
    if (scheda === 'vetrina') {
        const scelti = catalogo.filter(a => vetrina.includes(a.id));
        return `<p class="ach-nota">In evidenza ${scelti.length} su ${ACHIEVEMENT_VETRINA_MAX}. Tocca un achievement ottenuto (anche da "Tutti") per metterlo o toglierlo.</p>`
            + (scelti.length ? griglia(scelti) : nessuno('Nessun achievement in evidenza.'));
    }
    return Object.entries(_ACHIEVEMENT_RARITA).map(([rarita, nome]) => {
        const tutti = catalogo.filter(a => a.rarita === rarita), presi = tutti.filter(a => ottenuti.has(a.id));
        const voci = [...(scheda === 'non_ottenuti' ? [] : presi), ...(scheda === 'ottenuti' ? [] : tutti.filter(a => !ottenuti.has(a.id)))];
        return voci.length ? `<div class="ach-sezione r-${rarita}"><b>${nome}</b><span>${presi.length}/${tutti.length}</span></div>${griglia(voci)}` : '';
    }).join('') || nessuno(scheda === 'ottenuti' ? 'Nessun achievement ottenuto ancora.' : 'Li hai ottenuti tutti!');
}

function _achievementTessera({ id, categoria, titolo, rarita }) {
    const { ottenuti, vetrina } = _achievement, scelto = vetrina.includes(id), nome = escapeHtml(titolo);
    if (!ottenuti.has(id)) {
        return `<div class="ach-tessera chiusa r-${rarita}" title="Achievement non ancora sbloccato (${rarita})">
            <span class="ach-icona"><i class="fa-solid fa-lock"></i></span>
            <b>???</b><small>${rarita}</small>
        </div>`;
    }
    const quando = new Date(ottenuti.get(id)).toLocaleDateString('it-IT');
    return `<div class="ach-tessera aperta r-${rarita}" role="button" tabindex="0" aria-pressed="${scelto}" onclick="_achievementToggleVetrina('${id}')" title="${nome} — sbloccato il ${quando}${scelto ? ' (in evidenza, tocca per togliere)' : ' (tocca per mettere in evidenza)'}">
        ${scelto ? '<i class="fa-solid fa-star ach-stella"></i>' : ''}
        <span class="ach-icona"><i class="fa-solid ${_ACHIEVEMENT_ICONE[categoria] || 'fa-trophy'}"></i></span>
        <b>${nome}</b><small>${rarita}</small>
    </div>`;
}

// null = non si è potuta leggere
async function _achievementLeggiVetrina(userId) {
    const { data, error } = await userSettingsGet(userId);
    if (error) { console.error('[achievement] vetrina:', error.message); return null; }
    try { return JSON.parse((data && data.achievement_vetrina) || '[]'); } catch (_) { return []; }
}

async function _achievementToggleVetrina(id) {
    await unoPerVolta('vetrina', async () => {
        // Si riparte da quella salvata: se non si legge non si scrive, o si perderebbe il resto.
        const userId = await authGetUserId(), vetrina = userId && await _achievementLeggiVetrina(userId);
        if (vetrina) {
            const nuova = vetrina.includes(id) ? vetrina.filter(x => x !== id) : [...vetrina, id];
            if (nuova.length > ACHIEVEMENT_VETRINA_MAX) {
                mostraAvviso(`In evidenza ce ne stanno al massimo ${ACHIEVEMENT_VETRINA_MAX}: togline uno prima di aggiungerne un altro.`);
                return;
            }
            const { error } = await userSettingsUpsertAchievementVetrina(userId, nuova);
            if (!error) { _achievement.vetrina = nuova; _achievementDisegna(); return; }
        }
        mostraAvviso('❌ Vetrina non salvata: controlla la connessione e riprova.');
    });
}

// ── Il riquadro di un traguardo appena ottenuto ──

let _achievementSbloccoTimer = null;

async function _achievementNotificaSblocco({ id }) {
    const { titolo, rarita } = (await _achievementCatalogo()).find(a => a.id === id);
    document.getElementById('achievementPopupTitolo').textContent = titolo;
    document.getElementById('achievementPopupCard').className = 'achievement-popup-card rarita-' + rarita;
    const colori = ['#F2C230', 'var(--primary)', '#2E9E5F', '#ffffff'], caso = (quanto) => Math.random() * quanto;
    document.getElementById('achievementPopupConfetti').innerHTML = Array.from({ length: 18 }, (_, i) =>
        `<span class="achievement-popup-confetto" style="left:${caso(100)}%; background:${colori[i % colori.length]}; animation-delay:${caso(0.3)}s; --rot:${caso(360)}deg"></span>`).join('');
    document.getElementById('achievementSbloccatoOverlay').classList.add('mostrato');
    clearTimeout(_achievementSbloccoTimer);
    _achievementSbloccoTimer = setTimeout(_achievementChiudiSblocco, 3200);
}

function _achievementChiudiSblocco() {
    document.getElementById('achievementSbloccatoOverlay').classList.remove('mostrato');
}

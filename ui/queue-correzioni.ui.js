// "Carte con problemi": correzione a mano delle carte che l'estensione non ha trovato.

// ───────── Avviso nella tendina (30/11/2026, audit dei click "B3-1") ─────────
// Quando l'estensione non trova delle carte arriva una notifica nella tendina del sito (col numero
// rosso sulla pokéball in alto); toccandola si apre Inserimento su "Carte con problemi". Ogni carta
// si avvisa una volta sola; il controllo gira all'ingresso, aprendo Inserimento e ogni minuto
// (solo con la scheda in vista).
const INTERVALLO_CARTE_DA_SISTEMARE_MS = 60000;

// La notifica non ancora letta di prima si toglie: ne resta una sola, col numero giusto.
function _togliAvvisoCarteDaSistemare() {
    if (typeof CSBar.getNotifications !== 'function' || typeof CSBar.remove !== 'function') return;
    CSBar.getNotifications().filter(n => n.target === '#problemi' && !n.read).forEach(n => CSBar.remove(n.id));
}

function avvisaCarteDaSistemare(userId, righe) {
    _contaCodaErroriLetti(righe.length);
    if (!userId || typeof CSBar === 'undefined' || !CSBar || typeof CSBar.avvisa !== 'function') return;
    if (!righe.length) { _togliAvvisoCarteDaSistemare(); prefAvvisatiSet(userId, 'problemi', []); return; }
    const avvisate = prefAvvisatiGet(userId, 'problemi');
    const aperte = righe.filter(r => r && r.id != null).map(r => String(r.id));
    const nuove = righe.filter(r => r && r.id != null && !avvisate.has(String(r.id)));
    if (!nuove.length) { prefAvvisatiSet(userId, 'problemi', aperte); return; }   // si tengono solo quelle ancora aperte
    const tot = righe.length;
    const testo = nuove.length === 1
        ? `${nuove[0].nome || 'Una carta'}: l'estensione non l'ha trovata su Cardmarket · tocca per sceglierla`
        : `${nuove.length} carte che l'estensione non ha trovato su Cardmarket${tot > nuove.length ? ` (${tot} in tutto)` : ''} · tocca per sceglierle`;
    try {
        _togliAvvisoCarteDaSistemare();
        const id = CSBar.avvisa('carte-da-sistemare', { title: tot === 1 ? '1 carta da sistemare' : `${tot} carte da sistemare`, text: testo });
        // segnate come avvisate solo se la tendina c'era davvero (prima di init non mostra niente)
        if (id) prefAvvisatiSet(userId, 'problemi', aperte);
    } catch (e) { console.error('[carte da sistemare] avviso:', e); }
}

async function _controllaCarteDaSistemare() {
    if (document.hidden) return;
    const userId = await authGetUserId();
    if (!userId) return;
    const { data, error } = await correzioniManualiNomi(userId);
    if (error) return;
    avvisaCarteDaSistemare(userId, data || []);
}

// Dalla notifica: si apre Inserimento e, appena si è disegnato, si scorre fino a "Carte con problemi".
let _correzioniDaVedere = false;
function apriCarteDaSistemare() {
    _correzioniDaVedere = true;
    return apriDettaglioWidget('inserimento', null);
}

setInterval(() => { _controllaCarteDaSistemare().catch(() => {}); }, INTERVALLO_CARTE_DA_SISTEMARE_MS);

const _correzioniRighe = new Map();   // id → riga: l'ultimo elenco letto

// Aprendo Inserimento e dopo un pulsante dell'elenco: le carte con problemi, poi l'avviso e l'ultimo invio (ui/entry.ui.js).
async function _correzioniRileggi(daVedere) {
    await caricaCarteConProblemi();
    await insAggiornaPagina();
    if (daVedere) document.getElementById('pannelloCarteProblemi').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function caricaCarteConProblemi() {
            const userId = await authGetUserId();
            if (!userId) return;

            const { data, error } = await correzioniManualiLista(userId);

            const pannello = document.getElementById('pannelloCarteProblemi');
            const lista = document.getElementById('listaCarteProblemi');
            pannello.style.display = error || data.length ? 'block' : 'none';
            if (error) { lista.innerHTML = nonLetto('le carte con problemi', '_correzioniRileggi()'); return; }
            avvisaCarteDaSistemare(userId, data);
            _correzioniRighe.clear();
            data.forEach(r => _correzioniRighe.set(r.id, r));

            const conIndovino = typeof selApriIndovino === 'function';
            const conSceltaSealed = typeof apriSceltaSealed === 'function';
            lista.innerHTML = data.map(r => {
                // sealed (Sealed fase C): si sceglie dal catalogo sealed invece che con l'Indovino delle carte
                const sealed = r.tipo === 'sealed';
                const conScelta = sealed ? conSceltaSealed : conIndovino;
                const apriScelta = sealed ? 'correzioneApriSceltaSealed' : 'correzioneApriIndovino';
                const cosa = sealed ? ['prodotto possibile', 'prodotti possibili'] : ['carta possibile', 'carte possibili'];
                const opzioni = Array.isArray(r.opzioni_disambiguazione) ? r.opzioni_disambiguazione : [];
                const nomeAttr = escapeJsAttr(r.nome);
                const idOpzioni = 'opz-' + r.id;
                const filtroHtml = opzioni.length > 8 ? `
                    <input type="text" placeholder="Filtra tra le ${opzioni.length} opzioni..." oninput="_filtraOpzioniDisambiguazione('${idOpzioni}', this.value)" style="margin-bottom:0.3rem; font-size:0.75rem; padding:0.4rem 0.6rem;">
                ` : '';
                const opzioniHtml = opzioni.length > 0 ? `
                    <div class="prob-scelta">
                        <span class="prob-scelta-titolo">${opzioni.length} ${opzioni.length === 1 ? cosa[0] : cosa[1]}: scegli ${sealed ? 'quello giusto' : 'quella giusta'}</span>
                        ${opzioni.length > 25 ? `<span style="font-size:0.68rem; color:var(--danger);">⚠️ Cardmarket mostra i risultati su più pagine — se non vedi la carta giusta qui sotto, usa "Correggi e riprova" con un nome più specifico (non solo il codice del set).</span>` : ''}
                        ${filtroHtml}
                        <div id="${idOpzioni}" class="sel-griglia prob-griglia">
                            ${opzioni.map(o => `
                                <div class="prob-opzione" data-filtro-testo="${escapeHtml((o.label || '').toLowerCase())}" data-link="${escapeHtml(String(o.urlSingles || '').split('?')[0])}"${sealed ? ' data-sealed="1"' : ''}>
                                    <button type="button" class="sel-carta" onclick="sceglieOpzioneDisambiguazione('${r.id}', '${escapeJsAttr(o.label || '')}', '${escapeJsAttr(o.urlSingles || '')}')">
                                        ${sealed && typeof _ssMiniHtml === 'function' ? _ssMiniHtml(null) : typeof _selMiniaturaHtml === 'function' ? _selMiniaturaHtml(null) : ''}
                                        <span class="sel-testo"><b>${escapeHtml(o.label || o.urlSingles || 'opzione senza nome')}</b><span class="sel-set">È questa</span></span>
                                    </button>
                                    ${urlEsternoSicuro(o.urlSingles) ? `<a href="${urlEsternoSicuro(o.urlSingles)}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()" class="btn-secondary prob-apri" title="Apri su Cardmarket per vederla prima di scegliere" aria-label="Apri su Cardmarket"><i class="fa-solid fa-arrow-up-right-from-square"></i></a>` : ''}
                                </div>
                            `).join('')}
                            ${conScelta ? `<button type="button" class="sel-carta prob-nessuna" onclick="${apriScelta}('${r.id}')"><i class="fa-regular fa-circle-question"></i><span class="sel-testo"><b>${sealed ? 'Nessuno di questi' : 'Nessuna di queste'}</b><span class="sel-versione">${sealed ? 'Cercalo nel catalogo sealed col nome già scritto' : 'Apri “Indovino la tua carta” con i dati già scritti'}</span></span></button>` : ''}
                        </div>
                    </div>
                ` : '';
                return `
                    <div data-correzione="${escapeHtml(r.id)}" style="display:flex; align-items:center; gap:0.6rem; padding:0.6rem 0; border-bottom:1px solid var(--border-color); flex-wrap:wrap;">
                        <div style="flex:1; min-width:160px;">
                            <strong style="font-size:0.85rem;">${escapeHtml(r.nome)}</strong>
                            <div style="font-size:0.72rem; color:var(--danger);">${escapeHtml(r.errore_msg || 'Errore sconosciuto')}</div>
                        </div>
                        ${conScelta && !opzioni.length ? `<button class="btn-main" onclick="${apriScelta}('${r.id}')" style="font-size:0.75rem; padding:0.4rem 0.7rem; margin:0;"><i class="fa-solid fa-wand-magic-sparkles"></i> ${sealed ? 'Scegli il prodotto' : 'Scegli la carta'}</button>` : ''}
                        <button class="btn-secondary" onclick="modificaERiprovaCartaFallita('${r.id}', '${nomeAttr}')" style="font-size:0.75rem; padding:0.4rem 0.7rem;"><i class="fa-solid fa-pen"></i> Correggi e riprova</button>
                        <button class="btn-secondary" onclick="riprovaCartaFallita('${r.id}')" style="font-size:0.75rem; padding:0.4rem 0.7rem;"><i class="fa-solid fa-rotate-right"></i> Riprova</button>
                        <button class="btn-secondary" style="color:var(--danger); background-color:var(--danger-bg); font-size:0.75rem; padding:0.4rem 0.7rem;" onclick="eliminaCartaFallita('${r.id}')" aria-label="Elimina"><i class="fa-solid fa-trash"></i></button>
                        ${opzioniHtml}
                    </div>
                `;
            }).join('');
            _correzioniCaricaMiniature();
            _correzioniCaricaMiniatureSealed();
        }

        // Le foto delle opzioni sealed, per i prodotti che il catalogo sealed conosce (Sealed fase C).
        async function _correzioniCaricaMiniatureSealed() {
            if (typeof sealedCatalogoPerUrl !== 'function' || typeof _ssMiniHtml !== 'function') return;
            const caselle = [...document.querySelectorAll('#listaCarteProblemi .prob-opzione[data-sealed][data-link]')].filter(el => el.dataset.link);
            if (!caselle.length) return;
            const { data, error } = await sealedCatalogoPerUrl(caselle.map(el => el.dataset.link));
            if (error || !data || !data.length) return;
            const perLink = new Map(data.map(r => [r.url, r.foto ? sealedCatalogoFotoUrl(r.foto) : r.foto_cm]));
            caselle.forEach(el => {
                const immagine = perLink.get(el.dataset.link);
                const mini = el.querySelector('.sel-mini');
                if (immagine && mini) mini.outerHTML = _ssMiniHtml(immagine);
            });
        }

        // Sealed: "Scegli il prodotto" / "Nessuno di questi" → finestra del catalogo sealed col nome della riga.
        function correzioneApriSceltaSealed(id) {
            const r = _correzioniRighe.get(id);
            if (!r || typeof apriSceltaSealed !== 'function') return;
            const rimetti = (cambi) => _correzioneRiparte(id, cambi);
            apriSceltaSealed({
                titolo: 'Scegli il prodotto',
                sottotitolo: `L'estensione non l'ha trovato${r.errore_msg ? ` (${r.errore_msg})` : ''}. Sceglilo dal catalogo: riparte col suo link.`,
                testo: r.nome,
                alScelta: (p) => rimetti({ nome: p.nome, url_diretto: p.url }),
                alTesto: (testo) => rimetti({ nome: testo, url_diretto: null }),
                testoBottone: 'Riprova con il nome scritto',
            });
        }

        // Le miniature delle opzioni, per le pagine Cardmarket che il catalogo conosce già.
        async function _correzioniCaricaMiniature() {
            if (typeof catalogoMiniaturePerLink !== 'function' || typeof _selMiniaturaHtml !== 'function') return;
            const caselle = [...document.querySelectorAll('#listaCarteProblemi .prob-opzione[data-link]:not([data-sealed])')].filter(el => el.dataset.link);
            if (!caselle.length) return;
            const { data, error } = await catalogoMiniaturePerLink(caselle.map(el => el.dataset.link));
            if (error || !data || !data.length) return;
            const perLink = new Map(data.map(r => [r.cardmarket_url, r.immagine]));
            caselle.forEach(el => {
                const immagine = perLink.get(el.dataset.link);
                const mini = el.querySelector('.sel-mini');
                if (immagine && mini) mini.outerHTML = _selMiniaturaHtml(immagine, 160);
            });
        }

        // "Nessuna di queste" / "Scegli la carta": Indovino la tua carta con i dati della riga.
        function correzioneApriIndovino(id) {
            const r = _correzioniRighe.get(id);
            if (!r || typeof selApriIndovino !== 'function') return;
            const rimetti = (cambi) => _correzioneRiparte(id, cambi);
            selApriIndovino({
                testo: r.nome, lingua: r.lingua,
                alScelta: (c, lingua) => rimetti({ nome: _selTestoCoda(c), url_diretto: c.link || null, lingua }),
                alTesto: (testo, lingua) => rimetti({ nome: testo, url_diretto: null, lingua }),
            });
        }

        function _filtraOpzioniDisambiguazione(idContenitore, query) {
            const q = query.trim().toLowerCase();
            document.querySelectorAll('#' + idContenitore + ' [data-filtro-testo]').forEach(el => {
                el.style.display = el.getAttribute('data-filtro-testo').includes(q) ? '' : 'none';
            });
        }

        async function _rimettiInCodaDaCorrezioneManuale(id, overrides = {}) {
            const { data: riga, error: errLettura } = await correzioniManualiLeggiRiga(id);
            if (errLettura || !riga) { mostraAvviso('❌ Non rimessa in coda: ' + (errLettura ? motivoErrore(errLettura) : 'non è più in questo elenco')); return false; }

            const nuovaRiga = {
                owner_id: riga.owner_id, nome: overrides.nome ?? riga.nome, lingua: overrides.lingua || riga.lingua,
                condizione: riga.condizione, qty: riga.qty, reverse: riga.reverse, first_ed: riga.first_ed,
                nota: riga.nota, location: riga.location, tipo: riga.tipo, destinazione: riga.destinazione,
                location_secondaria: riga.location_secondaria || null,   // sql/158-159
                prezzo_obiettivo: riga.prezzo_obiettivo,
                // un link che l'estensione ha trovato non più valido non si rimanda: si cerca per nome
                url_diretto: overrides.url_diretto !== undefined ? overrides.url_diretto : /non più valido/i.test(riga.errore_msg || '') ? null : riga.url_diretto,
                // sql/155: integrità della confezione (sealed) e spunta "Sigillata" (carte) restano come erano
                ...(riga.integrita_packaging ? { integrita_packaging: riga.integrita_packaging } : {}),
                sigillata_originale: !!riga.sigillata_originale,
                opzioni_disambiguazione: null, stato: 'pending', tentativi_falliti: 0,
                claimed_by: null, claimed_at: null, completato_il: null, errore_msg: null,
            };
            const { error: errInsert } = await queueInsertRighe(nuovaRiga);
            if (errInsert) { mostraAvviso('❌ Non rimessa in coda: ' + motivoErrore(errInsert)); return false; }

            const { error: errDelete } = await correzioniManualiElimina(id);
            if (errDelete) mostraAvviso(`⚠️ "${nuovaRiga.nome}" è di nuovo in coda, ma non è uscita da questo elenco (${motivoErrore(errDelete)}). Eliminala da qui, o partirà due volte.`);
            return true;
        }

        // Intanto i pulsanti della riga sono spenti: due tocchi veloci non mandano la carta in coda due volte.
        async function _correzioneRiparte(id, cambi) {
            await unoPerVolta('correzione ' + id, async () => {
                const pulsanti = document.querySelectorAll(`#listaCarteProblemi [data-correzione="${CSS.escape(id)}"] button`);
                pulsanti.forEach(b => { b.disabled = true; });
                let ripartita = false;
                try { ripartita = await _rimettiInCodaDaCorrezioneManuale(id, cambi); } finally {
                    if (!ripartita) pulsanti.forEach(b => { b.disabled = false; });
                }
                if (ripartita) await _correzioniRileggi();
            });
        }

        function sceglieOpzioneDisambiguazione(id, etichetta, urlDiretto) {
            return _correzioneRiparte(id, { nome: etichetta, url_diretto: urlDiretto || null });
        }

        function riprovaCartaFallita(id) {
            return _correzioneRiparte(id);
        }

        async function modificaERiprovaCartaFallita(id, nomeAttuale) {
            const diCarta = _correzioniRighe.get(id)?.tipo !== 'sealed' && typeof selLinkLeggi === 'function';
            const nuovo = await chiediTesto({ titolo: 'Correggi la carta', testo: diCarta ? 'Nome della carta, o il link della sua pagina su Cardmarket:' : 'Nome della carta:', valore: nomeAttuale, conferma: 'Riprova con questo nome' });
            if (nuovo === null || !nuovo.trim()) return;
            const link = diCarta && selLinkLeggi(nuovo);
            if (link && !link.url) { mostraAvviso(_SEL_LINK_NON_VA); return; }
            const carta = link && await selLinkCarta(link);
            // con un nome nuovo il link di prima aprirebbe la carta sbagliata
            await _correzioneRiparte(id, carta ? { nome: _selTestoCoda(carta), url_diretto: carta.link } : nuovo.trim() === nomeAttuale ? {} : { nome: nuovo.trim(), url_diretto: null });
        }

        async function eliminaCartaFallita(id) {
            if (!(await chiediConferma({ titolo: 'Eliminare la richiesta?', testo: 'Questa azione non si può annullare.', conferma: 'Elimina', pericolo: true }))) return;
            const { error } = await correzioniManualiElimina(id);
            if (error) { mostraAvviso('❌ Non eliminata: ' + motivoErrore(error)); return; }
            await _correzioniRileggi();
        }

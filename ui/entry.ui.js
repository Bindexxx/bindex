// Inserimento: bozza, righe della tabella, invio alla coda dell'estensione.

async function caricaSelectLocationComune() {
            const userId = await authGetUserId();
            const select = document.getElementById('selectLocationComune');
            if (!userId || !select) return;

            const tipoLocation = _tipoInserimento === 'sealed' ? 'sealed' : 'carta';
            const { data, error } = await locationsList(userId, tipoLocation);
            if (error) { console.error('Errore caricamento location:', error.message); return; }

            const valorePrecedente = select.value;
            select.innerHTML = '<option value="">per riga</option>';
            if (tipoLocation === 'carta') {
                // sql/162: contenitori (elenco a parte, facoltativo)
                const { data: cont, error: errCont } = await contenitoriList(userId);
                if (errCont) console.error('Errore caricamento contenitori:', errCont.message);
                _insContenitoriNomi = (cont || []).map(r => r.nome);
                _insLocationNomi = (data || []).map(r => r.nome);
                _insAggiornaSelectRighe();
                _insAggiornaSelectContenitoreComune();
            }
            (data || []).forEach(r => {
                const opt = document.createElement('option');
                opt.value = r.nome;
                opt.textContent = r.nome;
                select.appendChild(opt);
            });
            if (valorePrecedente) select.value = valorePrecedente;
            _locationComuneCaricata = true;
        }

        function _insAggiornaSelectContenitoreComune() {
            const select2 = document.getElementById('selectLocation2Comune');
            if (!select2) return;
            const v = select2.value;
            select2.innerHTML = '<option value="">per riga</option>' +
                _insContenitoriNomi.map(n => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join('');
            if (v && _insContenitoriNomi.includes(v)) select2.value = v;
        }

        // "+" accanto a "Contenitore per tutte": crea un contenitore e lo sceglie per tutte le righe
        async function insNuovoContenitore() {
            if (typeof contenitoreNuovo !== 'function') return;
            const nome = await contenitoreNuovo();
            if (!nome) return;
            if (!_insContenitoriNomi.includes(nome)) _insContenitoriNomi = [..._insContenitoriNomi, nome].sort((a, b) => a.localeCompare(b, 'it', { sensitivity: 'base' }));
            _insAggiornaSelectRighe();
            _insAggiornaSelectContenitoreComune();
            const select2 = document.getElementById('selectLocation2Comune');
            if (select2) select2.value = nome;
            insLocationComuneCambiata();
        }

        async function aggiungiNuovaLocationComune() {
            const userId = await authGetUserId();
            if (!userId) { await assicuraLoginSupabase(); return; }

            const input = document.getElementById('inputNuovaLocationComune');
            const nome = input.value.trim();
            if (!nome) return;

            const tipoLocation = _tipoInserimento === 'sealed' ? 'sealed' : 'carta';
            const { data: esistenti } = await locationExists(userId, nome, tipoLocation);
            if (!esistenti || esistenti.length === 0) {
                const { error } = await locationInsert(userId, nome, tipoLocation);
                if (error) { mostraAvviso('❌ Errore nell\'aggiungere la location: ' + error.message); return; }
            }

            input.value = '';
            await caricaSelectLocationComune();
            document.getElementById('selectLocationComune').value = nome;
            const box = document.getElementById('insNuovaLocationBox');
            if (box) box.style.display = 'none';
            insLocationComuneCambiata();
        }

        function _rigaEntryToRigheDb(row, userId, tipo = null, destinazione = 'collezione') {
            const nome = (row.name || '').trim();
            if (!nome) return [];
            const qty = Math.max(1, parseInt(row.qty, 10) || 1);
            return [{
                owner_id: userId,
                nome,
                lingua: row.lang || 'IT',
                condizione: row.cond || 'NM',
                reverse: !!row.rev,
                first_ed: !!row.first,
                sigillata_originale: !!row.sig,
                nota: (row.notes || '').trim() || null,
                location: (row.loc && row.loc !== '?') ? row.loc : null,
                // contenitore (sql/162): facoltativo, mai "?"
                location_secondaria: (row.loc2 && row.loc2 !== '?') ? row.loc2 : null,
                destinazione,
                qty,
                ...(tipo ? { tipo } : {}),
                // carta scelta dal catalogo (ui/selettore-carte.ui.js): va in coda col link diretto
                ...(row.blocco && row.blocco.link ? { url_diretto: row.blocco.link } : {}),
            }];
        }

        // La carta bloccata su una riga (scelta dal catalogo), o null.
        function _insBloccoRiga(tr) {
            if (!tr || !tr.dataset.blocco) return null;
            try { return JSON.parse(tr.dataset.blocco); } catch (_) { return null; }
        }

        function impostaDestinazioneInserimento(dest) {
            _destinazioneInserimento = dest;
            document.getElementById('btnDestCollezione').classList.toggle('active', dest === 'collezione');
            document.getElementById('btnDestWishlist').classList.toggle('active', dest === 'wishlist');

            _aggiornaLocationEBottoneInserimento();
        }

        function impostaTipoInserimento(tipo) {
            _tipoInserimento = tipo;
            document.getElementById('btnTipoCarta').classList.toggle('active', tipo === 'carta');
            document.getElementById('btnTipoSealed').classList.toggle('active', tipo === 'sealed');

            document.getElementById('tabellaInserimento').style.display = tipo === 'sealed' ? 'none' : '';
            const tabellaSealed = document.getElementById('tabellaInserimentoSealed');
            if (tabellaSealed) tabellaSealed.style.display = tipo === 'sealed' ? '' : 'none';

            _aggiornaLocationEBottoneInserimento();
            caricaSelectLocationComune();
            insFocusPrimoCampo();
        }

        function _aggiornaLocationEBottoneInserimento() {
            const pannelloLoc = document.getElementById('pannelloLocationComune');
            const wish = _destinazioneInserimento === 'wishlist';
            document.getElementById('inserimento')?.classList.toggle('ins-dest-wishlist', wish);
            pannelloLoc.style.display = (_tipoInserimento === 'sealed' || wish) ? 'none' : '';
            const pannelloLoc2 = document.getElementById('pannelloLocation2Comune');
            if (pannelloLoc2) pannelloLoc2.style.display = pannelloLoc.style.display;
            const selectLoc = document.getElementById('selectLocationComune');
            if (selectLoc) selectLoc.value = '';
            const selectLoc2 = document.getElementById('selectLocation2Comune');
            if (selectLoc2) selectLoc2.value = '';

            insAggiornaBottone();
            document.querySelectorAll('#entryTableBody tr').forEach(_insSommario);
        }

        async function salvaCarteReali() {
            if (_tipoInserimento === 'sealed') {
                return salvaSealedInCoda();
            }

            const userId = await authGetUserId();
            if (!userId) {
                await assicuraLoginSupabase();
                return;
            }

            // "mez 1-19" non ancora compilato (ui/selettore-fila.ui.js): prima le righe, così le guardi; poi salvi
            const daGuardare = (typeof selFilaPrimaDiSalvare === 'function' && await selFilaPrimaDiSalvare())
                || (typeof selLinkPrimaDiSalvare === 'function' && await selLinkPrimaDiSalvare());      // il link di un'altra pagina (ui/selettore-link.ui.js)
            if (daGuardare) { mostraAvviso(daGuardare); return; }

            // Righe scritte a codice e mai uscite dal campo: si collegano al catalogo come all'uscita,
            // così partono col link e l'estensione non le cerca su Cardmarket (ui/selettore-carte.ui.js).
            let collegateDalCodice = 0;
            if (typeof selBloccaRigheDaCodice === 'function') {
                const btnSalva = document.getElementById('btnSalvaCarte');
                const htmlSalva = btnSalva ? btnSalva.innerHTML : '';
                if (btnSalva) { btnSalva.disabled = true; btnSalva.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Controllo i codici...'; }
                try {
                    collegateDalCodice = await selBloccaRigheDaCodice();
                } catch (e) {
                    console.warn('[inserimento] collegamento dei codici al catalogo non riuscito:', e);
                } finally {
                    if (btnSalva) { btnSalva.disabled = false; btnSalva.innerHTML = htmlSalva; }
                }
            }

            const righe = document.querySelectorAll('#entryTableBody tr');
            const righeValide = [];
            righe.forEach(tr => {
                const inputs = tr.querySelectorAll('input, select');
                if (inputs.length < 8) return;
                const name = tr.querySelector('td:nth-child(1) input').value.trim();
                if (!name) return;
                righeValide.push({
                    name,
                    lang: tr.querySelector('td:nth-child(2) select').value,
                    cond: tr.querySelector('td:nth-child(3) select').value,
                    rev: tr.querySelector('td:nth-child(4) input').checked,
                    first: tr.querySelector('td:nth-child(5) input').checked,
                    sig: tr.querySelector('td:nth-child(6) input').checked,
                    qty: tr.querySelector('.qty-input').value,
                    loc: tr.querySelector('td:nth-child(8) select').value,
                    loc2: tr.querySelector('td.ins-td-loc2 select')?.value || '',
                    notes: tr.querySelector('td.ins-td-note input').value,
                    blocco: _insBloccoRiga(tr)
                });
            });

            if (righeValide.length === 0) {
                mostraAvviso('Non ci sono carte da salvare — scrivi almeno un nome o un codice.');
                return;
            }

            const locationComune = _destinazioneInserimento === 'wishlist'
                ? 'WISHLIST'
                : (document.getElementById('selectLocationComune')?.value.trim() || '');
            const location2Comune = _destinazioneInserimento === 'wishlist'
                ? ''
                : (document.getElementById('selectLocation2Comune')?.value.trim() || '');
            const btn = document.getElementById('btnSalvaCarte');
            const originalHtml = btn.innerHTML;
            btn.disabled = true;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Invio in corso...';

            const righeDb = righeValide.flatMap(r => _rigaEntryToRigheDb(
                { ...r, ...(locationComune ? { loc: locationComune } : {}),
                    loc2: _destinazioneInserimento === 'wishlist' ? '' : (location2Comune || r.loc2) },
                userId,
                _tipoInserimento === 'sealed' ? 'sealed' : null,
                _destinazioneInserimento
            ));

            const { error } = await queueInsertRighe(righeDb);

            btn.disabled = false;
            btn.innerHTML = originalHtml;

            if (error) {
                mostraAvviso('❌ Errore nell\'invio delle carte: ' + error.message);
                return;
            }

            clearEntryDraft();
            insAggiornaPagina();
            // avviso breve che sparisce da solo, non più una finestra da chiudere (30/11/2026):
            // la coda la lavora l'estensione da sola
            const notaCodici = collegateDalCodice > 0
                ? ` · ${collegateDalCodice} ${collegateDalCodice === 1 ? 'codice trovato' : 'codici trovati'} nel catalogo`
                : '';
            mostraAvviso(`✅ ${righeDb.length} cart${righeDb.length === 1 ? 'a inviata' : 'e inviate'} in coda${notaCodici}`);
        }

        async function segnalaCaterpie(descrizioneDaPannello) {
            const descrizione = (typeof descrizioneDaPannello === 'string') ? descrizioneDaPannello
                : await chiediTesto({ titolo: 'Un Caterpie selvatico appare!', icona: 'caterpie', testo: 'Descrivi cosa hai visto (cosa NON funzionava come dovrebbe):', conferma: 'Segnala', maxLength: 1500 });
            if (!descrizione || !descrizione.trim()) return;

            const userId = await authGetUserId();
            const logTesto = typeof _logDiagnosticoTesto === 'function' ? _logDiagnosticoTesto() : null;
            const pagina = _logDiagnosticoPagina();

            if (userId) {
                const { error } = await segnalazioniBugInvia({
                    ownerId: userId,
                    descrizione: descrizione.trim(),
                    logDiagnostico: logTesto,
                    pagina,
                    browser: navigator.userAgent,
                    schermo: `${window.innerWidth}x${window.innerHeight}`,
                });
                if (!error) {
                    mostraAvviso('Caterpie catturato! Grazie della segnalazione, l\'admin la vedrà a breve.', { icona: 'caterpie' });
                    return;
                }
                console.error('Errore invio segnalazione bug, uso il fallback appunti:', error.message);
            }

            const testo = `Ho catturato un Caterpie!\n\nDescrizione: ${descrizione.trim()}\n\nPagina: ${window.location.href}\nData: ${new Date().toLocaleString('it-IT')}\n\n--- Log diagnostico ---\n${logTesto || '(non disponibile)'}`;
            try {
                await navigator.clipboard.writeText(testo);
                mostraAvviso('Non sono riuscito a salvare la segnalazione (sei offline o non hai fatto l\'accesso).\n\nIl testo completo, con il log diagnostico, è stato COPIATO negli appunti: incollalo in un messaggio all\'admin.', { icona: 'caterpie' });
            } catch (_) {
                await chiediTesto({ titolo: 'Segnalazione non salvata', icona: 'caterpie', testo: 'Copia questo testo e mandalo all\'admin:', valore: testo, multiriga: true, conferma: 'Fatto', annulla: 'Chiudi' });
            }
        }

        window.addEventListener('beforeunload', (e) => {
            const draft = prefEntryDraftGet();
            if (draft && draftHasContent(draft)) {
                e.preventDefault();
                e.returnValue = '';
            }
        });

        function draftHasContent(draftJson) {
            try {
                const rows = JSON.parse(draftJson);
                return rows.some(r => r.name.trim().length > 0 || r.notes.trim().length > 0);
            } catch(e) { return false; }
        }

        function saveEntryDraft() {
            const rows = document.querySelectorAll('#entryTableBody tr');
            const draft = [];
            rows.forEach(tr => {
                const inputs = tr.querySelectorAll('input, select');
                if(inputs.length >= 8) {
                    draft.push({
                        name: tr.querySelector('td:nth-child(1) input').value,
                        lang: tr.querySelector('td:nth-child(2) select').value,
                        cond: tr.querySelector('td:nth-child(3) select').value,
                        rev: tr.querySelector('td:nth-child(4) input').checked,
                        first: tr.querySelector('td:nth-child(5) input').checked,
                        sig: tr.querySelector('td:nth-child(6) input').checked,
                        qty: tr.querySelector('.qty-input').value,
                        loc: tr.querySelector('td:nth-child(8) select').value,
                        loc2: tr.querySelector('td.ins-td-loc2 select')?.value || '',
                        notes: tr.querySelector('td.ins-td-note input').value,
                        ...(_insBloccoRiga(tr) ? { blocco: _insBloccoRiga(tr) } : {}),
                        // "Non è questa" (ui/selettore-carte.ui.js)
                        ...(tr.dataset.selManuale ? { manuale: tr.dataset.selManuale } : {})
                    });
                }
            });
            prefEntryDraftSet(JSON.stringify(draft));
            insAggiornaBottone();

            const label = document.getElementById('autosaveLabel');
            if(label) {
                label.innerHTML = `<i class="fa-solid fa-check" style="color:var(--success)"></i> Bozza salvata`;
                setTimeout(() => {
                    label.innerHTML = `<i class="fa-solid fa-floppy-disk"></i> <span>Bozza salvata<span class="ins-solo-pc"> automaticamente · Invio = riga sotto</span> · più carte di fila: <b>mez&nbsp;1-19</b></span>`;
                }, 1200);
            }
        }

        function restoreEntryDraft() {
            const saved = prefEntryDraftGet();
            if (!saved) return false;
            try {
                const draft = JSON.parse(saved);
                if (!Array.isArray(draft) || draft.length === 0) return false;

                const tbody = document.getElementById('entryTableBody');
                tbody.innerHTML = '';
                draft.forEach(item => addNewEntryRow(item));
                const ultima = tbody.lastElementChild;
                if (!ultima || ultima.querySelector('td:nth-child(1) input').value.trim()) addNewEntryRow();
                insAggiornaBottone();
                return true;
            } catch(e) {
                return false;
            }
        }

        function clearEntryDraft() {
            prefEntryDraftClear();
            initEntryTable();
        }

        function initEntryTable() {
            const tbody = document.getElementById('entryTableBody');
            tbody.innerHTML = '';
            addNewEntryRow();
            insAggiornaBottone();
        }

        function addNewEntryRow(data = null) {
            const tbody = document.getElementById('entryTableBody');
            const tr = document.createElement('tr');

            const nameVal = data ? (data.name || '') : '';
            const langVal = data ? (data.lang || 'IT') : 'IT';
            const condVal = data ? (data.cond || 'NM') : 'NM';
            const revVal = data ? (data.rev ? 'checked' : '') : '';
            const firstVal = data ? (data.first ? 'checked' : '') : '';
            const sigVal = data ? (data.sig ? 'checked' : '') : '';
            const qtyVal = data ? (data.qty || 1) : 1;
            const locVal = data ? (data.loc || '?') : '?';
            const loc2Val = data ? (data.loc2 || '') : '';
            const notesVal = data ? (data.notes || '') : '';
            const opz = (lista, v) => lista.map(x => `<option value="${x}" ${v === x ? 'selected' : ''}>${x}</option>`).join('');

            tr.innerHTML = `
                <td data-label="Nome/Codice" class="ins-td-nome">
                    <input type="text" aria-label="Nome o codice della carta" placeholder="+ Scrivi nome o codice..." value="${escapeHtml(nameVal)}" autocomplete="off" autocorrect="off" spellcheck="false" oninput="handleEntryInput(this)" onkeydown="handleEntryCodiceKeydown(event, this)" onfocus="if (typeof selEntraCampo === 'function') selEntraCampo(this)" onclick="if (typeof selEntraCampo === 'function') selEntraCampo(this)" onblur="if (typeof selLasciaCampo === 'function') selLasciaCampo(this)">
                    <div class="ins-sommario"></div>
                    <div class="ins-gia"></div>
                    <div class="ins-scelta"></div>
                </td>
                <td data-label="Lingua" class="ins-td-sel"><select aria-label="Lingua" onchange="handleEntryInput(this)">${opz(_INS_LINGUE, langVal)}</select></td>
                <td data-label="Cond." class="ins-td-sel"><select aria-label="Condizione" onchange="handleEntryInput(this)">${opz(_INS_CONDIZIONI, condVal)}</select></td>
                <td data-label="REV" class="ins-td-chip"><label class="ins-chip"><input type="checkbox" ${revVal} onchange="handleEntryInput(this)">Reverse</label></td>
                <td data-label="1st" class="ins-td-chip"><label class="ins-chip"><input type="checkbox" ${firstVal} onchange="handleEntryInput(this)">1ª ed.</label></td>
                <td data-label="SIG" class="ins-td-chip" title="Ancora sigillata nella bustina originale"><label class="ins-chip"><input type="checkbox" ${sigVal} onchange="handleEntryInput(this)">Sigillata</label></td>
                <td data-label="Quantità" class="ins-td-qty">
                    <div class="qty-control">
                        <button type="button" class="qty-btn" onclick="stepEntryQty(this, -1)" aria-label="Una copia in meno">-</button>
                        <input type="number" value="${qtyVal}" min="1" class="qty-input" aria-label="Quantità" oninput="handleEntryInput(this)">
                        <button type="button" class="qty-btn" onclick="stepEntryQty(this, 1)" aria-label="Una copia in più">+</button>
                    </div>
                    <button type="button" class="ins-apri" onclick="insApriRiga(this)" aria-label="Apri o chiudi la riga"><i class="fa-solid fa-chevron-down"></i></button>
                </td>
                <td data-label="Location" class="ins-td-sel ins-td-loc"><select aria-label="Location" onchange="handleEntryInput(this)">${_insOpzioniLocation(locVal)}</select></td>
                <td data-label="Contenitore" class="ins-td-sel ins-td-loc ins-td-loc2" title="Contenitore (facoltativo): dove sta fisicamente la carta"><select aria-label="Contenitore" onchange="handleEntryInput(this)">${_insOpzioniLocation2(loc2Val)}</select></td>
                <td data-label="Note" class="ins-td-note"><input type="text" aria-label="Nota" maxlength="5000" placeholder="Nota (facoltativa)" title="La vedi solo tu" value="${escapeHtml(notesVal)}" oninput="handleEntryInput(this)"></td>
                <td class="ins-td-togli">
                    <button type="button" class="ins-togli" onclick="removeEntryRow(this)" title="Togli riga"><i class="fa-solid fa-trash"></i><span class="ins-solo-tel"> Togli riga</span></button>
                </td>
            `;

            tbody.appendChild(tr);
            if (data && data.manuale) tr.dataset.selManuale = data.manuale;
            if (data && data.blocco && typeof selMostraBlocco === 'function') selMostraBlocco(tr, data.blocco);
            _insSommario(tr);
        }

        let _insLocationNomi = [];
        const _INS_LINGUE = ['IT', 'EN', 'DE', 'FR', 'ES', 'PT', 'JP', 'KOR', 'CHN', 'CHN-T', 'IND', 'THAI', 'RU'];
        const _INS_CONDIZIONI = ['MT', 'NM+', 'NM', 'NM-', 'EX+', 'EX', 'EX-', 'GD+', 'GD', 'GD-', 'LP+', 'LP', 'LP-', 'PL+', 'PL', 'PL-', 'PO+', 'PO'];

        function _insOpzioniLocation(valore) {
            const nomi = ['?', ..._insLocationNomi.filter(n => n !== '?')];
            if (valore && !nomi.includes(valore)) nomi.push(valore);
            return nomi.map(n => `<option value="${escapeHtml(n)}" ${n === valore ? 'selected' : ''}>${escapeHtml(n === '?' ? '? (da decidere)' : n)}</option>`).join('');
        }

        // Contenitore (sql/162): "nessuno" in cima, poi l'elenco dei contenitori.
        let _insContenitoriNomi = [];
        function _insOpzioniLocation2(valore) {
            const nomi = _insContenitoriNomi.filter(n => n !== '?');
            if (valore && valore !== '?' && !nomi.includes(valore)) nomi.push(valore);
            return `<option value="" ${!valore ? 'selected' : ''}>Contenitore: nessuno</option>` +
                nomi.map(n => `<option value="${escapeHtml(n)}" ${n === valore ? 'selected' : ''}>📦 ${escapeHtml(n)}</option>`).join('');
        }

        function _insAggiornaSelectRighe() {
            document.querySelectorAll('#entryTableBody td:nth-child(8) select').forEach(sel => {
                const v = sel.value;
                sel.innerHTML = _insOpzioniLocation(v);
                sel.value = v;
            });
            document.querySelectorAll('#entryTableBody td.ins-td-loc2 select').forEach(sel => {
                const v = sel.value;
                sel.innerHTML = _insOpzioniLocation2(v);
                sel.value = v;
            });
        }

        function _insSommario(tr) {
            if (!tr || !tr.querySelector('.ins-sommario')) return;
            const nome = tr.querySelector('td:nth-child(1) input').value.trim();
            tr.classList.toggle('ins-vuota', !nome);
            const comune = document.getElementById('selectLocationComune')?.value || '';
            const loc = _destinazioneInserimento === 'wishlist' ? '' : (comune || tr.querySelector('td:nth-child(8) select').value);
            const parti = [tr.querySelector('td:nth-child(2) select').value, tr.querySelector('td:nth-child(3) select').value];
            if (tr.querySelector('td:nth-child(4) input').checked) parti.push('Reverse');
            if (tr.querySelector('td:nth-child(5) input').checked) parti.push('1ª ed.');
            if (tr.querySelector('td:nth-child(6) input').checked) parti.push('Sigillata');
            if (loc && loc !== '?') parti.push(loc);
            const comune2 = document.getElementById('selectLocation2Comune')?.value || '';
            const loc2 = _destinazioneInserimento === 'wishlist' ? '' : (comune2 || tr.querySelector('td.ins-td-loc2 select')?.value || '');
            if (loc2 && loc2 !== '?') parti.push('📦 ' + loc2);
            tr.querySelector('.ins-sommario').textContent = parti.join(' · ');
            const gia = tr.querySelector('.ins-gia');
            const n = nome.toLowerCase();
            const uguali = n.length >= 3 && typeof carteReali !== 'undefined'
                ? carteReali.filter(c => c.tabella === 'carte' && c.stato === 'collezione' &&
                    ((c.name && c.name.toLowerCase() === n) || (c.code && n.includes(c.code.toLowerCase()) && c.name && n.includes(c.name.toLowerCase().split(' ')[0]))))
                : [];
            if (uguali.length) {
                const tot = uguali.reduce((t, c) => t + (Number(c.qty) || 1), 0);
                const dove = [...new Set(uguali.map(c => c.location).filter(Boolean))].join(', ');
                gia.innerHTML = `<i class="fa-solid fa-circle-info"></i> hai già ×${tot}${dove ? ' in ' + escapeHtml(dove) : ''}`;
            } else gia.innerHTML = '';
        }

        function insApriRiga(btn) {
            const tr = btn.closest('tr');
            const aperta = !tr.classList.contains('aperta');
            document.querySelectorAll('#entryTableBody tr.aperta').forEach(r => r.classList.remove('aperta'));
            tr.classList.toggle('aperta', aperta);
        }

        function insLocationComuneCambiata() {
            document.querySelectorAll('#entryTableBody tr').forEach(_insSommario);
        }

        function insMostraNuovaLocation() {
            const box = document.getElementById('insNuovaLocationBox');
            if (!box) return;
            box.style.display = box.style.display === 'none' ? '' : 'none';
            if (box.style.display === '') document.getElementById('inputNuovaLocationComune')?.focus();
        }

        function insAggiornaBottone() {
            const btn = document.getElementById('btnSalvaCarte');
            if (!btn || btn.disabled) return;
            const sealed = _tipoInserimento === 'sealed';
            const corpo = sealed ? '#entryTableBodySealed' : '#entryTableBody';
            const n = [...document.querySelectorAll(`${corpo} tr td:nth-child(1) input`)].filter(i => i.value.trim()).length;
            const cosa = sealed ? `${n} prodott${n === 1 ? 'o' : 'i'}` : `${n} cart${n === 1 ? 'a' : 'e'}`;
            const ico = _destinazioneInserimento === 'wishlist' ? 'fa-bookmark' : 'fa-paper-plane';
            btn.innerHTML = `<i class="fa-solid ${ico}"></i> ${n ? `Salva ${cosa}` : 'Salva'}${_destinazioneInserimento === 'wishlist' ? ' in Wishlist' : ''}`;
            if (typeof selRiepilogo === 'function') selRiepilogo();
        }

        document.addEventListener('focusin', (e) => {
            const tr = e.target.closest && e.target.closest('#entryTableBody tr');
            if (!tr || tr.classList.contains('aperta') || tr.classList.contains('ins-sugg-riga')) return;
            if (e.target.closest('.ins-apri')) return;
            document.querySelectorAll('#entryTableBody tr.aperta').forEach(r => r.classList.remove('aperta'));
            tr.classList.add('aperta');
        });

        async function insAggiornaPagina() {
            const userId = await authGetUserId();
            if (!userId) return;
            _billSpento().then(spento => {
                const el = document.getElementById('insBillSpento');
                if (el) el.style.display = spento ? '' : 'none';
            });
            const [{ count }, coda, corr] = await Promise.all([
                correzioniManualiConta(userId),
                codaCarteUltimoInvio(userId),
                correzioniManualiLista(userId),
            ]);
            const avviso = document.getElementById('insAvvisoCorrezioni');
            if (avviso) {
                avviso.style.display = count ? '' : 'none';
                const t = document.getElementById('insAvvisoTesto');
                if (t) t.textContent = `${count} cart${count === 1 ? 'a' : 'e'} da correggere`;
            }
            const righe = (coda && coda.data) || [];
            const correzioni = (corr && corr.data) || [];
            const tutti = [
                ...righe.map(r => ({ nome: r.nome, location: r.location, destinazione: r.destinazione, quando: r.creato_il, stato: r.stato === 'completato' ? 'fatta' : (r.stato === 'errore' ? 'errore' : 'cerca') })),
                ...correzioni.map(r => ({ nome: r.nome, location: r.location, destinazione: r.destinazione, quando: r.creato_il, stato: 'correggere' })),
            ].sort((a, b) => new Date(b.quando) - new Date(a.quando));
            let totali = null;
            if (tutti.length) {
                const da = new Date(new Date(tutti[0].quando).getTime() - 3 * 60000).toISOString();
                const [tot, fatte, errori] = await Promise.all([
                    codaCarteConta(userId, { da }),
                    codaCarteConta(userId, { da, stati: ['completato'] }),
                    codaCarteConta(userId, { da, stati: ['errore'] }),
                ]);
                if (!tot.error && !fatte.error && !errori.error) totali = { coda: tot.count, fatte: fatte.count, errori: errori.count };
            }
            const html = _insUltimoInvioHtml(tutti, totali);
            ['insUltimoTel', 'insUltimoPc'].forEach(id => { const el = document.getElementById(id); if (el) el.innerHTML = html; });
        }

        function insMostraUltimo(btn) {
            const box = btn.closest('.ins-ultimo');
            box.classList.toggle('aperto');
            btn.textContent = box.classList.contains('aperto') ? 'Nascondi ▴' : 'Mostra ▾';
        }

        function _insUltimoInvioHtml(tutti, totali) {
            if (!tutti.length) return '';
            const primo = new Date(tutti[0].quando).getTime();
            const invio = tutti.filter(r => primo - new Date(r.quando).getTime() <= 3 * 60000);
            const nCorrezioni = invio.filter(r => r.stato === 'correggere').length;
            const totale = totali ? totali.coda + nCorrezioni : invio.length;
            const fatte = totali ? totali.fatte : invio.filter(r => r.stato === 'fatta').length;
            const corr = totali ? totali.errori + nCorrezioni : invio.filter(r => r.stato === 'correggere' || r.stato === 'errore').length;
            const cerca = totali ? Math.max(0, totale - fatte - corr) : invio.filter(r => r.stato === 'cerca').length;
            const altre = Math.max(0, totale - invio.length);
            const ora = new Date(primo).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
            const oggi = new Date(primo).toDateString() === new Date().toDateString();
            const quando = (oggi ? '' : new Date(primo).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }) + ' ') + ora;
            const pill = { fatta: r => `<span class="ins-pill ok">${r.destinazione === 'wishlist' ? 'In wishlist' : 'In collezione'}</span>`, cerca: () => '<span class="ins-pill att">In cerca…</span>',
                correggere: () => '<span class="ins-pill ko">da correggere</span>', errore: () => '<span class="ins-pill ko">non riuscita</span>' };
            const righe = invio.map(r => `<div class="ins-ultimo-riga"><div><b>${escapeHtml(r.nome || '—')}</b><span>${escapeHtml(r.location || '')}</span></div>${pill[r.stato](r)}</div>`).join('');
            return `
                <div class="ins-ultimo-testa"><b>Ultimo invio</b><span>${oggi ? 'oggi ' : ''}${quando} · ${numeroDi(totale, 'carta', 'carte')}</span></div>
                <div class="ins-ultimo-pista"><div style="width:${totale ? (fatte / totale * 100).toFixed(0) : 0}%"></div></div>
                <div class="ins-ultimo-sotto"><span>${fatte} fatt${fatte === 1 ? 'a' : 'e'}${cerca ? ` · ${cerca} in cerca` : ''}${corr ? ` · <b class="ins-ko">${corr} da correggere</b>` : ''}</span><button type="button" class="ins-solo-tel" onclick="insMostraUltimo(this)">Mostra ▾</button></div>
                <div class="ins-ultimo-lista">${righe}${altre ? `<div class="ins-ultimo-riga"><div><span>… e ${altre === 1 ? 'un’altra carta' : `altre ${altre} carte`} di questo invio</span></div></div>` : ''}</div>`;
        }

        function stepEntryQty(btn, delta) {
            const input = btn.parentElement.querySelector('.qty-input');
            let val = parseInt(input.value) || 1;
            val = Math.max(1, val + delta);
            input.value = val;
            handleEntryInput(input);
        }

        // Le carte BOO (Trick or Trade) esistono solo in inglese: scrivendo un codice BOO la lingua passa a EN
        // ("mismagius boo 059", "BOO24PAL054"; non "Pumpkaboo" né "Booster"). Se la lingua l'hai scelta tu, resta la tua.
        function _insLinguaPerBoo(row, element) {
            const sel = row.querySelector('td:nth-child(2) select');
            const input = row.querySelector('td:nth-child(1) input');
            if (!sel || !input) return;
            if (element === sel) { sel.dataset.manuale = '1'; delete sel.dataset.auto; return; }
            if (sel.dataset.manuale) return;
            const boo = String(input.value || '').split(/[\s,]+/).some(t => /^BOO(?:\d{2})?(?:[A-Z]{2,4}-?\d{1,3})?$/i.test(t));
            if (boo && sel.value !== 'EN') { sel.value = 'EN'; sel.dataset.auto = '1'; }
            else if (!boo && sel.dataset.auto) { sel.value = 'IT'; delete sel.dataset.auto; }
        }

        function handleEntryInput(element) {
            const row = element.closest('tr');
            const tbody = document.getElementById('entryTableBody');
            _insLinguaPerBoo(row, element);
            _insSommario(row);
            const righeVere = tbody.querySelectorAll('tr:not(.ins-sugg-riga)');
            if (row === righeVere[righeVere.length - 1] && row.querySelector('td:nth-child(1) input').value.trim()) {
                addNewEntryRow();
            }
            saveEntryDraft();
            // suggerimenti dal catalogo (ui/selettore-carte.ui.js)
            if (typeof selAlScrivere === 'function') {
                if (element.matches('.ins-td-nome input')) selAlScrivere(element);
                else if (element.matches('td:nth-child(2) select')) selAlCambioLingua(row);
            }
        }

        function handleEntryCodiceKeydown(e, input) {
            // frecce e Invio sulle carte suggerite dal catalogo (ui/selettore-carte.ui.js)
            if (typeof selTastoNelCampo === 'function' && selTastoNelCampo(e, input)) return;
            if (e.key !== 'Enter' || e.ctrlKey || e.metaKey) return;   // Ctrl+Invio salva: vedi in fondo al file
            e.preventDefault();
            const tr = input.closest('tr');
            let nextRow = tr.nextElementSibling;
            if (nextRow && nextRow.classList.contains('ins-sugg-riga')) nextRow = nextRow.nextElementSibling;
            if (nextRow) {
                const nextInput = nextRow.querySelector('input[type="text"]');
                if (nextInput) nextInput.focus();
            }
        }

        function removeEntryRow(btn) {
            const tbody = document.getElementById('entryTableBody');
            const tr = btn.closest('tr');
            if (tr.nextElementSibling && tr.nextElementSibling.classList.contains('ins-sugg-riga')) tr.nextElementSibling.remove();
            if (tbody.querySelectorAll('tr:not(.ins-sugg-riga)').length > 1) {
                tr.remove();
            } else {
                const inputs = tbody.querySelectorAll('input[type="text"]');
                inputs.forEach(i => i.value = '');
                if (tr.dataset.blocco) {
                    delete tr.dataset.blocco;
                    tr.classList.remove('ins-bloccata', 'ins-bloccata-sola');
                    tr.querySelector('.ins-blocco')?.remove();
                }
                tr._selEsito = null;
                _insSommario(tr);
            }
            saveEntryDraft();
            if (typeof selRiepilogo === 'function') selRiepilogo();
        }

        const INTEGRITA_PACKAGING_OPZIONI = [
            { value: 'sigillato_integro', label: 'Sigillato integro' },
            { value: 'sigillo_danneggiato', label: 'Sigillo danneggiato' },
            { value: 'confezione_danneggiata', label: 'Confezione danneggiata' },
            { value: 'aperto_non_sealed', label: 'Aperto (non sealed)' },
        ];

        function initEntryTableSealed() {
            const tbody = document.getElementById('entryTableBodySealed');
            if (!tbody) return;
            tbody.innerHTML = '';
            addNewEntryRowSealed();
            addNewEntryRowSealed();
        }

        function addNewEntryRowSealed(data = null) {
            const tbody = document.getElementById('entryTableBodySealed');
            if (!tbody) return;
            const tr = document.createElement('tr');

            const nameVal = data ? (data.name || '') : '';
            const langVal = data ? (data.lang || 'IT') : 'IT';
            const integritaVal = data ? (data.integrita || 'sigillato_integro') : 'sigillato_integro';
            const qtyVal = data ? (data.qty || 1) : 1;
            const prezzoVal = data ? (data.prezzo || '') : '';
            const notesVal = data ? (data.notes || '') : '';

            const opzioniIntegrita = INTEGRITA_PACKAGING_OPZIONI.map(o =>
                `<option value="${o.value}" ${integritaVal === o.value ? 'selected' : ''}>${o.label}</option>`
            ).join('');

            tr.innerHTML = `
                <td data-label="Nome"><input type="text" aria-label="Nome del prodotto" placeholder="Cerca il prodotto (italiano o inglese, anche ETB, box, busta)" title="Scrivi il nome del prodotto in italiano o in inglese — es. ETB Evoluzioni Prismatiche, box Scintille Folgoranti — e scegli dal catalogo. Se non c'è, salvalo così: lo cerca l'estensione per nome." value="${escapeHtml(nameVal)}" oninput="handleEntryInputSealed(this)" onfocus="ssEntraCampo(this)" onkeydown="if (typeof selTastoNelCampo === 'function') selTastoNelCampo(event, this)" autocomplete="off"></td>
                <td data-label="Lingua">
                    <select aria-label="Lingua" onchange="handleEntryInputSealed(this)">
                        ${_INS_LINGUE.map(l => `<option value="${l}" ${langVal === l ? 'selected' : ''}>${l}</option>`).join('')}
                    </select>
                </td>
                <td data-label="Integrità">
                    <select aria-label="Integrità" onchange="handleEntryInputSealed(this)">${opzioniIntegrita}</select>
                </td>
                <td data-label="Quantità">
                    <div class="qty-control">
                        <button type="button" class="qty-btn" onclick="stepEntryQtySealed(this, -1)" aria-label="Un pezzo in meno">-</button>
                        <input type="number" value="${qtyVal}" min="1" class="qty-input" aria-label="Quantità" oninput="handleEntryInputSealed(this)">
                        <button type="button" class="qty-btn" onclick="stepEntryQtySealed(this, 1)" aria-label="Un pezzo in più">+</button>
                    </div>
                </td>
                <td data-label="Prezzo"><input type="number" step="0.01" min="0" aria-label="Prezzo obiettivo in euro" placeholder="€ obiettivo" value="${escapeHtml(String(prezzoVal))}" oninput="handleEntryInputSealed(this)"></td>
                <td data-label="Note"><input type="text" aria-label="Note" maxlength="5000" placeholder="Note" value="${escapeHtml(notesVal)}" oninput="handleEntryInputSealed(this)"></td>
                <td style="text-align: center;">
                    <button type="button" class="btn-danger" onclick="removeEntryRowSealed(this)" aria-label="Togli riga"><i class="fa-solid fa-trash"></i></button>
                </td>
            `;

            tbody.appendChild(tr);
        }

        function stepEntryQtySealed(btn, delta) {
            const input = btn.parentElement.querySelector('.qty-input');
            let val = parseInt(input.value) || 1;
            val = Math.max(1, val + delta);
            input.value = val;
            handleEntryInputSealed(input);
        }

        function handleEntryInputSealed(element) {
            const row = element.closest('tr');
            const tbody = document.getElementById('entryTableBodySealed');
            // l'ultima riga vera (sotto può esserci il pannello del catalogo, ui/selettore-sealed.ui.js)
            const righe = tbody.querySelectorAll('tr:not(.ins-sugg-riga)');
            if (row === righe[righe.length - 1]) {
                addNewEntryRowSealed();
            }
            if (element.matches('td:nth-child(1) > input') && !row.dataset.ssBlocco && typeof ssAlScrivere === 'function') ssAlScrivere(element);
            insAggiornaBottone();
        }

        function removeEntryRowSealed(btn) {
            const tbody = document.getElementById('entryTableBodySealed');
            const tr = btn.closest('tr');
            if (typeof ssTogliRiga === 'function') ssTogliRiga(tr);
            if (tbody.querySelectorAll('tr:not(.ins-sugg-riga)').length > 1) {
                tr.remove();
            } else {
                const inputs = tbody.querySelectorAll('input[type="text"]');
                inputs.forEach(i => i.value = '');
            }
            insAggiornaBottone();
        }

        async function salvaSealedInCoda() {
            const userId = await authGetUserId();
            if (!userId) {
                await assicuraLoginSupabase();
                return;
            }

            const wish = _destinazioneInserimento === 'wishlist';
            const righeDb = [];
            document.querySelectorAll('#entryTableBodySealed tr:not(.ins-sugg-riga)').forEach(tr => {
                // prodotto scelto dal catalogo (ui/selettore-sealed.ui.js): va in coda col suo link
                const scelto = typeof ssBloccoRiga === 'function' ? ssBloccoRiga(tr) : null;
                const nome = scelto ? scelto.nome : tr.querySelector('td:nth-child(1) input')?.value.trim();
                if (!nome) return;
                const prezzo = parseFloat(tr.querySelector('td:nth-child(5) input')?.value);
                righeDb.push({
                    owner_id: userId,
                    nome,
                    ...(scelto && scelto.url ? { url_diretto: scelto.url } : {}),
                    lingua: tr.querySelector('td:nth-child(2) select')?.value || 'IT',
                    integrita_packaging: tr.querySelector('td:nth-child(3) select')?.value || 'sigillato_integro',
                    qty: Math.max(1, parseInt(tr.querySelector('.qty-input')?.value, 10) || 1),
                    nota: (tr.querySelector('td:nth-child(6) input')?.value || '').trim() || null,
                    destinazione: wish ? 'wishlist' : 'collezione',
                    tipo: 'sealed',
                    ...(wish && !isNaN(prezzo) ? { prezzo_obiettivo: prezzo } : {}),
                });
            });

            if (righeDb.length === 0) {
                mostraAvviso('Non ci sono prodotti sealed da salvare — scrivi almeno un nome.');
                return;
            }

            const btn = document.getElementById('btnSalvaCarte');
            const originalHtml = btn.innerHTML;
            btn.disabled = true;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Invio in corso...';

            // nome scritto proprio come nel catalogo (un solo prodotto) → parte col link anche senza sceglierlo
            let collegati = 0;
            const daCollegare = righeDb.filter(r => !r.url_diretto);
            if (daCollegare.length && typeof ssCollegaPerNome === 'function') {
                const trovati = await ssCollegaPerNome(daCollegare.map(r => r.nome));
                daCollegare.forEach(r => {
                    const p = trovati.get(r.nome);
                    if (p && p.url) { r.url_diretto = p.url; r.nome = p.nome || r.nome; collegati++; }
                });
            }

            const { error } = await queueInsertRighe(righeDb);

            btn.disabled = false;
            btn.innerHTML = originalHtml;

            if (error) {
                mostraAvviso('❌ Errore nell\'invio dei prodotti sealed: ' + error.message);
                return;
            }

            initEntryTableSealed();
            insAggiornaPagina();
            const conLink = righeDb.filter(r => r.url_diretto).length;
            const senzaLink = righeDb.length - conLink;
            // avviso breve (30/11/2026): quelli col nome scritto, se l'estensione non li trova, finiscono
            // tra le carte da correggere come sempre
            const dettaglio = senzaLink === 0
                ? 'tutti dal catalogo'
                : `${conLink ? `${conLink} dal catalogo${collegati ? ` (${collegati} trovat${collegati === 1 ? 'o' : 'i'} dal nome)` : ''}, ` : ''}${senzaLink} col nome scritto`;
            mostraAvviso(`✅ ${righeDb.length} prodott${righeDb.length === 1 ? 'o sealed inviato' : 'i sealed inviati'} in coda · ${dettaglio}`);
        }

        // Aprendo Inserimento il cursore va già nel campo "Scrivi nome o codice" (30/11/2026): un click in
        // meno a ogni inserimento. Va nel primo campo vuoto, o nell'ultimo se la bozza li ha riempiti tutti.
        function insFocusPrimoCampo() {
            setTimeout(() => {
                if (!document.getElementById('inserimento')?.classList.contains('active')) return;
                if (!document.body.classList.contains('phone-detail-open')) return;
                if (document.querySelector('.avviso-fondo')) return;
                if ([...document.querySelectorAll('.modal-overlay')].some(m => getComputedStyle(m).display !== 'none')) return;
                const corpo = _tipoInserimento === 'sealed' ? 'entryTableBodySealed' : 'entryTableBody';
                const campi = [...document.querySelectorAll(`#${corpo} tr:not(.ins-sugg-riga) td:first-child input[type="text"]`)];
                const campo = campi.find(i => !i.value.trim()) || campi[campi.length - 1];
                if (campo) campo.focus({ preventScroll: true });
            }, 80);
        }

        // Ctrl+Invio (Cmd+Invio su Mac) salva da qualsiasi campo di Inserimento (30/11/2026).
        document.addEventListener('keydown', (e) => {
            if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey) || e.altKey || e.repeat) return;
            if (!document.getElementById('inserimento')?.classList.contains('active')) return;
            if (!document.body.classList.contains('phone-detail-open')) return;
            if (document.querySelector('.avviso-fondo')) return;
            if ([...document.querySelectorAll('.modal-overlay')].some(m => getComputedStyle(m).display !== 'none')) return;
            const btn = document.getElementById('btnSalvaCarte');
            if (!btn || btn.disabled) return;
            e.preventDefault();
            salvaCarteReali();
        });

// Collezione: selezione di più righe.

// Le carte scelte si tengono qui e non nelle caselle: la pagina si ridisegna, e un filtro può nascondere una carta già scelta.
const _righeScelte = new Map();        // id → tabella

function toggleSelezionaTutte(checked) {
            document.querySelectorAll('.riga-checkbox').forEach(cb => { cb.checked = checked; _segnaScelta(cb.dataset.id, cb.dataset.tabella, checked); });
            _aggiornaBarraSelezioneMultipla();
        }

        function _segnaScelta(id, tabella, scelta) {
            if (scelta) _righeScelte.set(String(id), tabella); else _righeScelte.delete(String(id));
        }

        function _righeSelezionate() {
            return [..._righeScelte].map(([id, tabella]) => ({ id, tabella }));
        }

        // Quante delle scelte non si vedono con i filtri di adesso.
        function _scelteNonInVista() {
            if (!_righeScelte.size || typeof _collUltimiDati === 'undefined') return 0;
            const inVista = new Set(_collUltimiDati.map(c => String(c.id)));
            return [..._righeScelte.keys()].filter(id => !inVista.has(id)).length;
        }

        function svuotaSelezioneMultipla() {
            _righeScelte.clear();
            document.querySelectorAll('.riga-checkbox:checked').forEach(cb => { cb.checked = false; });
            document.querySelectorAll('#collCorpo .scelta').forEach(el => el.classList.remove('scelta'));
            _aggiornaBarraSelezioneMultipla();
        }

        function aggiornaSelezioneMultipla(casella) {
            _segnaScelta(casella.dataset.id, casella.dataset.tabella, casella.checked);
            _aggiornaBarraSelezioneMultipla();
        }

        function _aggiornaBarraSelezioneMultipla() {
            if (_righeScelte.size) {        // una carta eliminata o passata di mano non è più da contare
                const cisono = new Set(carteReali.map(c => String(c.id)));
                [..._righeScelte.keys()].forEach(id => { if (!cisono.has(id)) _righeScelte.delete(id); });
            }
            const scelte = _righeScelte.size, nascoste = _scelteNonInVista();
            if (typeof _collInSelezione === 'function') document.body.classList.toggle('coll-selezione', _collInSelezione());
            const tutte = document.getElementById('collSceglieTutte');
            if (tutte) {
                const caselle = [...document.querySelectorAll('#collCorpo .riga-checkbox')], segnate = caselle.filter(cb => cb.checked).length;
                tutte.checked = segnate > 0 && segnate === caselle.length;
                tutte.indeterminate = segnate > 0 && segnate < caselle.length;
            }
            document.getElementById('barraSelezioneMultipla').style.display = scelte > 0 ? 'flex' : 'none';
            document.getElementById('conteggioSelezioneMultipla').textContent =
                `${scelte} cart${scelte === 1 ? 'a selezionata' : 'e selezionate'}${nascoste ? `, ${nascoste} non in vista` : ''}`;
        }

        // Le selezioni lunghe si salvano a blocchi: se una richiesta non riesce, le prime carte sono già fatte.
        function _giaFatte(fatti, cosa) {
            return fatti ? `\n${fatti} cart${fatti === 1 ? 'a era' : 'e erano'} già stat${fatti === 1 ? 'a' : 'e'} ${cosa}${fatti === 1 ? 'a' : 'e'}.` : '';
        }

        async function eliminaSelezionate() {
            const righe = _righeSelezionate();
            if (righe.length === 0) return;
            const nCarte = righe.filter(r => r.tabella === 'carte').length;
            const nascoste = _scelteNonInVista();
            const nelCestino = nCarte > 0 && typeof cestinoAttivo === 'function' && await cestinoAttivo();
            const sicuro = await chiediConferma({
                titolo: `Eliminare ${righe.length} cart${righe.length === 1 ? 'a' : 'e'}?`,
                testo: (nascoste ? `${nascoste === 1 ? 'Una non si vede' : `${nascoste} non si vedono`} con i filtri di adesso.\n` : '')
                    + (nCarte === righe.length ? cestinoTestoConferma(nelCestino)
                        : (nCarte ? cestinoTestoConferma(nelCestino) + '\nLe righe della wishlist invece no.' : 'Questa azione non si può annullare.')),
                conferma: 'Elimina',
                pericolo: true,
            });
            if (!sicuro) return;

            const idsPerTabella = {}, perId = new Map(carteReali.map(c => [String(c.id), c]));      // com'erano, per i movimenti
            righe.forEach(r => { (idsPerTabella[r.tabella] ||= []).push(r.id); });

            for (const [tabella, ids] of Object.entries(idsPerTabella)) {
                const { error, fatti } = await cardsDeleteBatch(tabella, ids);
                if (tabella === 'carte') movimentiSegnaRimozione('carta', ids.slice(0, fatti).map(id => perId.get(id)).filter(Boolean));
                if (error) { mostraAvviso(`❌ Errore nell'eliminazione (${tabella}): ` + error.message + _giaFatte(fatti, 'eliminat')); await caricaCarteReali(); return; }
            }
            svuotaSelezioneMultipla();
            await caricaCarteReali();
            const testo = `${righe.length} cart${righe.length === 1 ? 'a eliminata' : 'e eliminate'}.`;
            if (nCarte) cestinoOffriAnnulla('carte', (idsPerTabella.carte || []).map(id => ({ id })), testo);
            else avvisoBreve(testo, { tipo: 'ok' });
        }

        async function aggiungiSelezionateAlBinder() {
            const righe = _righeSelezionate();
            if (righe.length === 0) return;

            if (!_binderExtraId) {
                mostraAvviso('❌ Il tuo binder personale non è ancora pronto — riprova tra un istante.');
                return;
            }

            const idsEleggibili = righe
                .filter(r => r.tabella === 'carte')
                .map(r => r.id)
                .filter(id => !_idsNelBinder.has(String(id)));

            if (idsEleggibili.length === 0) {
                mostraAvviso('Nessuna carta selezionata da aggiungere: erano già tutte nel Binder, oppure erano righe di Wishlist (non aggiungibili al Binder).');
                return;
            }

            const userId = await authGetUserId();
            if (!userId) return;

            const { error } = await binderCarteInsert(idsEleggibili.map(id => ({ owner_id: userId, binder_id: _binderExtraId, carta_id: id })));
            if (error) { mostraAvviso('❌ Errore nell\'aggiungere le carte al Binder: ' + error.message); return; }

            idsEleggibili.forEach(id => {
                _idsNelBinder.add(String(id));
                _aggiornaBottoniBinderToggle(id);
            });

            svuotaSelezioneMultipla();
        }

        async function mettiSelezionateIn() {
            const righe = _righeSelezionate();
            if (righe.length === 0) return;
            const scelta = await _scegliDestinazioneSelezionate(righe.length);
            if (!scelta) return;
            if (scelta.tipo === 'extra') return aggiungiSelezionateAlBinder();
            if (scelta.tipo === 'scambio') return _mettiSelezionateInScambio();
            if (scelta.tipo === 'nuova') return spostaLocationSelezionate();
            if (scelta.tipo === 'location') return _spostaLocationSelezionateIn(righe, scelta.valore);
            if (scelta.tipo === 'location2') return _impostaLocationSecondariaSelezionate(righe, scelta.valore);
            if (scelta.tipo === 'contenitoreNuovo') {
                const nome = typeof contenitoreNuovo === 'function' ? await contenitoreNuovo() : null;
                if (nome) return _impostaLocationSecondariaSelezionate(righe, nome);
            }
        }

        async function _scegliDestinazioneSelezionate(n) {
            const extra = (_bindersElenco || []).find(b => b.tipo === 'extra');
            const nomeExtra = (extra && extra.nome) || 'Il mio binder';
            const locations = typeof _locationDisponibili === 'function' ? await _locationDisponibili() : [];
            const contenitori = typeof _contenitoriDisponibili === 'function' ? await _contenitoriDisponibili() : [];
            return _avvisoFinestra((box, chiudi) => {
                _avvisoTitolo(box, `Metti ${n} cart${n === 1 ? 'a' : 'e'} in…`, null);
                const lista = document.createElement('div');
                lista.className = 'metti-in-lista';
                const voce = (icona, testo, nota, valore) => {
                    const b = document.createElement('button');
                    b.type = 'button';
                    b.className = 'metti-in-voce';
                    const i = document.createElement('i');
                    i.className = 'fa-solid ' + icona;
                    i.setAttribute('aria-hidden', 'true');
                    const t = document.createElement('span');
                    t.textContent = testo;
                    b.append(i, t);
                    if (nota) { const s = document.createElement('small'); s.textContent = nota; b.appendChild(s); }
                    b.addEventListener('click', () => chiudi(valore));
                    lista.appendChild(b);
                    return b;
                };
                const sezione = (testo) => { const h = document.createElement('div'); h.className = 'metti-in-sezione'; h.textContent = testo; lista.appendChild(h); };
                sezione('Binder');
                const primo = voce('fa-star', nomeExtra, 'restano nella loro location', { tipo: 'extra' });
                voce('fa-right-left', 'Scambio', 'tutte le copie, restano nella loro location', { tipo: 'scambio' });
                sezione('Location (sposta le carte)');
                locations.filter(l => l && l !== '?').forEach(l => voce('fa-warehouse', l, '', { tipo: 'location', valore: l }));
                voce('fa-plus', 'Nuova location…', '', { tipo: 'nuova' });
                // sql/162: contenitore (dove stanno fisicamente), la location non cambia
                sezione('Contenitore (la location non cambia)');
                contenitori.forEach(l => voce('fa-box-archive', l, '', { tipo: 'location2', valore: l }));
                voce('fa-plus', 'Nuovo contenitore…', '', { tipo: 'contenitoreNuovo' });
                voce('fa-eraser', 'Togli il contenitore', '', { tipo: 'location2', valore: '' });
                box.appendChild(lista);
                _avvisoBottoni(box, [{ etichetta: 'Annulla', classe: 'btn-secondary avviso-annulla', fn: () => chiudi(null) }]);
                return { conferma: () => null, annulla: () => null, fuoco: primo };
            });
        }

        async function _mettiSelezionateInScambio() {
            const righe = _righeSelezionate();
            const userId = await authGetUserId();
            if (!userId) return;
            if (!_binderScambioId) { mostraAvviso('❌ Il tuo binder Scambio non è ancora pronto — riprova tra un istante.'); return; }
            const carte = righe
                .filter(r => r.tabella === 'carte')
                .map(r => carteReali.find(c => String(c.id) === String(r.id) && c.tabella === 'carte'))
                .filter(c => c && c.stato === 'collezione');
            const daMettere = carte.filter(c => _quantitaOfferteScambio[String(c.id)] !== (Number(c.qty) || 1));
            if (daMettere.length === 0) {
                mostraAvviso(carte.length ? 'Le carte selezionate erano già tutte in Scambio con tutte le copie.' : 'Nessuna carta da mettere in Scambio: le righe della Wishlist non si possono offrire.');
                return;
            }
            const { error } = await binderCarteImpostaQuantitaScambioBatch(userId, _binderScambioId,
                daMettere.map(c => ({ cartaId: c.id, quantita: Number(c.qty) || 1 })));
            if (error) { mostraAvviso('❌ Errore nel mettere le carte in Scambio: ' + error.message); return; }
            daMettere.forEach(c => {
                _idsInScambio.add(String(c.id));
                _quantitaOfferteScambio[String(c.id)] = Number(c.qty) || 1;
                _aggiornaBottoniScambioToggle(c.id);
            });
            svuotaSelezioneMultipla();
            if (typeof filterTable === 'function') filterTable();
            const copie = copieDi(daMettere);
            const saltate = righe.length - daMettere.length;
            avvisoBreve(`${numeroDi(daMettere.length, 'carta', 'carte')} in Scambio (${numeroDi(copie, 'copia', 'copie')})${saltate ? ` · ${saltate} già dentro o non offribil${saltate === 1 ? 'e' : 'i'}` : ''}.`, { tipo: 'ok' });
        }

        async function spostaLocationSelezionate() {
            const righe = _righeSelezionate();
            if (righe.length === 0) return;
            const nuovo = await chiediTesto({
                titolo: `Sposta ${righe.length} cart${righe.length === 1 ? 'a' : 'e'}`,
                testo: 'In quale Location?',
                opzioni: typeof _locationDisponibili === 'function' ? await _locationDisponibili() : [],
                conferma: 'Avanti',
            });
            if (nuovo === null) return;
            return _spostaLocationSelezionateIn(righe, nuovo.trim());
        }

        async function _spostaLocationSelezionateIn(righe, valore) {
            if (!(await chiediConferma({ titolo: 'Spostare le carte?', testo: `${righe.length} cart${righe.length === 1 ? 'a' : 'e'} in "${valore || '(vuota)'}".`, conferma: 'Sposta' }))) return;

            const primaDi = righe.map(r => {
                const c = carteReali.find(x => String(x.id) === String(r.id) && x.tabella === r.tabella);
                return { tabella: r.tabella, id: r.id, location: c ? (c.location || '') : '' };
            });

            const idsPerTabella = {};
            righe.forEach(r => { (idsPerTabella[r.tabella] ||= []).push(r.id); });

            for (const [tabella, ids] of Object.entries(idsPerTabella)) {
                const { error, fatti } = await cardsUpdateLocationBatch(tabella, ids, valore);
                if (error) { mostraAvviso(`❌ Errore nello spostare la location (${tabella}): ` + error.message + _giaFatte(fatti, 'spostat')); await caricaCarteReali(); return; }
            }
            svuotaSelezioneMultipla();
            await caricaCarteReali();
            avvisoBreve(`${righe.length} cart${righe.length === 1 ? 'a spostata' : 'e spostate'} in "${valore || '(vuota)'}".`, {
                tipo: 'ok', durata: 6000,
                azione: { etichetta: 'Annulla', fn: () => _annullaSpostamentoLocation(primaDi) },
            });
        }

        // sql/162: contenitore delle carte selezionate ('' = lo tolgo). La wishlist non ce l'ha.
        async function _impostaLocationSecondariaSelezionate(righe, valore) {
            const carte = righe
                .filter(r => r.tabella === 'carte')
                .map(r => carteReali.find(c => String(c.id) === String(r.id) && c.tabella === 'carte'))
                .filter(Boolean);
            if (carte.length === 0) { mostraAvviso('Le righe della Wishlist non hanno un contenitore.'); return; }
            const n = carte.length;
            const quante = numeroDi(n, 'carta', 'carte');
            const testo = (valore
                ? `${quante} nel contenitore "${valore}". La location resta quella di ognuna.`
                : `Tolgo il contenitore da ${quante}. La location resta quella di ognuna.`)
                + (righe.length > n ? `\n\n${numeroDi(righe.length - n, 'riga della Wishlist saltata', 'righe della Wishlist saltate')}.` : '');
            if (!(await chiediConferma({ titolo: valore ? 'Mettere nel contenitore?' : 'Togliere il contenitore?', testo, conferma: valore ? 'Metti' : 'Togli' }))) return;

            const primaDi = carte.map(c => ({ id: c.id, valore: c.locationSecondaria || '' }));
            const { error, fatti } = await cardsUpdateLocationSecondariaBatch(carte.map(c => c.id), valore);
            if (error) { mostraAvviso('❌ Errore nel salvare il contenitore: ' + error.message + _giaFatte(fatti, 'aggiornat')); await caricaCarteReali(); return; }
            svuotaSelezioneMultipla();
            await caricaCarteReali();
            avvisoBreve(valore ? `${quante} nel contenitore "${valore}".` : `${quante}: contenitore tolto.`, {
                tipo: 'ok', durata: 6000,
                azione: { etichetta: 'Annulla', fn: () => _annullaLocationSecondaria(primaDi) },
            });
        }

        async function _annullaLocationSecondaria(primaDi) {
            const gruppi = new Map();
            primaDi.forEach(r => { if (!gruppi.has(r.valore)) gruppi.set(r.valore, []); gruppi.get(r.valore).push(r.id); });
            let errore = null;
            for (const [valore, ids] of gruppi) {
                const { error } = await cardsUpdateLocationSecondariaBatch(ids, valore);
                if (error) { errore = error; break; }
            }
            await caricaCarteReali();
            if (errore) mostraAvviso('❌ Annullamento non riuscito: ' + errore.message);
            else avvisoBreve('Contenitore ripristinato.', { tipo: 'ok' });
        }

        async function _annullaSpostamentoLocation(primaDi) {
            const gruppi = new Map();
            primaDi.forEach(r => {
                const k = r.tabella + '|' + r.location;
                if (!gruppi.has(k)) gruppi.set(k, { tabella: r.tabella, location: r.location, ids: [] });
                gruppi.get(k).ids.push(r.id);
            });
            let errore = null;
            for (const g of gruppi.values()) {
                const { error } = await cardsUpdateLocationBatch(g.tabella, g.ids, g.location);
                if (error) { errore = error; break; }
            }
            await caricaCarteReali();
            if (errore) mostraAvviso('❌ Annullamento non riuscito: ' + errore.message);
            else avvisoBreve('Spostamento annullato.', { tipo: 'ok' });
        }

// Lista .txt "Nome — codice", una riga per copia: dalla selezione o da tutto quello che la Collezione mostra.
function _listaTxtRighe(cards) {
    const righe = [];
    cards.forEach(c => {
        const nome = String(c.name || '').trim();
        if (!nome) return;
        const codice = String(c.code || '').trim();
        const riga = codice ? `${nome} — ${codice}` : nome;
        const copie = Math.max(1, parseInt(c.qty, 10) || 1);
        for (let i = 0; i < copie; i++) righe.push(riga);
    });
    return righe;
}

function _scaricaListaTxt(cards) {
    const righe = _listaTxtRighe(cards);
    if (!righe.length) { mostraAvviso('Nessuna carta da mettere nella lista.'); return; }
    const blob = new Blob([righe.join('\r\n') + '\r\n'], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `lista-bindex-${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function esportaListaSelezionate() {
    _scaricaListaTxt(_collOrdina(carteReali.filter(c => _righeScelte.has(String(c.id)))));
}

function esportaListaVisibili() {
    const dati = typeof _collUltimiDati !== 'undefined' && Array.isArray(_collUltimiDati) ? _collUltimiDati : [];
    _scaricaListaTxt(typeof _collOrdina === 'function' ? _collOrdina(dati) : dati);
}

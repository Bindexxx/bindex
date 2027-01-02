// Collezione: modifica ed eliminazione della carta, tendine nella scheda.

// Una carta vecchia può avere un valore fuori elenco: si tiene, in cima.
const _conValore = (elenco, valore) => (valore && !elenco.includes(valore) ? [valore, ...elenco] : elenco);

function apriModificaCarta(id) {
            const card = carteReali.find(c => String(c.id) === String(id));
            if (!card) return;
            _cartaInModifica = card;

            document.getElementById('editNome').value = card.name;
            document.getElementById('editCodice').value = card.code;

            const isWishlist = card.tabella === 'wishlist';
            const voci = (elenco) => elenco.map(v => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('');
            const selLingua = document.getElementById('editLingua');
            selLingua.innerHTML = (isWishlist ? '<option value="">Qualsiasi lingua</option>' : '') + voci(_conValore(LINGUE_CARTE, card.lang));
            selLingua.value = card.lang || '';

            const selCondizione = document.getElementById('editCondizione');
            selCondizione.innerHTML = voci(_conValore(CONDIZIONI_CARTE, card.cond));
            selCondizione.value = card.cond;
            document.getElementById('labelEditCondizione').textContent = isWishlist ? 'Condizione minima accettata' : 'Condizione';
            document.getElementById('editQty').value = card.qty;
            document.getElementById('editPrezzo').value = card.price || '';
            document.getElementById('editNote').value = card.notes;
            document.getElementById('editLink').value = card.link && card.link !== '#' ? card.link : '';

            const inputLocation = document.getElementById('editLocation');
            inputLocation.value = isWishlist ? '' : card.location;
            inputLocation.disabled = isWishlist;
            inputLocation.placeholder = isWishlist ? 'Non applicabile alla wishlist' : '';
            // sql/162: contenitore, solo per le carte della collezione
            document.getElementById('campoEditLocation2').style.display = isWishlist ? 'none' : '';
            document.getElementById('editLocation2').value = isWishlist ? '' : (card.locationSecondaria || '');
            if (!isWishlist) _contenitoriDisponibili().then(nomi => {
                const dl = document.getElementById('datalistEditContenitore');
                if (dl) dl.innerHTML = nomi.map(n => `<option value="${escapeHtml(n)}"></option>`).join('');
            });

            const campoSigillata = document.getElementById('campoEditSigillata');
            campoSigillata.style.display = isWishlist ? 'none' : 'flex';
            document.getElementById('editSigillata').checked = !isWishlist && !!card.sigillataOriginale;

            const campoObiettivo = document.getElementById('campoEditObiettivo');
            campoObiettivo.style.display = isWishlist ? '' : 'none';
            if (isWishlist) {
                document.getElementById('editObiettivo').value = card.prezzoObiettivo != null ? card.prezzoObiettivo : '';
            }

            const datalist = document.getElementById('datalistEditLocation');
            datalist.innerHTML = [...new Set(carteReali.map(c => c.location).filter(Boolean))]
                .map(loc => `<option value="${escapeHtml(loc)}"></option>`).join('');

            document.getElementById('editCardModal').style.display = 'flex';
        }

        function chiudiModificaCarta() {
            document.getElementById('editCardModal').style.display = 'none';
            _cartaInModifica = null;
        }

        async function salvaModificaCarta() {
            const prima = _cartaInModifica;        // mentre salva la finestra si può chiudere, o aprire su un'altra carta
            if (!prima) return;
            const isWishlist = prima.tabella === 'wishlist';

            const aggiornamento = {
                nome: document.getElementById('editNome').value.trim(),
                codice: document.getElementById('editCodice').value.trim(),
                lingua: document.getElementById('editLingua').value,
                condizione: document.getElementById('editCondizione').value,
                qty: Math.max(1, parseInt(document.getElementById('editQty').value, 10) || 1),
                prezzo: document.getElementById('editPrezzo').value !== '' ? parseFloat(document.getElementById('editPrezzo').value) : null,
                note: document.getElementById('editNote').value.trim() || null,
            };
            const linkScritto = document.getElementById('editLink').value.trim();
            const linkPrecedente = prima.link && prima.link !== '#' ? prima.link : '';
            if (linkScritto !== linkPrecedente) {
                let linkPulito = null;
                try {
                    const indirizzo = new URL(linkScritto);
                    if (indirizzo.protocol === 'https:' && /(^|\.)cardmarket\.com$/i.test(indirizzo.hostname)) linkPulito = indirizzo.href;
                } catch (_) {}
                if (linkScritto && !linkPulito) {
                    mostraAvviso('Il link deve essere una pagina di cardmarket.com.');
                    return;
                }
                aggiornamento.url = linkPulito;
                if (!isWishlist && prima.esitoControllo) {
                    aggiornamento.esito_controllo = null;
                    aggiornamento.esito_controllo_il = null;
                }
            }
            if (!isWishlist) {
                aggiornamento.location = document.getElementById('editLocation').value.trim() || null;
                const contenitore = document.getElementById('editLocation2').value.trim();
                aggiornamento.location_secondaria = (contenitore && contenitore !== '?') ? contenitore : null;
                aggiornamento.sigillata_originale = document.getElementById('editSigillata').checked;
                if (prima.esitoControllo
                    && (aggiornamento.lingua !== prima.lang || aggiornamento.condizione !== prima.cond)) {
                    aggiornamento.esito_controllo = null;
                    aggiornamento.esito_controllo_il = null;
                }
            } else {
                const valoreObiettivo = document.getElementById('editObiettivo').value;
                aggiornamento.prezzo_obiettivo = valoreObiettivo !== '' ? parseFloat(valoreObiettivo) : null;
            }

            const btn = document.getElementById('btnSalvaModificaCarta');
            btn.disabled = true;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Salvataggio...';

            const { error } = await cardsUpdateRecord(isWishlist, prima.id, aggiornamento);

            btn.disabled = false;
            btn.innerHTML = '<i class="fa-solid fa-check"></i> Salva Modifiche';

            if (error) {
                mostraAvviso('❌ Errore nel salvare le modifiche: ' + error.message);
                return;
            }

            if (!isWishlist) movimentiSegnaModifica('carta', { ...prima, name: aggiornamento.nome }, { price: aggiornamento.prezzo || 0, qty: aggiornamento.qty });

            if (_cartaInModifica === prima) chiudiModificaCarta();
            await caricaCarteReali();
            _animaPrezzoCarta(prima.id, prima.price, aggiornamento.prezzo);
        }

        // Dalla wishlist alla collezione. La lingua e la condizione della wishlist sono quelle che si cercavano: si chiedono quelle vere.
        async function segnaOttenuta(id) {
            await unoPerVolta('ottenuta ' + id, async () => {
                const card = carteReali.find(c => String(c.id) === String(id));
                if (!card || card.tabella !== 'wishlist') return;

                const userId = await authGetUserId();
                if (!userId) return;

                const vera = await chiediCampi({
                    titolo: 'Carta ottenuta',
                    testo: `Com'è "${card.name}", e dove la metti? Cercavi: ${card.lang || 'qualsiasi lingua'}, almeno ${card.cond}.`,
                    campi: [
                        { nome: 'location', etichetta: 'Location (vuota: "?")', segnaposto: '?', opzioni: await _locationDisponibili() },
                        { nome: 'condizione', etichetta: 'Condizione', tendina: true, opzioni: _conValore(CONDIZIONI_CARTE, card.cond), valore: card.cond },
                        { nome: 'lingua', etichetta: 'Lingua', tendina: true, opzioni: _conValore(LINGUE_CARTE, card.lang), valore: card.lang || 'IT' },
                    ],
                    conferma: 'Sposta in collezione',
                });
                if (!vera) return;

                const { error: errInsert, data: righeInserite } = await cardsInsertNellaCollezione({
                    owner_id: userId,
                    nome: card.name,
                    codice: card.code || null,
                    location: vera.location || '?',
                    qty: card.qty,
                    lingua: vera.lingua,
                    condizione: vera.condizione,
                    url: card.link !== '#' ? card.link : null,
                    immagine: card.immagine,
                    prezzo: card.price || null,
                    note: card.notes || null,
                    stato: 'collezione',
                });
                if (errInsert) {
                    mostraAvviso('❌ Errore nello spostare la carta in collezione: ' + errInsert.message);
                    return;
                }

                const nuovaCarta = righeInserite && righeInserite[0];
                if (nuovaCarta) movimentiSegnaAggiunta('carta', [{ ...card, id: nuovaCarta.id }]);

                const { error: errDelete } = await wishlistDelete(card.id);
                if (errDelete) {
                    mostraAvviso('⚠️ Carta aggiunta alla collezione, ma non rimossa dalla wishlist: ' + errDelete.message + '\n\nRimuovila a mano dalla wishlist per evitare doppioni.');
                } else avvisoBreve(`"${card.name}" è in collezione: ${vera.location || '?'}, ${vera.lingua}, ${vera.condizione}`, { tipo: 'ok' });

                await caricaCarteReali();
            });
        }

        async function eliminaCarta(id) {
            const card = carteReali.find(c => String(c.id) === String(id));
            if (!card) return;
            const isWishlist = card.tabella === 'wishlist';
            const nelCestino = !isWishlist && typeof cestinoAttivo === 'function' && await cestinoAttivo();
            const sicuro = await chiediConferma({
                titolo: isWishlist ? 'Togliere dalla wishlist?' : 'Eliminare la carta?',
                testo: `"${card.name}" esce dalla${isWishlist ? ' wishlist' : ' collezione'}.\n\n` + (isWishlist ? 'Questa azione non si può annullare.' : cestinoTestoConferma(nelCestino)),
                conferma: 'Elimina',
                pericolo: true,
            });
            if (!sicuro) return;

            const { error } = await cardsDeleteById(isWishlist, id);
            if (error) {
                mostraAvviso('❌ Errore nell\'eliminazione: ' + error.message);
                return;
            }

            if (!isWishlist) movimentiSegnaRimozione('carta', [card]);

            await caricaCarteReali();
            if (isWishlist) avvisoBreve(`"${card.name}" tolta dalla wishlist.`, { tipo: 'ok' });
            else cestinoOffriAnnulla('carte', [{ id, nome: card.name }], `"${card.name}" eliminata.`);
        }

        // Gli elenchi delle tendine: i nomi della tabella, letti una volta (chi crea, rinomina o elimina chiama
        // _locationInvalida() o _contenitoriInvalida()), più quelli già sulle carte: una carta può arrivare dalla coda
        // in una location eliminata nel frattempo. Una lettura non riuscita non resta in memoria.
        const _nomiLetti = {};
        async function _nomiDisponibili(quali, leggi, campo) {
            if (!_nomiLetti[quali]) {
                const userId = await authGetUserId();
                if (!userId) return [];
                const { data, error } = await leggi(userId);
                if (error) { mostraAvviso(`❌ Non riesco a leggere ${quali}: ` + motivoErrore(error)); return []; }
                _nomiLetti[quali] = data.map(r => r.nome);
            }
            const tutti = new Map(_nomiLetti[quali].map(n => [n.toLowerCase(), n]));
            carteInCollezione().map(c => c[campo]).forEach(n => { if (n && !tutti.has(n.toLowerCase())) tutti.set(n.toLowerCase(), n); });
            return [...tutti.values()].sort((a, b) => a.localeCompare(b, 'it', { sensitivity: 'base' }));
        }
        const _locationDisponibili = () => _nomiDisponibili('le tue location', locationsList, 'location');
        const _locationInvalida = () => { delete _nomiLetti['le tue location']; };
        // sql/162: dove sta fisicamente la carta, facoltativo; sulla carta è location_secondaria.
        const _contenitoriDisponibili = () => _nomiDisponibili('i tuoi contenitori', contenitoriList, 'locationSecondaria');
        const _contenitoriInvalida = () => { delete _nomiLetti['i tuoi contenitori']; };

        // Chiede il nome di una location o di un contenitore nuovi e li crea. Torna il nome com'è nell'elenco (se c'era già,
        // anche con altre maiuscole, è quello), o null.
        async function locationNuova() {
            const nome = ((await chiediTesto({ titolo: 'Nuova location', testo: 'Il binder, la scatola o il gruppo in cui metti le carte (es. SCATOLA 4):', conferma: 'Crea', maxLength: 60 })) || '').trim();
            if (!nome) return null;
            if (_locRiservata(nome)) { mostraAvviso(`"${nome}" è un nome di sistema: scegline un altro.`); return null; }
            return locationCrea(nome);
        }
        async function locationCrea(nome) {
            const uguale = (await _locationDisponibili()).find(n => n.toLowerCase() === nome.toLowerCase());
            if (uguale) return uguale;
            const userId = await authGetUserId();
            if (!userId) return null;
            const { error } = await locationInsert(userId, nome);
            if (error && error.code !== '23505') { mostraAvviso('❌ Location non creata: ' + motivoErrore(error)); return null; }      // 23505 = l'hai già creata da un altro dispositivo
            _locationInvalida();
            return nome;
        }
        async function contenitoreNuovo() {
            const nome = ((await chiediTesto({ titolo: 'Nuovo contenitore', testo: 'Dove stanno fisicamente le carte (es. Toploader, Binder Scambi):', conferma: 'Crea', maxLength: 60 })) || '').trim();
            if (!nome) return null;
            if (nome === '?') { mostraAvviso('"?" non va bene come nome di un contenitore.'); return null; }
            const uguale = (await _contenitoriDisponibili()).find(n => n.toLowerCase() === nome.toLowerCase());
            if (uguale) return uguale;
            const userId = await authGetUserId();
            if (!userId) return null;
            const { error } = await contenitoreInsert(userId, nome);
            if (error && error.code !== '23505') { mostraAvviso('❌ Contenitore non creato: ' + motivoErrore(error)); return null; }
            _contenitoriInvalida();
            return nome;
        }

        // Dove va la tendina: al posto del valore, qualunque punto del campo si sia cliccato.
        // Si chiede subito: dopo un await event.currentTarget è vuoto.
        function _valoreDelCampo(event) {
            const campo = event.currentTarget;
            return campo.querySelector('b, select') || campo;
        }

        // Contenitore dalla scheda della carta ('' = nessuno)
        async function modificaContenitoreInline(event, id, valoreAttuale) {
            const dove = _valoreDelCampo(event);
            const opzioni = ['', ...(await _contenitoriDisponibili())];
            _apriSelectInline(dove, id, 'carte', 'location_secondaria', valoreAttuale || '', opzioni, 'Nessuno');
        }

        async function modificaLocationInline(event, id, tabella, valoreAttuale) {
            const dove = _valoreDelCampo(event);
            _apriSelectInline(dove, id, tabella, 'location', valoreAttuale, await _locationDisponibili());
        }

        function modificaLinguaInline(event, id, tabella, valoreAttuale) {
            const dove = _valoreDelCampo(event);
            _apriSelectInline(dove, id, tabella, 'lingua', valoreAttuale, tabella === 'wishlist' ? ['', ...LINGUE_CARTE] : LINGUE_CARTE);
        }

        function modificaCondizioneInline(event, id, tabella, valoreAttuale) {
            const dove = _valoreDelCampo(event);
            _apriSelectInline(dove, id, tabella, 'condizione', valoreAttuale, CONDIZIONI_CARTE);
        }

        const _ETICHETTE_CAMPI_INLINE = { location: 'Location', location_secondaria: 'Contenitore', lingua: 'Lingua', condizione: 'Condizione' };

        // Scrive un campo scelto da una tendina della scheda; true se è andata.
        async function _salvaSelectInline(tabella, id, campo, valore) {
            const { error } = await cardsUpdateCampo(tabella, id, campo, valore);
            if (error) { mostraAvviso(`❌ Errore nel salvare: ` + error.message); return false; }
            const carta = carteReali.find(c => String(c.id) === String(id));
            if (tabella === 'carte' && (campo === 'lingua' || campo === 'condizione') && carta && carta.esitoControllo) {
                const { error: errEsito } = await cardsAzzeraEsitoControllo(id);
                if (errEsito) console.error('[esito controllo] azzeramento:', errEsito.message);
            }
            await caricaCarteReali();
            return true;
        }

        function _apriSelectInline(elemento, id, tabella, campo, valoreAttuale, opzioni, etichettaVuota = 'Qualsiasi') {
            const select = document.createElement('select');
            select.setAttribute('aria-label', _ETICHETTE_CAMPI_INLINE[campo] || campo);
            select.style.cssText = 'font-size:0.75rem; padding:0.25rem; border-radius:6px; border:1px solid var(--primary); font-weight:700;';
            _conValore(opzioni, valoreAttuale).forEach(opt => {
                const o = document.createElement('option');
                o.value = opt;
                o.textContent = opt === '' ? etichettaVuota : opt;
                if (opt === valoreAttuale) o.selected = true;
                select.appendChild(o);
            });
            // Lasciata così, o se il valore nuovo non si salva, torna quello di prima.
            let daScegliere = true;
            const rimetti = () => { daScegliere = false; if (select.isConnected) select.replaceWith(elemento); };
            select.onclick = (e) => e.stopPropagation();
            select.onblur = () => { if (daScegliere) rimetti(); };
            select.onchange = async () => {
                const nuovo = select.value;
                if (nuovo === valoreAttuale) { rimetti(); return; }
                daScegliere = false;
                // Si salva subito, senza "Salvare la modifica?": hai già scelto il valore (30/11/2026).
                // L'avviso ha "Annulla" per rimettere quello di prima.
                if (!(await _salvaSelectInline(tabella, id, campo, nuovo))) { rimetti(); return; }
                const nome = _ETICHETTE_CAMPI_INLINE[campo] || campo;
                avvisoBreve(`${nome}: ${nuovo || etichettaVuota}`, { tipo: 'ok', azione: { etichetta: 'Annulla', fn: async () => {
                    if (await _salvaSelectInline(tabella, id, campo, valoreAttuale ?? '')) avvisoBreve(`${nome}: di nuovo ${valoreAttuale || etichettaVuota}`, { tipo: 'info' });
                } } });
            };
            elemento.replaceWith(select);
            select.focus();
            // aperta subito: un clic in meno, e con le frecce si sceglie invece di salvare la prima voce
            try { select.showPicker(); } catch (_) {   }
        }

        async function modificaCampoInline(id, tabella, campo, valoreAttuale, etichetta, tipo) {
            const nuovo = await chiediTesto({
                titolo: etichetta,
                testo: 'Nuovo valore:',
                valore: tipo === 'numero' ? String(valoreAttuale ?? '').replace('.', ',') : valoreAttuale ?? '',
                numerico: tipo === 'intero' || tipo === 'numero',
                conferma: 'Salva',
            });
            if (nuovo === null) return;
            let valore = nuovo.trim();

            if (tipo === 'intero') {
                valore = parseInt(valore, 10);
                if (isNaN(valore) || valore < 1) { mostraAvviso('⚠️ Inserisci un numero intero maggiore di zero.'); return; }
            } else if (tipo === 'numero') {
                valore = euroDaTesto(valore);
                if (valore === null) { mostraAvviso('⚠️ Inserisci un prezzo valido (es. 12,50).'); return; }
            } else if (tipo === 'facoltativo') {
                if (valore === '') valore = null;
            } else if (valore === '') {
                mostraAvviso(`⚠️ "${etichetta}" non può essere vuoto.`); return;
            }

            const _normalizza = (v) => (v === null || v === undefined) ? '' : String(v);
            if (_normalizza(valore) === _normalizza(valoreAttuale)) return;
            // Si salva subito, senza "Salvare la modifica?" (30/11/2026); "Annulla" nell'avviso
            // rimette il valore di prima (con il suo movimento al contrario per prezzo e quantità).
            if (!(await _salvaCampoInline(id, tabella, campo, valore, valoreAttuale, etichetta))) return;
            const mostra = (v) => (v === null || v === undefined || v === '') ? '(vuoto)' : (campo === 'prezzo' ? formattaEuro(v) : String(v));
            avvisoBreve(`${etichetta}: ${mostra(valore)}`, { tipo: 'ok', azione: { etichetta: 'Annulla', fn: async () => {
                if (await _salvaCampoInline(id, tabella, campo, valoreAttuale ?? null, valore, etichetta)) avvisoBreve(`${etichetta}: di nuovo ${mostra(valoreAttuale)}`, { tipo: 'info' });
            } } });
        }

        // Scrive un campo a testo/numero della scheda (con il movimento per prezzo e quantità); true se è andata.
        async function _salvaCampoInline(id, tabella, campo, valore, valoreAttuale, etichetta) {
            const prima = { ...carteReali.find(c => String(c.id) === String(id)) };
            const { error } = await cardsUpdateCampo(tabella, id, campo, valore);
            if (error) { mostraAvviso(`❌ Errore nel salvare "${etichetta}": ` + error.message); return false; }

            if (tabella === 'carte' && prima.id) {
                movimentiSegnaModifica('carta', prima, { price: campo === 'prezzo' ? Number(valore) || 0 : prima.price, qty: campo === 'qty' ? Number(valore) : prima.qty });
            }

            await caricaCarteReali();
            if (campo === 'prezzo') _animaPrezzoCarta(id, valoreAttuale, valore);
            return true;
        }

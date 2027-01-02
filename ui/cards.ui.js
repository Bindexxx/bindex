// Carte di Collezione e Wishlist: caricamento, copia nel browser, aggiornamenti in tempo reale.

        function _rigaCarteDaDb(r, idsEsclusiValore) {
            return {
                id: r.id,
                tabella: 'carte',
                stato: 'collezione',
                esclusoValore: idsEsclusiValore.has(String(r.id)),
                tipo: r.tipo || null,
                name: r.nome || '',
                code: r.codice || '',
                location: r.location || '',
                locationSecondaria: r.location_secondaria || '',   // sql/158: solo etichetta
                qty: r.qty || 1,
                lang: r.lingua || 'IT',
                cond: r.condizione || 'NM',
                reverseHolo: !!r.reverse_holo || /[?&]isReverseHolo=Y(&|$)/i.test(r.url || ''),
                firstEd: !!r.first_ed || /[?&]isFirstEd=Y(&|$)/i.test(r.url || ''),
                variante: r.variante || null,
                sigillataOriginale: !!r.sigillata_originale,
                // sql/148: carte sigillate — minimo di Cardmarket e se il prezzo viene da un'offerta sigillata
                prezzoMinimoCm: r.prezzo_minimo_cm != null ? Number(r.prezzo_minimo_cm) : null,
                prezzoDaSigillata: typeof r.prezzo_da_sigillata === 'boolean' ? r.prezzo_da_sigillata : null,
                price: r.prezzo != null ? Number(r.prezzo) : 0,
                variation: _mappaVariazione(r),
                variazioneNumerica: (r.prezzo_precedente != null && r.prezzo != null) ? (Number(r.prezzo) - Number(r.prezzo_precedente)) : null,
                link: r.url || '#',
                notes: r.note || '',
                immagine: r.immagine || null,
                createdAt: r.created_at || null,
                ultimoControllo: r.ultimo_controllo || null,
                esitoControllo: r.esito_controllo || null,
                esitoControlloIl: r.esito_controllo_il || null,
            };
        }

        // Carte con la spunta "Sigillata": da dove viene il prezzo (sql/148, estensione 5.76)
        function _titoloSigillata(card) {
            const base = 'Ancora sigillata nella bustina originale';
            if (card.prezzoDaSigillata === true) {
                return base + ' — prezzo della prima offerta sigillata su Cardmarket'
                    + (card.prezzoMinimoCm != null ? '; minimo Cardmarket ' + formattaEuro(card.prezzoMinimoCm) : '');
            }
            if (card.prezzoDaSigillata === false) return base + ' — nessuna offerta sigillata su Cardmarket, prezzo normale';
            return base;
        }

        function _rigaWishlistDaDb(r) {
            return {
                id: r.id,
                tabella: 'wishlist',
                stato: 'wishlist',
                name: r.nome || '',
                code: r.codice || '',
                location: r.location || '',
                qty: r.qty || 1,
                lang: r.lingua || '',
                cond: r.condizione || 'NM',
                price: r.prezzo != null ? Number(r.prezzo) : 0,
                variation: _mappaVariazione(r),
                link: r.url || '#',
                notes: r.note || '',
                immagine: r.immagine || null,
                prezzoObiettivo: r.prezzo_obiettivo != null ? Number(r.prezzo_obiettivo) : null,
                variazioneNumerica: (r.prezzo_precedente != null && r.prezzo != null) ? (Number(r.prezzo) - Number(r.prezzo_precedente)) : null,
            };
        }

        const _CACHE_CARTE_PREFISSO = 'bindex_cache_carte_v1:';
        const _CACHE_CARTE_MAX_ETA_MS = 14 * 24 * 60 * 60 * 1000;
        let _carteCacheProvata = false;
        let _carteDaCache = false;
        let _carteCacheSalvataIl = null;
        let _carteUltimoErrore = null;
        let _cacheCarteTimer = null;

        function _storageCacheCarte() {
            try { return (typeof _authStoragePreferito === 'function') ? _authStoragePreferito() : window.localStorage; } catch (_) { return null; }
        }

        function _idrataCarteDaCache(userId) {
            const st = _storageCacheCarte();
            if (!st) return false;
            let dati = null;
            try { dati = JSON.parse(st.getItem(_CACHE_CARTE_PREFISSO + userId) || 'null'); } catch (_) { return false; }
            if (!dati || dati.userId !== userId || !Array.isArray(dati.carte)) return false;
            if (!dati.salvato || Date.now() - dati.salvato > _CACHE_CARTE_MAX_ETA_MS) return false;
            carteReali = dati.carte;
            _idsNelBinder = new Set(dati.idsNelBinder || []);
            _idsInScambio = new Set(dati.idsInScambio || []);
            _quantitaOfferteScambio = dati.quantitaOfferteScambio || {};
            _carteDaCache = true;
            _carteCacheSalvataIl = dati.salvato;
            return true;
        }

        const _CACHE_CARTE_MAX_IMMAGINE = 2000;
        const _CACHE_CARTE_MAX_TOTALE = 3 * 1024 * 1024;
        function _salvaCacheCarte(userId) {
            clearTimeout(_cacheCarteTimer);
            _cacheCarteTimer = setTimeout(() => {
                const st = _storageCacheCarte();
                if (!st) return;
                try {
                    const carte = carteReali.map(c => (c.immagine && c.immagine.length > _CACHE_CARTE_MAX_IMMAGINE) ? { ...c, immagine: null } : c);
                    const testo = JSON.stringify({
                        userId, salvato: Date.now(), carte,
                        idsNelBinder: [..._idsNelBinder], idsInScambio: [..._idsInScambio],
                        quantitaOfferteScambio: _quantitaOfferteScambio,
                    });
                    if (testo.length > _CACHE_CARTE_MAX_TOTALE) { st.removeItem(_CACHE_CARTE_PREFISSO + userId); return; }
                    st.setItem(_CACHE_CARTE_PREFISSO + userId, testo);
                    const altro = st === window.localStorage ? window.sessionStorage : window.localStorage;
                    altro.removeItem(_CACHE_CARTE_PREFISSO + userId);
                } catch (_) {   }
            }, 2000);
        }

        function cacheCarteSvuota() {
            clearTimeout(_cacheCarteTimer);
            [window.localStorage, window.sessionStorage].forEach(st => {
                try {
                    Object.keys(st).filter(k => k.startsWith('bindex_cache_carte_')).forEach(k => st.removeItem(k));
                } catch (_) {   }
            });
        }

        const _CARTE_ATTESE_TENTATIVO = [10000, 30000, 60000, 120000];
        let _carteTentativi = 0;
        let _carteTimerTentativo = null;

        function _carteNonCaricate() {
            return !!_carteUltimoErrore && !_carteDaCache && carteReali.length === 0;
        }
        // Ci sono? false: non si sono potute leggere, null: stanno arrivando.
        function carteLette() {
            return carteReali.length ? true : _carteNonCaricate() ? false : _caricamentoCarteInCorso ? null : true;
        }

        function _carteSegnalaErrore() {
            let testo;
            if (_carteDaCache) {
                const quando = _carteCacheSalvataIl ? new Date(_carteCacheSalvataIl) : null;
                testo = 'Nessun collegamento al database: stai vedendo la collezione salvata'
                    + (quando ? ' il ' + quando.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' }) + ' alle ' + quando.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : '') + '.';
            } else if (carteReali.length) {
                testo = 'Aggiornamento della collezione non riuscito: quello che vedi potrebbe non essere aggiornato.';
            } else {
                testo = 'Collezione non caricata: controlla la connessione.';
            }
            if (typeof avvisoFisso === 'function') {
                avvisoFisso('carte', testo, { tipo: 'errore', azione: { etichetta: 'Riprova', fn: () => { _carteTentativi = 0; caricaCarteReali(); } } });
            }
            clearTimeout(_carteTimerTentativo);
            const attesa = _CARTE_ATTESE_TENTATIVO[Math.min(_carteTentativi, _CARTE_ATTESE_TENTATIVO.length - 1)];
            _carteTentativi++;
            _carteTimerTentativo = setTimeout(() => {
                _carteTimerTentativo = null;
                if (document.hidden) { _ricaricaCarteAlRitorno = true; return; }
                caricaCarteReali();
            }, attesa);
            if (_carteNonCaricate() && typeof renderWidgetHome === 'function' && typeof _editModeWidget !== 'undefined' && !_editModeWidget
                && !document.body.classList.contains('phone-detail-open')) {
                renderWidgetHome();
            }
        }

        function _carteErroreRisolto() {
            clearTimeout(_carteTimerTentativo);
            _carteTimerTentativo = null;
            _carteTentativi = 0;
            if (typeof avvisoFissoTogli === 'function') avvisoFissoTogli('carte');
        }

        window.addEventListener('online', () => {
            if (!_carteUltimoErrore) return;
            _carteTentativi = 0;
            caricaCarteReali();
        });

        let _caricamentoCarteInCorso = false;

        async function caricaCarteReali() {
            const userId = await authGetUserId();
            if (!userId) return;

            if (!_carteCacheProvata) {
                _carteCacheProvata = true;
                if (!carteReali.length && _idrataCarteDaCache(userId)) _aggiornaVisteDopoCarte({ daCache: true });
            }

            _caricamentoCarteInCorso = true;
            try {
                await _caricaCarteRealiDalDb(userId);
            } catch (e) {
                console.error('Errore caricamento carte:', e);
                _carteUltimoErrore = (e && e.message) || 'errore sconosciuto';
                _carteSegnalaErrore();
            } finally {
                _caricamentoCarteInCorso = false;
            }
        }

        async function _caricaCarteRealiDalDb(userId) {
            if (!_binderExtraId || !_binderScambioId) {
                const [esitoExtra, esitoScambio] = await Promise.all([
                    _binderExtraId ? null : binderExtraGarantisci(userId, 'Il mio binder'),
                    _binderScambioId ? null : binderScambioGarantisci(userId),
                ]);
                if (esitoExtra) {
                    if (esitoExtra.error) console.error('Errore nel garantire il binder extra:', esitoExtra.error.message);
                    else if (esitoExtra.data) _binderExtraId = esitoExtra.data.id;
                }
                if (esitoScambio) {
                    if (esitoScambio.error) console.error('Errore nel garantire il binder Scambio:', esitoScambio.error.message);
                    else if (esitoScambio.data) _binderScambioId = esitoScambio.data.id;
                }
            }

            const [{ data: dataCarte, error: errCarte }, { data: dataWishlist, error: errWishlist }, { data: dataBinder, error: errBinder }, { data: dataScambio, error: errScambio }, { data: dataTuttiBinder, error: errTuttiBinder }, { data: dataAppartenenze, error: errAppartenenze }] = await Promise.all([
                _selectTuttePagine(cardsQueryCollezione(userId)),
                _selectTuttePagine(wishlistQueryOrdinata(userId)),
                _binderExtraId ? _selectTuttePagine(binderCarteQuery(userId, _binderExtraId)) : Promise.resolve({ data: [], error: null }),
                _binderScambioId ? _selectTuttePagine(binderCarteQueryConQuantita(userId, _binderScambioId)) : Promise.resolve({ data: [], error: null }),
                bindersQueryTutti(userId),
                _selectTuttePagine(binderCarteQueryTutteAppartenenze(userId)),
            ]);

            if (errCarte || errWishlist) {
                console.error('Errore caricamento carte:', (errCarte || errWishlist).message);
                _carteUltimoErrore = (errCarte || errWishlist).message || 'errore sconosciuto';
                _carteSegnalaErrore();
                return;
            }

            // Di quello che non si è letto resta quello di prima.
            if (errBinder) console.error('Errore caricamento binder_carte:', errBinder.message);
            else {
                _idsNelBinder = new Set((dataBinder || []).map(r => String(r.carta_id)));
            }

            if (errScambio) console.error('Errore caricamento binder Scambio:', errScambio.message);
            else {
                _idsInScambio = new Set((dataScambio || []).map(r => String(r.carta_id)));
                _quantitaOfferteScambio = {};
                (dataScambio || []).forEach(r => { _quantitaOfferteScambio[String(r.carta_id)] = r.quantita_offerta; });
            }

            const errEsclusi = errTuttiBinder || errAppartenenze;
            if (errEsclusi) console.error('Errore caricamento binder esclusi dal valore:', errEsclusi.message);
            const _idsEsclusiValore = errEsclusi ? new Set(carteReali.filter(c => c.esclusoValore).map(c => String(c.id)))
                : calcolaIdsEsclusiValore((dataCarte || []).map(r => ({ id: r.id, location: r.location })), dataTuttiBinder, dataAppartenenze);

            const righeCarte = (dataCarte || []).map(r => _rigaCarteDaDb(r, _idsEsclusiValore));
            const righeWishlist = (dataWishlist || []).map(_rigaWishlistDaDb);

            carteReali = [...righeCarte, ...righeWishlist];
            _carteDaCache = false;
            _carteUltimoErrore = null;
            _carteErroreRisolto();

            if (typeof raritaAggiorna === 'function') raritaAggiorna();
            _aggiornaVisteDopoCarte({});
            _salvaCacheCarte(userId);
        }

        function _aggiornaVisteDopoCarte({ daCache = false, leggero = false } = {}) {
            _popolaFiltriCollezione();
            filterTable();
            _aggiornaElencoPrezziScaduti();
            _doppioniAggiorna();
            prezziAggiorna();
            _locDisegna();
            if (typeof renderWidgetHome === 'function' && typeof _editModeWidget !== 'undefined' && !_editModeWidget
                && !document.body.classList.contains('phone-detail-open')) {
                renderWidgetHome({ daSola: daCache || leggero });
            }
        }

        let _eventiRealtimeCarte = [];
        let _ricaricaCarteAlRitorno = false;

        function _pianificaRicaricaCarte(evento) {
            if (document.hidden) {
                _ricaricaCarteAlRitorno = true;
                _eventiRealtimeCarte = [];
                if (_debounceRicaricaCarte) { clearTimeout(_debounceRicaricaCarte); _debounceRicaricaCarte = null; }
                return;
            }
            _eventiRealtimeCarte.push(evento || null);
            if (_debounceRicaricaCarte) clearTimeout(_debounceRicaricaCarte);
            _debounceRicaricaCarte = setTimeout(_applicaEventiRealtimeCarte, 600);
        }

        document.addEventListener('visibilitychange', () => {
            if (document.hidden || !_ricaricaCarteAlRitorno) return;
            _ricaricaCarteAlRitorno = false;
            _eventiRealtimeCarte = [];
            caricaCarteReali();
        });

        async function _applicaEventiRealtimeCarte() {
            _debounceRicaricaCarte = null;
            if (_caricamentoCarteInCorso) {
                _debounceRicaricaCarte = setTimeout(_applicaEventiRealtimeCarte, 600);
                return;
            }
            const eventi = _eventiRealtimeCarte;
            _eventiRealtimeCarte = [];
            if (!eventi.length) return;
            if (_carteDaCache || !_applicaEventiInMemoria(eventi)) {
                await caricaCarteReali();
                return;
            }
            if (typeof raritaAggiorna === 'function') raritaAggiorna();
            _aggiornaVisteDopoCarte({ leggero: true });
            const userId = await authGetUserId();
            if (userId) _salvaCacheCarte(userId);
        }

        function _applicaEventiInMemoria(eventi) {
            const sostituzioni = new Map();
            for (const ev of eventi) {
                if (!ev || ev.eventType !== 'UPDATE' || !ev.new || ev.new.id == null) return false;
                if (ev.table !== 'carte' && ev.table !== 'wishlist') return false;
                const r = ev.new;
                if (!('nome' in r) || !('prezzo' in r) || !('location' in r)) return false;
                const i = carteReali.findIndex(c => c.tabella === ev.table && String(c.id) === String(r.id));
                if (i < 0) return false;
                const vecchia = carteReali[i];
                if ((r.nome || '') !== vecchia.name) return false;
                if ((r.location || '') !== vecchia.location) return false;
                if (ev.table === 'carte') {
                    if (r.stato !== 'collezione') return false;
                    const esclusa = vecchia.esclusoValore ? new Set([String(r.id)]) : new Set();
                    sostituzioni.set(i, _rigaCarteDaDb(r, esclusa));
                } else {
                    sostituzioni.set(i, _rigaWishlistDaDb(r));
                }
            }
            sostituzioni.forEach((riga, i) => { carteReali[i] = riga; });
            return true;
        }

        async function _avviaRealtimeCarte() {
            const userId = await authGetUserId();
            if (!userId) return;

            cardsRealtimeSubscribe(userId, _pianificaRicaricaCarte);
        }

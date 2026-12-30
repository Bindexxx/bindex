// Impostazioni dell'account: preferenze, esportazione dati, cambio password.

async function caricaPreferenzeUtente() {
            const userId = await authGetUserId();
            if (!userId) return null;

            const { data, error } = await userSettingsGet(userId);
            if (error) { console.error('Errore caricamento preferenze:', error.message); return null; }

            if (data) {
                document.getElementById('notificheEmailInput').value = data.email_notifiche || '';
                document.getElementById('notificaChangelogCheck').checked = !!data.notifica_changelog;
                document.getElementById('notificaPrezziCheck').checked = !!data.notifica_prezzi;
                document.getElementById('notificaPrezziSoglia').value = data.soglia_prezzi ?? 5;
                document.getElementById('notificaWishlistCheck').checked = !!data.notifica_wishlist;
                document.getElementById('nascondiScambioCheck').checked = !!data.nascondi_scambio_da_match;
                document.getElementById('nascondiWishlistCheck').checked = !!data.nascondi_wishlist_da_match;
            }
            const sel = document.getElementById('impPaginaPartenza');
            if (sel) sel.value = (data && _PAGINE_PARTENZA[data.tab_predefinita]) ? data.tab_predefinita : 'home';
            return data;
        }

        // ───────── Pagina di partenza (sql/169, 30/11/2026) ─────────
        // Dopo l'accesso il sito entra nella pagina scelta in Impostazioni › Home (o resta sulla home).
        const _PAGINE_PARTENZA = {
            home: 'Home', visualizzazione: 'Collezione', inserimento: 'Inserimento', prezzi: 'Controllo prezzi',
            binder: 'Binders', sealed: 'Sealed', richieste: 'Scambi', dafare: 'Centro operativo',
        };
        let _paginaPartenzaFatta = false;

        // Una volta per apertura del sito; non se un link chiede già una pagina (?apri=…) o se
        // nel frattempo hai aperto qualcosa tu.
        function apriPaginaPartenza(pref) {
            if (_paginaPartenzaFatta) return;
            _paginaPartenzaFatta = true;
            const pagina = pref && pref.tab_predefinita;
            if (!pagina || pagina === 'home' || !_PAGINE_PARTENZA[pagina]) return;
            try { if (new URLSearchParams(window.location.search).get('apri')) return; } catch (_) {   }
            if (document.body.classList.contains('phone-detail-open')) return;
            if (typeof apriDettaglioWidget === 'function') apriDettaglioWidget(pagina, null);
        }

        async function impPaginaPartenzaCambia(valore) {
            const pagina = _PAGINE_PARTENZA[valore] ? valore : 'home';
            const userId = await authGetUserId();
            if (!userId) return;
            const { error } = await userSettingsUpsertPaginaPartenza(userId, pagina);
            if (error) { mostraAvviso('❌ Pagina di partenza non salvata: ' + error.message); return; }
            avvisoBreve(`Il sito ora si apre su: ${_PAGINE_PARTENZA[pagina]}`, { tipo: 'ok' });
        }

        async function salvaPreferenzePrivacy() {
            const userId = await authGetUserId();
            if (!userId) return;
            const { error } = await userSettingsUpsertPrivacy(userId, {
                nascondiScambio: document.getElementById('nascondiScambioCheck').checked,
                nascondiWishlist: document.getElementById('nascondiWishlistCheck').checked,
            });
            if (error) { mostraAvviso('❌ Errore nel salvare la preferenza: ' + error.message); return; }
        }

        async function salvaPreferenzeNotifiche() {
            const userId = await authGetUserId();
            if (!userId) return;

            const email = document.getElementById('notificheEmailInput').value.trim();
            const { error } = await userSettingsUpsertNotifiche(userId, {
                email,
                notificaChangelog: document.getElementById('notificaChangelogCheck').checked,
                notificaPrezzi: document.getElementById('notificaPrezziCheck').checked,
                sogliaPrezzi: parseFloat(document.getElementById('notificaPrezziSoglia').value) || 5,
                notificaWishlist: document.getElementById('notificaWishlistCheck').checked,
            });
            if (error) { mostraAvviso('❌ Errore nel salvare le preferenze: ' + error.message); return; }
            mostraAvviso('✅ Preferenze salvate! (le notifiche vere e proprie non sono ancora attive — questa è la lista d\'attesa)');
        }

        async function ripristinaDisposizioneHome() {
            const dove = (typeof _tipoDispositivoHome === 'function' && _tipoDispositivoHome() === 'telefono') ? 'telefoni' : 'PC';
            if (!(await chiediConferma({ titolo: 'Ripristinare la home?', testo: `Le tessere tornano come al primo accesso, su tutti i tuoi ${dove}.`, conferma: 'Ripristina' }))) return;
            const userId = await authGetUserId();
            if (!userId) return;
            prefWidgetLayoutRemove(userId);
            if (typeof _paginaWidgetCorrente !== 'undefined') _paginaWidgetCorrente = 0;
            if (typeof _layoutWidgetUserId !== 'undefined' && _layoutWidgetUserId !== userId) await _caricaLayoutWidget();
            await _ripristinaLayoutWidgetPredefinito();
            if (typeof renderWidgetHome === 'function') await renderWidgetHome();
            mostraAvviso('✅ Home ripristinata.');
        }

        async function esportaDati(formato) {
            const userId = await authGetUserId();
            if (!userId) return;

            const origini = ['carte', 'wishlist', 'sealed', 'wishlist_sealed'];
            const esiti = await Promise.all([
                _selectTuttePagine(cardsQueryTutte(userId)),
                _selectTuttePagine(wishlistQueryTutte(userId)),
                sealedListTutti(userId),
                wishlistSealedListMie(userId),
            ]);
            // Mai un file a metà: se manca una lista non si scarica niente.
            const fallito = esiti.find(e => e.error);
            if (fallito) {
                console.error('esportaDati:', fallito.error.message);
                mostraAvviso('❌ Esportazione non riuscita, riprova tra poco: ' + fallito.error.message);
                return;
            }

            const tutto = esiti.flatMap((e, i) => (e.data || []).map(r => ({ ...r, _origine: origini[i] })));
            tutto.forEach(r => { delete r.immagine; });

            let contenuto, mime, estensione;
            if (formato === 'json') {
                contenuto = JSON.stringify(tutto, null, 2);
                mime = 'application/json';
                estensione = 'json';
            } else {
                const colonne = [...new Set(tutto.flatMap(r => Object.keys(r)))];
                const escapeCsv = (v) => {
                    if (v === null || v === undefined) return '';
                    let testo = String(v);
                    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(testo)) testo = "'" + testo;
                    const s = testo.replace(/"/g, '""');
                    return /[",\n]/.test(s) ? `"${s}"` : s;
                };
                contenuto = [colonne.join(',')].concat(
                    tutto.map(r => colonne.map(c => escapeCsv(r[c])).join(','))
                ).join('\n');
                mime = 'text/csv';
                estensione = 'csv';
            }

            const blob = new Blob([contenuto], { type: mime + ';charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `bindex-export-${new Date().toISOString().slice(0, 10)}.${estensione}`;
            a.click();
            URL.revokeObjectURL(url);
        }

        async function cambiaPassword() {
            const nuova = document.getElementById('nuovaPasswordInput').value;
            if (!nuova || nuova.length < 6) { mostraAvviso('La password deve avere almeno 6 caratteri.'); return; }
            if (!(await chiediConferma({ titolo: 'Cambiare la password?', conferma: 'Cambia password' }))) return;

            const { error } = await authUpdatePassword(nuova);
            if (error) { mostraAvviso('❌ Errore nel cambiare la password: ' + error.message); return; }
            document.getElementById('nuovaPasswordInput').value = '';
            mostraAvviso('✅ Password cambiata con successo!');
        }

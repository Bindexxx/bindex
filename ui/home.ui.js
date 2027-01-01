// Dati per i widget della home: prezzi da aggiornare, carte da correggere, dispositivi al lavoro, PC di Bill.

// Quando è stato letto l'ultima volta il prezzo di una carta: l'ultimo controllo, anche se il prezzo non è
        // cambiato, oppure l'inserimento per quelle entrate col prezzo e non ancora ricontrollate. 0 = mai.
        // È tutto già in carteReali: niente richieste sullo storico dei prezzi.
        function _prezzoLettoIl(c) {
            return Date.parse(c.ultimoControllo || (c.price > 0 && c.createdAt) || '') || 0;
        }

        const _FORMATO_GIORNO = new Intl.DateTimeFormat('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' });

        // L'elenco dei prezzi da aggiornare: lo stesso per la home, "Da fare" e la pagina Prezzi.
        function _aggiornaElencoPrezziScaduti() {
            const soglia = Date.now() - SOGLIA_GIORNI_PREZZO_SCADUTO * 24 * 60 * 60 * 1000;
            _elencoPrezziScaduti = carteReali
                .filter(c => c.tabella === 'carte' && c.stato === 'collezione' && _prezzoLettoIl(c) < soglia)
                .map(c => ({
                    name: c.name,
                    code: c.code,
                    immagine: c.immagine,
                    ultimoTesto: _prezzoLettoIl(c) ? _FORMATO_GIORNO.format(_prezzoLettoIl(c)) : 'mai controllata',
                }));
            return _elencoPrezziScaduti;
        }

        // Quante carte sono da correggere (null finché non si riesce a leggerlo). Lo porta già l'elenco che ui/queue-correzioni.ui.js legge ogni minuto:
        // si chiede al database solo se manca da più tempo, o se serve fresco (homeRileggi).
        let _contaCodaErroriRecente = null;
        let _contaCodaErroriNumero = null;      // l'ultimo arrivato con l'elenco
        let _contaCodaErroriUltimo = null;      // l'ultimo letto: se una lettura non riesce vale quello
        function _contaCodaErrori() {
            const adesso = Date.now();
            if (_contaCodaErroriRecente && adesso - _contaCodaErroriRecente.quando < 75000) return _contaCodaErroriRecente.promessa;
            const promessa = _contaCodaErroriDalDb();
            _contaCodaErroriRecente = { quando: adesso, promessa };
            return promessa;
        }
        function _contaCodaErroriLetti(quante) {
            _contaCodaErroriRecente = { quando: Date.now(), promessa: Promise.resolve(quante) };
            if (quante !== _contaCodaErroriNumero) homeRileggi('inserimento', 'suggerimento');
            _contaCodaErroriNumero = _contaCodaErroriUltimo = quante;
        }
        function _contaCodaErroriScaduto() {
            if (_contaCodaErroriRecente && Date.now() - _contaCodaErroriRecente.quando >= 3000) _contaCodaErroriRecente = null;
        }

        async function _contaCodaErroriDalDb() {
            const userId = await authGetUserId();
            if (!userId) return 0;
            const { count, error } = await correzioniManualiConta(userId);
            if (error) { console.error('Errore conteggio coda con errori:', error.message); _contaCodaErroriRecente = null; }
            else _contaCodaErroriUltimo = count || 0;
            return _contaCodaErroriUltimo;
        }

        // Quanti dispositivi del gruppo stanno lavorando, null se non si riesce a saperlo. La stessa lettura vale per tutti.
        let _dispositiviRecente = null;
        function _dispositiviAlLavoro() {
            if (_dispositiviRecente && Date.now() - _dispositiviRecente.quando < 20000) return _dispositiviRecente.promessa;
            const promessa = (async () => {
                if (!(await authGetUserId())) return 0;
                const { data, error } = await claimGruppoStato();
                if (error) { console.error('Errore lettura dispositivi attivi:', error.message); return null; }
                return new Set((data || []).map(r => r.dispositivo || r.claimed_by || r.id)).size;
            })().catch(e => { console.error('Errore lettura dispositivi attivi:', e); return null; });
            _dispositiviRecente = { quando: Date.now(), promessa };
            return promessa;
        }

        // Il PC di Bill è spento? Solo se il database lo dice: senza risposta non si scrive niente.
        let _billSpentoRecente = null;
        function _billSpento() {
            if (_billSpentoRecente && Date.now() - _billSpentoRecente.quando < 290000) return _billSpentoRecente.promessa;
            const promessa = (async () => {
                if (!(await authGetUserId())) return false;
                const { data, error } = await pcBillAccesoLeggi();
                if (error) { console.error('Errore lettura PC di Bill:', error.message); return false; }
                return data === false;
            })().catch(e => { console.error('Errore lettura PC di Bill:', e); return false; });
            _billSpentoRecente = { quando: Date.now(), promessa };
            return promessa;
        }
        const TESTO_BILL_SPENTO = 'Bill sta riorganizzando i box, tornerà a breve';

        function _ultimiPrezziAggiornati(limite) {
            return carteReali
                .filter(c => c.tabella === 'carte' && c.stato === 'collezione')
                .map(carta => ({ carta, letto: _prezzoLettoIl(carta) }))
                .filter(x => x.letto)
                .sort((a, b) => b.letto - a.letto)
                .slice(0, limite);
        }

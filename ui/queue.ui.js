// Match con il gruppo: quanti sono nuovi, e gli avvisi nella tendina (anche per il prezzo obiettivo).

let _numNuoviMatchScambio = 0;
        let _numNuoviMatchWishlist = 0;
        let _matchLetturaFallita = false;
        let _matchLettiIl = 0;

        function _matchVisti() {
            return prefMatchVistiGet();
        }

        function _segnaMatchVisti(chiavi) {
            const visti = _matchVisti();
            chiavi.forEach(c => visti.add(c));
            prefMatchVistiSet(visti);
        }

        // Di ogni cosa si avvisa una volta sola, anche riaprendo il sito. Si ricorda solo quello che vale ancora:
        // un prezzo che risale e poi torna all'obiettivo si avvisa di nuovo.
        const _SOGLIA_RIEPILOGO_AVVISI = 3;
        function _avvisaNuovi(userId, che, elementi, chiaveDi, avvisoDi, riepilogoDi) {
            const avvisati = prefAvvisatiGet(userId, che);
            const nuovi = elementi.filter(el => !avvisati.has(chiaveDi(el)));
            const avvisi = nuovi.length >= _SOGLIA_RIEPILOGO_AVVISI ? [riepilogoDi(nuovi)] : nuovi.map(avvisoDi);
            // se la tendina non c'è ancora, avvisa() non dà un id: si riprova al prossimo giro
            const dati = avvisi.map(([tipo, extra]) => CSBar.avvisa(tipo, extra));
            if (dati.every(Boolean)) prefAvvisatiSet(userId, che, elementi.map(chiaveDi));
        }

        function _elencoNomiAvviso(nomi) {
            const unici = [...new Set((nomi || []).filter(Boolean))];
            if (unici.length <= 2) return unici.join(' e ');
            return unici.slice(0, 2).join(', ') + ` e ${unici.length - 2 === 1 ? 'un altro' : 'altri ' + (unici.length - 2)}`;
        }

        // Le ricerche dei match, da che parte sto io e che cosa dice l'avviso: di uno solo, o di tanti insieme.
        const _MATCH_RICERCHE = [
            { ricerca: 'trova_match_scambio_wishlist', lato: 'scambio', che: 'scambio',
                uno: chi => `Hai una carta che interessa a ${chi}.`, tanti: (n, chi) => `${n} tue carte interessano a ${chi}.` },
            { ricerca: 'trova_match_wishlist_scambio', lato: 'wishlist', che: 'wishlist',
                uno: chi => `${chi} ha una carta della tua Wishlist.`, tanti: (n, chi) => `${n} carte della tua Wishlist sono nel gruppo (${chi}).` },
            { ricerca: 'trova_match_scambio_wishlist_sealed', lato: 'scambio', che: 'scambio-sealed',
                uno: chi => `Hai un sealed che interessa a ${chi}.`, tanti: (n, chi) => `${n} tuoi sealed interessano a ${chi}.` },
            { ricerca: 'trova_match_wishlist_scambio_sealed', lato: 'wishlist', che: 'wishlist-sealed',
                uno: chi => `${chi} ha un sealed della tua Wishlist.`, tanti: (n, chi) => `${n} sealed della tua Wishlist sono nel gruppo (${chi}).` },
        ];

        async function aggiornaBadgeMatch() {
            const userId = await authGetUserId();
            if (!userId) return;

            const [nascosti, ...letti] = await Promise.all([_matchNascostiLeggi(userId), ..._MATCH_RICERCHE.map(r => trovaMatch(r.ricerca, userId))]);
            letti.forEach(({ error }) => { if (error) console.error('aggiornaBadgeMatch:', error.message); });
            _matchLetturaFallita = !nascosti || letti.some(l => l.error);
            if (!nascosti || letti.every(l => l.error)) return;
            _matchLettiIl = Date.now();

            const visti = _matchVisti();
            const nuovi = _MATCH_RICERCHE.map(({ ricerca }, i) => (letti[i].data || [])
                .map(m => ({ chiave: matchChiave(ricerca, m), chi: (m.altro_nickname || '').trim() || 'qualcuno del gruppo' }))
                .filter(({ chiave }) => !visti.has(chiave) && !nascosti.has(chiave)));
            const quanti = (lato) => nuovi.reduce((n, trovati, i) => n + (_MATCH_RICERCHE[i].lato === lato ? trovati.length : 0), 0);
            _numNuoviMatchScambio = quanti('scambio');
            _numNuoviMatchWishlist = quanti('wishlist');
            if (typeof CSBar === 'undefined') return;

            _MATCH_RICERCHE.forEach(({ che, uno, tanti }, i) => {
                if (letti[i].error) return;
                _avvisaNuovi(userId, che, nuovi[i], m => m.chiave,
                    m => ['match-trovato', { text: uno(m.chi) }],
                    tutti => ['match-trovato', { text: tanti(tutti.length, _elencoNomiAvviso(tutti.map(m => m.chi))) }]);
            });
            // con la collezione non letta (o quella salvata nel browser) i prezzi non sono quelli di adesso
            if (!_carteUltimoErrore && !_carteDaCache) _avvisaNuovi(userId, 'prezzo', _cardeConAllertaPrezzo(), c => String(c.id),
                c => ['prezzo-obiettivo', { text: `${c.name || 'Una carta della tua Wishlist'} ha raggiunto il tuo prezzo obiettivo.` }],
                nuove => ['prezzo-obiettivo', { text: `${nuove.length} carte della tua Wishlist hanno raggiunto il prezzo obiettivo: ${_elencoNomiAvviso(nuove.map(c => c.name))}.` }]);
        }

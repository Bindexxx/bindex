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

        async function aggiornaBadgeMatch() {
            const userId = await authGetUserId();
            if (!userId) return;

            const [{ data: dataScambio, error: errMatchScambio }, { data: dataWishlist, error: errMatchWishlist }] = await Promise.all([
                trovaMatch('trova_match_scambio_wishlist', userId),
                trovaMatch('trova_match_wishlist_scambio', userId),
            ]);
            _matchLetturaFallita = !!(errMatchScambio || errMatchWishlist);
            if (errMatchScambio && errMatchWishlist) {
                console.error('aggiornaBadgeMatch:', errMatchScambio.message, '|', errMatchWishlist.message);
                return;
            }
            _matchLettiIl = Date.now();

            const visti = _matchVisti();
            const chiaveScambio = m => `${m.mia_carta_id}_${m.altra_wishlist_id}`;
            const chiaveWishlist = m => `${m.mia_wishlist_id}_${m.altra_carta_id}`;
            const nuoviScambio = (dataScambio || []).filter(m => !visti.has(chiaveScambio(m)));
            const nuoviWishlist = (dataWishlist || []).filter(m => !visti.has(chiaveWishlist(m)));
            _numNuoviMatchScambio = nuoviScambio.length;
            _numNuoviMatchWishlist = nuoviWishlist.length;
            if (typeof CSBar === 'undefined') return;

            const persona = m => (m.altro_nickname || '').trim() || 'qualcuno del gruppo';
            if (!errMatchScambio) _avvisaNuovi(userId, 'scambio', nuoviScambio, chiaveScambio,
                m => ['match-trovato', { text: `Hai una carta che interessa a ${persona(m)}.` }],
                nuovi => ['match-trovato', { text: `${nuovi.length} tue carte interessano a ${_elencoNomiAvviso(nuovi.map(persona))}.` }]);
            if (!errMatchWishlist) _avvisaNuovi(userId, 'wishlist', nuoviWishlist, chiaveWishlist,
                m => ['match-trovato', { text: `${persona(m)} ha una carta della tua Wishlist.` }],
                nuovi => ['match-trovato', { text: `${nuovi.length} carte della tua Wishlist sono nel gruppo (${_elencoNomiAvviso(nuovi.map(persona))}).` }]);
            // con la collezione non letta (o quella salvata nel browser) i prezzi non sono quelli di adesso
            if (!_carteUltimoErrore && !_carteDaCache) _avvisaNuovi(userId, 'prezzo', _cardeConAllertaPrezzo(), c => String(c.id),
                c => ['prezzo-obiettivo', { text: `${c.name || 'Una carta della tua Wishlist'} ha raggiunto il tuo prezzo obiettivo.` }],
                nuove => ['prezzo-obiettivo', { text: `${nuove.length} carte della tua Wishlist hanno raggiunto il prezzo obiettivo: ${_elencoNomiAvviso(nuove.map(c => c.name))}.` }]);
        }

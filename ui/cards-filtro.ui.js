// Collezione: ricerca, filtri, animazione del prezzo.

const FILTRO_SENZA_CONTENITORE = '__senza__';      // sql/162: il contenitore è a parte dalla location

        // Le voci si riscrivono solo se cambiano: la tendina può essere aperta proprio adesso.
        function _collVoci(id, voci) {
            const tendina = document.getElementById(id), scelta = tendina.value;
            if (voci.length === tendina.options.length && voci.every(([valore], i) => tendina.options[i].value === valore)) return;
            tendina.replaceChildren(...voci.map(([valore, testo]) => new Option(testo, valore)));
            tendina.value = scelta;
            if (tendina.selectedIndex < 0) tendina.value = '';
        }

        function _popolaFiltriCollezione() {
            const location = [...new Set(carteReali.map(c => c.location).filter(Boolean))].sort();
            const contenitori = [...new Set(carteReali.filter(c => c.tabella === 'carte').map(c => c.locationSecondaria).filter(Boolean))]
                .sort((a, b) => a.localeCompare(b, 'it', { sensitivity: 'base' }));
            _collVoci('filterLocation', [['', 'Tutte le Location'], ...location.map(n => [n, n])]);
            _collVoci('filterContenitore', [['', 'Tutti i contenitori'],
                ...(contenitori.length ? [[FILTRO_SENZA_CONTENITORE, 'Senza contenitore']] : []), ...contenitori.map(n => [n, '📦 ' + n])]);
        }

        // '' = tutti, FILTRO_SENZA_CONTENITORE = solo le carte senza
        function _filtroContenitoreOk(card, contVal) {
            if (!contVal) return true;
            if (card.tabella !== 'carte') return false;
            if (contVal === FILTRO_SENZA_CONTENITORE) return !card.locationSecondaria;
            return card.locationSecondaria === contVal;
        }

        // Cerca, filtra e ridisegna la Collezione. Da chiusa non serve: aprendola si ridisegna da sé.
        function filterTable() {
            if (!_collAperta()) return;
            const testo = document.getElementById('searchInput').value.toLowerCase();
            const [loc, cont, lingua] = ['filterLocation', 'filterContenitore', 'filterLang'].map(id => document.getElementById(id).value);
            const trovata = c => (c.name.toLowerCase().includes(testo) || c.code.toLowerCase().includes(testo)) && (!lingua || c.lang === lingua);

            const righe = carteReali.filter(c => trovata(c)
                && _filtriTipo[c.stato === 'wishlist' ? 'wishlist' : c.tipo === 'sealed' ? 'sealed' : 'carte']
                && (!loc || c.location === loc) && _filtroContenitoreOk(c, cont));
            // I prodotti sigillati non hanno né location né contenitore.
            if (_filtriTipo.sealed && !loc && !cont) righe.push(..._collRigheSealed().filter(trovata));

            collezioneRender(righe);
        }

        function _animaPrezzoCarta(id, prima, dopo) {
            if (prima == null || dopo == null || prima === dopo || _animazioniRidotte()) return;
            const classe = dopo > prima ? 'prezzo-flash-su' : 'prezzo-flash-giu';
            ['prezzoCella-' + id, 'prezzoCellaCompatta-' + id].forEach(elId => {
                const el = document.getElementById(elId);
                if (!el) return;
                el.classList.remove('prezzo-flash-su', 'prezzo-flash-giu');
                void el.offsetWidth;
                el.classList.add(classe);
                el.addEventListener('animationend', () => el.classList.remove(classe), { once: true });
            });
        }

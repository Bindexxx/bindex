// Widget Scaffali.

CATALOGO_WIDGET.scaffali = {
    titolo: 'Scaffali', icona: 'fa-box-archive',
    preview: async () => {
        if (!await _scaffaliLeggi()) return { righe: ['—'], dati: null };
        // Vetrina e Scambio si contano sempre, anche prima che la pagina Scaffali li crei.
        const totale = _scaffaliElenco.filter(s => !_scaFisso(s)).length + 2;
        const chiavi = [...new Set(_scaffaliRighe.map(r => r.prodotto_id))], n = chiavi.length;
        return {
            righe: [`${totale} scaffali${n ? ` · ${numeroDi(n, 'prodotto', 'prodotti')}` : ''}`],
            dati: { totale, prodotti: n, chiavi },
        };
    },
};

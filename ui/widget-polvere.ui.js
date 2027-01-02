// Widget Polvere, e il saldo nella barra in alto.

CATALOGO_WIDGET.polvere = {
    titolo: 'Polvere', icona: 'fa-wand-sparkles', emblema: 'polvere', tab: 'shop',
    preview: async () => {
        const lunedi = new Date();
        lunedi.setHours(0, 0, 0, 0);
        lunedi.setDate(lunedi.getDate() - (lunedi.getDay() + 6) % 7);
        const [{ data, error }, { data: entrate }] = await Promise.all([polvereSaldoLeggi(), polvereGuadagnataDa(lunedi.toISOString())]);
        if (error) return { righe: ['—'] };
        const saldo = Number(data) || 0, settimana = (entrate || []).reduce((tot, e) => tot + e.quantita, 0);
        const righe = [`${saldo.toLocaleString('it-IT')} ✧`];
        if (settimana) righe.push(`+${settimana.toLocaleString('it-IT')} ✧ questa settimana`);
        return { righe, dati: { saldo, settimana } };
    },
};

// Dopo un premio: missioni, codici, doppioni della bustina.
async function aggiornaSaldoPolvere() {
    const { data, error } = await polvereSaldoLeggi();
    if (!error) CSBar.setCurrency(data);
}

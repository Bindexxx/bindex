// Widget Inserimento.

const _WIDGET_INSERIMENTO_RIGHE = 50;
let _widgetInserimentoCache = null;   // { quando, contateIl, dati }
async function _widgetInserimentoCoda() {
    const prima = _widgetInserimentoCache;
    if (prima && Date.now() - prima.quando < 30000) return prima.dati;
    const userId = await authGetUserId();
    if (!userId) return null;
    const { data, error } = await codaCarteUltimeRighe(userId, _WIDGET_INSERIMENTO_RIGHE);
    if (error) { console.error('[widget-inserimento] coda:', error.message); return null; }
    const righe = data || [];
    const tutte = righe.length < _WIDGET_INSERIMENTO_RIGHE;   // la coda è tutta qui: i numeri si contano senza altre letture
    // Coda finita e nessuna carta nuova: i numeri sono quelli di prima (si ricontano comunque ogni 5 minuti).
    if (!tutte && prima && prima.dati.inCoda === 0 && prima.dati.ultimoInvio && prima.dati.ultimoInvio.quando === righe[0].creato_il
        && Date.now() - prima.contateIl < 290000) {
        prima.quando = Date.now();
        return prima.dati;
    }
    const conta = async (bastano, opz, daRighe) => {
        if (bastano) return daRighe();
        const { count, error: e } = await codaCarteConta(userId, opz);
        return e ? daRighe() : count;
    };
    const attive = ['pending', 'in_corso'];
    const inCoda = await conta(tutte, { stati: attive }, () => righe.filter(r => attive.includes(r.stato)).length);
    let ultimoInvio = null;
    if (righe.length) {
        const t0 = new Date(righe[0].creato_il).getTime();
        const da = new Date(t0 - 10 * 60 * 1000).toISOString();
        const invio = righe.filter(r => t0 - new Date(r.creato_il).getTime() <= 10 * 60 * 1000);
        const intero = tutte || invio.length < righe.length;   // l'ultimo invio sta tutto nelle righe lette
        const [quante, trovate, errori, inCorso] = await Promise.all([
            conta(intero, { da }, () => invio.length),
            conta(intero, { da, stati: ['completato'] }, () => invio.filter(r => r.stato === 'completato').length),
            conta(intero, { da, stati: ['errore'] }, () => invio.filter(r => r.stato === 'errore').length),
            conta(intero, { da, stati: attive }, () => invio.filter(r => attive.includes(r.stato)).length),
        ]);
        ultimoInvio = { quante, quando: righe[0].creato_il, trovate, errori, inCorso };
    }
    const dati = { inCoda, ultimoInvio };
    _widgetInserimentoCache = { quando: Date.now(), contateIl: Date.now(), dati };
    return dati;
}

CATALOGO_WIDGET.inserimento = {
        titolo: 'Inserimento', icona: 'fa-id-card',
        preview: async () => {
            const n = await _contaCodaErrori();
            const coda = await _widgetInserimentoCoda();
            if (n === null || (!coda && !n)) return { righe: ['—'] };
            const inCoda = coda ? coda.inCoda : 0;
            let stato = n > 0 ? `${n} da correggere` : (inCoda > 0 ? `${inCoda} in coda` : 'tutto inviato');
            return {
                righe: [stato],
                stato: n > 0 ? 'allerta' : 'ok',
                azioni: n,
                dati: { daCorreggere: n, inCoda, ultimoInvio: coda ? coda.ultimoInvio : null },
            };
        },
};

// I movimenti della collezione: che cosa ne ha cambiato il valore (entrate, uscite, prezzi). Li scrivono il database e il
// sito. tipo = 'carta' o 'sealed'; le carte e i sealed sono quelli dell'app: { id, name, qty, price }.

async function movimentiCollezioneListMie(userId, limite) {
    return supabaseClient.from('movimenti_collezione')
        .select('*')
        .eq('owner_id', userId)
        .order('avvenuto_il', { ascending: false }).order('id', { ascending: false })
        .limit(limite);
}

// Le copie di carte entrate e uscite da un certo momento in poi.
async function movimentiEntrateUscite(userId, da) {
    return _selectTuttePagine(supabaseClient.from('movimenti_collezione')
        .select('oggetto_id, quantita_delta, valore_delta')
        .eq('owner_id', userId).eq('oggetto_tipo', 'carta')
        .gt('avvenuto_il', da).not('quantita_delta', 'is', null)
        .order('id'));
}

async function _movimentiScrivi(tipo, righe) {
    const userId = await authGetUserId();
    const { error } = await _aBlocchi(righe, blocco => supabaseClient.from('movimenti_collezione')
        .insert(blocco.map(r => ({ owner_id: userId, oggetto_tipo: tipo, fonte: 'sito', ...r }))));
    if (error) console.error('[movimenti] scrittura:', error.message);
}

const _movimentoCopie = (evento, x, quante, prezzo) => ({
    tipo_evento: evento, oggetto_id: x.id, nome_snapshot: x.name, quantita_delta: quante, prezzo_unitario: prezzo || null, valore_delta: prezzo * quante,
});
const movimentiSegnaAggiunta = (tipo, lista) => _movimentiScrivi(tipo, lista.map(x => _movimentoCopie('aggiunta', x, x.qty, x.price)));
const movimentiSegnaRimozione = (tipo, lista) => _movimentiScrivi(tipo, lista.map(x => _movimentoCopie('rimozione', x, -x.qty, x.price)));

// Prezzo o quantità cambiati a mano: dopo = { price, qty }. Il prezzo cambia per le copie di prima, le copie in più o in
// meno contano al prezzo nuovo: insieme fanno la differenza di valore.
async function movimentiSegnaModifica(tipo, prima, dopo) {
    const righe = [];
    if (dopo.price !== prima.price) righe.push({
        tipo_evento: 'prezzo_manuale', oggetto_id: prima.id, nome_snapshot: prima.name, quantita_delta: null,
        prezzo_unitario: dopo.price || null, valore_delta: (dopo.price - prima.price) * prima.qty,
    });
    if (dopo.qty !== prima.qty) righe.push(_movimentoCopie('variazione_quantita', prima, dopo.qty - prima.qty, dopo.price));
    if (righe.length) await _movimentiScrivi(tipo, righe);
}

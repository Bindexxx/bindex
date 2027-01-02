// Widget Bustina (apertura buste): chiamate a Supabase.

async function bustinaStatoLeggi() {
    return supabaseClient.rpc('bustine_stato');
}

async function bustinaApri() {
    return supabaseClient.rpc('apri_bustina');
}

async function polvereSaldoLeggi() {
    return supabaseClient.rpc('polvere_saldo');
}

async function polvereGuadagnataDa(isoDa) {
    return _selectTuttePagine(supabaseClient.from('inventario_ricompense')
        .select('quantita')
        .eq('tipo', 'polvere')
        .gt('quantita', 0)
        .not('riferimento_id', 'like', 'rimborso:%')
        .gte('ottenuto_il', isoDa)
        .order('id'));
}

// ── Archivio: figure e testi delle carte, filmati, suoni, frasi ──

const _bustinaUrl = (archivio, percorso) => supabaseClient.storage.from(archivio).getPublicUrl(percorso).data.publicUrl;
const bustinaImmagineUrl = (rarita, file) => _bustinaUrl('bustina-immagini', `${rarita}/${file}.webp`);
const bustinaTestoUrl = (rarita, file) => _bustinaUrl('bustina-testi', `${rarita}/${file}.txt`);
const bustinaAssetUrl = (percorso) => _bustinaUrl('bustina-assets', `cutscene-data/${percorso}`);
const bustinaFrasiUrl = (pronta) => (pronta ? _bustinaUrl('bustina-quotes', 'cutscene-data/quotes/loading_quotes.json') : bustinaAssetUrl('quotes/countdown_quotes.json'));

function bustinaMesiConFilmati() {
    return supabaseClient.storage.from('bustina-assets').list('cutscene-data/cutscene', { limit: 1000 });
}

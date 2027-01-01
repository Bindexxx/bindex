// Istantanea giornaliera del valore della collezione.

async function storicoValoreRegistraOggi(userId) {
    const collezione = carteNelValore();
    const riga = {
        owner_id: userId,
        giorno: giornoISO(),
        valore_totale: Number(valoreDi(collezione).toFixed(2)),
        pezzi_totali: copieDi(collezione),
        registrato_il: new Date().toISOString(),
    };

    const { error } = await supabaseClient
        .from('storico_valore_collezione')
        .upsert(riga, { onConflict: 'owner_id,giorno' });

    if (error) console.error('[storico valore] scrittura istantanea:', error.message);
    return { error };
}

// Un giorno per riga, dal più vecchio. data è null se non si riesce a leggere.
async function storicoValoreUltimiGiorni(userId, quantiGiorni) {
    const { data, error } = await supabaseClient
        .from('storico_valore_collezione')
        .select('giorno, valore_totale, registrato_il')
        .eq('owner_id', userId)
        .order('giorno', { ascending: false })
        .limit(quantiGiorni);
    if (error) console.error('[storico valore] lettura:', error.message);
    return { data: error ? null : data.reverse(), error };
}

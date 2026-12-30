// Lettura a pagine delle query di Supabase (oltre il limite di righe per richiesta) e richieste per
// elenco di id a blocchi (oltre il limite di lunghezza dell'indirizzo).

async function _selectTuttePagine(queryBuilder) {
            const DIMENSIONE_PAGINA = 1000;
            let tutte = [];
            let pagina = 0;
            while (true) {
                const { data, error } = await queryBuilder.range(pagina * DIMENSIONE_PAGINA, (pagina + 1) * DIMENSIONE_PAGINA - 1);
                if (error) return { data: null, error };
                tutte = tutte.concat(data || []);
                if (!data || data.length < DIMENSIONE_PAGINA) break;
                pagina++;
            }
            return { data: tutte, error: null };
        }

// Gli id di .in('id', …) finiscono nell'indirizzo, e oltre 16 KB (circa 415 id) il server lo rifiuta: si
// fa una richiesta ogni 100, una dopo l'altra. Al primo errore si ferma: "fatti" dice a quanti è arrivato.
async function _aBlocchi(ids, richiesta) {
    const DIMENSIONE_BLOCCO = 100;
    let righe = [];
    for (let i = 0; i < ids.length; i += DIMENSIONE_BLOCCO) {
        const { data, error } = await richiesta(ids.slice(i, i + DIMENSIONE_BLOCCO));
        if (error) return { data: righe, error, fatti: i };
        righe = righe.concat(data || []);
    }
    return { data: righe, error: null, fatti: ids.length };
}

// Foto personali delle carte (tabella foto_carte e bucket foto-carte).

const _FOTO_CARTE_COLONNE = 'id, carta_id, tipo, etichetta, storage_path, creato_il';

async function fotoCarteMie(userId) {
    return _selectTuttePagine(supabaseClient.from('foto_carte').select(_FOTO_CARTE_COLONNE)
        .eq('owner_id', userId).eq('tabella', 'carte')
        .order('creato_il').order('id'));
}

// Registra una foto già caricata e restituisce la sua riga. Fronte e retro sono uno per carta: se c'è già si cambia la sua
// riga, senza toglierla prima, così la foto vecchia non si perde se la nuova non si salva.
async function fotoCarteSalva(foto) {
    const { carta_id, tabella, tipo, storage_path } = foto;
    if (tipo !== 'difetto') {
        const { data, error } = await supabaseClient.from('foto_carte')
            .update({ storage_path, creato_il: new Date().toISOString() })
            .eq('carta_id', carta_id).eq('tabella', tabella).eq('tipo', tipo).select(_FOTO_CARTE_COLONNE);
        if (error || data.length) return { data: data && data[0], error };
    }
    return supabaseClient.from('foto_carte').insert(foto).select(_FOTO_CARTE_COLONNE).single();
}

async function fotoCarteDelete(id) {
    return supabaseClient.from('foto_carte').delete().eq('id', id);
}

async function storageFotoCarteUpload(percorso, blob) {
    return supabaseClient.storage.from('foto-carte').upload(percorso, blob, { contentType: 'image/jpeg', upsert: false });
}
async function storageFotoCarteRemove(percorsi) {
    return supabaseClient.storage.from('foto-carte').remove(percorsi);
}

// I file delle foto di carte eliminate, ancora da cancellare.
async function fotoDaPulireList() {
    return supabaseClient.from('foto_carte_da_pulire').select('storage_path').limit(100);
}
async function fotoDaPulireTogli(percorsi) {
    return supabaseClient.from('foto_carte_da_pulire').delete().in('storage_path', percorsi);
}

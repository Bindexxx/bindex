// Binder: tutte le chiamate a Supabase.

function bindersQueryTutti(userId) {
    return supabaseClient.from('binders').select('*').eq('owner_id', userId).order('tipo').order('nome');
}

async function binderLocationMaterializzaBatch(userId, nomiLocation) {
    if (!nomiLocation || nomiLocation.length === 0) return { data: [], error: null };
    const righe = nomiLocation.map(nome => ({ owner_id: userId, tipo: 'location', location_valore: nome, nome }));
    return supabaseClient
        .from('binders')
        .upsert(righe, { onConflict: 'owner_id,tipo,location_valore', ignoreDuplicates: true })
        .select();
}

// I binder di location eliminate. Con loro vanno via copertina e sleeve.
async function binderLocationElimina(userId, nomiLocation) {
    return _aBlocchi(nomiLocation, blocco => supabaseClient.from('binders').delete().eq('owner_id', userId).eq('tipo', 'location').in('location_valore', blocco));
}

// La riga di quel tipo, creata se manca. Il DB ne accetta una per persona (sql/214): se due dispositivi la creano
// insieme, chi arriva secondo rilegge quella dell'altro.
async function _garantisciUnoPerTipo(tabella, userId, riga) {
    const leggi = () => supabaseClient.from(tabella).select('*').eq('owner_id', userId).eq('tipo', riga.tipo).order('created_at').limit(1).maybeSingle();
    const esistente = await leggi();
    if (esistente.error || esistente.data) return esistente;
    const creata = await supabaseClient.from(tabella).insert({ owner_id: userId, ...riga }).select().single();
    return creata.error && creata.error.code === '23505' ? leggi() : creata;
}

function binderWishlistGarantisci(userId) {
    return _garantisciUnoPerTipo('binders', userId, { tipo: 'wishlist', nome: 'Wishlist' });
}

function binderExtraGarantisci(userId, nomeDefault) {
    return _garantisciUnoPerTipo('binders', userId, { tipo: 'extra', nome: nomeDefault || 'Il mio binder' });
}

function binderScambioGarantisci(userId) {
    return _garantisciUnoPerTipo('binders', userId, { tipo: 'scambio', nome: 'Scambio' });
}

// Quante copie di una carta stanno in Scambio: se non sono tutte il DB la divide in due righe (sql/224, vedi dividiCopie).
async function scambioOffriCarta(cartaId, quantita, copieViste) {
    return supabaseClient.rpc('scambio_offri_carta', { p_carta_id: cartaId, p_quantita: quantita, p_copie_viste: copieViste });
}

// Rilegge lo stato salvato: se il DB non lo cambia è un errore, mai "privato" sullo schermo e pubblico davvero.
async function binderImpostaPubblicazione(userId, binderId, pubblico) {
    const stato = pubblico ? 'pubblico' : 'privato';
    const { data, error } = await supabaseClient
        .from('binders')
        .update({ stato_pubblicazione: stato, condivisibile: pubblico })
        .eq('id', binderId)
        .eq('owner_id', userId)
        .select('stato_pubblicazione');
    if (error) return { data: null, error };
    if (!data || !data.length || data[0].stato_pubblicazione !== stato) return { data, error: { message: 'pubblicazione non cambiata' } };
    return { data, error: null };
}

async function binderProponiNome(userId, binderId, nomeProposto) {
    return supabaseClient
        .from('binders')
        .update({ nome_proposto: nomeProposto, nome_stato: 'pending', nome_admin_note: null })
        .eq('id', binderId)
        .eq('owner_id', userId);
}

async function binderCarteImpostaQuantitaScambioBatch(userId, binderId, righe) {
    return supabaseClient.from('binder_carte')
        .upsert(righe.map(r => ({ owner_id: userId, binder_id: binderId, carta_id: r.cartaId, quantita_offerta: r.quantita })), { onConflict: 'owner_id,binder_id,carta_id' });
}

async function binderAggiornaLayout(userId, binderId, layout) {
    return supabaseClient
        .from('binders')
        .update({ layout })
        .eq('id', binderId)
        .eq('owner_id', userId);
}

async function binderImpostaColore(userId, binderId, colore) {
    return supabaseClient
        .from('binders')
        .update({ colore: colore || null })
        .eq('id', binderId)
        .eq('owner_id', userId);
}

async function binderImpostaEscludiValore(userId, binderId, escludi) {
    return supabaseClient
        .from('binders')
        .update({ escludi_valore_collezione: !!escludi })
        .eq('id', binderId)
        .eq('owner_id', userId);
}

function binderCarteQueryTutteAppartenenze(userId) {
    return supabaseClient.from('binder_carte').select('binder_id, carta_id').eq('owner_id', userId).order('binder_id').order('carta_id');
}

function binderCarteQuery(userId, binderId) {
    return supabaseClient.from('binder_carte').select('carta_id').eq('owner_id', userId).eq('binder_id', binderId).order('carta_id');
}

function binderCarteQueryConQuantita(userId, binderId) {
    return supabaseClient.from('binder_carte').select('carta_id, quantita_offerta').eq('owner_id', userId).eq('binder_id', binderId).order('carta_id');
}

async function binderCarteInsert(righe) {
    return supabaseClient.from('binder_carte').insert(righe);
}

async function binderCarteDeleteOne(userId, binderId, cartaId) {
    return supabaseClient.from('binder_carte').delete().eq('owner_id', userId).eq('binder_id', binderId).eq('carta_id', cartaId);
}

async function userMediaGet(userId, binderId, slot) {
    return supabaseClient.from('user_media').select('*').eq('user_id', userId).eq('binder_id', binderId).eq('slot', slot).maybeSingle();
}

// Copertine e sleeve di tutti i suoi binder.
async function userMediaDeiBinder(userId) {
    return supabaseClient.from('user_media').select('binder_id, slot, source, storage_path, metadata').eq('user_id', userId).not('binder_id', 'is', null);
}

async function userMediaSalva(riga) {
    return supabaseClient.from('user_media').upsert(riga, { onConflict: 'user_id,binder_id,slot' }).select().single();
}

async function userMediaUpdateMetadata(userId, binderId, slot, metadata) {
    return supabaseClient.from('user_media').update({ metadata }).eq('user_id', userId).eq('binder_id', binderId).eq('slot', slot);
}

// Gli indirizzi delle foto caricate valgono un'ora e si riusano per 50 minuti: a ogni indirizzo nuovo il browser riscarica la foto.
const _indirizziFirmati = new Map();     // percorso → { url: promessa, finoA }

async function storageUploadUserMedia(path, blob) {
    const esito = await supabaseClient.storage.from('user-media').upload(path, blob, { upsert: true, contentType: blob.type });
    if (!esito.error) _indirizziFirmati.delete(path);
    return esito;
}

// L'indirizzo della foto di ogni riga di user_media, nello stesso ordine (null se non c'è). Quelli da firmare si chiedono
// in una volta e valgono un'ora: si riusano, anche per chi li chiede mentre la firma sta arrivando.
async function userMediaIndirizzi(righe) {
    const ora = Date.now();
    const daFirmare = [...new Set(righe.filter(r => r.source !== 'default').map(r => r.storage_path))].filter(path => !(_indirizziFirmati.get(path)?.finoA > ora));
    if (daFirmare.length) {
        const firme = supabaseClient.storage.from('user-media').createSignedUrls(daFirmare, 3600)
            .then(({ data, error }) => { if (error) throw error; return data; })
            .catch(e => { console.error('userMediaIndirizzi:', e.message); return []; });
        daFirmare.forEach((path, i) => {
            const voce = { url: firme.then(f => f[i]?.signedUrl || null), finoA: ora + 50 * 60 * 1000 };
            _indirizziFirmati.set(path, voce);
            voce.url.then(url => { if (!url && _indirizziFirmati.get(path) === voce) _indirizziFirmati.delete(path); });
        });
    }
    return Promise.all(righe.map(r => r.source === 'default' ? storageDefaultAssetPublicUrl(r.storage_path) : _indirizziFirmati.get(r.storage_path).url));
}

function storageDefaultAssetPublicUrl(path) {
    return supabaseClient.storage.from('default-assets').getPublicUrl(path).data.publicUrl;
}

async function storageListDefaultAssets(prefix) {
    return supabaseClient.storage.from('default-assets').list(prefix);
}

async function fotoProfiloMia(userId) {
    return supabaseClient.from('user_media').select('*')
        .eq('user_id', userId).eq('slot', 'profilo').is('binder_id', null).is('scaffale_id', null).maybeSingle();
}
async function fotoProfiloInserisci(payload) {
    return supabaseClient.from('user_media').insert(payload).select().single();
}
async function fotoProfiloAggiorna(id, payload) {
    return supabaseClient.from('user_media').update(payload).eq('id', id).select().single();
}
async function fotoProfiloLeggiAltri(userIds) {
    return supabaseClient.rpc('leggi_foto_profilo', { p_user_ids: userIds });
}

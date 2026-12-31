// Binder: tutte le chiamate a Supabase.

function bindersQueryTutti(userId) {
    return supabaseClient.from('binders').select('*').eq('owner_id', userId).order('tipo').order('nome');
}

async function binderLocationMaterializza(userId, locationValore) {
    return supabaseClient
        .from('binders')
        .upsert(
            { owner_id: userId, tipo: 'location', location_valore: locationValore, nome: locationValore },
            { onConflict: 'owner_id,tipo,location_valore' }
        )
        .select()
        .single();
}

async function binderLocationMaterializzaBatch(userId, nomiLocation) {
    if (!nomiLocation || nomiLocation.length === 0) return { data: [], error: null };
    const righe = nomiLocation.map(nome => ({ owner_id: userId, tipo: 'location', location_valore: nome, nome }));
    return supabaseClient
        .from('binders')
        .upsert(righe, { onConflict: 'owner_id,tipo,location_valore', ignoreDuplicates: true })
        .select();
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

async function binderCarteImpostaQuantitaScambio(userId, binderId, cartaId, quantita) {
    return supabaseClient.from('binder_carte')
        .upsert({ owner_id: userId, binder_id: binderId, carta_id: cartaId, quantita_offerta: quantita }, { onConflict: 'owner_id,binder_id,carta_id' });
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

function binderLocationQueryCarte(userId, locationValore) {
    return supabaseClient.from('carte').select('*').eq('owner_id', userId).eq('location', locationValore).eq('stato', 'collezione').order('nome');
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

async function userMediaUpsertELeggi(payload) {
    return supabaseClient.from('user_media').upsert(payload, { onConflict: 'user_id,binder_id,slot' }).select().single();
}

async function userMediaUpsert(payload) {
    return supabaseClient.from('user_media').upsert(payload, { onConflict: 'user_id,binder_id,slot' });
}

async function userMediaUpdateMetadata(userId, binderId, slot, metadata) {
    return supabaseClient.from('user_media').update({ metadata }).eq('user_id', userId).eq('binder_id', binderId).eq('slot', slot);
}

async function storageUploadUserMedia(path, blob) {
    return supabaseClient.storage.from('user-media').upload(path, blob, { upsert: true, contentType: 'image/png' });
}

async function storageSignedUrlUserMedia(path) {
    return supabaseClient.storage.from('user-media').createSignedUrl(path, 3600);
}

function storageDefaultAssetPublicUrl(path) {
    return supabaseClient.storage.from('default-assets').getPublicUrl(path);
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
async function fotoProfiloUpload(path, blob) {
    return supabaseClient.storage.from('user-media').upload(path, blob, { upsert: true, contentType: 'image/jpeg' });
}
async function fotoProfiloRimuoviFile(path) {
    return supabaseClient.storage.from('user-media').remove([path]);
}
async function fotoProfiloLeggiAltri(userIds) {
    return supabaseClient.rpc('leggi_foto_profilo', { p_user_ids: userIds });
}
async function fotoProfiloUrlFirmati(paths) {
    return supabaseClient.storage.from('user-media').createSignedUrls(paths, 3600);
}

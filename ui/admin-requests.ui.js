// Admin, Da approvare: elenco e filtri, approvazione e rifiuto, esportazione, archivio, copie pubbliche delle foto.

const RQ_TIPI = {
  password_reset: { nome: 'Reset password' },
  username_change: { nome: 'Cambio username', titolo: 'Cambio username', testo: 'Le sessioni attive di questo utente verranno revocate: dovrà rifare login con il nuovo username. Verifica di aver letto correttamente il nuovo username.' },
  photo_upload: { nome: 'Foto', titolo: 'Approvare la foto?' },
  binder_nome: { nome: 'Nome Binder', titolo: 'Approvare il nome?', testo: 'Il nuovo nome sostituirà quello del binder.' },
  scaffale_nome: { nome: 'Nome Scaffale', titolo: 'Approvare il nome?', testo: 'Il nuovo nome sostituirà quello dello scaffale.' },
};
// Nei binder pubblicati le foto si vedono anche senza accesso: dopo l'approvazione se ne fa una copia pubblica, nella
// cartella scritta qui. La foto profilo la vede solo il gruppo, e non si copia.
const RQ_FOTO = {
  card_back: { nome: 'Retro carta', uso: 'come retro carta personalizzato', cartella: 'carta' },
  binder_cover: { nome: 'Copertina Binder', uso: 'come copertina del Binder', cartella: 'binder' },
  profilo: { nome: 'Foto profilo', uso: 'come foto profilo' },
};
const RQ_STATI = { pending: 'da approvare', approved: 'approvata', rejected: 'rifiutata' };

let _richieste = [];          // le righe del database; in più «media» e «anteprima» per le foto, «prima» per i nomi
let _richiesteGiro = 0;
let _nascondiGiaGestite = false;

const _richiesteFiltro = (nome) => document.getElementById(`filtro${nome}Richieste`);
const _richiestaNome = (r) => (r.type === 'photo_upload' && RQ_FOTO[r.media?.slot] || RQ_TIPI[r.type] || { nome: r.type }).nome;

async function _aggiornaContatoreRichieste() {
  const { count, error } = await adminContaRichiestePendenti();
  if (error) return console.error('[admin] richieste da approvare:', error.message);
  const numero = document.getElementById('count-richieste');
  numero.textContent = count;
  numero.classList.toggle('zero', !count);
}

async function caricaRichieste() {
  const giro = ++_richiesteGiro;
  _aggiornaContatoreRichieste();
  const [tipo, utente, stato, dal, al] = ['Tipo', 'Utente', 'Stato', 'DataDa', 'DataA'].map(nome => _richiesteFiltro(nome).value);
  let query = adminQueryRichieste();
  if (tipo !== 'all') query = query.eq('type', tipo);
  if (utente !== 'all') query = query.eq('user_id', utente);
  if (stato !== 'all') query = query.eq('status', stato);
  if (dal) query = query.gte('created_at', inizioGiorno(dal));
  if (al) query = query.lt('created_at', inizioGiorno(al, 1));

  const { data, error } = await _selectTuttePagine(query);
  if (!error) await Promise.all([_richiesteLeggiFoto(data), _richiesteLeggiNomi(data)]);
  if (giro !== _richiesteGiro) return;        // intanto hai cambiato filtro
  _richieste = data || [];
  if (error) document.getElementById('richieste-list').innerHTML = `<div class="empty-state">Errore: ${escapeHtml(error.message)}</div>`;
  else renderRichieste();
}

// Che foto è ognuna e, per quelle da approvare, l'anteprima. L'id lo scrive chi fa la richiesta: se non è un id si salta,
// o il database rifiuta tutto l'elenco.
async function _richiesteLeggiFoto(righe) {
  const foto = righe.filter(r => r.type === 'photo_upload' && eUuid(r.payload?.media_id));
  const { data, error } = await adminUserMediaPerIds([...new Set(foto.map(r => r.payload.media_id))]);
  if (error) console.error('[admin] foto delle richieste:', error.message);
  await Promise.all(foto.map(async (r) => {
    r.media = data.find(m => m.id === r.payload.media_id);
    if (!r.media || r.status !== 'pending') return;
    const firmata = await adminSignedUrlUserMedia(r.media.storage_path, 600);
    r.anteprima = firmata.data?.signedUrl;
  }));
}

// Il nome che il binder o lo scaffale ha adesso.
async function _richiesteLeggiNomi(righe) {
  await Promise.all(righe.filter(r => r.status === 'pending' && /^(binder|scaffale)_nome$/.test(r.type)).map(async (r) => {
    const { data, error } = await adminContestoRichiesta(r.id);
    if (error) console.error('[admin] contesto richiesta:', error.message);
    else r.prima = data[0]?.prima;
  }));
}

function renderRichieste() {
  const elenco = _nascondiGiaGestite ? _richieste.filter(r => r.status === 'pending') : _richieste;
  document.getElementById('richieste-list').innerHTML = elenco.map(_richiestaHtml).join('')
    || '<div class="empty-state">Nessuna richiesta trovata con i filtri attuali.</div>';
}

function _richiestaHtml(r) {
  const daFare = r.status === 'pending';
  const nuovo = r.payload?.nuovo_username || r.payload?.nome_proposto;
  const prima = daFare && (r.type === 'username_change' ? nomeUtente(r.user_id) : r.prima);
  return `
    <div class="rq-card row" data-id="${r.id}">
      ${r.anteprima ? `<img class="rq-foto" src="${escapeHtml(r.anteprima)}" alt="Anteprima" data-clic="richiestaApriFoto">` : ''}
      <div class="main">
        <div class="name">${escapeHtml(_richiestaNome(r))} <span class="badge ${r.status}">${RQ_STATI[r.status]}</span></div>
        <div class="meta mono">${escapeHtml(nomeUtente(r.user_id))} · ${fmtData(r.created_at)}</div>
        ${nuovo ? `<div class="rq-pd">${prima ? `<span class="prima">${escapeHtml(prima)}</span><span class="freccia">→</span>` : '<span class="freccia">Nuovo nome:</span>'}<span class="dopo">${escapeHtml(nuovo)}</span></div>` : ''}
        ${r.admin_note ? `<div class="rq-nota">Nota: ${escapeHtml(r.admin_note)}</div>` : ''}
      </div>
      ${daFare ? `<div class="rq-azioni">
        <button class="btn-small btn-approve" data-clic="richiestaDecidi" data-arg="approved">✔ Approva</button>
        <button class="btn-small btn-reject" data-clic="richiestaDecidi" data-arg="rejected">✘ Rifiuta</button>
      </div>` : ''}
    </div>`;
}

function _richiestaConferma(r, esito) {
  if (esito === 'rejected') return {
    titolo: 'Rifiutare la richiesta?', testo: `Richiesta di ${nomeUtente(r.user_id)}. Il motivo resta nella nota della richiesta.`,
    conferma: 'Rifiuta', pericolo: true, conNota: true,
    motivi: ['Non appropriata', 'Immagine poco leggibile o di bassa qualità', 'Nome non consentito', 'Altro motivo'],
  };
  const { titolo, testo } = RQ_TIPI[r.type] || {}, foto = RQ_FOTO[r.media?.slot];
  return titolo && { titolo, testo: testo || (foto ? `Verrà usata ${foto.uso}.` : ''), conferma: 'Approva' };
}

async function richiestaDecidi(esito, pulsante) {
  const riga = pulsante.closest('.rq-card'), r = _richieste.find(x => x.id === riga.dataset.id);
  const conferma = _richiestaConferma(r, esito);
  const risposta = conferma && await adminDialog(conferma);
  if (conferma && !risposta) return;

  const password = r.type === 'password_reset' && esito === 'approved' ? generaPassword() : null;
  const dati = password ? { new_password: password }
    : esito === 'rejected' ? { nota: [risposta.motivo, risposta.nota].filter(Boolean).join(' — ') } : null;
  const ferma = (si) => riga.querySelectorAll('button').forEach(b => { b.disabled = si; });
  ferma(true);
  const { error } = await adminProcessaRichiesta(r.id, esito, dati);
  if (error) { mostraStatus('Errore: ' + error.message, false); ferma(false); return; }

  mostraStatus('Richiesta aggiornata.', true);
  if (password) mostraPasswordNuova(nomeUtente(r.user_id), password);
  if (esito === 'approved' && r.type === 'photo_upload') {
    try {
      // riletta adesso: dall'elenco possono essere passate ore, e la foto può essere cambiata
      const { data: [media], error: nonLetta } = await adminUserMediaPerIds([r.payload.media_id]);
      if (nonLetta || !media) throw nonLetta || new Error('foto non trovata');
      await _copiaPubblica(media);
    } catch (e) {
      console.error('[admin] copia pubblica:', e);
      mostraStatus(`Approvata, ma la copia pubblica non è riuscita (${e.message}). Riprova con «Sincronizza copie pubbliche».`, false);
    }
  }
  caricaRichieste();
  caricaUtenti();
  caricaLogAdmin();
}

async function _copiaPubblica(media) {
  const { cartella } = RQ_FOTO[media.slot] || {};
  if (!cartella) return;
  const { data: foto, error } = await adminScaricaUserMedia(media.storage_path);
  if (error) throw error;
  const copia = await adminUploadImmaginiVisibili(`${cartella}/${media.user_id}/${media.binder_id}.png`, foto);
  if (copia.error) throw copia.error;
}

async function sincronizzaCopiePubbliche(pulsante) {
  if (!await adminDialog({ titolo: 'Sincronizzare le copie pubbliche?', testo: 'Ricrea le copie pubbliche di TUTTE le foto già approvate (retro carta + copertine). Può richiedere qualche secondo per ogni foto.', conferma: 'Sincronizza' })) return;
  const prima = pulsante.textContent;
  pulsante.disabled = true;
  pulsante.textContent = '⏳ Sincronizzazione…';
  const { data, error } = await adminMediaApprovatiDaSincronizzare();
  let fallite = 0;
  for (const media of data || []) {
    try { await _copiaPubblica(media); }
    catch (e) { console.error('[admin] copia pubblica di', media.id, e); fallite++; }
  }
  pulsante.disabled = false;
  pulsante.textContent = prima;
  if (error) mostraStatus('Errore: ' + error.message, false);
  else mostraStatus(`Copie riuscite: ${data.length - fallite}${fallite ? `, non riuscite: ${fallite} (vedi console)` : ''}.`, !fallite);
}

function esportaRichieste() {
  if (!_richieste.length) { mostraStatus('Nessun dato da esportare con i filtri attuali.', false); return; }
  scaricaCsv(`richieste_bindex_${giornoISO()}.csv`, [['Data richiesta', 'Tipo', 'Utente', 'Stato', 'Nuovo nome', 'Nota admin', 'Data revisione'],
    ..._richieste.map(r => [fmtData(r.created_at), _richiestaNome(r), nomeUtente(r.user_id), RQ_STATI[r.status],
      r.payload?.nuovo_username || r.payload?.nome_proposto, r.admin_note, r.reviewed_at && fmtData(r.reviewed_at)])]);
}

async function archiviaRichieste() {
  const ids = _richieste.filter(r => r.status !== 'pending').map(r => r.id);
  if (!ids.length) { mostraStatus('Nessuna richiesta già gestita da archiviare con i filtri attuali.', false); return; }
  if (!await adminDialog({ titolo: 'Archiviare le richieste gestite?', testo: `Richieste già gestite, secondo i filtri attuali: ${ids.length}. Non si vedranno più nel pannello, ma restano nel database. Non è reversibile da qui.`, conferma: 'Archivia', pericolo: true })) return;
  const { error } = await adminArchiviaRichieste(ids);
  if (error) mostraStatus('Errore: ' + error.message, false);
  else {
    await adminRegistraAzione('richieste_archiviate', null, { count: ids.length });
    mostraStatus(`Richieste archiviate: ${ids.length}.`, true);
  }
  caricaRichieste();
  caricaLogAdmin();
}

// «Oggi», «Ultimi 7gg», «Questo mese».
function richiestePeriodo(quale) {
  const oggi = new Date(), dal = new Date();
  if (quale === '7g') dal.setDate(dal.getDate() - 6);
  if (quale === 'mese') dal.setDate(1);
  _richiesteFiltro('DataDa').value = giornoISO(dal);
  _richiesteFiltro('DataA').value = giornoISO(oggi);
  caricaRichieste();
}

function richiesteSenzaFiltri() {
  for (const nome of ['Tipo', 'Utente', 'Stato']) _richiesteFiltro(nome).value = 'all';
  for (const nome of ['DataDa', 'DataA']) _richiesteFiltro(nome).value = '';
  caricaRichieste();
}

registraAzioni({
  richiesteFiltra: () => caricaRichieste(),
  richiestePeriodo: (quale) => richiestePeriodo(quale),
  richiesteSenzaFiltri: () => richiesteSenzaFiltri(),
  richiesteNascondiGestite: (_, pulsante) => {
    _nascondiGiaGestite = !_nascondiGiaGestite;
    pulsante.textContent = _nascondiGiaGestite ? '👁️ Mostra tutte' : '🙈 Nascondi già gestite';
    renderRichieste();
  },
  richiestaApriFoto: (_, img) => window.open(img.src, '_blank', 'noopener'),
  richiestaDecidi: (esito, pulsante) => richiestaDecidi(esito, pulsante),
  esportaRichieste: () => esportaRichieste(),
  archiviaRichieste: () => archiviaRichieste(),
  sincronizzaCopiePubbliche: (_, pulsante) => sincronizzaCopiePubbliche(pulsante),
});

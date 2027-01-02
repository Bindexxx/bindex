// Admin, Utenti: elenco, ruoli, dettaglio (ban, password, eliminazione).

document.getElementById('modal-close').addEventListener('click', () => modalBackdrop.style.display = 'none');
modalBackdrop.addEventListener('click', (e) => { if (e.target === modalBackdrop) modalBackdrop.style.display = 'none'; });

let _estPc = [];
let _estUltima = null;
let _estMinima = null;

async function caricaUtenti() {
  const { data, error } = await adminListaUtenti();
  if (error) { document.getElementById('utenti-list').innerHTML = `<div class="empty-state">Errore: ${escapeHtml(error.message)}</div>`; return; }
  ultimaListaUtenti = data;
  renderUtenti();

  const filtro = _richiesteFiltro('Utente'), scelto = filtro.value;
  filtro.innerHTML = '<option value="all">Tutti gli utenti</option>' + [...data].sort((a, b) => nomeUtente(a.id).localeCompare(nomeUtente(b.id)))
    .map(u => `<option value="${u.id}">${escapeHtml(nomeUtente(u.id))}</option>`).join('');
  filtro.value = data.some(u => u.id === scelto) ? scelto : 'all';
}

// Il nome di un utente, o l'inizio del suo id se non c'è più.
function nomeUtente(id) {
  return ultimaListaUtenti.find(u => u.id === id)?.username || (id ? id.slice(0, 8) + '…' : '—');
}

async function caricaPcEstensione() {
  const [pc, minima, ultima] = await Promise.all([adminDispositiviEstensione(), adminVersioneMinimaEstensione(), adminUltimaVersioneEstensione()]);
  if (pc.error) console.error('[admin] PC dell\'estensione:', pc.error.message);
  _estPc = pc.data || [];
  _estMinima = minima.data ? minima.data.valore : null;
  _estUltima = ultima;
  renderRiepilogoEstensione(!!pc.error);
  renderUtenti();
}

function _estConfronta(a, b) {
  const pa = String(a).split('.').map(Number), pb = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] || 0, y = pb[i] || 0;
    if (x !== y) return x > y ? 1 : -1;
  }
  return 0;
}

function _estStatoPc(versione) {
  if (_estMinima && _estConfronta(versione, _estMinima) < 0) return { cls: 'bloccata', label: 'bloccata, deve aggiornare' };
  if (_estUltima && _estConfronta(versione, _estUltima) < 0) return { cls: 'vecchia', label: 'da aggiornare' };
  return { cls: 'ok', label: 'aggiornata' };
}

function _estQuando(d) {
  const min = Math.round((Date.now() - new Date(d).getTime()) / 60000);
  if (min < 2) return 'adesso';
  if (min < 60) return min + ' min fa';
  if (min < 48 * 60) return Math.round(min / 60) + ' h fa';
  return Math.round(min / 1440) + ' giorni fa';
}

function renderRiepilogoEstensione(errore) {
  const el = document.getElementById('utenti-estensione');
  if (errore) { el.innerHTML = '<span>Estensione: non riesco a leggere i PC.</span>'; return; }
  const daAggiornare = _estPc.filter(d => _estStatoPc(d.versione).cls !== 'ok').length;
  el.innerHTML = `
    <span>Estensione: ultima <b>${escapeHtml(_estUltima || '—')}</b></span>
    <span>minima <b>${escapeHtml(_estMinima || '—')}</b></span>
    <span><b>${_estPc.length}</b> PC${daAggiornare ? ` · <b style="color:var(--danger)">${daAggiornare}</b> da aggiornare` : ' · tutti aggiornati'}</span>`;
}

function _estPcUtenteHtml(userId) {
  const lista = _estPc.filter(d => d.owner_id === userId);
  if (!lista.length) return '';
  return '<div class="est-pc">' + lista.map(d => {
    const st = _estStatoPc(d.versione);
    return `<span class="${st.cls}" title="${escapeHtml(st.label)} · visto il ${escapeHtml(fmtData(d.visto_il))}">${escapeHtml(d.dispositivo)} · v${escapeHtml(d.versione)} · ${escapeHtml(_estQuando(d.visto_il))}</span>`;
  }).join('') + '</div>';
}

function statoUtente(u) {
  if (u.deleted_at) return { key: 'deleted', label: 'eliminato' };
  if (u.banned_until && new Date(u.banned_until) > new Date()) {
    return { key: 'banned', label: u.banned_until.startsWith('9999') ? 'ban per sempre' : 'bannato fino al ' + fmtData(u.banned_until) };
  }
  return { key: 'active', label: 'attivo' };
}

function renderUtenti() {
  const q = document.getElementById('utenti-search').value.trim().toLowerCase();
  const filtro = document.getElementById('utenti-filter').value;
  const passa = { all: () => true, admin: (u) => u.role === 'admin' }[filtro] || ((u) => statoUtente(u).key === filtro);
  const lista = ultimaListaUtenti.filter(u => (u.username || '').toLowerCase().includes(q) && passa(u));

  document.getElementById('utenti-list').innerHTML = lista.map(u => {
    const s = statoUtente(u);
    return `
    <div class="row">
      <div class="main clickable" data-clic="apriUtente" data-arg="${u.id}">
        <div class="name">${escapeHtml(u.username) || '(senza nome)'} <span class="badge ${u.role}">${u.role}</span> <span class="badge ${s.key}">${s.label}</span></div>
        <div class="meta mono">${u.id}</div>
        ${_estPcUtenteHtml(u.id)}
      </div>
      <button class="btn-small btn-toggle-role" data-clic="cambiaRuolo" data-arg="${u.id}">${u.role === 'admin' ? 'Rendi utente' : 'Rendi admin'}</button>
    </div>`;
  }).join('') || '<div class="empty-state">Nessun utente trovato.</div>';
}

async function cambiaRuolo(id, pulsante) {
  const u = ultimaListaUtenti.find(x => x.id === id), ruolo = u.role === 'admin' ? 'user' : 'admin';
  if (!await adminDialog({ titolo: 'Cambiare ruolo?', testo: `"${u.username}" diventerà "${ruolo}".` })) return;
  pulsante.disabled = true;
  const { error } = await adminCambiaRuolo(id, ruolo);
  if (error) { mostraStatus('Errore: ' + error.message, false); pulsante.disabled = false; return; }
  await adminRegistraAzione('role_change', id, { nuovo_ruolo: ruolo });
  mostraStatus('Ruolo aggiornato.', true);
  caricaUtenti();
  caricaLogAdmin();
}

document.getElementById('utenti-search').addEventListener('input', renderUtenti);
document.getElementById('utenti-filter').addEventListener('change', renderUtenti);

async function apriModaleUtente(userId) {
  const u = ultimaListaUtenti.find(x => x.id === userId);
  if (!u) return;
  document.getElementById('modal-username').textContent = u.username || '(senza nome)';
  renderModaleBody(u);
  modalBackdrop.style.display = 'flex';
  // Presi prima di aspettare: se intanto si apre un altro utente, questi non sono più nella pagina.
  const logCont = document.getElementById('modal-activity-log');
  const chatCheck = document.getElementById('chat-minorenne-check');

  const { data: log, error: errL } = await adminActivityLog(userId, 30);
  logCont.innerHTML = errL ? `<div class="empty-state">Errore: ${escapeHtml(errL.message)}</div>`
    : log.map(l => `<div class="log-line">${escapeHtml(l.action)} <span class="lmeta">— ${escapeHtml(l.source)} · ${fmtData(l.created_at)}</span></div>`).join('')
      || '<div class="empty-state">Nessuna attività registrata.</div>';

  const { data: restrizione, error: errR } = await adminChatRestrizioneGet(userId);
  if (errR) { console.error('apriModaleUtente: errore lettura restrizione chat:', errR.message); return; }
  chatCheck.checked = !!(restrizione && restrizione.minorenne);
  chatCheck.disabled = false;
  chatCheck.addEventListener('change', async () => {
    chatCheck.disabled = true;
    const nuovoValore = chatCheck.checked;
    const azione = nuovoValore ? 'marcare' : 'togliere il segno da';
    if (!await adminDialog({ titolo: 'Utente minorenne', testo: `Confermi di voler ${azione} "${u.username}" come minorenne? ${nuovoValore ? 'La chat diventerà non disponibile per questo account (sia in invio che in ricezione).' : 'La chat torna disponibile per questo account.'}`, conferma: 'Conferma' })) {
      chatCheck.checked = !nuovoValore;
      chatCheck.disabled = false;
      return;
    }
    const { error } = await adminChatImpostaMinorenne(userId, nuovoValore);
    if (error) {
      mostraStatus('Errore: ' + error.message, false);
      chatCheck.checked = !nuovoValore;
    } else {
      await adminRegistraAzione('chat_minorenne_change', userId, { minorenne: nuovoValore });
      mostraStatus(nuovoValore ? 'Utente marcato come minorenne — chat bloccata.' : 'Segno di minorenne rimosso — chat riabilitata.', true);
    }
    chatCheck.disabled = false;
  });
}

// Quello che cambia dopo un ban, uno sban o un'eliminazione: il resto della scheda, con quello che stai scrivendo, resta.
function _modaleStato(u) {
  const s = statoUtente(u);
  document.getElementById('modal-stato').innerHTML = `<span class="badge ${s.key}">${s.label}</span> <span class="badge ${u.role}">${u.role}</span>`;
  const pulsante = (azione) => modalBody.querySelector(`[data-act="${azione}"]`);
  pulsante('unban').disabled = s.key !== 'banned';
  pulsante('restore').hidden = s.key !== 'deleted';
  pulsante('soft-delete').hidden = s.key === 'deleted';
}

function renderModaleBody(u) {
  modalBody.innerHTML = `
    <div class="section-title">Stato</div>
    <div id="modal-stato"></div>

    <div class="section-title">Dati anagrafici (facoltativi, solo admin)</div>
    <div style="display:flex;flex-direction:column;gap:9px;">
      <div>
        <label for="anag-nome" style="margin:0 0 3px;">Nome reale</label>
        <input type="text" id="anag-nome" value="${escapeHtml(u.nome_reale)}" placeholder="—">
      </div>
      <div>
        <label for="anag-cognome" style="margin:0 0 3px;">Cognome reale</label>
        <input type="text" id="anag-cognome" value="${escapeHtml(u.cognome_reale)}" placeholder="—">
      </div>
      <div>
        <label for="anag-telefono" style="margin:0 0 3px;">Telefono</label>
        <input type="text" id="anag-telefono" value="${escapeHtml(u.telefono)}" placeholder="—">
      </div>
      <div>
        <label for="anag-email" style="margin:0 0 3px;">Email di contatto <span style="font-weight:400;text-transform:none;">(mai usata per l'accesso al sito)</span></label>
        <input type="text" id="anag-email" value="${escapeHtml(u.email_contatto)}" placeholder="—">
      </div>
      <button class="btn-small btn-toggle-role" data-act="salva-anagrafica" style="align-self:flex-start;">💾 Salva dati anagrafici</button>
    </div>

    <div class="section-title">Chat — restrizioni d'uso</div>
    <div class="action-grid">
      <label style="display:flex;align-items:center;gap:0.5rem;font-weight:600;cursor:pointer;">
        <input type="checkbox" id="chat-minorenne-check" style="width:auto;" disabled>
        Utente minorenne — chat non disponibile
      </label>
    </div>

    <div class="section-title">Ban</div>
    <div class="action-grid">
      <div class="ban-rapidi">
        <button class="btn-small btn-ghost" data-act="ban-1">1 giorno</button>
        <button class="btn-small btn-ghost" data-act="ban-7">7 giorni</button>
        <button class="btn-small btn-ghost" data-act="ban-30">30 giorni</button>
      </div>
      <div class="inline-form">
        <input type="number" id="ban-giorni" min="1" placeholder="gg" value="7">
        <button class="btn-small btn-ghost" data-act="ban-temp">Altro (giorni)</button>
      </div>
      <button class="btn-small btn-danger" data-act="ban-perma">Ban per sempre</button>
      <button class="btn-small btn-approve" data-act="unban">Sban</button>
    </div>

    <div class="section-title">Password</div>
    <button class="btn-small btn-toggle-role" data-act="reset-pw">Genera e reimposta password</button>

    <div class="section-title">Account</div>
    <div class="action-grid">
      <button class="btn-small btn-approve" data-act="restore">Ripristina account</button>
      <button class="btn-small btn-danger" data-act="soft-delete">Elimina account (soft)</button>
      <button class="btn-small btn-ghost" data-act="revoke">Revoca sessioni ora</button>
    </div>

    <div class="section-title">Zona pericolosa</div>
    <div class="danger-box">
      <p>⚠️ Hard delete: cancella DEFINITIVAMENTE l'account, tutti i dati collegati e le foto. Azione irreversibile — usala solo per ripulire account di test.</p>
      <button class="btn-small btn-danger" data-act="hard-delete">🗑 Hard delete</button>
    </div>

    <div class="section-title">Log attività (sito + estensione)</div>
    <div id="modal-activity-log"><div class="empty-state">Caricamento…</div></div>
  `;

  _modaleStato(u);
  modalBody.querySelectorAll('[data-act]').forEach(btn => {
    btn.addEventListener('click', () => unoPerVolta('utente', () => gestisciAzioneUtente(u, btn)));
  });
}

// Foto e copertine stanno nello Storage: si tolgono prima dell'account, a gruppi, finché l'elenco è vuoto.
async function _eliminaFileUtente(userId) {
  for (;;) {
    const { data, error } = await adminFileUtente(userId);
    if (error) throw error.code === 'PGRST202' ? new Error('prima lancia lo script 210 in Supabase. L\'account non è stato toccato.') : error;
    if (!data.length) return;
    let tolti = 0;
    for (const bucket of new Set(data.map(f => f.bucket))) {
      const r = await adminEliminaFile(bucket, data.filter(f => f.bucket === bucket).map(f => f.percorso));
      if (r.error) throw r.error;
      tolti += r.data.length;
    }
    if (!tolti) throw new Error('le foto di questo utente non si eliminano. L\'account non è stato toccato.');
  }
}

// Le azioni della scheda: che cosa chiedono prima (se c'è un titolo; con «scrivi» anche il nome dell'utente), che cosa
// fanno e che cosa dicono dopo.
const _banDi = (giorni) => ({
  titolo: 'Bannare?', testo: (u) => `"${u.username}" sarà bannato per ${giorni === 1 ? 'un giorno' : `${giorni} giorni`}.`, conferma: 'Banna', pericolo: true,
  fai: (u) => adminBanUtente(u.id, new Date(Date.now() + giorni * 86400000).toISOString(), `Ban temporaneo (${giorni} giorni)`), fatto: 'Utente bannato.',
});
const AZIONI_UTENTE = {
  'ban-1': _banDi(1),
  'ban-7': _banDi(7),
  'ban-30': _banDi(30),
  'ban-perma': {
    titolo: 'Ban per sempre?', testo: (u) => `"${u.username}" resterà bloccato finché non lo sbanni tu.`, conferma: 'Banna per sempre', pericolo: true,
    fai: (u) => adminBanUtente(u.id, '9999-12-31T23:59:59Z', 'Perma-ban'), fatto: 'Utente perma-bannato.',
  },
  unban: { fai: (u) => adminSbannaUtente(u.id), fatto: 'Ban rimosso.' },
  revoke: {
    titolo: 'Chiudere le sessioni?', testo: (u) => `Tutte le sessioni attive di "${u.username}" verranno chiuse.`, conferma: 'Chiudi sessioni',
    fai: (u) => adminRevocaSessioni(u.id), fatto: 'Sessioni revocate.',
  },
  'soft-delete': {
    titolo: 'Eliminare l\'account?', testo: (u) => `L'account "${u.username}" viene disattivato. È reversibile con "Ripristina".`, conferma: 'Elimina', pericolo: true,
    fai: (u) => adminSoftDeleteUtente(u.id), fatto: 'Account eliminato (soft).',
  },
  restore: { fai: (u) => adminRipristinaUtente(u.id), fatto: 'Account ripristinato.' },
  'reset-pw': {
    fai: async (u) => {
      const password = generaPassword(), esito = await adminResetPassword(u.id, password);
      if (!esito.error) mostraPasswordNuova(u.username, password);
      return esito;
    },
    fatto: 'Password reimpostata.',
  },
  'salva-anagrafica': { fai: _salvaAnagrafica, fatto: 'Dati anagrafici salvati.' },
  'hard-delete': {
    titolo: '⚠️ Cancellazione definitiva', testo: (u) => `Cancella DEFINITIVAMENTE l'account "${u.username}", tutti i suoi dati e le sue foto. Non si può annullare.`, conferma: 'Cancella per sempre', pericolo: true,
    fai: async (u) => {
      mostraStatus('Cancello le foto e l\'account…', true);
      await _eliminaFileUtente(u.id);
      const esito = await adminHardDeleteUtente(u.id);
      if (!esito.error) modalBackdrop.style.display = 'none';
      return esito;
    },
    scrivi: true, fatto: 'Account cancellato definitivamente.',
  },
};

async function _salvaAnagrafica(u) {
  const campo = (id) => document.getElementById(id).value.trim() || null;
  const dati = { nome_reale: campo('anag-nome'), cognome_reale: campo('anag-cognome'), telefono: campo('anag-telefono'), email_contatto: campo('anag-email') };
  const esito = await adminAggiornaAnagrafica(u.id, dati);
  // nel Registro solo quali dati sono cambiati, non i valori
  if (!esito.error) await adminRegistraAzione('anagrafica_update', u.id, { campi: Object.keys(dati).filter(k => (dati[k] || '') !== (u[k] || '')) });
  return esito;
}

async function gestisciAzioneUtente(u, pulsante) {
  let azione = AZIONI_UTENTE[pulsante.dataset.act];
  if (!azione) {                                          // «Altro (giorni)»
    const giorni = parseInt(document.getElementById('ban-giorni').value, 10);
    if (!(giorni > 0)) { mostraStatus('Inserisci un numero di giorni valido.', false); return; }
    azione = _banDi(giorni);
  }
  if (azione.titolo && !await adminDialog({ ...azione, testo: azione.testo(u), scriviPerConfermare: azione.scrivi && u.username })) return;
  try {
    const { error } = await azione.fai(u);
    if (error) throw error;
    mostraStatus(azione.fatto, true);
  } catch (err) {
    mostraStatus('Errore: ' + (err.message || err), false);
    return;
  }
  caricaLogAdmin();
  await caricaUtenti();
  Object.assign(u, ultimaListaUtenti.find(x => x.id === u.id));
  if (pulsante.isConnected) _modaleStato(u);              // se intanto non hai aperto un altro utente
}

registraAzioni({
  apriUtente: (id) => apriModaleUtente(id),
  cambiaRuolo: (id, pulsante) => cambiaRuolo(id, pulsante),
});

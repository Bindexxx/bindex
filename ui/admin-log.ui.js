// Admin, Registro: le azioni degli admin in frasi leggibili.

const LOG_ULTIME = 200;
// Il nome dell'azione (nel filtro) e la frase: «capo ha …».
const LOG_AZIONI = {
  role_change: ['Cambio ruolo', (chi, d) => `ha reso ${d.nuovo_ruolo === 'admin' ? 'admin' : 'utente normale'} ${chi}`],
  ban: ['Ban', (chi, d) => `ha bannato ${chi}${d.until && !String(d.until).startsWith('9999') ? ' fino al ' + fmtData(d.until) : ' per sempre'}`],
  unban: ['Ban tolto', (chi) => `ha tolto il ban a ${chi}`],
  revoke_sessions: ['Sessioni chiuse', (chi) => `ha chiuso le sessioni di ${chi}`],
  soft_delete: ['Account eliminato', (chi) => `ha eliminato l'account di ${chi}`],
  restore: ['Account ripristinato', (chi) => `ha ripristinato l'account di ${chi}`],
  reset_password: ['Password reimpostata', (chi) => `ha reimpostato la password di ${chi}`],
  hard_delete: ['Account cancellato', (chi) => `ha cancellato definitivamente ${chi || 'un account'}`],
  anagrafica_update: ['Dati anagrafici', (chi) => `ha aggiornato i dati anagrafici di ${chi}`],
  chat_minorenne_change: ['Utente minorenne', (chi, d) => `ha ${d.minorenne ? 'segnato come minorenne' : 'tolto il segno di minorenne a'} ${chi}`],
  shop_ritira: ['Articolo ritirato', (_, d) => `ha ritirato un articolo dallo Shop${d.rimborsati != null ? ` (rimborsat${d.rimborsati === 1 ? 'a 1 persona' : `e ${d.rimborsati} persone`})` : ''}`],
  request_approved: ['Richiesta approvata', (chi, d) => `ha approvato «${_richiestaNome(d)}» di ${chi}`],
  request_rejected: ['Richiesta rifiutata', (chi, d) => `ha rifiutato «${_richiestaNome(d)}» di ${chi}`],
  richieste_archiviate: ['Richieste archiviate', (_, d) => `ha archiviato ${numeroDi(d.count, 'richiesta gestita', 'richieste gestite')}`],
  segnalazione_gestita: ['Segnalazione gestita', (chi) => `ha segnato ${chi ? 'gestita una segnalazione di ' + chi : 'gestito un errore del sito'}`],
  segnalazione_riaperta: ['Segnalazione riaperta', (chi) => `ha riaperto ${chi ? 'una segnalazione di ' + chi : 'un errore del sito'}`],
};
let _logAdminRighe = [];

function _fraseRegistro(r) {
  const di = r.target_user_id && nomeUtente(r.target_user_id), azione = LOG_AZIONI[r.action];
  return `${nomeUtente(r.admin_id)} ${azione ? azione[1](di, r.details || {}) : r.action + (di ? ` (${di})` : '')}`;
}

async function caricaLogAdmin() {
  const { data, error } = await adminLogAudit(LOG_ULTIME);
  if (error) { document.getElementById('logadmin-list').innerHTML = `<div class="empty-state">Errore: ${escapeHtml(error.message)}</div>`; return; }
  _logAdminRighe = data;

  const sel = document.getElementById('logadmin-filtro'), scelta = sel.value;
  const azioni = [...new Set(data.map(r => r.action))].map(a => [a, LOG_AZIONI[a]?.[0] || a]).sort((a, b) => a[1].localeCompare(b[1]));
  sel.innerHTML = '<option value="all">Tutte le azioni</option>' + azioni.map(([a, nome]) => `<option value="${escapeHtml(a)}">${escapeHtml(nome)}</option>`).join('');
  sel.value = azioni.some(([a]) => a === scelta) ? scelta : 'all';
  renderLogAdmin();
}

const _logAdminFiltra = (righe, filtro = document.getElementById('logadmin-filtro').value) => righe.filter(r => filtro === 'all' || r.action === filtro);

function renderLogAdmin() {
  document.getElementById('logadmin-list').innerHTML = _logAdminFiltra(_logAdminRighe).map(r => `
    <div class="row">
      <div class="main">
        <div class="name">${escapeHtml(_fraseRegistro(r))}</div>
        <div class="meta">${fmtData(r.created_at)}</div>
      </div>
    </div>`).join('') + (_logAdminRighe.length === LOG_ULTIME ? `<div class="empty-state">Qui ci sono le ultime ${LOG_ULTIME} azioni: «Esporta» le prende tutte.</div>` : '')
    || '<div class="empty-state">Nessuna azione registrata.</div>';
}

async function esportaLogAdmin() {
  const { data, error } = await adminLogAuditTutto();
  if (error) { mostraStatus('Errore: ' + error.message, false); return; }
  const righe = _logAdminFiltra(data);
  if (!righe.length) { mostraStatus('Nessuna azione da esportare.', false); return; }
  scaricaCsv(`registro_admin_${giornoISO()}.csv`, [['Data', 'Azione', 'Codice', 'Dettagli'],
    ...righe.map(r => [fmtData(r.created_at), _fraseRegistro(r), r.action, r.details && JSON.stringify(r.details)])]);
}

registraAzioni({ renderLogAdmin: () => renderLogAdmin(), esportaLogAdmin: () => esportaLogAdmin() });

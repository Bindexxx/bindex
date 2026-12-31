// Copie offerte in Scambio e copie spostate dai Doppioni (31/12/2026): index.html vero in Chromium, database finto in memoria.
//   - carte: divide il DB in un colpo solo (sql/224); due tocchi veloci su «Salva» mandano una richiesta sola; se il DB
//     rifiuta perché le copie sono cambiate si legge il motivo e la pagina si aggiorna;
//   - sealed: non si offrono più pezzi di quelli che si hanno; togliendo un prodotto da uno scaffale normale resta in Scambio;
//   - Doppioni: non si propone il posto in cui le copie sono già, una location che va in Scambio da sola non perde
//     l'offerta, un sealed spostato lascia lo scaffale di prima.
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const { IO, carta, lancia, apriSito } = require('./lib/sito-finto');
const { controlla, uguale, chiudi } = require('./lib/verifica');

const SCAMBIO = 'b1', MIO = 'b2', S_SCAMBIO = 's1', VETRINA = 's2', ARMADIO = 's3';
const nuovo = () => ({
  binders: [{ id: SCAMBIO, tipo: 'scambio', nome: 'Scambio' }, { id: MIO, tipo: 'extra', nome: 'Il mio binder' }].map(b => ({ owner_id: IO.id, stato_pubblicazione: 'privato', ...b })),
  scaffali: [{ id: S_SCAMBIO, tipo: 'scambio', nome: 'Scambio' }, { id: VETRINA, tipo: 'vetrina', nome: 'Vetrina' }, { id: ARMADIO, tipo: 'libero', nome: 'Armadio' }].map(s => ({ owner_id: IO.id, stato_pubblicazione: 'privato', ...s })),
  location: [{ nome: 'Album', scambio_automatico: false }, { nome: 'Fiera', scambio_automatico: true }].map(l => ({ owner_id: IO.id, tipo: 'carta', ...l })),
  carte: [carta(1, { qty: 4 }), carta(2, { qty: 3 }), carta(3, { qty: 2 }), carta(4, { qty: 3 }), carta(5, { qty: 2 })],
  binder_carte: [2, 4, 5].map(i => ({ owner_id: IO.id, binder_id: SCAMBIO, carta_id: carta(i).id, quantita_offerta: i === 5 ? 2 : 3 })),
  prodotti_sealed: [['p1', 'ETB', 2], ['p2', 'Bustina', 1], ['p3', 'Box', 4]].map(([id, nome, qty]) => ({ id, nome, qty, owner_id: IO.id, stato: 'collezione', prezzo: 10, created_at: new Date().toISOString() })),
  scaffale_prodotti: [['p2', S_SCAMBIO, 1], ['p2', VETRINA, 0], ['p3', VETRINA, 0]].map(([prodotto_id, scaffale_id, quantita_offerta]) => ({ owner_id: IO.id, prodotto_id, scaffale_id, quantita_offerta })),
});

// Le tabelle in memoria: filtri eq. e neq., inserire (anche sopra una riga uguale), cambiare, cancellare.
function tabella(db, nome) {
  return (url, req) => {
    const q = [...url.searchParams], righe = db[nome];
    const trovata = (r) => q.every(([k, v]) => { const m = /^(eq|neq)\.(.*)$/.exec(v); return !m || (String(r[k]) === m[2]) === (m[1] === 'eq'); });
    if (req.method() === 'POST') {
      const chiavi = (url.searchParams.get('on_conflict') || '').split(',').filter(Boolean);
      return [].concat(req.postDataJSON()).map(r => {
        const uguale = chiavi.length && righe.find(x => chiavi.every(k => x[k] === r[k]));
        if (uguale) return Object.assign(uguale, r);
        righe.push(r = { id: 'n' + righe.length, ...r });
        return r;
      });
    }
    if (req.method() === 'PATCH') righe.filter(trovata).forEach(r => Object.assign(r, req.postDataJSON()));
    if (req.method() === 'DELETE') db[nome] = righe.filter(r => !trovata(r));
    return db[nome].filter(trovata);
  };
}

// Le due funzioni di sql/224, quel tanto che serve al sito.
function dividi(db, dove, id, quantita, viste) {
  const r = db[dove].find(x => x.id === id);
  if (r.qty !== viste) return null;
  r.qty -= quantita;
  db[dove].push({ ...r, id: `${id}-${db[dove].length}`, qty: quantita });
  return db[dove][db[dove].length - 1].id;
}
function offri(db, { p_carta_id: id, p_quantita: n, p_copie_viste: viste }) {
  const r = db.carte.find(x => x.id === id), offerta = db.binder_carte.find(b => b.binder_id === SCAMBIO && b.carta_id === id);
  if (r.qty !== viste) return null;
  if (n < viste && offerta) { dividi(db, 'carte', id, viste - n, viste); offerta.quantita_offerta = n; return id; }
  const dove = n < viste ? dividi(db, 'carte', id, n, viste) : id;
  db.binder_carte.push({ owner_id: IO.id, binder_id: SCAMBIO, carta_id: dove, quantita_offerta: n });
  return dove;
}

(async () => {
  const browser = await lancia();
  const db = nuovo(), rpc = [];
  const risposte = Object.fromEntries(Object.keys(db).map(t => [t, tabella(db, t)]));
  const { pg, errori } = await apriSito(browser, 'index.html', { dentro: true, risposte,
    prepara: (cx) => cx.route(/\/rpc\/(scambio_offri_carta|dividi_copie)$/, async (r) => {
      const req = r.request();
      const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
      if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
      const dati = req.postDataJSON(), nome = req.url().split('/').pop();
      rpc.push([nome === 'dividi_copie' ? 'dividi' : 'offri', dati.p_tipo || 'carta', dati.p_quantita, dati.p_copie_viste]);
      await new Promise(ok => setTimeout(ok, 150));
      const id = nome === 'dividi_copie' ? dividi(db, dati.p_tipo === 'carta' ? 'carte' : 'prodotti_sealed', dati.p_id, dati.p_quantita, dati.p_copie_viste) : offri(db, dati);
      return id ? r.fulfill({ contentType: 'application/json', headers: h, body: JSON.stringify(id) })
        : r.fulfill({ status: 400, contentType: 'application/json', headers: h, body: JSON.stringify({ code: 'P0001', message: 'nel frattempo le copie sono cambiate, riprova' }) });
    }) });
  await pg.waitForFunction(() => typeof carteReali !== 'undefined' && carteReali.length === 5 && !!_binderScambioId, null, { timeout: 15000 });
  const fermo = () => pg.waitForFunction(() => !_lavoriInCorso.size && !_caricamentoCarteInCorso, null, { timeout: 10000 });
  const righe = (i) => db.carte.filter(c => c.nome === `Carta ${i}`).map(c => `${c.qty}/${(db.binder_carte.find(b => b.binder_id === SCAMBIO && b.carta_id === c.id) || {}).quantita_offerta ?? '-'}`).sort().join(' ');
  const avvisi = () => pg.evaluate(() => [...document.querySelectorAll('.avviso-bolla, .avviso')].map(a => a.textContent.trim()).join(' | '));
  const id = (i) => carta(i).id;

  // ── Carte
  await pg.evaluate((c) => { apriModaleQuantitaScambio(c); document.getElementById('scambioQuantitaInput').value = '1'; const b = document.querySelector('#scambioQuantitaModal .btn-main'); b.click(); b.click(); confermaQuantitaScambio(); apriModaleQuantitaScambio(c); }, id(1));
  uguale('mentre salva la finestra è chiusa e non si riapre', await pg.evaluate(() => document.getElementById('scambioQuantitaModal').style.display), 'none');
  await fermo();
  uguale('due tocchi veloci su Salva: una richiesta sola, con le copie viste', rpc.splice(0), [['offri', 'carta', 1, 4]]);
  uguale('4 copie, 1 offerta: ne restano 3 fuori', righe(1), '1/1 3/-');
  controlla('…e un messaggio lo spiega', /In Scambio: 1\. Le altre 3 copie restano in Collezione/.test(await avvisi()), await avvisi());
  uguale('la pagina vede le due righe', await pg.evaluate(() => carteReali.filter(c => c.name === 'Carta 1').map(c => [c.qty, _quantitaOfferteScambio[c.id] ?? null])), [[3, null], [1, 1]]);

  await pg.evaluate((c) => { apriModaleQuantitaScambio(c); document.getElementById('scambioQuantitaInput').value = '1'; confermaQuantitaScambio(); }, id(2));
  await fermo();
  uguale('da 3 offerte a 1', [rpc.splice(0), righe(2)], [[['offri', 'carta', 1, 3]], '1/1 2/-']);

  db.carte.find(c => c.id === id(3)).qty = 5;
  await pg.evaluate((c) => { apriModaleQuantitaScambio(c); confermaQuantitaScambio(); }, id(3));
  await fermo();
  controlla('copie cambiate da un altro dispositivo: lo dice', /Offerta non salvata: nel frattempo le copie sono cambiate/.test(await avvisi()), await avvisi());
  uguale('…e la pagina le rilegge', await pg.evaluate((c) => carteReali.find(x => x.id === c).qty, id(3)), 5);
  rpc.length = 0;

  // ── Sealed
  await pg.evaluate(() => apriPaginaScaffali());
  await pg.evaluate(() => { apriModaleQuantitaScambioSealed('p1'); document.getElementById('scambioSealedQuantitaInput').value = '50'; confermaQuantitaScambioSealed(); });
  await fermo();
  uguale('sealed: 50 pezzi offerti avendone 2', [db.scaffale_prodotti.find(r => r.prodotto_id === 'p1').quantita_offerta, await pg.evaluate(() => _quantitaOfferteScambioSealed.p1)], [2, 2]);
  await pg.evaluate(async (s) => { await apriScaffaleDettaglio(s); await rimuoviProdottoDaScaffaleAttivo('p2'); }, VETRINA);
  uguale('tolto da uno scaffale normale: è ancora in Scambio', [db.scaffale_prodotti.filter(r => r.prodotto_id === 'p2').map(r => r.scaffale_id), await pg.evaluate(() => _quantitaOfferteScambioSealed.p2)], [[S_SCAMBIO], 1]);

  // ── Doppioni: apre il gruppo, sceglie da dove, quante e la destinazione; restituisce le destinazioni proposte
  const sposta = async (modalita, nome, daDove, quante, dove) => pg.evaluate(async ([modalita, nome, daDove, quante, dove]) => {
    _doppioniModalita = modalita;
    _doppioniGruppiCarte = _doppioniRaggruppaCarte();
    _doppioniGruppiBox = _doppioniRaggruppaBox();
    await _doppioniApriDettaglio((modalita === 'carte' ? _doppioniGruppiCarte : _doppioniGruppiBox).findIndex(g => g.nome === nome));
    _doppioniSelezionaSorgente(_doppioniPosizioniRaggruppateCorrenti.findIndex(p => p.etichetta === daDove));
    document.getElementById('doppioniQuantitaSposta').value = quante;
    await _doppioniMostraDestinazioni();
    const proposte = _doppioniOpzioniDestinazioneCorrenti.map(o => o.etichetta);
    await _doppioniConfermaSposta(proposte.indexOf(dove), quante);
    return proposte;
  }, [modalita, nome, daDove, quante, dove]);
  await pg.evaluate(async () => { document.getElementById('doppioni').classList.add('active'); await renderPaginaDoppioni(); });

  uguale('Doppioni: dallo Scambio non si propone lo Scambio', await sposta('carte', 'Carta 4', 'In Scambio', 1, 'Album'), ['Album', 'Fiera']);
  uguale('…e 1 copia su 3 esce in una riga nuova', [rpc.splice(0), db.carte.filter(c => c.nome === 'Carta 4').map(c => c.qty).sort()], [[['dividi', 'carta', 1, 3]], [1, 2]]);
  await sposta('carte', 'Carta 5', 'In Scambio', 2, 'Fiera');
  uguale('tutte in una location che va in Scambio da sola: l\'offerta resta', [rpc.splice(0), db.carte.find(c => c.id === id(5)).location, righe(5)], [[], 'Fiera', '2/2']);
  await sposta('carte', 'Carta 5', 'In Scambio', 2, 'Album');
  uguale('tutte in una location normale: esce dallo Scambio', [db.carte.find(c => c.id === id(5)).location, righe(5)], ['Album', '2/-']);

  uguale('sealed: non si propone lo scaffale in cui è', await sposta('box', 'Box', 'In "Vetrina"', 1, 'Armadio'), ['Scambio', 'Armadio']);
  const scaffaliBox = () => db.prodotti_sealed.filter(p => p.nome === 'Box').map(p => [p.qty, db.scaffale_prodotti.filter(r => r.prodotto_id === p.id).map(r => r.scaffale_id)]);
  uguale('1 pezzo su 4 passa sull\'altro scaffale', [rpc.splice(0), scaffaliBox()], [[['dividi', 'sealed', 1, 4]], [[3, [VETRINA]], [1, [ARMADIO]]]]);
  await sposta('box', 'Box', 'In "Vetrina"', 3, 'Armadio');
  uguale('tutti i pezzi: lasciano lo scaffale di prima', [rpc.splice(0), scaffaliBox()], [[], [[3, [ARMADIO]], [1, [ARMADIO]]]]);

  uguale('nessun errore nella pagina', errori, []);
  await browser.close();
  chiudi();
})().catch(e => { console.error(e); process.exit(1); });

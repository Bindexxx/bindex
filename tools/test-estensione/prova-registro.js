// Quello che si legge sullo schermo di un PC che lavora (dalla 5.89):
// - registro dei prezzi e della coda: importi e percentuali con la virgola, mai l'indirizzo della pagina al posto del motivo;
// - la nota salvata con la carta è solo quella scritta da chi l'ha aggiunta: reverse e prima edizione stanno nel link
//   (prima dipendeva da chi salvava: le sigle c'erano solo con l'app aperta);
// - il pulsante CSV scarica tutto il registro, diviso in colonne per Excel in italiano;
// - riquadro del gruppo: gli ordini in attesa sono quelli di carte, wishlist e sealed insieme.
const { creaAmbiente } = require('./lib/chrome-finto');
const { caricaPagina } = require('./lib/carica-pagina');
const { cartellaEstensione } = require('./lib/cartella-estensione');
const { controlla, uguale, chiudi } = require('./lib/verifica');

const attendi = (ms) => new Promise(r => setTimeout(r, ms));
const finche = async (vero) => { for (let i = 0; i < 400 && !vero(); i++) await attendi(10); return !!vero(); };
const Z = 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Silver-Tempest/Zubat-SIT103';
const STORE = () => ({ sliderDelayMinSec: 0, sliderDelayMaxSec: 0, sliderPausaOgni: 999, sliderRicontrollo: 1, aiutaGruppo: false, nomeDispositivo: 'PC-1', statoLoginCardmarket: { loggato: true, quando: Date.now() } });

// Preme il pulsante e restituisce { nome, byte, testo } del file scaricato
async function scarica(w, pulsante) {
  let file = null, nome = null;
  w.URL.createObjectURL = (b) => { file = b; return 'blob:finto'; };
  w.URL.revokeObjectURL = () => {};
  w.HTMLAnchorElement.prototype.click = function () { nome = this.download; };
  w.document.getElementById(pulsante).click();
  if (!file) return null;
  const letto = await new Promise((r) => { const f = new w.FileReader(); f.onload = () => r(Buffer.from(f.result)); f.readAsArrayBuffer(file); });
  return { nome, inizio: [...letto.subarray(0, 3)], righe: letto.subarray(3).toString('utf8').split('\r\n') };
}
const conData = (nome) => String(nome).replace(/\d{4}-\d\d-\d\d/, 'GIORNO');

(async () => {
  console.log('Estensione provata:', cartellaEstensione(), '\n');

  // ── pagina Prezzi ──
  {
    const env = creaAmbiente({ store: STORE(), inoltraA: [] });
    const { w, errori } = caricaPagina('popup.html', env, { accelera: 20 });
    await attendi(100);
    const righe = [['r1', 1, 1.5, 'Zubat'], ['r2', 1240.5, 1100, 'Charizard "ex"; base'], ['r3', 2, 2, 'Pikachu'], ['r4', '', 0.3, 'Mew'], ['r5', 1, 'N/D', 'Ditto']];
    let daDare = righe.slice();
    w.chiamaSupabase = async (azione, dati) => (azione !== 'leggi' ? { ok: true } : dati.soloConta ? { ok: true, totale: righe.length }
      : { ok: true, carte: daDare.splice(0, 3).map(([rigaSheet, prezzoPrecedente, , nome]) => ({ rigaSheet, nome, codice: 'SIT 103', prezzoPrecedente, urlBase: Z + '?x=' + rigaSheet, lingua: 'IT', condizione: 'NM', ownerId: 'u-me' })) });
    w.apriTabEAspettaPrezzo = async (url) => { const r = righe.find(x => url.includes('x=' + x[0])); return { prezzo: r[2], nomePagina: r[3], codicePagina: 'SIT 103', immagine: null }; };
    w.creaRitmoCardmarket = () => ({ attendi: async () => {}, fissa() {}, allunga() {} });
    env.store.ordinePendenteAutorun = { id: 'o1', tipo: 'controlla_prezzi', parametri: {}, creatoDa: 'u-me', messoIl: Date.now() };
    await w._eseguiOrdineDalSito();
    const registro = w.eval('logEntries.map(e => [_etichettaRiga(e.riga), e.msg])').filter(([, t]) => !/^Link completato/.test(t));
    uguale('Prezzi: registro con importi e percentuali all\'italiana', registro, [
      ['Zubat', 'Salito: 1,00 € → 1,50 € 🔺 +0,50 € (+50,0%)'],
      ['Charizard "ex"; base', 'Sceso: 1.240,50 € → 1.100,00 € 🔻 −140,50 € (−11,3%)'],
      ['Pikachu', 'Stabile a 2,00 €'],
      ['Mew', 'Nuovo: 0,30 €'],
      ['Ditto', 'N/D'],
      ['—', '✅ Fatto! ▲1 ▼1 ➖3'],
    ]);
    const csv = await scarica(w, 'logCsv');
    controlla('Prezzi: il CSV si scarica', csv);
    uguale('Prezzi: nome del file e segno iniziale per gli accenti', [conData(csv.nome), csv.inizio], ['cardsync_log_GIORNO.csv', [0xef, 0xbb, 0xbf]]);
    uguale('Prezzi: intestazione, poi una riga per voce', [csv.righe[0], csv.righe.length], ['"Carta";"Messaggio";"Tipo"', w.eval('logEntries.length') + 1]);
    controlla('Prezzi: virgolette e punto e virgola restano nella loro colonna', csv.righe.some(r => r.startsWith('"Charizard ""ex""; base";"Sceso: ')), csv.righe);
    uguale('Prezzi: nessun errore', errori.concat(env.log.errori), []);
    w.close();
  }

  // ── pagina Coda ──
  {
    const base = { lingua: 'IT', condizione: 'NM', stato: 'pending', owner_id: 'u-me', location: 'BULK', tentativi_falliti: 0, destinazione: 'collezione' };
    const coda = [
      { ...base, id: 1, nome: 'ZUBAT SIT 103', qty: 2, reverse: true, first_ed: true, nota: 'per Anna', creato_il: '2026-12-31T10:00:00Z' },
      { ...base, id: 2, nome: 'ZUBAT SIT 103', qty: 1, reverse: true, creato_il: '2026-12-31T10:01:00Z' },
      { ...base, id: 3, nome: 'MEW CEL 25', qty: 1, creato_il: '2026-12-31T10:02:00Z' },
    ];
    const salvate = [];
    const env = creaAmbiente({
      store: STORE(), dati: { get coda_carte() { return coda.slice(0, 1); } },
      inoltraA: [(m, _da, rispondi) => {
        const r = (x) => { setTimeout(() => rispondi(x), 2); return true; };
        switch (m && m.type) {
          case 'VERIFICA_LOGIN_SILENZIOSA': return r({ loggato: true });
          case 'PRECEDENZA_CODA_CARDMARKET': return r({ ok: true, attendi: false });
          case 'PROSSIMO_LAVORO': return r({ ok: true, prossimo: coda.length ? { tipo: 'carta', id: coda[0].id } : { tipo: null } });
          case 'PING_RICHIESTA': return r({ attiva: true });
          case 'TURNO_CARDMARKET': return r({ ok: true, da: null, livelloCf: 0 });
          case 'CONVERTI_IMMAGINE': return r({ immagine: null });
          case 'LEGGI_NOME_CARTA': if (/MEW/.test(m.urlNome)) coda.shift(); return r(/MEW/.test(m.urlNome) ? { nome: null, prezzo: null, urlSingles: null, nonTrovata: true } : { nome: 'Zubat', codice: 'SIT 103', prezzo: 1234.5, urlSingles: Z });
          case 'AGGIUNGI_CARTA': salvate.push(m.rigaDati); coda.shift(); return r({ ok: true, riga: 'nuova' });
          default: return false;
        }
      }],
    });
    const { w, errori } = caricaPagina('aggiungi_carta_popup.html', env, { accelera: 50 });
    w.verificaAccessoValido = async () => true;
    controlla('Coda: le tre carte sono state lavorate', await finche(() => !coda.length && w.eval('logEntries.length') >= 3 && !w.eval('_bulkAttivo')), coda.length);
    uguale('Coda: la nota salvata è solo quella di chi ha aggiunto la carta', salvate.map(r => r.K), ['per Anna', '']);
    uguale('Coda: reverse e prima edizione stanno nel link', salvate.map(r => r.H.split('&minCondition=2')[1]), ['&isReverseHolo=Y&isFirstEd=Y', '&isReverseHolo=Y']);
    const registro = w.eval('logEntries.map(e => e.msg)');
    uguale('Coda: registro', registro, [
      'Zubat · SIT 103 · IT · NM · Reverse Holo + Prima Edizione · 1.234,50 € · 📝 per Anna',
      'Zubat · SIT 103 · IT · NM · Reverse Holo · 1.234,50 €',
      'MEW CEL 25 — non trovata su Cardmarket',
    ]);
    const csv = await scarica(w, 'logCsv');
    uguale('Coda: CSV con le voci nell\'ordine dello schermo, la più recente per prima', csv && [conData(csv.nome), csv.righe.map(r => r.split(';')[0]), csv.righe[1]],
      ['cardsync_bulk_GIORNO.csv', ['"#"', '"3"', '"2"', '"1"'], '"3";"MEW CEL 25 — non trovata su Cardmarket";"err"']);
    uguale('Coda: nessun errore', errori.concat(env.log.errori).filter(e => !/Not implemented: HTMLMediaElement/.test(e)), []);
    w.close();
  }

  // ── riquadro del gruppo, nell'app ──
  {
    const env = creaAmbiente({ store: STORE(), inoltraA: [], conta: { ordini: 4, coda_carte: 0 }, rpc: { leggi_stato_claim_gruppo: [] } });
    const { w } = caricaPagina('app.html', env);
    controlla('riquadro: gli ordini contati', await finche(() => /4 ordini in attesa/.test(w.document.getElementById('codaPendenteDettaglioBody').textContent)), w.document.getElementById('codaPendenteDettaglioBody').textContent.slice(0, 300));
    // (il database finto non filtra: si guarda che cosa gli è stato chiesto)
    const chiesti = env.log.chiamate.filter(c => c.tabella === 'ordini' && c.metodo === 'in' && c.args[0] === 'tipo').map(c => c.args[1].slice().sort());
    uguale('riquadro: sono quelli di carte, sealed e wishlist', chiesti[0], ['controlla_prezzi', 'controlla_prezzi_sealed', 'controlla_prezzi_wishlist']);
    w.close();
  }
  chiudi();
})().catch(e => { console.log('CRASH', e.stack); process.exit(1); });

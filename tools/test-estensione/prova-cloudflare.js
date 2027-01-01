// La verifica di Cloudflare, in qualunque momento arrivi (dalla 5.89):
// - motore: sulla pagina del prezzo si riconosce e si aspetta per i minuti del menu (prima la carta entrava senza prezzo);
//   mai risolta → "cloudflare", non "non trovata", e la scheda non si riapre;
// - coda ad app chiusa: si aspetta anche oltre i 2 minuti di un tentativo; mai risolta → la carta torna in coda senza
//   contare un tentativo e il motore si ferma 20 minuti;
// - controllo prezzi: dopo 15 secondi la pagina non risponde più "N/D"; mai risolta → la scheda si chiude e la carta si salta;
// - pagina Coda: mai risolta → pausa di 10 minuti e di nuovo la stessa carta, alla terza volta si passa alla prossima;
// - le attese rimaste da prima che il browser si chiudesse non chiudono la scheda che adesso ha lo stesso numero.
const fs = require('fs');
const path = require('path');
const { caricaBackground, rispostaFinta } = require('./lib/carica-background');
const { creaAmbiente } = require('./lib/chrome-finto');
const { caricaPagina } = require('./lib/carica-pagina');
const { cartellaEstensione } = require('./lib/cartella-estensione');
const { controlla, uguale, chiudi } = require('./lib/verifica');

const EXT = cartellaEstensione();
const versione = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8')).version;
const attendi = (ms) => new Promise(r => setTimeout(r, ms));
const finche = async (vero) => { for (let i = 0; i < 500 && !vero(); i++) await attendi(10); return !!vero(); };
const VELOCE = 100;    // un minuto dura 0,6 secondi
const MIN = 60 * 1000;

const P = 'https://www.cardmarket.com/it/Pokemon/Products/';
const Z = P + 'Singles/Silver-Tempest/Zubat-SIT103';
const ETB = P + 'Elite-Trainer-Boxes/SS-ETB';
const cerca = (testo) => P + 'Search?searchMode=v2&searchString=' + testo;
const offerta = (prezzo) => `<div class="article-row"><div class="product-attributes"><span aria-label="Italiano"></span></div>
  <div class="price-container"><span class="fw-bold">${prezzo} €</span></div><a class="btn btn-sm btn-primary" role="button"><span class="fonticon-cart"></span></a></div>`;
const CARTA = `<a id="account-dropdown">io</a><h1>Zubat <span>Silver Tempest</span>(SIT 103)</h1>${offerta('0,10')}`;
const SCATOLA = `<a id="account-dropdown">io</a><h1>Set Allenatore <span>Elite Trainer Boxes</span></h1>${offerta('95,00')}`;
const RISULTATI = '<a id="account-dropdown">io</a><h1>Risultati Di Ricerca</h1><a href="/it/Pokemon/Products/Singles/Silver-Tempest/Zubat-SIT103">Zubat</a>';
const NIENTE = '<a id="account-dropdown">io</a><h1>Risultati Di Ricerca</h1><p class="noResults">Nessun risultato</p>';
const pagina = (corpo, titolo = 'Carta | Cardmarket', script = '') => `<html><head><title>${titolo}</title><script>{ const vero = setTimeout; window.setTimeout = (f, ms, ...a) => vero(f, (ms || 0) / ${VELOCE}, ...a); }</script></head><body>${corpo}<script>${script}</script></body></html>`;
// Resta sulla verifica per tot secondi da quando l'estensione la legge, poi diventa la pagina vera, come quando qualcuno la
// risolve. Senza secondi: mai.
const verifica = (corpo, secondi) => pagina('<div id="challenge-running"></div>', 'Just a moment...',
  secondi ? `const letta = setInterval(() => {
    if (!window.leggiPaginaShared) return;
    clearInterval(letta);
    setTimeout(() => { document.title = 'Carta | Cardmarket'; document.body.innerHTML = ${JSON.stringify(corpo)}; }, ${secondi * 1000});
  }, 5)` : '');
const MAI = verifica('');

const STORE = () => ({ sliderCfTimeout: 3, avvisoSonoro: false, sliderDelayMinSec: 0, sliderDelayMaxSec: 0, sliderPausaOgni: 999, aiutaGruppo: true, nomeDispositivo: 'PC-1',
  statoLoginCardmarket: { loggato: true, quando: Date.now() } });
function motore({ pagine, rete = {}, dati, rpc }) {
  return caricaBackground({
    version: versione, acceleraTutto: VELOCE, store: STORE(), dati, rpc,
    pagine: { 'https://www.cardmarket.com/it/Pokemon': pagina('<a id="account-dropdown">io</a>'), ...pagine },
    fetch: async (url) => (/cardmarket/.test(url) ? rispostaFinta(rete[url] || pagina(NIENTE, 'Risultati Di Ricerca | Cardmarket')) : null),
  });
}
const chiedi = (env, messaggio) => new Promise((risolvi) => env.listeners.onMessage.forEach(f => f({ usaWorkerTab: true, turnoGiaPreso: true, lingua: 'IT', condizione: 'NM', ...messaggio }, { tab: null }, risolvi)));
const aperte = (env) => env.log.tabs.filter(t => t[0] !== 'remove').map(t => t[t.length - 1]).filter(u => /cardmarket/.test(u || '')).map(u => u.split('?language')[0]);

(async () => {
  console.log('Estensione provata:', EXT, '\n');
  const sulPrezzo = { [cerca('ZUBAT+SIT+103')]: pagina(RISULTATI, 'Risultati Di Ricerca | Cardmarket') };

  await Promise.all([
    // ── motore ──
    (async () => {
      const { env } = motore({ rete: sulPrezzo, pagine: { [Z]: verifica(CARTA, 100) } });
      const risposta = chiedi(env, { type: 'LEGGI_NOME_CARTA', urlNome: cerca('ZUBAT+SIT+103') });
      controlla('verifica sulla pagina del prezzo: avviso partito e attesa segnata',
        await finche(() => env.log.messaggi.includes('CLOUDFLARE_HIT_BULK') && Object.keys(env.storeSessione.cfAttiveAttese || {}).length === 1), env.storeSessione);
      const r = await risposta;
      uguale('verifica sulla pagina del prezzo, risolta dopo 100 secondi: carta e prezzo letti', [r.nome, r.codice, r.prezzo, !!r.cloudflare], ['Zubat', 'SIT 103', 0.1, false]);
      uguale('e l\'attesa non resta segnata', env.storeSessione.cfAttiveAttese, {});
      uguale('verifica risolta: nessun errore', env.log.errori, []);
    })(),
    (async () => {
      const { env } = motore({ rete: sulPrezzo, pagine: { [Z]: MAI } });
      const r = await chiedi(env, { type: 'LEGGI_NOME_CARTA', urlNome: cerca('ZUBAT+SIT+103') });
      uguale('mai risolta: si dice che è Cloudflare, senza una carta a metà', [r.cloudflare, r.nome, r.prezzo, r.urlSingles, !!r.nonTrovata], [true, null, null, null, false]);
      uguale('mai risolta: la pagina della carta si apre una volta sola', aperte(env).filter(u => u === Z).length, 1);
    })(),
    (async () => {
      const { env } = motore({ pagine: { [Z]: verifica(CARTA, 60) } });
      const r = await chiedi(env, { type: 'LEGGI_SOLO_PREZZO', urlConFiltri: Z + '?language=5&minCondition=2' });
      uguale('seconda lettura del solo prezzo: aspetta la verifica', r.prezzo, 0.1);
    })(),
    (async () => {
      const { env } = motore({ pagine: { [ETB]: verifica(SCATOLA, 60) } });
      const r = await chiedi(env, { type: 'LEGGI_PREZZO_SEALED', urlProdotto: ETB + '?language=5', integrita: 'sigillato_integro' });
      uguale('sealed: aspetta la verifica', r.prezzo, 95);
    })(),

    // ── coda ad app chiusa ──
    ...[['risolta dopo due minuti e mezzo', verifica(CARTA, 150)], ['mai risolta', MAI]].map(async ([quando, html]) => {
      const riga = { id: 'c1', owner_id: 'u-me', nome: 'ZUBAT SIT 103', url_diretto: Z, stato: 'pending', tipo: 'carta', qty: 1, lingua: 'IT', condizione: 'NM', location: 'BULK', destinazione: 'collezione', tentativi_falliti: 2, creato_il: '2026-12-31T10:00:00Z' };
      const { ctx, env } = motore({ pagine: { [Z]: html }, dati: { coda_carte: [riga] }, rpc: { prossimo_lavoro: () => [{ tipo: 'carta', id: 'c1' }], completa_riga_coda_carte: () => ({ ok: true, id: 'nuova' }) } });
      await ctx._lavoraUnaCartaAutonoma();
      const salvata = env.log.chiamate.find(c => c.rpc === 'completa_riga_coda_carte');
      const pausa = (require('vm').runInContext('_backoffAutonomoFinoA', ctx) - ctx.Date.now()) / MIN;
      if (html !== MAI) { uguale(`coda ad app chiusa, verifica ${quando}: la carta si salva col prezzo`, [!!salvata, salvata && salvata.args.p_prezzo, pausa > 0], [true, 0.1, false]); return; }
      const ultima = env.log.chiamate.filter(c => c.tabella === 'coda_carte' && c.metodo === 'update').pop().args[0];
      uguale(`coda ad app chiusa, verifica ${quando}: torna in coda e il tentativo non si conta`, [!!salvata, ultima], [false, { stato: 'pending', claimed_by: null, claimed_at: null }]);
      controlla(`coda ad app chiusa, verifica ${quando}: il motore si ferma 20 minuti`, pausa > 15 && pausa <= 20, pausa);
      controlla(`coda ad app chiusa, verifica ${quando}: niente in "da sistemare"`, !env.log.rpc.includes('sposta_riga_in_correzione_manuale'));
    }),

    // ── controllo prezzi: content.js vero nella scheda ──
    ...[['risolta dopo un minuto', verifica(CARTA, 60)], ['mai risolta', MAI]].map(async ([quando, html]) => {
      const { env } = motore({ pagine: { [Z]: html } });
      const { w, errori } = caricaPagina('popup.html', env, { accelera: VELOCE });
      const sveglia = setInterval(() => env.listeners.onAlarm.forEach(f => f({ name: 'cf-watchdog' })), 50);
      await attendi(100);
      const fatte = [];
      let resta = 1;
      w.chiamaSupabase = async (azione, dati) => {
        if (azione !== 'leggi') { if (dati.riga) fatte.push([azione, dati.prezzo ?? null]); return { ok: true }; }
        if (dati.soloConta) return { ok: true, totale: 1 };
        return { ok: true, carte: resta-- > 0 ? [{ rigaSheet: 'r1', urlBase: Z + '?language=5&minCondition=2', prezzoPrecedente: 1, lingua: 'IT', condizione: 'NM', nome: 'Zubat', codice: 'SIT 103', ownerId: 'u-me' }] : [] };
      };
      env.store.ordinePendenteAutorun = { id: 'o1', tipo: 'controlla_prezzi', parametri: {}, creatoDa: 'u-me', messoIl: Date.now() };
      await w._eseguiOrdineDalSito();
      clearInterval(sveglia);
      const registro = w.eval('logEntries.map(e => e.msg).join("\\n")');
      if (html !== MAI) {
        uguale(`controllo prezzi, verifica ${quando}: prezzo scritto, non "N/D"`, fatte.filter(([a]) => a === 'aggiornaPrezzoRiga'), [['aggiornaPrezzoRiga', 0.1]]);
        controlla(`controllo prezzi, verifica ${quando}: lo dice il registro`, /Verifica di Cloudflare risolta/.test(registro), registro);
      } else {
        uguale(`controllo prezzi, verifica ${quando}: carta saltata, nessun prezzo`, fatte, [['segnaControllata', null]]);
        controlla(`controllo prezzi, verifica ${quando}: lo dice il registro`, /Saltata \(verifica di Cloudflare non risolta\)/.test(registro), registro);
      }
      uguale(`controllo prezzi, verifica ${quando}: alla fine la scheda è chiusa`, [...env.tabs.values()].filter(t => t.url.startsWith(Z)).length, 0);
      uguale(`controllo prezzi, verifica ${quando}: nessun errore`, errori.concat(env.log.errori), []);
      w.close();
    }),

    // ── pagina Coda ──
    ...[2, 3].map(async (volte) => {
      const coda = [{ id: 31, nome: 'ZUBAT SIT 103', lingua: 'IT', condizione: 'NM', qty: 1, stato: 'pending', owner_id: 'u-me', location: 'BULK', tentativi_falliti: 0, destinazione: 'collezione', creato_il: new Date().toISOString() }];
      let bloccate = volte, salvate = 0, lette = 0;
      // che cosa è stato scritto alla fine della carta: quello che viene dopo (rimessa in coda, si riprende subito) non conta
      const esiti = () => env.log.chiamate.filter(c => c.tabella === 'coda_carte' && c.metodo === 'update' && c.args[0].stato !== 'in_corso').map(c => c.args[0]);
      const env = creaAmbiente({
        store: STORE(), dati: { get coda_carte() { return coda.slice(); } },
        inoltraA: [(m, _da, rispondi) => {
          const r = (x) => { setTimeout(() => rispondi(x), 2); return true; };
          switch (m && m.type) {
            case 'VERIFICA_LOGIN_SILENZIOSA': return r({ loggato: true });
            case 'PRECEDENZA_CODA_CARDMARKET': return r({ ok: true, attendi: false });
            case 'PROSSIMO_LAVORO': return r({ ok: true, prossimo: coda.length ? { tipo: 'carta', id: 31 } : { tipo: null } });
            case 'PING_RICHIESTA': return r({ attiva: true });
            case 'TURNO_CARDMARKET': return r({ ok: true, da: null, livelloCf: 0 });
            case 'CONVERTI_IMMAGINE': return r({ immagine: null });
            case 'LEGGI_NOME_CARTA': if (!esiti().length) lette++; return r(bloccate-- > 0 ? { nome: null, prezzo: null, urlSingles: null, cloudflare: true } : { nome: 'Zubat', codice: 'SIT 103', prezzo: 0.1, urlSingles: Z });
            case 'AGGIUNGI_CARTA': if (!esiti().length) salvate++; coda.length = 0; return r({ ok: true, riga: 'nuova' });
            default: return false;
          }
        }],
      });
      const { w } = caricaPagina('aggiungi_carta_popup.html', env, { accelera: 1500, prima: (w) => { w.Math.random = () => 0; } });
      w.verificaAccessoValido = async () => true;
      const registro = [];
      const scrivi = w.aggiungiLog;
      w.aggiungiLog = (testo, ...a) => { registro.push(testo); return scrivi(testo, ...a); };
      await finche(() => esiti().length);
      coda.length = 0;
      await finche(() => !w.eval('_bulkAttivo'));
      const pause = registro.filter(t => /Verifica di Cloudflare non risolta → pausa di 10 minuti/.test(t)).length;
      if (volte === 2) uguale('pagina Coda, non risolta due volte: due pause e poi la stessa carta si salva', [pause, lette, salvate, (esiti()[0] || {}).stato], [2, 3, 1, 'completato']);
      else {
        uguale('pagina Coda, non risolta tre volte: si passa alla prossima, la carta resta in coda', [pause, lette, salvate, (esiti()[0] || {}).stato], [3, 3, 0, 'pending']);
        controlla('pagina Coda, non risolta tre volte: lo dice il registro', registro.some(t => /saltata dopo 3 pause/.test(t)), registro);
      }
      w.close();
    }),
  ]);

  // ── attese rimaste da prima ──
  {
    const { ctx, env } = caricaBackground({ version: versione, store: { cfAttiveAttese: { 100: Date.now() - 1 } } });
    env.tabs.set(100, { id: 100, url: 'https://esempio.test/', windowId: 1, status: 'complete' });
    await ctx._controllaWatchdogCf();
    await attendi(20);
    controlla('un\'attesa di prima che il browser si chiudesse non chiude la scheda di adesso', env.tabs.has(100));
    env.storeSessione.cfAttiveAttese = { 100: Date.now() - 1 };
    await ctx._controllaWatchdogCf();
    await attendi(20);
    uguale('un\'attesa di adesso, scaduta: la scheda si chiude e non se ne parla più', [env.tabs.has(100), env.storeSessione.cfAttiveAttese], [false, {}]);
  }
  chiudi();
})().catch(e => { console.log('CRASH', e.stack); process.exit(1); });

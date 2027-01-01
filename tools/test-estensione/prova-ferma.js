// "Ferma" e come finisce un controllo prezzi (dalla 5.89). Pagina Prezzi:
// - "Ferma" su un controllo chiesto da chi usa questo PC → l'ordine si chiude "annullato" coi numeri fatti (prima "completato");
// - "Ferma" su un controllo chiesto da un altro → torna in attesa coi conti fatti, compresi quelli di prima: lo riprende un altro PC;
// - annullato dal sito → si ferma e sull'ordine non scrive niente;
// - niente da controllare → "completato" con totale 0, anche per i sealed (prima "in errore");
// - un controllo alla volta: l'ordine arrivato durante un altro torna in attesa, i conti non si mescolano;
// - la soglia è in centesimi: con 0,50 € da 2,30 a 1,80 si riscrive (prima no).
// Dopo "Ferma", per mezz'ora: niente controlli automatici né aiuto; il motore prende solo gli ordini di chi usa questo PC.
const fs = require('fs');
const path = require('path');
const { caricaBackground } = require('./lib/carica-background');
const { caricaPagina } = require('./lib/carica-pagina');
const { cartellaEstensione } = require('./lib/cartella-estensione');
const { controlla, uguale, chiudi } = require('./lib/verifica');

const EXT = cartellaEstensione();
const versione = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8')).version;
const attendi = (ms) => new Promise(r => setTimeout(r, ms));
const MIN = 60 * 1000;
const VELOCE = 20;
const conLogin = (piu = {}) => ({ sliderDelayMinSec: 0, sliderDelayMaxSec: 0, sliderPausaOgni: 999, statoLoginCardmarket: { loggato: true, quando: Date.now() }, ...piu });

// Gli ordini aggiornati, in ordine: [id, valori]
function aggiornati(env) {
  const fatti = [];
  env.log.chiamate.forEach((c, i) => {
    if (c.tabella !== 'ordini' || c.metodo !== 'update') return;
    const id = env.log.chiamate.slice(i + 1).find(x => x.tabella === 'ordini' && x.metodo === 'eq' && x.args[0] === 'id');
    fatti.push([id && id.args[1], c.args[0]]);
  });
  return fatti;
}

// Pagina Prezzi con un database che ha `quante` righe da controllare; allaPagina[n] si esegue mentre legge la n-esima
function pagina({ quante = 9, allaPagina = {}, store = {}, dati, prezzi = () => [1, 2] } = {}) {
  const { env } = caricaBackground({ version: versione, store: conLogin(store), dati });
  const { w, errori } = caricaPagina('popup.html', env, { accelera: VELOCE });
  const p = { w, env, errori, pagine: 0, letture: 0, riscritte: [] };
  let resta = quante;
  w.chiamaSupabase = async (azione, dati) => {
    if (azione.startsWith('leggi')) {
      p.letture++;
      if (dati.soloConta) return { ok: true, totale: resta };
      const n = Math.min(3, resta); resta -= n;
      return { ok: true, carte: Array.from({ length: n }, (_, i) => {
        const riga = 'r' + (resta + n - i);
        return { rigaSheet: riga, urlBase: `https://www.cardmarket.com/it/Pokemon/Products/${azione === 'leggiSealed' ? 'Tins/P-' : 'Singles/T/C-'}${riga}?language=5&minCondition=2`,
          prezzoPrecedente: prezzi(riga)[0], lingua: 'IT', condizione: 'NM', nome: 'Zubat', codice: 'SIT 103', ownerId: 'u-me' };
      }) };
    }
    if (azione.startsWith('aggiornaPrezzo')) p.riscritte.push(dati.riga);
    return { ok: true };
  };
  w.apriTabEAspettaPrezzo = w.apriTabELeggiPrezzoSealed = async (url) => {
    p.pagine++;
    if (allaPagina[p.pagine]) await allaPagina[p.pagine](p);
    return { prezzo: prezzi(url.match(/r\d+/)[0])[1], nomePagina: 'Zubat', codicePagina: 'SIT 103', immagine: null };
  };
  w.creaRitmoCardmarket = () => ({ attendi: async () => {}, fissa() {}, allunga() {} });
  p.ferma = () => w.document.getElementById('btnAvvia').click();
  p.stato = () => w.document.getElementById('status').textContent;
  p.ordine = async (piu = {}) => {
    env.store.ordinePendenteAutorun = { id: 'o1', tipo: 'controlla_prezzi', parametri: {}, creatoDa: 'u-me', parziale: null, messoIl: Date.now(), ...piu };
    await w._eseguiOrdineDalSito();
  };
  return p;
}
const senzaOra = (v) => { const { completato_il, ...resto } = v || {}; return { ...resto, chiuso: !!completato_il }; };
const ferma = (p) => p.ferma();

(async () => {
  console.log('Estensione provata:', EXT, '\n');
  await Promise.all([
    // ── "Ferma" ──
    (async () => {
      const p = pagina({ allaPagina: { 4: ferma }, prezzi: (r) => (r === 'r9' ? [3, 2] : [1, 2]) });
      await attendi(150);
      await p.ordine();
      const [[id, scritto] = []] = aggiornati(p.env);
      uguale('"Ferma" sul proprio controllo: l\'ordine è annullato, coi numeri fatti', [id, senzaOra(scritto)], ['o1', { stato: 'annullato', risultato: { salite: 2, scese: 1, invariate: 0 }, chiuso: true }]);
      uguale('"Ferma": la carta in corso non si conta e non se ne aprono altre', p.pagine, 4);
      controlla('"Ferma": la pagina dice che cosa succede adesso', /30 minuti/.test(p.stato()), p.stato());
      uguale('"Ferma": il bottone sparisce', p.w.document.getElementById('btnAvvia').hidden, true);
      const mancano = (p.env.store.prezziFermatiQui || {}).scadenza - p.w.Date.now();
      controlla('"Ferma": pausa di mezz\'ora su questo PC', mancano > 25 * MIN && mancano <= 30 * MIN, mancano);

      // un altro ordine chiesto da sé parte subito
      await p.ordine({ id: 'o2' });
      uguale('durante la pausa: un altro controllo chiesto da sé si fa', (aggiornati(p.env).pop() || [])[0], 'o2');
      uguale('"Ferma" sul proprio controllo: nessun errore', p.errori.concat(p.env.log.errori), []);
      p.w.close();
    })(),
    (async () => {
      const p = pagina({ allaPagina: { 3: ferma } });
      await attendi(150);
      await p.ordine({ creatoDa: 'u-altro', parziale: { salite: 4, scese: 1, invariate: 5 } });
      uguale('"Ferma" sul controllo di un altro: torna in attesa coi conti di prima e di adesso', aggiornati(p.env),
        [['o1', { stato: 'pending', preso_in_carico_da: null, preso_in_carico_il: null, risultato: { salite: 6, scese: 1, invariate: 5 } }]]);
      p.w.close();
    })(),
    (async () => {
      const p = pagina({ allaPagina: { 2: ferma } });
      await attendi(150);
      await p.ordine({ tipo: 'controlla_prezzi_sealed' });
      uguale('"Ferma" sui sealed: uguale', (aggiornati(p.env)[0] || [])[1].stato, 'annullato');
      p.w.close();
    })(),

    // ── annullato dal sito ──
    (async () => {
      const ordine = { stato: 'in_corso' };
      const p = pagina({ dati: { ordini: ordine }, allaPagina: { 2: async () => { ordine.stato = 'annullato'; await attendi(2 * 5000 / VELOCE + 100); } } });
      await attendi(150);
      await p.ordine();
      uguale('annullato dal sito: si ferma alla carta in corso, senza toccare l\'ordine', [p.pagine, aggiornati(p.env)], [2, []]);
      controlla('annullato dal sito: niente pausa di mezz\'ora', !p.env.store.prezziFermatiQui);
      p.w.close();
    })(),

    // ── niente da controllare ──
    ...['controlla_prezzi', 'controlla_prezzi_wishlist', 'controlla_prezzi_sealed'].map(async (tipo) => {
      const p = pagina({ quante: 0 });
      await attendi(150);
      await p.ordine({ tipo });
      uguale(`${tipo}, niente da controllare: completato con totale 0`, aggiornati(p.env).map(([, v]) => senzaOra(v)),
        [{ stato: 'completato', risultato: { salite: 0, scese: 0, invariate: 0, totale: 0 }, chiuso: true }]);
      p.w.close();
    }),

    // ── uno alla volta ──
    (async () => {
      let secondo = null;
      const p = pagina({ quante: 3, allaPagina: { 2: async ({ w, env }) => {
        secondo = await w.eval('eseguiSessione({ dominio: "sealed" })');
        env.store.ordinePendenteAutorun = { id: 'o2', tipo: 'controlla_prezzi_sealed', parametri: {}, creatoDa: 'u-me', messoIl: Date.now() };
        await w._eseguiOrdineDalSito();
      } } });
      await attendi(150);
      await p.ordine();
      uguale('durante un controllo un secondo non parte', secondo, { stato: 'occupato' });
      const [primo, dopo] = aggiornati(p.env);
      uguale('l\'ordine arrivato intanto torna in attesa, senza conti', primo, ['o2', { stato: 'pending', preso_in_carico_da: null, preso_in_carico_il: null }]);
      uguale('e il primo finisce coi suoi', [dopo[0], senzaOra(dopo[1])], ['o1', { stato: 'completato', risultato: { salite: 3, scese: 0, invariate: 0 }, chiuso: true }]);
      p.w.close();
    })(),

    // ── soglia in centesimi ──
    (async () => {
      const p = pagina({ quante: 3, prezzi: (r) => ({ r1: [2.3, 1.8], r2: [2.3, 1.81], r3: [1, 1.5] }[r]) });
      await attendi(150);
      await p.ordine({ parametri: { sogliaVariazione: 0.5 } });
      uguale('soglia di 0,50 €: si riscrive chi cambia di 0,50 € esatti, non di 0,49 €', p.riscritte.sort(), ['r1', 'r3']);
      p.w.close();
    })(),

    // ── controlli automatici dopo "Ferma" ──
    (async () => {
      const p = pagina({ store: { aiutaGruppo: true, prezziFermatiQui: { scadenza: Date.now() + 365 * 24 * 60 * MIN } } });
      await attendi(150);
      await p.w._avviaControlloPrezziSeInattivo();
      uguale('durante la pausa: niente controlli automatici', [p.letture, p.pagine], [0, 0]);
      p.env.store.prezziFermatiQui = { scadenza: Date.now() - 1 };
      await p.w._avviaControlloPrezziSeInattivo();
      controlla('finita la pausa: ripartono', p.letture > 0 && p.pagine === 9, [p.letture, p.pagine]);
      p.w.close();
    })(),
    (async () => {
      const dati = { ordini: [{ id: 'o-altro', tipo: 'controlla_prezzi', parametri: {}, creato_da: 'u-altro', stato: 'in_corso' }] };
      const p = pagina({ dati, store: { aiutaGruppo: false, prezziFermatiQui: { scadenza: Date.now() + 365 * 24 * 60 * MIN } } });
      await attendi(150);
      await p.w._unisciteControlloPrezziInCorsoSeCe();
      uguale('durante la pausa: non ci si unisce al controllo di un altro', p.pagine, 0);
      delete p.env.store.prezziFermatiQui;
      await p.w._unisciteControlloPrezziInCorsoSeCe();
      controlla('senza pausa: ci si unisce', p.pagine > 0, p.pagine);
      p.w.close();
    })(),
  ]);

  // ── motore ──
  const motore = async ({ pausa, mio }) => {
    const { ctx, env } = caricaBackground({
      version: versione, store: conLogin(pausa ? { prezziFermatiQui: { scadenza: Date.now() + pausa } } : {}),
      dati: { ordini: mio ? [{ id: 'mio', tipo: 'controlla_prezzi', parametri: {}, creato_da: 'u-me' }] : [] }, rpc: { prossimo_lavoro: () => [] },
    });
    Object.assign(ctx, { _verificaVersioneAggiornata: async () => true, _lavoroPermessoSuQuestoPc: async () => true, _verificaLoginAutomatica: async () => ({ loggato: true }), _apriOFocalizzaAppSuSezione: async () => {} });
    const prossimi = () => env.log.chiamate.filter(c => c.rpc === 'prossimo_lavoro');
    await ctx._controllaOrdini();
    const turno = prossimi().length;
    // (il database finto non filtra: si guarda che cosa gli è stato chiesto)
    const soloMiei = env.log.chiamate.some(c => c.tabella === 'ordini' && c.metodo === 'eq' && c.args[0] === 'creato_da' && c.args[1] === 'u-me');
    const preso = (env.store.ordinePendenteAutorun || {}).id || null;
    ['ordinePendenteAutorun', 'prezziInPartenza'].forEach(k => delete env.store[k]);
    await ctx._prossimoLavoro();
    return { soloMiei, turno, preso, ordiniPerLaCoda: prossimi().pop().args.p_ordini };
  };
  uguale('motore, pausa, nessun ordine suo: cerca solo i suoi e alla coda dice di non dargli ordini', await motore({ pausa: 20 * MIN }), { soloMiei: true, turno: 0, preso: null, ordiniPerLaCoda: false });
  uguale('motore, pausa, un ordine suo in attesa: lo prende', await motore({ pausa: 20 * MIN, mio: true }), { soloMiei: true, turno: 0, preso: 'mio', ordiniPerLaCoda: true });
  uguale('motore, pausa finita: a turno come sempre', await motore({ pausa: -1 }), { soloMiei: false, turno: 1, preso: null, ordiniPerLaCoda: true });
  uguale('motore, mai fermato: a turno come sempre', await motore({}), { soloMiei: false, turno: 1, preso: null, ordiniPerLaCoda: true });
  chiudi();
})().catch(e => { console.log('CRASH', e.stack); process.exit(1); });

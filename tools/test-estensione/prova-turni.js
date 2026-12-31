// A turno, 3 per utente (dalla 5.87, sql/223). A chi tocca lo dice il database (prossimo_lavoro), qui finto:
// service worker: la coda prende la riga indicata, non la più vecchia; se tocca a un ordine di prezzi aspetta; senza risposta va
//   in ordine di arrivo; l'ordine di prezzi preso è quello indicato, e niente ordini mentre un controllo è in pausa;
// popup.js: dopo un lotto tocca alla coda → pausa col segnale "occupato" spento, poi riprende; tocca a un altro ordine → questo
//   torna in attesa coi conti fatti e l'ordine ripreso li somma; coda ferma → non la si aspetta per sempre; sealed uguale.
const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const { caricaBackground } = require('./lib/carica-background');
const { cartellaEstensione } = require('./lib/cartella-estensione');
const { controlla, uguale, chiudi } = require('./lib/verifica');

const EXT = cartellaEstensione();
const versione = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8')).version;
const dentro = () => ({ loggato: true, quando: Date.now() });
const SLIDER = { sliderDelayMinSec: 0, sliderDelayMaxSec: 0, sliderPausaOgni: 4 };

function caricaPopup(env) {
  const html = fs.readFileSync(path.join(EXT, 'popup.html'), 'utf8');
  const errori = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => errori.push(String(e.message || e).slice(0, 200)));
  const w = new JSDOM(html.replace(/<script[^>]*src="[^"]*"[^>]*><\/script>/g, ''), { url: 'chrome-extension://fake/popup.html?modo=tab', runScripts: 'dangerously', virtualConsole: vc, pretendToBeVisual: true }).window;
  w.chrome = env.chrome; w.supabase = env.supabase;
  w.fetch = async () => ({ ok: true, status: 200, text: async () => '0.0', json: async () => ({}), headers: { get: () => null } });
  // il tempo delle pause passa dieci volte più in fretta
  const vero = w.setTimeout.bind(w);
  w.setTimeout = (f, ms, ...a) => vero(f, (ms || 0) / 10, ...a);
  w.eval('{ const ora = Date.now.bind(Date), inizio = ora(); Date.now = () => inizio + (ora() - inizio) * 10; }');
  for (const s of [...html.matchAll(/<script[^>]*src="([^"]+)"/g)].map(m => m[1])) {
    if (s === 'supabase.bundle.js' || /^https?:/.test(s)) continue;
    const el = w.document.createElement('script');
    el.textContent = fs.readFileSync(path.join(EXT, s), 'utf8');
    w.document.body.appendChild(el);
  }
  return { w, errori };
}

(async () => {
  // ── service worker: coda ──
  {
    let tocca = [{ tipo: 'carta', id: '7' }];
    const righe = [{ id: 7, owner_id: 'u-b', nome: 'B', stato: 'pending', creato_il: '2026-12-31T10:00:00Z', tipo: 'carta' }];
    const { ctx, env } = caricaBackground({ version: versione, store: { ...SLIDER, aiutaGruppo: true, statoLoginCardmarket: dentro() }, dati: { coda_carte: righe }, rpc: { prossimo_lavoro: () => tocca } });
    ctx._risolviRigaCodaCarteAutonoma = async () => {};
    const lette = () => env.log.chiamate.filter(c => c.tabella === 'coda_carte' && c.metodo === 'eq' && c.args[0] === 'id').map(c => String(c.args[1]));
    uguale('coda: fatta', await ctx._lavoraUnaCartaAutonoma(), 'fatta');
    controlla('coda: presa la riga indicata dal database', lette().length === 2 && lette().every(x => x === '7'), lette());
    const chiesto = env.log.chiamate.find(c => c.rpc === 'prossimo_lavoro').args;
    uguale('coda: chiede anche per il gruppo', [chiesto.p_aiuta_gruppo, chiesto.p_carte, chiesto.p_ordine], [true, true, null]);
    env.store.prezziInPausa = { ordineId: 'o1', scadenza: Date.now() + 60000 };
    tocca = [{ tipo: 'ordine', id: 'o1' }];
    uguale('coda: tocca a un ordine di prezzi → aspetta', await ctx._lavoraUnaCartaAutonoma(), 'precedenza');
    uguale('coda: dice al database quale controllo è in pausa', env.log.chiamate.filter(c => c.rpc === 'prossimo_lavoro').pop().args.p_ordine, 'o1');
    delete env.store.prezziInPausa;
    tocca = [];
    uguale('coda: niente da fare', await ctx._lavoraUnaCartaAutonoma(), 'coda-vuota');
    tocca = null;
    const prima = lette().length;
    uguale('coda: il database non risponde → come prima, in ordine di arrivo', await ctx._lavoraUnaCartaAutonoma(), 'fatta');
    uguale('coda: … senza cercare un id nella lettura', lette().length - prima, 1); // solo la presa in carico
  }

  // ── service worker: ordini di prezzi ──
  {
    const dati = { ordini: [{ id: 'o2', tipo: 'controlla_prezzi', parametri: {}, creato_da: 'u-c', risultato: { salite: 2, scese: 1, invariate: 0 } }] };
    const { ctx, env } = caricaBackground({ version: versione, store: { ...SLIDER, statoLoginCardmarket: dentro() }, dati, rpc: { prossimo_lavoro: () => [{ tipo: 'ordine', id: 'o2' }] } });
    ctx._verificaVersioneAggiornata = async () => true;
    ctx._lavoroPermessoSuQuestoPc = async () => true;
    ctx._verificaLoginAutomatica = async () => dentro();
    env.store.prezziInPausa = { ordineId: 'o1', scadenza: Date.now() + 60000 };
    await ctx._controllaOrdini();
    // (il database finto non filtra: si guarda che cosa gli è stato chiesto)
    controlla('ordini: con un controllo in pausa non se ne cercano altri', !env.log.rpc.includes('prossimo_lavoro') && env.log.chiamate.some(c => c.tabella === 'ordini' && c.metodo === 'not' && c.args[0] === 'tipo'), env.log.rpc);
    ['prezziInPausa', 'prezziInPartenza', 'ordinePendenteAutorun'].forEach(k => delete env.store[k]);
    await ctx._controllaOrdini();
    controlla('ordini: preso quello indicato, coi conti già fatti', env.store.ordinePendenteAutorun && env.store.ordinePendenteAutorun.parziale.salite === 2
      && env.log.chiamate.some(c => c.tabella === 'ordini' && c.metodo === 'eq' && c.args[0] === 'id' && c.args[1] === 'o2'), env.store.ordinePendenteAutorun);
  }

  // ── popup.js ──
  const sessione = async (nome, { turni, sealed = false, codaAlLavoro = true, parziale = null, lotti = 3 }) => {
    let resta = lotti * 3, passo = 0;
    const visti = [];
    const { env } = caricaBackground({ version: versione, store: { ...SLIDER, statoLoginCardmarket: dentro() }, rpc: { prossimo_lavoro: ({ p_carte }) => {
      const t = !p_carte ? 'mio' : turni[Math.min(passo++, turni.length - 1)];
      visti.push({ t, occupato: !!env.store.sessionePrezziAttiva_prezzi, pausa: !!env.store.prezziInPausa });
      if (t === 'carta' && codaAlLavoro) env.store.sessioneCodaAttiva_carte = { scadenza: Date.now() + 10 * 60000 }; else delete env.store.sessioneCodaAttiva_carte;
      return [t === 'carta' ? { tipo: 'carta', id: '1' } : { tipo: 'ordine', id: t }];
    } } });
    const { w, errori } = caricaPopup(env);
    await new Promise(r => setTimeout(r, 300));
    let pagine = 0;
    const riga = (i) => ({ rigaSheet: 'r' + i, urlBase: 'https://www.cardmarket.com/it/Pokemon/Products/' + (sealed ? 'Tins/P-' : 'Singles/T/C-') + i, prezzoPrecedente: 1, lingua: 'IT', condizione: 'NM', nome: 'Zubat', codice: 'SIT 103', ownerId: 'u-a' });
    const letture = [];
    w.chiamaSupabase = async (azione, p) => {
      if (azione === 'leggi' || azione === 'leggiSealed') {
        letture.push(p.ordineId);
        if (p.soloConta) return { ok: true, totale: resta };
        const n = Math.min(3, resta); resta -= n;
        return { ok: true, carte: Array.from({ length: n }, (_, i) => riga(resta + i)) };
      }
      return { ok: true };
    };
    w.apriTabEAspettaPrezzo = w.apriTabELeggiPrezzoSealed = async () => { pagine++; return { prezzo: 2, nomePagina: 'Zubat', codicePagina: 'SIT 103', immagine: null }; };
    w.creaRitmoCardmarket = () => ({ attendi: async () => {}, fissa() {}, allunga() {} });
    const chiave = sealed ? 'ordinePendenteAutorunSealed' : 'ordinePendenteAutorun';
    env.store[chiave] = { id: 'mio', tipo: sealed ? 'controlla_prezzi_sealed' : 'controlla_prezzi', parametri: {}, creatoDa: 'u-a', parziale, messoIl: Date.now() };
    await w[sealed ? '_avviaAutorunSealedSeRichiesto' : '_avviaAutorunSeRichiesto']();
    const scritti = env.log.chiamate.filter(c => c.tabella === 'ordini' && c.metodo === 'update').map(c => c.args[0]);
    uguale(`${nome}: nessun errore`, errori, []);
    controlla(`${nome}: ogni lettura con il suo ordine`, letture.length > 0 && letture.every(x => x === 'mio'), letture);
    controlla(`${nome}: alla fine nessun segnale resta acceso`, !env.store.prezziInPausa && !env.store.sessionePrezziAttiva_prezzi, Object.keys(env.store));
    w.close();
    return { pagine, visti, ultimo: scritti.pop() || {} };
  };

  await Promise.all([false, true].map(async (sealed) => {
    const n = sealed ? 'sealed' : 'carte';
    const [mio, coda, altro, ripreso, ferma] = await Promise.all([
      sessione(`${n}, sempre il mio turno`, { sealed, turni: ['mio'] }),
      sessione(`${n}, turno alla coda`, { sealed, turni: ['carta', 'carta', 'mio'] }),
      sessione(`${n}, turno a un altro ordine`, { sealed, turni: ['mio', 'altro'] }),
      sessione(`${n}, ordine ripreso`, { sealed, turni: ['mio'], parziale: { salite: 4, scese: 1, invariate: 2 } }),
      sessione(`${n}, coda ferma`, { sealed, turni: ['carta'], codaAlLavoro: false }),
    ]);
    uguale(`${n}: sempre il mio turno → tutto di fila`, [mio.pagine, mio.ultimo.stato, mio.ultimo.risultato], [9, 'completato', { salite: 9, scese: 0, invariate: 0 }]);
    controlla(`${n}: turno alla coda → in pausa col posto libero, poi finisce`, coda.pagine === 9 && coda.ultimo.stato === 'completato' && coda.visti[1].pausa && !coda.visti[1].occupato, coda);
    uguale(`${n}: turno a un altro ordine → torna in attesa coi conti`, [altro.pagine, altro.ultimo.stato, altro.ultimo.preso_in_carico_da, altro.ultimo.risultato], [6, 'pending', null, { salite: 6, scese: 0, invariate: 0 }]);
    uguale(`${n}: ordine ripreso → conti sommati`, [ripreso.ultimo.stato, ripreso.ultimo.risultato], ['completato', { salite: 13, scese: 1, invariate: 2 }]);
    uguale(`${n}: coda ferma → il controllo va avanti e finisce`, [ferma.pagine, ferma.ultimo.stato], [9, 'completato']);
  }));
  chiudi();
})().catch(e => { console.log('CRASH', e.stack); process.exit(1); });

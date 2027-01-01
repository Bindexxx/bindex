// Estensione più vecchia di quella pubblicata (dalla 5.88). Il database non dà più carte a un PC che non si è aggiornato (sql/226).
// Prima la coda le leggeva lo stesso, il salvataggio era rifiutato e dopo tre giri finivano tra le Carte con problemi ("scrittura
// fallita", 31/12/2026). Ora si ferma da sola e lo dice:
//   service worker: niente carte prese, a pagina chiusa; se il sito non risponde si lavora come sempre;
//   pagina Coda: l'avviso al posto di "Coda completata", anche quando la versione nuova esce a metà lavoro;
//   home dell'app: "Estensione da aggiornare" col link al sito.
const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const { creaAmbiente } = require('./lib/chrome-finto');
const { caricaBackground, rispostaFinta } = require('./lib/carica-background');
const { cartellaEstensione } = require('./lib/cartella-estensione');
const { controlla, uguale, chiudi } = require('./lib/verifica');

const EXT = cartellaEstensione();
const versione = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8')).version;
const NUOVA = '99.0';
const attendi = (ms) => new Promise(r => setTimeout(r, ms));
const finche = async (vero, ms = 15000) => { for (const fine = Date.now() + ms; !vero() && Date.now() < fine;) await attendi(50); return vero(); };
const carta = (id, nome) => ({ id, nome, lingua: 'IT', condizione: 'NM', qty: 1, stato: 'pending', owner_id: 'u-me', location: 'BULK', tentativi_falliti: 0, destinazione: 'collezione', tipo: 'carta', creato_il: '2026-12-31T10:00:00Z' });
const prese = (env) => env.log.chiamate.filter(c => c.tabella === 'coda_carte' && c.metodo === 'update' && c.args[0].stato === 'in_corso').length;

// sito: la versione scritta in releases/latest-version.txt (si può cambiare mentre la pagina è aperta)
function apriPagina(file, env, sito) {
  const html = fs.readFileSync(path.join(EXT, file), 'utf8');
  const errori = [], ricevuti = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => errori.push(String(e.message || e).slice(0, 200)));
  const w = new JSDOM(html.replace(/<script[^>]*src="[^"]*"[^>]*><\/script>/g, ''), { url: 'chrome-extension://fake/' + file + '?modo=tab', runScripts: 'dangerously', virtualConsole: vc, pretendToBeVisual: true }).window;
  if (file !== 'app.html') {
    const app = new JSDOM('', { url: 'chrome-extension://fake/app.html' }).window;
    app.postMessage = (m) => ricevuti.push(JSON.parse(JSON.stringify(m)));
    Object.defineProperty(w, 'parent', { configurable: true, get: () => app });
  }
  w.chrome = env.chrome; w.supabase = env.supabase;
  w.fetch = async (u) => ({ ok: true, status: 200, text: async () => (String(u).includes('latest-version') ? sito.versione : ''), json: async () => ({}), headers: { get: () => null } });
  for (const s of [...html.matchAll(/<script[^>]*src="([^"]+)"/g)].map(m => m[1])) {
    if (s === 'supabase.bundle.js' || /^https?:/.test(s)) continue;
    const el = w.document.createElement('script');
    el.textContent = fs.readFileSync(path.join(EXT, s), 'utf8') + '\n//# sourceURL=' + s;
    w.document.body.appendChild(el);
  }
  w.verificaAccessoValido = async () => true;
  return { w, errori, allaHome: () => ricevuti.filter(m => m.type === 'CARDSYNC_ATTIVITA' && m.chi === 'coda') };
}

(async () => {
  const [maj, min] = versione.split('.').map(Number);
  if (!(maj > 5 || (maj === 5 && min >= 88))) { console.log(`Versione ${versione}: prova dalla 5.88, saltata`); chiudi(); return; }

  // ── service worker ──
  for (const [caso, sito, righe, atteso] of [
    ['sul sito c\'è una versione nuova: nessuna carta presa', NUOVA, [carta(7, 'B')], ['versione-vecchia', 0]],
    ['stessa versione: lavora', versione, [carta(7, 'B')], ['fatta', 1]],
    ['il sito non risponde: lavora come sempre', null, [carta(7, 'B')], ['fatta', 1]],
    ['coda vuota: resta "vuota"', NUOVA, [], ['coda-vuota', 0]],
  ]) {
    const { ctx, env } = caricaBackground({ version: versione, store: { sliderDelayMinSec: 0, sliderDelayMaxSec: 0, aiutaGruppo: true, statoLoginCardmarket: { loggato: true, quando: Date.now() } },
      dati: { coda_carte: righe }, rpc: { prossimo_lavoro: null },
      fetch: async (url) => (url.includes('latest-version') ? rispostaFinta(sito || '', sito ? 200 : 503) : null) });
    ctx._risolviRigaCodaCarteAutonoma = async () => {};
    uguale(`coda a pagina chiusa, ${caso}`, [await ctx._lavoraUnaCartaAutonoma(), prese(env)], atteso);
  }

  // ── pagina Coda ──
  // righe: quelle che aspettano in coda; dopo: quelle che restano quando la prima è salvata
  const coda = (righe, sito, dopo = []) => {
    const lette = [], salvate = [];
    const env = creaAmbiente({ version: versione, store: { sliderDelayMinSec: 1, sliderDelayMaxSec: 1, sliderPausaOgni: 9, sliderRicontrollo: 0, toastAggiornataVersione: versione, statoLoginCardmarket: { loggato: true, quando: Date.now() } },
      dati: { get coda_carte() { return righe.slice(); } }, inoltraA: [(msg, s, rispondi) => {
        const si = (r) => { setTimeout(() => rispondi(r), 20); return true; };
        switch (msg && msg.type) {
          case 'VERIFICA_LOGIN_SILENZIOSA': return si({ loggato: true });
          case 'PRECEDENZA_CODA_CARDMARKET': return si({ ok: true, attendi: false });
          case 'PING_RICHIESTA': return si({ attiva: true });
          case 'CONVERTI_IMMAGINE': return si({ immagine: null });
          case 'LEGGI_NOME_CARTA': lette.push(msg.urlNome); return si({ nome: 'Raichu', codice: 'MFB', prezzo: 1, urlSingles: 'https://www.cardmarket.com/it/Pokemon/Products/Singles/My-First-Battle/Raichu-MFB' });
          case 'AGGIUNGI_CARTA': salvate.push(msg.dbRigaId); righe = dopo; return si({ ok: true, riga: 'r1' });
          default: return false;
        }
      }] });
    return { env, lette, salvate, ...apriPagina('aggiungi_carta_popup.html', env, sito) };
  };
  const stato = (w) => w.document.getElementById('status').textContent;
  const avviso = (w) => /versione nuova dell'estensione/.test(stato(w)) && /restano in coda/.test(stato(w));
  const [vecchia, aMeta, buona] = await Promise.all([
    (async () => {
      const x = coda([carta(11, 'RAICHU MFB')], { versione: NUOVA });
      await finche(() => x.allaHome().some(m => m.versioneVecchia));
      await x.w._recuperaAltreRigheDaDb(); // il giro dopo: niente di diverso, e l'avviso non si ripete
      return x;
    })(),
    (async () => {
      const sito = { versione };
      const x = coda([carta(12, 'RAICHU MFB')], sito, [carta(13, 'VOLTORB MFB')]);
      await finche(() => x.lette.length > 0);
      sito.versione = NUOVA; // esce mentre la prima carta è in lavorazione; l'ultimo controllo vale tre minuti, qui lo si fa scadere
      x.w.eval('_ultimoControlloVersioneMs = 0');
      await finche(() => x.allaHome().some(m => m.fase === 'ferma' && m.versioneVecchia) && !/in corso|attesa/i.test(stato(x.w)));
      await attendi(300);
      return x;
    })(),
    (async () => {
      const x = coda([carta(14, 'RAICHU MFB')], { versione });
      await finche(() => x.allaHome().some(m => m.fase === 'ferma'));
      return x;
    })(),
  ]);
  uguale('pagina Coda con una versione nuova sul sito: nessuna carta presa o letta', [prese(vecchia.env), vecchia.lette.length], [0, 0]);
  controlla('…l\'avviso nella pagina', avviso(vecchia.w), stato(vecchia.w));
  uguale('…detto alla home una volta sola', vecchia.allaHome().filter(m => m.versioneVecchia).map(m => m.fase), ['ferma']);
  uguale('versione nuova uscita a metà: la carta in corso si salva, la seconda resta in coda', [aMeta.salvate, prese(aMeta.env), aMeta.lette.length], [[12], 1, 1]);
  controlla('…alla fine c\'è l\'avviso, non "Coda completata"', avviso(aMeta.w), stato(aMeta.w));
  controlla('…e lo sa anche la home', (aMeta.allaHome().filter(m => m.fase === 'ferma').pop() || {}).versioneVecchia === true, aMeta.allaHome());
  controlla('estensione aggiornata: "Coda completata" come sempre', /Coda completata — 1 carta aggiunta/.test(stato(buona.w)) && !buona.allaHome().some(m => m.versioneVecchia), [stato(buona.w), buona.allaHome().map(m => m.fase)]);
  uguale('pagina Coda senza errori', [...vecchia.errori, ...aMeta.errori, ...buona.errori], []);

  // ── home dell'app ──
  {
    const env = creaAmbiente({ version: versione, dati: { coda_carte: [] }, store: { toastAggiornataVersione: versione, statoLoginCardmarket: { loggato: true, quando: Date.now() } } });
    env.listeners.onMessage.push((msg, s, rispondi) => {
      if (msg && msg.type === 'CARDSYNC_VERSIONE_MOTORE') rispondi({ motore: versione });
      if (msg && msg.type === 'CM_ACCESSO_CONTROLLA') { env.chrome.storage.local.set({ statoLoginCardmarket: { loggato: true, quando: Date.now() } }); rispondi({ stato: 'ok' }); }
      return false;
    });
    const { w } = apriPagina('app.html', env, { versione });
    await attendi(300);
    const d = w.document;
    const dallaCoda = (m) => w.dispatchEvent(new w.MessageEvent('message', { data: { type: 'CARDSYNC_ATTIVITA', chi: 'coda', ...m }, source: d.querySelector('.column[data-sezione="carte"] iframe').contentWindow }));
    const adesso = () => [d.getElementById('adessoTitolo').textContent, !d.getElementById('adessoSpiega').hidden && (d.querySelector('#adessoSpiega a') || {}).href || null, d.getElementById('adessoAzione').hidden];
    dallaCoda({ fase: 'ferma', rimaste: 0, versioneVecchia: true });
    uguale('home: "Estensione da aggiornare", col link al sito e senza il bottone per riprendere', adesso(), ['Estensione da aggiornare', 'https://bindexxx.github.io/bindex/', true]);
    dallaCoda({ fase: 'ferma', rimaste: 0 });
    uguale('home: senza versioni nuove, "Niente da fare adesso"', adesso(), ['Niente da fare adesso', null, true]);
    w.close();
  }
  chiudi();
})().catch(e => { console.log('CRASH', e.stack); process.exit(1); });

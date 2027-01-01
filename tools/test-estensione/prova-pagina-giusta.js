// La pagina giusta nella scheda (dalla 5.88). La coda legge tutte le carte nella stessa scheda: quando Cardmarket è lento, Chrome può
// dire "pagina pronta" mentre dentro c'è ancora la carta di prima. Il 19/12/2026 "Pikachu 30C 033" è stata salvata come 30C 027 e
// "Pikachu 30C 040" come 30C 042, le carte lette subito prima. Ora una pagina vale solo se si è aperta dopo la richiesta; se dopo 8
// secondi c'è ancora quella vecchia, quella giusta si richiama una volta. Provate le quattro letture in una scheda: prezzo di una
// carta, ricerca e prezzo insieme, prezzo di un sealed, ricerca di un sealed. Tutto il tempo passa dieci volte più in fretta.
const fs = require('fs');
const path = require('path');
const { caricaBackground, rispostaFinta } = require('./lib/carica-background');
const { cartellaEstensione } = require('./lib/cartella-estensione');
const { controlla, uguale, chiudi } = require('./lib/verifica');

const CM = 'https://www.cardmarket.com';
const B = CM + '/it/Pokemon/Products/Singles/30th-Celebration/';
const P = CM + '/it/Pokemon/Products/';
const slug = (u) => String(u || '').split('?')[0].split('/').pop();
const riga = (prezzo) => `<div class="article-row"><div class="product-attributes"><span aria-label="Italiano"></span></div><div class="price-container"><span class="fw-bold">${prezzo} €</span></div>
  <a class="btn btn-sm btn-primary" role="button"><span class="fonticon-cart"></span></a></div>`;
const pagina = (url, h1, sotto, prezzo) => `<html><head><title>${h1} | Cardmarket</title><meta property="og:url" content="${url}">
  <meta property="og:image" content="https://product-images.s3.cardmarket.com/51/X/1/1.jpg"></head><body><a id="account-dropdown">utente</a><h1>${h1}<span class="h4 text-muted"> ${sotto}</span></h1>${riga(prezzo)}</body></html>`;
const carta = (n, prezzo) => [B + 'Pikachu-30C0' + n, pagina(B + 'Pikachu-30C0' + n, `Pikachu  (30C 0${n})`, '30° Anniversario - Singles', prezzo)];
const sealed = (perc, nome, prezzo) => [P + perc, pagina(P + perc, nome, perc.split('/')[0].replace(/-/g, ' '), prezzo)];
const risultati = (links) => `<html><head><title>Risultati Di Ricerca | Cardmarket</title></head><body><a id="account-dropdown">utente</a><h1>Risultati Di Ricerca</h1>
  ${links.map(([u, nome]) => `<div class="row"><a href="${u.replace(CM, '')}"><span>${nome}</span><span>Da 1,00 €</span></a></div>`).join('')}</body></html>`;

const VECCHIA = B + 'Pikachu-30C027', GIUSTA = B + 'Pikachu-30C033';
const TIN = P + 'Tins/Tin-Vecchia', BOX = P + 'Booster-Boxes/Box-Giusto';
const CERCA = P + 'Search?searchMode=v2&searchString=Pikachu+30C+033', CERCA_BOX = P + 'Search?searchMode=v2&searchString=Box+Giusto&language=5';
const PAGINE = Object.fromEntries([carta('27', '27,00'), carta('33', '33,00'), sealed('Tins/Tin-Vecchia', 'Tin Vecchia', '12,00'), sealed('Booster-Boxes/Box-Giusto', 'Box Giusto', '140,00'),
  [CERCA, risultati([[GIUSTA, 'Pikachu']])], [CERCA_BOX, risultati([[BOX, 'Box Giusto']])]]);

(async () => {
  const EXT = cartellaEstensione();
  const versione = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8')).version;
  const [maj, min] = versione.split('.').map(Number);
  if (!(maj > 5 || (maj === 5 && min >= 88))) { console.log(`Versione ${versione}: prova dalla 5.88, saltata`); chiudi(); return; }
  const sharedJs = fs.readFileSync(path.join(EXT, 'shared.js'), 'utf8');

  // ritardo(n, pagina) → ms veri (×10 per l'estensione) in cui la scheda resta su quella di prima, n = quante volte è stata chiesta
  async function leggi(primaCe, ritardo, lettura) {
    const chieste = {};
    const { ctx, env } = caricaBackground({ version: versione, sharedJs, acceleraTutto: 10, pagine: { ...PAGINE },
      paginaInRitardo: (url) => ritardo((chieste[url] = (chieste[url] || 0) + 1), url),
      fetch: async (url) => (url.startsWith(CM) ? rispostaFinta('', 403) : null) });
    // le pagine finte si preparano prima: su un computer lento il loro primo caricamento non deve contare come attesa
    for (const u of Object.keys(PAGINE)) {
      const t = await env.chrome.tabs.create({ url: u, active: false });
      await env.chrome.scripting.executeScript({ target: { tabId: t.id }, func: () => document.title });
      env.chrome.tabs.remove(t.id);
    }
    const scheda = await env.chrome.tabs.create({ url: primaCe, active: false });
    await new Promise(r => setTimeout(r, 100)); // nella scheda c'è la carta di prima, aperta da un secondo
    env.log.tabs.length = 0;
    const r = await lettura(ctx, scheda.id);
    return { r, chieste: env.log.tabs.filter(t => t[0] === 'update').map(t => slug(t[2])), errori: env.log.errori };
  }
  const SUBITO = () => 0, TARDI = () => 250, SPARITA = (n) => (n === 1 ? Infinity : 0), MAI = () => Infinity;

  const LETTURE = [
    { nome: 'prezzo di una carta', prima: VECCHIA, vai: (ctx, tab) => ctx._leggiPrezzoDaSingles(GIUSTA + '?language=5', tab),
      cosa: (r) => [r.prezzo, r.codice], giusto: [33, '30C 033'], niente: [null, null], chiesta: ['Pikachu-30C033'] },
    { nome: 'ricerca e prezzo insieme', prima: VECCHIA, vai: (ctx, tab) => ctx._risolviNomeEPrezzoUnicaTab(CERCA, 'IT', 'NM', '', false, tab),
      cosa: (r) => [r.prezzo, r.codice, slug(r.urlSingles)], giusto: [33, '30C 033', 'Pikachu-30C033'], niente: [null, null, ''], chiesta: ['Search', 'Pikachu-30C033'] },
    { nome: 'prezzo di un sealed', prima: TIN, vai: (ctx, tab) => ctx._leggiPrezzoSealed(BOX + '?language=5', tab),
      cosa: (r) => [r.prezzo, r.nome || null], giusto: [140, 'Box Giusto'], niente: [null, null], chiesta: ['Box-Giusto'] },
    { nome: 'ricerca di un sealed', prima: TIN, vai: (ctx, tab) => ctx._risolviProdottoSealedTab(CERCA_BOX, 'IT', tab),
      cosa: (r) => [slug(r.urlProdotto)], giusto: ['Box-Giusto'], niente: [''], chiesta: ['Search'] },
  ];
  const doppie = (x) => x.flatMap(y => [y, y]);
  const prove = await Promise.all(LETTURE.map(async (l) => ({ l, esiti: await Promise.all([SUBITO, TARDI, SPARITA, MAI].map(ritardo => leggi(l.prima, ritardo, l.vai))) })));
  for (const { l, esiti: [subito, tardi, sparita, mai] } of prove) {
    uguale(`${l.nome}: pagina già pronta, letta come sempre`, [l.cosa(subito.r), subito.chieste], [l.giusto, l.chiesta]);
    uguale(`${l.nome}: pagina in ritardo, non si legge quella di prima`, [l.cosa(tardi.r), tardi.chieste], [l.giusto, l.chiesta]);
    uguale(`${l.nome}: dopo 8 secondi c'è ancora quella di prima, quella giusta si richiama`, [l.cosa(sparita.r), sparita.chieste], [l.giusto, doppie(l.chiesta)]);
    uguale(`${l.nome}: se non arriva mai, nessun risultato (e si richiama una volta sola)`, [l.cosa(mai.r), mai.chieste], [l.niente, doppie(l.chiesta.slice(0, 1))]);
    uguale(`${l.nome}: nessun errore`, [subito, tardi, sparita, mai].flatMap(x => x.errori), []);
  }

  // ── la riga della coda dall'inizio alla fine: Pikachu 30C 033 subito dopo la 30C 027, con la lettura diretta rifiutata ──
  {
    const x = await leggi(VECCHIA, TARDI, (ctx, tab) => ctx._leggiNomeDaCardmarket(GIUSTA, 'IT', 'NM', '', false, 0, tab, null, CERCA));
    uguale('coda: "Pikachu 30C 033" letta dopo la 30C 027 resta la 30C 033', [x.r.codice, x.r.prezzo, slug(x.r.urlSingles)], ['30C 033', 33, 'Pikachu-30C033']);
  }
  controlla('scheda nuova (niente pagina di prima): letta come sempre', (await leggi(VECCHIA, MAI, (ctx) => ctx._leggiPrezzoDaSingles(GIUSTA, null))).r.prezzo === 33);
  chiudi();
})().catch(e => { console.log('CRASH', e.stack); process.exit(1); });

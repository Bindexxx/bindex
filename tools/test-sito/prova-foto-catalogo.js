// Le foto che non sono nostre (31/12/2026): passano da images.weserv.nl, che le rimpicciolisce; se quel servizio non
// risponde si prendono dall'archivio di partenza (utils/comuni.js). Pagine vere in Chromium, Supabase e foto finti.
//   - servizio in funzione: agli archivi non si chiede niente;
//   - servizio fermo: le foto si vedono lo stesso, e dopo le prime tre si va subito all'archivio;
//   - foto che non c'è da nessuna parte, o di un sito che non ammettiamo: sparisce, come prima;
//   - vale anche nelle pagine che si aprono con un link (la loro Content-Security-Policy ammette gli archivi).
const { uguale, chiudi } = require('./lib/verifica');
const { IO, carta, lancia, apriSito } = require('./lib/sito-finto');

const PUNTO = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const SERVIZIO = 'images.weserv.nl', NOSTRO = 'xpfibrzsffurdlypxnrw.supabase.co', CARDMARKET = 'product-images.s3.cardmarket.com';
const ARCHIVI = ['assets.tcgdex.net', 'images.pokemontcg.io', 'images.scrydex.com'];
// Indirizzi nuovi a ogni giro: una foto già vista il browser non la richiede.
let giro = 0;
const degliArchivi = () => [`https://assets.tcgdex.net/en/sv/sv03/${++giro}/low.webp`, `https://images.pokemontcg.io/ex10/${giro}.png`, `https://images.scrydex.com/pokemon/tk5a-${giro}/small`];
const diTuttiITipi = () => [...degliArchivi(), `https://assets.tcgdex.net/en/sv/manca/${giro}/low.webp`, `https://${CARDMARKET}/51/OBF/${giro}/${giro}.jpg`, `https://${NOSTRO}/storage/v1/object/public/immagini-carte/${giro}.jpg`];

// Foto finte. In `chiamati` finisce il sito a cui si è chiesta ognuna.
const conFoto = (stato, chiamati) => (cx) => cx.route(u => [SERVIZIO, CARDMARKET, ...ARCHIVI].includes(u.hostname) || u.pathname.startsWith('/storage/'), (r) => {
  const u = new URL(r.request().url());
  chiamati.push(u.hostname);
  const no = /manca/.test(u.href) || u.hostname === CARDMARKET || (u.hostname === SERVIZIO && stato.fermo);
  return r.fulfill(no ? { status: 503, body: '' } : { status: 200, contentType: 'image/png', body: PUNTO });
});
const conta = (chiamati, ...siti) => siti.map(s => chiamati.filter(c => c === s).length);

// Le foto come nelle tessere del sito (l'onerror le toglie): si aspetta che siano arrivate tutte e si dice da dove vengono quelle che si vedono.
const mostra = (pg, elenco) => pg.evaluate(async (elenco) => {
  const d = document.createElement('div');
  d.innerHTML = elenco.map(u => `<img src="${_urlImmagineVisualizzabile(u, 96)}" alt="" onerror="this.remove()">`).join('');
  document.body.append(d);
  for (let quieti = 0, fine = performance.now() + 10000; quieti < 3 && performance.now() < fine;) {
    await new Promise(ok => setTimeout(ok, 40));
    quieti = [...d.children].every(i => i.complete) ? quieti + 1 : 0;
  }
  const siti = [...d.children].filter(i => i.naturalWidth > 0).map(i => new URL(i.src).hostname).sort();
  const rimaste = d.children.length;
  d.remove();
  return { siti, rotte: rimaste - siti.length };
}, elenco);

(async () => {
  const browser = await lancia();
  const errori = [];

  // ── l'app
  const stato = { fermo: false }, chiamati = [];
  const carte = diTuttiITipi().map((immagine, i) => carta(i + 1, { immagine }));
  const p = await apriSito(browser, 'index.html', { dentro: true, risposte: { carte }, prepara: conFoto(stato, chiamati) });
  const pronta = () => p.pg.waitForFunction(() => typeof carteReali !== 'undefined' && carteReali.length === 6 && !!document.querySelector('.widget-tile'), null, { timeout: 20000 });
  await pronta();

  uguale('servizio in funzione: le foto degli altri passano da lì, la nostra no', await mostra(p.pg, diTuttiITipi()), { siti: [...Array(4).fill(SERVIZIO), NOSTRO], rotte: 0 });
  chiamati.length = 0;
  await mostra(p.pg, degliArchivi());
  uguale('…e agli archivi non si chiede niente', conta(chiamati, SERVIZIO, ...ARCHIVI), [3, 0, 0, 0]);

  stato.fermo = true; chiamati.length = 0;
  uguale('servizio fermo: le stesse foto, prese dagli archivi; quelle che non ci sono spariscono', await mostra(p.pg, diTuttiITipi()), { siti: [...ARCHIVI, NOSTRO].sort(), rotte: 0 });
  uguale('…si riprova una volta sola, e mai con Cardmarket', conta(chiamati, SERVIZIO, ...ARCHIVI, CARDMARKET), [5, 2, 1, 1, 0]);
  chiamati.length = 0;
  uguale('…dopo tre foto si va subito agli archivi', [await mostra(p.pg, degliArchivi()), conta(chiamati, SERVIZIO)], [{ siti: ARCHIVI, rotte: 0 }, [0]]);
  stato.fermo = false;
  await mostra(p.pg, diTuttiITipi());      // quella di Cardmarket passa sempre dal servizio: se arriva, è tornato
  uguale('…e quando il servizio torna si ricomincia a usarlo', await mostra(p.pg, degliArchivi()), { siti: Array(3).fill(SERVIZIO), rotte: 0 });

  stato.fermo = true;
  await p.pg.reload({ waitUntil: 'load' });
  await pronta();
  await p.pg.evaluate(() => apriDettaglioWidget('collezione', null));
  const inCollezione = () => p.pg.evaluate(() => [...new Set([...document.querySelectorAll('.view-section.active img')].filter(i => i.naturalWidth > 0).map(i => new URL(i.src).hostname))].filter(h => h !== location.hostname).sort());
  await p.pg.waitForFunction(() => new Set([...document.querySelectorAll('.view-section.active img')].filter(i => i.naturalWidth > 0).map(i => i.src)).size >= 4, null, { timeout: 15000 }).catch(() => {});
  uguale('Collezione col servizio fermo: le foto ci sono', await inCollezione(), [...ARCHIVI, NOSTRO].sort());
  errori.push(...p.errori);
  await p.chiudi();

  // ── le pagine che si aprono con un link
  for (const pagina of ['binder-pubblico.html?b=00000000-0000-4000-8000-0000000000bb', 'wishlist.html?u=' + IO.id, 'scaffali-pubblico.html?s=00000000-0000-4000-8000-0000000000bb']) {
    const q = await apriSito(browser, pagina, { prepara: conFoto({ fermo: true }, []) });
    await q.pg.waitForFunction(() => typeof _urlImmagineVisualizzabile === 'function');
    uguale(`${pagina.split('?')[0]}: le foto si vedono col servizio fermo`, await mostra(q.pg, degliArchivi()), { siti: ARCHIVI, rotte: 0 });
    errori.push(...q.errori);
    await q.chiudi();
  }
  uguale('nessun errore JavaScript', errori, []);
  await browser.close();
  chiudi();
})().catch((e) => { console.error(e); process.exit(1); });

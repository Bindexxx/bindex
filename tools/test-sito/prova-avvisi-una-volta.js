// Avvisi della tendina per i match e per il prezzo obiettivo (1/1/2027): index.html vero in Chromium, database finto.
//   - ogni match e ogni carta arrivata al prezzo obiettivo si dicono una volta sola, anche riaprendo il sito;
//   - una lettura che non riesce non fa dimenticare quelli già detti;
//   - un prezzo che risale e poi torna all'obiettivo si dice di nuovo; da tre novità in su, un avviso solo;
//   - valgono anche i match dei sealed; quelli nascosti, anche da un altro dispositivo, non si dicono e non si contano.
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const { uguale, chiudi } = require('./lib/verifica');
const { IO, apriSito, carta, lancia, tabella } = require('./lib/sito-finto');

(async () => {
  const browser = await lancia();
  const voluta = (id, nome, prezzo, obiettivo) => ({ id, owner_id: IO.id, nome, codice: 'OBF 1', qty: 1, lingua: 'IT', condizione: 'NM', url: null, prezzo, prezzo_obiettivo: obiettivo, created_at: '2026-12-01T10:00:00Z' });
  const db = { carte: [carta(1)], wishlist: [voluta('w1', 'Mew', 10, 12), voluta('w2', 'Pikachu', 20, 15)] };
  const vuole = (n, chi = 'Bea') => ({ mia_carta_id: 'mia' + n, altra_wishlist_id: 'loro' + n, altro_owner_id: '00000000-0000-4000-8000-0000000000bb', altro_nickname: chi, mio_nome: 'Carta ' + n, mio_prezzo: 5 });
  let scambio = [vuole(1)], sealedMiei = [], sealedLoro = [], nascosti = [];
  const guaste = new Set();                       // tabelle e funzioni che non rispondono
  const { pg, errori } = await apriSito(browser, 'index.html', { dentro: true,
    risposte: { carte: tabella(db, 'carte'), wishlist: tabella(db, 'wishlist'), trova_match_scambio_wishlist: () => scambio, trova_match_wishlist_scambio: [{ mia_wishlist_id: 'w1', altra_carta_id: 'c9', altro_nickname: 'Leo' }],
      trova_match_scambio_wishlist_sealed: () => sealedMiei, trova_match_wishlist_scambio_sealed: () => sealedLoro, preferenze_utente: () => [{ match_nascosti: JSON.stringify(nascosti) }] },
    prepara: async (cx) => {
      await cx.route(u => guaste.has(u.pathname.split('/').pop()), r => r.fulfill({ status: 500, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: '{"message":"giù"}' }));
      // Quelli non letti dello stesso tipo la tendina li mette insieme: qui si contano uno per uno.
      await cx.addInitScript(() => {
        let barra; window.detti = [];
        Object.defineProperty(window, 'CSBar', { get: () => barra, set: (b) => {
          const avvisa = b.avvisa; barra = b;
          b.avvisa = (tipo, altro) => { const id = avvisa(tipo, altro); if (id && /match-trovato|prezzo-obiettivo/.test(tipo)) window.detti.push(altro.text); return id; };
        } });
      });
    } });
  const pronta = () => pg.waitForFunction(() => typeof carteReali !== 'undefined' && carteReali.length === 3 && !_carteDaCache && typeof CSBar !== 'undefined' && _matchLettiIl, null, { timeout: 20000 });
  // un giro di controlli: che cosa si è detto da quello prima
  const giro = () => pg.evaluate(async () => { await caricaCarteReali(); await aggiornaBadgeMatch(); return window.detti.splice(0).sort(); });
  const costa = (id, prezzo) => { db.wishlist.find(w => w.id === id).prezzo = prezzo; };
  const MEW = 'Mew ha raggiunto il tuo prezzo obiettivo.', PIKACHU = 'Pikachu ha raggiunto il tuo prezzo obiettivo.';

  await pronta();
  uguale('la prima volta li dice', await giro(), ['Hai una carta che interessa a Bea.', 'Leo ha una carta della tua Wishlist.', MEW]);
  uguale('al giro dopo niente', await giro(), []);
  await pg.reload();
  await pronta();
  uguale('riaperto il sito, niente di nuovo', await giro(), []);

  scambio.push(vuole(2, 'Ugo'));
  uguale('un match nuovo: solo quello', await giro(), ['Hai una carta che interessa a Ugo.']);
  guaste.add('trova_match_scambio_wishlist');
  uguale('una lettura non riuscita non dice niente', await giro(), []);
  guaste.clear();
  uguale('…e quando torna non si ripetono', await giro(), []);

  costa('w2', 14);
  uguale('una carta arriva all\'obiettivo', await giro(), [PIKACHU]);
  guaste.add('carte');
  uguale('la collezione non si legge: niente', await giro(), []);
  guaste.clear();
  uguale('…e dopo non si ripete', await giro(), []);
  costa('w2', 20);
  uguale('risale: niente', await giro(), []);
  costa('w2', 13);
  uguale('torna all\'obiettivo: si dice di nuovo', await giro(), [PIKACHU]);

  scambio.push(vuole(3), vuole(4), vuole(5, 'Ugo'));
  uguale('tre insieme: un avviso solo', await giro(), ['3 tue carte interessano a Bea e Ugo.']);
  scambio = scambio.slice(0, 1);
  await giro();
  scambio.push(vuole(2, 'Ugo'));
  uguale('un match finito che ritorna è nuovo', await giro(), ['Hai una carta che interessa a Ugo.']);
  const numeri = () => pg.evaluate(() => [_numNuoviMatchScambio, _numNuoviMatchWishlist]);
  uguale('i numeri della pagina Match restano giusti', await numeri(), [2, 1]);

  sealedMiei = [{ mio_prodotto_id: 'p1', altra_wishlist_sealed_id: 'q1', altro_nickname: 'Bea' }];
  sealedLoro = [{ mia_wishlist_sealed_id: 'q2', altro_prodotto_id: 'p2', altro_nickname: 'Leo' }];
  uguale('anche i sealed', await giro(), ['Hai un sealed che interessa a Bea.', 'Leo ha un sealed della tua Wishlist.']);
  uguale('…si contano, e si dicono una volta', [await numeri(), await giro()], [[3, 2], []]);
  nascosti = ['mia1_loro1', 's_p1_q1', 'mia6_loro6'];
  scambio.push(vuole(6));
  uguale('quelli nascosti non si dicono e non si contano', [await giro(), await numeri()], [[], [1, 2]]);
  nascosti.push('mia7_loro7');
  scambio.push(vuole(7));
  guaste.add('preferenze_utente');
  uguale('se non si sa quali sono nascosti non si dice niente', [await giro(), await numeri()], [[], [1, 2]]);
  guaste.clear();
  uguale('nessun errore nella pagina', errori, []);
  await browser.close();
  chiudi();
})().catch((e) => { console.log('CRASH', e.stack); process.exit(1); });

// Campi e finestre sullo schermo piccolo (31/12/2026): pagine vere in Chromium, Supabase finto (lib/sito-finto.js).
//   - dove si usa il dito ogni campo ha il testo da almeno 16 pixel, in tutte le sezioni, nelle finestre e nelle pagine
//     pubbliche: sotto quella misura iPhone ingrandisce la pagina quando lo tocchi. Sul PC restano com'erano;
//   - le finestre alte cominciano sotto la barra di stato: il titolo e la X si vedono e si toccano, anche su un
//     portatile con lo schermo basso;
//   - i comandi piccoli si prendono anche toccando un po' intorno, e nell'Inserimento si legge cosa si è scelto.
const { controlla, uguale, chiudi } = require('./lib/verifica');
const { IO, carta, lancia, apriSito } = require('./lib/sito-finto');

const carte = Array.from({ length: 12 }, (_, i) => carta(i, { qty: 1 + (i % 2) }));
const binder = { leggi_binder_pubblico: carte.map(c => ({ ...c, qty: 3 })), leggi_binder_pubblico_info: [{ nome: 'Prova', tipo: 'scambio', location_valore: null, layout: '3x3', colore: null, owner_id: IO.id, nickname: 'Uno' }] };
const risposte = { carte, location: ['Album', 'Scatola'].map((nome, i) => ({ id: 'l' + i, owner_id: IO.id, nome })), ...binder };
const telefono = (width, height) => ({ viewport: { width, height }, hasTouch: true, isMobile: true });

// I campi di tutta la pagina, anche nelle finestre chiuse, col testo sotto i 16 pixel. Quelli della tabella di prima non si vedono mai.
const piccoli = (pg) => pg.evaluate(() => [...document.querySelectorAll('input, select, textarea')]
  .filter(e => !/^(checkbox|radio|range|color|hidden|file)$/.test(e.type) && parseFloat(getComputedStyle(e).fontSize) < 16)
  .map(e => e.id || e.placeholder || e.className || e.tagName));

// Che cosa si tocca al centro dell'elemento, spostandosi di dx e dy: true se è proprio lui.
const siTocca = (pg, selettore, dx = 0, dy = 0) => pg.evaluate(([s, dx, dy]) => {
  const e = [...document.querySelectorAll(s)].find(x => x.getClientRects().length);
  if (!e) return null;
  const r = e.getBoundingClientRect();
  return e.contains(document.elementFromPoint(r.left + r.width / 2 + dx, r.top + r.height / 2 + dy));
}, [selettore, dx, dy]);

// Inserimento: i menu in alto dove la scelta non ci sta, con la larghezza che ha il testo.
async function menuTagliati(pg) {
  await pg.evaluate(() => apriDettaglioWidget('inserimento', null));
  await pg.waitForFunction(() => document.querySelectorAll('#selectLocationComune option').length > 0);
  return pg.evaluate(() => ['selectLocationComune', 'selectLocation2Comune'].filter(id => {
    const e = document.getElementById(id), penna = document.createElement('canvas').getContext('2d'), stile = getComputedStyle(e);
    penna.font = `${stile.fontWeight} ${stile.fontSize} ${stile.fontFamily}`;
    return penna.measureText(e.selectedOptions[0].text).width + 20 > e.clientWidth;      // 20 = la freccia
  }));
}

(async () => {
  const browser = await lancia();
  const errori = [];
  const app = async (contesto) => {
    const p = await apriSito(browser, 'index.html', { dentro: true, risposte, contesto });
    await p.pg.waitForFunction(() => typeof carteReali !== 'undefined' && carteReali.length === 12 && !!document.querySelector('.widget-tile'), null, { timeout: 20000 });
    return { ...p, chiudi: () => { errori.push(...p.errori); return p.chiudi(); } };
  };

  // ── i campi, sezione per sezione
  let p = await app(telefono(390, 844));
  controlla('Home: i pallini delle pagine si prendono anche 12 pixel sopra', await siTocca(p.pg, '.widget-puntino', 0, -12) !== false);
  const sezioni = await p.pg.evaluate(() => [...document.querySelectorAll('.view-section')].map(e => e.id).filter(id => id !== 'home' && id !== 'bustina'));
  const sotto = {};
  for (const sezione of sezioni) {
    await p.pg.evaluate((s) => apriDettaglioWidget(s, null), sezione);
    await p.pg.waitForTimeout(150);
    for (const campo of await piccoli(p.pg)) sotto[campo] = sezione;
  }
  uguale(`telefono: nelle ${sezioni.length} sezioni e nelle finestre ogni campo ha il testo da 16 pixel`, sotto, {});
  await p.chiudi();

  // ── finestre alte e Inserimento su un telefono piccolo
  p = await app(telefono(360, 640));
  uguale('Inserimento: si legge cosa si è scelto per location e contenitore', await menuTagliati(p.pg), []);
  const finestre = async (pg) => {
    await pg.evaluate(() => apriDettaglioWidget('visualizzazione', null));
    await pg.waitForTimeout(400);
    const coperte = [];
    for (const id of ['editCardModal', 'editSealedModal', 'editWishlistSealedModal', 'graficoModal', 'prezziScadutiModal']) {
      await pg.evaluate((id) => { if (id === 'editCardModal') apriModificaCarta(carteReali[0].id); else document.getElementById(id).style.display = 'flex'; }, id);
      await pg.waitForTimeout(80);
      if (!await siTocca(pg, `#${id} .close-modal-btn`) || !await siTocca(pg, `#${id} h3`)) coperte.push(id);
      await pg.evaluate((id) => { document.getElementById(id).style.display = 'none'; }, id);
    }
    await pg.evaluate(() => apriFlipCardHome(carteReali[0].id));
    await pg.waitForTimeout(400);
    if (!await siTocca(pg, '#immagineModal .close-modal-btn')) coperte.push('immagineModal');
    return coperte;
  };
  uguale('telefono 360×640: titolo e X delle finestre non finiscono sotto la barra', await finestre(p.pg), []);
  await p.chiudi();
  p = await app({ viewport: { width: 1280, height: 620 } });
  uguale('portatile 1280×620: nemmeno qui', await finestre(p.pg), []);
  uguale('…e anche qui nell’Inserimento si legge cosa si è scelto', await menuTagliati(p.pg), []);
  controlla('PC: i campi restano com’erano', (await piccoli(p.pg)).includes('pzSoglia'));
  await p.chiudi();

  // ── le altre pagine
  for (const pagina of ['binder-pubblico.html?binder=' + IO.id, 'scaffali-pubblico.html', 'wishlist.html', 'admin.html']) {
    p = await apriSito(browser, pagina, { risposte, contesto: telefono(390, 844) });
    await p.pg.waitForTimeout(300);
    uguale(`${pagina.split('?')[0]}: ogni campo ha il testo da 16 pixel`, await piccoli(p.pg), []);
    if (pagina.startsWith('binder')) {
      await p.pg.waitForSelector('.bx-slot-btn');
      uguale('…e il + sulla carta si prende anche se si sbaglia di poco', [await siTocca(p.pg, '.bx-slot-btn'), await siTocca(p.pg, '.bx-slot-btn', -17, 0), await siTocca(p.pg, '.bx-slot-btn', 0, -17)], [true, true, true]);
    }
    errori.push(...p.errori);
    await p.chiudi();
  }

  uguale('nessun errore JavaScript', errori, []);
  await browser.close();
  chiudi();
})().catch((e) => { console.error(e); process.exit(1); });

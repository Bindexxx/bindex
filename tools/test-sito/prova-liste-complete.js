// Liste lunghe ed esportazione dei dati (30/12/2026), senza browser, coi file veri di data/ e
// ui/account.ui.js. Il Supabase finto si comporta come quello vero: mai più di 1.000 righe per
// chiamata, senza dirlo, e a parità di ordinamento le righe cambiano posto da una chiamata all'altra.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { RADICE } = require('./lib/pagine');
const { controlla, chiudi } = require('./lib/verifica');

const MASSIMO = 1000;
const tabelle = {}, rotte = new Set();
let chiamate = 0;

function richiesta(righeDi, nome) {
  const filtri = [], ordini = [];
  let da = 0, a = Infinity;
  const q = {
    select: () => q,
    eq: (c, v) => { filtri.push([c, v]); return q; },
    order: (c, o) => { ordini.push([c, !(o && o.ascending === false)]); return q; },
    range: (x, y) => { da = x; a = y; return q; },
    then: (ok, ko) => Promise.resolve().then(() => {
      chiamate++;
      if (rotte.has(nome)) return { data: null, error: { message: 'DB finto: ' + nome } };
      let r = righeDi().filter(x => filtri.every(([c, v]) => x[c] === v));
      if (chiamate % 2) r = r.slice().reverse();
      r = r.slice().sort((x, y) => {
        for (const [c, su] of ordini) if (x[c] !== y[c]) return (x[c] < y[c] ? -1 : 1) * (su ? 1 : -1);
        return 0;
      });
      return { data: r.slice(da, Math.min(a + 1, da + MASSIMO)), error: null };
    }).then(ok, ko),
  };
  return q;
}

const avvisi = [], file = [];
const contesto = vm.createContext({
  console: { ...console, error() {} }, Promise, Date, JSON, Set, Object, String,
  supabaseClient: {
    from: (t) => richiesta(() => tabelle[t] || [], t),
    rpc: (f) => richiesta(() => tabelle[f] || [], f),
  },
  authGetUserId: async () => 'u1',
  mostraAvviso: (t) => avvisi.push(t),
  Blob: class { constructor(p) { this.testo = p.join(''); } },
  URL: { createObjectURL: (b) => { file.push(b.testo); return 'blob:x'; }, revokeObjectURL() {} },
  document: { createElement: () => ({ click() {} }), getElementById: () => null, addEventListener() {} },
  window: {},
});
for (const f of ['utils/pagination.utils.js', 'data/cards.repository.js', 'data/sealed.repository.js', 'data/wishlist-sealed.repository.js',
  'data/binder.repository.js', 'data/scaffali.repository.js', 'data/binder-pubblico.repository.js', 'data/scaffali-pubblico.repository.js',
  'data/wishlist.repository.js', 'ui/account.ui.js']) {
  vm.runInContext(fs.readFileSync(path.join(RADICE, f), 'utf8'), contesto, { filename: f });
}

const id = (p, i) => p + String(i).padStart(5, '0');
// Pochi nomi diversi: le righe pari si mescolano tra una chiamata e l'altra.
const righe = (p, n, altro = {}) => Array.from({ length: n }, (_, i) => ({ id: id(p, i), owner_id: 'u1', nome: 'Nome ' + (i % 3), created_at: 'x', immagine: 'foto', ...altro }));
const tutte = (r, n, chiave = 'id') => !r.error && r.data.length === n && new Set(r.data.map(x => x[chiave])).size === n;

(async () => {
  for (const f of ['leggi_binder_pubblico', 'leggi_scaffale_pubblico', 'leggi_wishlist_condivisa', 'leggi_wishlist_sealed_condivisa']) tabelle[f] = righe('p', 2400);
  controlla('binder pubblico con 2.400 carte: ci sono tutte, una volta sola', tutte(await contesto.binderPubblicoLeggiCarte('b'), 2400));
  controlla('scaffale pubblico con 2.400 prodotti: tutti', tutte(await contesto.scaffaliPubblicoLeggiProdotti('s'), 2400));
  controlla('wishlist pubblica con 2.400 carte: tutte', tutte(await contesto.wishlistLeggiCondivisa('u1'), 2400));
  controlla('wishlist sealed pubblica con 2.400 prodotti: tutti', tutte(await contesto.wishlistSealedLeggiCondivisa('u1'), 2400));
  tabelle.leggi_binder_pubblico = righe('p', 1000);
  controlla('esattamente 1.000 carte: tutte', tutte(await contesto.binderPubblicoLeggiCarte('b'), 1000));
  tabelle.leggi_binder_pubblico = [];
  controlla('binder vuoto: lista vuota, nessun errore', tutte(await contesto.binderPubblicoLeggiCarte('b'), 0));
  rotte.add('leggi_binder_pubblico');
  controlla('errore del DB: arriva a chi chiama', !!(await contesto.binderPubblicoLeggiCarte('b')).error);
  rotte.clear();

  tabelle.carte = [...righe('c', 2100, { stato: 'collezione' }), ...righe('v', 5, { stato: 'venduta' })];
  tabelle.wishlist = righe('w', 1500);
  tabelle.prodotti_sealed = [...righe('s', 1200, { stato: 'collezione' }), ...righe('t', 3, { stato: 'venduta' })];
  tabelle.wishlist_sealed = righe('x', 1100);
  tabelle.scaffale_prodotti = Array.from({ length: 1300 }, (_, i) => ({ owner_id: 'u1', scaffale_id: 's1', prodotto_id: id('s', i), quantita_offerta: 1 }));
  controlla('collezione con nomi uguali: nessuna carta persa o doppia tra i blocchi', tutte(await contesto._selectTuttePagine(contesto.cardsQueryCollezione('u1')), 2100));
  controlla('sealed: tutti quelli in collezione', tutte(await contesto.sealedListMie('u1'), 1200));
  controlla('scaffali: tutti i prodotti', tutte(await contesto.scaffaleProdottiTuttiUtente('u1'), 1300, 'prodotto_id')
    && tutte(await contesto.scaffaleProdottiQueryConQuantita('u1', 's1'), 1300, 'prodotto_id'));

  await contesto.esportaDati('json');
  const dati = JSON.parse(file.pop() || '[]');
  const conta = (o) => new Set(dati.filter(r => r._origine === o).map(r => r.id)).size;
  controlla('esportazione JSON: carte, wishlist, sealed e wishlist sealed, tutte', dati.length === 2105 + 1500 + 1203 + 1100
    && conta('carte') === 2105 && conta('wishlist') === 1500 && conta('sealed') === 1203 && conta('wishlist_sealed') === 1100, dati.length);
  controlla('esportazione: senza le immagini', dati.every(r => !('immagine' in r)));
  await contesto.esportaDati('csv');
  controlla('esportazione CSV: una riga per oggetto più l\'intestazione', (file.pop() || '').split('\n').length === 1 + 5908);
  for (const t of ['carte', 'wishlist', 'prodotti_sealed', 'wishlist_sealed']) {
    rotte.add(t); avvisi.length = 0; file.length = 0;
    await contesto.esportaDati('json');
    controlla(`esportazione con errore su ${t}: avviso e nessun file a metà`, file.length === 0 && avvisi.length === 1 && /non riuscita/.test(avvisi[0]), avvisi);
    rotte.clear();
  }
  chiudi();
})().catch((e) => { console.log('CRASH', e.stack); process.exit(1); });

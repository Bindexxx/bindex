// Liste lunghe ed esportazione dei dati (30 e 31/12/2026), senza browser, coi file veri di data/ e
// ui/account.ui.js. Il Supabase finto si comporta come quello vero: mai più di 1.000 righe per
// chiamata, senza dirlo, e a parità di ordinamento le righe cambiano posto da una chiamata all'altra.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { RADICE } = require('./lib/pagine');
const { controlla, uguale, chiudi } = require('./lib/verifica');

const MASSIMO = 1000;
const tabelle = {}, rotte = new Set();
let chiamate = 0;

function richiesta(righeDi, nome) {
  const filtri = [], ordini = [];
  let da = 0, a = Infinity, contate = false;
  const q = {
    select: (_, o) => { contate = !!(o && o.count); return q; },
    eq: (c, v) => { filtri.push(x => x[c] === v); return q; },
    in: (c, v) => { filtri.push(x => v.includes(x[c])); return q; },
    gt: (c, v) => { filtri.push(x => x[c] > v); return q; },
    gte: (c, v) => { filtri.push(x => x[c] >= v); return q; },
    is: (c, v) => { filtri.push(x => (x[c] ?? null) === v); return q; },
    not: () => q,
    or: () => q,
    order: (c, o) => { ordini.push([c, !(o && o.ascending === false)]); return q; },
    range: (x, y) => { da = x; a = y; return q; },
    then: (ok, ko) => Promise.resolve().then(() => {
      chiamate++;
      if (rotte.has(nome)) return { data: null, error: { message: 'DB finto: ' + nome } };
      let r = righeDi().filter(x => filtri.every(f => f(x)));
      const count = contate ? r.length : null;
      if (chiamate % 2) r = r.slice().reverse();
      r = r.slice().sort((x, y) => {
        for (const [c, su] of ordini) if (x[c] !== y[c]) return (x[c] < y[c] ? -1 : 1) * (su ? 1 : -1);
        return 0;
      });
      return { data: r.slice(da, Math.min(a + 1, da + MASSIMO)), error: null, count };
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
  Blob: class { constructor(p) { this.testo = p.join(''); } }, setTimeout() {},
  URL: { createObjectURL: (b) => { file.push(b.testo); return 'blob:x'; }, revokeObjectURL() {} },
  document: { createElement: () => ({ click() {} }), getElementById: () => null, addEventListener() {} },
  window: {},
});
for (const f of ['utils/pagination.utils.js', 'utils/scarica.js', 'data/cards.repository.js', 'data/sealed.repository.js', 'data/wishlist-sealed.repository.js',
  'data/binder.repository.js', 'data/scaffali.repository.js', 'data/binder-pubblico.repository.js', 'data/scaffali-pubblico.repository.js',
  'data/wishlist.repository.js', 'data/richieste-scambio.repository.js', 'data/prices.repository.js', 'data/photos.repository.js',
  'data/queue.repository.js', 'data/shop.repository.js', 'data/bustina.repository.js', 'data/admin.repository.js', 'data/cestino.repository.js',
  'ui/account.ui.js']) {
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
  controlla('scaffali: tutti i prodotti', tutte(await contesto.scaffaleProdottiTuttiUtente('u1'), 1300, 'prodotto_id'));

  // Una riga ogni quattro è chiusa: la tessera della home chiede solo le aperte.
  const stati = ['in_attesa', 'accettata', 'conclusa', 'in_attesa'];
  tabelle.richieste_scambio_righe = righe('r', 2400, { proprietario_id: 'u1', richiedente_id: 'u1', richieste_scambio: {} })
    .map((r, i) => ({ ...r, stato_riga: stati[i % 4] }));
  tabelle.richieste_scambio = righe('q', 1200, { tipo: 'proposta' }).map((r, i) => ({ ...r, stato_proposta: stati[i % 4] }));
  tabelle.leggi_scambio_per_proposta = righe('o', 1500, { tipo: 'carta' }).map(r => ({ ...r, oggetto_id: r.id }));
  tabelle.foto_carte = righe('f', 1500, { tabella: 'carte' });
  tabelle.correzioni_manuali_carte = righe('k', 1500);
  tabelle.storico_prezzi = righe('z', 1500, { carta_id: 'c1', tabella: 'carte' });
  tabelle.inventario_ricompense = righe('i', 3500, { tipo: 'bustina', quantita: 1, ottenuto_il: '2026-12-31' })
    .map((r, i) => (i < 1500 ? { ...r, tipo: 'polvere' } : r));
  tabelle.shop_acquisti = righe('a', 1500);
  tabelle.profiles = righe('p', 1500);
  tabelle.pending_requests = righe('n', 1500);
  tabelle.admin_audit_log = righe('l', 1500);
  tabelle.user_media = righe('m', 1500, { status: 'approved', source: 'upload', slot: 'card_back' });
  tabelle.dispositivi_estensione = righe('d', 1500).map(r => ({ ...r, owner_id: r.id, dispositivo: 'pc' }));
  const coppie = {
    trova_match_scambio_wishlist: ['mia_carta_id', 'altra_wishlist_id'],
    trova_match_wishlist_scambio: ['mia_wishlist_id', 'altra_carta_id'],
    trova_match_scambio_wishlist_sealed: ['mio_prodotto_id', 'altra_wishlist_sealed_id'],
    trova_match_wishlist_scambio_sealed: ['mia_wishlist_sealed_id', 'altro_prodotto_id'],
  };
  for (const [f, [mia, altra]] of Object.entries(coppie)) {
    tabelle[f] = righe('h', 2400).map((r, i) => ({ id: r.id, mio_nome: r.nome, [mia]: 'm' + (i % 30), [altra]: r.id }));
  }
  const c = contesto;
  for (const [cosa, legge, n, chiave] of [
    ['richieste ricevute', () => c.richiesteScambioRicevuteList('u1'), 2400],
    ['richieste ricevute, solo le aperte', () => c.richiesteScambioRicevuteList('u1', true), 1800],
    ['richieste inviate', () => c.richiesteScambioInviateList('u1'), 2400],
    ['proposte di scambio', () => c.scambiProposteList('u1'), 1200],
    ['proposte di scambio, solo le aperte', () => c.scambiProposteList('u1', true), 900],
    ['oggetti per una proposta', () => c.leggiScambioPerProposta('u2'), 1500],
    ...Object.keys(coppie).map(f => [f, () => c.trovaMatch(f, 'u1'), 2400]),
    ['foto delle carte', () => c.fotoCarteMie('u1'), 1500],
    ['carte da correggere', () => c.correzioniManualiLista('u1'), 1500],
    ['nomi delle carte da correggere', () => c.correzioniManualiNomi('u1'), 1500],
    ['prezzi del grafico', () => c.storicoPrezziGrafico('c1', 'carte'), 1500],
    ['bustine e altre ricompense', () => c.ricompenseAltreLeggi(), 2000],
    ['polvere guadagnata', () => c.polvereGuadagnataDa('2026-12-31'), 1500],
    ['admin, acquisti dello shop', () => c.shopAdminAcquistiLeggi(), 1500],
    ['admin, utenti', () => c.adminListaUtenti(), 1500],
    ['admin, utenti per il filtro', () => c.adminListaUtentiPerFiltro(), 1500],
    ['admin, nomi degli utenti', () => c.adminProfiliPerIds(tabelle.profiles.map(r => r.id)), 1500],
    ['admin, richieste', () => c._selectTuttePagine(c.adminQueryRichieste()), 1500],
    ['admin, registro da esportare', () => c._selectTuttePagine(c.adminQueryLogAdminEsportazione()), 1500],
    ['admin, immagini approvate', () => c.adminMediaApprovatiDaSincronizzare(), 1500],
    ['admin, dispositivi', () => c.adminDispositiviEstensione(), 1500],
  ]) controlla(`${cosa}: tutte le ${n} righe, una volta sola`, tutte(await legge(), n, chiave));

  tabelle.cestino = righe('y', 250).map((r, i) => ({ ...r, eliminato_il: i < 230 ? '2026-12-30' : '2026-11-01' }));
  const pagine = [];
  for (const da of [0, 100, 200]) pagine.push(await c.cestinoLista('2026-12-01', da, 100));
  controlla('cestino: 100 voci per volta, col totale e senza quelle scadute', pagine.every(x => !x.error && x.count === 230)
    && tutte({ data: pagine.flatMap(x => x.data) }, 230), pagine.map(x => [x.count, x.data.length]));

  await contesto.esportaDati('json');
  const dati = JSON.parse(file.pop() || '[]');
  const conta = (o) => new Set(dati.filter(r => r._origine === o).map(r => r.id)).size;
  controlla('esportazione JSON: carte, wishlist, sealed e wishlist sealed, tutte', dati.length === 2105 + 1500 + 1203 + 1100
    && conta('carte') === 2105 && conta('wishlist') === 1500 && conta('sealed') === 1203 && conta('wishlist_sealed') === 1100, dati.length);
  controlla('esportazione: senza le immagini', dati.every(r => !('immagine' in r)));
  await contesto.esportaDati('csv');
  controlla('esportazione CSV: una riga per oggetto più l\'intestazione', (file.pop() || '').split('\r\n').length === 1 + 5908);
  const vere = tabelle.carte;
  tabelle.carte = [{ id: 'c1', owner_id: 'u1', created_at: 'x', nome: 'Flabébé "ex"; oro', prezzo: 1234.5, calo: -2, nota: '=1+1', url: null, reverse: true }];
  for (const t of ['wishlist', 'prodotti_sealed', 'wishlist_sealed']) tabelle[t] = [];
  await contesto.esportaDati('csv');
  uguale('esportazione CSV: si apre giusta in Excel italiano (colonne, decimali, accenti, virgolette, formule spente)', file.pop(),
    '\uFEFFid;owner_id;created_at;nome;prezzo;calo;nota;url;reverse;_origine\r\nc1;u1;x;"Flabébé ""ex""; oro";1234,5;-2;\'=1+1;;true;carte');
  tabelle.carte = vere;
  for (const t of ['carte', 'wishlist', 'prodotti_sealed', 'wishlist_sealed']) {
    rotte.add(t); avvisi.length = 0; file.length = 0;
    await contesto.esportaDati('json');
    controlla(`esportazione con errore su ${t}: avviso e nessun file a metà`, file.length === 0 && avvisi.length === 1 && /non riuscita/.test(avvisi[0]), avvisi);
    rotte.clear();
  }
  chiudi();
})().catch((e) => { console.log('CRASH', e.stack); process.exit(1); });

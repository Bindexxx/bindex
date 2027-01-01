// Gem Pack cinesi (1/1/2027): sulla carta ci sono il numero e la versione, "CBB4 C 04 07/07" = n. 4, versione 7 di 7, che su
// Cardmarket è la pagina V7. L'Inserimento leggeva la n. 7. Senza browser, con un catalogo finto:
//   1. il numero come è stampato, in tutti i modi in cui si scrive: la versione giusta, scelta da sola;
//   2. se la versione non c'è, se il totale non torna o se manca la sigla si sceglie a mano, e non esce la carta di un altro set;
//   3. di una carta con 15 versioni si vedono tutte;
//   4. gli altri set si leggono come prima.
// Sulla versione di prima fallisce.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { RADICE } = require('./lib/pagine');
const { uguale, chiudi } = require('./lib/verifica');
const { indice: indiceAkn, espansione } = require('./lib/catalogo-finto');

const SET = [['CBB2C@CHN', 'Gem Pack Vol. 2', '2025-05-16'], ['CBB3C@CHN', 'Gem Pack Vol. 3', '2025-09-26'], ['CBB4C@CHN', 'Gem Pack Vol. 4', '2026-02-06'], ['CSGC@CHN', 'Eevee GX Box', '2021-01-01'], ['OBF', 'Ossidiana Infuocata', '2023-08-11', 197]]
  .map(([sigla, nome, data_uscita, base]) => ({ sigla, nome, tcgdex_id: null, carte_base: base || null, carte_totali: base || 9, lingua: sigla.split('@')[1] || 'INT', data_uscita }));
const setDi = new Map(SET.map(s => [s.sigla, s]));
const CARTE = [];
const versioni = (sigla, stampato, nomi) => nomi.forEach((nome, i) => {
  const codice = `${sigla.split('@')[0]} ${stampato}`, numero = CARTE.filter(c => c.sigla === sigla).length + 1, id = 1000 + CARTE.length;
  CARTE.push({ sigla, numero, variante: 'normale', nome, codice, immagine: null, cardmarket_id: id, cardmarket_url: `https://www.cardmarket.com/it/Pokemon/Products/Singles/Prova/${nome.replace(/ /g, '-')}${nomi.length > 1 ? '-V' + (i + 1) : ''}-${codice.replace(' ', '')}`, set_espansioni: setDi.get(sigla) });
});
const volte = (n, nome) => Array(n).fill(nome);
versioni('CBB2C@CHN', '01', [...volte(12, 'Eevee'), 'Eevee V', 'Eevee VMAX', 'Eevee']);
versioni('CBB2C@CHN', '04', volte(14, 'Flareon'));
versioni('CBB3C@CHN', '04', volte(7, 'Cubone'));
versioni('CBB4C@CHN', '04', volte(7, 'Eevee'));
versioni('CBB4C@CHN', '07', volte(7, 'Relicanth'));
versioni('CSGC@CHN', '007', ['Eevee']);
CARTE.push({ sigla: 'OBF', numero: 125, variante: 'normale', nome: 'Charizard-ex', codice: null, immagine: null, cardmarket_id: 1, cardmarket_url: null, set_espansioni: setDi.get('OBF') });

const voce = (name, sp, set, num, den, terna, lang = 'CHN') => ({ name, sp, set, lang, num, den, terna });
const VOCI = [voce('Eevee', 133, 'CSGC', '7', '22', 'CSGC@CHN|1|normale'), voce('Eevee', 133, 'CBB2C', '1', '15', 'CBB2C@CHN|1|normale'), voce('Charizard-ex', 6, 'SV03', '125', '197', 'OBF|125|normale', 'INT')];
const ESPANSIONI = [espansione('CSGC', null, [], ['CHN']), espansione('CBB2C', null, [], ['CHN']), espansione('SV03', 'OBF', ['OBF'])];
const akn = indiceAkn(VOCI).dati;

const sandbox = {
  console: { error() {}, log() {}, warn() {} }, document: { addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, getElementById: () => null, activeElement: null },
  setTimeout, clearTimeout, TextDecoder, Map, Set, Promise, Date, JSON, Infinity, escapeHtml: s => String(s == null ? '' : s),
  ricercaFileCarica: async () => ({ versione: 'x', indice: akn.buffer.slice(akn.byteOffset, akn.byteOffset + akn.byteLength), terne: Object.fromEntries(VOCI.map((v, i) => [i, v.terna])), specie: { eevee: 133, charizard: 6, flareon: 136, cubone: 104, relicanth: 369 }, espansioni: ESPANSIONI }),
  setEspansioniLeggiTutte: async () => SET,
  catalogoCartePerNumeri: async coppie => ({ data: CARTE.filter(c => coppie.some(x => x.sigla === c.sigla && x.numero === c.numero)), error: null }),
  catalogoCartePerCodice: async () => ({ data: [], error: null }),
  catalogoPrimeCarte: async (sigle, quante) => ({ data: CARTE.filter(c => sigle.includes(c.sigla) && c.numero <= quante), error: null }),
  catalogoCarteDiSet: async sigla => ({ data: CARTE.filter(c => c.sigla === sigla), error: null }),
};
vm.createContext(sandbox);
for (const f of ['utils/collezioni-classiche.js', 'utils/ricerca-indice.js', 'ui/selettore-carte.ui.js', 'ui/selettore-fila.ui.js']) vm.runInContext(fs.readFileSync(path.join(RADICE, f), 'utf8'), sandbox, { filename: f });
// catalogo_cerca (sql/132), quanto basta: nei set asiatici il numero è quello del codice
sandbox.catalogoCerca = async (p) => {
  const parole = String(p.nome || '').toLowerCase().split(/\s+/).filter(Boolean), stampato = c => (c.codice ? parseInt(/(\d+)$/.exec(c.codice)[1], 10) : c.numero);
  const righe = CARTE.filter(c => (p.numero == null || stampato(c) === p.numero) && (!p.sigle || p.sigle.includes(c.sigla)) && (!p.lingue || p.lingue.includes(c.set_espansioni.lingua))
    && (p.totale == null || c.set_espansioni.carte_base === p.totale) && parole.every(x => c.nome.toLowerCase().includes(x)))
    .sort((a, b) => b.set_espansioni.data_uscita.localeCompare(a.set_espansioni.data_uscita));
  const data = P._selRighePerPagine(righe);
  return { data: data.slice(0, p.limite || 12).map(r => ({ ...r, trovate: data.length })), error: null };
};
vm.runInContext('this._p = { _selCaricaSigle, _selLeggiTesto, _selEsegui, _selUnicaPrecisa, _selRicPrepara, _selRighePerPagine, _selFilaCerca, stato: () => _selRicStato };', sandbox);
const P = sandbox._p;

(async () => {
  P._selRicPrepara();
  while (P.stato() !== 'pronto') await new Promise(r => setTimeout(r, 10));
  const indice = await P._selCaricaSigle();
  // le carte proposte, "CODICE Vn"; "= " davanti se si sceglie da sola
  const cerca = async (t, l) => {
    if (await P._selFilaCerca(t, indice, l)) return 'carte di fila';
    const q = P._selLeggiTesto(t, indice, l), e = await P._selEsegui(q, l, indice, { conIndice: true });
    e.q = q;
    return { sola: !!P._selUnicaPrecisa(e), carte: e.carte.map(c => `${c.nome} ${c.codice || c.sigla + ' ' + c.numero}${c.versione ? ' ' + c.versione : ''}`), trovate: e.trovate };
  };
  const breve = async (t, l) => { const r = await cerca(t, l); return r.carte ? (r.sola ? '= ' : '') + r.carte.join(', ') : r; };
  const prova = async (nome, casi, l = 'IT') => { const r = {}; for (const t of Object.keys(casi)) r[t] = await breve(t, l); uguale(nome, Object.keys(casi).filter(t => r[t] !== casi[t]).map(t => [t, r[t], casi[t]]), []); };
  const tutte = (n, nome) => Array.from({ length: n }, (_, i) => `${nome} V${i + 1}`).join(', ');

  // 1. come è stampato
  const eevee7 = '= Eevee CBB4C 04 V7';
  await prova('"04 07/07" è la n. 4 nella versione 7, non la n. 7', { 'cbb4c 04 07/07': eevee7, 'CBB4 C 04 07/07': eevee7, 'cbb4 04 07/07': eevee7, 'cbb4c04 07/07': eevee7, 'cbb4c-04 07/07': eevee7, 'cbb4c 0407/07': eevee7,
    'cbb4c 4 7/7': eevee7, 'cbb4c 04 07 / 07': eevee7, '04 07/07 cbb4c': eevee7, 'cbb4c 04 v7': eevee7, 'eevee cbb4c 04 07/07': eevee7, 'cbb4c 04 03/07': '= Eevee CBB4C 04 V3', 'cbb3c 04 05/07': '= Cubone CBB3C 04 V5' });
  await prova('…anche col nome del set, con o senza "Vol."', { 'gem pack vol 4 04 07/07': eevee7, 'Gem Pack Vol. 4 04 07/07': eevee7, 'gem pack 4 04 07/07': eevee7 });
  await prova('…e su una riga cinese', { 'cbb4c 04 07/07': eevee7, 'eevee cbb4c 04 07/07': eevee7 }, 'CHN');
  await prova('V, VMAX e la versione speciale hanno lo stesso numero di Eevee', { 'cbb2c 01 13/15': '= Eevee V CBB2C 01 V13', 'eevee vmax cbb2c 01 14/15': '= Eevee VMAX CBB2C 01 V14', 'cbb2c 01 15/15': '= Eevee CBB2C 01 V15' });

  // 2. a mano
  await prova('una versione che non c\'è: si vedono tutte e si sceglie a mano', { 'cbb4c 04 09/09': tutte(7, 'Eevee CBB4C 04') });
  await prova('il totale non torna (o il set, o la versione è sbagliata): non si sceglie da sola', { 'cbb4c 04 07/09': 'Eevee CBB4C 04 V7' });
  await prova('su una riga cinese senza sigla: la carta del Gem Pack da cliccare, non la Eevee n. 7 di un altro set', { 'eevee 04 07/07': 'Eevee CBB4C 04 V7', '04 07/07': 'Eevee CBB4C 04 V7, Cubone CBB3C 04 V7, Flareon CBB2C 04 V7' }, 'CHN');
  await prova('"07/07" da solo resta la n. 7, con tutte le sue versioni', { 'cbb4c 07/07': tutte(7, 'Relicanth CBB4C 07') });

  // 3. tutte le versioni
  const quindici = await cerca('cbb2c 01', 'IT');
  uguale('"cbb2c 01": si vedono tutte e 15, anche V, VMAX e la speciale', [quindici.carte.length, quindici.trovate, quindici.carte.slice(12), quindici.sola], [15, 15, ['Eevee V CBB2C 01 V13', 'Eevee VMAX CBB2C 01 V14', 'Eevee CBB2C 01 V15'], false]);

  // 4. il resto come prima
  await prova('gli altri set', { 'obf 125': '= Charizard-ex OBF 125', 'obf 125/197': '= Charizard-ex OBF 125', 'charizard 125/197': '= Charizard-ex OBF 125' });
  await prova('…anche su una riga cinese', { 'csgc 007': '= Eevee CSGC 007', 'eevee 007/022': '= Eevee CSGC 007' }, 'CHN');
  await prova('di fila: "cbb4c 4-7"', { 'cbb4c 4-7': 'carte di fila' });
  chiudi();
})().catch(e => { console.error(e); process.exit(1); });

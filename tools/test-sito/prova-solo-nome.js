// Inserimento, scrivendo solo il nome (1/1/2027): le carte dei set che l'indice del catalogo non conosce ancora (Gem Pack 4-7 e gli
// altri set nuovi) le trova solo il DB, e finivano in fondo, tagliate, dietro a quelle di altre lingue. Senza browser, con un
// catalogo finto:
//   1. su una riga cinese si vedono tutte, prima di quelle di altre lingue; prima ancora quelle che si chiamano proprio così;
//   2. "mewtwo ex" non cerca solo nel set Expedition (EX), e su una riga giapponese la ex viene prima delle altre;
//   3. i nomi inglesi col genitivo: "misty's psyduck" è nell'indirizzo della pagina senza apostrofo;
//   4. su una riga italiana le ristampe di un set nuovo (PPS) stanno dopo le carte dei set e prima di quelle straniere;
//   5. di una carta si vedono sempre tutte le versioni, e le versioni valgono per una sola delle 24 carte mostrate.
// Sulla versione di prima fallisce.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { RADICE } = require('./lib/pagine');
const { uguale, chiudi } = require('./lib/verifica');
const { indice: indiceAkn, espansione } = require('./lib/catalogo-finto');

const SET = [['CSV9C@CHN', '2025-08-22'], ['CBB2C@CHN', '2025-05-16'], ['CBB6C@CHN', '2026-08-07'], ['CSV10C@CHN', '2026-06-01'], ['SV7@JP', '2024-07-19'], ['SV8A@JP', '2024-12-06'], ['SM-P@JP', '2017-01-01'],
  ['BS', '1999-01-09'], ['HL', '2006-05-03'], ['EX', '2002-09-15'], ['PAR', '2023-11-03'], ['PPS9', '2026-09-01'], ['TEU', '2019-02-01']]
  .map(([sigla, data_uscita]) => ({ sigla, nome: 'Set ' + sigla, carte_base: 200, carte_totali: 200, lingua: sigla.split('@')[1] || 'INT', data_uscita }));
const setDi = new Map(SET.map(s => [s.sigla, s]));
const CARTE = [], VOCI = [];
// voci = i nomi e le lingue con cui l'indice conosce la carta; senza, è una carta che ha solo Bindex
const carta = (sigla, codice, nome, { inglese = nome, v = '', variante = 'normale', numero = null, sp = 0, voci = [], senzaPagina = false } = {}) => {
  const n = numero ?? CARTE.filter(c => c.sigla === sigla).length + 1, stampa = codice.split(' ');
  CARTE.push({ sigla, numero: n, variante, nome, codice: sigla.includes('@') || stampa[0] !== sigla ? codice : null, immagine: null, cardmarket_id: 1000 + CARTE.length, set_espansioni: setDi.get(sigla),
    cardmarket_url: senzaPagina ? null : `https://www.cardmarket.com/it/Pokemon/Products/Singles/Prova/${inglese.replace(/'/g, '').replace(/ /g, '-')}${v && '-' + v}-${codice.replace(' ', '')}` });
  for (const [name, lang] of voci) VOCI.push({ name, sp, set: sigla.split('@')[0], lang, num: String(Number(stampa[1])), den: '', terna: `${sigla}|${n}|normale` });
};
const versioni = (quante, sigla, codice, nome, altro = {}) => { for (let i = 1; i <= quante; i++) carta(sigla, codice, nome, { ...altro, v: 'V' + i, voci: i === 1 || altro.tutte ? altro.voci : [] }); };
const due = n => String(n).padStart(2, '0');

carta('CSV9C@CHN', 'CSV9C 011', 'Applin', { sp: 840, voci: [['Applin', 'CHN']] });
for (let i = 1; i <= 30; i++) carta('SV7@JP', 'SV7 0' + due(i), 'Applin', { sp: 840, voci: [['カジッチュ', 'JP']] });
versioni(7, 'CBB6C@CHN', 'CBB6C 19', 'Applin'); versioni(7, 'CBB6C@CHN', 'CBB6C 20', 'Applin');
carta('CSV9C@CHN', 'CSV9C 054', 'Psyduck', { sp: 54, voci: [['Psyduck', 'CHN']] });
versioni(2, 'CBB6C@CHN', 'CBB6C 03', 'Psyduck di Misty', { inglese: "Misty's Psyduck" });
carta('CSV9C@CHN', 'CSV9C 033', 'Mewtwo', { sp: 150, voci: [['Mewtwo', 'CHN']] }); versioni(2, 'CSV10C@CHN', 'CSV10C 085', 'Mewtwo ex');
carta('EX', 'EX 20', 'Mewtwo', { numero: 20, sp: 150, voci: [['Mewtwo', 'INT']] }); carta('PAR', 'PAR 58', 'Mewtwo-ex', { numero: 58, sp: 150, voci: [['Mewtwo-ex', 'IT']] });
carta('SM-P@JP', 'SM-P 125', 'Umbreon GX', { sp: 197, voci: [['ブラッキーGX', 'JP']] }); carta('SV7@JP', 'SV7 070', 'Umbreon', { sp: 197, voci: [['ブラッキー', 'JP']] }); carta('SV8A@JP', 'SV8A 093', 'Umbreon ex', { sp: 197, voci: [['ブラッキーex', 'JP']] });
carta('HL', 'HL 92', "Steven's Advice", { numero: 92, senzaPagina: true });
carta('PAR', 'PAR 133', 'Bisharp', { numero: 133, sp: 625, voci: [['Bisharp', 'IT'], ['Bisharp', 'INT']] }); carta('HL', 'HL 30', 'Bisharp', { numero: 30, sp: 625, voci: [['Bisharp', 'INT']] });
carta('SV7@JP', 'SV7 099', 'Bisharp', { sp: 625, voci: [['Bisharp', 'JP']] }); carta('PPS9', 'PAR 133', 'Bisharp'); carta('PPS9', 'PAR 134', 'Bisharp V');
// Gyarados: 62 carte, e quindici hanno anche una seconda pagina. Il DB dà prima le 62 principali e si ferma a 60
for (const [i, variante] of ['normale', 'shadowless', 'unlimited'].entries()) carta('BS', 'BS 6', 'Gyarados', { numero: 6, variante, sp: 130, voci: i ? [] : [['Gyarados', 'IT']] });
for (let i = 101; i <= 150; i++) { carta('PAR', 'PAR ' + i, 'Gyarados', { numero: 400 + i }); if (i > 135) carta('PAR', 'PAR ' + i, 'Gyarados', { numero: 400 + i, variante: 'reverse-pokeball' }); }
versioni(14, 'CBB2C@CHN', 'CBB2C 04', 'Flareon', { sp: 136, voci: [['Flareon', 'CHN']], tutte: true });
for (let i = 1; i <= 30; i++) carta('CSV10C@CHN', 'CSV10C 1' + due(i), 'Flareon');

const ESPANSIONI = [...new Map(VOCI.map(v => [v.set, v.lang])).entries()].map(([s, l]) => espansione(s, l === 'JP' || l === 'CHN' ? null : s, [], l === 'JP' || l === 'CHN' ? [l] : undefined));
const SPECIE = { applin: 840, 'カジッチュ': 840, psyduck: 54, mewtwo: 150, umbreon: 197, 'ブラッキー': 197, 'ブラッキーex': 197, 'ブラッキーgx': 197, bisharp: 625, gyarados: 130, flareon: 136 };
const akn = indiceAkn(VOCI).dati, avvisi = [];

const sandbox = {
  console: { error(...a) { avvisi.push(a.join(' ')); }, log() {}, warn(...a) { avvisi.push(a.join(' ')); } }, document: { addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, getElementById: () => null, activeElement: null },
  setTimeout, clearTimeout, TextDecoder, Map, Set, Promise, Date, JSON, Infinity, escapeHtml: s => String(s == null ? '' : s),
  ricercaFileCarica: async () => ({ versione: 'x', indice: akn.buffer.slice(akn.byteOffset, akn.byteOffset + akn.byteLength), terne: Object.fromEntries(VOCI.map((v, i) => [i, v.terna])), specie: SPECIE, espansioni: ESPANSIONI }),
  setEspansioniLeggiTutte: async () => SET,
  catalogoCartePerNumeri: async coppie => ({ data: CARTE.filter(c => coppie.some(x => x.sigla === c.sigla && x.numero === c.numero)), error: null }),
  catalogoCartePerCodice: async () => ({ data: [], error: null }), catalogoPrimeCarte: async () => ({ data: [], error: null }), catalogoCarteDiSet: async () => ({ data: [], error: null }),
};
vm.createContext(sandbox);
for (const f of ['utils/collezioni-classiche.js', 'utils/ricerca-indice.js', 'ui/selettore-carte.ui.js', 'ui/selettore-link.ui.js', 'ui/selettore-fila.ui.js']) vm.runInContext(fs.readFileSync(path.join(RADICE, f), 'utf8'), sandbox, { filename: f });
// catalogo_cerca (sql/132), quanto basta: ogni parola nel nome o nel nome inglese dell'indirizzo; prima le pagine principali, poi il
// nome uguale, quello che comincia così, le uscite più recenti; al massimo 60
sandbox.catalogoCerca = async (p) => {
  const nome = String(p.nome || '').toLowerCase().replace(/\s+/g, ' ').trim(), stampato = c => parseInt(/(\d+)$/.exec(c.codice || String(c.numero))[1], 10);
  const inglese = c => String(c.cardmarket_url || '').split('/')[8]?.replace(/-[A-Za-z0-9]*[0-9][A-Za-z0-9]*(-[0-9]+[A-Za-z]?)?$/, '').replace(/-/g, ' ') || '';
  const righe = CARTE.filter(c => (p.numero == null || stampato(c) === p.numero) && (!p.sigle || p.sigle.includes(c.sigla)) && (!p.lingue || p.lingue.includes(c.set_espansioni.lingua))
    && nome.split(' ').filter(Boolean).every(x => `${c.nome} ${inglese(c)}`.toLowerCase().includes(x)));
  const posto = r => (r.nome.toLowerCase() === nome ? 0 : r.nome.toLowerCase().startsWith(nome) ? 1 : 2);
  const data = P._selRighePerPagine(righe).sort((a, b) => b.base - a.base || posto(a) - posto(b) || b.data_uscita.localeCompare(a.data_uscita) || a.sigla.localeCompare(b.sigla) || a.numero - b.numero);
  return { data: data.slice(0, Math.min(p.limite || 12, 60)).map(r => ({ ...r, trovate: data.length })), error: null };
};
vm.runInContext('this._p = { _selCaricaSigle, _selLeggiTesto, _selEsegui, _selRicPrepara, _selRighePerPagine, stato: () => _selRicStato };', sandbox);
const P = sandbox._p;

(async () => {
  P._selRicPrepara();
  while (P.stato() !== 'pronto') await new Promise(r => setTimeout(r, 10));
  const indice = await P._selCaricaSigle();
  const cerca = async (t, l) => (await P._selEsegui(P._selLeggiTesto(t, indice, l), l, indice, { conIndice: true })).carte;
  const scrivi = c => `${c.nome} ${c.codice || c.siglaVista + ' ' + c.numero}${/^V\d/.test(c.versione) ? ' ' + c.versione : ''}`;
  const prime = async (t, l, n) => (await cerca(t, l)).slice(0, n).map(scrivi);
  const tutte = (n, nome) => Array.from({ length: n }, (_, i) => `${nome} V${i + 1}`);

  // 1. i set nuovi
  uguale('"applin" su una riga cinese: la carta del set vecchio, poi tutte le versioni di quelle nuove', await prime('applin', 'CHN', 15), ['Applin CSV9C 011', ...tutte(7, 'Applin CBB6C 19'), ...tutte(7, 'Applin CBB6C 20')]);
  uguale('…e dopo quelle giapponesi', (await cerca('applin', 'CHN')).slice(15).every(c => c.lingua === 'JP'), true);
  uguale('"psyduck di misty": prima lei, poi gli altri Psyduck', await prime('psyduck di misty', 'CHN', 3), [...tutte(2, 'Psyduck di Misty CBB6C 03'), 'Psyduck CSV9C 054']);
  uguale('…e con "psyduck" il contrario', await prime('psyduck', 'CHN', 3), ['Psyduck CSV9C 054', ...tutte(2, 'Psyduck di Misty CBB6C 03')]);

  // 2. ex
  uguale('"mewtwo ex" su una riga cinese: le ex del set nuovo, poi il Mewtwo semplice', await prime('mewtwo ex', 'CHN', 3), [...tutte(2, 'Mewtwo ex CSV10C 085'), 'Mewtwo CSV9C 033']);
  uguale('…su una riga italiana la ex e, più giù, il Mewtwo di Expedition', (await prime('mewtwo ex', 'IT', 30)).filter(x => /PAR|EX 20/.test(x)), ['Mewtwo-ex PAR 58', 'Mewtwo EX 20']);
  uguale('"umbreon ex" su una riga giapponese: l\'indice ha solo i nomi giapponesi, ma la ex è la prima', await prime('umbreon ex', 'JP', 1), ['Umbreon ex SV8A 093']);

  // 3. il genitivo inglese
  for (const t of ["misty's psyduck", 'misty’s psyduck', "misty's psyduck 3"]) uguale(`"${t}"`, await prime(t, 'CHN', 2), tutte(2, 'Psyduck di Misty CBB6C 03'));
  uguale('"steven\'s advice": una carta senza pagina ha l\'apostrofo nel nome', await prime("steven's advice", 'IT', 1), ["Steven's Advice HL 92"]);

  // 4. le ristampe
  uguale('"bisharp" su una riga italiana: le carte dei set, le ristampe della Prize Pack, poi la giapponese', (await cerca('bisharp', 'IT')).slice(0, 5).map(c => c.sigla + ' ' + c.nome), ['PAR Bisharp', 'HL Bisharp', 'PPS9 Bisharp', 'PPS9 Bisharp V', 'SV7@JP Bisharp']);

  // 5. le versioni
  uguale('"gyarados": del Set Base tutte e tre le stampe, anche se il DB si è fermato prima', (await cerca('gyarados', 'IT')).slice(0, 4).map(c => c.sigla), ['BS', 'BS', 'BS', 'PAR']);
  const flareon = await cerca('flareon', 'CHN');
  uguale('"flareon": 24 carte diverse, e di quella con 14 versioni si vedono tutte', [new Set(flareon.map(c => c.codice)).size, flareon.filter(c => c.codice === 'CBB2C 04').length], [24, 14]);

  // "107/6" non è una versione: la 7 di 6 non esiste
  const q = P._selLeggiTesto('professor sycamore 107/6', indice, 'CHN');
  uguale('"professor sycamore 107/6" su una riga cinese è la n. 107, non un Gem Pack', [q.numero, q.versione, q.codici], [107, null, []]);
  uguale('nessun errore nascosto', avvisi, []);
  chiudi();
})().catch(e => { console.error(e); process.exit(1); });

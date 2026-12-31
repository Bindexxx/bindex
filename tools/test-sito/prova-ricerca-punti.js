// Prove della ricerca a punti dell'Inserimento (fase 2B, 16/12/2026) senza browser né rete:
// utils/ricerca-indice.js su un piccolo indice finto nel formato AKN2 del catalogo, e il selettore
// (ui/selettore-carte.ui.js) che unisce le carte trovate dal DB e quelle trovate dall'indice.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { RADICE } = require('./lib/pagine');
const { controlla, uguale, chiudi } = require('./lib/verifica');

// ── indice finto (stesso formato di ricerca/indice.bin.gz, già decompresso) ──
const VOCI = [
  { name: 'Charizard ex', sp: 6, set: 'SV03', lang: 'INT', num: '125', den: '197' },
  { name: 'Charizard-ex', sp: 6, set: 'SV03', lang: 'IT', num: '125', den: '197' },
  { name: 'Glurak-ex', sp: 6, set: 'SV03', lang: 'DE', num: '125', den: '197' },
  { name: 'リザードンex', sp: 6, set: 'SV3', lang: 'JP', num: '66', den: '108' },
  { name: 'Pikachu', sp: 25, set: 'BASE1', lang: 'INT', num: '58', den: '102' },
  { name: 'Magikarp', sp: 129, set: 'HS', lang: 'IT', num: '72', den: '123' },
  { name: 'Magikarp', sp: 129, set: 'HGSS1', lang: 'INT', num: '72', den: '123' },
  { name: 'Charizard', sp: 6, set: 'XY12', lang: 'IT', num: '11', den: '108' },
];
const TERNE = { 0: 'OBF|125|normale', 3: 'SV3@JP|66|normale', 6: 'HS|72|normale' };
const SPECIE = { charizard: 6, glurak: 6, dracaufeu: 6, pikachu: 25, magikarp: 129 };
const ESPANSIONI = [
  { code: 'SV03', abbr: 'OBF', codes: ['SV03', 'OBF'], name: 'Obsidian Flames', it: 'Ossidiana Infuocata' },
  { code: 'HGSS1', abbr: 'HS', codes: ['HGSS1', 'HS'], name: 'HeartGold & SoulSilver' },
  { code: 'XY12', abbr: 'EVO', codes: ['XY12', 'EVO'], name: 'Evolutions' },
];

function indiceFinto() {
  const dict = { name: [''], set: [''], lang: [''], num: [''], den: [''], illus: [''], mark: [''] };
  const pos = (k, v) => { let i = dict[k].indexOf(v); if (i < 0) { dict[k].push(v); i = dict[k].length - 1; } return i; };
  const col = { name: [], sp: [], set: [], lang: [], num: [], den: [], kind: [], type: [], stage: [], cat: [], hp: [], rar: [], reg: [], fin: [], illus: [],
    idStart: [0], idVals: [], markStart: [0], markVals: [] };
  VOCI.forEach((v, i) => {
    for (const k of ['name', 'set', 'lang', 'num', 'den']) col[k].push(pos(k, v[k]));
    col.sp.push(v.sp); col.illus.push(0);
    for (const k of ['kind', 'type', 'stage', 'cat', 'hp', 'rar', 'reg', 'fin']) col[k].push(0);
    col.idVals.push(1000 + i); col.idStart.push(col.idVals.length); col.markStart.push(0);
  });
  const parti = [], layout = {};
  let off = 0;
  for (const [k, valori] of Object.entries(col)) {
    const a = Uint32Array.from(valori);
    layout[k] = ['u32', off, valori.length];
    parti.push(Buffer.from(a.buffer));
    off += a.byteLength;
  }
  let testa = Buffer.from(JSON.stringify({ v: 2, generated: '2026-12-16T00:00:00Z', groups: VOCI.length, cards: VOCI.length, entries: VOCI.length, values: {}, dict, cols: layout }));
  testa = Buffer.concat([testa, Buffer.alloc((4 - ((testa.length + 8) % 4)) % 4, 32)]);
  const lung = Buffer.alloc(4); lung.writeUInt32LE(testa.length);
  const tutto = Buffer.concat([Buffer.from('AKN2'), lung, testa, ...parti]);
  return tutto.buffer.slice(tutto.byteOffset, tutto.byteOffset + tutto.byteLength);
}

const righeDb = {
  'OBF|125': [{ sigla: 'OBF', numero: 125, variante: 'normale', nome: 'Charizard ex', immagine: 'x', cardmarket_id: 7, cardmarket_url: 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Obsidian-Flames/Charizard-ex-OBF125', codice: null, set_espansioni: { nome: 'Ossidiana Infuocata', lingua: 'INT', data_uscita: '2023-08-11', carte_base: 197 } },
               { sigla: 'OBF', numero: 125, variante: 'reverse', nome: 'Charizard ex', immagine: null, cardmarket_id: 7, cardmarket_url: null, codice: null, set_espansioni: { nome: 'Ossidiana Infuocata', lingua: 'INT', data_uscita: '2023-08-11', carte_base: 197 } }],
  'SV3@JP|66': [{ sigla: 'SV3@JP', numero: 66, variante: 'normale', nome: 'Charizard ex', immagine: 'x', cardmarket_id: 8, cardmarket_url: null, codice: 'SV3 066', set_espansioni: { nome: 'Ruler of the Black Flame', lingua: 'JP', data_uscita: '2023-07-28', carte_base: 108 } }],
  'HS|72': [{ sigla: 'HS', numero: 72, variante: 'normale', nome: 'Magikarp', immagine: 'x', cardmarket_id: 9, cardmarket_url: null, codice: null, set_espansioni: { nome: 'HeartGold & SoulSilver', lingua: 'INT', data_uscita: '2010-02-10', carte_base: 123 } }],
};
const chiesteAlDb = [];
const sandbox = {
  console: { error() {}, log() {}, warn() {} },
  document: { addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, getElementById: () => null },
  setTimeout, clearTimeout, TextDecoder, Map, Set, Promise, Date, JSON, Infinity,
  escapeHtml: (s) => String(s == null ? '' : s),
  catalogoCerca: async () => ({ data: [], error: null }),
  catalogoCartePerNumeri: async (coppie) => { chiesteAlDb.push(...coppie); return { data: coppie.flatMap(c => righeDb[c.sigla + '|' + c.numero] || []), error: null }; },
  ricercaFileCarica: async () => ({ versione: 'x', indice: indiceFinto(), terne: TERNE, specie: SPECIE, espansioni: ESPANSIONI }),
  setEspansioniLeggiTutte: async () => [{ sigla: 'OBF', lingua: 'INT' }, { sigla: 'HS', lingua: 'INT' }, { sigla: 'EX', lingua: 'INT' }, { sigla: 'SV3@JP', lingua: 'JP' }],
};
vm.createContext(sandbox);
for (const f of ['utils/collezioni-classiche.js', 'utils/ricerca-indice.js', 'ui/selettore-carte.ui.js']) vm.runInContext(fs.readFileSync(path.join(RADICE, f), 'utf8'), sandbox, { filename: f });
vm.runInContext('this._p = { ricercaIndiceCarteDellaVoce, ricercaDettagliLink, ricercaIndiceApri, ricercaIndiceCerca, ricercaIndiceTerne, ricercaIndiceVoce, ricercaIndiceLinguaDellaRiga, _selCaricaSigle, _selLeggiTesto, _selEsegui, _selRicPrepara, _selRighePerPagine, stato: () => _selRicStato };', sandbox);
const P = sandbox._p;

(async () => {
  const ind = P.ricercaIndiceApri(indiceFinto(), TERNE, SPECIE, ESPANSIONI);
  const nomi = (q, lingua = 'IT') => P.ricercaIndiceCerca(ind, q, { lingua }).map(v => VOCI[v.g].name + '/' + VOCI[v.g].lang);

  // indice
  controlla('nome tedesco → stessa specie: "glurak" trova anche Charizard', nomi({ nome: 'glurak' }).includes('Charizard ex/INT'));
  controlla('un errore di battitura: "charzard" trova Charizard', nomi({ nome: 'charzard' }).includes('Charizard ex/INT'));
  uguale('"obf 125" (riga IT): solo le tre stampe, prima l\'italiana', nomi({ codici: ['OBF'], numero: 125 }), ['Charizard-ex/IT', 'Charizard ex/INT', 'Glurak-ex/DE']);
  uguale('riga JP: prima la giapponese', nomi({ nome: 'charizard ex' }, 'JP')[0], 'リザードンex/JP');
  controlla('numero sbagliato: la carta resta (più in basso), non sparisce', nomi({ nome: 'magikarp', numero: 73 }).includes('Magikarp/IT'));
  uguale('nome che non somiglia a niente e nessuna sigla: nessuna proposta', nomi({ nome: 'xyzzy', numero: 125 }), []);
  uguale('carta italiana senza collegamento: prende quello della stessa stampa inglese',
    P.ricercaIndiceTerne(ind, 1).map(t => t.sigla + ' ' + t.numero), ['OBF 125']);
  uguale('…anche se l\'espansione ha un codice diverso nelle due lingue (HS / HGSS1)',
    P.ricercaIndiceTerne(ind, 5).map(t => t.sigla + ' ' + t.numero), ['HS 72']);
  uguale('carta non collegata e senza gemella: nessuna terna', P.ricercaIndiceTerne(ind, 7), []);
  uguale('sigla da scrivere per una carta solo nel catalogo: quella di Cardmarket (XY12 → EVO)', P.ricercaIndiceVoce(ind, 7).sigla, 'EVO');
  controlla('lingue della riga: IT accetta INT, JP non accetta KOR', P.ricercaIndiceLinguaDellaRiga('IT', 'INT') && !P.ricercaIndiceLinguaDellaRiga('JP', 'KOR'));

  // fase 4: link del catalogo per le carte che Bindex non ha
  uguale('carte del catalogo di una voce e sua espansione', JSON.parse(JSON.stringify(P.ricercaIndiceCarteDellaVoce(ind, 7))), { set: ind.set[7], ids: [1007] });
  uguale('dettagli con la pagina Cardmarket: quella, senza parametri',
    P.ricercaDettagliLink([{ cardmarket_id: 5, cardmarket_url: 'https://www.cardmarket.com/it/Pokemon/Products/Singles/Evolutions/Charizard-EVO11?language=5' }]).link,
    'https://www.cardmarket.com/it/Pokemon/Products/Singles/Evolutions/Charizard-EVO11');
  uguale('solo il numero di prodotto: il link che porta alla pagina giusta',
    P.ricercaDettagliLink([{ image_url: 'https://x/y.png' }, { cardmarket_id: 284466 }]),
    { link: 'https://www.cardmarket.com/it/Pokemon/Products?idProduct=284466', foto: 'https://x/y.png' });
  uguale('niente pagina né numero: nessun link', P.ricercaDettagliLink([{ cardmarket_url: 'https://altro.sito/x' }]), null);

  // raggruppamento come catalogo_cerca: normale e reverse con la stessa pagina = una proposta
  const g = P._selRighePerPagine(righeDb['OBF|125']);
  uguale('normale + reverse con la stessa pagina Cardmarket: una proposta con 2 versioni', g.map(r => [r.variante, r.versioni, r.base]), [['normale', 2, true]]);

  // selettore: il DB non trova niente, l'indice sì
  P._selRicPrepara();
  for (let i = 0; i < 50 && P.stato() !== 'pronto'; i++) await new Promise(r => setTimeout(r, 20));
  uguale('i file si aprono', P.stato(), 'pronto');
  const indice = await P._selCaricaSigle();
  const esegui = async (testo, lingua = 'IT') => { chiesteAlDb.length = 0; return P._selEsegui(P._selLeggiTesto(testo, indice), lingua, indice, { conIndice: true }); };
  let e = await esegui('glurak');
  controlla('"glurak": il DB non trova niente, la proposta arriva dall\'indice (OBF 125, con il link di Bindex)',
    e.carte.some(c => c.sigla === 'OBF' && c.numero === 125 && c.link));
  controlla('…e le carte vengono lette da set_carte per sigla e numero', chiesteAlDb.some(c => c.sigla === 'OBF' && c.numero === 125));
  e = await esegui('charizard ex obf 125');
  controlla('"ex" dopo il nome non è il set EX: Charizard ex OBF 125 trovato', e.carte.some(c => c.sigla === 'OBF' && c.numero === 125));
  e = await esegui('charizard');
  const solo = e.carte.filter(c => c.soloCatalogo);
  controlla('carta che Bindex non ha ancora: in fondo, segnata "solo catalogo", con sigla e numero per l\'estensione',
    solo.length === 1 && solo[0].siglaVista === 'EVO' && solo[0].numeroTesto === '11' && e.carte[e.carte.length - 1] === solo[0]);
  e = await esegui('charizard', 'JP');
  uguale('riga JP: prima la carta giapponese di Bindex', e.carte[0] && e.carte[0].sigla, 'SV3@JP');
  controlla('riga JP: niente carte "solo catalogo" in altre lingue', !e.carte.some(c => c.soloCatalogo));

  // file mancanti: tutto come prima
  sandbox.ricercaFileCarica = async () => null;
  vm.runInContext('_selRicStato = "fermo"; _selRic = null;', sandbox);
  e = await esegui('glurak');
  uguale('senza i file del catalogo: la ricerca di sempre (qui nessuna carta), nessun errore', e.carte.length, 0);

  chiudi();
})();

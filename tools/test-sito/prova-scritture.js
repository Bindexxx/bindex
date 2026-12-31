// Numeri, serie e anni scritti come viene (24/12/2026), senza browser né rete. Lo stesso codice si può scrivere in tanti
// modi e deve trovare sempre la stessa carta; se non è chiaro quale numero vale, la carta non si sceglie da sola:
//   1. numero e totale: "obf 125 / 197", "obf 125 197", "125 su 197" (prima vinceva l'ultimo numero: si sceglieva da sola la n. 197);
//   2. "obf n.125", "obf n° 125", "obf_125";
//   3. il set che si chiama 151: "151 25", "charizard 151", "pokemon 151";
//   4. anno o serie staccati dalla sigla: "pps 4 pal 185", "boo 24 50", "mcd 16 8", "pop 5 8", "tk 10a 12";
//   5. mazzi dei Mondiali con la sigla di Cardmarket ("wcd11 tm 090"), carte ex nelle Prize Pack ("reshiram ex pps8");
//      "mew fst": con un altro set Mew è il Pokémon; "holon energy wp", "ro rattata": sigle che sono parole del nome;
//   6. "holo" e "reverse" che non sono nel nome; Set Base: prima le stampe col link; la stessa pagina una volta sola;
//      "csvh2c a012", dove la lettera fa parte del numero;
//   7. numeri con le lettere: "SV49/SV94" è di Destino Sfuggente (prima si sceglieva da sola la n. 49 di Destino Splendente),
//      "RC8/RC32", "gri 121a/145", "AR8"; e un totale che non è quello del set ("obf 125/165").
// Sulla versione di prima fallisce.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { RADICE } = require('./lib/pagine');
const { controlla, uguale, chiudi } = require('./lib/verifica');
const { indice: indiceAkn, espansione } = require('./lib/catalogo-finto');

const SET = [['OBF', 197], ['MEW', 165, '151'], ['PAL', 193], ['SIT', 195], ['TRI', 102], ['FCO', 124], ['BS', 102, 'Set Base'], ['B2', 130, 'Set Base 2'], ['N1', 111], ['LOR', 196], ['BKP', 122], ['EX', 165, 'Expedition'], ['P5', 17, 'POP Serie 5'], ['PPS4'], ['PPS8'], ['WCD04'], ['WCD10'], ['WCD11'],
  ['BOO'], ['BOO24'], ['BA24'], ['MCD16', 12, "McDonald's Collection 2016"], ['MCD21', 25, "McDonald's Collection 2021"], ['TK10A', 30], ['TK10L', 30], ['BRS-TG', 30], ['SWSHP', 307], ['SUM', 149, 'Sole e Luna'], ['PPS3'], ['PGO', 78], ['FST', 264], ['DS', 113], ['WP'], ['RO', 82], ['DRI', 182], ['LA', 146], ['SV2A@JP', null, 'Pokémon Card 151'], ['CSVH2C@CHN'],
  ['HIF', 68], ['SMA', 94], ['SHF', 72], ['SHF-SV', 122], ['GRI', 145], ['AR', 99], ['GEN', 83], ['BWP', 101], ['CEL', 25, 'Gran Festa'], ['MFB'], ['SV6@JP']]
  .map(([sigla, n, nome]) => ({ sigla, nome: nome || 'Set ' + sigla, carte_base: n || null, carte_totali: n ? n + 20 : null, lingua: sigla.split('@')[1] || 'INT', data_uscita: '2024-01-01' }));
const setDi = new Map(SET.map(s => [s.sigla, s])), CARTE = [];
const carta = (sigla, numero, nome, codice = null, variante = 'normale', pagina = CARTE.length + 1000) => CARTE.push({ sigla, numero, variante, nome, codice, immagine: null, cardmarket_id: pagina, cardmarket_url: null,
  set_espansioni: { nome: setDi.get(sigla).nome, lingua: setDi.get(sigla).lingua, data_uscita: '2024-01-01', carte_base: setDi.get(sigla).carte_base } });
carta('OBF', 125, 'Charizard-ex'); carta('OBF', 197, 'Pugno della Rivalsa'); carta('OBF', 1, 'Oddish'); carta('OBF', 2, 'Gloom');
carta('MEW', 25, 'Pikachu'); carta('MEW', 6, 'Charizard-ex'); carta('MEW', 183, 'Charizard-ex'); carta('MEW', 151, 'Mew-ex'); carta('MEW', 165, 'Fascia Rigida'); carta('MEW', 130, 'Gyarados'); carta('SIT', 151, 'Gyarados');
carta('FCO', 105, 'N'); carta('N1', 25, 'Typhlosion'); carta('LOR', 168, 'Premura di Komor'); carta('BKP', 110, 'Reverse Valley'); carta('TRI', 90, 'Rescue Energy'); carta('BRS-TG', 10, 'Houndoom'); carta('SWSHP', 61, 'Pikachu V'); carta('SUM', 151, 'Lapras GX'); carta('MEW', 149, 'Dragonite');
carta('PPS4', 42, 'Kissara', 'PAL 185'); carta('PPS8', 12, 'Kissara', 'PAL 185'); carta('PPS8', 30, 'Reshiram ex', 'JTG 030'); carta('PAL', 185, 'Kissara'); carta('PAL', 50, 'Quaxly');
carta('WCD11', 7, 'Rescue Energy', 'TM 090'); carta('WCD11', 20, 'Mew ex', 'MEW 205'); carta('WCD10', 8, 'Garchomp', 'SV 056'); carta('WCD04', 9, 'Copiona', 'EX 138');
carta('BOO', 26, 'Phantump', 'FST 016'); carta('BOO24', 11, 'Quaxly', 'PAL 050'); carta('BOO24', 12, 'Phantump', 'TWM 016'); carta('BA24', 38, 'Charcadet', 'A19');
carta('MCD16', 8, 'Jigglypuff'); carta('MCD21', 8, 'Grookey'); carta('MCD16', 12, 'Eevee'); carta('TK10A', 11, 'Zubat'); carta('TK10A', 12, 'Golbat'); carta('TK10L', 12, 'Rockruff'); carta('P5', 8, 'Boost Energy'); carta('SV2A@JP', 6, 'Charizard ex', 'SV2A 006');
carta('BS', 4, 'Charizard', null, 'normale-1999-2000-copyright', null); carta('BS', 4, 'Charizard', null, 'normale-shadowless', 660224); carta('BS', 4, 'Charizard', null, 'normale-unlimited', 273699);
carta('SV2A@JP', 25, 'Pikachu', 'SV2A 025'); carta('CSVH2C@CHN', 29, 'Riolu', 'CSVH2C 012'); carta('CSVH2C@CHN', 30, 'Blocco Amici', 'CSVH2C A012');
carta('FST', 113, 'Mew V'); carta('FST', 114, 'Mew VMAX'); carta('DS', 106, 'Holon Energy WP'); carta('WP', 8, 'Mew'); carta('RO', 66, 'Rattata'); carta('DRI', 147, 'Rattata del Team Rocket'); carta('WCD04', 28, 'La ricerca del Professor Oak', 'EX 149');
carta('PGO', 30, 'Mewtwo V', null, 'normale', 501); carta('PGO', 30, 'Mewtwo V', null, 'normale-player-rewards-program', 502); carta('PPS3', 5, 'Mewtwo V', 'PGO 030', 'normale', 502);
carta('SHF-SV', 49, 'Corsola di Galar'); carta('HIF', 9, 'Charizard GX'); carta('GRI', 121, 'Bendascelta'); carta('AR', 8, 'Salamence'); carta('MFB', 1, 'Arcanine'); carta('CEL', 11, 'Mew'); carta('MEW', 11, 'Metapod'); carta('SV6@JP', 6, 'Sinistcha', 'SV6 006');

const voce = (name, sp, set, num, den, terna = null, lang = 'IT') => ({ name, sp, set, lang, num, den, terna });
const VOCI = [voce('Charizard-ex', 6, 'SV03', '125', '197', 'OBF|125|normale'), voce('Charizard-ex', 6, 'MEW', '6', '165', 'MEW|6|normale'), voce('Charizard', 6, 'BS', '4', '102', 'BS|4|normale-unlimited'), voce('Pikachu', 25, 'MEW', '25', '165', 'MEW|25|normale'), voce('Gyarados', 130, 'MEW', '130', '165', 'MEW|130|normale'),
  voce('Gyarados', 130, 'SIT', '151', '195', 'SIT|151|normale'), voce('Mew-ex', 151, 'MEW', '151', '165', 'MEW|151|normale'), voce('N', 0, 'FCO', '105', '124', 'FCO|105|normale'), voce('Premura di Komor', 0, 'LOR', '168', '196', 'LOR|168|normale'), voce('Reverse Valley', 0, 'BKP', '110', '122', 'BKP|110|normale'),
  voce('Zubat', 41, 'TK10A', '11', '30', 'TK10A|11|normale'), voce('Reshiram ex', 643, 'JTG', '30', '159'), voce('Mew V', 151, 'FST', '113', '264', 'FST|113|normale'), voce('Mew VMAX', 151, 'FST', '114', '264', 'FST|114|normale'), voce('Holon Energy WP', 0, 'DS', '106', '113', 'DS|106|normale', 'INT'),
  voce('Rattata del Team Rocket', 19, 'DRI', '147', '182', 'DRI|147|normale'), voce('La ricerca del Professor Oak', 0, 'JTG', '98', '159'), voce('Charizard ex', 6, 'SV2A', '6', '165', 'SV2A@JP|6|normale', 'JP'),
  // SMA, BWP, le RC e le "a" le ha solo il catalogo
  voce('Charizard-GX', 6, 'SMA', 'sv49', '94', null, 'INT'), voce('Charizard-GX', 6, 'HIF', 'sv49', ''), voce('Charmander', 4, 'HIF', 'sv6', ''), voce('Corsola di Galar', 222, 'SHF-SV', 'sv049', '122', 'SHF-SV|49|normale'),
  voce('Froslass', 478, 'GEN', 'rc8', ''), voce('Gallade', 475, 'LTR', 'rc8', ''), voce('Arcanine', 59, 'MFB', '', '', 'MFB|1|normale'), voce('Bendascelta', 0, 'GRI', '121', '145', 'GRI|121|normale'), voce('Bendascelta', 0, 'GRI', '121a', ''),
  voce('Salamence', 373, 'AR', '8', '99', 'AR|8|normale'), voce('Arceus', 493, 'AR', 'ar8', '99'), voce('Mew', 151, 'BWP', '98', '101'), voce('Mew', 151, 'CEL', '11', '25', 'CEL|11|normale'), voce('Metapod', 11, 'MEW', '11', '165', 'MEW|11|normale')];
const ESPANSIONI = [espansione('SV03', 'OBF', ['OBF']), { ...espansione('MEW', 'MEW', ['MEW']), name: '151' }, ...['BS', 'SIT', 'FCO', 'LOR', 'BKP', 'TK10A', 'JTG', 'FST', 'DS', 'DRI', 'SMA', 'HIF', 'SHF-SV', 'GEN', 'LTR', 'MFB', 'GRI', 'AR', 'BWP', 'CEL'].map(s => espansione(s, s, [s]))];
const akn = indiceAkn(VOCI).dati;

const supabaseClient = { from: () => { const filtri = [], q = { select: () => q, limit: () => q, in: (k, v) => { filtri.push(c => v.includes(c[k])); return q; }, lte: (k, v) => { filtri.push(c => c[k] <= v); return q; }, then: ok => Promise.resolve({ data: CARTE.filter(c => filtri.every(f => f(c))), error: null }).then(ok) }; return q; } };
const sandbox = {
  console: { error() {}, log() {}, warn() {} }, document: { addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, getElementById: () => null },
  setTimeout, clearTimeout, TextDecoder, Map, Set, Promise, Date, JSON, Infinity, supabaseClient, escapeHtml: s => String(s == null ? '' : s),
  ricercaFileCarica: async () => ({ versione: 'x', indice: akn.buffer.slice(akn.byteOffset, akn.byteOffset + akn.byteLength), terne: Object.fromEntries(VOCI.map((v, i) => [i, v.terna]).filter(x => x[1])), specie: { charizard: 6, pikachu: 25, gyarados: 130, mew: 151, rattata: 19, zubat: 41, reshiram: 643, charmander: 4, corsola: 222, froslass: 478, gallade: 475, arcanine: 59, salamence: 373, arceus: 493 }, espansioni: ESPANSIONI }),
  setEspansioniLeggiTutte: async () => SET,
};
vm.createContext(sandbox);
for (const f of ['data/catalogo.repository.js', 'utils/collezioni-classiche.js', 'utils/ricerca-indice.js', 'ui/selettore-carte.ui.js', 'ui/selettore-fila.ui.js', 'ui/selettore-completa.ui.js']) vm.runInContext(fs.readFileSync(path.join(RADICE, f), 'utf8'), sandbox, { filename: f });
// catalogo_cerca (sql/132, sql/135), quanto basta
sandbox.catalogoCerca = async (p) => {
  const parole = String(p.nome || '').toLowerCase().split(/\s+/).filter(Boolean), stampato = c => (c.codice ? parseInt((/(\d+)$/.exec(c.codice) || [])[1], 10) : c.numero);
  const righe = CARTE.filter(c => (p.numero == null || stampato(c) === p.numero) && (!p.sigle || p.sigle.includes(c.sigla)) && (!p.lingue || p.lingue.includes(c.set_espansioni.lingua)) && (p.totale == null || c.set_espansioni.carte_base === p.totale)
    && (!p.serie || String(c.codice).startsWith(p.serie + ' ')) && parole.every(x => c.nome.toLowerCase().includes(x)));
  const data = P._selRighePerPagine(righe);
  return { data: data.slice(0, p.limite || 12).map(r => ({ ...r, trovate: data.length })), error: null };
};
sandbox.catalogoCartePerNumeri = async coppie => ({ data: CARTE.filter(c => coppie.some(x => x.sigla === c.sigla && x.numero === c.numero)), error: null });
vm.runInContext('this._p = { _selCaricaSigle, _selLeggiTesto, _selEsegui, _selUnicaPrecisa, _selRicPrepara, _selRighePerPagine, _selTestaAnteprima, _selFilaTesti, _selCompletaProposte, stato: () => _selRicStato };', sandbox);
const P = sandbox._p;

(async () => {
  P._selRicPrepara();
  while (P.stato() !== 'pronto') await new Promise(r => setTimeout(r, 10));
  const indice = await P._selCaricaSigle();
  // [quella che si sceglie da sola, le carte proposte]
  const cerca = async (t, l = 'IT') => { const q = P._selLeggiTesto(t, indice, l), e = await P._selEsegui(q, l, indice, { conIndice: true }); e.q = q; const u = P._selUnicaPrecisa(e); return { sola: u && !e.ristampe ? `${u.sigla} ${u.numero}` : null, prima: e.carte[0] ? `${e.carte[0].sigla} ${e.carte[0].numero}` : null, carte: e.carte.map(c => `${c.sigla} ${c.numero}`), viste: e.carte.map(c => (c.soloCatalogo ? `${c.siglaVista} ${c.numeroTesto}*` : `${c.sigla} ${c.numero}`)), versioni: e.carte.map(c => c.versione), q }; };
  const tutte = async (testi, l) => { const r = {}; for (const t of testi) r[t] = (await cerca(t, l)).sola; return r; };
  const uguali = async (nome, testi, atteso, l) => { const r = await tutte(testi, l); uguale(nome, testi.filter(t => r[t] !== atteso).map(t => [t, r[t]]), []); };

  // 1. numero e totale
  await uguali('"obf 125/197" scritto in altri modi: sempre OBF 125, mai la n. 197', ['obf 125/197', 'obf 125 / 197', 'obf 125/ 197', 'obf 125 197', 'obf 125 su 197', 'obf 125 di 197', 'obf 125\\197', '125 197 obf', 'charizard obf 125 197'], 'OBF 125');
  await uguali('…e col nome al posto della sigla', ['charizard 125/197', 'charizard 125 / 197', 'charizard 125 197', 'charizard 125 su 197', 'charizard 125-197'], 'OBF 125');
  uguale('solo numero e totale: "125 197", "125 / 197", "125-197"', await Promise.all(['125 197', '125 / 197', '125-197', '125 su 197'].map(async t => (await cerca(t)).prima)), Array(4).fill('OBF 125'));
  uguale('il secondo numero non è il totale ("obf 125 2", "obf 125 230"): vale il primo, si sceglie a mano', await Promise.all(['obf 125 2', 'obf 125 230', 'obf 1 2'].map(async t => { const r = await cerca(t); return [r.prima, r.sola]; })), [['OBF 125', null], ['OBF 125', null], ['OBF 1', null]]);
  uguale('la serie speciale: "tg10 / tg30", "brs-tg 10 30"', [(await cerca('houndoom tg10 / tg30')).prima, (await cerca('brs-tg 10 30')).sola], ['BRS-TG 10', 'BRS-TG 10']);
  uguale('il totale dopo una sigla col numero attaccato: "obf125 197", "swsh061 307", "tk10 l12 30"', await Promise.all(['obf125 197', 'obf125 2', 'swsh061 307', 'tk10 l12 30', 'zubat tk 11 30'].map(async t => { const r = await cerca(t); return [r.prima, !!r.sola]; })), [['OBF 125', true], ['OBF 125', false], ['SWSHP 61', true], ['TK10L 12', true], ['TK10A 11', true]]);
  uguale('su una riga giapponese il totale lo dice il catalogo: "sv2a 6 165" sì, "sv2a 6 25" no', await Promise.all(['sv2a 6 165', 'sv2a 6 25'].map(async t => { const r = await cerca(t, 'JP'); return [r.prima, r.sola]; })), [['SV2A@JP 6', 'SV2A@JP 6'], ['SV2A@JP 6', null]]);
  uguale('"obf 1-2" restano carte di fila', [P._selFilaTesti('obf 1-2'), P._selFilaTesti('obf 1 - 2')], [['obf 1', 'obf 2'], ['obf 1', 'obf 2']]);

  // 2. "n."
  await uguali('"n.", "n°", "nr", "num" e i segni tra sigla e numero', ['obf n.125', 'obf n. 125', 'obf n° 125', 'obf nr 125', 'obf nr. 125', 'obf num. 125', 'obf numero 125', 'obf no. 125', 'obf n125', 'obf n 125', 'obf_125', 'obf.125', 'charizard n.125', 'charizard n° 125'], 'OBF 125');
  uguale('"n 105" è la carta N, "n1 25" è Neo Genesis', [(await cerca('n 105')).prima, (await cerca('n1 25')).sola, (await cerca('fco n 105')).sola], ['FCO 105', 'N1 25', 'FCO 105']);

  // 3. il set 151
  await uguali('"151 25" è la n. 25 del set 151', ['151 25', 'pokemon 151 25', 'pokémon 151 25', '151 025', 'pikachu 151 25', 'pikachu 25 151'], 'MEW 25');
  let r = await cerca('charizard 151');
  uguale('"charizard 151": i Charizard di quel set, si sceglie a mano', [r.carte, r.sola], [['MEW 6', 'MEW 183'], null]);
  r = await cerca('gyarados 151');
  uguale('"gyarados 151": prima la n. 151, poi quello del set', [r.carte, r.sola], [['SIT 151', 'MEW 130'], null]);
  uguale('"151 165" è la n. 151 su 165; "mew 151" e "obf 151" il numero', [(await cerca('151 165')).prima, (await cerca('mew 151')).sola, P._selLeggiTesto('obf 151', indice).codici], ['MEW 151', 'MEW 151', ['OBF']]);
  uguale('"151 149" può essere anche la 151/149 di Sole e Luna: si sceglie a mano', [(await cerca('151 149')).prima, (await cerca('151 149')).sola], ['MEW 149', null]);
  uguale('"pokemon 151": il set', P._selLeggiTesto('pokemon 151', indice).anteprima, { codici: ['MEW'], esatta: true });

  // 4. anno e serie staccati
  const coppie = { 'pps 4 pal 185': 'PPS4 42', 'pps serie 4 pal 185': 'PPS4 42', 'prize pack 4 pal 185': 'PPS4 42', 'prize pack series 4 185': 'PPS4 42', 'pps 4 185': 'PPS4 42', 'boo 24 50': 'BOO24 11', 'boo 2024 pal 50': 'BOO24 11', 'boo2024 50': 'BOO24 11', 'boo 22 16': 'BOO 26', 'boo 2022 16': 'BOO 26', 'boo22 16': 'BOO 26', 'ba 24 a19': 'BA24 38', 'ba24 a 19': 'BA24 38', 'mcd 16 8': 'MCD16 8',
    'mcd 2016 8': 'MCD16 8', 'pop 5 8': 'P5 8', 'pop serie 5 8': 'P5 8', 'tk 10a 12': 'TK10A 12', 'tk10 l 12': 'TK10L 12', 'zubat tk 11': 'TK10A 11' };
  const lette = await tutte(Object.keys(coppie));
  uguale('"pps 4 pal 185", "boo 24 50", "mcd 16 8", "pop 5 8", "tk 10a 12"…', Object.keys(coppie).filter(t => lette[t] !== coppie[t]).map(t => [t, lette[t], coppie[t]]), []);
  uguale('senza un altro numero: "pps 4", "boo 24", "wcd 11" sono la serie, "mcd 8" e "mcd 12" il numero', ['pps 4', 'boo 24', 'wcd 11', 'mcd 8', 'mcd 12'].map(t => { const q = P._selLeggiTesto(t, indice); return q.anteprima ? q.anteprima.codici.join() : q.numero; }), ['PPS4', 'BOO24', 'WCD11', 8, 12]);

  const testa = async t => { const q = P._selLeggiTesto(t, indice), e = await P._selEsegui(q, 'IT', indice, { conIndice: true }); e.q = q; return P._selTestaAnteprima(e, t).replace(/<[^>]+>/g, ''); };
  uguale('…e dicono cosa aggiungere: nelle ristampe il codice scritto sulla carta, nelle Battle Academy la lettera del mazzo', [await testa('pps 4'), await testa('ba 24')], ['PPS4 · Set PPS4 · aggiungi il codice scritto sulla carta (pps 4 pal 185)', 'BA24 · Set BA24 · aggiungi il numero (ba 24 a54) o più carte di fila (ba 24 a1-a20)']);

  // 5. ristampe con la sigla di Cardmarket e carte ex
  await uguali('"wcd11 tm 090": nel mazzo la sigla è quella di Cardmarket, anche se scrivi quella di Bindex', ['wcd11 tm 090', 'wcd11 tm 90', 'wcd11 tri 90', 'tm 090 wcd11'], 'WCD11 7');
  uguale('"wcd10 sv 056" è Supreme Victors; "wcd04 ex 138" è di Expedition', [(await cerca('wcd10 sv 056')).sola, (await cerca('copiona ex 138 wcd04')).sola], ['WCD10 8', 'WCD04 9']);
  await uguali('"reshiram ex pps8": EX è della carta, non il set Expedition', ['reshiram ex pps8', 'reshiram ex pps 8'], 'PPS8 30');

  uguale('"mew ex wcd11": è il nome della carta, non il set MEW; "pal pps4": le sue carte che vengono da PAL', [(await cerca('mew ex wcd11')).prima, (await cerca('wcd11 mew 205')).sola, (await cerca('pal pps4')).carte], ['WCD11 20', 'WCD11 20', ['PPS4 42']]);
  uguale('"mew fst", "mew v fst", "mew fst 113": il Pokémon, non il set MEW; "mew 25" e "151 mew" come prima', [(await cerca('mew fst')).carte, (await cerca('mew v fst')).prima, (await cerca('mew fst 113')).sola, (await cerca('mew 25')).prima], [['FST 113', 'FST 114'], 'FST 113', 'FST 113', 'MEW 25']);
  uguale('"charizard ex obf": EX è della carta anche fuori dalle promo', [P._selLeggiTesto('charizard ex obf', indice).codici, (await cerca('charizard ex obf')).carte], [['OBF'], ['OBF 125']]);
  uguale('"holon energy wp": WP è una parola del nome, non il set', [P._selLeggiTesto('holon energy wp', indice).nome, (await cerca('holon energy wp 106/113')).prima], ['holon energy wp', 'DS 106']);
  uguale('"ro rattata": Rattata del Team Rocket, e quello del set RO', (await cerca('ro rattata')).carte, ['DRI 147', 'RO 66']);
  uguale('"la ricerca" non è una carta del set LA: non si sceglie da sola', [(await cerca('la ricerca')).prima, (await cerca('la ricerca')).sola], ['WCD04 28', null]);

  // 6. parole che non sono nel nome, e l'ordine delle versioni
  uguale('"premura di komor holo 168/196": si trova, ma si sceglie a mano', [await cerca('premura di komor holo 168/196'), await cerca('obf 125 reverse')].map(x => [x.prima, x.sola]), [['LOR 168', null], ['OBF 125', null]]);
  uguale('"reverse valley 110" si chiama proprio così', (await cerca('reverse valley 110')).sola, 'BKP 110');
  r = await cerca('charizard 4/102');
  uguale('Set Base: prima le stampe che hanno il link', [r.versioni.slice(0, 3), r.sola], [['unlimited', 'shadowless', '1999 2000 copyright'], null]);
  uguale('la stessa pagina Cardmarket si vede una volta: la "player rewards" di PGO 30 è la carta della Prize Pack', [(await cerca('mewtwo v')).carte.filter(x => /30|5$/.test(x)).sort(), (await cerca('pgo 30')).carte], [['PGO 30', 'PPS3 5'], ['PGO 30', 'PPS3 5']]);
  uguale('"csvh2c a012": in un set cinese la lettera fa parte del numero', [(await cerca('csvh2c a012', 'CHN')).sola, (await cerca('csvh2c 12', 'CHN')).carte], ['CSVH2C@CHN 30', ['CSVH2C@CHN 29', 'CSVH2C@CHN 30']]);
  controlla('…anche nell\'anteprima del set', await (async () => { const q = P._selLeggiTesto('bs', indice), e = await P._selEsegui(q, 'IT', indice, { conIndice: true }); return e.carte.filter(c => c.sigla === 'BS').length === 1 && e.carte[0].versione === 'unlimited'; })());

  // 7. numeri con le lettere (* = la carta ce l'ha solo il catalogo)
  const viste = async (testi, l) => { const r = {}; for (const t of testi) { const x = await cerca(t, l); r[t] = [x.viste.slice(0, 2).join(', '), x.sola]; } return r; };
  uguale('"SV49/SV94" è Charizard GX di Destino Sfuggente, non la n. 49 di Destino Splendente', await viste(['SV49/SV94', 'charizard gx sv49/sv94', 'hif sv49/sv94', 'hif sv49', 'charizard sv49']),
    Object.fromEntries(['SV49/SV94', 'charizard gx sv49/sv94', 'hif sv49/sv94', 'hif sv49', 'charizard sv49'].map(t => [t, ['HIF SV49*', null]])));
  await uguali('…"SV049/SV122", "SV049" e "corsola sv49" sono di Destino Splendente', ['SV049/SV122', 'SV049', 'shf sv49', 'corsola sv49'], 'SHF-SV 49');
  uguale('"SV49" da solo: tutte e due, si sceglie a mano. "charmander sv6" è un numero, "sv6 6" il set giapponese', [await viste(['SV49', 'charmander sv6']), (await cerca('sv6 6', 'JP')).sola], [{ SV49: ['SHF-SV 49, HIF SV49*', null], 'charmander sv6': ['HIF SV6*', null] }, 'SV6@JP 6']);
  uguale('"RC8": le carte con quel numero, senza quelle che non ne hanno uno', await viste(['RC8', 'RC8/RC32', 'froslass rc8/rc32', 'ltr rc8']), { RC8: ['GEN RC8*, LTR RC8*', null], 'RC8/RC32': ['GEN RC8*, LTR RC8*', null], 'froslass rc8/rc32': ['GEN RC8*', null], 'ltr rc8': ['LTR RC8*', null] });
  uguale('"gri 121a/145" non è la n. 121: prima quella con la lettera, e si sceglie a mano', [await viste(['gri 121a/145', 'gri 121a', 'bendascelta 121a']), (await cerca('gri 121/145')).sola],
    [Object.fromEntries(['gri 121a/145', 'gri 121a', 'bendascelta 121a'].map(t => [t, ['GRI 121A*, GRI 121', null]])), 'GRI 121']);
  uguale('"AR8" può essere l\'Arceus AR8: si sceglie a mano; "ar 8" è la n. 8', [await viste(['ar8']), (await cerca('ar 8')).sola], [{ ar8: ['AR 8, AR AR8*', null] }, 'AR 8']);
  uguale('"obf 125/165": il totale non è quello di OBF, la carta non si sceglie da sola', [(await cerca('obf 125/165')).prima, (await cerca('obf 125/165')).sola, (await cerca('obf 125/197')).sola], ['OBF 125', null, 'OBF 125']);
  uguale('"mew 11/25": il totale non è del set 151, quindi è il Mew di Gran Festa e non la n. 11 del 151', [(await cerca('mew 11/25')).sola, (await cerca('mew 11/165')).sola, (await cerca('mew 11')).sola], ['CEL 11', 'MEW 11', 'MEW 11']);
  uguale('"mew bw98": la promo, anche se Bindex non ce l\'ha', (await cerca('mew bw98')).viste[0], 'BWP 98*');
  uguale('…e sopra le carte non compaiono nomi che suonano come "sv" o "gri"; con "sala" sì', ['SV49/SV94', 'gri 121a/145', 'gri 121a', 'sala'].map(t => P._selCompletaProposte(t, 'IT', indice).map(x => x.nome).join(', ')), ['', '', '', 'Salamence']);
  chiudi();
})().catch(e => { console.error(e); process.exit(1); });

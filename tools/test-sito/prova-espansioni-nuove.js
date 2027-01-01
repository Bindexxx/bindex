// Espansioni messe in Bindex prima che il catalogo le colleghi (sql/198, 24/12/2026): Legendary Treasures, Gym Heroes,
// Supreme Victors, le promo XY e NB, e le serie coi numeri con le lettere (LTR RC5, HIF SV49, AQ H14, COL SL7…). Senza browser:
//   1. le voci del catalogo si riconoscono dall'espansione e dal numero: la carta è quella di Bindex, una volta sola; se Bindex
//      quella carta non ce l'ha resta "non ancora in Bindex";
//   2. due espansioni con lo stesso codice ("G1") si distinguono dal totale; un collegamento sbagliato non decide;
//   3. "SV" può essere Supreme Victors, l'inizio di SVI e SVP o un numero di Destino Sfuggente: non si sceglie da sola;
//   4. i nomi: "platino 5" è di Platino, non di "Platino Cromatici";
//   5. il codice come sulla carta e quello che va in coda, come lo scrive Cardmarket;
//   6. le carte di fila; le sigle corte ("si 125" è di SIT, Southern Islands ha 18 carte).
// Sulla versione di prima fallisce.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { RADICE } = require('./lib/pagine');
const { uguale, chiudi } = require('./lib/verifica');
const { indice: indiceAkn, espansione } = require('./lib/catalogo-finto');

// sigla, carte col totale stampato, codice di TCGdex, nome, uscita
const SET = [['LTR', 113, 'bw11', 'Legendary Treasures', '2013-11-06'], ['LTR-RC', 25, null, 'Legendary Treasures Radiant Collection', '2013-11-06'], ['GEN', 83, 'g1', 'Generazioni', '2016-02-22'], ['GEN-RC', 32, null, 'Generazioni Radiant Collection', '2016-02-22'],
  ['HIF', 68, 'sm115', 'Destino Sfuggente', '2019-08-23'], ['HIF-SV', 94, 'sma', 'Destino Sfuggente Tesoro Lucente', '2019-08-23'], ['SHF', 72, 'swsh4.5', 'Destino Splendente', '2021-02-19'], ['SHF-SV', 122, 'swsh4.5sv', 'Destino Splendente Tesoro Lucente', '2021-02-19'],
  ['SV', 147, 'pl3', 'Supreme Victors', '2009-08-19'], ['SV-SH', null, null, 'Supreme Victors Cromatici', '2009-08-19'], ['SVI', 198, 'sv01', 'Scarlatto e Violetto', '2023-03-31'], ['SVP', null, 'svp', 'SVP Black Star Promos', '2023-03-31'],
  ['AR', 99, 'pl4', 'Arceus', '2009-11-04'], ['AR-AR', null, null, 'Arceus Serie AR', '2009-11-04'], ['PL', 127, 'pl1', 'Platino', '2009-02-11'], ['PL-SH', null, null, 'Platino Cromatici', '2009-02-11'], ['COL', 95, 'col1', 'Richiamo delle Leggende', '2011-02-09'], ['COL-SL', null, null, 'Richiamo delle Leggende Cromatici', '2011-02-09'],
  ['SF', 100, 'dp7', 'Fronte di Tempesta', '2008-11-01'], ['SF-SH', null, null, 'Fronte di Tempesta Cromatici', '2008-11-01'], ['GH', 132, 'gym1', 'Gym Heroes', '2000-08-14'], ['P6', 17, 'pop6', 'POP Serie 6', '2007-09-01'], ['P9', 17, 'pop9', 'POP Serie 9', '2009-03-01'], ['XYP', 211, 'xyp', 'XY Promo', '2013-10-12'], ['BWP', 101, 'bwp', 'NB Promo', '2011-04-26'],
  ['SI', 18, 'si1', 'Southern Islands', '2001-07-31'], ['SIT', 195, 'swsh12', 'Tempesta Argentata', '2022-11-11'], ['BRS', 172, 'swsh9', 'Astri Lucenti', '2022-02-25'], ['BRS-TG', 30, 'swsh9tg', 'Astri Lucenti Galleria Allenatori', '2022-02-25'], ['30C', 128, '30th', '30° Anniversario', '2026-09-16'], ['30C-CC', 30, '30th-c', '30° Anniversario Collezione Classica', '2026-09-16'], ['RS', 109, 'ex1', 'Rubino e Zaffiro', '2003-06-18'], ['DS', 113, 'ex11', 'Delta Species', '2005-10-31'], ['SV5A@JP', null, null, 'Crimson Haze', '2024-03-22']]
  .map(([sigla, base, tcgdex_id, nome, data_uscita]) => ({ sigla, nome, tcgdex_id, carte_base: base, carte_totali: base || 9, lingua: sigla.split('@')[1] || 'INT', data_uscita }));
const setDi = new Map(SET.map(s => [s.sigla, s]));
const CARTE = [['LTR', 5, 'Carnivine'], ['LTR-RC', 1, 'Snivy'], ['LTR-RC', 2, 'Servine'], ['LTR-RC', 5, 'Torchic'], ['LTR-RC', 25, 'Meloetta-EX'], ['GEN', 5, 'Butterfree'], ['GEN-RC', 5, 'Charizard'], ['HIF', 5, 'Scyther'], ['HIF-SV', 5, 'Pheromosa'], ['HIF-SV', 49, 'Charizard GX'], ['SHF-SV', 49, 'Corsola di Galar'], ['SV', 5, 'Garchomp'], ['SV', 49, 'Altaria C'], ['SV', 56, 'Dragonite FB'],
  ['SV-SH', 9, 'Yanma'], ['SVI', 5, 'Cacnea'], ['SVI', 56, 'Wiglett'], ['SVP', 56, 'Charizard-ex'], ['AR', 3, 'Heatran'], ['AR-AR', 3, 'Arceus'], ['PL', 5, 'Dialga'], ['PL-SH', 5, 'Swablu'], ['COL', 1, 'Clefable'], ['COL', 2, 'Deoxys'], ['COL-SL', 1, 'Deoxys'], ['COL-SL', 2, 'Dialga'], ['SF-SH', 1, 'Drifloon'], ['GH', 96, "Sabrina's Venonat"], ['P6', 16, 'Starly'], ['P6', 17, 'Turtwig'], ['P9', 16, 'Piplup'], ['P9', 17, 'Turtwig'],
  ['BWP', 4, 'Reshiram'], ['SI', 5, 'Ivysaur'], ['SIT', 5, 'Sunkern'], ['SIT', 125, 'Klinklang'], ['BRS-TG', 10, 'Houndoom'], ['30C-CC', 2, 'Delcatty'], ['30C-CC', 3, 'Sabrina'], ['SV5A@JP', 5, 'Hisuian Growlithe', 'SV5A 005']]
  .map(([sigla, numero, nome, codice], i) => ({ sigla, numero, variante: 'normale', nome, codice: codice || null, immagine: null, cardmarket_id: i + 1000, cardmarket_url: null, set_espansioni: setDi.get(sigla) }));

const voce = (name, sp, set, num, den, terna = null, lang = 'INT') => ({ name, sp, set, lang, num, den, terna });
const VOCI = [voce('Carnivine', 455, 'BW11', '5', '113'), voce('Torchic', 255, 'BW11', 'rc5', '113'), voce('Meloetta EX', 648, 'BW11', 'rc25', '113'), voce('Meloetta-EX', 648, 'BW11', 'rc25', '113', null, 'IT'), voce('Butterfree', 12, 'GEN', '5', '83', 'GEN|5|normale'), voce('Charizard', 6, 'GEN', 'rc5', '83'),
  voce('Scyther', 123, 'SM115', '5', '68', 'HIF|5|normale'), voce('Charizard-GX', 6, 'SM115', 'sv49', ''), voce('Charizard-GX', 6, 'SMA', 'sv49', '94', null, 'IT'), voce('Corsola di Galar', 222, 'SHF-SV', 'sv049', '122', 'SHF-SV|49|normale'), voce('Dragonite FB', 149, 'PL3', '56', '147'), voce('Garchomp', 445, 'PL3', '5', '147'), voce('Altaria C', 334, 'PL3', '49', '147'), voce('Yanma', 193, 'PL3', 'sh9', '147'),
  voce('Wiglett', 960, 'SVI', '56', '198', 'SVI|56|normale'), voce('Charizard-ex', 6, 'SVP', '56', '', 'SVP|56|normale'), voce('Heatran', 485, 'PL4', '3', '99', 'AR|3|normale'), voce('Arceus', 493, 'PL4', 'ar3', '99'), voce('Dialga', 483, 'PL1', '5', '127', 'PL|5|normale'), voce('Swablu', 333, 'PL1', 'sh5', '127'), voce('Deoxys', 386, 'COL1', 'sl1', '95'), voce('Dialga', 483, 'COL1', 'sl2', '95'),
  // "G1" è Generazioni, ma ci sono anche le carte di Gym Heroes
  voce('Sabrina’s Venonat', 48, 'G1', '96', '132'), voce('Sabrina’s Venonat', 48, 'GYM1', '96', '132'),
  // il catalogo collega per nome, all'unico Turtwig n. 17 che trova
  voce('Turtwig', 387, 'POP6', '17', '17', 'P9|17|normale'), voce('Starly', 396, 'POP6', '16', '17'), ...[1, 2, 3, 4, 5, 6].map(n => voce('Bastiodon', 411, 'POP6', String(n), '17')), voce('Turtwig', 387, 'POP9', '17', '17', 'P9|17|normale'), voce('Piplup', 393, 'POP9', '16', '17', 'P9|16|normale'),
  // le promo XY in Bindex sono vuote, delle NB c'è solo la n. 4
  voce('Chespin', 650, 'XYP', 'xy01', ''), voce('Yveltal-EX', 717, 'XYP', 'xy150a', '', null, 'IT'), voce('Reshiram', 643, 'BWP', 'bw04', ''), voce('Mew', 151, 'BWP', 'bw98', ''), voce('Ivysaur', 2, 'SI1', '5', '18'), voce('Klinklang', 601, 'SIT', '125', '195', 'SIT|125|normale'), voce('Houndoom', 229, 'BRS-TG', 'tg10', '30', 'BRS-TG|10|normale'),
  // la Collezione Classica del 30° nel catalogo è numerata in un modo in italiano e in un altro in inglese
  voce('Delcatty', 301, '30TH-C', 'cc2', ''), voce('Charizard', 6, '30TH-C', 'cc2', '', null, 'IT'), voce('Misty', 0, '30TH-C', 'cc3', '', null, 'IT'), voce('Hisuian Growlithe', 58, 'SV5A', '5', '', 'SV5A@JP|5|normale', 'JP')];
const nomi = (code, abbr, name, it = name) => ({ ...espansione(code, abbr, [abbr]), name, it });
const ESPANSIONI = [nomi('BW11', 'LTR', 'Legendary Treasures'), nomi('G1', 'GEN', 'Generations', 'Generazioni'), { ...nomi('GYM1', 'G1', 'Gym Heroes') }, nomi('SM115', 'HIF', 'Hidden Fates', 'Destino Sfuggente'), nomi('SMA', 'SMA', 'Hidden Fates Shiny Vault', 'Destino Sfuggente Tesoro Lucente'), nomi('SWSH4.5SV', 'SHF-SV', 'Shining Fates Shiny Vault'), nomi('PL3', 'SV', 'Supreme Victors', 'Arceus'),
  nomi('SV01', 'SVI', 'Scarlet & Violet', 'Scarlatto e Violetto'), nomi('SVP', 'SVP', 'SVP Black Star Promos'), nomi('PL4', 'AR', 'Arceus'), nomi('PL1', 'PL', 'Platinum', 'Platino'), nomi('COL1', 'COL', 'Call of Legends', 'Richiamo delle Leggende'), nomi('POP6', 'P6', 'POP Series 6'), nomi('POP9', 'P9', 'POP Series 9'), nomi('XYP', 'XYP', 'XY Black Star Promos', 'XY Promo'), nomi('BWP', 'BWP', 'BW Black Star Promos', 'NB Promo'),
  nomi('SI1', 'SI', 'Southern Islands'), nomi('SWSH12', 'SIT', 'Silver Tempest', 'Tempesta Argentata'), nomi('SWSH9TG', 'BRS-TG', 'Brilliant Stars Trainer Gallery'), nomi('30TH-C', '30C-CC', '30th Classic Collection'), espansione('SV5A', null, [], ['JP'])];
const SPECIE = { carnivine: 455, torchic: 255, meloetta: 648, butterfree: 12, charizard: 6, scyther: 123, corsola: 222, dragonite: 149, garchomp: 445, altaria: 334, yanma: 193, wiglett: 960, heatran: 485, arceus: 493, dialga: 483, swablu: 333, deoxys: 386, venonat: 48, turtwig: 387, starly: 396, piplup: 393, chespin: 650, yveltal: 717, reshiram: 643, mew: 151, ivysaur: 2, klinklang: 601, houndoom: 229, delcatty: 301, growlithe: 58 };
const akn = indiceAkn(VOCI).dati;

const sandbox = {
  console: { error() {}, log() {}, warn() {} }, document: { addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, getElementById: () => null, activeElement: null },
  setTimeout, clearTimeout, TextDecoder, Map, Set, Promise, Date, JSON, Infinity, escapeHtml: s => String(s == null ? '' : s),
  ricercaFileCarica: async () => ({ versione: 'x', indice: akn.buffer.slice(akn.byteOffset, akn.byteOffset + akn.byteLength), terne: Object.fromEntries(VOCI.map((v, i) => [i, v.terna]).filter(x => x[1])), specie: SPECIE, espansioni: ESPANSIONI }),
  setEspansioniLeggiTutte: async () => SET,
  catalogoCartePerNumeri: async coppie => ({ data: CARTE.filter(c => coppie.some(x => x.sigla === c.sigla && x.numero === c.numero)), error: null }),
  catalogoCartePerCodice: async (sigle, codici) => ({ data: CARTE.filter(c => sigle.includes(c.sigla) && [].concat(codici).includes(c.codice)), error: null }),
  catalogoPrimeCarte: async (sigle, quante) => ({ data: CARTE.filter(c => sigle.includes(c.sigla) && c.numero <= quante), error: null }),
  catalogoCarteDiSet: async sigla => ({ data: CARTE.filter(c => c.sigla === sigla), error: null }),
};
vm.createContext(sandbox);
for (const f of ['utils/collezioni-classiche.js', 'utils/ricerca-indice.js', 'ui/selettore-carte.ui.js', 'ui/selettore-fila.ui.js', 'ui/selettore-completa.ui.js']) vm.runInContext(fs.readFileSync(path.join(RADICE, f), 'utf8'), sandbox, { filename: f });
// catalogo_cerca (sql/132, sql/135), quanto basta: dal set più recente
sandbox.catalogoCerca = async (p) => {
  const parole = String(p.nome || '').toLowerCase().split(/\s+/).filter(Boolean);
  const righe = CARTE.filter(c => (p.numero == null || c.numero === p.numero) && (!p.sigle || p.sigle.includes(c.sigla)) && (!p.lingue || p.lingue.includes(c.set_espansioni.lingua)) && (p.totale == null || c.set_espansioni.carte_base === p.totale) && parole.every(x => c.nome.toLowerCase().includes(x)))
    .sort((a, b) => b.set_espansioni.data_uscita.localeCompare(a.set_espansioni.data_uscita));
  const data = P._selRighePerPagine(righe);
  return { data: data.slice(0, p.limite || 12).map(r => ({ ...r, trovate: data.length })), error: null };
};
vm.runInContext('this._p = { _selCaricaSigle, _selLeggiTesto, _selEsegui, _selUnicaPrecisa, _selRicPrepara, _selRighePerPagine, _selCarta, _selCodiceVisibile, _selTestoCoda, _selFilaCerca, _selCompletaProposte, stato: () => _selRicStato };', sandbox);
const P = sandbox._p;

(async () => {
  P._selRicPrepara();
  while (P.stato() !== 'pronto') await new Promise(r => setTimeout(r, 10));
  const indice = await P._selCaricaSigle();
  // "SIGLA n" per le carte di Bindex, "SIGLA n*" per quelle che ha solo il catalogo; "= " davanti se si sceglie da sola
  const cerca = async (t, l = 'IT') => { const q = P._selLeggiTesto(t, indice, l), e = await P._selEsegui(q, l, indice, { conIndice: true }); e.q = q; const u = !e.ristampe && P._selUnicaPrecisa(e); return (u ? '= ' : '') + e.carte.map(c => (c.soloCatalogo ? `${c.siglaVista} ${c.numeroTesto}*` : `${c.sigla} ${c.numero}`)).join(', '); };
  const prova = async (nome, casi, l) => { const r = {}; for (const t of Object.keys(casi)) r[t] = await cerca(t, l); uguale(nome, Object.keys(casi).filter(t => r[t] !== casi[t]).map(t => [t, r[t], casi[t]]), []); };

  // 1. riconosciute dall'espansione e dal numero
  await prova('la carta di Bindex, una volta sola e scelta da sola, comunque si scriva', { 'ltr 5': '= LTR 5', 'ltr rc5': '= LTR-RC 5', 'torchic rc5': '= LTR-RC 5', 'torchic rc5/rc25': '= LTR-RC 5', 'rc25/rc25': '= LTR-RC 25', 'ltrrc5': '= LTR-RC 5', 'bw11 5': 'LTR 5, LTR-RC 5',
    'hif sv49': '= HIF-SV 49', 'SV49/SV94': '= HIF-SV 49', 'charizard gx sv49': '= HIF-SV 49', 'sma 49': '= HIF-SV 49', 'cl sl2': '= COL-SL 2', 'clsl2': '= COL-SL 2', 'yanma sv sh9': '= SV-SH 9', 'bw 4': '= BWP 4', 'bw04': '= BWP 4', 'ar ar3': '= AR-AR 3' });
  await prova('dallo stesso numero senza lettere non si passa: "RC5" sono due carte, "arceus ar3" una, "ar3" può essere la n. 3', { rc5: 'GEN-RC 5, LTR-RC 5', 'arceus ar3': 'AR-AR 3', ar3: 'AR 3, AR-AR 3' });
  await prova('se in Bindex la carta non c\'è (promo XY vuote, BW98, XY150a) resta quella del catalogo', { 'xyp 1': 'XYP XY01*', 'mew bw98': 'BWP BW98*', 'yveltal ex xy150a': 'XYP XY150A*' });

  // 2. stesso codice, collegamenti sbagliati, numeri diversi da una lingua all'altra
  await prova('"G1" 96/132 è di Gym Heroes, non di Generazioni', { "sabrina's venonat 96": '= GH 96', "sabrina's venonat 96/132": '= GH 96', 'gym1 96': 'GH 96' });
  await prova('Turtwig di POP Serie 6 collegato a quello di POP Serie 9: vale l\'espansione', { 'pop6 17': '= P6 17', 'turtwig 17/17': 'P6 17, P9 17' });
  await prova('la Collezione Classica del 30° resta com\'era: lo stesso numero è un\'altra carta', { 'charizard cc2': '30C-CC CC2*' });

  // 3. SV
  await prova('"sv 56": prima Supreme Victors, poi SVI e SVP, e si sceglie a mano', { 'sv 56': 'SV 56, SVI 56, SVP 56', 'sv 56/198': 'SVI 56, SVP 56', 'sv 56/147': 'SV 56, SVP 56' });
  await prova('…con il nome della carta o quello del set è lei', { 'dragonite fb sv 56': '= SV 56', 'supreme victors 56': '= SV 56' });
  await prova('"SV49" e "SV5" sono anche numeri di Destino Sfuggente', { sv49: 'HIF-SV 49, SHF-SV 49, SV 49', sv5: 'HIF-SV 5, SV 5, SVI 5', sv049: '= SHF-SV 49' });
  await prova('su una riga giapponese è l\'inizio delle sigle giapponesi', { 'sv 5': 'SV5A@JP 5' }, 'JP');
  const proposte = t => P._selCompletaProposte(t, 'IT', indice, { conCarte: true }).filter(x => x.sigla).map(x => [x.sigla, x.testo.trim()]);
  uguale('scelta tra le proposte si scrive col nome intero, che vale solo lei: anche per le carte di fila', [proposte('sv')[0], proposte('sv 5-6')[0], proposte('sv5-sv6')[1], (await P._selFilaCerca('Supreme Victors 5-6', indice, 'IT')).fila.voci.map(v => v.carta.sigla + ' ' + v.carta.numero)], [['SV', 'Supreme Victors'], ['SV', 'Supreme Victors 5-6'], ['SV', 'Supreme Victors 5-6'], ['SV 5']]);

  // 4. nomi dei set
  await prova('il nome di un\'espansione non è quello delle sue poche carte cromatiche', { 'platino 5': '= PL 5', 'platino cromatici 5': '= PL-SH 5', 'generazioni 5': '= GEN 5', 'richiamo delle leggende 2': '= COL 2', 'hidden fates shiny vault 5': '= HIF-SV 5' });
  uguale('"arceus" è il set AR, non Supreme Victors, che nel catalogo in italiano si chiama così', proposte('arceus').map(x => x[0]), ['AR', 'AR-AR']);

  // 5. codice sulla carta e in coda
  const carta = (sigla, numero) => P._selCarta(P._selRighePerPagine(CARTE.filter(c => c.sigla === sigla && c.numero === numero))[0]);
  uguale('il codice come è stampato', [['LTR-RC', 5], ['HIF-SV', 5], ['COL-SL', 1], ['AR-AR', 3], ['SF-SH', 1], ['BRS-TG', 10], ['SHF-SV', 49]].map(x => P._selCodiceVisibile(carta(...x))), ['LTR · RC5/RC25', 'HIF · SV5/SV94', 'COL · SL1', 'AR · AR3', 'SF · SH1', 'BRS · TG10/TG30', 'SHF · SV049/SV122']);
  uguale('in coda quello di Cardmarket, se l\'estensione non lo traduce', [['LTR-RC', 5], ['HIF-SV', 5], ['COL-SL', 1], ['AR-AR', 3], ['SF-SH', 1], ['SV-SH', 9], ['BWP', 4], ['SV', 5], ['P6', 16]].map(x => P._selTestoCoda(carta(...x))), ['Torchic LTR RC5', 'Pheromosa HIF SV5', 'Deoxys CL SL1', 'Arceus AR AR3', 'Drifloon STF SH1', 'Yanma SV SH9', 'Reshiram BW 04', 'Garchomp SV 5', 'Starly P6 16']);
  const rilette = []; for (const c of CARTE.filter(x => !x.codice)) { const t = P._selTestoCoda(carta(c.sigla, c.numero)), r = await cerca(t); if (!r.replace('= ', '').startsWith(`${c.sigla} ${c.numero}`)) rilette.push([t, r]); }
  uguale('…e riscritto così ritrova la stessa carta', rilette, []);

  // 6. carte di fila e sigle corte
  const fila = async t => { const f = await P._selFilaCerca(t, indice, 'IT'); return f && f.fila.voci.map(v => v.carta.sigla + ' ' + v.carta.numero).join(); };
  uguale('di fila: "ltr rc1-rc2", "cl sl1-sl2" non sono le n. 1 e 2 dell\'espansione, "pop6 16-17" non è POP Serie 9', [await fila('ltr rc1-rc2'), await fila('cl sl1-sl2'), await fila('pop6 16-17')], ['LTR-RC 1,LTR-RC 2', 'COL-SL 1,COL-SL 2', 'P6 16,P6 17']);
  await prova('"si 5" è di Southern Islands; la n. 125 non ce l\'ha, e allora è di SIT', { 'si 5': '= SI 5', 'si 125': 'SIT 125' });
  chiudi();
})().catch(e => { console.error(e); process.exit(1); });

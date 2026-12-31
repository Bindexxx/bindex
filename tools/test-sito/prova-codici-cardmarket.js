// Codici come li scrive Cardmarket (23/12/2026), senza browser né rete: "ba24 p13", "TK5 10e", "TK10 A04", "tm51",
// "xpre004", "m2a 198", "mcGRA". Le carte sono quelle dei testi scritti davvero dal gruppo tra novembre e dicembre:
//   1. come il selettore legge il testo (ui/selettore-carte.ui.js);
//   2. quale carta propone e quale sceglie da sola: codici, versioni speciali (x… e PR …), nome + numero di una
//      carta sola, versioni con prezzi diversi, espansioni che Bindex non ha e il catalogo sì.
// Sulla versione di prima fallisce.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { RADICE } = require('./lib/pagine');
const { controlla, uguale, chiudi } = require('./lib/verifica');
const { indice: indiceAkn, espansione, CM } = require('./lib/catalogo-finto');

// ───────────────────────── Bindex: set e carte ─────────────────────────
const SET = [['BA20'], ['BA22'], ['BA24'], ['P1', 17], ['TK5'], ['TK10A', 30], ['TK10L', 30], ['TK9S', 30], ['TK7A', 30], ['TK7B', 30], ['TRI', 102], ['SF', 100], ['RO', 82], ['PL', 127], ['COL', 95],
  ['SMP', 248], ['SWSHP', 307], ['MCD21', 25], ['MEP'], ['PRE', 131], ['CRI', 86], ['30C', 128], ['BS', 102], ['ROS', 108], ['XY', 146], ['OBF', 197], ['DP', 130],
  ['MEE', 8], ['MEEV@JP'], ['S10B@JP'], ['MEZ@JP'], ['MEZ@KOR'], ['CS5AC@CHN']]
  .map(([sigla, n]) => ({ sigla, nome: 'Set ' + sigla, carte_base: n || null, lingua: sigla.split('@')[1] || 'INT', data_uscita: '2024-01-01' }));
const setDi = new Map(SET.map(s => [s.sigla, s]));
const CARTE = [];
let id = 1000;
// versioni: [variante, pagina] con la pagina uguale = stesso prodotto Cardmarket
const carta = (sigla, numero, nome, { codice = null, versioni = [['normale', 'a']] } = {}) => {
  const pagine = {};
  versioni.forEach(([variante, pagina, url]) => CARTE.push({
    sigla, numero, variante, nome, codice, immagine: 'x', cardmarket_id: pagina ? (pagine[pagina] = pagine[pagina] || ++id) : null, cardmarket_url: url ? CM + url : null,
    set_espansioni: { nome: setDi.get(sigla).nome, lingua: setDi.get(sigla).lingua, data_uscita: '2024-01-01', carte_base: setDi.get(sigla).carte_base },
  }));
};
carta('BA24', 40, 'Marshtomp', { codice: 'P13' }); carta('BA24', 41, 'Meowth', { codice: 'C13' }); carta('BA24', 1, 'Picnicker', { codice: 'DAR' });
carta('BA22', 70, 'Zorua', { codice: 'EVE' }); carta('BA22', 71, 'Hop', { codice: 'EVE' }); carta('BA22', 72, 'Hop', { codice: 'C20' });
carta('P1', 3, 'Combusken'); carta('BA20', 16, 'Torkoal', { codice: 'A04' });
carta('TK5', 10, 'Drilbur', { codice: 'TK5 10E' }); carta('TK5', 40, 'Zorua', { codice: 'TK5 10Z' });
carta('TK10A', 4, 'Stufful'); carta('TK10L', 4, 'Trumbeak'); carta('TK10L', 1, 'Caterpie'); carta('TK10A', 1, 'Lightning Energy'); carta('TK9S', 24, 'Ducklett');
carta('TK7A', 16, 'Pawniard'); carta('TK7B', 16, 'Jigglypuff');
carta('TRI', 51, 'Unown'); carta('SF', 25, 'Scizor'); carta('RO', 49, 'Abra'); carta('PL', 31, 'Infernape'); carta('COL', 5, 'Forretress'); carta('SMP', 186, 'Flareon'); carta('SMP', 12, 'Passimian'); carta('SWSHP', 61, 'Pikachu V');
carta('MCD21', 3, 'Treecko', { versioni: [['holo-25th-celebration', 'v2'], ['normale-25th-celebration', 'v1']] });
carta('MEP', 1, 'Meganium', { versioni: [['normale-set-logo', 'a'], ['normale-set-logo-staff', 'b']] });
carta('MEP', 83, 'Slowbro', { versioni: [['holo-staff', 'b'], ['normale-set-logo', 'a']] });
carta('BS', 4, 'Charizard', { versioni: [['holo-1999-2000-copyright', null], ['normale-unlimited', 'a'], ['normale-shadowless', 'b']] });
carta('PRE', 4, 'Budew', { versioni: [['normale', 'a', 'Prismatic-Evolutions/Budew-PRE004'], ['reverse', 'a'], ['reverse-pokeball', 'b', 'Prismatic-Evolutions-Additionals/Budew-V1-xPRE004'], ['reverse-masterball', 'c', 'Prismatic-Evolutions-Additionals/Budew-V2-xPRE004'],
  ['normale-player-rewards-program', 'd', 'Play-Pokemon-Prize-Pack-Series-Seven/Budew-PPS7PRE-004']] });
carta('CRI', 49, 'Zubat'); carta('30C', 57, 'Zeraora'); carta('PRE', 57, 'Umbreon');
carta('ROS', 74, 'Altaria'); carta('ROS', 5, 'Venusaur'); carta('XY', 5, 'Venusaur'); carta('ROS', 8, 'Jigglypuff'); carta('ROS', 60, 'Bastiodon'); carta('ROS', 26, 'Energia Oscurità'); carta('ROS', 11, 'Ordini del Capo');
carta('OBF', 125, 'Charizard-ex'); carta('DP', 12, 'Rhyperior');
carta('MEE', 1, 'Energia Erba'); carta('MEEV@JP', 1, 'Jolteon', { codice: 'MEEV 001' }); carta('MEZ@JP', 1, 'Carvanha', { codice: 'MEZ 001' }); carta('MEZ@KOR', 1, 'Carvanha', { codice: 'MEZ 001' });
carta('S10B@JP', 72, 'Energia Fuoco', { codice: 'S10B FIR' }); carta('CS5AC@CHN', 107, 'Arceus V ASTRO', { codice: 'CS5AC 107' });

// ───────────────────────── catalogo: indice con carte che Bindex non ha ─────────────────────────
const voce = (name, sp, set, lang, num, den = '', terna = null) => ({ name, sp, set, lang, num, den, terna });
const VOCI = [
  voce('Altaria', 334, 'XY6', 'IT', '74', '108', 'ROS|74|normale'), voce('Altaria', 334, 'XY6', 'INT', '74', '108', 'ROS|74|normale'),
  voce('Jigglypuff', 39, 'XY6', 'INT', '8', '108', 'ROS|8|normale'), voce('Jigglypuff', 39, 'SI1', 'INT', '8', '18'),
  voce('Bastiodon', 411, 'XY6', 'INT', '60', '108', 'ROS|60|normale'), voce('Bastiodon (60/108 Reverse Holo Special Print)', 411, 'SPECIAL PRINT', 'INT', '60', '108'),
  voce('Charizard-ex', 6, 'SV03', 'INT', '125', '197', 'OBF|125|normale'), voce('Budew', 406, 'SV8.5', 'INT', '4', '131', 'PRE|4|normale'),
  voce('ドンメル', 322, 'M2A', 'JP', '198', '193'), voce('둔타', 322, 'M2A', 'KOR', '198', '193'), voce('マダツボミ', 69, 'M7', 'JP', '1'),
  voce('フライゴン', 330, 'SV9A', 'JP', '87', '63'), voce('基本草エネルギー', 0, 'MC', 'JP', 'gra'), voce('基本炎エネルギー', 0, 'MC', 'JP', 'fir'), voce('エリカのナゾノクサ', 43, 'MC', 'JP', '1', '742'),
  voce('Dark Steelix', 208, 'EX7', 'INT', '10', '109'),
];
const SPECIE = { altaria: 334, jigglypuff: 39, bastiodon: 411, charizard: 6, budew: 406, venusaur: 3, steelix: 208 };
const ESPANSIONI = [espansione('XY6', 'ROS', ['ROS']), espansione('SI1', 'SI', []), espansione('SPECIAL PRINT', 'SPECIAL PRINT', []), espansione('SV03', 'OBF', ['OBF']), espansione('SV8.5', 'PRE', ['PRE']),
  espansione('M2A', null, [], ['JP']), espansione('M7', null, [], ['JP']), espansione('SV9A', null, [], ['JP']), espansione('MC', null, [], ['JP']), espansione('EX7', null, [])];
const akn = indiceAkn(VOCI).dati;
const TERNE = Object.fromEntries(VOCI.map((v, i) => [i, v.terna]).filter(x => x[1]));

// ───────────────────────── codice del sito con il DB finto ─────────────────────────
const chieste = [];
const sandbox = {
  console: { error() {}, log() {}, warn() {} },
  document: { addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, getElementById: () => null },
  setTimeout, clearTimeout, TextDecoder, Map, Set, Promise, Date, JSON, Infinity,
  escapeHtml: (s) => String(s == null ? '' : s),
  catalogoCerca: async (p) => {
    chieste.push(p);
    const parole = String(p.nome || '').toLowerCase().split(/\s+/).filter(Boolean);
    const righe = CARTE.filter(c => {
      const s = setDi.get(c.sigla), stampato = c.codice ? parseInt((/(\d+)$/.exec(c.codice) || [])[1], 10) : c.numero;
      return (p.numero == null || stampato === p.numero) && (!p.sigle || p.sigle.includes(c.sigla)) && (!p.lingue || p.lingue.includes(s.lingua))
        && (p.totale == null || s.carte_base === p.totale) && parole.every(x => c.nome.toLowerCase().split(/[\s-]+/).some(w => w.startsWith(x)));
    });
    const data = P._selRighePerPagine(righe);
    return { data: data.map(r => ({ ...r, trovate: data.length })), error: null };
  },
  catalogoCartePerNumeri: async (coppie) => ({ data: CARTE.filter(c => coppie.some(x => x.sigla === c.sigla && x.numero === c.numero)), error: null }),
  catalogoCartePerCodice: async (sigle, codice) => ({ data: CARTE.filter(c => sigle.includes(c.sigla) && c.codice === codice), error: null }),
  ricercaFileCarica: async () => ({ versione: 'x', indice: akn.buffer.slice(akn.byteOffset, akn.byteOffset + akn.byteLength), terne: TERNE, specie: SPECIE, espansioni: ESPANSIONI }),
  setEspansioniLeggiTutte: async () => SET,
};
vm.createContext(sandbox);
for (const f of ['utils/collezioni-classiche.js', 'utils/ricerca-indice.js', 'ui/selettore-carte.ui.js']) vm.runInContext(fs.readFileSync(path.join(RADICE, f), 'utf8'), sandbox, { filename: f });
vm.runInContext('this._p = { _selCaricaSigle, _selLeggiTesto, _selEsegui, _selUnicaPrecisa, _selRicPrepara, _selRighePerPagine, _selTestoCoda, _selCodiceVisibile, _selEtichettaVariante, stato: () => _selRicStato };', sandbox);
const P = sandbox._p;

(async () => {
  P._selRicPrepara();
  for (let i = 0; i < 50 && P.stato() !== 'pronto'; i++) await new Promise(r => setTimeout(r, 20));
  uguale('indice del catalogo aperto', P.stato(), 'pronto');
  const indice = await P._selCaricaSigle();
  const letto = (t, l = 'IT') => { const q = P._selLeggiTesto(t, indice, l); return [q.nome, q.numero, q.codici.join(','), q.icona || q.codiceCarta || '']; };
  const cerca = async (t, l = 'IT') => { const q = P._selLeggiTesto(t, indice, l), e = await P._selEsegui(q, l, indice, { conIndice: true }); e.q = q; const u = P._selUnicaPrecisa(e);
    return { sola: u ? `${u.nome} ${u.sigla} ${u.codice || u.numero}` : null, carte: e.carte.map(c => `${c.nome} ${c.sigla || c.siglaVista + '*'} ${c.codice || c.numero || c.numeroTesto}${c.versione ? ' «' + c.versione + '»' : ''}`), esito: e }; };
  const sola = async (t, l) => (await cerca(t, l)).sola;

  // 1. Battle Academy e kit
  uguale('"ba24 p13": icona P13 del BA24, non la n. 3 di POP 1', letto('ba24 p13'), [null, 13, 'BA24', 'P13']);
  uguale('…e "p13 ba24", "BA24 C13"', [letto('p13 ba24'), letto('BA24 C13')], [[null, 13, 'BA24', 'P13'], [null, 13, 'BA24', 'C13']]);
  uguale('"p1 3" senza ba: resta POP 1', letto('p1 3').slice(0, 3), [null, 3, 'P1']);
  uguale('"zorua ba22 eve": EVE è il mazzo, non il nome', letto('zorua ba22 eve').slice(0, 3), ['zorua', null, 'BA22']);
  uguale('"TK5 10e", "tk5 10Z": il codice preciso', [letto('TK5 10e'), letto('tk5 10Z')], [[null, 10, 'TK5', 'TK5 10E'], [null, 10, 'TK5', 'TK5 10Z']]);
  uguale('"TK10 A04", "TK10 L01", "tk9 s-24": la lettera è il mazzo', ['TK10 A04', 'TK10 L01', 'tk9 s-24'].map(t => letto(t).slice(0, 3)), [[null, 4, 'TK10A'], [null, 1, 'TK10L'], [null, 24, 'TK9S']]);
  uguale('"TK7 16B" e "TK7 16W": per Cardmarket B è Bisharp (TK7A) e W Wigglytuff (TK7B)', ['TK7 16B', 'TK7 16W'].map(t => letto(t)[2]), ['TK7A', 'TK7B']);
  uguale('"tk10 4" senza mazzo: tutti e due', letto('tk10 4').slice(0, 3), [null, 4, 'TK10A,TK10L']);
  uguale('si scelgono da sole', [await sola('ba24 p13'), await sola('zorua ba22 eve'), await sola('TK5 10e'), await sola('TK5 10z'), await sola('TK10 A04'), await sola('TK10 L01'), await sola('TK9 S-24'), await sola('TK7 16B')],
    ['Marshtomp BA24 P13', 'Zorua BA22 EVE', 'Drilbur TK5 TK5 10E', 'Zorua TK5 TK5 10Z', 'Stufful TK10A 4', 'Caterpie TK10L 1', 'Ducklett TK9S 24', 'Pawniard TK7A 16']);
  uguale('…"hop ba22 eve" (due carte) e "tk10 4" (due mazzi) no', [await sola('hop ba22 eve'), await sola('tk10 4')], [null, null]);
  uguale('Torkoal A04 del BA20 non esce per "TK10 A04"', (await cerca('TK10 A04')).carte, ['Stufful TK10A 4']);

  // 2. sigle di Cardmarket
  uguale('"tm51", "stf 25", "TR 49", "CL 5", "sm 186", "SWSH 061", "swsh061"', [await sola('tm51'), await sola('stf 25'), await sola('TR 49'), await sola('CL 5'), await sola('sm 186'), await sola('SWSH 061'), await sola('swsh061')],
    ['Unown TRI 51', 'Scizor SF 25', 'Abra RO 49', 'Forretress COL 5', 'Flareon SMP 186', 'Pikachu V SWSHP 61', 'Pikachu V SWSHP 61']);
  uguale('"pl31": prima le sigle di Bindex (PL 31), non un "PL3" del catalogo', letto('pl31').slice(0, 3), [null, 31, 'PL']);
  uguale('riga giapponese: "tm51" non è TRI', letto('tm51', 'JP')[2], '');
  uguale('riga giapponese: "mee001" è il MEEV (sulla carta c\'è scritto MEE); riga italiana: il MEE', [await sola('mee001', 'JP'), await sola('mee001')], ['Jolteon MEEV@JP MEEV 001', 'Energia Erba MEE 1']);
  uguale('"sm12": la promo n. 12', await sola('sm12'), 'Passimian SMP 12');

  // 3. versioni con una pagina loro
  uguale('"mcd25 3": holo e normale hanno prezzi diversi, si sceglie', [await sola('mcd25 3'), (await cerca('mcd25 3')).carte], [null, ['Treecko MCD21 3 «holo 25th celebration»', 'Treecko MCD21 3 «25th celebration»']]);
  uguale('"mep 1": l\'altra è solo la STAFF; "mep 83": la prima dell\'elenco è la STAFF, si sceglie', [await sola('mep 1'), await sola('mep 83')], ['Meganium MEP 1', null]);
  uguale('"bs 4" e "charizard 4/102": Unlimited o Shadowless, si sceglie', [await sola('bs 4'), await sola('charizard 4/102')], [null, null]);
  uguale('"pre 4": la carta normale, anche se ci sono Poké Ball e Master Ball', await sola('pre 4'), 'Budew PRE 4');
  uguale('etichette delle versioni', ['reverse-pokeball', 'reverse-duskball', 'reverse-quickball', 'holo-cosmos', 'reverse'].map(P._selEtichettaVariante), ['Poké Ball', 'Dusk Ball', 'Quick Ball', 'holo cosmos', '']);

  // 4. versioni speciali: X + sigla (Supplementi) e PR + sigla (promo)
  let r = await cerca('xpre004');
  uguale('"xpre004": solo Poké Ball e Master Ball, senza la carta normale né le Prize Pack', r.carte.sort(), ['Budew PRE 4 «Master Ball»', 'Budew PRE 4 «Poké Ball»']);
  uguale('…mai scelta da sola', r.sola, null);
  uguale('"xpre 4" e "XPRE 004" uguali', [(await cerca('xpre 4')).carte.length, (await cerca('XPRE 004')).carte.length], [2, 2]);
  r = await cerca('x30c057');
  uguale('"x30c057": Bindex non ha quella versione, dice di che carta è e non propone la normale', [r.carte, r.esito.supplementoDi && r.esito.supplementoDi.nome, r.sola], [[], 'Zeraora', null]);
  r = await cerca('PR CRI 049');
  uguale('"PR CRI 049": promo di Zubat, non la Zubat normale', [r.carte, r.esito.supplementoDi && r.esito.supplementoDi.nome], [[], 'Zubat']);
  uguale('"xy 5": XY è un set vero', await sola('xy 5'), 'Venusaur XY 5');

  // 5. nome + numero di una carta sola
  uguale('"altaria 74", "74 alta": una carta sola in Bindex e nel catalogo', [await sola('altaria 74'), await sola('74 alta')], ['Altaria ROS 74', 'Altaria ROS 74']);
  uguale('"venusaur 5" (due set): si sceglie', await sola('venusaur 5'), null);
  uguale('"jigglypuff 8": l\'altra ce l\'ha solo il catalogo, si sceglie', await sola('jigglypuff 8'), null);
  uguale('"bastiodon 60": la seconda del catalogo è una stampa particolare della stessa', await sola('bastiodon 60'), 'Bastiodon ROS 60');
  uguale('"altaria 74/123" (totale sbagliato), "al 74" (troppo corto), "altaria": no', [await sola('altaria 74/123'), await sola('al 74'), await sola('altaria')], [null, null, null]);
  uguale('energie base: ci sono in quasi tutti i set, si sceglie', await sola('energia oscurità 26'), null);
  uguale('"107 arce" su una riga italiana: c\'è solo la cinese, si sceglie; su una riga cinese è lei', [await sola('107 arce'), await sola('107 arce', 'CHN')], [null, 'Arceus V ASTRO CS5AC@CHN CS5AC 107']);
  uguale('carte allenatore: "ordini del capo 11"', await sola('ordini del capo 11'), 'Ordini del Capo ROS 11');

  // 6. espansioni che Bindex non ha
  r = await cerca('m2a 198', 'JP');
  uguale('"m2a 198": la carta del catalogo', r.carte, ['ドンメル M2A* 198']);
  uguale('…in coda va il codice, non il nome giapponese che Cardmarket non trova', P._selTestoCoda(r.esito.carte[0] || {}), 'M2A 198');
  uguale('"m2a198" attaccato; riga italiana: la giapponese; riga coreana: la coreana', [(await cerca('m2a198', 'JP')).carte, (await cerca('m2a 198')).carte, (await cerca('m2a 198', 'KOR')).carte], [['ドンメル M2A* 198'], ['ドンメル M2A* 198'], ['둔타 M2A* 198']]);
  uguale('"m7087": il catalogo non ha ancora la carta, niente altre n. 87', (await cerca('m7087', 'JP')).carte, []);
  uguale('"m7 1": numero scritto come su Cardmarket', P._selTestoCoda((await cerca('m7 1', 'JP')).esito.carte[0] || {}), 'M7 001');
  uguale('"trr 10": per il catalogo è EX7, per Cardmarket e l\'estensione TRR', [(await cerca('trr 10')).carte, P._selTestoCoda((await cerca('trr10')).esito.carte[0] || {})], [['Dark Steelix TRR* 10'], 'Dark Steelix TRR 10']);
  uguale('energie senza numero: "mcGRA", "mc fir"; "S10B FIR" che Bindex ha', [(await cerca('mcGRA', 'JP')).carte, (await cerca('mc fir', 'JP')).carte, await sola('S10B FIR', 'JP')], [['基本草エネルギー MC* GRA'], ['基本炎エネルギー MC* FIR'], 'Energia Fuoco S10B@JP S10B FIR']);
  uguale('…in coda "MCGRA", come lo scrive il gruppo', P._selTestoCoda((await cerca('mc gra', 'JP')).esito.carte[0] || {}), 'MCGRA');
  uguale('una parola qualsiasi con un numero accanto non diventa un\'espansione', letto('charizard sky 11').slice(0, 3), ['charizard sky', 11, '']);
  uguale('"sv03 125": l\'espansione di Bindex anche col codice del catalogo', (await cerca('sv03 125')).carte[0], 'Charizard-ex OBF 125');
  chiudi();
})().catch(e => { console.error(e); process.exit(1); });

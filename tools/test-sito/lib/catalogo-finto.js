// Un piccolo catalogo finto, con gli stessi file della release "ricerca-dati" di pokemon-catalog, per
// provare tools/prepara_ricerca_bindex.py, la ricerca dell'Inserimento e la finestra "Trova la carta".
// Le carte sono quelle vere che il 23/12/2026 non si riuscivano ad aggiungere (Houndoom TG10/TG30,
// Dedenne 013/XY-P, Cofagrigus 011/021 BTV, Duraludon VMAX cs4aC 107/132), con gli stessi errori che
// il catalogo aveva: posizione al posto del numero stampato, collegamenti e foto di un'altra carta.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const CM = 'https://www.cardmarket.com/it/Pokemon/Products/Singles/';
const FOTO = 'https://www.pokemon-card.com/assets/images/card_images/large/BTV/';

// voci dell'indice: una stampa in una lingua. bx = collegamenti a Bindex che il catalogo ha già.
const VOCI = [
  /* 0 */ { name: 'Houndoom', sp: 229, set: 'SWSH9TG', lang: 'INT', num: 'tg10', den: '30', bx: ['BRS-TG|10|normale'] },
  /* 1 */ { name: 'Houndoom', sp: 229, set: 'SWSH9TG', lang: 'IT', num: 'tg10', den: '30' },
  /* 2 */ { name: 'Houndoom', sp: 229, set: 'BRS', lang: 'IT', num: 'tg10', den: '' },
  /* 3 */ { name: 'Wormadam', sp: 413, set: 'SWSH9', lang: 'INT', num: '10', den: '172', bx: ['BRS|10|normale'] },
  /* 4 */ { name: 'Houndoom', sp: 229, set: 'BW10', lang: 'INT', num: '56', den: '101', bx: ['PLB|56|normale'] },
  /* 5 */ { name: 'デデンネ', sp: 702, set: 'XYP', lang: 'JP', num: '13', den: 'XY-P' },
  /* 6 */ { name: 'Dedenne', sp: 702, set: 'XY-P', lang: 'JP', num: '15', den: '', bx: ['XY-P@JP|15|normale'] },
  /* 7 */ { name: 'Dedenne', sp: 702, set: 'XY-P', lang: 'JP', num: '19', den: '', bx: ['XY-P@JP|19|normale'] },
  /* 8 */ { name: 'Cofagrigus', sp: 563, set: 'BTV', lang: 'JP', num: '12', den: '21', bx: ['BTV@JP|14|normale', 'BTV@JP|12|normale'], foto: FOTO + '027313_P_RIGURE.jpg', link: CM + 'Battle-Theme-Deck-Victini/Elgyem' },
  /* 9 */ { name: 'Cofagrigus', sp: 563, set: 'BTV', lang: 'JP', num: '13', den: '21', bx: ['BTV@JP|13|normale'] },
  /* 10 */ { name: 'Elgyem', sp: 605, set: 'BTV', lang: 'JP', num: '14', den: '21', bx: ['BTV@JP|14|normale'] },
  /* 11 */ { name: 'デスカーン', sp: 563, set: 'BTV', lang: 'JP', num: '11', den: '' },
  /* 12 */ { name: 'Duraludon VMAX', sp: 884, set: 'CS4AC', lang: 'CHN', num: '107', den: '' },
  /* 13 */ { name: 'Blaine’s Moltres', sp: 146, set: 'G1', lang: 'INT', num: '1', den: '132' },
  /* 14 */ { name: 'Blaine’s Gamble', sp: 0, set: 'G1', lang: 'INT', num: '70', den: '132', kind: 2 },
  /* 15 */ { name: 'Venusaur EX', sp: 3, set: 'GEN', lang: 'INT', num: '1', den: '83', bx: ['GEN|1|normale'] },
  /* 16 */ { name: 'Team Flare Grunt', sp: 0, set: 'GEN', lang: 'INT', num: '70', den: '83', kind: 2, bx: ['GEN|70|normale'] },
  /* 17 */ { name: 'Team Aqua’s Manectric', sp: 310, set: 'EX4', lang: 'INT', num: '4', den: '95', bx: ['WCD04|39|normale'] },
  /* 18 */ { name: 'Tylton', sp: 333, set: 'PL1', lang: 'FR', num: 'sh5', den: '127', bx: ['PL|97|normale'], link: CM + 'Platinum/Swablu-PLSH5' },
  /* 19 */ { name: 'UltraNecrozma GX', sp: 800, set: 'SMP', lang: 'IT', num: 'sm126', den: '248' },
  /* 20 */ { name: 'Magikarp', sp: 129, set: 'HS', lang: 'IT', num: '72', den: '' },
  /* 21 */ { name: 'Charizard-ex', sp: 6, set: 'SV03', lang: 'IT', num: '125', den: '197', bx: ['OBF|125|normale'] },
  /* 22 */ { name: 'Mew ex', sp: 151, set: 'SV2A', lang: 'JP', num: '151', den: '165', bx: ['SV2A@JP|151|normale'] },
  /* 23 */ { name: 'Mew ex', sp: 151, set: 'SV03.5', lang: 'INT', num: '151', den: '165', bx: ['MEW|151|normale'] },
  /* 24 */ { name: 'Pinsir', sp: 127, set: 'BW4', lang: 'INT', num: '1', den: '99', bx: ['NXD|1|normale'], link: CM + 'Next-Destinies/Pinsir-NXD1' },
  // Gem Pack cinese: Eevee, Eevee V ed Eevee VMAX hanno lo stesso numero stampato
  /* 25 */ { name: 'Eevee VMAX', sp: 133, set: 'CBB2C', lang: 'CHN', num: '3', den: '', bx: ['CBB2C@CHN|3|normale'] },
  /* 26 */ { name: '伊布VMAX', sp: 133, set: 'CBB2C', lang: 'CHN', num: '1', den: '15' },
];
// "borsa di hop 195" su una riga cinese: il catalogo conosce la Borsa di Hop solo in un'altra espansione,
// e venti carte cinesi col numero 195 e un altro nome
VOCI.push({ name: 'Borsa di Hop', sp: 0, set: 'JTG', lang: 'IT', num: '147', den: '159', kind: 2 });
for (let i = 1; i <= 20; i++) VOCI.push({ name: 'Riempitivo ' + i, sp: 0, set: 'CSV9C', lang: 'CHN', num: String(i), den: '', kind: 2, bx: [`CSV9C@CHN|${i}|normale`] });
// Dedenne RC10/RC32 di Generazioni: Bindex non ha le RC, e la n. 10 è un'altra carta
VOCI.push({ name: 'Dedenne', sp: 702, set: 'GEN', lang: 'INT', num: 'rc10', den: '83' }, { name: 'Leafeon EX', sp: 470, set: 'GEN', lang: 'INT', num: '10', den: '83', bx: ['GEN|10|normale'] });
// Coreane senza collegamento: la Mew ex di SV2A è la stessa carta della giapponese; la promo XY-P n. 13 no,
// ogni lingua ha la sua numerazione
VOCI.push({ name: '뮤 ex', sp: 151, set: 'SV2A', lang: 'KOR', num: '151', den: '165' }, { name: '피카츄', sp: 25, set: 'XY-P', lang: 'KOR', num: '13', den: '' });

const SPECIE = { houndoom: 229, wormadam: 413, dedenne: 702, 'デデンネ': 702, cofagrigus: 563, 'デスカーン': 563, elgyem: 605, duraludon: 884, moltres: 146,
  venusaur: 3, manectric: 310, swablu: 333, tylton: 333, ultranecrozma: 800, necrozma: 800, magikarp: 129, charizard: 6, mew: 151, pinsir: 127, sewaddle: 540, leafeon: 470, '뮤': 151, '피카츄': 25, eevee: 133, '伊布': 133, tyranitar: 248 };

const espansione = (code, abbr, codes, langs = ['INT', 'IT']) => ({ code, abbr, codes: [code, ...codes], name: code, it: code, langs, year: '2020', serie: 'Prova', symbols: [], logos: [] });
const ESPANSIONI = [
  espansione('SWSH9', 'BRS', ['BRS']), espansione('SWSH9TG', 'BRS:TG', ['BRS:TG']), espansione('BW10', 'PLB', ['PLB']),
  espansione('XYP', 'XYP', [], ['INT', 'JP']), espansione('XY-P', null, [], ['JP']), espansione('BTV', null, [], ['JP']), espansione('CS4AC', null, [], ['CHN']),
  espansione('G1', 'GEN', ['GEN']), espansione('EX4', 'MA', ['MA']), espansione('PL1', 'PL', ['PL']), espansione('SMP', 'SMP', ['SM']), espansione('HS', 'HS', ['HGSS1']),
  espansione('SV03', 'OBF', ['OBF']), espansione('SV2A', null, [], ['JP']), espansione('SV03.5', 'MEW', ['MEW']), espansione('BW4', 'NXD', ['NXD']),
  espansione('CBB2C', null, [], ['CHN']), espansione('CSV9C', null, [], ['CHN']),
];

// Bindex: set_espansioni e set_carte (sigla, numero, variante, nome, codice, link, foto)
const SET = [['BRS', 172], ['BRS-TG', 30], ['PLB', 101], ['XY-P@JP', null], ['BTV@JP', null], ['CS4AC@CHN', null], ['GEN', 83], ['MA', 95], ['WCD04', null], ['PL', 127], ['SMP', 248],
  ['HS', 123], ['OBF', 197], ['SV2A@JP', null], ['MEW', 165], ['NXD', 99], ['CRZ', 159], ['CRZ-GG', 70], ['SHF', 72], ['SHF-SV', 122], ['PAL', 193], ['SM10@JP', null], ['SV10@JP', null], ['EX', 165], ['SVP', null], ['SWSHP', 307],
  ['CBB2C@CHN', null], ['CSV9C@CHN', null], ['CSV10C@CHN', null]]
  .map(([sigla, n]) => ({ sigla, nome: sigla, carte_base: n, carte_totali: n, lingua: sigla.split('@')[1] || 'INT', data_uscita: '2022-02-25' }));
const carta = (sigla, numero, nome, codice, link, immagine) => ({ sigla, numero, variante: 'normale', nome, codice, cardmarket_id: null, cardmarket_url: link ? CM + link : null, immagine: immagine || null });
const CARTE = [
  carta('BRS-TG', 10, 'Houndoom', 'BRS-TG 010', 'Brilliant-Stars/Houndoom-BRSTG10', 'x'), carta('BRS', 10, 'Wormadam', 'BRS 010', 'Brilliant-Stars/Wormadam-BRS010'),
  carta('PLB', 56, 'Houndoom', 'PLB 056', 'Plasma-Blast/Houndoom-PLB56'),
  carta('XY-P@JP', 15, 'Dedenne', 'XY-P 013', 'XY-Promos/Dedenne-V1'), carta('XY-P@JP', 19, 'Dedenne', 'XY-P 013', 'XY-Promos/Dedenne-V5-XY-P013', 'x'), carta('XY-P@JP', 14, 'Honedge', 'XY-P 012', 'XY-Promos/Honedge-V2'),
  carta('BTV@JP', 11, 'Yamask', 'BTV 010', 'Battle-Theme-Deck-Victini/Yamask-BTV010'), carta('BTV@JP', 12, 'Cofagrigus', 'BTV 011', 'Battle-Theme-Deck-Victini/Cofagrigus-V1'),
  carta('BTV@JP', 13, 'Cofagrigus', 'BTV 011', 'Battle-Theme-Deck-Victini/Cofagrigus-V2', 'x'), carta('BTV@JP', 14, 'Elgyem', 'BTV 012', 'Battle-Theme-Deck-Victini/Elgyem'),
  carta('CS4AC@CHN', 107, 'Duraludon VMAX', 'CS4AC 107', 'Nine-Colors-Gathering-Friends/Duraludon-VMAX-V1-CS4aC107', 'x'),
  carta('GEN', 1, 'Venusaur EX', 'GEN 001', 'Generations/Venusaur-EX-GEN1'), carta('GEN', 10, 'Leafeon EX', 'GEN 010', 'Generations/Leafeon-EX-GEN10'), carta('GEN', 70, 'Recluta del Team Flare', 'GEN 070', 'Generations/Team-Flare-Grunt-GEN70'),
  carta('MA', 4, "Team Aqua's Manectric", 'MA 004', 'Team-Magma-vs-Team-Aqua/Team-Aquas-Manectric-MA4'), carta('WCD04', 39, "Team Aqua's Manectric", 'MA 4', 'WCD-2004/Team-Aquas-Manectric-MA4'),
  carta('PL', 97, 'Swablu', 'PL 097', 'Platinum/Swablu-PL97'), carta('SMP', 126, 'UltraNecrozma GX', 'SMP 126', 'SM-Black-Star-Promos/Ultra-Necrozma-GX-SM126'),
  carta('HS', 72, 'Magikarp', 'HS 072', 'HeartGold-SoulSilver/Magikarp-HS72'), carta('OBF', 125, 'Charizard-ex', 'OBF 125', 'Obsidian-Flames/Charizard-ex-OBF125'),
  carta('SV2A@JP', 151, 'Mew ex', 'SV2A 151', 'Pokemon-Card-151/Mew-ex-V1-sv2a151'), carta('MEW', 151, 'Mew-ex', 'MEW 151', '151/Mew-ex-MEW151'),
  carta('NXD', 1, 'Sewaddle', 'NXD 001', 'Next-Destinies/Pinsir-NXD1'),      // in Bindex il nome è sbagliato: è Pinsir
  carta('SVP', 103, 'Houndoom-ex', 'SVP 103', 'SV-Black-Star-Promos/Houndoom-ex-SVP103'),
  carta('CBB2C@CHN', 1, 'Eevee', 'CBB2C 01', 'Gem-Pack-2/Eevee-V1-CBB2C01'), carta('CBB2C@CHN', 2, 'Eevee V', 'CBB2C 01', 'Gem-Pack-2/Eevee-V-V1-CBB2C01'), carta('CBB2C@CHN', 3, 'Eevee VMAX', 'CBB2C 01', 'Gem-Pack-2/Eevee-VMAX-V1-CBB2C01'),
  carta('EX', 66, 'Tyranitar', 'EX 066', 'Expedition-Base-Set/Tyranitar-EX66'), carta('OBF', 66, 'Tyranitar-ex', 'OBF 066', 'Obsidian-Flames/Tyranitar-ex-OBF066'),
  // espansione che Bindex ha e il catalogo non ancora
  carta('CSV10C@CHN', 195, 'Borsa di Hop', 'CSV10C 195', 'CSV10C/Hops-Bag-CSV10C195'),
];
for (let i = 1; i <= 20; i++) CARTE.push(carta('CSV9C@CHN', i, 'Riempitivo ' + i, 'CSV9C 195', 'CSV9C/Riempitivo-' + i));

const VALORI = { type: ['', 'fire', 'water'], stage: ['', 'basic', 'stage1'], cat: ['', 'none', 'ex'], rar: ['', 'circle', 'diamond', 'star', 'silver', 'gold1', 'gold2', 'gold3'] };

// L'indice nel formato AKN2 (ricerca/indice.bin.gz non compresso).
function indice(voci = VOCI) {
  const dict = { name: [''], set: [''], lang: [''], num: [''], den: [''], illus: [''], mark: [''] };
  const pos = (k, v) => { let i = dict[k].indexOf(v); if (i < 0) { dict[k].push(v); i = dict[k].length - 1; } return i; };
  const col = { name: [], sp: [], set: [], lang: [], num: [], den: [], kind: [], type: [], stage: [], cat: [], hp: [], rar: [], reg: [], fin: [], illus: [], idStart: [0], idVals: [], markStart: [0], markVals: [] };
  voci.forEach((v, i) => {
    for (const k of ['name', 'set', 'lang', 'num', 'den']) col[k].push(pos(k, v[k]));
    col.sp.push(v.sp); col.kind.push(v.kind || 1); col.illus.push(0);
    for (const k of ['type', 'stage', 'cat', 'hp', 'rar', 'reg', 'fin']) col[k].push(0);
    col.idVals.push(1000 + i); col.idStart.push(col.idVals.length); col.markStart.push(0);
  });
  const TIPO = { den: ['u8', Uint8Array], num: ['u16', Uint16Array] };
  const parti = [], cols = {};
  let off = 0;
  for (const [k, valori] of Object.entries(col)) {
    const [nome, Tipo] = TIPO[k] || ['u32', Uint32Array], a = Tipo.from(valori);
    cols[k] = [nome, off, valori.length];
    const b = Buffer.concat([Buffer.from(a.buffer), Buffer.alloc(-a.byteLength & 3)]);
    parti.push(b); off += b.length;
  }
  let testa = Buffer.from(JSON.stringify({ v: 2, generated: '2026-12-23T00:00:00Z', groups: voci.length, cards: voci.length, entries: voci.length, values: VALORI, dict, cols }));
  testa = Buffer.concat([testa, Buffer.alloc((4 - ((testa.length + 8) % 4)) % 4, 32)]);
  const lung = Buffer.alloc(4); lung.writeUInt32LE(testa.length);
  return { dati: Buffer.concat([Buffer.from('AKN2'), lung, testa, ...parti]), dict, col };
}

// Scrive il catalogo in "cartella" come lo trova il workflow: <cartella>/catalogo, specie.json, espansioni.json.
function scrivi(cartella) {
  const cat = path.join(cartella, 'catalogo');
  fs.mkdirSync(path.join(cat, 'dettagli'), { recursive: true });
  const { dati, dict, col } = indice();
  fs.writeFileSync(path.join(cat, 'akinator.bin.gz'), zlib.gzipSync(dati));
  const pezzi = {};
  VOCI.forEach((v, i) => {
    const righe = (v.bx && v.bx.length ? v.bx : [null]).map((bx, k) => ({
      entry_key: `prova:${i}:${k}`, name: v.name, set_code: v.set + (['JP', 'CHN'].includes(v.lang) ? '@' + v.lang : ''), language: v.lang, collector_number: v.num, denominator: v.den, verification: 'catalog',
      ...(bx ? { bx } : {}),
      ...(k === 0 && v.link ? { cardmarket_url: v.link } : {}),
      cards: k === 0 && v.foto ? { image_url: v.foto, image_source: 'atlas-official-ja', image_status: 'found' } : {},
    }));
    (pezzi[col.set[i]] = pezzi[col.set[i]] || {})[1000 + i] = righe;
  });
  for (const [n, p] of Object.entries(pezzi)) fs.writeFileSync(path.join(cat, 'dettagli', n + '.json'), JSON.stringify(p));
  fs.writeFileSync(path.join(cat, 'bindex-copia.json'), JSON.stringify({ contract: 'prova', set_espansioni: SET, set_carte: CARTE }));
  fs.writeFileSync(path.join(cat, 'simboli-catalogo.json'), '[]');
  fs.writeFileSync(path.join(cartella, 'specie.json'), JSON.stringify(SPECIE));
  fs.writeFileSync(path.join(cartella, 'espansioni.json'), JSON.stringify(ESPANSIONI));
  return { catalogo: cat, specie: path.join(cartella, 'specie.json'), espansioni: path.join(cartella, 'espansioni.json'), dict };
}

module.exports = { VOCI, SPECIE, ESPANSIONI, SET, CARTE, CM, scrivi, indice, espansione };

// Completamento nell'Inserimento (23/12/2026): scrivendo "pa" si vedono già PAF, PAR e PAL, "pica" propone Pikachu
// (ui/selettore-completa.ui.js, ui/selettore-carte.ui.js, utils/ricerca-indice.js). In Chromium, con i file veri, catalogo
// e DB finti:
//   1. come si legge: sigle a metà, nomi dei set, promo con e senza trattino (XY-P), SWSH = SWSHP;
//   2. cosa si trova: le prime carte dei set, i nomi scritti a orecchio, i doppioni del catalogo, quello che non si deve
//      scegliere da solo ("swsh" uscendo dal campo bloccava Infernape V SWSHP 252);
//   3. le proposte sotto la riga: compaiono senza chiedere niente al DB, si scelgono con un tocco o con →;
//   4. quante volte si chiama il DB;
//   5. dalla prima lettera (24/12/2026): tutti i nomi, il primo che si completa da solo nel campo, con lo stile vero;
//   6. le ristampe con lo stesso codice (PPS, WCD…): si vedono, e uscendo dal campo si sceglie a mano (prova-ristampe.js).
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const fs = require('fs');
const path = require('path');
const { RADICE } = require('./lib/pagine');
const { controlla, uguale, chiudi } = require('./lib/verifica');
const { indice: indiceAkn, espansione } = require('./lib/catalogo-finto');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

// ───────────────────────── Bindex: set e carte ─────────────────────────
const SET = [
  ['PAR', 'Paradosso Temporale', 266, '2023-11-03'], ['PAL', 'Evoluzioni a Paldea', 279, '2023-06-09'], ['PAF', 'Destino di Paldea', 245, '2024-01-26'], ['PRE', 'Evoluzioni Prismatiche', 180, '2025-01-17'],
  ['MEW', '151', 207, '2023-09-22'], ['OBF', 'Ossidiana Infuocata', 230, '2023-08-11'], ['OP', 'EX Tesori Misteriosi', 90, '2007-08-01'], ['JU', 'Jungle', 64, '1999-06-16'], ['RO', 'Team Rocket', 83, '2000-04-24'], ['CEC', 'Eclissi Cosmica', 271, '2019-11-01'],
  ['SWSHP', 'SPSC Promo', 307, '2019-11-15'], ['XY', 'XY', 146, '2014-02-05'], ['XYP', 'XY Promo', 211, '2013-10-12'], ['DET', 'Detective Pikachu', 18, '2019-04-05'], ['SUM', 'Sole e Luna', 163, '2017-02-03'], ['TK10A', 'Sole e Luna trainer Kit (Alolan Raichu)', 30, '2017-04-21'],
  ['P9', 'POP Serie 9', 17, '2009-03-01'], ['PPS8', 'Prize Pack 8', 100, '2025-09-01'], ['PPS7', 'Prize Pack 7', 100, '2025-05-01'], ['PFL', 'Fiamme Spettrali', 130, '2025-11-14'], ['DRI', 'Rivali Predestinati', 244, '2025-05-30'],
  ['XY-P@JP', 'XY Promos', 412, '2013-08-17'], ['SV2A@JP', 'Pokémon Card 151', 210, '2023-06-16'], ['SM4A@JP', 'Ultradimensional Beasts', 60, '2017-09-15'], ['MEEV@JP', 'Starter Set MEGA', 40, '2025-08-01'], ['30TH-P@CHN', '30th Celebration Promo', 37, null],
].map(([sigla, nome, carte_totali, data_uscita]) => ({ sigla, nome, carte_totali, carte_base: carte_totali, lingua: sigla.split('@')[1] || 'INT', data_uscita }));
const CARTE = [];
const carta = (sigla, numero, nome, codice = null) => CARTE.push({ sigla, numero, variante: 'normale', nome, codice, immagine: null, cardmarket_id: CARTE.length + 100, cardmarket_url: `https://www.cardmarket.com/it/Pokemon/Products/Singles/${sigla.split('@')[0]}/${nome.replace(/\W+/g, '-')}-${sigla.split('@')[0]}${numero}`, set_espansioni: SET.find(s => s.sigla === sigla) });
for (let i = 1; i <= 20; i++) { carta('PAR', i, 'Carta PAR ' + i); carta('PAL', i, 'Carta PAL ' + i); if (i !== 18) carta('PAF', i, 'Carta PAF ' + i); carta('PFL', i, 'Carta PFL ' + i); carta('MEW', i, 'Carta MEW ' + i); carta('SWSHP', i, 'Carta SWSHP ' + i); }
carta('PAF', 18, 'Pikachu'); carta('PAF', 54, 'Charizard-ex'); carta('PAR', 54, 'Veluza'); carta('PAL', 54, 'Cetoddle'); carta('PAL', 62, 'Pikachu'); carta('PRE', 54, 'Glaceon'); carta('OBF', 125, 'Charizard-ex'); carta('OBF', 54, 'Pawmot');
carta('JU', 41, 'Parasect'); carta('JU', 59, 'Paras'); carta('JU', 28, 'Nosepass'); carta('CEC', 22, 'Charizard & Braixen GX'); carta('CEC', 97, 'Mew'); carta('MEW', 151, 'Mew-ex'); carta('RO', 5, 'Dark Dragonite'); carta('DRI', 81, 'Mewtwo ex del Team Rocket');
carta('RO', 12, 'Moltres'); carta('SWSHP', 252, 'Infernape V'); carta('XY', 12, 'Chespin'); carta('SUM', 5, 'Parasect'); carta('TK10A', 5, 'Energia Lampo'); carta('P9', 15, 'Pikachu'); carta('TK10A', 15, 'Pikipek'); carta('PPS8', 3, 'Kyurem ex'); carta('PPS7', 3, 'Darmanitan di N');
carta('XY-P@JP', 13, 'Dedenne', 'XY-P 013'); carta('XY-P@JP', 152, 'Kyogre EX', 'XY-P 152'); carta('SV2A@JP', 5, 'Charmeleon', 'SV2A 005'); carta('SM4A@JP', 11, 'Mamoswine', 'SM4A 011'); carta('MEEV@JP', 11, 'Ultra Ball', 'MEEV 011'); carta('30TH-P@CHN', 28, 'Espeon ex', '30TH-P 028');

carta('PPS8', 40, 'Cetoddle', 'PAL 054'); carta('PPS7', 41, 'Cetoddle', 'PAL 054'); carta('JU', 60, 'N');

// ───────────────────────── catalogo: indice ─────────────────────────
const voce = (name, sp, set, lang, num, terna = null) => ({ name, sp, set, lang, num, den: '', terna });
const VOCI = [
  ...[['SV4.5', '18', 'PAF|18|normale'], ['SV02', '62', 'PAL|62|normale'], ['POP9', '15', 'P9|15|normale']].flatMap(([s, n, t]) => [voce('Pikachu', 25, s, 'INT', n, t), voce('Pikachu', 25, s, 'IT', n, t)]),
  voce('Pikipek', 731, 'TK10A', 'INT', '15', 'TK10A|15|normale'), voce('Pikipek', 731, 'TK10A', 'IT', '15', 'TK10A|15|normale'), voce('Picassaut', 731, 'TK10A', 'FR', '15', 'TK10A|15|normale'),
  voce('Charizard ex', 6, 'SV03', 'INT', '125', 'OBF|125|normale'), voce('Charizard-ex', 6, 'SV03', 'IT', '125', 'OBF|125|normale'), voce('Charizard-ex', 6, 'SV4.5', 'IT', '54', 'PAF|54|normale'),
  voce('Charizard e Braixen GX', 6, 'SM12', 'IT', '22', 'CEC|22|normale'), voce('Paras', 46, 'JU', 'IT', '59', 'JU|59|normale'), voce('Parasect', 47, 'JU', 'IT', '41', 'JU|41|normale'),
  voce('Mew', 151, 'SM12', 'IT', '97', 'CEC|97|normale'), voce('Mew-ex', 151, 'SV03.5', 'IT', '151', 'MEW|151|normale'), voce('Mewtwo ex del Team Rocket', 150, 'SV10', 'IT', '81', 'DRI|81|normale'),
  voce('Infernape V (SWSH252)', 392, 'SWSHP', 'INT', 'swsh252', 'SWSHP|252|normale'), voce('Dedenne', 702, 'XY-P', 'JP', '13', 'XY-P@JP|13|normale'), voce('デデンネ', 702, 'XYP', 'JP', '13', 'XY-P@JP|13|normale'), voce('Ultra Ball', 0, 'SV01', 'INT', '196'), voce('Reverse Valley', 0, 'BKT', 'INT', '145'),
  voce('Zygarde EX', 718, 'XYP', 'INT', '152'), voce('Zygarde EX', 718, 'XYP', 'INT', 'xy152'), voce('Zygarde EX', 718, 'XYP', 'IT', 'xy152'), voce('Machamp', 68, 'XYP', 'INT', 'xy13'),
  voce('N', 0, 'JU', 'IT', '60', 'JU|60|normale'), voce('Energia Lampo', 0, 'SV01', 'IT', '9'), voce('Energia Fuoco', 0, 'SV01', 'IT', '8'),
  ...Array.from({ length: 400 }, (_, i) => voce('Zaffiro ' + 'abcdefghijklmnopqrst'[i % 20] + 'abcdefghijklmnopqrst'[Math.floor(i / 20)], 0, 'SV01', 'IT', String(300 + i))),
  voce('フォレトスex', 205, 'SV2D', 'JP', '5'), voce('ユキカブリ', 459, 'SV2P', 'JP', '5'), voce('モンスターボール', 0, 'SV-P', 'JP', '10'), voce('Raichu', 26, 'SV4.5', 'IT', '19'),
];
const SPECIE = { pikachu: 25, raichu: 26, pikipek: 731, picassaut: 731, charizard: 6, paras: 46, parasect: 47, mew: 151, mewtwo: 150, infernape: 392, dedenne: 702, zygarde: 718, machamp: 68 };
const esp = (code, abbr, name, it, langs) => ({ ...espansione(code, abbr, abbr ? [abbr] : [], langs), name, it, year: '2023' });
const ESPANSIONI = [esp('SV04', 'PAR', 'Paradox Rift', 'Paradosso Temporale'), esp('SV02', 'PAL', 'Paldea Evolved', 'Evoluzioni a Paldea'), esp('SV4.5', 'PAF', 'Paldean Fates', 'Destino di Paldea'), esp('SV8.5', 'PRE', 'Prismatic Evolutions', 'Evoluzioni Prismatiche'),
  esp('SV03', 'OBF', 'Obsidian Flames', 'Ossidiana Infuocata'), esp('SV03.5', 'MEW', '151', '151'), esp('SM12', 'CEC', 'Cosmic Eclipse', 'Eclissi Cosmica'), esp('JU', 'JU', 'Jungle', 'Jungle'), esp('POP9', 'P9', 'POP Series 9', 'POP Serie 9'), esp('TK10A', 'TK10A', 'Sun & Moon Trainer Kit', 'Sole e Luna trainer Kit'),
  esp('SWSHP', 'SWSHP', 'SWSH Black Star Promos', 'SPSC Promo'), esp('XYP', 'XYP', 'XY Black Star Promos', 'XY Promo'), esp('XY-P', null, 'XY-P Promos', undefined, ['JP']), esp('SV2D', null, 'Clay Burst', undefined, ['JP']), esp('SV2P', null, 'Snow Hazard', undefined, ['JP']), esp('SV-P', null, 'SV-P Promos', undefined, ['JP']),
  esp('SV10', 'DRI', 'Destined Rivals', 'Rivali Predestinati')];
const AKN = indiceAkn(VOCI).dati.toString('base64');
const TERNE = Object.fromEntries(VOCI.map((v, i) => [i, v.terna]).filter(x => x[1]));

const STUB = `
  let _tipoInserimento = 'carta', _destinazioneInserimento = 'collezione', carteReali = [];
  window.__db = [];
  function escapeHtml(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
  function mostraAvviso() {}
  let __bozza = null;
  function prefEntryDraftClear() { __bozza = null; } function prefEntryDraftSet(x) { __bozza = x; } function prefEntryDraftGet() { return __bozza; }
  const SET = ${JSON.stringify(SET)}, CARTE = ${JSON.stringify(CARTE)};
  const __aspetta = () => new Promise(r => setTimeout(r, window.__lento || 5));
  async function setEspansioniLeggiTutte() { return SET; }
  async function catalogoCarteDiSet(sigla) { window.__db.push('set ' + sigla); await __aspetta(); return { data: CARTE.filter(c => c.sigla === sigla), error: null }; }
  async function catalogoCartePerCodice(sigle, codici) { window.__db.push('codici'); await __aspetta(); return { data: CARTE.filter(c => sigle.includes(c.sigla) && [].concat(codici).includes(c.codice)), error: null }; }
  async function catalogoCartePerNumeri(l) { window.__db.push('numeri'); await __aspetta(); return { data: CARTE.filter(c => l.some(x => x.sigla === c.sigla && x.numero === c.numero)), error: null }; }
  async function catalogoPrimeCarte(sigle, quante) { window.__db.push('prime ' + sigle.join(',')); await __aspetta(); return { data: CARTE.filter(c => sigle.includes(c.sigla) && c.numero <= quante), error: null }; }
  async function catalogoCerca(p) {
    window.__db.push('cerca ' + (p.nome || '') + '/' + (p.numero ?? '') + '/' + (p.sigle || []).join(',')); await __aspetta();
    const parole = String(p.nome || '').toLowerCase().split(/\\s+/).filter(Boolean);
    const righe = CARTE.filter(c => (!p.sigle || p.sigle.includes(c.sigla)) && (!p.lingue || p.lingue.includes(c.set_espansioni.lingua)) && (p.numero == null || (c.codice ? parseInt((/(\\d+)$/.exec(c.codice) || [])[1], 10) : c.numero) === p.numero) && parole.every(x => c.nome.toLowerCase().includes(x)));
    const data = _selRighePerPagine(righe); return { data: data.map(r => ({ ...r, trovate: data.length })), error: null };
  }
  async function ricercaFileCarica() { await new Promise(r => setTimeout(r, window.__indiceLento || 0)); const b = Uint8Array.from(atob('${AKN}'), c => c.charCodeAt(0)); return { versione: 'x', indice: b.buffer, terne: ${JSON.stringify(TERNE)}, specie: ${JSON.stringify(SPECIE)}, espansioni: ${JSON.stringify(ESPANSIONI)} }; }
  async function ricercaFileDettagli() { return {}; }
`;

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  const errori = [];
  const apri = async (prima = '', stile = '', viewport = { width: 1280, height: 900 }) => {
    const pg = await browser.newPage({ viewport });
    pg.on('pageerror', (e) => errori.push(String(e.message || e).slice(0, 200)));
    await pg.setContent(`<!doctype html><html><body><div id="inserimento"><select id="selectLocationComune"></select><select id="selectLocation2Comune"></select><table><tbody id="entryTableBody"></tbody></table><span id="autosaveLabel"></span><span id="insSelRiepilogo"></span></div></body></html>`);
    if (stile) { await pg.addStyleTag({ content: stile }); await pg.evaluate(() => { document.body.style.cssText = 'margin: 0; container-type: inline-size;'; }); }
    await pg.addScriptTag({ content: STUB + prima });
    for (const f of ['utils/collezioni-classiche.js', 'utils/ricerca-indice.js', 'ui/entry.ui.js', 'ui/selettore-carte.ui.js', 'ui/selettore-fila.ui.js', 'ui/selettore-completa.ui.js']) {
      await pg.addScriptTag({ content: fs.readFileSync(path.join(RADICE, f), 'utf8') + '\n//# sourceURL=' + f });
    }
    await pg.evaluate(() => { window.insAggiornaPagina = async () => {}; _insLocationNomi = []; _insContenitoriNomi = []; initEntryTable(); });
    return pg;
  };
  const pg = await apri();
  await pg.evaluate(async () => { _selRicPrepara(); while (_selRicStato !== 'pronto') await new Promise(r => setTimeout(r, 20)); window.__indice = await _selCaricaSigle(); });

  // 1. come si legge
  const letto = (t, l = 'IT') => pg.evaluate(([t, l]) => { const q = _selLeggiTesto(t, window.__indice, l); return [q.nome, q.numero, q.codici.join(','), q.preciso]; }, [t, l]);
  uguale('"pa 54", "pa54": i set che cominciano così, dal più recente; non si sceglie da solo', [await letto('pa 54'), await letto('pa54')], [[null, 54, 'PAF,PAR,PAL', false], [null, 54, 'PAF,PAR,PAL', false]]);
  uguale('"par 54": la sigla intera, come prima', await letto('par 54'), [null, 54, 'PAR', true]);
  uguale('il nome del set al posto della sigla, in italiano o in inglese', [await letto('paradosso temporale 54'), await letto('paradox rift 54'), await letto('evoluzioni prism 54')], [[null, 54, 'PAR', true], [null, 54, 'PAR', true], [null, 54, 'PRE', true]]);
  uguale('dopo il nome della carta valgono solo i set in cui c\'è', [await letto('charizard ob'), await letto('charizard ossid'), await letto('charizard pa'), await letto('pikachu pa')], [['charizard', null, 'OBF', false], ['charizard', null, 'OBF', false], ['charizard', null, 'PAF', false], ['pikachu', null, 'PAF,PAL', false]]);
  uguale('"charizard bra": è Charizard e Braixen, non un set', await letto('charizard bra'), ['charizard bra', null, '', false]);
  uguale('"paf charizard": il set scritto per primo', await letto('paf charizard'), ['charizard', null, 'PAF', false]);
  uguale('"pikachu reverse 18": non è il set Detective Pikachu', await letto('pikachu reverse 18'), ['pikachu', 18, '', false]);
  uguale('XY-P con e senza trattino, su una riga giapponese', [await letto('xy-p 13', 'JP'), await letto('xyp 13', 'JP'), await letto('xy p 13', 'JP'), await letto('XYP13', 'JP')], Array(4).fill([null, 13, 'XY-P', true]));
  uguale('…su una riga italiana XYP sono le promo internazionali, XY-P le giapponesi', [await letto('xyp 13'), await letto('xy-p 13')], [[null, 13, 'XYP', true], [null, 13, 'XY-P', true]]);
  uguale('altre promo asiatiche senza trattino: "30thp 28", "svp 10" (la SV-P ce l\'ha solo il catalogo)', [await letto('30thp 28', 'CHN'), await letto('svp 10', 'JP')], [[null, 28, '30TH-P', true], [null, 10, 'SV-P', true]]);
  uguale('SWSH e SWSHP sono la stessa cosa', [await letto('swsh 252'), await letto('swshp 252'), await letto('swsh252')], Array(3).fill([null, 252, 'SWSHP', true]));
  uguale('"xy 152": XY arriva alla 146, è la promo; "xy 12" no', [(await letto('xy 152'))[2], (await letto('xy 12'))[2]], ['XYP', 'XY']);
  uguale('"sv2" su una riga giapponese: l\'inizio di SV2A, SV2D e SV2P, non la n. 2', await pg.evaluate(() => _selLeggiTesto('sv2', window.__indice, 'JP').anteprima), { codici: ['SV2A', 'SV2D', 'SV2P'], esatta: false });

  // 2. cosa si trova
  const cerca = (t, l = 'IT') => pg.evaluate(async ([t, l]) => { window.__db = []; const q = _selLeggiTesto(t, window.__indice, l), e = await _selEsegui(q, l, window.__indice, { conIndice: true }); e.q = q; const u = _selUnicaPrecisa(e);
    return { carte: e.carte.map(c => `${c.nome} ${c.siglaVista} ${c.numero || c.numeroTesto}`), sola: u ? `${u.nome} ${u.siglaVista} ${u.numero}` : null, db: window.__db }; }, [t, l]);
  let r = await cerca('pa');
  uguale('"pa": le prime tre carte di ogni set, con una lettura sola', [r.carte, r.db], [['PAF', 'PAR', 'PAL'].flatMap(s => [1, 2, 3].map(n => `Carta ${s} ${n} ${s} ${n}`)), ['prime PAF,PAR,PAL']]);
  r = await cerca('par');
  uguale('"par": dodici carte del set, poi quelle che si chiamano così', [r.carte.slice(0, 12), r.carte.slice(12).sort()], [Array.from({ length: 12 }, (_, i) => `Carta PAR ${i + 1} PAR ${i + 1}`), ['Paras JU 59', 'Parasect JU 41']]);
  r = await cerca('pa 54');
  uguale('"pa 54": la n. 54 di ognuno, da scegliere', [r.carte, r.sola], [['Charizard-ex PAF 54', 'Veluza PAR 54', 'Cetoddle PAL 54'], null]);
  r = await cerca('pica');
  uguale('"pica": può essere solo Pikachu, si cerca già lui (non Pikipek, che in francese è Picassaut)', [r.carte.sort(), r.db[0]], [['Pikachu P9 15', 'Pikachu PAF 18', 'Pikachu PAL 62'], 'cerca pikachu//']);
  r = await cerca('pica 15');
  controlla('…e "pica 15" si sceglie a mano: può essere uno o l\'altro', r.sola === null && r.carte.length === 2, r);
  uguale('"pikachu 15": quella giusta da sola, come prima', (await cerca('pikachu 15')).sola, 'Pikachu P9 15');
  r = await cerca('xy152');
  uguale('la stessa promo registrata tre volte nel catalogo si vede una volta', r.carte.filter(x => /Zygarde/.test(x)).length, 1);
  r = await cerca('xyp 13');
  uguale('riga italiana, "xyp 13": prima la promo internazionale, poi la giapponese', r.carte, ['Machamp XYP XY13', 'Dedenne XY-P 13']);
  uguale('riga giapponese, "xyp 13": quella giusta da sola', (await cerca('xyp 13', 'JP')).sola, 'Dedenne XY-P 13');
  r = await cerca('team rocket 5');
  uguale('"team rocket 5": nessuna carta col nome ha il 5, è il set; si sceglie a mano', [r.carte, r.sola], [['Dark Dragonite RO 5'], null]);
  uguale('…ma se il DB ha la carta vale il nome: "ultra 11" è Ultra Ball, non Ultradimensional Beasts', (await cerca('ultra 11', 'JP')).carte, ['Ultra Ball MEEV 11']);
  uguale('"sole e luna 5": prima il set Sole e Luna, poi il suo Trainer Kit', (await cerca('sole e luna 5')).carte, ['Parasect SUM 5', 'Energia Lampo TK10A 5']);
  uguale('"mew": le carte di Mew, non le prime del set 151', (await cerca('mew')).carte[0], 'Mew CEC 97');
  uguale('"charizard o": con una lettera non si sa di che set, restano i Charizard', (await letto('charizard o'))[0], 'charizard');
  r = await cerca('ltr 12');
  uguale('"ltr 12": per il DB è anche in mezzo a "Moltres", ma non si sceglie da sola', [r.carte, r.sola], [['Moltres RO 12'], null]);
  uguale('…"moltr 12" sì', (await cerca('moltr 12')).sola, 'Moltres RO 12');
  uguale('"xyp": Bindex ha il set ma non le sue carte, le prime le dà il catalogo', (await cerca('xyp')).carte, ['Machamp XYP XY13', 'Zygarde EX XYP XY152']);
  r = await cerca('pps8');
  uguale('"pps8": le carte di quella serie, non di tutte', [r.carte, r.db], [['Kyurem ex PPS8 3'], ['prime PPS8']]);

  // 3. le proposte sotto la riga
  const campo = (i = 0) => pg.locator('#entryTableBody tr:not(.ins-sugg-riga)').nth(i).locator('.ins-td-nome input');
  const proposte = () => pg.evaluate(() => [...document.querySelectorAll('.ins-sugg-riga .sel-prop')].map(b => [...b.childNodes].filter(x => x.nodeName !== 'KBD').map(x => x.textContent).join(' ')));
  const nuovo = async (l) => { await pg.evaluate(l => { clearEntryDraft(); _selUltime.clear(); _selPrime.clear(); window.__db = []; if (l) { const s = document.querySelector('#entryTableBody td:nth-child(2) select'); s.value = l; } }, l); await campo().click(); };
  const fermo = async () => { await pg.waitForTimeout(420); };
  await pg.evaluate(() => { window.__lento = 60; });
  await nuovo(); await campo().pressSequentially('pa');
  uguale('scrivendo "pa" le proposte compaiono subito, senza chiedere niente al DB', [await proposte(), await pg.evaluate(() => window.__db)], [['PAF Destino di Paldea', 'PAR Paradosso Temporale', 'PAL Evoluzioni a Paldea', 'Paras', 'Parasect'], []]);
  await pg.evaluate(() => { document.querySelector('.ins-sugg-riga').__stessa = true; }); await fermo();
  uguale('…poi le carte, nello stesso pannello', await pg.evaluate(() => [document.querySelector('.ins-sugg-riga').__stessa, document.querySelectorAll('.sel-carta').length, /3 set cominciano con “pa”/.test(document.querySelector('.ins-sugg-testa').textContent)]), [true, 9, true]);
  await campo().press('r'); await fermo();
  uguale('aggiungendo la "r": di che set si tratta e cosa manca, sempre lo stesso pannello', await pg.evaluate(() => [document.querySelector('.ins-sugg-riga').__stessa, document.querySelector('.ins-sugg-testa > span').textContent]), [true, 'PAR · Paradosso Temporale · aggiungi il numero (par 54) o più carte di fila (par 1-20)']);
  await nuovo(); await campo().pressSequentially('pica'); await pg.locator('.sel-prop').first().click();
  uguale('"pica" → un tocco su Pikachu: nome scritto, cursore in fondo, bozza salvata', await pg.evaluate(() => { const i = document.activeElement; return [i.value, i.selectionStart, i === document.querySelector('.ins-td-nome input'), JSON.parse(prefEntryDraftGet())[0].name]; }), ['Pikachu ', 8, true, 'Pikachu ']);
  await fermo(); uguale('…e si vedono i Pikachu', await pg.evaluate(() => [...new Set([...document.querySelectorAll('.sel-testo b')].map(b => b.textContent))]), ['Pikachu']);
  uguale('dopo il nome intero, i set in cui c\'è', await proposte(), ['PAF Destino di Paldea', 'PAL Evoluzioni a Paldea', 'P9 POP Serie 9']);
  await campo().press('p'); await campo().press('a'); await campo().press('ArrowRight');
  uguale('"Pikachu pa" e →: la prima proposta senza toccare il mouse', await campo().inputValue(), 'Pikachu PAF ');
  await nuovo(); await campo().pressSequentially('pica'); await campo().press('ArrowLeft'); await campo().press('ArrowRight');
  uguale('→ in mezzo al testo sposta il cursore e basta', await campo().inputValue(), 'pica');
  await nuovo(); await campo().pressSequentially('mew'); await fermo();
  uguale('"mew": il Pokémon, col set MEW tra le proposte', [(await proposte())[0], await pg.evaluate(() => document.querySelector('.sel-testo b').textContent)], ['MEW 151', 'Mew']);
  await pg.locator('.sel-prop').first().click(); await fermo();
  uguale('…scelto il set, le sue carte', await pg.evaluate(() => [document.querySelector('.ins-td-nome input').value, document.querySelectorAll('.sel-carta').length, document.querySelector('.sel-testo b').textContent]), ['MEW ', 12, 'Carta MEW 1']);
  await campo().pressSequentially('151'); await fermo();
  uguale('col numero: la carta, niente proposte', [await proposte(), await pg.evaluate(() => document.querySelector('.sel-testo b').textContent)], [[], 'Mew-ex']);
  await nuovo(); await campo().pressSequentially('pps8'); await fermo();
  uguale('"pps8": di che serie si tratta e cosa manca', await pg.evaluate(() => document.querySelector('.ins-sugg-testa > span').textContent), 'PPS8 · Prize Pack 8 · aggiungi il numero (pps8 54) o più carte di fila (pps8 1-20)');
  await nuovo(); await campo().pressSequentially('paradosso t');
  uguale('il nome del set, anche a metà', await proposte(), ['PAR Paradosso Temporale']);
  await nuovo(); await campo().pressSequentially('pikahcu'); uguale('un errore di battitura', await proposte(), ['Pikachu']);
  await nuovo('JP'); await campo().pressSequentially('sv2'); uguale('riga giapponese: anche i set che ha solo il catalogo', await proposte(), ['SV2A Pokémon Card 151', 'SV2D Clay Burst', 'SV2P Snow Hazard']);
  await nuovo(); await campo().pressSequentially('swsh'); await fermo(); await pg.evaluate(() => document.activeElement.blur()); await pg.waitForTimeout(500);
  uguale('"swsh" e basta, uscendo dal campo: non si sceglie nessuna carta da sola', await pg.evaluate(() => [document.querySelectorAll('.ins-blocco').length, document.querySelector('.ins-td-nome input').value]), [0, 'swsh']);
  await nuovo(); await campo().pressSequentially('par 54'); await fermo(); await pg.evaluate(() => document.activeElement.blur()); await pg.waitForTimeout(500);
  uguale('…"par 54" sì, come prima', await pg.evaluate(() => document.querySelector('.ins-blocco-nome b')?.textContent), 'Veluza');

  // carte di fila con la sigla a metà
  await nuovo(); await campo().pressSequentially('pa 1-3'); await fermo();
  uguale('"pa 1-3": chiede di quale set', [await proposte(), await pg.evaluate(() => document.querySelector('.ins-sugg-testa > span').textContent)], [['PAF Destino di Paldea', 'PAR Paradosso Temporale', 'PAL Evoluzioni a Paldea'], 'Di quale set? PAF, PAR, PAL: scegli qui sopra e compilo le righe.']);
  await pg.locator('.sel-prop').nth(1).click(); await pg.waitForSelector('.sel-fila .sel-carta');
  uguale('…scelto PAR, le carte di fila', [await campo().inputValue(), await pg.evaluate(() => [...document.querySelectorAll('.sel-fila .sel-testo b')].map(b => b.textContent))], ['PAR 1-3', ['Carta PAR 1', 'Carta PAR 2', 'Carta PAR 3']]);
  await nuovo(); await campo().pressSequentially('pa1-pa3'); await pg.locator('.sel-prop').nth(1).click(); await pg.waitForSelector('.sel-fila .sel-carta');
  uguale('…anche con i numeri attaccati', await campo().inputValue(), 'PAR1-PAR3');
  await nuovo(); await campo().pressSequentially('pf 1-3'); await pg.waitForSelector('.sel-fila .sel-carta');
  uguale('"pf 1-3": un set solo comincia così, si va avanti', await pg.evaluate(() => [...document.querySelectorAll('.sel-fila .sel-testo b')].map(b => b.textContent)), ['Carta PFL 1', 'Carta PFL 2', 'Carta PFL 3']);

  // 4. chiamate al DB
  await nuovo(); for (const c of 'pikachu') { await campo().press(c); await fermo(); }
  uguale('"pikachu" lettera per lettera, con calma: una ricerca sola nel catalogo, quando può essere solo lui', await pg.evaluate(() => window.__db), ['numeri', 'numeri', 'cerca pikachu//']);
  await pg.evaluate(() => { window.__db = []; }); for (let i = 0; i < 3; i++) { await campo().press('Backspace'); await fermo(); } for (const c of 'chu') { await campo().press(c); await fermo(); }
  uguale('cancellando e riscrivendo non si richiede niente', await pg.evaluate(() => window.__db), []);
  await pg.close();

  // l'indice del catalogo arriva dopo che hai cominciato a scrivere
  const lenta = await apri('window.__indiceLento = 900;'), c2 = lenta.locator('.ins-td-nome input').first();
  await c2.click(); await c2.pressSequentially('pica'); await lenta.waitForTimeout(450);
  const primaDelFile = await lenta.evaluate(() => [_selRicStato, document.querySelectorAll('.sel-carta').length]);
  await lenta.waitForFunction(() => document.querySelectorAll('.sel-carta').length > 0, null, { timeout: 4000 }).catch(() => {});
  uguale('quando l\'indice arriva la riga si aggiorna da sola: proposte e carte', [primaDelFile, await lenta.evaluate(() => [document.querySelector('.sel-prop')?.firstChild.textContent, document.querySelector('.sel-testo b')?.textContent])], [['carico', 0], ['Pikachu', 'Pikachu']]);
  await lenta.close();

  // 5. dalla prima lettera, con lo stile vero della pagina, su PC e su telefono
  const stile = fs.readFileSync(path.join(RADICE, 'index.css'), 'utf8');
  for (const [dove, viewport] of [['PC', { width: 1280, height: 900 }], ['telefono', { width: 390, height: 844 }]]) {
    const p = await apri('window.__indiceLento = 300;', stile, viewport), c = (i = 0) => p.locator('#entryTableBody tr:not(.ins-sugg-riga)').nth(i).locator('.ins-td-nome input');
    const calma = () => p.waitForTimeout(420), daCapo = async (t) => { await p.evaluate(() => { clearEntryDraft(); _selUltime.clear(); window.__db = []; }); await c().click(); await c().pressSequentially(t); };
    const stato = () => p.evaluate(() => { const b = document.querySelector('.sel-completa'), g = document.querySelector('.ins-fantasma'), i = document.querySelector('.ins-td-nome input');
      return { scritto: i.value, resto: g ? g.lastChild.textContent : '', testa: document.querySelector('.ins-sugg-testa > span')?.textContent || '', disegnate: b ? b.children.length : 0, carte: document.querySelectorAll('.sel-carta').length, db: window.__db }; });
    await c().click(); await c().pressSequentially('z');
    const prima = await stato(); await p.waitForFunction(() => document.querySelectorAll('.sel-prop').length > 0, null, { timeout: 4000 }).catch(() => {});
    let x = await stato();
    uguale(`${dove}: "z", col catalogo che arriva dopo: tutti i nomi con la Z, nessuna chiamata al DB`, [prima.disegnate, x.testa, x.carte, x.db], [0, '1 Pokémon e 400 altre carte con la “Z” · continua a scrivere o scegli dall\'elenco', 0, []]);
    controlla('…se ne disegnano un po\' per volta', x.disegnate >= 60 && x.disegnate < 401, x.disegnate);
    for (let i = 0; i < 12; i++) { await p.evaluate(() => { const b = document.querySelector('.sel-completa'); b.scrollTop = b.scrollHeight; b.scrollLeft = b.scrollWidth; }); await p.waitForTimeout(50); }
    uguale('…e scorrendo ci sono tutti', (await stato()).disegnate, 401);
    await daCapo('pik'); x = await stato();
    uguale('"pik": nel campo si legge Pikachu, ma il testo resta quello che hai scritto', [x.scritto, x.resto, await p.evaluate(() => [...document.querySelectorAll('.sel-prop')].slice(0, 2).map(b => b.firstChild.textContent))], ['pik', 'achu', ['Pikachu', 'Pikipek']]);
    controlla('…attaccato a quello che hai scritto, sopra al campo', await p.evaluate(() => { const g = document.querySelector('.ins-fantasma'), i = g.previousElementSibling, a = g.getBoundingClientRect(), b = i.getBoundingClientRect(), s = getComputedStyle(i), t = document.createElement('canvas').getContext('2d'); t.font = s.font;
      const inizio = b.left + parseFloat(s.paddingLeft) + parseFloat(s.borderLeftWidth), fine = g.firstChild.getBoundingClientRect(); return Math.abs(a.left - b.left) < 1.5 && Math.abs(a.top - b.top) < 1.5 && Math.abs(a.height - b.height) < 1.5 && Math.abs(fine.left - inizio) < 1.5 && Math.abs(fine.width - t.measureText('pik').width) < 1.5 && getComputedStyle(g).pointerEvents === 'none'; }));
    await c().press('Enter'); x = await stato();
    uguale('…Invio finisce la parola e resta nel campo', [x.scritto, x.resto, await p.evaluate(() => document.activeElement === document.querySelector('.ins-td-nome input'))], ['Pikachu ', '', true]);
    await calma(); await c().press('Enter'); uguale('…il secondo Invio va alla riga sotto', await p.evaluate(() => _selRigheDati().indexOf(document.activeElement.closest('tr'))), 1);
    await daCapo('pik'); await c().press('ArrowRight'); uguale('…la freccia → lo scrive', (await stato()).scritto, 'Pikachu ');
    await daCapo('energia'); x = await stato(); await c().press('Enter');
    uguale('"energia" è una parola finita: si vede " Lampo" ma Invio va alla riga sotto', [x.resto, (await stato()).scritto, await p.evaluate(() => _selRigheDati().indexOf(document.activeElement.closest('tr')))], [' Lampo', 'energia', 1]);
    const resti = []; for (const t of ['pa', 'pikachu', 'pikachu 1', 'zard', 'par 54']) { await daCapo(t); resti.push((await stato()).resto); }
    uguale('niente nel campo se la prima proposta è un set, se il nome è intero, se c\'è un numero o se non comincia così', resti, ['', '', '', '', '']);
    await daCapo('pik'); await p.evaluate(() => document.activeElement.blur()); await p.waitForTimeout(50); uguale('…né quando esci dal campo', (await stato()).resto, '');
    await daCapo('pi'); await calma(); await c().press('Backspace'); await calma(); x = await stato();
    uguale('tornando a una lettera restano i nomi e non le carte', [x.scritto, x.carte, /con la “P”/.test(x.testa)], ['p', 0, true]);
    await c().press('Backspace'); await calma(); uguale('…e a campo vuoto si chiude', await p.evaluate(() => document.querySelectorAll('.ins-sugg-riga, .ins-fantasma').length), 0);
    await daCapo('p'); await c().press('Backspace'); await c().press('5'); uguale('nessun nome comincia con "5": il pannello si chiude subito', await p.evaluate(() => document.querySelectorAll('.ins-sugg-riga').length), 0);
    await daCapo('p'); uguale('se cambiano solo i nomi in fondo all\'elenco si ridisegna: il tocco sceglie quello che c\'è scritto', await p.evaluate(() => { const vera = _selCompletaProposte, tr = _selRigheDati()[0], box = () => document.querySelector('.sel-completa');
      const elenco = f => () => Array.from({ length: 130 }, (_, i) => ({ nome: (i < 70 ? 'A' : f) + i, testo: '', vero: true })), fondo = () => { while (box().children.length < 130) { box().scrollTop = box().scrollHeight; selCompletaAltre(box()); } return box().lastChild.textContent; };
      window._selCompletaProposte = elenco('B'); selCompletaAggiorna(tr); const a = fondo(); window._selCompletaProposte = elenco('C'); selCompletaAggiorna(tr); const b = fondo(); window._selCompletaProposte = vera; return [a, b]; }), ['B129', 'C129']);
    await daCapo('n'); await calma(); x = await stato(); await c().press(' '); await calma();
    uguale('"n" è l\'inizio di altri nomi, "n " la carta N', [x.carte, await p.evaluate(() => [...document.querySelectorAll('.sel-testo b')].map(b => b.textContent))], [0, ['N']]);

    // 6. ristampe
    await daCapo('pal 54'); await calma();
    uguale(`${dove}: "pal 54": la carta e le sue ristampe, col segno per riconoscerle`, await p.evaluate(() => [...document.querySelectorAll('.sel-carta')].map(b => [b.querySelector('.sel-cod').textContent, b.querySelector('.sel-segno')?.textContent || ''])), [['PAL · 054/279', ''], ['PPS8 · PAL 054', 'timbro Play! Pokémon'], ['PPS7 · PAL 054', 'timbro Play! Pokémon']]);
    uguale('…su PC con un titolo, su telefono in fila accanto alla prima', await p.evaluate(() => { const [a, b] = [...document.querySelectorAll('.sel-carta')].map(x => x.getBoundingClientRect()); return [document.querySelector('.sel-ristampe').offsetHeight > 0, b.top > a.top]; }), dove === 'PC' ? [true, true] : [false, false]);
    await p.evaluate(() => document.activeElement.blur()); await p.waitForTimeout(500);
    uguale('…uscendo dal campo non si sceglie da sola', await p.evaluate(() => [document.querySelectorAll('.ins-blocco').length, document.querySelector('.ins-td-nome input').value]), [0, 'pal 54']);
    await p.evaluate(() => selChiudiSuggerimenti()); uguale('…la riga dice quante sono', await p.evaluate(() => document.querySelector('.ins-scelta').textContent.trim()), '3 carte possibili · scegli');
    await p.evaluate(() => { window.__lento = 250; }); await daCapo('pal 54'); await c().press('Enter'); await p.waitForSelector('.ins-blocco', { timeout: 4000 }).catch(() => {}); await p.evaluate(() => { window.__lento = 5; });
    uguale('…Invio prende la prima, anche se arriva prima delle carte, e avvisa delle altre', await p.evaluate(() => [document.querySelector('.ins-blocco-cod span')?.textContent.split(' ')[0], document.querySelector('.ins-blocco-nota')?.textContent]), ['PAL', 'hai scritto “pal 54” · lo stesso codice c\'è anche in PPS8 e PPS7: se ha un timbro o una firma non è questa']);
    await p.locator('.ins-blocco-cambia').first().click(); await calma(); await p.locator('.sel-carta').nth(1).click();
    uguale('…"Non è questa" e si sceglie la Prize Pack', await p.evaluate(() => { const b = JSON.parse(document.querySelector('#entryTableBody tr').dataset.blocco); return [b.sigla, b.numero, b.daSolo, /PPS8/.test(b.link)]; }), ['PPS8', 40, false, true]);
    await p.close();
  }
  controlla('nessun errore nella pagina', errori.length === 0, errori);
  await browser.close();
  chiudi();
})().catch(e => { console.error(e); process.exit(1); });

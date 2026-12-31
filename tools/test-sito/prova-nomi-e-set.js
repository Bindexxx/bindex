// Le proposte dell'Inserimento su tutti i nomi e su tutti i set (24/12/2026): "p" → tutti i Pokémon con la P, "pica" →
// Pikachu e "pa" → PAR devono valere per ogni Pokémon e per ogni set di Bindex, non solo per gli esempi. Senza browser: le funzioni vere del sito con un
// indice finto fatto dagli elenchi veri:
//   elenchi/pokemon.txt   numero|carte in italiano e in inglese|nome
//   elenchi/set.txt       sigla|carte|uscita|nome in Bindex|nomi inglesi…
// Se esce un set nuovo non serve aggiungerlo qui: gli elenchi sono quelli del 24/12/2026, con le espansioni della sql/198, e
// bastano a provare le regole.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { RADICE } = require('./lib/pagine');
const { controlla, uguale, chiudi } = require('./lib/verifica');
const { indice: indiceAkn } = require('./lib/catalogo-finto');

const elenco = f => fs.readFileSync(path.join(__dirname, 'elenchi', f), 'utf8').trim().split('\n').map(r => r.split('|'));
const POKEMON = elenco('pokemon.txt').map(([id, carte, nome]) => ({ id: Number(id), carte: Number(carte), nome }));
const SET = elenco('set.txt').map(([sigla, carte, uscita, nome, ...inglesi]) => ({ sigla, codice: sigla.split('@')[0], lingua: sigla.split('@')[1] || 'INT', carte: Number(carte) || null, uscita, nome, inglesi }));

// una voce ogni dieci carte: basta per sapere quali Pokémon ne hanno di più
const VOCI = POKEMON.flatMap(p => Array.from({ length: Math.ceil(p.carte / 10) }, () => ({ name: p.nome, sp: p.id, set: 'JU', lang: 'IT', num: '1', den: '' })));
VOCI.push({ name: 'Giardino Fatato', sp: 0, set: 'JU', lang: 'IT', num: '2', den: '' }, { name: 'Poké Ball', sp: 0, set: 'JU', lang: 'IT', num: '3', den: '' }, { name: 'Glurak', sp: 6, set: 'JU', lang: 'DE', num: '1', den: '' },
  { name: 'Snivy', sp: 495, set: 'FUT20', lang: 'INT', num: '5', den: '5' }, { name: 'リザードンex', sp: 6, set: 'M2A', lang: 'JP', num: '7', den: '' });
// carte che non sono Pokémon, e i nomi più strani: anche queste ci devono essere tutte dalla prima lettera
const ALTRE = ['Ricerca Accademica', 'Ricerca di Energia', 'Ordini del Capo', 'N', 'Affare di Lt. Surge', 'Pokégear 3.0', 'Pozione', 'PP-su di N', 'Energia Doppia Incolore', 'Pikachu & Zekrom GX', 'Pikachu V', 'Charizard VMAX', 'Imakuni?', 'Città Perduta', 'Zona Safari'];
ALTRE.forEach(name => VOCI.push({ name, sp: 0, set: 'JU', lang: 'IT', num: '4', den: '' }));
const piano = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC');
const SPECIE = { glurak: 6 };
POKEMON.forEach(p => [piano(p.nome), piano(p.nome).replace(/-/g, ' ')].forEach(k => { SPECIE[k] = p.id; }));
const ESPANSIONI = SET.filter(s => s.lingua === 'INT').map(s => ({ code: s.codice, abbr: s.codice, codes: [s.codice], it: s.inglesi.length > 1 ? s.inglesi[0] : s.nome, name: s.inglesi[s.inglesi.length - 1] || s.nome, langs: ['INT', 'IT'], year: s.uscita.slice(0, 4) }))
  .concat({ code: 'FUT20', abbr: null, codes: ['FUT20'], name: 'Pokémon Futsal 2020', langs: ['INT', 'IT'], year: '2020' }, { code: 'M2A', abbr: null, codes: ['M2A'], name: 'Mega Dream ex', langs: ['JP'], year: '2025' });

const sandbox = {
  console: { error() {}, log() {}, warn() {} }, document: { addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, getElementById: () => null, activeElement: null },
  setTimeout, clearTimeout, TextDecoder, Map, Set, Promise, Date, JSON, Infinity, escapeHtml: s => String(s == null ? '' : s),
  ricercaFileCarica: async () => { const b = indiceAkn(VOCI).dati; return { versione: 'x', indice: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), terne: {}, specie: SPECIE, espansioni: ESPANSIONI }; },
  setEspansioniLeggiTutte: async () => SET.map(s => ({ sigla: s.sigla, nome: s.nome, lingua: s.lingua, carte_totali: s.carte, carte_base: s.sigla === 'MEW' ? 165 : null, data_uscita: s.uscita || null })),
};
vm.createContext(sandbox);
for (const f of ['utils/collezioni-classiche.js', 'utils/ricerca-indice.js', 'ui/selettore-carte.ui.js', 'ui/selettore-fila.ui.js', 'ui/selettore-completa.ui.js']) vm.runInContext(fs.readFileSync(path.join(RADICE, f), 'utf8'), sandbox, { filename: f });
vm.runInContext('this._p = { _selRicPrepara, _selCaricaSigle, _selCompletaProposte, _selLeggiTesto, _selRestoDelNome, _riChiaveNome, ricercaIndiceCerca, ric: () => _selRic, stato: () => _selRicStato };', sandbox);
const P = sandbox._p;

// Come si scrivono a orecchio, con gli scambi di lettere più comuni.
const ORECCHIO = [
  ['k → c', s => s.replace(/ck|k/g, 'c')], ['c → k', s => s.replace(/c(?![hiey])/g, 'k')], ['ch → ci', s => s.replace(/ch(?=[aou])/g, 'ci').replace(/ch/g, 'c')], ['y → i', s => s.replace(/y/g, 'i')], ['j → g', s => s.replace(/j(?=[aou])/g, 'gi').replace(/j/g, 'g')],
  ['doppie', s => s.replace(/(.)\1/g, '$1')], ['ph → f', s => s.replace(/ph/g, 'f')], ['sh → sci', s => s.replace(/sh(?=[aou])/g, 'sci').replace(/sh/g, 'sc')], ['w → v', s => s.replace(/w/g, 'v')], ['w → u', s => s.replace(/w/g, 'u')],
  ['ee → i', s => s.replace(/ee/g, 'i')], ['ea → i', s => s.replace(/ea/g, 'i')], ['oo → u', s => s.replace(/oo/g, 'u')], ['ow → au', s => s.replace(/ow/g, 'au')], ['x → cs', s => s.replace(/x/g, 'cs')], ['qu → cu', s => s.replace(/qu/g, 'cu')],
  ['senza h', s => s.replace(/h/g, '')], ['z → s', s => s.replace(/z/g, 's')], ['le → ol', s => s.replace(/le$/, 'ol')], ['ge → ghe', s => s.replace(/g(?=[ei])/g, 'gh')],
];
const ERRORI = [['una lettera in meno', s => s.slice(0, 3) + s.slice(4)], ['due lettere scambiate', s => s.slice(0, 3) + s[4] + s[3] + s.slice(5)], ['una lettera doppia', s => s.slice(0, 4) + s[3] + s.slice(4)]];

(async () => {
  P._selRicPrepara();
  while (P.stato() !== 'pronto') await new Promise(r => setTimeout(r, 10));
  const sigle = await P._selCaricaSigle(), RIGA = { INT: 'IT' };
  const proposte = (t, l = 'IT') => P._selCompletaProposte(t, l, sigle, { conCarte: false });
  const tutti = (t, l) => proposte(t, l).filter(x => !x.sigla).map(x => x.nome), nomi = (t, l) => proposte(t, l).slice(0, 8).filter(x => !x.sigla).map(x => x.nome);      // nomi = quelli che si vedono senza scorrere

  // 0. ogni carta, dalla prima lettera all'ultima
  const elenchi = new Map(), inizia = k => { if (!elenchi.has(k)) elenchi.set(k, new Set(tutti(k))); return elenchi.get(k); }, OGNUNA = [...POKEMON.map(p => p.nome), ...ALTRE];
  uguale(`tutti i ${POKEMON.length} Pokémon e le altre carte: ci sono dalla prima lettera, e restano finché il nome non è finito`, OGNUNA.filter(nome => { const k = P._riChiaveNome(nome); return ![...k].every((_, n) => n === 0 || k[n - 1] === ' ' || inizia(k.slice(0, n)).has(nome)) || !inizia(k[0]).has(nome); }), []);
  uguale('con una lettera sola, solo chi comincia così: prima i Pokémon', 'abcdefghijklmnopqrstuvwxyz'.split('').filter(l => { const x = proposte(l), ultimo = x.map(y => y.pokemon).lastIndexOf(true), primo = x.findIndex(y => !y.pokemon); return !x.length || x.some(y => y.sigla || P._riChiaveNome(y.nome)[0] !== l) || (primo >= 0 && primo < ultimo); }), []);
  uguale('"pik" → Pikachu e Pikipek, poi le altre carte che cominciano così', tutti('pik').slice(0, 4), ['Pikachu', 'Pikipek', 'Pikachu & Zekrom GX', 'Pikachu V']);
  uguale('nel campo si completa ogni nome, da qualunque punto', OGNUNA.filter(nome => [...nome].some((_, n) => n > 0 && nome.slice(0, n) + P._selRestoDelNome(nome.slice(0, n), nome) !== nome || n > 0 && nome.slice(0, n).toLowerCase() + P._selRestoDelNome(nome.slice(0, n).toLowerCase(), nome) !== nome.slice(0, n).toLowerCase() + nome.slice(n))), []);
  uguale('…anche senza accenti e punteggiatura; niente se non comincia così', [['flabe', 'Flabébé'], ['mr mi', 'Mr. Mime'], ['mr ', 'Mr. Mime'], ['ho', 'Ho-Oh'], ['zard', 'Charizard'], ['pikachu', 'Pikachu']].map(([s, n]) => P._selRestoDelNome(s, n)), ['bé', 'me', 'Mime', '-Oh', '', '']);

  // 1. ogni Pokémon, con le prime lettere
  const servono = POKEMON.map(p => { const k = P._riChiaveNome(p.nome); for (let n = 2; n < k.length; n++) if (nomi(k.slice(0, n)).includes(p.nome)) return n; return k.length; });
  const tardi = POKEMON.filter((p, i) => servono[i] > 4 && !(servono[i] === p.nome.indexOf(' ') + 2)).map(p => p.nome);      // "Iron Moth": sono dieci a chiamarsi Iron, serve "iron m"
  uguale('senza scorrere l\'elenco si vedono entro la quarta lettera, o la prima della seconda parola', tardi, []);
  controlla('…quasi tutti già con tre', servono.filter(n => n <= 3).length > POKEMON.length * 0.97, servono.filter(n => n > 3).length);

  // 2. il primo proposto: lo scrive la freccia →
  const PRIMI = { char: 'Charizard', cha: 'Charizard', ivy: 'Ivysaur', pica: 'Pikachu', pik: 'Pikachu', bulb: 'Bulbasaur', squir: 'Squirtle', gen: 'Gengar', eev: 'Eevee', luc: 'Lucario', gre: 'Greninja', giar: 'Gyarados', raiciu: 'Raichu', siking: 'Seaking', miutu: 'Mewtwo',
    ambreon: 'Umbreon', vartort: 'Wartortle', resciram: 'Reshiram', ghengar: 'Gengar', giglipuf: 'Jigglypuff', carizard: 'Charizard', charzard: 'Charizard', squirtol: 'Squirtle', kiogre: 'Kyogre', hooh: 'Ho-Oh', 'mr mi': 'Mr. Mime', porigonz: 'Porygon-Z', koko: 'Tapu Koko', glurak: 'Charizard', eevi: 'Eevee', zard: 'Charizard', saur: 'Venusaur' };
  uguale('"char" → Charizard, "ivy" → Ivysaur, "pica" → Pikachu, "giar" → Gyarados…', Object.keys(PRIMI).map(t => [t, nomi(t)[0]]), Object.entries(PRIMI));
  uguale('"ball" è una parola intera, non Baltoy; "svi" è un set, non Suicune', [nomi('ball')[0], proposte('svi').map(x => x.sigla || x.nome)], ['Poké Ball', ['SVI']]);

  // 3. a orecchio e con un errore di battitura
  const provati = POKEMON.filter(p => /^[a-z .'-]+$/i.test(piano(p.nome)));
  const trovati = (regole, taglio, pochi) => { let si = 0, tutti = 0; const no = []; for (const [, f] of regole) for (const p of provati) { const k = P._riChiaveNome(p.nome); if (k.length < pochi) continue; let s = f(k); if (s === k) continue; if (taglio) s = s.slice(0, Math.max(5, Math.ceil(s.length * 0.7))); tutti++; if (nomi(s).includes(p.nome)) si++; else no.push(s); } return { quota: si / tutti, si, tutti, no: no.slice(0, 15) }; };
  let r = trovati(ORECCHIO, false, 3);
  controlla(`scritti a orecchio (${r.tutti} modi): almeno 98 su 100`, r.quota >= 0.98, r);
  r = trovati(ORECCHIO, true, 3);
  controlla(`…anche a metà (${r.tutti}): almeno 95 su 100`, r.quota >= 0.95, r);
  r = trovati(ERRORI, false, 6);
  controlla(`con un errore di battitura (${r.tutti}): almeno 95 su 100`, r.quota >= 0.95, r);

  const inMezzo = provati.filter(p => p.nome.length > 6), senzaInizio = inMezzo.filter(p => !nomi(P._riChiaveNome(p.nome).slice(2)).includes(p.nome)).map(p => p.nome);
  controlla(`senza le prime due lettere (${inMezzo.length}): almeno 98 su 100`, senzaInizio.length <= inMezzo.length * 0.02, senzaInizio);

  const prima = p => P.ricercaIndiceCerca(P.ric(), P._selLeggiTesto(p.nome, sigle, 'IT'), { lingua: 'IT' })[0];
  uguale('scelta la proposta, la prima carta è di quel Pokémon: anche Porygon, Porygon2 e i due Nidoran', POKEMON.filter(p => { const v = prima(p); return !v || P.ric().sp[v.g] !== p.id; }).map(p => p.nome), []);

  // 4. ogni set, dalla sigla
  const NOMI_DI_CARTE = ['EX', 'MEW'];      // "ex" e "mew" da soli sono parole di un nome: il set è tra le proposte
  const letta = (t, s) => P._selLeggiTesto(t, sigle, RIGA[s.lingua] || s.lingua);
  const scritture = s => [s.codice, s.codice.toLowerCase(), s.codice.replace(/-/g, ''), s.codice.toLowerCase() + ' '];
  uguale(`tutti i ${SET.length} set dalla sigla, grande o piccola, con e senza trattino: le sue prime carte`, SET.filter(s => !NOMI_DI_CARTE.includes(s.codice) && !scritture(s).every(t => { const a = letta(t, s).anteprima; return a && a.codici.includes(s.codice); })).map(s => s.sigla), []);
  uguale('…e la sigla è tra le proposte', SET.filter(s => !proposte(s.codice.toLowerCase(), RIGA[s.lingua] || s.lingua).some(x => x.sigla === s.codice)).map(s => s.sigla), []);
  uguale('…col numero: quella carta ("boo" e "mfb" sono anche il nome di tutta la famiglia)', SET.filter(s => { const q = letta(s.codice.toLowerCase() + ' 7', s); return !q.codici.includes(s.codice) || q.numero !== 7; }).map(s => s.sigla), ['BOO', 'MFB']);
  const aMeta = SET.filter(s => s.codice.length > 2), mancano = aMeta.filter(s => !proposte(s.codice.toLowerCase().slice(0, -1), RIGA[s.lingua] || s.lingua).some(x => x.sigla === s.codice)).map(s => s.sigla);
  controlla('senza l\'ultima lettera ci sono quasi tutti: manca chi ha più di otto set che cominciano uguale', mancano.length <= 8, mancano);
  uguale('"pps", "wcd", "mcd": tutte le serie, dalla più recente', ['pps', 'wcd', 'mcd'].map(t => proposte(t).map(x => x.sigla).filter(Boolean).join()), ['PPS', 'WCD', 'MCD'].map(f => SET.filter(s => s.codice.startsWith(f)).sort((a, b) => b.uscita.localeCompare(a.uscita) || a.codice.localeCompare(b.codice)).map(s => s.codice).join()));

  // 5. ogni set, dal nome
  const tuttiINomi = SET.flatMap(s => [...new Set([s.nome, ...s.inglesi].filter(Boolean))].map(nome => ({ s, nome })));
  const POKEMON_E_SET = ['Arceus', 'Deoxys'], leggeSet = (q, s) => (q.anteprima ? q.anteprima.codici : q.codici.concat(q.setDiRiserva || [])).includes(s.codice);
  uguale(`dal nome, italiano o inglese (${tuttiINomi.length})`, tuttiINomi.filter(({ s, nome }) => !leggeSet(letta(nome.toLowerCase(), s), s)).map(x => x.nome), POKEMON_E_SET);
  uguale('…e sono tra le proposte, anche quelli che si chiamano come un Pokémon', tuttiINomi.filter(({ s, nome }) => !proposte(nome, RIGA[s.lingua] || s.lingua).some(x => x.sigla === s.codice)).map(x => x.nome), []);
  uguale('…col numero dopo: "ex smeraldo 7", "pop serie 5 7", "xy promo 7"', tuttiINomi.filter(({ s, nome }) => { const q = letta(nome.toLowerCase() + ' 7', s); return !leggeSet(q, s) && !q.famiglia || q.numero !== 7; }).map(x => x.nome), []);
  const q = t => { const x = P._selLeggiTesto(t, sigle, 'IT'); return [x.codici.join(), x.numero, x.nome]; };
  uguale('il numero che fa parte del nome non è quello della carta', ['pop serie 5 12', 'mcdonald 2021 5', 'wcd 2010 3', 'battle academy 2024 a12', 'pikachu pop serie 5', '151 pikachu'].map(q), [['P5', 12, null], ['MCD21', 5, null], ['WCD10', 3, null], ['BA24', 12, null], ['P5', null, 'pikachu'], ['MEW', null, 'pikachu']]);
  uguale('…nel dubbio è quello della carta: "base set 2", "151 165" (la n. 151 su 165)', [q('base set 2')[1], q('151 165')], [2, ['', 151, null]]);
  uguale('un set che ha solo il catalogo, dalla sigla o dal nome', [q('fut20 5'), q('futsal 2020 5'), P._selLeggiTesto('fut20', sigle, 'IT').anteprima, proposte('futsa').map(x => x.sigla)], [['FUT20', 5, null], ['FUT20', 5, null], { codici: ['FUT20'], esatta: true }, ['FUT20']]);
  uguale('le promo asiatiche scritte col trattino su una riga italiana: mai le internazionali che si chiamano uguale', ['xy-p 13', 'xyp 13'].map(t => [q(t)[0], proposte(t.slice(0, -3)).map(x => x.sigla)[0]]), [['XY-P', 'XY-P'], ['XYP', 'XYP']]);
  uguale('un set giapponese su una riga italiana', [q('mega dream ex 7'), proposte('mega dre').map(x => x.sigla)], [['M2A', 7, null], ['M2A']]);
  chiudi();
})().catch(e => { console.error(e); process.exit(1); });

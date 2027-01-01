// Rarità delle carte (ui/rarita.ui.js), senza browser (23/12/2026). Il catalogo la prende da TCGdex, che per
// alcuni set la scrive in italiano ("Comune", "Rara doppia", "rara ASSO TATTICO"): deve valere come quella
// inglese, e le inglesi non devono cambiare. Un set già in memoria con una tua carta senza rarità si rilegge
// una volta sola, gli altri no. Sulla versione di prima fallisce.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { RADICE } = require('./lib/pagine');
const { uguale, chiudi } = require('./lib/verifica');

// inglese, italiano, livello: vocabolario di TCGdex (meta/translations/it.json), carte cartacee
const TCGDEX = [
  ['Common', 'Comune', 'comune'], ['Uncommon', 'Non comune', 'non_comune'], ['Rare', 'Rara', 'rara'],
  ['Rare Holo', 'Rara Olografica', 'rara'], ['Holo Rare', 'Olografica Rara', 'rara'], ['Rare Holo LV.X', 'Rara Olografica LV.X', 'rara'],
  ['Rare PRIME', 'Super rara', 'rara'], ['LEGEND', 'LEGGENDA', 'rara'], ['Classic Collection', 'Collezione Classica', 'rara'],
  ['Shiny rare', 'Shiny rare', 'rara'], ['Mega Attack Rare', 'Mega Attack Rare', 'rara'],
  ['Double rare', 'Rara doppia', 'ultra_rara'], ['Ultra Rare', 'Ultrarara', 'ultra_rara'], ['Shiny Ultra Rare', 'ultrarara cromatica', 'ultra_rara'],
  ['Illustration rare', 'Rara illustrazione', 'ultra_rara'], ['ACE SPEC Rare', 'rara ASSO TATTICO', 'ultra_rara'],
  ['Black White Rare', 'Rara Bianco e Nero', 'ultra_rara'], ['Full Art Trainer', "Allenatore d'arte completa", 'ultra_rara'],
  ['Radiant Rare', 'Rara Lucente', 'ultra_rara'], ['Amazing Rare', 'Policrome', 'ultra_rara'], ['Holo Rare V', 'Olografica Rara V', 'ultra_rara'],
  ['Holo Rare VMAX', 'Olografica Rara VMAX', 'ultra_rara'], ['Holo Rare VSTAR', 'Olografica Rara VSTAR', 'ultra_rara'],
  ['Shiny rare V', 'Shiny rare V', 'ultra_rara'], ['Shiny rare VMAX', 'Shiny rare VMAX', 'ultra_rara'],
  ['Secret Rare', 'Segreto rara', 'secret'], ['Hyper rare', 'Rara iper', 'secret'], ['Mega Hyper Rare', 'Mega Iper Raro', 'secret'],
  ['Special illustration rare', 'Rara illustrazione speciale', 'secret'],
  ['None', 'Nessuna', ''], ['Promo', 'Promo', ''],
];

const GIORNO = 24 * 3600 * 1000;
const RIGHE = [
  { sigla: 'UNM', numero: 149, variante: 'normale', rarita: 'Non comune' }, { sigla: 'UNM', numero: 1, variante: 'normale', rarita: 'Rara' },
  { sigla: 'PAL', numero: 50, variante: 'normale', rarita: 'Common' }, { sigla: 'SVP', numero: 27, variante: 'normale', rarita: 'Promo' },
];

function apri(carte, memoria) {
  const ctx = { console, Map, Set, Date, JSON, Math, String, Number, Array, Object, RegExp, Promise, parseInt, isNaN, letti: [], memoria };
  ctx.carteReali = carte;
  ctx.prefRaritaCacheGet = () => JSON.parse(JSON.stringify(ctx.memoria));
  ctx.prefRaritaCacheSet = (v) => { ctx.memoria = JSON.parse(JSON.stringify(v)); };
  ctx.setRaritaLeggi = async (sigle) => { ctx.letti.push([...sigle]); return { data: RIGHE.filter(r => sigle.includes(r.sigla)), error: null }; };
  vm.createContext(ctx);
  for (const f of ['utils/collezioni-classiche.js', 'ui/set-libreria-sigle.ui.js', 'ui/rarita.ui.js']) vm.runInContext(fs.readFileSync(path.join(RADICE, f), 'utf8'), ctx, { filename: f });
  vm.runInContext('_ballLIBRERIA_SET = { UNM: {}, PAL: {}, SVP: {} };', ctx);
  return { ctx, aggiorna: () => vm.runInContext('raritaAggiorna()', ctx), livello: (t) => vm.runInContext('raritaLivello', ctx)(t) };
}

(async () => {
  console.log(`\nSito provato: ${RADICE}\n`);
  const { livello } = apri([], {});
  const diverse = (colonna) => TCGDEX.filter(r => livello(r[colonna]) !== r[2]).map(r => `${r[colonna]}: "${livello(r[colonna])}" invece di "${r[2]}"`);
  uguale('rarità in inglese: stesso livello di sempre', diverse(0), []);
  uguale('rarità in italiano: stesso livello dell\'inglese', diverse(1), []);
  uguale('rarità mancante: nessun livello', [livello(null), livello(''), livello('  ')], ['', '', '']);

  // memoria della versione di prima: UNM letto senza la 149 (era in italiano), PAL completo
  const ieri = Date.now() - GIORNO;
  const unm = { code: 'UNM 149' }, pal = { code: 'PAL 050' };
  let p = apri([unm, pal], { UNM: { t: ieri, r: {} }, PAL: { t: ieri, r: { 50: 'comune' } } });
  await p.aggiorna();
  uguale('set in memoria con una carta senza rarità: si rilegge solo quello', p.ctx.letti, [['UNM']]);
  uguale('la carta prende la sua rarità', [unm.rarita, pal.rarita], ['non_comune', 'comune']);
  await p.aggiorna();
  uguale('la volta dopo non si rilegge niente', p.ctx.letti.length, 1);

  const promo = { code: 'SVP 027' };
  p = apri([promo], { SVP: { t: ieri, r: {} } });
  await p.aggiorna(); await p.aggiorna();
  uguale('carta che la rarità non ce l\'ha (promo): il set si rilegge una volta sola', [p.ctx.letti, promo.rarita || ''], [[['SVP']], '']);

  p = apri([{ code: 'PAL 050' }], { PAL: { t: Date.now() - 15 * GIORNO, r: { 50: 'comune' } } });
  await p.aggiorna();
  uguale('dopo 14 giorni si rilegge come prima', p.ctx.letti, [['PAL']]);

  p = apri([{ code: 'PAL 050' }, { code: 'UNM 001' }], {});
  await p.aggiorna();
  uguale('set mai letti: si leggono tutti', p.ctx.letti, [['PAL', 'UNM']]);
  chiudi();
})().catch(e => { console.error(e); process.exit(1); });

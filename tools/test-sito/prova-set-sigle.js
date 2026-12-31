// Pagine Set: ogni carta nel suo set, comunque sia scritta la sigla (24/12/2026). Senza browser, con le funzioni vere di
// ui/set-libreria-sigle.ui.js e ui/set-motore.ui.js. Le tue carte hanno il codice che scrive Cardmarket: "SWSH 061" è di
// SWSHP, "TK5 10E" e "TK10 L01" sono dei Trainer Kit, "BA24 DAR" non ha numero. Prima 122 carte del gruppo con otto
// sigle così non contavano da nessuna parte, e nemmeno quelle che nel catalogo hanno solo una versione speciale (le promo
// holo-cosmos o col timbro, le McDonald's del 25°). Sulla versione di prima fallisce.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { RADICE } = require('./lib/pagine');
const { uguale, controlla, chiudi } = require('./lib/verifica');

const ctx = { console, Map, Set, Date, JSON, Math, String, Number, Array, Object, RegExp, Promise, parseInt, isNaN };
vm.createContext(ctx);
for (const f of ['utils/collezioni-classiche.js', 'ui/set-libreria-sigle.ui.js', 'ui/set-motore.ui.js']) vm.runInContext(fs.readFileSync(path.join(RADICE, f), 'utf8'), ctx, { filename: f });
const chiedi = (js) => vm.runInContext(js, ctx);
const leggi = (codice) => { ctx.__codice = codice; const l = chiedi('_ballLeggiCodice(__codice)'); return l && l.set + '|' + l.numero + (l.variante ? '|' + l.variante : '') + (l.promo ? '|' + l.promo.set + ':' + l.promo.codice : ''); };

(async () => {
  console.log(`\nSito provato: ${RADICE}\n`);

  // ── la tabella delle sigle è la stessa della ricerca (sono due copie apposta: se una cambia, cambia l'altra) ──
  const selettore = fs.readFileSync(path.join(RADICE, 'ui/selettore-carte.ui.js'), 'utf8');
  const daQui = selettore.indexOf('const _SEL_SIGLE_CARDMARKET = {');
  const ricerca = vm.runInNewContext(selettore.slice(daQui, selettore.indexOf('};', daQui) + 2) + ';_SEL_SIGLE_CARDMARKET');
  const soloCatalogo = ['GH', 'GC', 'TRR', 'PK', 'SMA'];      // sigle che Cardmarket scrive come Bindex dalla sql/198, e quella che HIF-SV aveva prima
  const alias = chiedi('_ballALIAS_TESTA');
  uguale('sigle di Cardmarket: le stesse della ricerca', Object.entries(ricerca).filter(([k, v]) => !soloCatalogo.includes(k) && alias[k] !== v), []);
  uguale('… e nessuna in più, a parte quelle con la lettera del mazzo', Object.keys(alias).filter(k => !k.includes('-') && !ricerca[k]), []);

  // ── come si legge il codice ──
  const casi = {
    'SWSH 061': 'SWSHP|61', 'STF 25': 'SF|25', 'MCD25 1': 'MCD21|1', 'M23 004': 'MCD23|4', 'M24 001': 'MCD24|1', 'EPO 12': 'EP|12', 'BW 12': 'BWP|12', 'XYPR 12': 'XYP|12', 'HGSS 01': 'HGSSP|1',
    'DPPR 17': 'DPP|17', 'DPPR DP01': 'DPP|1', 'POP7 4': 'P7|4', 'SM 186': 'SMP|186', 'TM 14': 'TRI|14', 'FL 55': 'RG|55',
    'TK10 L01': 'TK10L|1', 'TK10 A30': 'TK10A|30', 'TK9 S-24': 'TK9S|24', 'TK2 M3': 'TK2M|3', 'TK1 10A': 'TK1A|10', 'TK1 3O': 'TK1O|3', 'TK6 15S': 'TK6S|15', 'TK7 12B': 'TK7A|12', 'TK7 12W': 'TK7B|12',
    'TK5 10E': 'TK5|null', 'TK5 3Z': 'TK5|null', 'TK510E': 'TK5|null',
    'X30C 057': '30C|57|ball', 'XPRE 040': 'PRE|40|ball', 'XYA 24': 'XYA|24', 'XYP 12': 'XYP|12', 'XY 12': 'XY|12', 'XY-P 100': 'XY-P|100',
    'BA24 DAR': 'BA24|null|BA24:DAR', 'BA22 EVE': 'BA22|null|BA22:EVE', 'BA20 MWT': 'BA20|null|BA20:MWT', 'WCD22 BRS': 'WCD22|null|WCD22:BRS',
    'S8B': 'S8B|null', 'S10B DAR': 'S10B|null', '30THC DAR': '30THC|null', 'MC DAR': 'MC|null', 'MFB': 'MFB|null', 'S-P': 'S-P|null',
    'LTR 45': 'LTR|45', 'LTR RC21': 'LTR-RC|21', 'GEN RC5': 'GEN-RC|5', 'HIF SV49': 'HIF-SV|49', 'AQ H14': 'AQ-H|14', 'SK H14': 'SK-H|14', 'CL SL7': 'COL-SL|7', 'STF SH1': 'SF-SH|1', 'PL SH4': 'PL-SH|4', 'RR RT2': 'RR-RT|2', 'AR AR3': 'AR-AR|3', 'SV SH7': 'SV-SH|7', 'SV 056': 'SV|56', 'GC 129': 'GC|129', 'POP6 14': 'P6|14', 'BW 04': 'BWP|4', 'XYPR 110': 'XYP|110',
    'CEL BS 73': 'CEL-CC|4', 'CEL BLW 114': 'CEL-CC|21', 'CEL SV 145': 'CEL-CC|18', '30C DS 11': '30C-CC|3', '30C BS 58': '30C-CC|14', 'CEL-CC 004': 'CEL-CC|4', 'CEL 004': 'CEL|4', 'CEL BS 99': 'CEL-BS|99',
    'BRS TG07': 'BRS-TG|7', 'CRZ GG01': 'CRZ-GG|1', 'SHF SV1': 'SHF-SV|1', 'PAL 050': 'PAL|50', 'pal050': 'PAL|50', '123': null, '': null,
  };
  uguale('come si legge il codice', Object.entries(casi).filter(([c, v]) => leggi(c) !== v).map(([c, v]) => `${c}: ${leggi(c)} invece di ${v}`), []);

  // ── tutti i set di Bindex, scritti con la loro sigla: nessuno finisce in un altro ──
  const set = fs.readFileSync(path.join(__dirname, 'elenchi/set.txt'), 'utf8').split('\n').filter(r => r && !r.startsWith('#')).map(r => r.split('|')[0]);
  controlla('elenco dei set', set.length > 290, set.length);
  ctx.__lib = Object.fromEntries(set.map(s => [s, { nome: s, totale: 5, lingua: s.split('@')[1] || 'INT' }]));
  chiedi('_ballLIBRERIA_SET = __lib');
  const setDi = (codice, lingua) => { ctx.__codice = codice; ctx.__lingua = lingua; return chiedi('(l => l.promo ? l.promo.set : _ballSiglaPerLingua(l.set, __lingua))(_ballLeggiCodice(__codice))'); };
  uguale('ogni set si riconosce dalla sua sigla', set.filter(s => { const [codice, lingua] = s.split('@'); return setDi(codice + (/^BOO/.test(codice) ? ' PAL 003' : ' 3'), lingua || 'IT') !== s; }), []);

  // ── il conto, con le righe del catalogo ──
  const CM = 'https://www.cardmarket.com/it/Pokemon/Products/Singles/';
  const riga = (sigla, numero, variante, pagina, codice, id) => ({ sigla, numero, variante, nome: sigla + ' ' + numero, rarita: '', immagine: null, cardmarket_id: id || null, codice: codice || null, cardmarket_url: pagina ? CM + pagina : null });
  const RIGHE = [
    ...[1, 10].map(n => riga('TK5', n, 'normale', 'BW-Trainer-Kit/Carta-TK5' + n + 'E', 'TK5 ' + n + 'E')), riga('TK5', 40, 'normale', 'BW-Trainer-Kit/Zorua-TK510Z', 'TK5 10Z'),
    riga('TK10L', 1, 'normale'), riga('SWSHP', 61, 'normale'), riga('SWSHP', 70, 'holo-cosmos', 'SWSH-Black-Star-Promos/Grookey-SWSH70'), riga('SF', 25, 'normale'), riga('SF', 25, 'reverse'),
    riga('MCD21', 9, 'normale-25th-celebration', 'McDonalds-Collection-25th-Anniversary/Charmander-V1'), riga('MCD21', 9, 'holo-25th-celebration', 'McDonalds-Collection-25th-Anniversary/Charmander-V2'),
    riga('SVP', 42, 'holo-cosmos'), riga('SVP', 6, 'normale-set-logo'), riga('SVP', 6, 'normale-set-logo-staff'), riga('SVP', 50, 'normale'), riga('SVP', 50, 'normale-staff', 'SV-Black-Star-Promos/Alakazam-ex-V2-SVP050'),
    riga('BA24', 4, 'normale', 'Battle-Academy-2024/Basic-Darkness-Energy-BA24DAR', 'DAR'), riga('BA24', 17, 'normale', 'Battle-Academy-2024/Seviper-BA24DAR', 'DAR'), riga('BA24', 30, 'normale', 'Battle-Academy-2024/Pawmi-BA24A19', 'A19'),
    riga('CSVH2C@CHN', 2, 'normale', null, 'CSVH2C A001'), riga('CSVH2C@CHN', 3, 'normale', null, 'CSVH2C P001'),
    riga('CEL-CC', 4, 'normale', null, null, 576774), riga('CEL-CC', 21, 'normale-25th-celebration'), riga('30C-CC', 3, 'normale', '30th-Celebration/Metagross-Delta-Species-30CDS-11'),
    riga('30C', 57, 'normale', null, null, 907664), riga('PRE', 40, 'normale', null, null, 1), riga('PRE', 40, 'reverse-pokeball', null, null, 2), riga('PRE', 40, 'reverse-masterball', null, null, 3),
  ];
  ctx.setCatalogoRigheLeggi = async (sigle) => ({ data: RIGHE.filter(r => sigle.includes(r.sigla)), error: null });
  ctx.__righe = RIGHE;
  chiedi('__righe.forEach(r => _setM.conteggi.set(r.sigla, (_setM.conteggi.get(r.sigla) || 0) + 1))');
  await chiedi('setMCaricaRighe([..._setM.conteggi.keys()])');
  // le tue carte → "set: versioni che hai" come le segna la pagina del set
  const hai = (carte) => {
    ctx.carteReali = carte.map(([code, lang, link, altro], i) => ({ id: 'c' + i, name: 'Carta', stato: 'collezione', tabella: 'carte', code, lang: lang || 'IT', link: link ? CM + link + '?language=5' : '', ...altro }));
    const o = {};
    [...chiedi('setMPossedute()').keys()].forEach(s => { ctx.__set = s; const d = chiedi('setMVociSet(__set)'); o[s] = d ? d.voci.filter(v => v.posseduta).map(v => v.numero + (v.variante === 'normale' ? '' : ' ' + v.variante)) : 'sconosciuto'; });
    return o;
  };
  uguale('Trainer Kit: i due mazzi del TK5 dal codice, il mazzo di TK10 dalla lettera', hai([['TK5 10E'], ['TK5 10Z'], ['TK10 L01']]), { TK5: ['10', '40'], TK10L: ['1'] });
  uguale('SWSH, STF: la carta nel suo set', hai([['SWSH 061'], ['STF 25']]), { SWSHP: ['61'], SF: ['25'] });
  uguale('reverse segnata dall\'utente: resta la reverse', hai([['STF 25', 'IT', '', { reverseHolo: true }]]), { SF: ['25 reverse'] });
  uguale('energia della Battle Academy, codice senza numero: dalla pagina', hai([['BA24 DAR', 'IT', 'Battle-Academy-2024/Basic-Darkness-Energy-BA24DAR']]), { BA24: ['4'] });
  uguale('… senza pagina non si indovina', hai([['BA24 DAR']]), { BA24: [] });
  uguale('Battle Academy col numero: come prima', hai([['BA24 A19']]), { BA24: ['30'] });
  uguale('mazzo cinese con la lettera davanti al numero', hai([['CSVH2C P001', 'CHN']]), { 'CSVH2C@CHN': ['3'] });

  uguale('Collezioni Classiche: Cardmarket scrive il codice di allora, la carta conta nel suo set', hai([['CEL BS 73'], ['CEL BLW 114'], ['30C DS 11']]), { 'CEL-CC': ['4', '21 normale-25th-celebration'], '30C-CC': ['3'] });
  uguale('… e sulla tessera si legge lo stesso codice', chiedi("[...setMVociSet('CEL-CC').voci, ...setMVociSet('30C-CC').voci].map(v => v.codice)"), ['BS 73', 'BLW 114', 'DS 11']);
  uguale('solo versioni speciali: quella della sua pagina', hai([['MCD25 9', 'IT', 'McDonalds-Collection-25th-Anniversary/Charmander-V2'], ['SWSH 070', 'EN', 'SWSH-Black-Star-Promos/Grookey-SWSH70']]), { MCD21: ['9 holo-25th-celebration'], SWSHP: ['70 holo-cosmos'] });
  uguale('… o l\'unica che c\'è, anche senza pagina', hai([['SVP 042']]), { SVP: ['42 holo-cosmos'] });
  uguale('… due versioni e nessuna pagina: non si indovina', hai([['SVP 006']]), { SVP: [] });
  uguale('se la normale c\'è, la tua carta resta la normale', hai([['SVP 050', 'IT', 'SV-Black-Star-Promos/Alakazam-ex-V2-SVP050']]), { SVP: ['50'] });
  uguale('la variante scelta a mano vince', hai([['SVP 006', 'IT', '', { variante: 'normale-set-logo-staff' }]]), { SVP: ['6 normale-set-logo-staff'] });

  hai([['ZZZ 12'], ['MC DAR', 'JP'], ['SWSH 061']]);
  uguale('sigle che Bindex non ha: restano nell\'avviso', chiedi('setMCalcolaTutti().sconosciute.map(s => s.sigla)').sort(), ['MC', 'ZZZ']);

  // ── versioni speciali "X": da classificare, anche quando il catalogo non ha la loro versione ──
  const daFare = (carte) => { hai(carte); return chiedi('setMDaClassificare()').map(x => x.carta.code + ' → ' + (x.proposta || '?') + ' [' + x.opzioni.join(', ') + ']'); };
  uguale('X30C: il catalogo ha solo la normale, si può scegliere quella', daFare([['X30C 057', 'IT', '30th-Celebration-Additionals/Zeraora-x30C057']]), ['X30C 057 → ? [normale]']);
  uguale('XPRE: la proposta dal link resta com\'era', daFare([['XPRE 040', 'IT', 'Prismatic-Evolutions-Additionals/Slowpoke-V2-xPRE040']]), ['XPRE 040 → reverse-masterball [reverse-pokeball, reverse-masterball, normale]']);
  uguale('X di una carta che il set non ha: niente da scegliere', daFare([['X30C 999']]), []);
  uguale('X30C classificata "normale": conta', hai([['X30C 057', 'IT', '', { variante: 'normale' }]]), { '30C': ['57'] });
  chiudi();
})().catch(e => { console.error(e); process.exit(1); });

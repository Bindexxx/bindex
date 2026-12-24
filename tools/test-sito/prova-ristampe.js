// Ristampe con lo stesso codice (24/12/2026), senza browser né rete: su una Prize Pack (PPS), su un mazzo dei Mondiali (WCD),
// su una Trick or Trade (BOO) o in una Battle Academy (BA) c'è scritto "PAL 185" come sulla carta di Evoluzioni a Paldea.
// Chi non sa che esistono scrive il codice che legge, o nome e numero, e le deve vedere accanto alla carta dell'espansione:
//   1. come si trovano: codice, nome e numero, numero e totale, sigle di Cardmarket ("TM 043"), codici senza la sigla;
//   2. quali non c'entrano, e quella che c'è due volte (la versione "trick or trade" di OBF 130 è BOO24 OBF 130);
//   3. in che ordine, e la carta dell'espansione che resta la prima.
// Usa anche la lettura vera dal DB (data/catalogo.repository.js) con un client finto. Sulla versione di prima fallisce.
// Che cosa succede uscendo dal campo o premendo Invio lo prova prova-completa.js.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { RADICE } = require('./lib/pagine');
const { controlla, uguale, chiudi } = require('./lib/verifica');
const { indice: indiceAkn, espansione } = require('./lib/catalogo-finto');

const SET = [['PAL', 193], ['PAR', 182], ['OBF', 197], ['TRI', 102], ['VIV', 185], ['SVI', 198], ['TEF', 162], ['EX', 165], ['PPS4'], ['PPS5'], ['WCD11'], ['WCD14'], ['WCD25'], ['BOO'], ['BOO24'], ['BA22'], ['SV2A@JP', 165]]
  .map(([sigla, n]) => ({ sigla, nome: 'Set ' + sigla, carte_base: n || null, lingua: sigla.split('@')[1] || 'INT', data_uscita: '2024-01-01' }));
const setDi = new Map(SET.map(s => [s.sigla, s])), CARTE = [];
const carta = (sigla, numero, nome, codice = null, variante = 'normale', pagina = CARTE.length + 1000) => CARTE.push({ sigla, numero, variante, nome, codice, immagine: null, cardmarket_id: pagina, cardmarket_url: null,
  set_espansioni: { nome: setDi.get(sigla).nome, lingua: setDi.get(sigla).lingua, data_uscita: '2024-01-01', carte_base: setDi.get(sigla).carte_base } });
carta('PAL', 185, 'Kissara'); carta('PPS4', 42, 'Kissara', 'PAL 185'); carta('PPS4', 43, 'Kissara', 'PAL 185'); carta('PPS5', 13, 'Kissara', 'PAL 185'); carta('WCD25', 85, 'Kissara', 'PAL 185'); carta('PAL', 25, 'Rellor');
carta('PAR', 177, 'Macchinario Tecnico: Involuzione'); carta('WCD25', 79, 'Macchinario Tecnico: Involuzione', 'PAR 177'); carta('WCD25', 80, 'Macchinario Tecnico: Involuzione', '177'); carta('WCD25', 99, 'Barella Notturna', '177');
carta('OBF', 130, 'Umbreon', null, 'normale', 1); carta('OBF', 130, 'Umbreon', null, 'normale-gamestop', 2); carta('OBF', 130, 'Umbreon', null, 'normale-trick-or-trade', 3); carta('BOO24', 1, 'Umbreon', 'OBF 130', 'normale', 3);
carta('TRI', 43, 'Magneton'); carta('WCD11', 5, 'Magneton', 'TM 043'); carta('WCD14', 9, 'Keldeo EX', 'LTR 045');
carta('VIV', 43, 'Pikachu'); carta('BA22', 14, 'Pikachu', 'VIV 43'); carta('BA22', 63, 'Mega Ball', 'C43'); carta('SVI', 181, 'Minor Ball'); carta('SV2A@JP', 25, 'Pikachu', 'SV2A 025');
carta('TEF', 81, 'Capoferreo-ex'); carta('PPS5', 88, 'Capoferreo ex', 'TEF 081'); carta('PAL', 172, 'Ordini del Capo'); carta('PPS4', 36, 'Ordini del Capo - Ghecis', 'PAL 172');
for (let i = 1; i <= 14; i++) carta('WCD25', 200 + i, 'Minor Ball', 'SVI 181');
carta('EX', 66, 'Tyranitar'); carta('OBF', 66, 'Tyranitar-ex'); carta('PPS4', 60, 'Tyranitar ex', 'OBF 066');

const voce = (name, sp, set, lang, num, den, terna = null) => ({ name, sp, set, lang, num, den, terna });
const VOCI = [voce('Iono', 0, 'SV02', 'INT', '185', '193', 'PAL|185|normale'), voce('Kissara', 0, 'SV02', 'IT', '185', '193', 'PAL|185|normale'), voce('Umbreon', 197, 'SV03', 'INT', '130', '197', 'OBF|130|normale'),
  voce('Keldeo-EX', 647, 'BW11', 'IT', '45', '113'), voce('Pikachu', 25, 'SWSH4', 'IT', '43', '185', 'VIV|43|normale')];
const ESPANSIONI = [espansione('SV02', 'PAL', ['PAL']), espansione('SV03', 'OBF', ['OBF']), { ...espansione('BW11', 'LTR', ['LTR']), year: '2013', name: 'Legendary Treasures' }, espansione('SWSH4', 'VIV', ['VIV'])];
const akn = indiceAkn(VOCI).dati;

// il client di Supabase, quanto basta per leggere set_carte
const letture = [];
const supabaseClient = { from: tabella => { const filtri = [], q = { select: () => q, in: (campo, valori) => { filtri.push([campo, valori]); return q; }, then: (ok) => { letture.push([tabella, ...filtri.map(f => f[0])].join(' ')); return Promise.resolve({ data: CARTE.filter(c => filtri.every(([k, v]) => v.includes(c[k]))), error: null }).then(ok); } }; return q; } };
const sandbox = {
  console: { error() {}, log() {}, warn() {} }, document: { addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, getElementById: () => null },
  setTimeout, clearTimeout, TextDecoder, Map, Set, Promise, Date, JSON, Infinity, supabaseClient, escapeHtml: s => String(s == null ? '' : s),
  ricercaFileCarica: async () => ({ versione: 'x', indice: akn.buffer.slice(akn.byteOffset, akn.byteOffset + akn.byteLength), terne: Object.fromEntries(VOCI.map((v, i) => [i, v.terna]).filter(x => x[1])), specie: { umbreon: 197, keldeo: 647, pikachu: 25 }, espansioni: ESPANSIONI }),
  setEspansioniLeggiTutte: async () => SET,
};
vm.createContext(sandbox);
for (const f of ['data/catalogo.repository.js', 'utils/ricerca-indice.js', 'ui/selettore-carte.ui.js', 'ui/selettore-fila.ui.js', 'ui/selettore-completa.ui.js']) vm.runInContext(fs.readFileSync(path.join(RADICE, f), 'utf8'), sandbox, { filename: f });
// catalogo_cerca (sql/132): qui conta che cosa trova e che le più recenti vengono prima ("iono 185" cominciava dalle WCD)
sandbox.catalogoCerca = async (p) => {
  const parole = String(p.nome || '').toLowerCase().split(/\s+/).filter(Boolean), stampato = c => (c.codice ? parseInt((/(\d+)$/.exec(c.codice) || [])[1], 10) : c.numero);
  const righe = CARTE.filter(c => (p.numero == null || stampato(c) === p.numero) && (!p.sigle || p.sigle.includes(c.sigla)) && (!p.lingue || p.lingue.includes(c.set_espansioni.lingua)) && (p.totale == null || c.set_espansioni.carte_base === p.totale)
    && (!p.serie || String(c.codice).startsWith(p.serie + ' ')) && parole.every(x => c.nome.toLowerCase().includes(x)));
  const data = P._selRighePerPagine(righe.reverse());
  return { data: data.slice(0, p.limite).map(r => ({ ...r, trovate: data.length })), error: null };
};
sandbox.catalogoCartePerNumeri = async coppie => ({ data: CARTE.filter(c => coppie.some(x => x.sigla === c.sigla && x.numero === c.numero)), error: null });
vm.runInContext('this._p = { _selCaricaSigle, _selLeggiTesto, _selEsegui, _selUnicaPrecisa, _selRicPrepara, _selRighePerPagine, _selElencoRistampe, _selTesseraHtml, stato: () => _selRicStato };', sandbox);
const P = sandbox._p;

(async () => {
  P._selRicPrepara();
  while (P.stato() !== 'pronto') await new Promise(r => setTimeout(r, 10));
  const indice = await P._selCaricaSigle();
  const cerca = async (t, l = 'IT') => {
    letture.length = 0; const q = P._selLeggiTesto(t, indice, l), e = await P._selEsegui(q, l, indice, { conIndice: true }); e.q = q; const u = P._selUnicaPrecisa(e);
    return { e, carte: e.carte.map(c => `${c.nome} ${c.siglaVista}${c.codice ? ' ' + c.codice : ' ' + (c.numero || c.numeroTesto)}${c.versione ? ' (' + c.versione + ')' : ''}`), ristampe: e.ristampe ? [e.ristampe.da, e.ristampe.quante] : null, prima: u ? `${u.nome} ${u.siglaVista}` : null, letture: letture.slice() };
  };

  // 1. come si trovano
  const KISSARA = ['Kissara PAL 185', 'Kissara PPS5 PAL 185', 'Kissara PPS4 PAL 185', 'Kissara PPS4 PAL 185', 'Kissara WCD25 PAL 185'];
  let r = await cerca('pal 185');
  uguale('"pal 185": la carta dell\'espansione e tutte le sue ristampe', [r.carte, r.ristampe, r.prima], [KISSARA, [1, 4], 'Kissara PAL']);
  uguale('…con una lettura sola in più', r.letture, ['set_carte sigla codice']);
  uguale('…e sotto la carta scelta si dice dove sono le altre', P._selElencoRistampe(r.e), 'PPS5, PPS4 e WCD25');
  uguale('la prima resta quella dell\'espansione anche con nome e numero, in italiano o in inglese', [await cerca('kissara 185'), await cerca('iono 185')].map(x => [x.carte, x.ristampe, x.prima]), Array(2).fill([KISSARA, [1, 4], 'Kissara PAL']));
  uguale('"185/193", come si legge sulla carta', (r = await cerca('185/193')).carte.slice(0, 5).concat(r.ristampe), KISSARA.concat([1, 4]));
  uguale('"pal185", "PAL EN 185/193", "kissara pal 185"', [await cerca('pal185'), await cerca('PAL EN 185/193'), await cerca('kissara pal 185')].map(x => x.carte), Array(3).fill(KISSARA));
  uguale('"tri 43": nei mazzi dei Mondiali la sigla è quella di Cardmarket', (await cerca('tri 43')).carte, ['Magneton TRI 43', 'Magneton WCD11 TM 043']);
  uguale('"ltr 45": la carta la conosce solo il catalogo, la ristampa è in Bindex', (await cerca('ltr 45')).carte, ['Keldeo-EX LTR 45', 'Keldeo EX WCD14 LTR 045']);
  uguale('"viv 43": quella della Battle Academy col codice stampato, non la C43 del mazzo', (await cerca('viv 43')).carte, ['Pikachu VIV 43', 'Pikachu BA22 VIV 43']);

  uguale('"capoferreo ex 81": EX è della carta, non il set Expedition', (r = await cerca('capoferreo ex 81')).carte.concat(r.ristampe), ['Capoferreo-ex TEF 81', 'Capoferreo ex PPS5 TEF 081', 1, 1]);
  uguale('"ordini del capo ghecis 172": il nome così lo hanno solo le ristampe, si vede lo stesso prima quella dell\'espansione', (r = await cerca('ordini del capo ghecis 172')).carte.concat(r.ristampe), ['Ordini del Capo PAL 172', 'Ordini del Capo - Ghecis PPS4 PAL 172', 1, 1]);

  // 2. quali non c'entrano
  uguale('"par 177": nel 2025 qualcuna ha solo il numero, vale se si chiama uguale', (await cerca('par 177')).carte, ['Macchinario Tecnico: Involuzione PAR 177', 'Macchinario Tecnico: Involuzione WCD25 PAR 177', 'Macchinario Tecnico: Involuzione WCD25 177']);
  r = await cerca('obf 130');
  uguale('"obf 130": la versione "trick or trade" è BOO24 OBF 130, si vede una volta', [r.carte, r.ristampe], [['Umbreon OBF 130', 'Umbreon OBF 130 (gamestop)', 'Umbreon BOO24 OBF 130'], [2, 1]]);
  r = await cerca('ex 66');
  uguale('"ex 66": la ristampa di OBF 66 ha lo stesso numero ma non lo stesso codice', [r.carte[0], r.ristampe, r.prima], ['Tyranitar EX 66', null, 'Tyranitar EX']);
  r = await cerca('pal 25');
  uguale('"pal 25": non ha ristampe, è lei e basta', [r.carte, r.ristampe, r.prima], [['Rellor PAL 25'], null, 'Rellor PAL']);
  r = await cerca('boo obf 130');
  uguale('"boo obf 130": hai già detto quale, non se ne cercano altre', [r.carte, r.ristampe, r.letture], [['Umbreon BOO24 OBF 130'], null, []]);
  uguale('riga giapponese, sigla a metà, solo il nome: niente ristampe da cercare', [await cerca('sv2a 25', 'JP'), await cerca('pa 185'), await cerca('kissara')].map(x => x.letture), [[], [], []]);

  // 3. il segno per riconoscerle
  const segni = ['pal 185', 'obf 130', 'viv 43'].map(t => cerca(t));
  const html = []; for (const s of segni) html.push(...(await s).e.carte.map((c, i) => [c.siglaVista, (/class="sel-segno">([^<]+)</.exec(P._selTesseraHtml(c, i)) || [])[1] || '']));
  uguale('su ogni ristampa c\'è scritto come si riconosce, sulla carta dell\'espansione no', [...new Set(html.map(x => x.join(': ')))], ['PAL: ', 'PPS5: timbro Play! Pokémon', 'PPS4: timbro Play! Pokémon', 'WCD25: firma e retro diverso', 'OBF: ', 'BOO24: zucca di Pikachu', 'VIV: ', 'BA22: simbolo in basso a destra']);
r = await cerca('minor ball 181');
  uguale('quattordici ristampe più recenti non lasciano fuori la carta dell\'espansione', [r.carte[0], r.ristampe], ['Minor Ball SVI 181', [1, 14]]);
  chiudi();
})().catch(e => { console.error(e); process.exit(1); });

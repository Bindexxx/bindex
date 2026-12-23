// Numeri come sono stampati sulle carte (23/12/2026): Houndoom TG10/TG30, Dedenne 013/XY-P, Cofagrigus
// 011/021 BTV, Duraludon VMAX cs4aC 107/132. Tutto il giro, sul catalogo finto di lib/catalogo-finto.js:
//   1. tools/prepara_ricerca_bindex.py: numero stampato al posto della posizione, collegamenti e foto
//      della carta giusta, collegamenti europei che mancano (serve python3);
//   2. come l'Inserimento legge quello che scrivi e quale carta propone o blocca da sola;
//   3. "Usa questa carta" della finestra "Trova la carta": si blocca quella scelta, mai un'altra;
//   4. la finestra vera (akinator/index.html) in Chromium con quei file: dal testo alla carta bloccata.
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
// Sulla versione di prima fallisce.
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const vm = require('vm');
const zlib = require('zlib');
const { execFileSync } = require('child_process');
const { RADICE } = require('./lib/pagine');
const { controlla, uguale, chiudi } = require('./lib/verifica');
const catalogo = require('./lib/catalogo-finto');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const { VOCI, CARTE, SET, CM } = catalogo;
const SENZA_SPAZI = (x) => JSON.parse(JSON.stringify(x));

// ───────────────────────── 1. file preparati per il sito ─────────────────────────
const cartella = fs.mkdtempSync(path.join(os.tmpdir(), 'bindex-numeri-'));
const ingressi = catalogo.scrivi(cartella);
const DATI = path.join(cartella, 'ricerca');
execFileSync('python3', ['-B', path.join(RADICE, 'tools/prepara_ricerca_bindex.py'), ingressi.catalogo, ingressi.specie, ingressi.espansioni, DATI]);
const leggi = (f) => JSON.parse(fs.readFileSync(path.join(DATI, f), 'utf8'));
const gz = zlib.gunzipSync(fs.readFileSync(path.join(DATI, 'indice.bin.gz')));
const indiceBuffer = gz.buffer.slice(gz.byteOffset, gz.byteOffset + gz.byteLength);
const terne = leggi('terne.json');

// ───────────────────────── codice del sito, con DB finto che cerca come catalogo_cerca ─────────────────────────
const setDi = new Map(SET.map(s => [s.sigla, s]));
const rigaDb = (c) => ({ ...c, codice: c.sigla.includes('@') || /^WCD/.test(c.sigla) ? c.codice : null, set_espansioni: { ...setDi.get(c.sigla) } });
const chieste = [];
const sandbox = {
  console: { error() {}, log() {}, warn() {} },
  document: { addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, getElementById: (id) => (id === 'selAkVersioni' ? { hidden: true, innerHTML: '' } : null) },
  setTimeout, clearTimeout, TextDecoder, Map, Set, Promise, Date, JSON, Infinity, URLSearchParams,
  escapeHtml: (s) => String(s == null ? '' : s),
  _urlImmagineVisualizzabile: (u) => u,
  catalogoCerca: async (p) => {
    chieste.push(p);
    const parole = String(p.nome || '').toLowerCase().split(/\s+/).filter(Boolean);
    const data = CARTE.filter(c => {
      const s = setDi.get(c.sigla), nome = (c.nome + ' ' + (c.cardmarket_url || '').split('/').pop().replace(/-/g, ' ')).toLowerCase();
      const stampato = parseInt((/(\d+)$/.exec(c.codice) || [])[1], 10);
      return (p.numero == null || stampato === p.numero) && (!p.sigle || p.sigle.includes(c.sigla)) && (!p.lingue || p.lingue.includes(s.lingua))
        && (p.totale == null || s.carte_base === p.totale) && parole.every(x => nome.includes(x));
    });
    return { data: data.map(c => ({ ...rigaDb(c), set_nome: c.sigla, lingua: setDi.get(c.sigla).lingua, data_uscita: '2022-02-25', carte_base: setDi.get(c.sigla).carte_base, base: true, versioni: 1, trovate: data.length })), error: null };
  },
  catalogoCartePerNumeri: async (coppie) => ({ data: CARTE.filter(c => coppie.some(x => x.sigla === c.sigla && x.numero === c.numero)).map(rigaDb), error: null }),
  ricercaFileCarica: async () => ({ versione: 'x', indice: indiceBuffer, terne, specie: leggi('specie.json'), espansioni: leggi('espansioni.json') }),
  setEspansioniLeggiTutte: async () => SET,
};
vm.createContext(sandbox);
for (const f of ['utils/ricerca-indice.js', 'ui/selettore-carte.ui.js']) vm.runInContext(fs.readFileSync(path.join(RADICE, f), 'utf8'), sandbox, { filename: f });
vm.runInContext(`this._p = { ricercaIndiceApri, ricercaIndiceCerca, ricercaIndiceTerne, _selCaricaSigle, _selLeggiTesto, _selEsegui, _selUnicaPrecisa, _selRicPrepara, _selCodiceVisibile, _selTestoCoda,
  stato: () => _selRicStato, ric: () => _selRic, scegli: (s, opz) => { _selAk = { opz, pronta: true, timer: 0 }; return selRicercaScelta(s).then(() => (_selAk && _selAk.versioni ? _selAk.versioni.carte : null)); } };`, sandbox);
const P = sandbox._p;

(async () => {
  // 1. preparazione
  const col = (() => { const l = new DataView(indiceBuffer).getUint32(4, true), t = JSON.parse(new TextDecoder().decode(new Uint8Array(indiceBuffer, 8, l))); const T = { u8: Uint8Array, u16: Uint16Array, u32: Uint32Array };
    return (nome) => { const [tipo, inizio, n] = t.cols[nome]; return [...new T[tipo](indiceBuffer, 8 + l + inizio, n)].map(x => t.dict[nome][x]); }; })();
  const num = col('num'), den = col('den'), di = (g) => (terne[g] || '').split(';').filter(Boolean).map(t => t.split('|').slice(0, 2).join(' '));
  uguale('carte asiatiche: nell\'indice il numero stampato, non la posizione', [6, 7, 8, 9, 10].map(g => num[g]), ['13', '13', '11', '11', '12']);
  uguale('Cofagrigus: collegata solo a se stessa e all\'altra versione, non più a Elgyem', [di(8), di(9)], [['BTV@JP 12', 'BTV@JP 13'], ['BTV@JP 13', 'BTV@JP 12']]);
  uguale('stampa giapponese senza collegamento: tutte le versioni con quel numero', [di(11), di(5)], [['BTV@JP 12', 'BTV@JP 13'], ['XY-P@JP 15', 'XY-P@JP 19']]);
  const dett = (g) => leggi(`dettagli/${ingressi.dict.set.indexOf(VOCI[g].set)}.json`)[1000 + g];
  controlla('la foto di Elgyem torna a Elgyem', !JSON.stringify(dett(8)).includes('RIGURE') && JSON.stringify(dett(10)).includes('027313_P_RIGURE'), [dett(8), dett(10)]);
  controlla('…e su Cofagrigus non resta il link di Elgyem', !JSON.stringify(dett(8)).includes('Elgyem'), dett(8));
  uguale('Gem Pack: Eevee VMAX non è Eevee né Eevee V, anche se hanno lo stesso numero', [di(25), di(26)], [['CBB2C@CHN 3'], ['CBB2C@CHN 3']]);
  uguale('totale stampato: anche dove il catalogo non ce l\'ha', [den[11], den[12]], ['21', '132']);
  uguale('carte europee senza collegamento: espansione + numero (promo SM126, HS 72)', [di(19), di(20)], [['SMP 126'], ['HS 72']]);
  uguale('…e la carta base prima della ristampa', di(17), ['MA 4', 'WCD04 39']);
  uguale('stesso codice per due espansioni (G1 = Generazioni e Gym Heroes): nessun collegamento', [di(13), di(14)], [[], []]);
  uguale('Swablu SH5 non è la Swablu n. 97', di(18), []);
  controlla('versione.json: con la versione della preparazione, così i browser riscaricano i file', leggi('versione.json').preparazione >= 2);

  // 2. Inserimento
  const indice = await P._selCaricaSigle();
  const letto = (t) => { const q = P._selLeggiTesto(t, indice); return [q.nome, q.numero, q.totale, q.codici.join(','), q.serieStampata]; };
  uguale('"houndoom TG10/TG30": numero 10 della serie TG, non una parola del nome', letto('houndoom TG10/TG30'), ['houndoom', 10, 30, 'BRS-TG', 'TG']);
  uguale('"brs tg10", "brs-tg 10", "BRSTG10", "tg 10"', ['brs tg10', 'brs-tg 10', 'BRSTG10', 'houndoom tg 10'].map(t => letto(t).slice(0, 4)), [[null, 10, null, 'BRS-TG'], [null, 10, null, 'BRS-TG'], [null, 10, null, 'BRS-TG'], ['houndoom', 10, null, 'BRS-TG']]);
  uguale('"SV045/SV122" e "shf sv45": tesori luccicanti; "sv10 7": il set giapponese SV10', ['SV045/SV122', 'shf sv45', 'sv10 7'].map(letto), [[null, 45, 122, 'SHF-SV', 'SV'], [null, 45, null, 'SHF-SV', 'SV'], [null, 7, null, 'SV10', null]]);
  uguale('"mew GG10/GG70": Mew è il nome, non il set MEW', letto('mew GG10/GG70'), ['mew', 10, 70, 'CRZ-GG', 'GG']);
  uguale('"dedenne 013/XY-P" e "013/xyp": promo giapponesi', ['dedenne 013/XY-P', '013/xyp'].map(t => letto(t).slice(0, 4)), [['dedenne', 13, null, 'XY-P'], [null, 13, null, 'XY-P']]);
  uguale('"SM126", "swsh090": promo con la sigla attaccata; "sm10 86": il set giapponese SM10', ['SM126', 'swsh090', 'sm10 86'].map(t => letto(t).slice(0, 4)), [[null, 126, null, 'SMP'], [null, 90, null, 'SWSHP'], [null, 86, null, 'SM10']]);
  uguale('"charizard sm12 100": con un altro numero SM12 è un\'espansione, non la promo n. 12', letto('charizard sm12 100').slice(0, 4), ['charizard sm12', 100, null, '']);
  uguale('"PAL IT 054/193": la lingua stampata non è un nome', letto('PAL IT 054/193').slice(0, 4), [null, 54, 193, 'PAL']);
  uguale('"85a/100": seconda stampa dello stesso numero', letto('altaria 85a/100').slice(0, 3), ['altaria', 85, 100]);

  P._selRicPrepara();
  for (let i = 0; i < 50 && P.stato() !== 'pronto'; i++) await new Promise(r => setTimeout(r, 20));
  const cerca = async (testo, lingua = 'IT') => { const q = P._selLeggiTesto(testo, indice), e = await P._selEsegui(q, lingua, indice, { conIndice: true }); e.q = q; const u = P._selUnicaPrecisa(e);
    return { carte: e.carte.map(c => c.nome + ' ' + (c.sigla || c.siglaVista) + ' ' + (c.numero ?? c.numeroTesto) + (c.versione ? ' ' + c.versione : '')), sola: u ? u.nome + ' ' + u.sigla + ' ' + u.numero : null, esito: e }; };
  let r = await cerca('houndoom TG10/TG30');
  uguale('"houndoom TG10/TG30" → Houndoom BRS-TG, prima e senza Wormadam', [r.carte[0], r.carte.some(c => /Wormadam/.test(c))], ['Houndoom BRS-TG 10', false]);
  uguale('…scritta come sulla carta', P._selCodiceVisibile(r.esito.carte[0]), 'BRS · TG10/TG30');
  r = await cerca('brs tg10');
  uguale('"brs tg10": una carta sola, si blocca', r.sola, 'Houndoom BRS-TG 10');
  r = await cerca('houndoom 10');
  controlla('"houndoom 10" (senza TG): la TG10 c\'è', r.carte.includes('Houndoom BRS-TG 10'), r.carte);
  r = await cerca('dedenne 013/XY-P', 'JP');
  uguale('"dedenne 013/XY-P": le due versioni, con V1 e V5', r.carte.slice(0, 2), ['Dedenne XY-P@JP 15 V1', 'Dedenne XY-P@JP 19 V5']);
  r = await cerca('デデンネ 013/XY-P', 'JP');
  uguale('…anche col nome giapponese', r.carte.slice(0, 2), ['Dedenne XY-P@JP 15 V1', 'Dedenne XY-P@JP 19 V5']);
  r = await cerca('btv 011/021', 'JP');
  uguale('"btv 011/021": Cofagrigus, non Yamask che è alla posizione 11', [r.carte.slice(0, 2), r.sola], [['Cofagrigus BTV@JP 12 V1', 'Cofagrigus BTV@JP 13 V2'], null]);
  uguale('…codice e testo per la coda senza la sigla due volte', [P._selCodiceVisibile(r.esito.carte[1] || {}), P._selTestoCoda(r.esito.carte[1] || {})], ['BTV · 011', 'Cofagrigus BTV 011']);
  r = await cerca('duraludon vmax 107/132', 'CHN');
  uguale('"duraludon vmax 107/132" su una riga cinese', r.carte[0], 'Duraludon VMAX CS4AC@CHN 107 V1');
  r = await cerca('mew 151/165', 'JP');
  uguale('"mew 151/165" su una riga giapponese: il set MEW internazionale non si blocca da solo', r.sola, null);
  r = await cerca('elgyem brs tg10');
  uguale('nome di un\'altra carta: niente blocco da solo', r.sola, null);
  r = await cerca('dedenne RC10/RC32');
  uguale('"dedenne RC10/RC32": Bindex non ha le RC, si propone la carta del catalogo e non la n. 10', r.carte, ['Dedenne GEN RC10']);
  r = await cerca('tyranitar ex 66');
  uguale('"tyranitar ex 66": non solo il set EX (Expedition), e niente blocco da solo', [r.sola, r.carte.some(c => /Tyranitar-ex OBF 66/.test(c)), r.carte.some(c => /Tyranitar EX 66/.test(c))], [null, true, true]);
  r = await cerca('borsa di hop 195', 'CHN');
  uguale('carta di un\'espansione che il catalogo non ha ancora: per prima, non tagliata in fondo', r.carte[0], 'Borsa di Hop CSV10C@CHN 195');
  controlla('…tra tante altre col numero 195', r.carte.length >= 18, r.carte.length);

  // 3. "Usa questa carta"
  const scegli = async (g, altro = {}) => {
    let esito = null; const v = VOCI[g];
    const versioni = await P.scegli({ voce: g, generato: P.ric().generato, terne: [], nome: v.name, sigla: v.set, numero: v.num, lingua: v.lang, testo: `${v.name} ${v.set} ${v.num}`, link: null, ...altro },
      { lingua: 'IT', alScelta: (c) => { esito = c.soloCatalogo ? 'link ' + c.link : `${c.nome} ${c.sigla} ${c.numero}`; }, alTesto: (t) => { esito = 'testo ' + t; } });
    return versioni ? versioni.map(c => `${c.nome} ${c.sigla} ${c.numero} ${c.versione}`) : esito;
  };
  uguale('Houndoom TG10 italiana (il collegamento viene dalla stampa inglese)', [await scegli(1), await scegli(2)], ['Houndoom BRS-TG 10', 'Houndoom BRS-TG 10']);
  uguale('Dedenne giapponese: chiede la versione', await scegli(5), ['Dedenne XY-P@JP 15 V1', 'Dedenne XY-P@JP 19 V5']);
  uguale('Cofagrigus: chiede la versione', await scegli(9), ['Cofagrigus BTV@JP 12 V1', 'Cofagrigus BTV@JP 13 V2']);
  uguale('Elgyem', await scegli(10), 'Elgyem BTV@JP 14');
  uguale('carta non collegata a Bindex: link del catalogo, mai un\'altra carta', await scegli(18, { link: VOCI[18].link }), 'link ' + VOCI[18].link);
  uguale('…e senza link va in coda il testo della carta scelta', [await scegli(13), await scegli(VOCI.findIndex(v => v.num === 'rc10'))], ['testo Blaine’s Moltres G1 1', 'testo Dedenne GEN rc10']);
  const lingue = [];
  const coreana = async (nome) => { let esito = null; const g = VOCI.findIndex(v => v.name === nome), v = VOCI[g];
    await P.scegli({ voce: g, generato: P.ric().generato, terne: [], nome, sigla: v.set, numero: v.num, lingua: v.lang, testo: `${nome} ${v.set} ${v.num}`, link: null }, { lingua: 'IT', alScelta: (c, l) => { esito = `${c.nome} ${c.sigla} ${c.numero}`; lingue.push(l); }, alTesto: (t, l) => { esito = 'testo ' + t; lingue.push(l); } });
    return esito; };
  uguale('carta coreana di un set normale: la stessa pagina della giapponese; promo coreana: mai la giapponese con quel numero', [await coreana('뮤 ex'), await coreana('피카츄')], ['Mew ex SV2A@JP 151', 'testo 피카츄 XY-P 13']);
  uguale('…e la riga resta coreana', lingue, ['KOR', 'KOR']);
  uguale('collegamento che porta a un altro Pokémon (NXD 1 in Bindex si chiama Sewaddle): link del catalogo', await scegli(24, { link: VOCI[24].link }), 'link ' + VOCI[24].link);
  uguale('finestra con un catalogo più nuovo: valgono i collegamenti che manda lei', await scegli(3, { generato: 'altro', terne: [{ sigla: 'PLB', numero: 56, variante: 'normale' }], nome: 'Houndoom' }), 'Houndoom PLB 56');

  // 4. la finestra vera
  const TIPI = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.jpg': 'image/jpeg' };
  const PADRE = `<!doctype html><meta charset="utf-8"><title>padre</title><script>window.scelte = []; window.pronta = false;
    function selRicercaPronta() { window.pronta = true; } function selRicercaNonDisponibile() { window.pronta = 'no'; } function selRicercaScelta(s) { window.scelte.push(s); }</script>
    <iframe id="f" style="width:1000px;height:760px"></iframe>`;
  const file = [];
  const server = await new Promise((ok) => {
    const s = http.createServer((req, res) => {
      const p = decodeURIComponent(req.url.split('?')[0]);
      if (p === '/padre.html') { res.writeHead(200, { 'Content-Type': TIPI['.html'] }); res.end(PADRE); return; }
      if (p.startsWith('/ricerca/')) file.push(req.url);
      const f = p.startsWith('/ricerca/') ? path.join(DATI, p.slice(9)) : path.join(RADICE, p);
      if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'Content-Type': TIPI[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(res);
    }).listen(0, '127.0.0.1', () => ok(s));
  });
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  const contesto = await browser.newContext({ serviceWorkers: 'block' });
  await contesto.route(/^https?:\/\/(?!127\.0\.0\.1)/, (x) => x.abort());
  const pg = await contesto.newPage(), errori = [];
  pg.on('pageerror', (e) => errori.push(String(e.message || e).slice(0, 200)));
  await pg.goto(`http://127.0.0.1:${server.address().port}/padre.html`);
  // scrive il testo nella finestra, prende la prima carta e "Usa questa carta"; poi la passa al codice del sito
  const finestra = async (testo, lingua) => {
    await pg.evaluate(() => { window.pronta = false; window.scelte = []; });
    await pg.evaluate((u) => { document.getElementById('f').src = u; }, 'akinator/index.html?' + new URLSearchParams({ testo, lingua }));
    await pg.waitForFunction(() => window.pronta, null, { timeout: 30000 });
    const fr = pg.frames().find(f => /akinator/.test(f.url()));
    await fr.waitForFunction(() => SETS.length && document.querySelector('.tile, .message'), null, { timeout: 30000 });
    await pg.waitForTimeout(450);
    const campi = await fr.evaluate(() => { const s = readFields(); return [s.name, s.setId || s.set, s.num, s.den]; });
    if (!await fr.evaluate(() => { const t = document.querySelector('.tile'); if (t) t.click(); return !!t; })) return { campi, scelta: null };
    await fr.evaluate(() => document.querySelector('.usa').click());
    const s = await pg.evaluate(() => window.scelte.at(-1));
    let esito = null;
    const versioni = await P.scegli(SENZA_SPAZI(s), { lingua, alScelta: (c) => { esito = c.soloCatalogo ? 'link ' + c.link : `${c.nome} ${c.sigla} ${c.numero}`; }, alTesto: (t) => { esito = 'testo ' + t; } });
    return { campi, scelta: versioni ? versioni.map(c => `${c.nome} ${c.sigla} ${c.numero}`) : esito };
  };
  let w = await finestra('houndoom TG10/TG30', 'IT');
  uguale('finestra, "houndoom TG10/TG30": campi della carta e carta bloccata', w, { campi: ['houndoom', '', 'TG10', 'TG30'], scelta: 'Houndoom BRS-TG 10' });
  for (const t of ['BRS TG10', 'BRSTG10', 'brs-tg 10', 'houndoom tg 10']) uguale(`finestra, "${t}"`, (await finestra(t, 'IT')).scelta, 'Houndoom BRS-TG 10');
  w = await finestra('dedenne 013/XY-P', 'JP');
  uguale('finestra, "dedenne 013/XY-P"', w, { campi: ['dedenne', '', '013', 'XY-P'], scelta: ['Dedenne XY-P@JP 15', 'Dedenne XY-P@JP 19'] });
  uguale('finestra, "cofagrigus 011/021"', (await finestra('cofagrigus 011/021', 'JP')).scelta, ['Cofagrigus BTV@JP 12', 'Cofagrigus BTV@JP 13']);
  uguale('finestra, "cs4aC 107/132"', (await finestra('cs4aC 107/132', 'CHN')).scelta, 'Duraludon VMAX CS4AC@CHN 107');
  uguale('finestra, "dedenne RC10/RC32": il testo giusto per l\'estensione', (await finestra('dedenne RC10/RC32', 'EN')).scelta, 'testo Dedenne GEN RC10');
  uguale('finestra, "SM126"', (await finestra('SM126', 'IT')).scelta, 'UltraNecrozma GX SMP 126');
  uguale('finestra, "mew 151/165" su una riga giapponese: Mew ex giapponese, non il set MEW', (await finestra('mew 151/165', 'JP')).scelta, 'Mew ex SV2A@JP 151');
  uguale('finestra, "mew 151" su una riga italiana: il set MEW', (await finestra('mew 151', 'IT')).scelta, 'Mew-ex MEW 151');
  uguale('finestra, "charizard OBF 125/197" (come prima)', (await finestra('charizard OBF 125/197', 'IT')).scelta, 'Charizard-ex OBF 125');
  const v = encodeURIComponent('2026-12-23T00:00:00Z-' + leggi('versione.json').preparazione);
  controlla('indice e dettagli con la stessa versione che usa il sito (scaricati una volta sola)', file.some(u => u === '/ricerca/indice.bin.gz?v=' + v) && file.filter(u => /dettagli/.test(u)).every(u => u.endsWith('?v=' + v)), [...new Set(file)]);
  controlla('nessun errore nella pagina', errori.length === 0, errori);
  // la finestra dentro Bindex sta sopra la barra di stato, che prima copriva il titolo e la X
  const pg2 = await contesto.newPage();
  await pg2.setContent('<div class="csb-root"></div><div id="selAkinator" class="modal-overlay sel-ak-overlay" style="display:flex"></div>');
  for (const f of ['index.css', 'statusbar.css']) await pg2.addStyleTag({ content: fs.readFileSync(path.join(RADICE, f), 'utf8') });
  const piano = await pg2.evaluate(() => Number(getComputedStyle(document.getElementById('selAkinator')).zIndex));
  const barra = Math.max(...[...fs.readFileSync(path.join(RADICE, 'statusbar.css'), 'utf8').matchAll(/z-index:\s*(9\d{3})/g)].map(m => Number(m[1])).filter(n => n < 9100));
  controlla('la finestra "Trova la carta" sta sopra la barra di stato (titolo e X visibili)', piano > barra, [piano, barra]);
  await browser.close();
  server.close();
  fs.rmSync(cartella, { recursive: true, force: true });
  chiudi();
})().catch((e) => { console.error(e); process.exit(1); });

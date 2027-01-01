// Carte di fila (23/12/2026): in Inserimento "mez 1-19" compila 19 righe, una per carta (ui/selettore-fila.ui.js).
// Prima, senza browser, come si legge quello che scrivi; poi una pagina di prova in Chromium con i file veri
// ui/entry.ui.js, ui/selettore-carte.ui.js, ui/selettore-fila.ui.js e utils/ricerca-indice.js, catalogo e coda finti:
//   - il pannello con tutte le carte, quelle che non hai si tolgono con un tocco, "Compila N righe";
//   - le righe nuove subito sotto, con la stessa lingua, condizione, quantità, location, contenitore e note;
//   - Invio compila anche prima che compaia il pannello; Salva compila e aspetta che le guardi;
//   - numeri che Bindex non ha, set in più lingue, più di 100 carte, espansioni che ha solo il catalogo.
// Serve Playwright: PLAYWRIGHT_MODULE = modulo se non è installato qui, CHROME_PATH = Chrome.
const fs = require('fs');
const path = require('path');
const { RADICE } = require('./lib/pagine');
const { controlla, uguale, chiudi } = require('./lib/verifica');
const { indice: indiceAkn, espansione } = require('./lib/catalogo-finto');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const B = 'https://www.cardmarket.com/it/Pokemon/Products/Singles/';
const VOCI = [];
for (let i = 1; i <= 3; i++) VOCI.push({ name: 'フシギダネ' + i, sp: i, set: 'M7', lang: 'JP', num: String(i), den: '' });
for (let i = 1; i <= 4; i++) VOCI.push({ name: 'Dark Card ' + i, sp: 0, set: 'EX7', lang: 'INT', num: String(i), den: '109', kind: 2 });
const AKN = indiceAkn(VOCI).dati.toString('base64');

const STUB = `
  let _tipoInserimento = 'carta', _destinazioneInserimento = 'collezione', carteReali = [];
  window.__coda = []; window.__avvisi = []; window.__letture = [];
  function escapeHtml(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
  async function authGetUserId() { return 'u-prova'; }
  async function assicuraLoginSupabase() {}
  async function queueInsertRighe(righe) { window.__coda.push(...righe); return { error: null }; }
  async function insAggiornaPaginaFinta() {}
  function mostraAvviso(t) { window.__avvisi.push(String(t)); }
  let __bozza = null;
  function prefEntryDraftClear() { __bozza = null; }
  function prefEntryDraftSet(x) { __bozza = x; }
  function prefEntryDraftGet() { return __bozza; }
  const SET = [['MEZ@JP', null], ['BA24', null], ['PAL', 193], ['SVI', 198], ['PRE', 131], ['MEB@JP', null], ['MEB@KOR', null], ['TK5', null], ['CEL-CC', 25]].map(([sigla, n]) => ({ sigla, nome: 'Set ' + sigla, carte_base: n, lingua: sigla.split('@')[1] || 'INT', data_uscita: '2024-01-01' }));
  async function setEspansioniLeggiTutte() { return SET; }
  const CARTE = [];
  const carta = (sigla, numero, codice, variante = 'normale', id = null) => CARTE.push({ sigla, numero, variante, nome: 'Carta ' + sigla.split('@')[0] + ' ' + numero, codice, immagine: null, cardmarket_id: id || (sigla.length * 100000 + numero), cardmarket_url: variante === 'normale' && !id ? '${B}Prova/Carta-' + sigla.split('@')[0] + numero : null,
    set_espansioni: SET.find(s => s.sigla === sigla) });
  for (let i = 1; i <= 40; i++) carta('MEZ@JP', i, 'MEZ ' + String(i).padStart(3, '0'));
  for (let i = 1; i <= 30; i++) if (i !== 5) carta('BA24', 100 + i, 'P' + String(i).padStart(2, '0'));
  for (let i = 1; i <= 193; i++) carta('PAL', i, null);
  for (let i = 1; i <= 20; i++) { carta('PRE', i, null); carta('PRE', i, null, 'reverse-pokeball', 7000 + i); carta('PRE', i, null, 'reverse-masterball', 8000 + i); }
  for (let i = 1; i <= 5; i++) { carta('MEB@JP', i, 'MEB 00' + i); carta('MEB@KOR', i, 'MEB 00' + i); }
  for (let i = 1; i <= 30; i++) { carta('TK5', i, 'TK5 ' + i + 'E'); carta('TK5', 50 + i, 'TK5 ' + i + 'Z'); }
  for (let i = 1; i <= 25; i++) carta('CEL-CC', i, null);
  async function catalogoCarteDiSet(sigla) { window.__letture.push(sigla); if (window.__rotto) return { data: null, error: { message: 'rete' } }; return { data: CARTE.filter(c => c.sigla === sigla), error: null }; }
  async function catalogoCartePerCodice(sigle, codice) { return { data: CARTE.filter(c => sigle.includes(c.sigla) && c.codice === codice), error: null }; }
  async function catalogoCartePerNumeri() { return { data: [], error: null }; }
  async function catalogoCerca(p) {
    const righe = CARTE.filter(c => (!p.sigle || p.sigle.includes(c.sigla)) && (p.numero == null || (c.codice ? parseInt((/(\\d+)$/.exec(c.codice) || [])[1], 10) : c.numero) === p.numero) && (!p.nome || c.nome.toLowerCase().includes(p.nome)));
    const data = _selRighePerPagine(righe); return { data: data.map(r => ({ ...r, trovate: data.length })), error: null };
  }
  async function ricercaFileCarica() { const b = Uint8Array.from(atob('${AKN}'), c => c.charCodeAt(0)); return { versione: 'x', indice: b.buffer, terne: {}, specie: {}, espansioni: ${JSON.stringify([espansione('M7', null, [], ['JP']), espansione('EX7', null, [])])} }; }
  async function ricercaFileDettagli(n) { return Object.fromEntries(Array.from({ length: 10 }, (_, i) => [1000 + i, i >= 3 ? [{ cardmarket_id: 9000 + i, image_url: 'https://esempio.test/' + i + '.png' }] : [{ image_url: 'https://esempio.test/' + i + '.png' }]])); }
`;

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  const pg = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errori = [];
  pg.on('pageerror', (e) => errori.push(String(e.message || e).slice(0, 200)));
  await pg.setContent(`<!doctype html><html><body><div id="inserimento">
    <select id="selectLocationComune"><option value="">per riga</option></select><select id="selectLocation2Comune"><option value="">per riga</option></select>
    <table><tbody id="entryTableBody"></tbody></table><span id="autosaveLabel"></span><span id="insSelRiepilogo"></span><button id="btnSalvaCarte" onclick="salvaCarteReali()">Salva</button></div></body></html>`);
  await pg.addScriptTag({ content: STUB });
  for (const f of ['utils/collezioni-classiche.js', 'utils/ricerca-indice.js', 'ui/entry.ui.js', 'ui/selettore-carte.ui.js', 'ui/selettore-fila.ui.js']) {
    await pg.addScriptTag({ content: fs.readFileSync(path.join(RADICE, f), 'utf8') + '\n//# sourceURL=' + f });
  }
  // funzioni di altre pagine che qui non servono
  await pg.evaluate(() => { window.insAggiornaPagina = async () => {}; _insLocationNomi = ['Binder A', 'Box 1']; _insContenitoriNomi = ['Scatola']; initEntryTable(); });

  // 1. come si legge
  const testi = (t) => pg.evaluate(t => { const x = _selFilaTesti(t); return x ? [x.length, x[0], x[x.length - 1]] : null; }, t);
  uguale('"mez 1-19", "mez001-mez019", "MEZ 001 - MEZ 019", "mez 1 a 19", "mez dal 1 al 19"', [await testi('mez 1-19'), await testi('mez001-mez019'), await testi('MEZ 001 - MEZ 019'), await testi('mez 1 a 19'), await testi('mez dal 1 al 19')],
    [[19, 'mez 1', 'mez 19'], [19, 'mez001', 'mez019'], [19, 'MEZ 001', 'MEZ 019'], [19, 'mez 1', 'mez 19'], [19, 'mez 1', 'mez 19']]);
  uguale('lettere del mazzo e serie: "ba24 p1-p59", "TK5 1e-30e", "tk10 l1-l30", "brs tg1-tg30", "tk9 s-1-s-10"', [await testi('ba24 p1-p59'), await testi('TK5 1e-30e'), await testi('tk10 l1-l30'), await testi('brs tg1-tg30'), await testi('tk9 s-1-s-10')],
    [[59, 'ba24 p1', 'ba24 p59'], [30, 'TK5 1e', 'TK5 30e'], [30, 'tk10 l1', 'tk10 l30'], [30, 'brs tg1', 'brs tg30'], [10, 'tk9 s-1', 'tk9 s-10']]);
  uguale('elenchi: "mez 1-5, 8, 12-15", "ba24 p1,2,6"; il trattino nella sigla: "30th-P 028-030"', [await testi('mez 1-5, 8, 12-15'), await testi('ba24 p1,2,6'), await testi('30th-P 028-030')], [[10, 'mez 1', 'mez 15'], [3, 'ba24 p1', 'ba24 p6'], [3, '30th-P 028', '30th-P 030']]);
  uguale('non sono file: "mez 8", "ho-oh 5", "1-20", "mez 19-1", "pikachu, 25", "mez 1-5, pal 8"', [await testi('mez 8'), await testi('ho-oh 5'), await testi('1-20'), await testi('mez 19-1'), await testi('pikachu, 25'), await testi('mez 1-5, pal 8')], [null, null, null, null, null, null]);

  // 2. pannello, carte tolte, righe compilate
  const riga = (i) => pg.locator('#entryTableBody tr:not(.ins-sugg-riga)').nth(i);
  const stato = () => pg.evaluate(() => [...document.querySelectorAll('#entryTableBody tr:not(.ins-sugg-riga)')].map(t => ({ nome: t.querySelector('.ins-td-nome input').value, lingua: t.querySelector('td:nth-child(2) select').value, cond: t.querySelector('td:nth-child(3) select').value,
    rev: t.querySelector('td:nth-child(4) input').checked, qty: t.querySelector('.qty-input').value, loc: t.querySelector('td:nth-child(8) select').value, loc2: t.querySelector('td.ins-td-loc2 select').value, note: t.querySelector('td.ins-td-note input').value,
    link: t.dataset.blocco ? JSON.parse(t.dataset.blocco).link : null, scelta: t.querySelector('.ins-scelta').innerText.trim() })));
  const scrivi = async (i, testo) => { const x = riga(i).locator('.ins-td-nome input'); await x.click(); await x.fill(''); await x.type(testo); };
  const pulisci = () => pg.evaluate(() => { clearEntryDraft(); window.__coda = []; window.__avvisi = []; window.__letture = []; });
  const righeDopo = async (n) => { await pg.waitForFunction(n => document.querySelectorAll('#entryTableBody tr:not(.ins-sugg-riga)').length >= n, n, { timeout: 5000 }); };

  await scrivi(0, 'carta di prima'); await scrivi(1, 'mez 1-6');
  await pg.evaluate(() => { const t = document.querySelectorAll('#entryTableBody tr:not(.ins-sugg-riga)')[1]; t.querySelector('td:nth-child(3) select').value = 'EX'; t.querySelector('td:nth-child(4) input').checked = true; t.querySelector('.qty-input').value = 2;
    t.querySelector('td:nth-child(8) select').innerHTML += '<option>Binder A</option>'; t.querySelector('td:nth-child(8) select').value = 'Binder A'; t.querySelector('td.ins-td-loc2 select').innerHTML += '<option>Scatola</option>'; t.querySelector('td.ins-td-loc2 select').value = 'Scatola'; t.querySelector('td.ins-td-note input').value = 'dal box'; });
  await scrivi(2, 'carta dopo');
  await riga(1).locator('.ins-td-nome input').click();
  await pg.waitForSelector('.sel-fila .sel-carta');
  uguale('una tessera per carta, tutte comprese', await pg.evaluate(() => [document.querySelectorAll('.sel-fila .sel-carta').length, document.querySelector('.sel-compila').innerText.trim(), document.querySelectorAll('.sel-fila .sel-carta[aria-pressed="true"]').length]), [6, 'Compila 6 righe', 6]);
  uguale('il set si legge una volta sola', await pg.evaluate(() => window.__letture), ['MEZ@JP']);
  await pg.locator('.sel-fila .sel-carta').nth(1).click(); await pg.locator('.sel-fila .sel-carta').nth(3).click(); await pg.locator('.sel-fila .sel-carta').nth(3).click();
  uguale('un tocco toglie una carta, un altro la rimette', await pg.evaluate(() => [document.querySelector('.sel-compila').innerText.trim(), [...document.querySelectorAll('.sel-fila .sel-carta')].map(t => t.classList.contains('sel-tolta'))]), ['Compila 5 righe', [false, true, false, false, false, false]]);
  uguale('riepilogo: quante ne mancano da compilare', await pg.evaluate(() => /5 di fila da compilare/.test(document.getElementById('insSelRiepilogo').textContent)), true);
  await pg.locator('.sel-compila').click(); await righeDopo(8);
  let s = await stato();
  uguale('le righe nuove stanno al posto della fila, in ordine, prima della riga dopo', s.map(r => r.nome), ['carta di prima', 'Carta MEZ 1 MEZ 001', 'Carta MEZ 3 MEZ 003', 'Carta MEZ 4 MEZ 004', 'Carta MEZ 5 MEZ 005', 'Carta MEZ 6 MEZ 006', 'carta dopo', '']);
  uguale('…ognuna col link della sua pagina', s.slice(1, 6).map(r => r.link), [1, 3, 4, 5, 6].map(n => B + 'Prova/Carta-MEZ' + n));
  uguale('…con le stesse cose della riga scritta, e la lingua del set', s.slice(1, 6).map(({ lingua, cond, rev, qty, loc, loc2, note }) => ({ lingua, cond, rev, qty, loc, loc2, note })), Array(5).fill({ lingua: 'JP', cond: 'EX', rev: true, qty: '2', loc: 'Binder A', loc2: 'Scatola', note: 'dal box' }));
  uguale('…le altre righe restano com\'erano', [s[0].lingua, s[0].cond, s[6].lingua, s[6].cond], ['IT', 'NM', 'IT', 'NM']);
  uguale('il cursore va nella prima riga vuota in fondo', await pg.evaluate(() => { const t = [...document.querySelectorAll('#entryTableBody tr:not(.ins-sugg-riga)')]; return t.indexOf(document.activeElement.closest('tr')); }), 7);
  uguale('la bozza ha già tutte le righe con la loro carta', await pg.evaluate(() => JSON.parse(prefEntryDraftGet()).filter(r => r.blocco).length), 5);
  await pg.evaluate(() => selSblocca(document.querySelectorAll('#entryTableBody tr:not(.ins-sugg-riga)')[2].querySelector('.ins-blocco-cambia')));
  uguale('"Cambia" su una riga: torna il suo codice, non tutta la fila', (await stato())[2].nome, 'mez 3');

  // 3. Invio
  await pulisci(); await scrivi(0, 'pal 50-53'); await pg.keyboard.press('Enter'); await righeDopo(5);
  uguale('Invio subito dopo aver scritto, senza aspettare il pannello: righe compilate', (await stato()).map(r => r.nome), ['Carta PAL 50 PAL 050', 'Carta PAL 51 PAL 051', 'Carta PAL 52 PAL 052', 'Carta PAL 53 PAL 053', '']);
  await pulisci(); await scrivi(0, 'pal 50-53'); await pg.waitForSelector('.sel-fila .sel-carta'); await pg.keyboard.press('ArrowDown'); await pg.keyboard.press('Enter');
  uguale('frecce + Invio: toglie quella evidenziata senza compilare', await pg.evaluate(() => [document.querySelector('.sel-compila').innerText.trim(), document.querySelector('.sel-fila .sel-carta').classList.contains('sel-tolta')]), ['Compila 3 righe', true]);
  await pg.keyboard.press('Enter'); await righeDopo(4);
  uguale('…e l\'Invio dopo compila le altre', (await stato()).map(r => r.nome), ['Carta PAL 51 PAL 051', 'Carta PAL 52 PAL 052', 'Carta PAL 53 PAL 053', '']);
  await pulisci(); await scrivi(0, 'carta 5'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(150);
  uguale('Invio su un testo normale: va alla riga sotto, come sempre', await pg.evaluate(() => [...document.querySelectorAll('#entryTableBody tr:not(.ins-sugg-riga)')].indexOf(document.activeElement.closest('tr'))), 1);

  // 4. Salva
  await pulisci(); await scrivi(0, 'pal 50-53'); await pg.waitForSelector('.sel-fila .sel-carta'); await pg.evaluate(() => { document.activeElement.blur(); selChiudiSuggerimenti(); });
  uguale('uscendo dal campo resta il pulsante sotto', (await stato())[0].scelta, '4 carte di fila · compila le righe');
  await pg.locator('#btnSalvaCarte').dblclick(); await righeDopo(5); await pg.waitForTimeout(100);
  uguale('Salva con la fila non compilata: compila e non invia ancora, nemmeno con un doppio click', [await pg.evaluate(() => window.__coda.length), await pg.evaluate(() => [...new Set(window.__avvisi)])], [0, ['Ho compilato 4 righe: controllale e premi di nuovo Salva']]);
  await pg.waitForTimeout(1000); await pg.locator('#btnSalvaCarte').click(); await pg.waitForFunction(() => window.__coda.length > 0);
  uguale('il secondo Salva invia le 4 carte col link', await pg.evaluate(() => window.__coda.map(r => [r.nome, r.url_diretto.split('/').pop()])), [50, 51, 52, 53].map(n => [`Carta PAL ${n} PAL 0${n}`, 'Carta-PAL' + n]));

  // 5. casi particolari
  const pannello = () => pg.evaluate(() => { const p = document.querySelector('.ins-sugg-riga'); return p ? { testa: p.querySelector('.ins-sugg-testa').innerText.replace(/\s+/g, ' ').trim(), tessere: p.querySelectorAll('.sel-carta').length, sotto: p.querySelector('.sel-altre') ? p.querySelector('.sel-altre').innerText : '' } : null; });
  const cerca = async (t) => { await pulisci(); await scrivi(0, t); await pg.waitForSelector('.ins-sugg-riga', { timeout: 4000 }); return pannello(); };
  let p = await cerca('ba24 p1-p8');
  controlla('un numero che Bindex non ha si dice, le altre si compilano', p.tessere === 7 && /Bindex non ha p5/.test(p.sotto), p);
  p = await cerca('meb 1-5');
  controlla('set in più lingue su una riga italiana: chiede la lingua, niente righe', p.tessere === 0 && /più lingue \(JP, KOR\)/.test(p.testa), p);
  await pg.evaluate(() => { const x = document.querySelector('#entryTableBody td:nth-child(2) select'); x.value = 'KOR'; x.dispatchEvent(new Event('change')); }); await pg.waitForSelector('.sel-fila .sel-carta');
  uguale('…scelta la lingua, le carte coreane', (await pannello()).tessere, 5);
  p = await cerca('pal 1-150');
  controlla('più di 100 carte: lo dice', p.tessere === 0 && /150 carte/.test(p.testa) && /100 alla volta/.test(p.testa), p);
  await pg.evaluate(() => document.activeElement.blur()); await pg.locator('#btnSalvaCarte').click(); await pg.waitForFunction(() => window.__avvisi.length > 0);
  uguale('…e Salva non manda in coda "pal 1-150"', [await pg.evaluate(() => window.__coda.length), await pg.evaluate(() => /pal 1-150/.test(window.__avvisi[0]))], [0, true]);
  p = await cerca('TK5 9e-11e');
  uguale('kit con la lettera in fondo: solo il mazzo scritto', p.tessere, 3);
  p = await cerca('cel-cc 1-25'); await pg.locator('.sel-compila').click(); await righeDopo(26);
  uguale('Collezione Classica: "cel-cc 1-25" è tutta, nell\'ordine di Bindex, scritta coi codici di allora', [p.tessere, (await stato()).slice(0, 4).map(r => r.nome)], [25, ['Carta CEL-CC 1 CEL BS 2', 'Carta CEL-CC 2 CEL BS 4', 'Carta CEL-CC 3 CEL BS 15', 'Carta CEL-CC 4 CEL BS 73']]);
  await cerca('xpre 1-2'); await pg.locator('.sel-compila').click(); await righeDopo(3); await pg.waitForFunction(() => [...document.querySelectorAll('.ins-scelta')].filter(x => /possibili/.test(x.innerText)).length === 2, null, { timeout: 4000 }).catch(() => {});
  uguale('versioni speciali: le righe restano da scegliere, con le loro proposte', (await stato()).slice(0, 2).map(r => [r.nome, r.link, r.scelta]), [['XPRE 001', null, '2 carte possibili · scegli'], ['XPRE 002', null, '2 carte possibili · scegli']]);
  await pulisci(); await pg.evaluate(() => { const x = document.querySelector('#entryTableBody td:nth-child(2) select'); x.value = 'JP'; handleEntryInput(x); }); await scrivi(0, 'm7 2-5'); await pg.waitForSelector('.sel-fila .sel-carta');
  uguale('espansione che ha solo il catalogo: tutte le righe, anche quelle che il catalogo non conosce', (await pannello()).tessere, 4);
  await pg.locator('.sel-compila').click(); await righeDopo(5);
  uguale('…scritte come le cerca l\'estensione', (await stato()).slice(0, 4).map(r => [r.nome, r.lingua, r.link]), [['M7 002', 'JP', null], ['M7 003', 'JP', null], ['M7 004', 'JP', null], ['M7 005', 'JP', null]]);
  await cerca('trr 1-2'); await pg.locator('.sel-compila').click(); await righeDopo(3);
  uguale('…e col numero di prodotto del catalogo, se c\'è', (await stato()).slice(0, 2).map(r => [r.nome, r.link]), [['Dark Card 1 TRR 1', 'https://www.cardmarket.com/it/Pokemon/Products?idProduct=9003'], ['Dark Card 2 TRR 2', 'https://www.cardmarket.com/it/Pokemon/Products?idProduct=9004']]);
  await pulisci(); await scrivi(0, 'pal 1-3'); await pg.waitForSelector('.sel-fila .sel-carta'); await pg.keyboard.type('0'); await pg.waitForFunction(() => document.querySelectorAll('.sel-fila .sel-carta').length === 30);
  uguale('aggiungendo cifre il set non si rilegge', await pg.evaluate(() => window.__letture), ['PAL']);
  await pulisci(); await pg.evaluate(() => { window.__rotto = true; _selFilaSet = { sigla: null }; }); await scrivi(0, 'pal 60-62'); await pg.waitForTimeout(400); await pg.evaluate(() => document.activeElement.blur()); await pg.locator('#btnSalvaCarte').click(); await pg.waitForFunction(() => window.__avvisi.length > 0);
  uguale('catalogo che non risponde: Salva lo dice e non manda in coda la fila', [await pg.evaluate(() => window.__coda.length), await pg.evaluate(() => window.__avvisi)], [0, ['Il catalogo non risponde: riprova tra poco, o scrivi le carte una per riga']]);
  controlla('nessun errore nella pagina', errori.length === 0, errori);
  await browser.close();
  chiudi();
})().catch(e => { console.error(e); process.exit(1); });

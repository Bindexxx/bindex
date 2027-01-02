// Il sito vero aperto su Inserimento, con il catalogo della prova al posto di quello del database:
//   const { pg, errori, riga, campo } = await apriInserimento(browser, FINTI, { contesto: { viewport } });
// FINTI  = codice che gira nella pagina dopo gli script del sito: le sue funzioni prendono il posto di quelle con lo stesso
//          nome (catalogoCerca, setEspansioniLeggiTutte…). Le carte mandate in coda finiscono in window.__coda e gli avvisi in
//          window.__avvisi.
// riga(n) e campo(n) = la riga n della tabella, da 0, e il suo campo «Nome o codice».
// Le altre opzioni sono quelle di apriSito (sito-finto.js).
const { apriSito } = require('./sito-finto');

const SPIE = `
  window.__coda = []; window.__avvisi = [];
  async function queueInsertRighe(righe) { window.__coda.push(...[].concat(righe)); return { error: null }; }
  function mostraAvviso(testo) { window.__avvisi.push(String(testo)); }
`;

async function apriInserimento(browser, finti, opzioni = {}) {
  const sito = await apriSito(browser, 'index.html', { dentro: true, ...opzioni }), { pg } = sito;
  await pg.evaluate(() => caricaInserimento());
  await pg.addScriptTag({ content: SPIE + finti });
  await pg.evaluate(() => apriDettaglioWidget('inserimento', null));
  const riga = (n = 0) => pg.locator('#entryTableBody tr:not(.ins-sugg-riga)').nth(n);
  const campo = (n = 0) => riga(n).locator('.ins-td-nome input');
  await campo(0).waitFor();
  return { ...sito, riga, campo };
}

module.exports = { apriInserimento };

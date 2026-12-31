// Il PC di Bill spento (sql/222, 31/12/2026): index.html vero in Chromium con Supabase finto (lib/sito-finto.js).
//   - spento: l'avviso si vede nell'Inserimento e nel Centro operativo ("Il gruppo adesso"), su PC e telefono;
//   - acceso, risposta vuota o funzione che manca (script non ancora lanciato): nessun avviso e nessun errore JavaScript.
const { uguale, chiudi } = require('./lib/verifica');
const { carta, lancia, apriSito } = require('./lib/sito-finto');

const FRASE = /Bill sta riorganizzando i box, tornerà a breve/;
const dati = {
  carte: Array.from({ length: 6 }, (_, i) => carta(i)), bustine_stato: [{ giornaliera_disponibile: true, saldo_guadagnate: 0 }],
  missioni_valuta: { dati: {}, completate: [], traguardi: [], missioni: { oggi: [], settimana: [], mese: [] }, nuove_missioni: [], nuovi_traguardi: [] },
};
const PC = { width: 1366, height: 800 }, TELEFONO = { width: 390, height: 800 };

(async () => {
  const browser = await lancia();
  const prova = async (nome, viewport, atteso, risposta, prepara) => {
    const p = await apriSito(browser, 'index.html', { dentro: true, contesto: { viewport }, prepara, risposte: { ...dati, pc_bill_acceso: risposta } });
    await p.pg.waitForFunction(() => typeof carteReali !== 'undefined' && carteReali.length > 0 && !!document.querySelector('.widget-tile'), null, { timeout: 20000 });
    const visibile = async (sezione) => {
      await p.pg.evaluate((s) => apriDettaglioWidget(s, null), sezione);
      await p.pg.waitForTimeout(1500);
      if (process.env.FOTO) await p.pg.screenshot({ path: `${process.env.FOTO}/${nome.replace(/\W+/g, '-')}-${sezione}.png` });
      return FRASE.test(await p.pg.locator('#' + sezione).innerText());
    };
    uguale(`${nome}: Inserimento`, await visibile('inserimento'), atteso);
    uguale(`${nome}: Centro operativo`, await visibile('dafare'), atteso);
    uguale(`${nome}: nessun errore JavaScript`, p.errori, []);
    await p.chiudi();
  };
  const manca = (cx) => cx.route('**/rpc/pc_bill_acceso', (r) => r.fulfill({ status: 404, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: '{"code":"PGRST202","message":"finto"}' }));
  await prova('spento, PC', PC, true, false);
  await prova('spento, telefono', TELEFONO, true, false);
  await prova('acceso', PC, false, true);
  await prova('account non indicato', PC, false, null);
  await prova('script non lanciato', PC, false, null, manca);
  await browser.close();
  chiudi();
})().catch((e) => { console.log('CRASH', e.stack); process.exit(1); });

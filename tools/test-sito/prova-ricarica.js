// "Esci" ricarica davvero la pagina (31/12/2026), con index.html vero in Chromium. Chiudendo la finestra di conferma
// ui/indietro.ui.js toglie il suo passo dalla cronologia: se lo fa mentre la pagina nuova sta arrivando, il browser
// annulla la ricarica e si resta dentro quella di prima, senza più l'accesso. Qui si provoca apposta quel ritardo.
const fs = require('fs');
const path = require('path');
const { RADICE } = require('./lib/pagine');
const { uguale, chiudi } = require('./lib/verifica');
const { apriSito, lancia } = require('./lib/sito-finto');

(async () => {
  const browser = await lancia();
  for (const ritardo of [0, 100, 400]) {
    let volte = 0;
    const { pg, errori, chiudi: via } = await apriSito(browser, 'index.html', { dentro: true, prepara: async (cx) => {
      await cx.addInitScript((ms) => {      // il computer è occupato: il passo indietro parte più tardi
        const vera = window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame = (f) => (window.lenta && ms ? setTimeout(() => f(performance.now()), ms) : vera(f));
      }, ritardo);
      await cx.route('http://prova.local/index.html', async (r) => {   // e la pagina nuova ci mette un secondo
        if (volte++) await new Promise((ok) => setTimeout(ok, 1000));
        return r.fallback();
      });
    } });
    await pg.waitForFunction(() => document.querySelectorAll('.widget-tile').length > 0 && document.getElementById('profiloMenuLogout').onclick, null, { timeout: 20000 });
    await pg.evaluate(() => document.getElementById('profiloMenuLogout').click());
    await pg.waitForSelector('.avviso-finestra .avviso-bottoni button.btn-main');
    await pg.waitForFunction(() => history.state && history.state.bindexIndietro, null, { timeout: 10000 });
    await pg.evaluate(() => { window.lenta = true; window.diPrima = true; });
    await pg.click('.avviso-finestra .avviso-bottoni button.btn-main');
    const nuova = await pg.waitForFunction(() => !window.diPrima, null, { timeout: 8000 }).then(() => true, () => false);
    uguale(`"Esci", passo indietro in ritardo di ${ritardo} ms: la pagina si ricarica`, [nuova, volte], [true, 2]);
    uguale(`"Esci", passo indietro in ritardo di ${ritardo} ms: nessun errore JavaScript`, errori, []);
    await via();
  }
  await browser.close();

  // admin.html non ha il tasto indietro: può ricaricare da sola
  const dirette = fs.readdirSync(path.join(RADICE, 'ui')).filter((f) => /location\.reload\(/.test(fs.readFileSync(path.join(RADICE, 'ui', f), 'utf8')));
  uguale('la pagina si ricarica solo con ricaricaPagina()', dirette, ['admin-shell.ui.js', 'auth.ui.js']);
  chiudi();
})().catch((e) => { console.log('CRASH', e.stack); process.exit(1); });

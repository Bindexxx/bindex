// Tutte le prove dell'estensione, più di una alla volta (come: tools/lancia-prove.js).
// Lo zip si estrae una volta sola per tutte, in una cartella temporanea che alla fine si butta.
const fs = require('fs');
const lanciaProve = require('../lancia-prove');
const { cartellaEstensione } = require('./lib/cartella-estensione');

const estratta = !process.env.CARDSYNC_EXT;
const cartella = cartellaEstensione();
lanciaProve(__dirname, { prima: ['prova-ordini.js'], ambiente: { CARDSYNC_EXT: cartella } }).then((fallite) => {
  if (estratta) fs.rmSync(cartella, { recursive: true, force: true });
  process.exit(fallite ? 1 : 0);
});

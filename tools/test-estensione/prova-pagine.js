// Avvia ogni pagina dell'estensione in jsdom con Chrome e Supabase finti e controlla che
// parta senza errori (elementi mancanti, funzioni non definite, nomi doppi tra gli <script>).
const fs = require('fs');
const { creaAmbiente } = require('./lib/chrome-finto');
const { caricaPagina } = require('./lib/carica-pagina');
const { cartellaEstensione } = require('./lib/cartella-estensione');
const { controlla, chiudi } = require('./lib/verifica');

const EXT = cartellaEstensione();

async function avvia(pagina) {
  // Stesso ordine dei <script> della pagina vera: un nome let/const doppio tra due file blocca la pagina intera.
  const { w, errori } = caricaPagina(pagina, creaAmbiente({ store: { aiutaGruppo: true } }), { ancheConsole: true, prima: (w) => { w.navigator.clipboard = { writeText: async () => {} }; } });
  await new Promise(r => setTimeout(r, 2500));
  w.close();
  return [...new Set(errori)];
}

(async () => {
  const pagine = fs.readdirSync(EXT).filter(f => f.endsWith('.html')).sort();
  console.log('Estensione provata:', EXT, '\n');
  for (const p of pagine) {
    let errori;
    try { errori = await avvia(p); } catch (e) { errori = ['crash: ' + e.message]; }
    controlla(`${p} parte senza errori`, errori.length === 0, errori);
  }
  chiudi();
})();

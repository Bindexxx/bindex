// Tutte le prove dell'estensione, più di una alla volta: quasi tutto il loro tempo è attesa, una dopo
// l'altra durerebbero più di otto minuti.
//
//   node tutte.js                   tutti i file prova-*.js di questa cartella
//   node tutte.js sealed coda       solo prova-sealed.js e prova-coda.js
//   PROVE_INSIEME=2 node tutte.js   quante insieme (di serie una per processore, da 2 a 4)
//
// Una prova è passata se finisce senza errori E stampa il suo conto finale ("19/19 controlli passati").
// Se un'attesa non torna mai, Node chiude il programma senza errore e senza conto: anche quella è
// una prova fallita, non una riuscita.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { cartellaEstensione } = require('./lib/cartella-estensione');

const LIMITE_MIN = 10; // una prova ferma da più tempo viene chiusa (la più lunga dura tre minuti e mezzo)
const PRIMA = ['prova-ordini.js']; // la più lunga parte per prima, le altre le stanno accanto

const presenti = fs.readdirSync(__dirname).filter(f => /^prova-.+\.js$/.test(f)).sort();
const chieste = [...new Set(process.argv.slice(2).map(a => 'prova-' + path.basename(a, '.js').replace(/^prova-/, '') + '.js'))];
const sconosciute = chieste.filter(f => !presenti.includes(f));
if (sconosciute.length || !presenti.length) {
  console.log(`Prove non trovate: ${sconosciute.join(', ')}\nIn questa cartella ci sono:\n  ${presenti.join('\n  ')}`);
  process.exit(1);
}
const daFare = chieste.length ? chieste : [...PRIMA.filter(f => presenti.includes(f)), ...presenti.filter(f => !PRIMA.includes(f))];
const insieme = Math.min(daFare.length, Number(process.env.PROVE_INSIEME) || Math.min(4, Math.max(2, os.cpus().length)));

// Lo zip si estrae una volta sola per tutte; con quello che stampano le prove sta in una cartella
// temporanea che alla fine si butta.
const estratta = !process.env.CARDSYNC_EXT;
const cartella = cartellaEstensione();
const uscite = fs.mkdtempSync(path.join(os.tmpdir(), 'cardsync-prove-'));

function lancia(file) {
  return new Promise((fatto) => {
    const inizio = Date.now(), uscita = path.join(uscite, file + '.txt');
    const fd = fs.openSync(uscita, 'a'); // un file e non un tubo: quello che la prova stampa prima di chiudersi non si perde
    const figlio = spawn(process.execPath, [path.join(__dirname, file)], {
      cwd: __dirname, env: { ...process.env, CARDSYNC_EXT: cartella }, stdio: ['ignore', fd, fd],
    });
    let scaduta = false;
    const limite = setTimeout(() => { scaduta = true; figlio.kill('SIGKILL'); }, LIMITE_MIN * 60000);
    figlio.on('close', (codice, segnale) => {
      clearTimeout(limite);
      fs.closeSync(fd);
      const testo = fs.readFileSync(uscita, 'utf8');
      const conto = [...testo.matchAll(/^(\d+)\/(\d+) controlli passati$/gm)].pop();
      const falliti = conto ? conto[2] - conto[1] : 0;
      const saltata = codice === 0 && !conto && /saltate\.\s*$/.test(testo); // estensione più vecchia della prova
      let motivo = '';
      if (scaduta) motivo = `chiusa dopo ${LIMITE_MIN} minuti`;
      else if (falliti) motivo = falliti === 1 ? '1 controllo fallito' : `${falliti} controlli falliti`;
      else if (codice !== 0) motivo = `finita male (${segnale || 'codice ' + codice})`;
      else if (!conto && !saltata) motivo = 'si è fermata prima del conto finale';
      fatto({ file, testo, motivo, saltata, contata: !!conto, controlli: conto ? Number(conto[2]) : 0, secondi: Math.round((Date.now() - inizio) / 1000) });
    });
  });
}

(async () => {
  const inizio = Date.now(), coda = [...daFare], esiti = [];
  console.log(`${daFare.length === 1 ? '1 prova' : daFare.length + ' prove'}, ${insieme === 1 ? 'una alla volta' : insieme + ' insieme'}\n`);
  await Promise.all(Array.from({ length: insieme }, async () => {
    while (coda.length) {
      const e = await lancia(coda.shift());
      esiti.push(e);
      const esito = e.motivo ? 'FALLITA' : e.saltata ? 'saltata' : 'OK';
      const dettaglio = e.motivo || (e.saltata ? 'estensione più vecchia della prova' : e.controlli + ' controlli');
      console.log(`${esito.padEnd(8)} ${e.file.padEnd(29)} ${String(e.secondi).padStart(4)} s  ${dettaglio}`);
    }
  }));
  fs.rmSync(uscite, { recursive: true, force: true });
  if (estratta) fs.rmSync(cartella, { recursive: true, force: true });

  const fallite = esiti.filter(e => e.motivo);
  for (const e of fallite) {
    const righe = e.testo.split('\n').filter(r => r.trim());
    const daLeggere = righe.filter(r => !/^OK\s/.test(r));
    if (!e.contata) daLeggere.push('Ultima riga stampata: ' + (righe.pop() || 'nessuna')); // dove si è fermata
    console.log(`\n── ${e.file}: ${e.motivo}\n${daLeggere.join('\n')}`);
  }
  const durata = Math.round((Date.now() - inizio) / 1000);
  console.log(`\n${esiti.length - fallite.length}/${esiti.length} prove passate, ${esiti.reduce((n, e) => n + e.controlli, 0)} controlli, ${Math.floor(durata / 60)} min ${durata % 60} s`);
  if (fallite.length) console.log(`Per rilanciare solo queste: npm test -- ${fallite.map(e => e.file.slice(6, -3)).join(' ')}`);
  process.exit(fallite.length ? 1 : 0);
})();

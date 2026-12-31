// Scrive l'SQL che porta nel database (tabella catalogo_ricompense) il catalogo delle missioni e dei traguardi del sito.
//
// Il database estrae le missioni del giorno e controlla i premi con quella tabella (sql/211), quindi i due elenchi devono
// essere uguali. Quando cambi ui/missioni-catalogo.ui.js:
//   1. "node tools/catalogo-missioni.js > sql/NNN_catalogo_missioni.sql", col primo numero libero;
//   2. pubblica il sito e poi lancia quel file su Supabase (l'ultima riga dice cosa deve rispondere). Intanto il sito
//      mostra le missioni che dice il database.
// tools/test-sito/prova-missioni.js si ferma se l'ultimo elenco in sql/ non è uguale a quello del sito.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RADICE = path.join(__dirname, '..');
const SEGNI = {
  catalogo: ['-- CATALOGO MISSIONI: inizio (lo scrive tools/catalogo-missioni.js, non modificarlo a mano)', '-- CATALOGO MISSIONI: fine'],
  estrazioni: ['-- ESTRAZIONI DI PROVA: inizio (fatte da tools/catalogo-missioni.js col codice del sito)', '-- ESTRAZIONI DI PROVA: fine'],
};
const UTENTI = ['00000000-0000-4000-8000-000000000001', '3f2b8c1e-5d4a-4b6f-9a7c-0e1d2c3b4a59', 'ffffffff-ffff-4fff-bfff-ffffffffffff'];

// Il catalogo e il motore del sito, senza pagina
function sito() {
  const ctx = { console };
  vm.createContext(ctx);
  ['ui/missioni-catalogo.ui.js', 'ui/missioni.ui.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(RADICE, f), 'utf8'), ctx));
  return vm.runInContext('({ missioni: CATALOGO_MISSIONI, traguardi: CATALOGO_TRAGUARDI, motore: MOTORE_MISSIONI })', ctx);
}

const testo = (v) => (v === null ? 'null' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
const fra = (segni, righe) => [segni[0], ...righe, segni[1]].join('\n');

function scriviCatalogo({ missioni, traguardi } = sito()) {
  const voce = (categoria) => (v, posizione) => ({
    voce_id: v.id, categoria, tipo_ricompensa: v.ricompensa.tipo, quantita: v.ricompensa.quantita ?? null, riferimento: v.ricompensa.riferimento ?? null,
    posizione, finestra: v.finestra || null, gruppo: v.categoria, metrica: v.metrica, operatore: v.operatore, valore: Number(v.valore),
  });
  const righe = [...missioni.map(voce('missione')), ...traguardi.map(voce('traguardo'))];
  const colonne = Object.keys(righe[0]);
  return fra(SEGNI.catalogo, [
    '-- Le voci tolte dal sito restano (servono allo storico) senza posizione: non escono più e non danno premi.',
    'update public.catalogo_ricompense set posizione = null where posizione is not null;',
    `insert into public.catalogo_ricompense (${colonne.join(', ')}) values`,
    righe.map(r => `  (${colonne.map(c => testo(r[c])).join(', ')})`).join(',\n'),
    'on conflict (voce_id) do update set',
    `  ${colonne.slice(1).map(c => `${c} = excluded.${c}`).join(', ')};`,
  ]);
}

function scriviEstrazioni({ motore } = sito()) {
  const righe = UTENTI.flatMap(u => [
    ...['2026-12-31', '2027-01-01', '2027-06-15'].map(p => [u, 'giornaliera', p, motore.missioniDelGiorno(u, p)]),
    ...['2026-W53', '2027-W24'].map(p => [u, 'settimanale', p, motore.missioniDellaSettimana(u, p)]),
  ]);
  return fra(SEGNI.estrazioni, [
    'with estrazioni (utente, finestra, periodo, quante, attese) as (values',
    righe.map(([u, f, p, voci]) => `  (${testo(u)}::uuid, ${testo(f)}, ${testo(p)}, ${voci.length}, array[${voci.map(m => testo(m.id)).join(', ')}])`).join(',\n'),
    ')',
  ]);
}

module.exports = { sito, scriviCatalogo, scriviEstrazioni, SEGNI };

if (require.main === module) {
  const s = sito();
  console.log(['-- Catalogo delle missioni e dei traguardi, uguale a quello del sito. Da lanciare DOPO aver pubblicato il sito.', 'begin;', scriviCatalogo(s), 'commit;', '',
    `-- Controllo (non cambia niente). Atteso: ${s.missioni.length + s.traguardi.length} · 0`, scriviEstrazioni(s),
    'select (select count(*) from public.catalogo_ricompense where posizione is not null) as voci,',
    '       (select count(*) from estrazioni where public._missioni_pool(utente, finestra, periodo, quante) is distinct from attese) as estrazioni_diverse;'].join('\n'));
}

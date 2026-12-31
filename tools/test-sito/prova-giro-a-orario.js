// Il giro a orario che ripubblica il sito (.github/workflows/pubblica-sito.yml, 31/12/2026): non mette online una
// versione di main che non ha superato le prove. Il passo vero, con bash, davanti a un GitHub e a un sito finti:
//   - versione già online: si pubblica solo se il catalogo ha dati nuovi, senza rifare le prove;
//   - versione non online (prove fallite, giro annullato, GitHub che non risponde): prima le prove, una volta sola.
// Poi le condizioni dei lavori "prove" e "pubblica" per ogni caso. Serve jq, come su GitHub.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { RADICE } = require('./lib/pagine');
const { controlla, uguale, chiudi } = require('./lib/verifica');

const yaml = fs.readFileSync(path.join(RADICE, '.github/workflows/pubblica-sito.yml'), 'utf8');
const passo = /name: C'è qualcosa da pubblicare\?[\s\S]*?run: \|\n((?: {10}.*\n|\n)+)/.exec(yaml);
controlla('il lavoro "serve" c\'è', !!passo);
if (!passo) chiudi();
const script = passo[1].replace(/^ {10}/gm, '');

const finti = fs.mkdtempSync(path.join(os.tmpdir(), 'bindex-giro-'));
const comando = (nome, testo) => fs.writeFileSync(path.join(finti, nome), '#!/bin/bash\n' + testo, { mode: 0o755 });
comando('gh', `
filtro=""; for ((i=1; i<=$#; i++)); do [ "\${!i}" = "--jq" ] && { j=$((i+1)); filtro="\${!j}"; }; done
case "$*" in
  *check-runs*) risposta="$PUBBLICHE";;
  *pubblica-sito.yml/runs*) risposta="$GIRI";;
  *versione.json*) [ -n "$CATALOGO" ] && echo "{\\"generated\\":\\"$CATALOGO\\"}" || exit 1; exit 0;;
esac
[ -n "$risposta" ] || { echo '{"message":"Server Error"}'; exit 1; }
echo "$risposta" | jq -r "$filtro"`);
comando('curl', '[ -n "$SITO" ] && echo "{\\"generated\\":\\"$SITO\\"}" || exit 22');

const pubbliche = (...esiti) => JSON.stringify({ check_runs: esiti.map((conclusion) => ({ name: 'pubblica', conclusion })) });
const giri = (...esiti) => JSON.stringify({ workflow_runs: esiti.map((conclusion) => ({ event: 'schedule', conclusion })) });
function cosa(ambiente) {
  const uscita = path.join(finti, 'uscita');
  fs.writeFileSync(uscita, '');
  const r = spawnSync('bash', ['-eo', 'pipefail', '-c', script], { encoding: 'utf8', env: { PATH: finti + path.delimiter + process.env.PATH, GITHUB_REPOSITORY: 'prova/bindex', GITHUB_SHA: 'abc', GITHUB_OUTPUT: uscita, ...ambiente } });
  return r.status ? `errore ${r.status}: ${r.stderr}` : (/^cosa=(.*)$/m.exec(fs.readFileSync(uscita, 'utf8')) || [])[1];
}
const casi = [
  ['già online, dati uguali', { PUBBLICHE: pubbliche('success'), GIRI: giri(), CATALOGO: 'lunedì', SITO: 'lunedì' }, 'niente'],
  ['già online, dati nuovi', { PUBBLICHE: pubbliche('success', 'success'), GIRI: giri('success'), CATALOGO: 'martedì', SITO: 'lunedì' }, 'dati'],
  ['già online, non si sa se i dati sono nuovi', { PUBBLICHE: pubbliche('success'), GIRI: giri(), SITO: 'lunedì' }, 'dati'],
  ['prove fallite, dati nuovi', { PUBBLICHE: pubbliche('skipped'), GIRI: giri(), CATALOGO: 'martedì', SITO: 'lunedì' }, 'prove'],
  ['pubblicazione annullata, dati uguali', { PUBBLICHE: pubbliche(), GIRI: giri('cancelled'), CATALOGO: 'lunedì', SITO: 'lunedì' }, 'prove'],
  ['prove fallite e già rilanciate', { PUBBLICHE: pubbliche('skipped', 'skipped'), GIRI: giri('failure'), CATALOGO: 'martedì', SITO: 'lunedì' }, 'niente'],
  ['prima fallita, poi online', { PUBBLICHE: pubbliche('skipped', 'success'), GIRI: giri('failure', 'success'), CATALOGO: 'martedì', SITO: 'lunedì' }, 'dati'],
  ['GitHub non risponde', { CATALOGO: 'martedì', SITO: 'lunedì' }, 'prove'],
];
for (const [nome, ambiente, atteso] of casi) uguale(`giro a orario, ${nome}`, cosa(ambiente), atteso);

// Le condizioni dei lavori sono scritte in modo che valgano anche in JavaScript.
const condizione = (lavoro) => new Function('github', 'needs', 'cancelled', 'return ' + new RegExp(`\\n  ${lavoro}:\\n[\\s\\S]*?\\n    if: \\$\\{\\{ (.*) \\}\\}`).exec(yaml)[1]);
const siProva = condizione('prove'), siPubblica = condizione('pubblica');
const giro = (event_name, scelta, passano) => {
  const needs = { serve: { outputs: { cosa: scelta } } }, vivo = () => false;
  const prova = !!siProva({ event_name }, needs, vivo);
  needs.prove = { result: prova ? (passano ? 'success' : 'failure') : 'skipped' };
  return [prova, !!siPubblica({ event_name }, needs, vivo)];
};
uguale('modifica su main: prove, e online solo se passano', [giro('push', '', true), giro('push', '', false)], [[true, true], [true, false]]);
uguale('a mano: lo stesso', [giro('workflow_dispatch', '', true), giro('workflow_dispatch', '', false)], [[true, true], [true, false]]);
uguale('a orario, solo dati nuovi: online senza rifare le prove', giro('schedule', 'dati', false), [false, true]);
uguale('a orario, versione non ancora online: prove, e online solo se passano', [giro('schedule', 'prove', true), giro('schedule', 'prove', false)], [[true, true], [true, false]]);
uguale('a orario, niente da fare: non parte niente', giro('schedule', 'niente', true), [false, false]);
fs.rmSync(finti, { recursive: true });
chiudi();

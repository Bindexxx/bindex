// Quello che i PC scaricano dal sito (cartella releases/): lo zip pubblicato è fatto come lo aspetta
// aggiorna_cardsync.bat e il numero di versione è lo stesso dappertutto. Se latest-version.txt resta
// indietro nessun PC vede l'aggiornamento; se va avanti da solo l'avviso "aggiorna" non se ne va più.
// Guarda sempre lo zip del repository, anche quando le altre prove girano su una copia di lavoro
// (CARDSYNC_EXT).
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { controlla, uguale, chiudi } = require('./lib/verifica');

const RELEASES = path.resolve(__dirname, '../../releases');
const ZIP = path.join(RELEASES, 'cardsync-extension.zip');
const dallo = (file) => execFileSync('unzip', ['-p', ZIP, file], { encoding: 'utf8', maxBuffer: 1 << 26 });

const nomi = execFileSync('unzip', ['-Z1', ZIP], { encoding: 'utf8' }).split('\n').filter(Boolean);
const manifest = JSON.parse(dallo('manifest.json'));
const bat = fs.readFileSync(path.join(RELEASES, 'aggiorna_cardsync.bat'), 'utf8');

console.log('Zip pubblicato: versione', manifest.version, '\n');

uguale('latest-version.txt = versione dello zip', fs.readFileSync(path.join(RELEASES, 'latest-version.txt'), 'utf8').trim(), manifest.version);
uguale('VERSIONE_MOTORE in background.js = versione dello zip', (dallo('background.js').match(/VERSIONE_MOTORE\s*=\s*['"]([\d.]+)['"]/) || [])[1], manifest.version);
uguale('CHANGELOG.md: la prima voce è questa versione', (dallo('CHANGELOG.md').match(/^## v([\d.]+)/m) || [])[1], manifest.version);

controlla('zip senza cartelle, con manifest.json', nomi.includes('manifest.json') && nomi.every(n => !n.includes('/')), nomi.filter(n => n.includes('/')));
const citati = [manifest.background.service_worker, manifest.action && manifest.action.default_popup, ...Object.values(manifest.icons || {}), ...Object.values((manifest.action || {}).default_icon || {})].filter(Boolean);
uguale('tutti i file scritti nel manifest ci sono', citati.filter(f => !nomi.includes(f)), []);

const sito = (bat.match(/set "URL_SITO=([^"]+)"/) || [])[1];
uguale('aggiorna_cardsync.bat scarica questo zip dal sito', (bat.match(/set "URL_ZIP=([^"]+)"/) || [])[1], sito + 'releases/cardsync-extension.zip');
controlla('il sito può parlare con l\'estensione (externally_connectable)', (manifest.externally_connectable.matches || []).includes(sito + '*'), manifest.externally_connectable);

chiudi();

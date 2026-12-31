// Tutte le prove del sito, più di una alla volta (come: tools/lancia-prove.js).
require('../lancia-prove')(__dirname).then(fallite => process.exit(fallite ? 1 : 0));

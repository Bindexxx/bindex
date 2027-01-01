// Funzioni di formattazione della pagina admin (niente Supabase).

// Almeno 6 lettere: una password più corta il database la rifiuta.
const POKEMON_NAMES = ['pikachu','mewtwo','snorlax','gengar','kadabra','machop','geodude','lapras','meowth','psyduck','vulpix','squirtle','weedle','pidgey','rattata','spearow','nidoran','oddish','venonat','diglett','grimer','shellder','gastly','drowzee','krabby','voltorb','cubone','koffing','rhyhorn','chansey','tangela','horsea','goldeen','staryu','scyther','magmar','pinsir','tauros','magikarp','zapdos','moltres','dratini','togepi','mareep','hoppip','sunkern','wooper','murkrow','pineco','gligar','snubbull','qwilfish','shuckle','sneasel','slugma','swinub','corsola','remoraid','delibird','phanpy','stantler','smeargle','tyrogue','elekid','larvitar','pupitar','celebi'];

function generaPassword() {
  return POKEMON_NAMES[Math.floor(Math.random() * POKEMON_NAMES.length)];
}

function fmtData(d) { return d ? new Date(d).toLocaleString('it-IT') : '—'; }

// Un giorno scelto in un campo data («2027-01-31») comincia alla mezzanotte di chi guarda, non a quella di Londra.
function inizioGiorno(giorno, piu = 0) {
  const [anno, mese, g] = giorno.split('-').map(Number);
  return new Date(anno, mese - 1, g + piu).toISOString();
}

// Il testo di un campo data e ora, con l'ora che c'è quel giorno: d'estate non è la stessa dell'inverno.
function dataOraCampo(data) {
  const d = new Date(data);
  return `${giornoISO(d)}T${d.toTimeString().slice(0, 5)}`;
}

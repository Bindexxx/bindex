// Funzioni di formattazione della pagina admin (niente Supabase).

const POKEMON_NAMES = ['pikachu','eevee','mewtwo','mew','snorlax','gengar','abra','kadabra','machop','geodude','onix','lapras','ditto','meowth','psyduck','vulpix','squirtle','weedle','pidgey','rattata','spearow','ekans','nidoran','zubat','oddish','paras','venonat','diglett','doduo','seel','grimer','shellder','gastly','drowzee','krabby','voltorb','cubone','koffing','rhyhorn','chansey','tangela','horsea','goldeen','staryu','scyther','magmar','pinsir','tauros','magikarp','zapdos','moltres','dratini','pichu','togepi','natu','mareep','hoppip','sunkern','yanma','wooper','murkrow','unown','pineco','gligar','snubbull','qwilfish','shuckle','sneasel','slugma','swinub','corsola','remoraid','delibird','phanpy','stantler','smeargle','tyrogue','elekid','magby','larvitar','pupitar','lugia','celebi'];

function generaPassword() {
  return POKEMON_NAMES[Math.floor(Math.random() * POKEMON_NAMES.length)];
}

function fmtData(d) { return d ? new Date(d).toLocaleString('it-IT') : '—'; }

function escAttr(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

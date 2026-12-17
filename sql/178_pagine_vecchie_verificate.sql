-- 178 — Fase 6 (17/12/2026): 131 pagine Cardmarket "vecchie" (senza il codice della carta
-- nell'indirizzo, es. Fusion-Strike/Absol) che le carte del gruppo usano e il catalogo non conosceva.
-- Senza prova la 176 non poteva impararle. Verificate il 17/12/2026 col Chrome di Claudio: per ognuna
-- la pagina Cardmarket ha la foto del prodotto con lo stesso numero che Bindex ha per quella carta.
-- Lasciate fuori (4): Chilling-Reign/Cresselia e Paldean-Fates/Charmeleon-V2-PAF008 (la pagina non esiste
-- più: Cardmarket porta all'elenco dell'espansione), le due energie MEE V3 (sono un altro prodotto).
-- Entra la pagina solo dove la carta di Bindex con quel numero di prodotto non ha ancora una pagina.
-- Le carte del gruppo non cambiano. Rollback: 178_pagine_vecchie_verificate_ROLLBACK.sql.

begin;

create table if not exists public.pulizia_pagine_178 (
    sigla text not null, numero integer not null, variante text not null,
    pagina text not null,
    messa_il timestamptz not null default now(),
    primary key (sigla, numero, variante)
);
alter table public.pulizia_pagine_178 enable row level security;   -- solo SQL Editor
revoke all on public.pulizia_pagine_178 from anon, authenticated;

with verificate (cardmarket_id, pagina) as (values
  (907737, '30th-Celebration/Alolan-Exeggutor-V2-30C129'),
  (907678, '30th-Celebration/Sylveon-ex-V1-30C071'),
  (544901, 'Battle-Styles/Bellsprout'),
  (545586, 'Battle-Styles/Bronzor'),
  (545471, 'Battle-Styles/Gligar'),
  (544956, 'Battle-Styles/Spewpa'),
  (576759, 'Celebrations/Cosmoem'),
  (576758, 'Celebrations/Cosmog'),
  (576765, 'Celebrations/Dialga'),
  (576751, 'Celebrations/Flying-Pikachu-V'),
  (576752, 'Celebrations/Flying-Pikachu-VMAX'),
  (576746, 'Celebrations/Ho-Oh'),
  (576748, 'Celebrations/Kyogre'),
  (576767, 'Celebrations/Lugia'),
  (576760, 'Celebrations/Lunala'),
  (576756, 'Celebrations/Mew-V1'),
  (576749, 'Celebrations/Palkia'),
  (576766, 'Celebrations/Solgaleo'),
  (576753, 'Celebrations/Surfing-Pikachu-V'),
  (576754, 'Celebrations/Surfing-Pikachu-VMAX'),
  (576757, 'Celebrations/Xerneas'),
  (576764, 'Celebrations/Yveltal'),
  (576761, 'Celebrations/Zacian-V'),
  (576763, 'Celebrations/Zamazenta-V'),
  (567102, 'Chilling-Reign/Castform-Sunny-Form-CHR022'),
  (567193, 'Chilling-Reign/Crabominable'),
  (567184, 'Chilling-Reign/Diglett'),
  (567284, 'Chilling-Reign/Galarian-Moltres-V-V2'),
  (567173, 'Chilling-Reign/Golett'),
  (567179, 'Chilling-Reign/Hatenna'),
  (567177, 'Chilling-Reign/Inkay'),
  (567084, 'Chilling-Reign/Ledyba'),
  (567127, 'Chilling-Reign/Mareep'),
  (567224, 'Chilling-Reign/Porygon'),
  (567225, 'Chilling-Reign/Porygon2'),
  (567167, 'Chilling-Reign/Ralts'),
  (567182, 'Chilling-Reign/Shadow-Rider-Calyrex-V-V1'),
  (567183, 'Chilling-Reign/Shadow-Rider-Calyrex-VMAX-V1-CHR075'),
  (567097, 'Chilling-Reign/Thwackey'),
  (567104, 'Chilling-Reign/Volcarona'),
  (567081, 'Chilling-Reign/Weedle'),
  (574119, 'Evolving-Skies/Flabebe'),
  (574132, 'Evolving-Skies/Hippopotas'),
  (574110, 'Evolving-Skies/Hypno'),
  (574191, 'Evolving-Skies/Lillipup'),
  (574131, 'Evolving-Skies/Medicham-V-V1'),
  (574152, 'Evolving-Skies/Nickit'),
  (574144, 'Evolving-Skies/Nuzleaf'),
  (574115, 'Evolving-Skies/Sableye'),
  (574116, 'Evolving-Skies/Woobat'),
  (582792, 'Fusion-Strike/Absol'),
  (582095, 'Fusion-Strike/Appletun-V'),
  (582779, 'Fusion-Strike/Bewear'),
  (582878, 'Fusion-Strike/Blissey'),
  (582948, 'Fusion-Strike/Buneary'),
  (582029, 'Fusion-Strike/Caterpie'),
  (582214, 'Fusion-Strike/Chewtle'),
  (582780, 'Fusion-Strike/Clobbopus'),
  (582866, 'Fusion-Strike/Copperajah'),
  (582956, 'Fusion-Strike/Corvisquire'),
  (582984, 'Fusion-Strike/Crabominable-V-V2'),
  (582793, 'Fusion-Strike/Croagunk'),
  (582668, 'Fusion-Strike/Drakloak'),
  (582775, 'Fusion-Strike/Drilbur'),
  (582490, 'Fusion-Strike/Eelektross'),
  (582783, 'Fusion-Strike/Falinks-V2'),
  (582622, 'Fusion-Strike/Galarian-Corsola'),
  (582808, 'Fusion-Strike/Galarian-Meowth'),
  (582809, 'Fusion-Strike/Galarian-Perrserker'),
  (582813, 'Fusion-Strike/Genesect-V-V1'),
  (582785, 'Fusion-Strike/Gengar-VMAX-V1'),
  (582714, 'Fusion-Strike/Geodude'),
  (582752, 'Fusion-Strike/Gligar'),
  (582755, 'Fusion-Strike/Gliscor'),
  (582869, 'Fusion-Strike/Goomy'),
  (582089, 'Fusion-Strike/Gossifleur'),
  (582781, 'Fusion-Strike/Grapploct'),
  (582718, 'Fusion-Strike/Graveler'),
  (582953, 'Fusion-Strike/Greedent-V-V1'),
  (582207, 'Fusion-Strike/Greninja-V'),
  (582064, 'Fusion-Strike/Grubbin'),
  (582952, 'Fusion-Strike/Hawlucha'),
  (582175, 'Fusion-Strike/Heatmor'),
  (582492, 'Fusion-Strike/Heliolisk'),
  (582491, 'Fusion-Strike/Helioptile'),
  (582663, 'Fusion-Strike/Indeedee'),
  (582212, 'Fusion-Strike/Inteleon-V'),
  (582814, 'Fusion-Strike/Klefki'),
  (582867, 'Fusion-Strike/Latias'),
  (582484, 'Fusion-Strike/Luxio'),
  (582169, 'Fusion-Strike/Magcargo'),
  (582711, 'Fusion-Strike/Mankey'),
  (582819, 'Fusion-Strike/Meltan'),
  (582873, 'Fusion-Strike/Meowth'),
  (582805, 'Fusion-Strike/Morgrem'),
  (582644, 'Fusion-Strike/Munna'),
  (582647, 'Fusion-Strike/Musharna'),
  (582660, 'Fusion-Strike/Palossand'),
  (582777, 'Fusion-Strike/Pancham'),
  (582035, 'Fusion-Strike/Pansage'),
  (582171, 'Fusion-Strike/Pansear'),
  (582059, 'Fusion-Strike/Phantump'),
  (582481, 'Fusion-Strike/Plusle'),
  (582712, 'Fusion-Strike/Primeape'),
  (582487, 'Fusion-Strike/Rotom'),
  (582791, 'Fusion-Strike/Sharpedo'),
  (582032, 'Fusion-Strike/Shroomish'),
  (582649, 'Fusion-Strike/Sigilyph'),
  (582036, 'Fusion-Strike/Simisage'),
  (582172, 'Fusion-Strike/Simisear'),
  (582181, 'Fusion-Strike/Sizzlipede-V2'),
  (582870, 'Fusion-Strike/Sliggoo'),
  (582944, 'Fusion-Strike/Smeargle'),
  (582615, 'Fusion-Strike/Snubbull'),
  (582778, 'Fusion-Strike/Stufful'),
  (582498, 'Fusion-Strike/Toxel-V1'),
  (582499, 'Fusion-Strike/Toxel-V2'),
  (582501, 'Fusion-Strike/Toxtricity-V2'),
  (582796, 'Fusion-Strike/Trubbish'),
  (582488, 'Fusion-Strike/Tynamo'),
  (582786, 'Fusion-Strike/Tyranitar-V'),
  (582056, 'Fusion-Strike/Virizion'),
  (582163, 'Fusion-Strike/Vulpix-V2'),
  (539293, 'Shining-Fates/Cramorant-V'),
  (703188, 'SV-Black-Star-Promos/Cyclizar-ex-V1-SVPen018'),
  (690962, 'SV-Black-Star-Promos/Fuecoco-SVPen002'),
  (701130, 'SV-Black-Star-Promos/Mimikyu-ex-V1-SVPen004'),
  (770948, 'SV-Black-Star-Promos/Pecharunt-V1-SFA129'),
  (703195, 'SV-Black-Star-Promos/Pikachu-V1-SVPen027'),
  (690961, 'SV-Black-Star-Promos/Sprigatito-SVPen001'),
  (703193, 'SV-Black-Star-Promos/Tinkatink-SVPen025')
), cambiate as (
    update public.set_carte s
       set cardmarket_url = 'https://www.cardmarket.com/it/Pokemon/Products/Singles/' || v.pagina,
           aggiornato_il = now()
      from verificate v
     where s.cardmarket_id = v.cardmarket_id and s.codice is null and s.cardmarket_url is null
       and not exists (select 1 from public.set_carte x
                       where x.cardmarket_url = 'https://www.cardmarket.com/it/Pokemon/Products/Singles/' || v.pagina)
    returning s.sigla, s.numero, s.variante, s.cardmarket_url
)
insert into public.pulizia_pagine_178 (sigla, numero, variante, pagina)
select sigla, numero, variante, cardmarket_url from cambiate
on conflict do nothing;

commit;

-- Controllo (non cambia niente): quante righe del catalogo hanno preso una pagina, e quante pagine
select count(*) as righe, count(distinct pagina) as pagine from public.pulizia_pagine_178;

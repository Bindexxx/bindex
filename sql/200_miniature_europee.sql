-- ============================================================================
-- 200 (25/12/2026) — LE FOTO DELLE CARTE EUROPEE CHE NON L'AVEVANO: 2520 carte su 2591
--
-- Scrive l'indirizzo della foto su 2652 righe vuote del catalogo. Nessuna foto viene copiata: come per le altre, il catalogo
-- tiene l'indirizzo e il sito la mostra passando da images.weserv.nl.
--
-- DA DOVE: TCGdex, la fonte delle foto che ci sono già; per le carte che TCGdex non ha, l'archivio pubblico di pokemontcg.io e
-- il suo successore (images.scrydex.com): promo MEP, energie, McDonald's, Trainer Kit, carte H di Aquapolis e Skyridge, Unown,
-- serie Classic. Le ristampe (mazzi mondiali, Prize Pack, Battle Academy) prendono la foto della carta d'origine, letta dal
-- codice, come faceva la 136. Ogni indirizzo è stato aperto il 25/12/2026; che ogni ristampa sia la carta della sua origine lo
-- dice l'elenco dei prodotti di Cardmarket.
--
-- CORREGGE:
--   · Base Set 2: 130 righe mostravano le foto di un altro gioco (nella 134 la cartella di TCGdex era quella sbagliata);
--   · 178 righe con foto di TCGdex che non si caricano (quasi tutte promo SM, SWSH e MEP): prendono quelle dell'altro archivio.
--     Resta com'è la promo HGSS18, che non c'è da nessuna parte;
--   · 8 ristampe che mostravano un'altra carta, perché su Cardmarket il codice è scritto male: PPS2 127, PPS6 48, PPS7 63 e
--     64, PPS9 99, WCD06 51, WCD22 22 e 77. Il codice resta quello di Cardmarket.
--
-- E _catalogo_impara: quando il gruppo aggiunge una carta, la sua foto prende il posto di quella di TCGdex. Adesso anche di
-- quelle dei due archivi. Nella funzione non cambia altro.
--
-- Non tocca le foto messe dal gruppo, né le carte del gruppo. Le foto di prima restano in archivio.pulizia_200 (schema senza
-- permessi per gli utenti, come per la 153). Ritorno indietro: 200_miniature_europee_ROLLBACK.sql, prima di quello della 199.
-- ============================================================================

begin;

-- 1. Già lanciato? C'è la 199?
do $$
begin
    if to_regclass('archivio.pulizia_200') is not null then
        raise exception '200: è già stato lanciato: non cambia niente';
    end if;
    if to_regclass('public.pulizia_199') is null then
        raise exception '200: prima va lanciata la 199: non cambia niente';
    end if;
end $$;

-- 2. L'indirizzo di una foto: # è il numero della carta, "cifre" quante ne vuole almeno
create or replace function pg_temp.foto_200(p_da text, p_dove text, p_cifre integer, p_numero integer) returns text
language sql immutable as $f$
    select replace(case p_da when 'T' then 'https://assets.tcgdex.net/en/' || p_dove || '/low.webp'
                             when 'P' then 'https://images.pokemontcg.io/' || p_dove || '.png'
                             when 'S' then 'https://images.scrydex.com/pokemon/' || p_dove || '/small' end,
                   '#', lpad(p_numero::text, greatest(p_cifre, length(p_numero::text)), '0'))
$f$;

-- 3. Le righe da scrivere, con la foto di prima
create schema if not exists archivio;
create table archivio.pulizia_200 (sigla text not null, numero integer not null, variante text not null,
    prima text, dopo text not null, motivo text not null, primary key (sigla, numero, variante));
alter table archivio.pulizia_200 enable row level security;
comment on table archivio.pulizia_200 is 'Foto di set_carte prima della sql/200: serve al suo rollback.';

insert into archivio.pulizia_200 (sigla, numero, variante, prima, dopo, motivo)
with
-- dove stanno le foto di ogni set. "suoi": le carte del set che non hanno la foto la prendono da qui; gli altri servono alle ristampe
cartelle(sigla, da, dove, cifre, suoi) as (values
    ('UNM', 'T', 'sm/sm11/#', 1, true), ('UNB', 'T', 'sm/sm10/#', 1, true), ('TEU', 'T', 'sm/sm9/#', 1, true), ('FLI', 'T', 'sm/sm6/#', 1, true),
    ('LC', 'T', 'lc/lc/#', 1, true), ('PLB', 'T', 'bw/bw10/#', 1, true), ('NVI', 'T', 'bw/bw3/#', 1, true), ('DEX', 'T', 'bw/bw5/#', 1, true),
    ('NXD', 'T', 'bw/bw4/#', 1, true), ('KSS', 'T', 'xy/xy0/#', 1, true),
    ('AQ-H', 'P', 'ecard2/H#', 1, true), ('SK-H', 'P', 'ecard3/H#', 1, true),
    ('TK1A', 'P', 'tk1a/#', 1, true), ('TK1O', 'P', 'tk1b/#', 1, true), ('TK2P', 'P', 'tk2a/#', 1, true), ('TK2M', 'P', 'tk2b/#', 1, true),
    ('MCD11', 'P', 'mcd11/#', 1, true), ('MCD12', 'P', 'mcd12/#', 1, true), ('MCD16', 'P', 'mcd16/#', 1, true), ('MCD19', 'P', 'mcd19/#', 1, true),
    ('MCD21', 'P', 'mcd21/#', 1, true), ('MCD22', 'P', 'mcd22/#', 1, true),
    ('MCD14', 'S', 'mcd14-#', 1, true), ('MCD15', 'S', 'mcd15-#', 1, true), ('MCD17', 'S', 'mcd17-#', 1, true), ('MCD18', 'S', 'mcd18-#', 1, true),
    ('MCD23', 'S', 'mcd23-#', 1, true), ('MCD24', 'S', 'mcd24-#', 1, true),
    ('SVE', 'S', 'sve-#', 1, true), ('MEE', 'S', 'mee-#', 1, true), ('MEP', 'S', 'mep-#', 1, true),
    ('TK3M', 'S', 'tk3a-#', 1, true), ('TK3L', 'S', 'tk3b-#', 1, true), ('TK4R', 'S', 'tk4a-#', 1, true), ('TK4G', 'S', 'tk4b-#', 1, true),
    ('TK6S', 'S', 'tk6a-#', 1, true), ('TK6N', 'S', 'tk6b-#', 1, true), ('TK7B', 'S', 'tk7a-#', 1, true), ('TK7A', 'S', 'tk7b-#', 1, true),
    ('TK8O', 'S', 'tk8a-#', 1, true), ('TK8A', 'S', 'tk8b-#', 1, true), ('TK9S', 'S', 'tk9a-#', 1, true), ('TK9P', 'S', 'tk9b-#', 1, true),
    ('TK10L', 'S', 'tk10a-#', 1, true), ('TK10A', 'S', 'tk10b-#', 1, true),
    ('RS', 'T', 'ex/ex1/#', 1, false), ('HL', 'T', 'ex/ex5/#', 1, false), ('RG', 'T', 'ex/ex6/#', 1, false), ('TRR', 'T', 'ex/ex7/#', 1, false),
    ('PK', 'T', 'ex/ex16/#', 1, false), ('P2', 'T', 'pop/pop2/#', 1, false), ('P6', 'T', 'pop/pop6/#', 1, false), ('P7', 'T', 'pop/pop7/#', 1, false),
    ('DP', 'T', 'dp/dp1/#', 1, false), ('SF', 'T', 'dp/dp7/#', 1, false), ('DPP', 'T', 'dp/dpp/DP#', 2, false), ('SV', 'T', 'pl/pl3/#', 1, false),
    ('COL', 'T', 'col/col1/#', 1, false), ('EP', 'T', 'bw/bw2/#', 1, false), ('LTR', 'T', 'bw/bw11/#', 1, false), ('BWP', 'T', 'bw/bwp/BW#', 2, false),
    ('XY', 'T', 'xy/xy1/#', 1, false), ('GEN-RC', 'T', 'xy/g1/RC#', 1, false), ('XYP', 'T', 'xy/xyp/XY#', 2, false),
    ('SUM', 'T', 'sm/sm1/#', 1, false), ('BUS', 'T', 'sm/sm3/#', 1, false), ('UPR', 'T', 'sm/sm5/#', 1, false), ('DRM', 'T', 'sm/sm75/#', 1, false),
    ('LOT', 'T', 'sm/sm8/#', 1, false), ('HIF', 'T', 'sm/sm115/#', 1, false), ('SMP', 'T', 'sm/smp/SM#', 2, false),
    ('SWSHP', 'T', 'swsh/swshp/SWSH#', 3, false), ('EVS', 'T', 'swsh/swsh7/#', 1, false), ('FST', 'T', 'swsh/swsh8/#', 1, false),
    ('BRS', 'T', 'swsh/swsh9/#', 3, false), ('SVI', 'T', 'sv/sv01/#', 3, false), ('PAL', 'T', 'sv/sv02/#', 3, false), ('MEW', 'T', 'sv/sv03.5/#', 3, false),
    ('PAR', 'T', 'sv/sv04/#', 3, false), ('TEF', 'T', 'sv/sv05/#', 3, false), ('TWM', 'T', 'sv/sv06/#', 3, false), ('SFA', 'T', 'sv/sv06.5/#', 3, false),
    ('SCR', 'T', 'sv/sv07/#', 3, false), ('SSP', 'T', 'sv/sv08/#', 3, false), ('PRE', 'T', 'sv/sv08.5/#', 3, false), ('JTG', 'T', 'sv/sv09/#', 3, false),
    ('DRI', 'T', 'sv/sv10/#', 3, false), ('BLK', 'T', 'sv/sv10.5b/#', 3, false), ('WHT', 'T', 'sv/sv10.5w/#', 3, false), ('POR', 'T', 'me/me03/#', 3, false)
),
-- le carte che negli archivi hanno un numero loro
speciali(sigla, numero, foto) as (
    select '30C-CC', i::integer, 'https://images.scrydex.com/pokemon/me55c-' || k || '/small'
      from unnest(string_to_array('4 5 11 11g 18 19 25 33 41 43 47 50 57 58 69 85 89 94 99 100 101 106p 106m 106 108 114 123 138 149 203', ' ')) with ordinality as x(k, i)
    union all
    select 'CEL-CC', i::integer, 'https://images.pokemontcg.io/cel25c/' || k || '.png'
      from unnest(string_to_array('2_A 4_A 15_A 73_A 8_A 15_B 15_C 24_A 20_A 66_A 9_A 86_A 88_A 93_A 17_A 15_D 109_A 145_A 107_A 113_A 114_A 54_A 97_A 76_A 60_A', ' ')) with ordinality as x(k, i)
    union all
    select 'EXU', i::integer, 'https://images.pokemontcg.io/ex10/' || k || '.png'
      from unnest(string_to_array('! question A B C D E F G H I J K L M N O P Q R S T U V W X Y Z', ' ')) with ordinality as x(k, i)
    union all
    select 'XYA', numero, 'https://images.pokemontcg.io/' || k || '.png'
      from (values (24, 'xy4/24a'), (28, 'g1/28a'), (54, 'xy10/54a'), (55, 'xy3/55a'), (92, 'xy6/92a'), (107, 'xy9/107a')) as x(numero, k)
    union all
    select 'TK5', 50, 'https://images.scrydex.com/pokemon/tk5a-20/small'
),
-- le foto di TCGdex che non si caricano (il 25/12 sono state provate una per una, circa 18 mila) e quella che prende il loro posto
rotte(vecchia, nuova) as (
    select pg_temp.foto_200('T', r.dove, r.cifre, n), pg_temp.foto_200(r.da, r.altra, r.altre_cifre, n)
      from (values
        ('ex/ex7/#', 1, 'P', 'ex7/#', 1, '{88}'::integer[]),
        ('pop/pop6/#', 1, 'P', 'pop6/#', 1, '{13,17}'),
        ('hgss/hgssp/HGSS#', 2, 'P', 'hsp/HGSS#', 2, '{17,19,20,21,22,23,24,25}'),
        ('bw/bwp/BW#', 2, 'P', 'bwp/BW#', 2, '{4,5,96}'),
        ('xy/xyp/XY#', 2, 'P', 'xyp/XY#', 2, '{39,46,68}'),
        ('xy/dc1/#', 1, 'P', 'dc1/#', 1, '{1}'),
        ('xy/g1/#', 1, 'P', 'g1/#', 1, '{19}'),
        ('xy/xy10/#', 1, 'P', 'xy10/#', 1, '{79}'),
        ('sm/sm2/#', 1, 'P', 'sm2/#', 1, '{143}'),
        ('sm/sm3/#', 1, 'P', 'sm3/#', 1, '{165}'),
        ('sm/sm35/#', 1, 'P', 'sm35/#', 1, '{25,46}'),
        ('sm/sm6/#', 1, 'P', 'sm6/#', 1, '{82,90,122,126,134,140}'),
        ('sm/smp/SM#', 2, 'P', 'smp/SM#', 2, '{89,90,93,125,135,136,144,146,147,155,156,167,168,169,170,179,180,181,182,183,184,185,186,188,189,191,192,193,194,195,196,197,198,199,200,218,219,220,221,222,223,224,225,226,227,228,230,231,232,233,234,235,236,237,238,239,240,241,242,243,244,245,246,247,248}'),
        ('swsh/swsh6/#', 1, 'P', 'swsh6/#', 1, '{181}'),
        ('swsh/cel25/#', 1, 'P', 'cel25/#', 1, '{25}'),
        ('swsh/swshp/SWSH#', 3, 'P', 'swshp/SWSH#', 3, '{74,75,177,251,282,287,288,289,290,292,302,303,304,305,306,307}'),
        ('swsh/swshp/SWSH#', 3, 'S', 'swshp-SWSH#', 3, '{299,301}'),
        ('sv/svp/#', 3, 'S', 'svp-#', 1, '{85,102,190,208,209,210,219,220,221,222,223}'),
        ('sv/sv10/#', 3, 'P', 'sv10/#', 1, '{28}'),
        ('me/mep/#', 3, 'S', 'mep-#', 1, '{34,35,36,46,47,48,49,50,55,56,57,58,59,60,61,62,63,64,65,66,67,68,70,71,74,76,77,78,80,81,84,85,86,88}')
      ) as r(dove, cifre, da, altra, altre_cifre, numeri), unnest(r.numeri) as n
),
-- le carte europee senza nessuna foto, su nessuna versione
vuote as (
    select c.sigla, c.numero from public.set_carte c join public.set_espansioni e using (sigla)
     where e.lingua = 'INT' group by c.sigla, c.numero having bool_and(c.immagine is null)
),
-- RISTAMPE. Le sigle che Cardmarket scrive in un altro modo
altre_sigle(scritta, sigla) as (values
    ('STF', 'SF'), ('CL', 'COL'), ('EPO', 'EP'), ('FL', 'RG'), ('SM', 'SMP'), ('SWSH', 'SWSHP'), ('BW', 'BWP'), ('XYPR', 'XYP'), ('DPPR', 'DPP'),
    ('POP2', 'P2'), ('POP6', 'P6'), ('POP7', 'P7'), ('GENRC', 'GEN-RC')
),
-- le energie: il codice dice solo il set (o niente), il numero lo dà il tipo. "prima" è il numero prima della fila
energie(mazzo, codice, sigla, prima, tipi) as (values
    ('^WCD', 'RS', 'RS', 103, '{Erba,Lotta,Acqua,Psiche,Fuoco,Lampo}'::text[]),
    ('^WCD', 'DP', 'DP', 122, '{Erba,Fuoco,Acqua,Lampo,Psiche,Lotta,Oscurità,Metallo}'),
    ('^WCD', 'CL', 'COL', 87, '{Erba,Fuoco,Acqua,Lampo,Psiche,Lotta,Oscurità,Metallo}'),
    ('^WCD', 'XY', 'XY', 131, '{Erba,Fuoco,Acqua,Lampo,Psiche,Lotta,Oscurità,Metallo,Folletto}'),
    ('^WCD', 'SUM', 'SUM', 163, '{Erba,Fuoco,Acqua,Lampo,Psiche,Lotta,Oscurità,Metallo,Folletto}'),
    ('^PPS3$', '', 'SVE', 0, '{Erba,Fuoco,Acqua,Lampo,Psico,Lotta,Oscurità,Metallo}'),
    ('^BA20$', null, 'SUM', 163, '{Erba,Fuoco,Acqua,Lampo,Psiche,Lotta,Oscurità,Metallo,Folletto}')
),
-- dove il codice manca o su Cardmarket è scritto male (stesso prodotto, per l'elenco di Cardmarket)
giuste(sigla, numero, da, n) as (values
    ('PPS2', 127, 'EVS', 82), ('PPS6', 48, 'SFA', 39), ('PPS7', 63, 'SFA', 57), ('PPS7', 64, 'SFA', 57), ('PPS9', 98, 'POR', 86), ('PPS9', 99, 'POR', 86),
    ('WCD06', 51, 'HL', 85), ('WCD09', 10, 'DPP', 18), ('WCD22', 22, 'BRS', 135), ('WCD22', 77, 'FST', 237),
    ('BA22', 19, 'FST', 171), ('BA22', 27, 'FST', 30), ('BA22', 43, 'FST', 30)
),
-- la carta d'origine di ogni ristampa: la correzione, poi il codice, poi il tipo di energia
origini as (
    select c.sigla, c.numero, c.nome,
           coalesce(g.da, a.sigla, x.scritta, e.sigla) as da,
           coalesce(g.n, x.n, e.prima + array_position(e.tipi, t.tipo)) as n
      from public.set_carte c
      left join giuste g on g.sigla = c.sigla and g.numero = c.numero
      left join lateral (select m[1] as scritta, m[2]::integer as n
                           from regexp_match(c.codice, '^(GENRC|[A-Z0-9]+(?= ))\s?([0-9]+)$') as m) x on true
      left join altre_sigle a on a.scritta = x.scritta
      left join lateral (select (regexp_match(c.nome, '^Energia (?:base )?(\S+)$'))[1] as tipo) t on true
      left join energie e on x.scritta is null and t.tipo = any (e.tipi) and c.sigla ~ e.mazzo
                         and (e.codice is null or e.codice = coalesce(c.codice, ''))
     where c.sigla ~ '^(WCD|PPS|BA2|BOO)'
),
-- nelle Battle Academy il codice può essere solo il posto nel mazzo: vale l'origine della stessa carta con un altro posto
origini_ba as (
    select o.sigla, o.numero, coalesce(o.da, s.da) as da, coalesce(o.n, s.n) as n
      from origini o
      left join (select sigla, nome, min(da) as da, min(n) as n from origini
                  where sigla ~ '^BA' and da is not null and n is not null
                  group by sigla, nome having count(distinct (da, n)) = 1) s
        on o.n is null and s.sigla = o.sigla and s.nome = o.nome
),
foto_ristampe as (
    select o.sigla, o.numero, pg_temp.foto_200(k.da, k.dove, k.cifre, o.n) as foto
      from origini_ba o join cartelle k on k.sigla = o.da
     where o.n is not null
),
-- o la foto della stessa carta, che il gruppo ha già
foto_mazzo as (
    select sigla, nome, min(immagine) as foto from public.set_carte
     where sigla ~ '^BA2' and immagine like 'https://%.supabase.co/%' group by sigla, nome
),
nuove(sigla, numero, variante, prima, dopo, motivo) as (
    select c.sigla, c.numero, c.variante, c.immagine,
           coalesce(s.foto, pg_temp.foto_200(k.da, k.dove, k.cifre, c.numero), r.foto, m.foto), 'vuota'
      from public.set_carte c
      join vuote v using (sigla, numero)
      left join speciali s on s.sigla = c.sigla and s.numero = c.numero
      left join cartelle k on k.sigla = c.sigla and k.suoi
      left join foto_ristampe r on r.sigla = c.sigla and r.numero = c.numero
      left join foto_mazzo m on m.sigla = c.sigla and m.nome = c.nome
    union all
    select c.sigla, c.numero, c.variante, c.immagine, pg_temp.foto_200('T', 'base/base4/#', 1, c.numero), 'Base Set 2'
      from public.set_carte c
     where c.sigla = 'B2' and c.immagine like 'https://assets.tcgdex.net/en/tcgp/B2/%'
    union all
    select c.sigla, c.numero, c.variante, c.immagine, r.foto, 'un''altra carta'
      from public.set_carte c
      join giuste g using (sigla, numero)
      join foto_ristampe r using (sigla, numero)
     where c.immagine like 'https://assets.tcgdex.net/%' and c.immagine <> r.foto
    union all
    select c.sigla, c.numero, c.variante, c.immagine, c.immagine, 'non si caricava'
      from public.set_carte c join rotte r on r.vecchia = c.immagine
     where (c.sigla, c.numero) not in (select sigla, numero from giuste)
)
select n.sigla, n.numero, n.variante, n.prima, coalesce(r.nuova, n.dopo), n.motivo
  from nuove n left join rotte r on r.vecchia = n.dopo
 where n.dopo is not null;

-- 4. Le foto
update public.set_carte s
   set immagine = p.dopo, aggiornato_il = now()
  from archivio.pulizia_200 p
 where (p.sigla, p.numero, p.variante) = (s.sigla, s.numero, s.variante);

-- 5. La foto del gruppo prende il posto anche di queste: nella funzione cambia solo l'elenco degli indirizzi
do $$
declare
    v_def   text := replace(pg_get_functiondef('public._catalogo_impara(text,text,text,text)'::regprocedure), chr(13), '');
    v_prima text := 'like ''https://assets.tcgdex.net/%''';
    v_dopo  text := '~ ''^https://(assets\.tcgdex\.net|images\.pokemontcg\.io|images\.scrydex\.com)/''';
begin
    if length(v_def) - length(replace(v_def, v_prima, '')) <> 3 * length(v_prima) then
        raise exception '200: _catalogo_impara non è quella della 137: non cambia niente';
    end if;
    execute replace(v_def, v_prima, v_dopo);
end $$;

commit;

-- Controllo (non cambia niente). Atteso: 2520 · 2652 · 130 · 178 · 8 · 71 (BA22 19, BA24 1, DET 1, PPS1 16, PPS2 8, WCD11 6,
-- WCD22 4, WCD24 2, WCD25 14) · sì. Le prime due possono essere più basse di qualche unità se intanto il gruppo ha aggiunto carte
with p as (
    select * from archivio.pulizia_200
), senza as (
    select c.sigla, c.numero from public.set_carte c join public.set_espansioni e using (sigla)
     where e.lingua = 'INT' group by c.sigla, c.numero having bool_and(c.immagine is null)
)
select 1 as n, 'carte che ora hanno la foto' as voce, count(distinct (sigla, numero))::text as valore from p where motivo = 'vuota'
union all select 2, 'righe scritte', count(*)::text from p where motivo = 'vuota'
union all select 3, 'righe di Base Set 2 con la foto giusta', count(*)::text from p where motivo = 'Base Set 2'
union all select 4, 'righe con una foto che non si caricava', count(*)::text from p where motivo = 'non si caricava'
union all select 5, 'ristampe che mostravano un''altra carta', count(*)::text from p where motivo = 'un''altra carta'
union all select 6, 'carte europee ancora senza foto', sum(q)::text || ': ' || string_agg(sigla || ' ' || q, ', ' order by sigla)
            from (select sigla, count(*) as q from senza group by sigla) x
union all select 7, 'la foto del gruppo prende il posto di queste', case when pg_get_functiondef('public._catalogo_impara(text,text,text,text)'::regprocedure) ~ 'scrydex' then 'sì' else 'no' end
order by n;

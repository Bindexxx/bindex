-- 192 (18/12/2026): le rarità delle espansioni asiatiche arrivano dal catalogo come codici
-- ("rare_c_c", "rare_sr_c", "RR", "K"...). Bindex le vuole con i nomi inglesi che usa già
-- (Common, Double rare, Ultra Rare...), perché l'anello delle carte (ui/rarita.ui.js) si calcola da
-- quelle parole: "rare_c_c" verrebbe letta come "rara".
-- Lo stesso codice cambia significato con l'epoca, quindi la traduzione è per epoca:
--   SV   = Scarlatto e Violetto e Mega (sigle che iniziano con SV o M)
--   SWSH = Spada e Scudo (sigle che iniziano con S, tranne SV e SM)
--   SM   = Sole e Luna (sigle che iniziano con SM)
-- Un codice che non è in tabella resta vuoto (meglio vuota che sbagliata).
-- CP6@KOR resta vuota: nel catalogo ha rarità spostate (Seel "RR", Mewtwo EX "C").
-- Le espansioni senza "@" (inglesi e italiane) restano come prima: la rarità del catalogo così com'è.
-- Fa tre cose: tabella + funzione di traduzione, traduce le 3.376 rarità messe dal giro 3 (copia di
-- sicurezza in rarita_prima_192), e la copia notturna (catalogo_copia_applica) traduce da ora in poi.

-- 1. tabella delle traduzioni
create table if not exists public.catalogo_rarita_traduzioni (
    epoca  text not null,          -- 'SV', 'SWSH', 'SM' oppure '*' (tutte)
    codice text not null,          -- minuscolo, senza "rare_", senza "_c" finale
    rarita text,                   -- nome usato in Bindex; null = lasciare vuota
    primary key (epoca, codice)
);
alter table public.catalogo_rarita_traduzioni enable row level security;

insert into public.catalogo_rarita_traduzioni (epoca, codice, rarita) values
    ('*',    'c',                    'Common'),
    ('*',    'common',               'Common'),
    ('*',    'u',                    'Uncommon'),
    ('*',    'uncommon',             'Uncommon'),
    ('*',    'r',                    'Rare'),
    ('*',    'rare',                 'Rare'),
    ('*',    'promo',                'Promo'),
    ('*',    'sr',                   'Ultra Rare'),
    ('*',    's',                    'Shiny rare'),
    ('*',    'ssr',                  'Shiny Ultra Rare'),
    ('*',    'k',                    'Radiant Rare'),
    ('*',    'secret rare',          'Secret Rare'),
    ('*',    'hyper rare',           'Hyper rare'),
    ('*',    'ar',                   'Illustration rare'),          -- anche S12A (VSTAR Universe)
    ('*',    'sar',                  'Special illustration rare'),
    ('SV',   'rr',                   'Double rare'),
    ('SV',   'ur',                   'Hyper rare'),
    ('SV',   'mur',                  'Mega Hyper Rare'),
    ('SWSH', 'rr',                   'Holo Rare V'),
    ('SWSH', 'rrr',                  'Holo Rare VMAX'),   -- VSTAR/V ASTRO e V-UNION decisi dal nome
    ('SWSH', 'triple rare',          'Holo Rare VMAX'),
    ('SWSH', 'hr',                   'Secret Rare'),
    ('SWSH', 'ur',                   'Secret Rare'),
    ('SWSH', 'chr',                  'Holo Rare'),
    ('SWSH', 'csr',                  'Ultra Rare'),
    ('SWSH', 'character super rare', 'Ultra Rare'),
    ('SM',   'rr',                   'Ultra Rare'),
    ('SM',   'hr',                   'Secret Rare'),
    ('SM',   'hyper rare',           'Secret Rare'),
    ('SM',   'ur',                   'Secret Rare'),
    ('SM',   'tr',                   null)
on conflict (epoca, codice) do update set rarita = excluded.rarita;

-- 2. funzione di traduzione
create or replace function public.catalogo_rarita_bindex(p_sigla text, p_rarita text, p_nome text)
returns text
language plpgsql
stable
set search_path to 'public'
as $f$
declare
    base text := upper(split_part(coalesce(p_sigla, ''), '@', 1));
    t text := lower(trim(coalesce(p_rarita, '')));
    ep text;
    ris text;
begin
    if t = '' then return null; end if;
    -- espansioni inglesi/italiane: come prima
    if position('@' in coalesce(p_sigla, '')) = 0 then return nullif(trim(p_rarita), ''); end if;
    if upper(p_sigla) = 'CP6@KOR' then return null; end if;

    ep := case when base ~ '^SM' then 'SM'
               when base ~ '^(SV|M)' then 'SV'
               when base ~ '^S' then 'SWSH' end;
    if ep is null then return null; end if;

    t := regexp_replace(t, '^rare_', '');
    t := regexp_replace(t, '_(c|2)$', '');

    if ep = 'SWSH' and t in ('rrr', 'triple rare', 'rr') then
        if p_nome ~* 'v-union' then return 'Holo Rare V'; end if;
        if p_nome ~* '(vstar|v astro)' then return 'Holo Rare VSTAR'; end if;
        if t <> 'rr' and p_nome ~* 'vmax' then return 'Holo Rare VMAX'; end if;
    end if;

    select x.rarita into ris from public.catalogo_rarita_traduzioni x where x.epoca = ep and x.codice = t;
    if found then return ris; end if;
    select x.rarita into ris from public.catalogo_rarita_traduzioni x where x.epoca = '*' and x.codice = t;
    return ris;
end;
$f$;

-- 3. copia di sicurezza e traduzione delle rarità messe stanotte (giro 3)
create table if not exists public.rarita_prima_192 as
select s.sigla, s.numero, s.variante, s.rarita
  from public.set_carte s
  join public.catalogo_copia_registro r on (r.sigla, r.numero, r.variante) = (s.sigla, s.numero, s.variante)
 where r.giro = 3 and r.prima ? 'rarita';
alter table public.rarita_prima_192 enable row level security;

update public.set_carte s
   set rarita = public.catalogo_rarita_bindex(s.sigla, p.rarita, s.nome),
       aggiornato_il = now()
  from public.rarita_prima_192 p
 where (p.sigla, p.numero, p.variante) = (s.sigla, s.numero, s.variante)
   and s.rarita is not distinct from p.rarita;

-- 4. la copia notturna traduce (due righe di catalogo_copia_applica)
do $$
declare
    d text := pg_get_functiondef('public.catalogo_copia_applica(bigint)'::regprocedure);
    a1 text := 'select c.sigla, c.numero, c.variante, c.nome, c.rarita, c.immagine';
    b1 text := 'select c.sigla, c.numero, c.variante, c.nome, public.catalogo_rarita_bindex(c.sigla, c.rarita, c.nome), c.immagine';
    a2 text := 'case when b.rarita is null then nullif(trim(c.rarita), '''') end as rarita_nuova';
    b2 text := 'case when b.rarita is null then public.catalogo_rarita_bindex(c.sigla, c.rarita, b.nome) end as rarita_nuova';
begin
    if (length(d) - length(replace(d, a1, ''))) / length(a1) <> 1 then raise exception '192: riga 1 non trovata una volta sola'; end if;
    if (length(d) - length(replace(d, a2, ''))) / length(a2) <> 1 then raise exception '192: riga 2 non trovata una volta sola'; end if;
    execute replace(replace(d, a1, b1), a2, b2);
end $$;

-- verifica
select coalesce(rarita, '(vuota)') as rarita, count(*) as carte
  from public.set_carte s
 where exists (select 1 from public.rarita_prima_192 p where (p.sigla, p.numero, p.variante) = (s.sigla, s.numero, s.variante))
 group by 1 order by 2 desc;

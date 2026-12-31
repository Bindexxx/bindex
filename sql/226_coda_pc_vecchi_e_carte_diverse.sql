-- 226 (31/12/2026): niente carte ai PC con l'estensione vecchia, e copie sommate solo alla stessa carta.
--
--  1. PC con l'estensione vecchia. Quando esce una versione nuova, quella vecchia si rifiuta di salvare ma continuava a prendere
--     le carte dalla coda, anche quelle degli altri: le leggeva, non le salvava e al terzo giro finivano tra le «Carte con
--     problemi» («scrittura fallita»). Ora la coda non dà carte a un PC con una versione più vecchia di quella pubblicata:
--     restano in coda per un PC aggiornato. Appena il PC si aggiorna le riceve di nuovo.
--     La versione pubblicata il database la legge da solo dal sito (releases/latest-version.txt), ogni volta che una carta torna
--     indietro senza essere salvata: a ogni uscita non c'è niente da fare. Se un'uscita viene ritirata se ne accorge entro
--     mezz'ora, perché richiede anche quando ferma un PC. Un PC che il database non conosce lavora come prima.
--     pc_bill_acceso (sql/222): con l'estensione vecchia il PC di Bill risulta spento, perché non può lavorare.
--  2. Carte diverse con lo stesso codice. Le copie si sommavano alla carta con lo stesso codice (sql/170), ma il codice da solo
--     non basta: le My First Battle hanno tutte «MFB», le versioni speciali (xPRE, xASC, Gem Pack, Prize Pack V1 e V2) hanno
--     quello delle altre versioni. Ora si sommano solo se anche la pagina di Cardmarket è la stessa. Se una delle due non ha la
--     pagina decide il codice, e quando il codice non ha un numero («MFB») deve essere uguale anche il nome.
--
-- Non cambia le carte già salvate: quelle sommate per errore restano come sono.
-- Non serve una versione nuova dell'estensione né del sito. Si può lanciare quando si vuole.
-- Ritorno indietro: 226_coda_pc_vecchi_e_carte_diverse_ROLLBACK.sql

begin;

do $do$
begin
  if to_regclass('public.versione_estensione') is not null then
    raise exception '226: è già stato lanciato: non cambia niente';
  end if;
end
$do$;

-- ── 1. I PC con l'estensione vecchia ──────────────────────────────────────────

create table public.versione_estensione (
    unica boolean primary key default true check (unica),
    versione text not null,
    letta_il timestamptz not null default now(),
    richiesta bigint,
    chiesta_il timestamptz
);
comment on table public.versione_estensione is 'La versione dell''estensione pubblicata sul sito (sql/226), una riga sola. La scrivono _versione_pubblicata e _versione_pubblicata_chiedi.';
alter table public.versione_estensione enable row level security;
revoke all on public.versione_estensione from public, anon, authenticated;
insert into public.versione_estensione (versione) values ('5.87'); -- quella pubblicata oggi

-- '5.87' → {5,87}: si confronta numero per numero (5.9 viene prima di 5.10)
create function public._versione_numeri(p_versione text)
 returns integer[]
 language sql
 immutable
 set search_path to 'public'
as $function$
    select case when btrim(p_versione, E' \t\r\n') ~ '^[0-9]{1,6}(\.[0-9]{1,6}){0,3}$' then string_to_array(btrim(p_versione, E' \t\r\n'), '.')::integer[] end;
$function$;
revoke all on function public._versione_numeri(text) from public, anon, authenticated;

-- Chiede al sito la versione pubblicata, se non lo ha appena fatto. La risposta arriva dopo un paio di secondi.
create function public._versione_pubblicata_chiedi(p_non_prima_di interval default '1 minute')
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
    update versione_estensione
       set chiesta_il = now(),
           richiesta = net.http_get('https://bindexxx.github.io/bindex/releases/latest-version.txt?t=' || floor(extract(epoch from now()))::bigint, timeout_milliseconds := 10000)
     where chiesta_il is null or chiesta_il < now() - p_non_prima_di;
exception when others then
    raise warning '[coda] versione pubblicata non chiesta: %', sqlerrm; -- la coda va avanti con quella che si sapeva
end;
$function$;
revoke all on function public._versione_pubblicata_chiedi(interval) from public, anon, authenticated;

-- La versione pubblicata, con l'ultima risposta del sito se nel frattempo è arrivata.
create function public._versione_pubblicata()
 returns text
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
    v_versione text;
    v_richiesta bigint;
    r record;
begin
    select versione, richiesta into v_versione, v_richiesta from versione_estensione;
    if v_richiesta is null then return v_versione; end if;
    begin
        select status_code, content into r from net._http_response where id = v_richiesta;
        if found then
            if r.status_code = 200 and _versione_numeri(r.content) is not null then
                v_versione := btrim(r.content, E' \t\r\n');
            end if;
            update versione_estensione set versione = v_versione, letta_il = now(), richiesta = null where richiesta = v_richiesta;
        end if;
    exception when others then
        raise warning '[coda] versione pubblicata non letta: %', sqlerrm;
    end;
    return v_versione;
end;
$function$;
revoke all on function public._versione_pubblicata() from public, anon, authenticated;

-- Vero se il PC di chi chiama ha un'estensione più vecchia di quella pubblicata. Un PC sconosciuto non è vecchio.
create function public._pc_da_aggiornare(p_dispositivo text)
 returns boolean
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
    v_pubblicata integer[] := _versione_numeri(_versione_pubblicata());
begin
    return coalesce((select _versione_numeri(d.versione) < v_pubblicata from dispositivi_estensione d
                      where d.owner_id = auth.uid() and d.dispositivo = left(btrim(p_dispositivo), 60)), false);
end;
$function$;
revoke all on function public._pc_da_aggiornare(text) from public, anon, authenticated;

create or replace function public.pc_bill_acceso()
 returns boolean
 language sql
 stable security definer
 set search_path to 'public'
as $function$
    select exists (select 1 from dispositivi_estensione d
                    where d.owner_id::text = c.valore
                      and d.visto_il > now() - case when string_to_array(d.versione, '.')::int[] >= array[5, 87] then interval '15 minutes' else interval '75 minutes' end
                      and _versione_numeri(d.versione) >= (select _versione_numeri(e.versione) from versione_estensione e)) -- sql/226
      from configurazione_app c
     where c.chiave = 'catalogo_sealed_utente' and auth.uid() is not null;
$function$;
revoke all on function public.pc_bill_acceso() from public, anon;
grant execute on function public.pc_bill_acceso() to authenticated;

-- ── 2. La stessa carta ────────────────────────────────────────────────────────

-- La pagina di Cardmarket di una carta: 'espansione/carta', senza lingua e filtri. Vuota se il link non è la pagina di una carta.
create function public._pagina_carta(p_url text)
 returns text
 language sql
 immutable
 set search_path to 'public'
as $function$
    select lower(substring(p_url from '^https?://(?:www\.)?cardmarket\.com/[A-Za-z]{2}/Pokemon/Products/Singles/([^/?#]+/[^/?#]+)'));
$function$;
revoke all on function public._pagina_carta(text) from public, anon, authenticated;

-- ── Le due funzioni che cambiano ──────────────────────────────────────────────

do $do$
declare
  v_funzione text;
  v_def text;
  v_cambio text[];
  v_da text;
begin
  foreach v_cambio slice 1 in array array[
    ['public._coda_carte_view_update()',
$a$  -- sql/212: solo se cambia
$a$, $b$  -- sql/226: un PC con l'estensione vecchia legge la carta ma non la può salvare: resta in coda per un PC aggiornato
  if new.stato = 'in_corso' and new.claimed_at is distinct from old.claimed_at and _pc_da_aggiornare(new.dispositivo) then
    perform _versione_pubblicata_chiedi('30 minutes');
    return null;
  end if;
  -- una carta torna indietro senza essere salvata: forse è appena uscita una versione nuova dell'estensione
  if new.tentativi_falliti > old.tentativi_falliti then
    perform _versione_pubblicata_chiedi();
  end if;

  -- sql/212: solo se cambia
$b$],
    ['public.completa_riga_coda_carte(bigint,text,text,text,integer,text,text,text,numeric,text,text,text,text,numeric,boolean)',
$a$           and c.variante is null
           and (coalesce(c.reverse_holo, false)$a$, $b$           and c.variante is null
           -- sql/226: il codice può essere lo stesso per carte diverse («MFB», V1 e V2): conta la pagina di Cardmarket
           and case when _pagina_carta(c.url) is not null and _pagina_carta(p_url) is not null then _pagina_carta(c.url) = _pagina_carta(p_url)
                    else p_codice ~ ' \S*[0-9]\S*$' or lower(btrim(coalesce(c.nome, ''))) = lower(btrim(coalesce(p_nome, ''))) end
           and (coalesce(c.reverse_holo, false)$b$],
    ['public.completa_riga_coda_carte(bigint,text,text,text,integer,text,text,text,numeric,text,text,text,text,numeric,boolean)',
$a$         order by exists (select 1 from binder_carte bc$a$, $b$         order by _pagina_carta(c.url) is null, exists (select 1 from binder_carte bc$b$]
  ] loop
    -- Copiato da Windows questo file ha gli a capo in due caratteri (CR LF), la funzione sul DB in uno: si confronta senza i CR.
    v_funzione := v_cambio[1];
    v_def := replace(pg_get_functiondef(v_funzione::regprocedure), chr(13), '');
    v_da := replace(v_cambio[2], chr(13), '');
    if (length(v_def) - length(replace(v_def, v_da, ''))) / length(v_da) <> 1 then
      raise exception '226: in % una parte da cambiare non è quella che conosco: %', split_part(v_funzione, '(', 1), left(btrim(v_da), 60);
    end if;
    execute replace(v_def, v_da, replace(v_cambio[3], chr(13), ''));
  end loop;
end
$do$;

select public._versione_pubblicata_chiedi();

commit;

-- Controllo (non cambia niente). Atteso: nella prima riga «tutto a posto», poi una riga per ogni PC visto nell'ultima settimana.
-- Chi ha «DA AGGIORNARE» finché non si aggiorna non riceve carte dalla coda.
select 'Script 226' as voce,
       case when (select prosrc like '%_pc_da_aggiornare%' from pg_proc where oid = 'public._coda_carte_view_update()'::regprocedure)
             and (select prosrc like '%_pagina_carta(c.url) = _pagina_carta(p_url)%' and prosrc like '%order by _pagina_carta(c.url) is null%' from pg_proc
                   where oid = 'public.completa_riga_coda_carte(bigint,text,text,text,integer,text,text,text,numeric,text,text,text,text,numeric,boolean)'::regprocedure)
             and (select count(*) = 1 from public.versione_estensione)
            then 'tutto a posto' else 'qualcosa non torna' end as esito,
       null as visto
union all
(select 'PC di ' || coalesce(nullif(btrim(p.nickname), ''), left(u.email, 3) || '…') || ' (' || d.dispositivo || '), estensione ' || d.versione,
        case when public._versione_numeri(d.versione) < public._versione_numeri(e.versione) then 'DA AGGIORNARE alla ' || e.versione else 'aggiornato' end,
        to_char(d.visto_il at time zone 'Europe/Rome', 'DD/MM HH24:MI')
   from public.dispositivi_estensione d
   join auth.users u on u.id = d.owner_id
   left join public.preferenze_utente p on p.owner_id = d.owner_id
  cross join public.versione_estensione e
  where d.visto_il > now() - interval '7 days'
  order by public._versione_numeri(d.versione) >= public._versione_numeri(e.versione), d.visto_il desc);

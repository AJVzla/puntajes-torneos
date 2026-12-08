-- GENERADO por `pnpm db:seed:generate` a partir de data/jugadores/*.csv. No editar a mano.
-- Paso 3: aplica lo cargado en seed_tmp y lo borra.
do $seed$
declare
  expected int;
  found int;
begin

create temporary table seed_player on commit drop as
select v.slug, v.name, v.search, v.wikipedia, c.id as country_id, v.birth_date
from seed_tmp.player v
left join public.country c on c.code = v.country_code;

select count(*) into found from seed_player;
if found <> 9446 then
  raise exception 'Seed de jugadores: hay % de 9446 jugadores cargados (¿se cortó a mitad de camino? volvé a correr pnpm db:seed)', found;
end if;

if found > 0 then
  update public.player set slug = '~' || id::text;

  update public.player p set
    slug = s.slug, name = s.name, search = s.search, country_id = s.country_id, birth_date = s.birth_date
  from seed_player s
  where s.wikipedia is not null and p.wikipedia = s.wikipedia;

  update public.player p set
    slug = s.slug, search = s.search, country_id = s.country_id
  from seed_player s
  where s.wikipedia is null and p.wikipedia is null and p.slug like '~%'
    and p.name = s.name and p.birth_date is not distinct from s.birth_date;

  insert into public.player (slug, name, search, wikipedia, country_id, birth_date)
  select s.slug, s.name, s.search, s.wikipedia, s.country_id, s.birth_date
  from seed_player s
  where not exists (select 1 from public.player p where p.slug = s.slug);

  -- Los que ya no figuran en ningún CSV (sus títulos se borran en cascada).
  delete from public.player where slug like '~%';
end if;

select count(*) into expected from seed_tmp.edition_player;
if expected <> 19433 then
  raise exception 'Seed de jugadores: hay % de 19433 títulos de jugador cargados (¿se cortó a mitad de camino? volvé a correr pnpm db:seed)', expected;
end if;

create temporary table seed_edition_player on commit drop as
select e.id as edition_id, p.id as player_id, v.source
from seed_tmp.edition_player v
join public.tournament t on t.slug = v.tournament_slug
join public.team tm      on tm.slug = v.team_slug
join public.edition e    on e.tournament_id = t.id and e.season_label = v.season_label and e.champion_team_id = tm.id
join public.player p     on p.slug = v.player_slug;

select count(*) into found from seed_edition_player;
if found <> expected then
  raise exception 'Seed de jugadores: % de % filas encontraron su edición (¿falta correr 03_campeones.sql?)', found, expected;
end if;

delete from public.edition_player ep
using public.edition e
where e.id = ep.edition_id
  and e.tournament_id in (select id from public.tournament where slug = any(array['uefa-champions-league', 'copa-america', 'eurocopa', 'copa-libertadores', 'bundesliga-ger', 'primera-division-campeonatos-historicos-arg', 'torneo-apertura-arg', 'torneo-clausura-arg', 'campeon-de-liga-arg', 'campeonato-brasileno-serie-a-bra', 'laliga-esp', 'ligue-1-fra', 'premier-league-eng', 'serie-a-ita', 'eredivisie-ned', 'primeira-liga-por', 'copa-mundial-de-clubes-de-la-fifa-formato-de-7-equipos', 'copa-mundial-de-clubes-de-la-fifa-32-equipos', 'copa-mundial-de-la-fifa']::text[]))
  and not exists (
    select 1 from seed_edition_player s where s.edition_id = ep.edition_id and s.player_id = ep.player_id
  );

insert into public.edition_player (edition_id, player_id, source)
select edition_id, player_id, source from seed_edition_player
on conflict (edition_id, player_id) do update set source = excluded.source;

delete from public.player p
where not exists (select 1 from public.edition_player ep where ep.player_id = p.id);

drop schema seed_tmp cascade;

end
$seed$;

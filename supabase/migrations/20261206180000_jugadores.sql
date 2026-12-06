-- =============================================================================
-- Jugadores campeones.
--
-- Un jugador suma los puntos de cada título en el que integró el plantel
-- campeón (edition_player). Selecciones: la lista oficial del torneo. Clubes:
-- el plantel completo de la temporada. Los datos salen de data/jugadores/*.csv
-- (con fuente) vía el seed; nunca se cargan a mano sin fuente.
-- =============================================================================

create table public.player (
  id          bigint generated always as identity primary key,
  slug        text not null unique,
  name        text not null,
  -- Nombre sin acentos ni mayúsculas para el buscador ("pele"), lo llena el seed.
  search      text not null default '',
  -- Clave estable del jugador: el título de su artículo en Wikipedia (inglés).
  wikipedia   text unique,
  -- Selección del jugador (puede faltar en planteles de clubes).
  country_id  bigint references public.country (id),
  birth_date  date,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.edition_player (
  edition_id  bigint not null references public.edition (id) on delete cascade,
  player_id   bigint not null references public.player (id) on delete cascade,
  -- De dónde sale el dato (ej. "fjelstul-worldcup", URL de Wikipedia).
  source      text not null,
  created_at  timestamptz not null default now(),
  primary key (edition_id, player_id)
);

create index edition_player_player_idx on public.edition_player (player_id);

create trigger player_updated_at before update on public.player
  for each row execute function public.set_updated_at();

alter table public.player         enable row level security;
alter table public.edition_player enable row level security;

create policy "lectura pública" on public.player         for select to anon, authenticated using (true);
create policy "lectura pública" on public.edition_player for select to anon, authenticated using (true);
create policy "admin escribe" on public.player         for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin escribe" on public.edition_player for all to authenticated using (public.is_admin()) with check (public.is_admin());

grant select on public.player, public.edition_player to anon, authenticated;
grant insert, update, delete on public.player, public.edition_player to authenticated;

-- Resumen por jugador para el buscador: títulos y puntos totales. Igual que
-- team_summary, solo suman los torneos publicados y nunca se guarda el total.
-- Trae los datos del jugador para poder buscar y ordenar en la base (pueden
-- ser decenas de miles cuando estén los planteles de clubes).
create view public.player_summary
with (security_invoker = false) as
select
  p.id                                                                 as player_id,
  p.slug,
  p.name,
  p.search,
  c.code                                                               as country_code,
  count(*)::int                                                        as titles,
  (count(*) filter (where t.status = 'revealed'))::int                 as scored_titles,
  coalesce(sum(s.points) filter (where t.status = 'revealed'), 0)::int as points
from public.player p
join public.edition_player ep on ep.player_id = p.id
join public.edition e         on e.id = ep.edition_id
join public.tournament t      on t.id = e.tournament_id
left join public.tournament_score s on s.tournament_id = t.id
left join public.country c    on c.id = p.country_id
group by p.id, c.code;

revoke all on public.player_summary from anon, authenticated;
grant select on public.player_summary to anon, authenticated;

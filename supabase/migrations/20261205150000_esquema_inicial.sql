-- =============================================================================
-- Esquema inicial: catálogo de torneos, equipos, ediciones y modo stream.
--
-- Regla anti-spoiler: el puntaje NO vive en `tournament`. Vive en
-- `tournament_score`, que solo puede leer el admin. El público lee los puntajes
-- a través de la vista `tournament_public`, que solo los muestra cuando el
-- torneo está `revealed`. (RLS filtra filas, no columnas: por eso la tabla aparte.)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Tipos
-- -----------------------------------------------------------------------------
create type public.team_type as enum ('club', 'national');

create type public.team_category as enum ('senior', 'u23', 'u21', 'u20', 'u19', 'u17');

-- `intercontinental` cubre torneos entre dos confederaciones (Finalissima,
-- Copa Intercontinental 1960–2004, Derby de las Américas, etc.).
create type public.tournament_scope as enum ('domestic', 'continental', 'intercontinental', 'global');

create type public.tournament_kind as enum (
  'liga',             -- liga de todos contra todos
  'torneo_corto',     -- Apertura / Clausura
  'copa',             -- copa nacional o torneo internacional por eliminación
  'copa_liga',        -- copa de la liga (EFL Cup, Taça da Liga…)
  'supercopa',        -- supercopas y finales entre campeones
  'final_campeones',  -- Trofeo de Campeones (AR), Finalissima
  'triangular'        -- Recopa de Campeones (AR)
);

create type public.tournament_status as enum ('pending', 'scored', 'revealed');

create type public.stream_phase as enum ('idle', 'presenting', 'revealing', 'revealed');

-- -----------------------------------------------------------------------------
-- Helpers
-- -----------------------------------------------------------------------------

-- El rol de admin vive en `app_metadata` del usuario de Supabase Auth.
-- `app_metadata` solo se puede escribir con la service_role, así que un usuario
-- no puede darse permisos a sí mismo.
create or replace function public.is_admin()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false);
$$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Catálogo geográfico
-- -----------------------------------------------------------------------------
create table public.confederation (
  id   smallint generated always as identity primary key,
  code text not null unique check (code in ('FIFA', 'UEFA', 'CONMEBOL')),
  name text not null
);

create table public.country (
  id               smallint generated always as identity primary key,
  -- Código FIFA de 3 letras (ENG para Inglaterra, que no tiene código ISO propio).
  code             char(3) not null unique,
  name             text not null,
  confederation_id smallint not null references public.confederation (id)
);

-- -----------------------------------------------------------------------------
-- Equipos
-- -----------------------------------------------------------------------------
create table public.team (
  id         bigint generated always as identity primary key,
  slug       text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name       text not null,
  short_name text,
  type       public.team_type not null,
  country_id smallint not null references public.country (id),
  category   public.team_category not null default 'senior',
  crest_url  text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Los clubes siempre son de primera (categoría senior).
  constraint team_club_is_senior check (type = 'national' or category = 'senior')
);

create index team_country_idx on public.team (country_id);

-- -----------------------------------------------------------------------------
-- Torneos (sin puntaje: ver tournament_score)
-- -----------------------------------------------------------------------------
create table public.tournament (
  id                     bigint generated always as identity primary key,
  slug                   text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name                   text not null,
  short_name             text,
  team_type              public.team_type not null,
  scope                  public.tournament_scope not null,
  organizer              text not null,
  country_id             smallint references public.country (id),
  category               public.team_category not null default 'senior',
  kind                   public.tournament_kind not null,
  frequency              text,
  first_year             smallint check (first_year between 1850 and 2100),
  last_year              smallint check (last_year between 1850 and 2100),
  active                 boolean not null default true,
  logo_url               text,
  description            text,
  status                 public.tournament_status not null default 'pending',
  revealed_at            timestamptz,
  revealed_in_session_id bigint,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  constraint tournament_country_only_domestic
    check ((scope = 'domestic') = (country_id is not null)),
  constraint tournament_years_order
    check (first_year is null or last_year is null or first_year <= last_year),
  constraint tournament_revealed_consistency
    check ((status = 'revealed') = (revealed_at is not null))
);

create index tournament_status_idx on public.tournament (status);
create index tournament_country_idx on public.tournament (country_id);

-- Puntaje del torneo. Solo el admin lee y escribe esta tabla.
create table public.tournament_score (
  tournament_id bigint primary key references public.tournament (id) on delete cascade,
  points        smallint not null check (points between 0 and 100),
  updated_at    timestamptz not null default now(),
  updated_by    uuid default auth.uid()
);

-- -----------------------------------------------------------------------------
-- Ediciones y campeones
-- -----------------------------------------------------------------------------
create table public.edition (
  id                bigint generated always as identity primary key,
  tournament_id     bigint not null references public.tournament (id) on delete cascade,
  season_label      text not null,              -- "2025-26", "Apertura 2026"…
  year_end          smallint not null check (year_end between 1850 and 2100),
  champion_team_id  bigint references public.team (id),
  runner_up_team_id bigint references public.team (id),
  -- Título compartido: hay otra fila de la misma temporada con el co-campeón.
  shared            boolean not null default false,
  notes             text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint edition_unique_champion unique (tournament_id, season_label, champion_team_id),
  constraint edition_runner_up_differs check (runner_up_team_id is distinct from champion_team_id)
);

create index edition_tournament_idx on public.edition (tournament_id);
create index edition_champion_idx on public.edition (champion_team_id);

-- -----------------------------------------------------------------------------
-- Modo stream
-- -----------------------------------------------------------------------------
create table public.stream_session (
  id            bigint generated always as identity primary key,
  title         text not null,
  platform_note text,
  started_at    timestamptz not null default now(),
  ended_at      timestamptz,
  constraint stream_session_dates check (ended_at is null or ended_at >= started_at)
);

alter table public.tournament
  add constraint tournament_revealed_in_session_fk
  foreign key (revealed_in_session_id) references public.stream_session (id) on delete set null;

-- Fila única que escucha la vista en vivo por Realtime.
-- `revealed_points` solo tiene valor en la fase `revealed`: así /live recibe el
-- número en el mismo evento del reveal y nunca antes.
create table public.stream_state (
  id                    smallint primary key default 1 check (id = 1),
  session_id            bigint references public.stream_session (id) on delete set null,
  current_tournament_id bigint references public.tournament (id) on delete set null,
  phase                 public.stream_phase not null default 'idle',
  revealed_points       smallint check (revealed_points between 0 and 100),
  updated_at            timestamptz not null default now(),
  constraint stream_state_points_only_when_revealed
    check ((phase = 'revealed') = (revealed_points is not null)),
  constraint stream_state_tournament_when_active
    check (phase = 'idle' or current_tournament_id is not null)
);

insert into public.stream_state (id) values (1);

-- Historial de cambios de puntaje (lo llena un trigger).
create table public.score_event (
  id            bigint generated always as identity primary key,
  tournament_id bigint not null references public.tournament (id) on delete cascade,
  session_id    bigint references public.stream_session (id) on delete set null,
  old_points    smallint,
  new_points    smallint,
  changed_by    uuid default auth.uid(),
  created_at    timestamptz not null default now()
);

create index score_event_tournament_idx on public.score_event (tournament_id, created_at desc);

-- -----------------------------------------------------------------------------
-- Triggers
-- -----------------------------------------------------------------------------
create trigger team_updated_at before update on public.team
  for each row execute function public.set_updated_at();
create trigger tournament_updated_at before update on public.tournament
  for each row execute function public.set_updated_at();
create trigger tournament_score_updated_at before update on public.tournament_score
  for each row execute function public.set_updated_at();
create trigger edition_updated_at before update on public.edition
  for each row execute function public.set_updated_at();
create trigger stream_state_updated_at before update on public.stream_state
  for each row execute function public.set_updated_at();

-- Cada cambio en tournament_score: registra el historial y mantiene el estado
-- del torneo (pending <-> scored). Un torneo revelado sigue revelado si se
-- corrige su puntaje; si se borra el puntaje, vuelve a pending.
create or replace function public.on_tournament_score_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tournament_id bigint := coalesce(new.tournament_id, old.tournament_id);
  v_session_id    bigint;
begin
  select session_id into v_session_id from public.stream_state where id = 1;

  if tg_op = 'UPDATE' and new.points = old.points then
    return new;
  end if;

  insert into public.score_event (tournament_id, session_id, old_points, new_points)
  values (
    v_tournament_id,
    v_session_id,
    case when tg_op = 'INSERT' then null else old.points end,
    case when tg_op = 'DELETE' then null else new.points end
  );

  if tg_op = 'INSERT' then
    update public.tournament set status = 'scored'
    where id = v_tournament_id and status = 'pending';
  elsif tg_op = 'DELETE' then
    update public.tournament
    set status = 'pending', revealed_at = null, revealed_in_session_id = null
    where id = v_tournament_id;
  end if;

  -- Si el torneo está revelado en pantalla, la vista en vivo muestra la corrección.
  if tg_op = 'DELETE' then
    update public.stream_state set phase = 'presenting', revealed_points = null
    where id = 1 and current_tournament_id = v_tournament_id and phase = 'revealed';
  else
    update public.stream_state set revealed_points = new.points
    where id = 1 and current_tournament_id = v_tournament_id and phase = 'revealed';
  end if;

  return coalesce(new, old);
end;
$$;

create trigger tournament_score_change
  after insert or update or delete on public.tournament_score
  for each row execute function public.on_tournament_score_change();

-- -----------------------------------------------------------------------------
-- Acciones del stream (atómicas). Las llama el panel de control desde Server
-- Actions; cada una verifica que quien llama sea admin.
-- -----------------------------------------------------------------------------

-- Revela el puntaje de un torneo: lo marca `revealed` y publica el número en
-- stream_state en la misma transacción.
create or replace function public.reveal_tournament(p_tournament_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_points     smallint;
  v_session_id bigint;
begin
  if not public.is_admin() then
    raise exception 'Solo el admin puede revelar puntajes' using errcode = '42501';
  end if;

  select points into v_points from public.tournament_score where tournament_id = p_tournament_id;
  if v_points is null then
    raise exception 'El torneo % no tiene puntaje cargado', p_tournament_id using errcode = 'P0002';
  end if;

  select session_id into v_session_id from public.stream_state where id = 1;

  update public.tournament
  set status = 'revealed',
      revealed_at = coalesce(revealed_at, now()),
      revealed_in_session_id = coalesce(revealed_in_session_id, v_session_id)
  where id = p_tournament_id;

  update public.stream_state
  set current_tournament_id = p_tournament_id, phase = 'revealed', revealed_points = v_points
  where id = 1;
end;
$$;

-- Deshace un reveal: el torneo vuelve a `scored` (conserva el puntaje) y la
-- vista en vivo vuelve a la presentación sin número.
create or replace function public.undo_reveal(p_tournament_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Solo el admin puede deshacer un reveal' using errcode = '42501';
  end if;

  update public.tournament
  set status = 'scored', revealed_at = null, revealed_in_session_id = null
  where id = p_tournament_id and status = 'revealed';

  update public.stream_state
  set phase = 'presenting', revealed_points = null
  where id = 1 and current_tournament_id = p_tournament_id;
end;
$$;

revoke execute on function public.reveal_tournament(bigint) from public, anon;
revoke execute on function public.undo_reveal(bigint) from public, anon;
grant execute on function public.reveal_tournament(bigint) to authenticated;
grant execute on function public.undo_reveal(bigint) to authenticated;

-- -----------------------------------------------------------------------------
-- Vistas públicas
-- Son `security_invoker = false` a propósito: leen tournament_score (privada)
-- pero solo exponen `points` de torneos revelados.
-- -----------------------------------------------------------------------------
create view public.tournament_public
with (security_invoker = false) as
select
  t.id, t.slug, t.name, t.short_name, t.team_type, t.scope, t.organizer,
  t.country_id, t.category, t.kind, t.frequency, t.first_year, t.last_year,
  t.active, t.logo_url, t.description, t.status, t.revealed_at, t.revealed_in_session_id,
  case when t.status = 'revealed' then s.points end as points
from public.tournament t
left join public.tournament_score s on s.tournament_id = t.id;

-- Una fila por título ganado en un torneo revelado. La usa lib/scoring para
-- armar los rankings (los totales se calculan, nunca se guardan).
create view public.ranking_entries
with (security_invoker = false) as
select
  e.id            as edition_id,
  e.season_label,
  e.year_end,
  e.shared,
  t.id            as tournament_id,
  t.slug          as tournament_slug,
  t.name          as tournament_name,
  t.scope,
  t.kind,
  t.category      as tournament_category,
  tm.id           as team_id,
  tm.slug         as team_slug,
  tm.name         as team_name,
  tm.type         as team_type,
  tm.category     as team_category,
  tm.country_id,
  s.points
from public.edition e
join public.tournament t        on t.id = e.tournament_id and t.status = 'revealed'
join public.tournament_score s  on s.tournament_id = t.id
join public.team tm             on tm.id = e.champion_team_id;

revoke all on public.tournament_public, public.ranking_entries from anon, authenticated;
grant select on public.tournament_public, public.ranking_entries to anon, authenticated;

-- -----------------------------------------------------------------------------
-- RLS: lectura pública, escritura solo admin.
-- -----------------------------------------------------------------------------
alter table public.confederation    enable row level security;
alter table public.country          enable row level security;
alter table public.team             enable row level security;
alter table public.tournament       enable row level security;
alter table public.tournament_score enable row level security;
alter table public.edition          enable row level security;
alter table public.stream_session   enable row level security;
alter table public.stream_state     enable row level security;
alter table public.score_event      enable row level security;

-- Lectura pública
create policy "lectura pública" on public.confederation  for select to anon, authenticated using (true);
create policy "lectura pública" on public.country        for select to anon, authenticated using (true);
create policy "lectura pública" on public.team           for select to anon, authenticated using (true);
create policy "lectura pública" on public.tournament     for select to anon, authenticated using (true);
create policy "lectura pública" on public.edition        for select to anon, authenticated using (true);
create policy "lectura pública" on public.stream_session for select to anon, authenticated using (true);
create policy "lectura pública" on public.stream_state   for select to anon, authenticated using (true);

-- Solo admin: puntajes e historial (también lectura)
create policy "solo admin" on public.tournament_score for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "solo admin lee" on public.score_event for select to authenticated
  using (public.is_admin());

-- Escritura admin en el resto
create policy "admin escribe" on public.confederation  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin escribe" on public.country        for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin escribe" on public.team           for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin escribe" on public.tournament     for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin escribe" on public.edition        for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin escribe" on public.stream_session for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin actualiza" on public.stream_state for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- Defensa extra: anon nunca toca tablas privadas, aunque cambie una policy.
revoke all on public.tournament_score, public.score_event from anon;

-- -----------------------------------------------------------------------------
-- Realtime: solo stream_state se publica.
-- -----------------------------------------------------------------------------
alter publication supabase_realtime add table public.stream_state;

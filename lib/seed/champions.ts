/**
 * Convierte docs/paises.md y docs/campeones/*.md en el SQL del seed de países,
 * equipos y ediciones (campeones).
 *
 * Funciones puras (sin I/O), cubiertas por tests. Los datos salen siempre de los
 * .md revisados: este módulo no inventa ningún campeón.
 */
import type { Enums } from "@/types/database";
import { slugify, sqlValue, type TournamentSeed } from "./tournaments.ts";

export type CountrySeed = { code: string; name: string; confederation: string; active: boolean };
export type ClubSeed = { name: string; country_code: string };
export type ChampionRow = { season: string; champion: string; notes: string | null };
export type TournamentChampions = { slug: string; rows: ChampionRow[] };

export type TeamSeed = {
  slug: string;
  name: string;
  short_name: string;
  type: Enums<"team_type">;
  country_code: string;
  category: Enums<"team_category">;
};

export type EditionSeed = {
  tournament_slug: string;
  season_label: string;
  year_end: number;
  team_slug: string;
  shared: boolean;
  notes: string | null;
};

const CONFEDERATIONS: Record<string, string> = {
  FIFA: "Federación Internacional de Fútbol Asociación",
  UEFA: "Unión de Asociaciones Europeas de Fútbol",
  CONMEBOL: "Confederación Sudamericana de Fútbol",
  CONCACAF: "Confederación de Norteamérica, Centroamérica y el Caribe de Fútbol",
  CAF: "Confederación Africana de Fútbol",
  AFC: "Confederación Asiática de Fútbol",
  OFC: "Confederación de Fútbol de Oceanía",
};

const CATEGORY_SUFFIX: Record<Enums<"team_category">, string> = {
  senior: "",
  u23: "Sub-23",
  u21: "Sub-21",
  u20: "Sub-20",
  u19: "Sub-19",
  u17: "Sub-17",
};

/** Filas de datos de una tabla markdown (sin encabezado ni separador). */
function tableRows(lines: string[]): string[][] {
  return lines
    .filter((l) => l.trim().startsWith("|"))
    .map((l) =>
      l
        .trim()
        .replace(/^\||\|$/g, "")
        .split("|")
        .map((c) => c.trim()),
    )
    .filter((cells, i) => i > 0 && !cells.every((c) => /^:?-+:?$/.test(c)));
}

export function parseCountriesMarkdown(markdown: string): CountrySeed[] {
  const countries = tableRows(markdown.split("\n")).map(([code, name, confederation, status]) => {
    if (!/^[A-Z]{3}$/.test(code)) throw new Error(`Código de país inválido: ${code}`);
    if (!CONFEDERATIONS[confederation]) throw new Error(`Confederación desconocida: ${confederation}`);
    return { code, name, confederation, active: !/^hist[oó]rico/i.test(status ?? "") };
  });
  const seen = new Set<string>();
  for (const c of countries) {
    if (seen.has(c.code) || seen.has(c.name)) throw new Error(`País repetido: ${c.code} ${c.name}`);
    seen.add(c.code).add(c.name);
  }
  return countries;
}

/** docs/clubes.md: tabla Club | País (código FIFA). */
export function parseClubsMarkdown(markdown: string, countries: CountrySeed[]): ClubSeed[] {
  const codes = new Set(countries.map((c) => c.code));
  const seen = new Set<string>();
  return tableRows(markdown.split("\n")).map(([name, code]) => {
    if (!codes.has(code)) throw new Error(`País desconocido para el club ${name}: ${code}`);
    if (seen.has(name)) throw new Error(`Club repetido: ${name}`);
    seen.add(name);
    return { name, country_code: code };
  });
}

/** "## Torneo" + "`slug`" + tabla Temporada | Campeón | Notas. */
export function parseChampionsMarkdown(markdown: string): TournamentChampions[] {
  const result: TournamentChampions[] = [];
  const blocks = markdown.split(/^## /m).slice(1);
  for (const block of blocks) {
    const lines = block.split("\n");
    const slug = lines.find((l) => /^`[a-z0-9-]+`/.test(l.trim()))?.trim().match(/^`([a-z0-9-]+)`/)?.[1];
    if (!slug) throw new Error(`Falta el slug del torneo en la sección "${lines[0]}"`);
    const rows = tableRows(lines).map(([season, champion, notes]) => {
      if (!season || !champion) throw new Error(`Fila incompleta en ${slug}: ${season} | ${champion}`);
      return { season, champion, notes: notes ? notes : null };
    });
    result.push({ slug, rows });
  }
  return result;
}

/** "2018-19" -> 2019 · "1999-2000" -> 2000 · "1959 (Ecuador)" -> 1959 · "Apertura 2026" -> 2026 */
export function yearEndFromSeason(season: string): number {
  const span = season.match(/\b(\d{4})\s*[-/–]\s*(\d{2}|\d{4})\b/);
  if (span) {
    const start = Number(span[1]);
    const end = span[2].length === 4 ? Number(span[2]) : Math.floor(start / 100) * 100 + Number(span[2]);
    return end < start ? end + 100 : end;
  }
  const year = season.match(/\b(1[89]\d{2}|20\d{2})\b/);
  if (!year) throw new Error(`Temporada sin año: ${season}`);
  return Number(year[1]);
}

export function nationalTeam(country: CountrySeed, category: Enums<"team_category">): TeamSeed {
  const suffix = CATEGORY_SUFFIX[category];
  return {
    slug: slugify(suffix ? `${country.name} ${suffix}` : country.name),
    name: suffix ? `${country.name} ${suffix}` : country.name,
    short_name: country.name,
    type: "national",
    country_code: country.code,
    category,
  };
}

export function clubTeam(club: ClubSeed): TeamSeed {
  return {
    slug: slugify(club.name),
    name: club.name,
    short_name: club.name,
    type: "club",
    country_code: club.country_code,
    category: "senior",
  };
}

/** Equipo de un campeón según el tipo de torneo: selección (por país y categoría) o club. */
export function resolveChampionTeam(
  champion: string,
  tournament: TournamentSeed,
  countryByName: Map<string, CountrySeed>,
  clubByName: Map<string, ClubSeed>,
): TeamSeed {
  if (tournament.team_type === "national") {
    const country = countryByName.get(champion);
    if (!country) throw new Error(`País desconocido en ${tournament.slug}: "${champion}" (agregalo a docs/paises.md)`);
    return nationalTeam(country, tournament.category);
  }
  const club = clubByName.get(champion);
  if (!club) throw new Error(`Club desconocido en ${tournament.slug}: "${champion}" (agregalo a docs/clubes.md)`);
  return clubTeam(club);
}

export function buildChampionsData(
  countries: CountrySeed[],
  clubs: ClubSeed[],
  tournaments: TournamentSeed[],
  champions: TournamentChampions[],
) {
  const countryByName = new Map(countries.map((c) => [c.name, c]));
  const clubByName = new Map(clubs.map((c) => [c.name, c]));
  const tournamentBySlug = new Map(tournaments.map((t) => [t.slug, t]));
  const teams = new Map<string, TeamSeed>();
  const editions: EditionSeed[] = [];
  const done = new Set<string>();

  const resolveTeam = (champion: string, tournament: TournamentSeed) =>
    resolveChampionTeam(champion, tournament, countryByName, clubByName);

  for (const { slug, rows } of champions) {
    const tournament = tournamentBySlug.get(slug);
    if (!tournament) throw new Error(`Torneo desconocido: ${slug}`);
    if (done.has(slug)) throw new Error(`Torneo repetido en campeones: ${slug}`);
    done.add(slug);

    const perSeason = new Map<string, number>();
    for (const row of rows) perSeason.set(row.season, (perSeason.get(row.season) ?? 0) + 1);

    const seen = new Set<string>();
    for (const row of rows) {
      const team = resolveTeam(row.champion, tournament);
      const key = `${row.season}|${team.slug}`;
      if (seen.has(key)) throw new Error(`Fila repetida en ${slug}: ${row.season} ${row.champion}`);
      seen.add(key);
      const existing = teams.get(team.slug);
      if (existing && (existing.name !== team.name || existing.type !== team.type)) {
        throw new Error(`Dos equipos con el mismo slug: ${existing.name} y ${team.name}`);
      }
      teams.set(team.slug, team);
      editions.push({
        tournament_slug: slug,
        season_label: row.season,
        year_end: yearEndFromSeason(row.season),
        team_slug: team.slug,
        shared: (perSeason.get(row.season) ?? 0) > 1,
        notes: row.notes,
      });
    }
  }

  return { teams: [...teams.values()], editions, tournamentSlugs: [...done] };
}

function valuesList(rows: (string | number | boolean | null)[][]): string {
  return rows.map((r) => `  (${r.map(sqlValue).join(", ")})`).join(",\n");
}

/**
 * SQL idempotente. Para los torneos que tienen archivo de campeones, el .md es
 * la fuente de verdad: las ediciones que ya no figuran se borran.
 * Nunca toca puntajes. Escudos: asigna `/crests/<slug>.png` a los clubes que tienen archivo en
 * public/crests, pero no pisa un escudo cargado por otro lado (una URL que no empiece con /crests/).
 */
export function buildChampionsSeedSql(
  countries: CountrySeed[],
  data: ReturnType<typeof buildChampionsData>,
  crestSlugs: string[] = [],
): string {
  const clubSlugs = new Set(data.teams.filter((t) => t.type === "club").map((t) => t.slug));
  const unknown = crestSlugs.filter((slug) => !clubSlugs.has(slug));
  if (unknown.length) throw new Error(`Escudos sin club en docs/clubes.md: ${unknown.join(", ")}`);
  const crestArray = `array[${crestSlugs.map(sqlValue).join(", ")}]::text[]`;
  const confederations = Object.entries(CONFEDERATIONS).map(([code, name]) => [code, name]);
  const countryRows = countries.map((c) => [c.code, c.name, c.confederation]);
  const teamRows = data.teams.map((t) => [t.slug, t.name, t.short_name, t.type, t.country_code, t.category]);
  const editionRows = data.editions.map((e) => [
    e.tournament_slug,
    e.season_label,
    e.year_end,
    e.team_slug,
    e.shared,
    e.notes,
  ]);

  return `-- GENERADO por \`pnpm db:seed:generate\` a partir de docs/paises.md y docs/campeones/. No editar a mano.
-- ${countries.length} países, ${data.teams.length} equipos, ${data.editions.length} ediciones.
-- Todo va en un solo bloque DO para poder correrlo con \`supabase db query -f\`, que no acepta varios comandos.
do $seed$
begin

insert into public.confederation (code, name) values
${valuesList(confederations)}
on conflict (code) do update set name = excluded.name;

insert into public.country (code, name, confederation_id)
select v.code, v.name, c.id
from (values
${valuesList(countryRows)}
) as v(code, name, confederation)
join public.confederation c on c.code = v.confederation
on conflict (code) do update
  set name = excluded.name, confederation_id = excluded.confederation_id;

insert into public.team (slug, name, short_name, type, country_id, category)
select v.slug, v.name, v.short_name, v.type::public.team_type, c.id, v.category::public.team_category
from (values
${valuesList(teamRows)}
) as v(slug, name, short_name, type, country_code, category)
join public.country c on c.code = v.country_code
on conflict (slug) do update set
  name       = excluded.name,
  short_name = excluded.short_name,
  type       = excluded.type,
  country_id = excluded.country_id,
  category   = excluded.category;

drop table if exists seed_edition;
create temporary table seed_edition as
select t.id as tournament_id, v.season_label, v.year_end::smallint as year_end,
       tm.id as champion_team_id, v.shared, v.notes
from (values
${valuesList(editionRows)}
) as v(tournament_slug, season_label, year_end, team_slug, shared, notes)
join public.tournament t on t.slug = v.tournament_slug
join public.team tm on tm.slug = v.team_slug;

delete from public.edition e
where e.tournament_id in (select distinct tournament_id from seed_edition)
  and not exists (
    select 1 from seed_edition s
    where s.tournament_id = e.tournament_id
      and s.season_label = e.season_label
      and s.champion_team_id is not distinct from e.champion_team_id
  );

insert into public.edition (tournament_id, season_label, year_end, champion_team_id, shared, notes)
select tournament_id, season_label, year_end, champion_team_id, shared, notes
from seed_edition
on conflict (tournament_id, season_label, champion_team_id) do update set
  year_end = excluded.year_end,
  shared   = excluded.shared,
  notes    = excluded.notes;

drop table seed_edition;

-- Escudos de public/crests (${crestSlugs.length}).
update public.team
set crest_url = '/crests/' || slug || '.png'
where slug = any(${crestArray})
  and (crest_url is null or crest_url like '/crests/%');

update public.team
set crest_url = null
where crest_url like '/crests/%'
  and not (slug = any(${crestArray}));

end
$seed$;
`;
}

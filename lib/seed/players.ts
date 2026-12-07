/**
 * Convierte data/jugadores/*.csv en el SQL del seed de jugadores campeones.
 *
 * Cada fila dice "este jugador integró el plantel campeón de este torneo en
 * esta temporada", con su fuente. Funciones puras (sin I/O), cubiertas por
 * tests. La edición tiene que existir en docs/campeones/: si el CSV nombra
 * un campeón distinto, falla en vez de inventar un título.
 */
import { normalizeSearch } from "../scoring/palmares.ts";
import type { CountrySeed, EditionSeed } from "./champions.ts";
import { isValidDate } from "./squads.ts";
import { slugify, sqlValue } from "./tournaments.ts";

export const PLAYER_CSV_COLUMNS = [
  "torneo",
  "temporada",
  "equipo",
  "jugador",
  "wikipedia",
  "nacimiento",
  "pais",
  "fuente",
] as const;

export type PlayerCsvRow = Record<(typeof PLAYER_CSV_COLUMNS)[number], string>;

export type PlayerSeed = {
  slug: string;
  name: string;
  wikipedia: string | null;
  country_code: string | null;
  birth_date: string | null;
};

export type SquadEntrySeed = {
  tournament_slug: string;
  season_label: string;
  team_slug: string;
  player_slug: string;
  source: string;
};

/** CSV con comillas dobles (RFC 4180). Devuelve las filas como objetos según el encabezado. */
export function parseCsv(text: string): Record<string, string>[] {
  const records: string[][] = [];
  let field = "";
  let record: string[] = [];
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      record.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      record.push(field);
      records.push(record);
      record = [];
      field = "";
    } else field += ch;
  }
  if (quoted) throw new Error("CSV con comillas sin cerrar");
  if (field !== "" || record.length > 0) {
    record.push(field);
    records.push(record);
  }
  const rows = records.filter((r) => !(r.length === 1 && r[0] === ""));
  const [header, ...body] = rows;
  if (!header) return [];
  return body.map((cells, n) => {
    if (cells.length !== header.length) {
      throw new Error(`Fila ${n + 2}: tiene ${cells.length} columnas y el encabezado ${header.length}`);
    }
    return Object.fromEntries(header.map((h, i) => [h, cells[i]]));
  });
}

function csvCell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function toCsv(rows: PlayerCsvRow[]): string {
  const lines = [PLAYER_CSV_COLUMNS.join(",")];
  for (const row of rows) lines.push(PLAYER_CSV_COLUMNS.map((c) => csvCell(row[c])).join(","));
  return `${lines.join("\n")}\n`;
}

export function parsePlayersCsv(text: string, file = "CSV"): PlayerCsvRow[] {
  const rows = parseCsv(text);
  const missing = rows[0] ? PLAYER_CSV_COLUMNS.filter((c) => !(c in rows[0])) : [];
  if (missing.length) throw new Error(`${file}: faltan columnas ${missing.join(", ")}`);
  return rows.map((r) => Object.fromEntries(PLAYER_CSV_COLUMNS.map((c) => [c, r[c].trim()])) as PlayerCsvRow);
}

/** "https://en.wikipedia.org/wiki/Pel%C3%A9" -> "Pelé" */
export function wikipediaTitle(url: string): string {
  const match = url.match(/\/wiki\/([^?#]+)/);
  if (!match) throw new Error(`Link de Wikipedia inválido: ${url}`);
  return decodeURIComponent(match[1]).replace(/_/g, " ");
}

/** Identidad del jugador: su artículo de Wikipedia o, si no tiene, nombre + nacimiento. */
export function playerKey(row: Pick<PlayerCsvRow, "jugador" | "wikipedia" | "nacimiento">): string {
  return row.wikipedia ? `wiki:${row.wikipedia}` : `name:${row.jugador}|${row.nacimiento}`;
}

/**
 * Slugs legibles: el nombre ("lionel-messi"). Si dos jugadores distintos se
 * llaman igual, llevan el año de nacimiento ("pedro-1987"); si también coincide
 * el año, la fecha completa, y si no hay fecha, un número ("pedro-2").
 * Mismo nombre y misma fecha completa con distinta clave casi seguro es la misma
 * persona cargada con dos artículos de Wikipedia: eso es un error del CSV.
 */
export function assignPlayerSlugs(players: Array<{ key: string; name: string; birth_date: string | null }>): Map<string, string> {
  const byName = new Map<string, typeof players>();
  for (const p of players) {
    const base = slugify(p.name);
    byName.set(base, [...(byName.get(base) ?? []), p]);
  }
  const slugs = new Map<string, string>();
  for (const [base, group] of byName) {
    if (group.length === 1) {
      slugs.set(group[0].key, base);
      continue;
    }
    const byBirth = new Map<string, string>();
    for (const p of group) {
      if (!p.birth_date) continue;
      const other = byBirth.get(p.birth_date);
      if (other) {
        throw new Error(
          `Parece el mismo jugador con dos artículos de Wikipedia: ${other} y ${p.key} (${p.name}, ${p.birth_date}). Unificá la columna wikipedia en data/jugadores/.`,
        );
      }
      byBirth.set(p.birth_date, p.key);
    }
    const yearCount = new Map<string, number>();
    for (const p of group) {
      const year = p.birth_date?.slice(0, 4);
      if (year) yearCount.set(year, (yearCount.get(year) ?? 0) + 1);
    }
    let n = 1;
    for (const p of group) {
      const year = p.birth_date?.slice(0, 4);
      if (!year) slugs.set(p.key, n++ === 1 ? base : `${base}-${n - 1}`);
      else slugs.set(p.key, (yearCount.get(year) ?? 0) > 1 ? `${base}-${p.birth_date}` : `${base}-${year}`);
    }
  }
  const taken = new Map<string, string>();
  for (const [key, slug] of slugs) {
    const other = taken.get(slug);
    if (other) throw new Error(`Dos jugadores con el mismo slug "${slug}": ${other} y ${key}`);
    taken.set(slug, key);
  }
  return slugs;
}

type Context = {
  countries: CountrySeed[];
  /** Ediciones de docs/campeones/ (ya resueltas a slugs de equipo). */
  editions: EditionSeed[];
  /** Nombre del equipo tal como figura en docs/campeones/ -> slug, por torneo. */
  teamSlug: (tournamentSlug: string, teamName: string) => string;
};

export function buildPlayersData(rows: PlayerCsvRow[], { countries, editions, teamSlug }: Context) {
  const countryCodes = new Set(countries.map((c) => c.code));
  const editionKeys = new Set(editions.map((e) => `${e.tournament_slug}|${e.season_label}|${e.team_slug}`));
  const players = new Map<string, Omit<PlayerSeed, "slug"> & { key: string }>();
  const entries: Array<Omit<SquadEntrySeed, "player_slug"> & { key: string }> = [];
  const seen = new Set<string>();

  rows.forEach((row, i) => {
    const where = `fila ${i + 2} (${row.torneo} ${row.temporada}, ${row.jugador})`;
    if (!row.jugador) throw new Error(`Falta el nombre del jugador en la ${where}`);
    if (!row.fuente) throw new Error(`Falta la fuente en la ${where}`);
    if (row.pais && !countryCodes.has(row.pais)) throw new Error(`País desconocido "${row.pais}" en la ${where}`);
    if (row.nacimiento && !isValidDate(row.nacimiento)) {
      throw new Error(`Fecha de nacimiento inválida "${row.nacimiento}" en la ${where}`);
    }

    const team = teamSlug(row.torneo, row.equipo);
    const editionKey = `${row.torneo}|${row.temporada}|${team}`;
    if (!editionKeys.has(editionKey)) {
      throw new Error(`No hay un título de ${row.equipo} en ${row.torneo} ${row.temporada} en docs/campeones/ (${where})`);
    }

    const key = playerKey(row);
    const player = {
      key,
      name: row.jugador,
      wikipedia: row.wikipedia || null,
      country_code: row.pais || null,
      birth_date: row.nacimiento || null,
    };
    const existing = players.get(key);
    if (existing) {
      if (existing.name !== player.name || existing.birth_date !== player.birth_date) {
        throw new Error(`El jugador ${key} figura con datos distintos: "${existing.name}" y "${player.name}" (${where})`);
      }
      existing.country_code ??= player.country_code;
    } else {
      players.set(key, player);
    }

    const entryKey = `${editionKey}|${key}`;
    if (seen.has(entryKey)) throw new Error(`Jugador repetido en el mismo plantel: ${where}`);
    seen.add(entryKey);
    entries.push({ tournament_slug: row.torneo, season_label: row.temporada, team_slug: team, key, source: row.fuente });
  });

  const slugs = assignPlayerSlugs([...players.values()]);
  const slugOf = (key: string) => slugs.get(key) as string;
  return {
    players: [...players.values()].map(({ key, ...p }): PlayerSeed => ({ ...p, slug: slugOf(key) })),
    entries: entries.map(({ key, ...e }): SquadEntrySeed => ({ ...e, player_slug: slugOf(key) })),
    tournamentSlugs: [...new Set(entries.map((e) => e.tournament_slug))],
  };
}

/** Tope por archivo: la API de Supabase rechaza consultas grandes (413) y `db query` manda el archivo entero. */
export const SEED_FILE_MAX_BYTES = 200_000;

/** Parte filas en INSERTs de a lo sumo `maxBytes` cada uno. */
function chunkedInserts(table: string, columns: string, rows: (string | number | boolean | null)[][], maxBytes: number): string[] {
  const head = `insert into ${table} (${columns}) values\n`;
  const result: string[] = [];
  let current: string[] = [];
  let size = head.length;
  for (const r of rows) {
    const line = `  (${r.map(sqlValue).join(", ")})`;
    const bytes = Buffer.byteLength(line, "utf8") + 2;
    if (current.length && size + bytes > maxBytes) {
      result.push(`${head}${current.join(",\n")};\n`);
      current = [];
      size = head.length;
    }
    current.push(line);
    size += bytes;
  }
  if (current.length) result.push(`${head}${current.join(",\n")};\n`);
  return result;
}

const HEADER = "-- GENERADO por `pnpm db:seed:generate` a partir de data/jugadores/*.csv. No editar a mano.";

/**
 * SQL idempotente, en varios archivos para no pasar el tope de tamaño de la API:
 * - 04a: crea las tablas de paso en el esquema seed_tmp (tablas comunes, no temporales:
 *   cada `db query` es una conexión nueva).
 * - 04b_NNN: cargan las filas de los CSV en esas tablas, un INSERT por archivo.
 * - 04c: aplica todo y borra seed_tmp. Para cada torneo que aparece en los CSV, los CSV
 *   son la fuente de verdad de sus planteles: lo que ya no figura se borra. Los
 *   jugadores que quedan sin ningún título también se borran.
 * Se corren en orden alfabético (`pnpm db:seed`).
 */
export function buildPlayersSeedFiles(
  data: ReturnType<typeof buildPlayersData>,
  maxBytes = SEED_FILE_MAX_BYTES,
): Array<{ name: string; sql: string }> {
  const playerRows = data.players.map((p) => [p.slug, p.name, normalizeSearch(p.name), p.wikipedia, p.country_code, p.birth_date]);
  const entryRows = data.entries.map((e) => [e.tournament_slug, e.season_label, e.team_slug, e.player_slug, e.source]);
  const inserts = [
    ...chunkedInserts("seed_tmp.player", "slug, name, search, wikipedia, country_code, birth_date", playerRows, maxBytes),
    ...chunkedInserts("seed_tmp.edition_player", "tournament_slug, season_label, team_slug, player_slug, source", entryRows, maxBytes),
  ];

  const start = `${HEADER}
-- ${data.players.length} jugadores, ${data.entries.length} títulos de jugador (${data.tournamentSlugs.length} torneos), en ${inserts.length} partes.
-- Paso 1: tablas de paso. Va en un bloque DO porque \`db query\` corre un solo comando.
do $seed$
begin
  drop schema if exists seed_tmp cascade;
  create schema seed_tmp;
  revoke all on schema seed_tmp from public;
  create table seed_tmp.player (slug text, name text, search text, wikipedia text, country_code text, birth_date date);
  create table seed_tmp.edition_player (tournament_slug text, season_label text, team_slug text, player_slug text, source text);
end
$seed$;
`;

  // Los slugs pueden cambiar entre corridas (aparece un homónimo y "didi" pasa a ser
  // "didi-1928"), así que primero se liberan todos los slugs y después se reubica a cada
  // jugador por su artículo de Wikipedia (o por nombre y nacimiento si no tiene).
  const apply = `${HEADER}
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
if found <> ${playerRows.length} then
  raise exception 'Seed de jugadores: hay % de ${playerRows.length} jugadores cargados (¿se cortó a mitad de camino? volvé a correr pnpm db:seed)', found;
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
if expected <> ${entryRows.length} then
  raise exception 'Seed de jugadores: hay % de ${entryRows.length} títulos de jugador cargados (¿se cortó a mitad de camino? volvé a correr pnpm db:seed)', expected;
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
  and e.tournament_id in (select id from public.tournament where slug = any(${tournamentArray(data.tournamentSlugs)}))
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
`;

  return [
    { name: "04a_jugadores_inicio.sql", sql: start },
    ...inserts.map((sql, i) => ({
      name: `04b_jugadores_${String(i + 1).padStart(3, "0")}.sql`,
      sql: `${HEADER}\n-- Paso 2: parte ${i + 1} de ${inserts.length}.\n${sql}`,
    })),
    { name: "04c_jugadores_aplicar.sql", sql: apply },
  ];
}

function tournamentArray(slugs: string[]): string {
  return `array[${slugs.map(sqlValue).join(", ")}]::text[]`;
}

/**
 * Convierte docs/torneos.md en filas de `tournament` y en el SQL del seed.
 *
 * Funciones puras (sin I/O): las usa scripts/generate-tournament-seed.ts y
 * están cubiertas por tests. Los torneos se cargan SIN puntaje: este módulo
 * nunca genera nada para tournament_score.
 */
import type { Enums } from "@/types/database";

export type TournamentSeed = {
  slug: string;
  name: string;
  description: string | null;
  team_type: Enums<"team_type">;
  scope: Enums<"tournament_scope">;
  organizer: string;
  country_code: string | null;
  category: Enums<"team_category">;
  kind: Enums<"tournament_kind">;
  frequency: string | null;
  first_year: number | null;
  last_year: number | null;
  active: boolean;
  /** Posición en docs/orden.md (1 = más importante); la pone applyOrder. */
  queue_order?: number | null;
};

/** Países del alcance, por el nombre que usan los títulos de docs/torneos.md. */
const COUNTRY_CODES: Record<string, string> = {
  Argentina: "ARG",
  Brasil: "BRA",
  España: "ESP",
  Italia: "ITA",
  Inglaterra: "ENG",
  Francia: "FRA",
  Alemania: "GER",
  "Países Bajos": "NED",
  Portugal: "POR",
};

const SCOPES: Record<string, Enums<"tournament_scope">> = {
  mundial: "global",
  continental: "continental",
  intercontinental: "intercontinental",
  interconfederación: "intercontinental",
};

const CATEGORIES: Record<string, Enums<"team_category">> = {
  "sub-23": "u23",
  "sub-21": "u21",
  "sub-20": "u20",
  "sub-19": "u19",
  "sub-17": "u17",
};

/** Columna "Tipo" de las secciones nacionales. */
const DOMESTIC_KINDS: Record<string, Enums<"tournament_kind">> = {
  liga: "liga",
  "tabla anual": "liga",
  "torneo corto": "torneo_corto",
  "copa nacional": "copa",
  "copa de la liga": "copa_liga",
  supercopa: "supercopa",
  "final entre campeones": "final_campeones",
  "triangular de campeones": "triangular",
};

/**
 * Los torneos internacionales no tienen columna "Tipo": por defecto son `copa`.
 * Estas son las excepciones, por nombre (sin el paréntesis).
 */
const INTERNATIONAL_KIND_OVERRIDES: Record<string, Enums<"tournament_kind">> = {
  Finalissima: "final_campeones",
  "Copa Artemio Franchi": "final_campeones",
  "Copa Intercontinental": "final_campeones",
  "Copa Interamericana": "final_campeones",
  "Supercopa de la UEFA": "supercopa",
  "Recopa Sudamericana": "supercopa",
  "Copa Master de Supercopa": "supercopa",
  "Copa de Oro": "supercopa",
  "Copa Master de CONMEBOL": "supercopa",
};

type Section = {
  teamType: Enums<"team_type"> | null;
  scope: Enums<"tournament_scope"> | null;
  organizer: string | null;
  countryCode: string | null;
};

/** "Copa del Rey" -> "copa-del-rey" */
export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** "Copa de Portugal (Taça de Portugal)" -> { base: "Copa de Portugal", note: "Taça de Portugal" } */
export function splitName(raw: string): { base: string; note: string | null } {
  const match = raw.match(/^(.*?)\s*\((.*)\)\s*$/);
  if (!match) return { base: raw.trim(), note: null };
  return { base: match[1].trim(), note: match[2].trim() };
}

/** Saca las notas entre corchetes ("[definir…]") y los separadores sueltos. */
function clean(cell: string): string {
  return cell
    .replace(/\[[^\]]*\]/g, "")
    .replace(/\s*·\s*$/, "")
    .trim();
}

function years(text: string): number[] {
  return [...text.matchAll(/\b(1[89]\d{2}|20\d{2})\b/g)].map((m) => Number(m[1]));
}

/**
 * Interpreta "Estado" y "Frecuencia":
 * - "Histórico (1992–2017)" -> inactivo, 1992–2017
 * - "Activo (desde 2025)", "Nuevo (2026)", "4 años (desde 2025)" -> activo desde ese año
 */
export function parseLifespan(status: string, frequency: string | null) {
  const s = clean(status);
  const active = !/^hist[oó]rico/i.test(s);
  const statusYears = years(s);

  if (!active) {
    return {
      active,
      first_year: statusYears[0] ?? null,
      last_year: statusYears.length > 0 ? statusYears[statusYears.length - 1] : null,
    };
  }

  // Solo "(desde AAAA)" en la frecuencia marca el inicio del torneo. "Anual desde
  // 2025" describe un cambio de formato, no el año en que empezó.
  const fromFrequency = frequency?.match(/\(desde (\d{4})/)?.[1];
  const since = statusYears[0] ?? (fromFrequency ? Number(fromFrequency) : null);
  return { active, first_year: since, last_year: null };
}

function sectionFromHeading(level: number, title: string, current: Section): Section {
  const t = title.replace(/^[\d.]+\s*/, "").trim();

  if (level === 2) {
    if (/^selecciones/i.test(t)) return { teamType: "national", scope: null, organizer: null, countryCode: null };
    if (/internacionales/i.test(t)) return { teamType: "club", scope: null, organizer: null, countryCode: null };
    if (/nacionales/i.test(t)) return { teamType: "club", scope: "domestic", organizer: null, countryCode: null };
    return { teamType: null, scope: null, organizer: null, countryCode: null };
  }

  // Nivel 3: organizador de clubes internacionales o país de la sección nacional.
  if (current.scope === "domestic") {
    const { base, note } = splitName(t);
    const countryCode = COUNTRY_CODES[base];
    if (!countryCode) throw new Error(`País desconocido en docs/torneos.md: "${base}"`);
    return { ...current, countryCode, organizer: note ?? base };
  }
  if (current.teamType === "club") {
    if (t === "FIFA") return { ...current, organizer: "FIFA", scope: "global" };
    if (t === "UEFA" || t === "CONMEBOL") return { ...current, organizer: t, scope: "continental" };
  }
  return current;
}

function cellsOf(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());
}

/** Lee todas las tablas de torneos del markdown. */
export function parseTournamentsMarkdown(markdown: string): TournamentSeed[] {
  const rows: Array<Omit<TournamentSeed, "slug" | "name"> & { base: string; note: string | null }> = [];
  let section: Section = { teamType: null, scope: null, organizer: null, countryCode: null };
  let header: string[] | null = null;

  for (const line of markdown.split(/\r?\n/)) {
    const heading = line.match(/^(#{2,3})\s+(.*)$/);
    if (heading) {
      section = sectionFromHeading(heading[1].length, heading[2], section);
      header = null;
      continue;
    }

    if (!line.trim().startsWith("|")) {
      header = null;
      continue;
    }

    const cells = cellsOf(line);
    if (!header) {
      header = cells.map((c) => c.toLowerCase());
      continue;
    }
    if (cells.every((c) => /^:?-+:?$/.test(c))) continue;
    if (!section.teamType) continue;

    const col = (name: string) => {
      const i = header!.indexOf(name);
      return i >= 0 ? clean(cells[i] ?? "") : null;
    };

    const { base, note } = splitName(clean(cells[0]));
    const rawFrequency = col("frecuencia");
    const frequency = rawFrequency && rawFrequency !== "—" ? rawFrequency : null;
    const lifespan = parseLifespan(col("estado") ?? "Activo", frequency);

    const organizer = col("organiza") ?? section.organizer;
    if (!organizer) throw new Error(`No se pudo deducir el organizador de "${base}"`);

    // Sin columna "Ámbito" (juveniles): FIFA o COI es global, el resto continental.
    const ambito = col("ámbito")?.toLowerCase();
    const scope =
      section.scope === "domestic"
        ? "domestic"
        : ambito
          ? SCOPES[ambito]
          : (section.scope ?? (/FIFA|COI/.test(organizer) ? "global" : "continental"));
    if (!scope) throw new Error(`No se pudo deducir el ámbito de "${base}"`);

    const categoryCell = col("categoría")?.toLowerCase();
    const category = categoryCell ? CATEGORIES[categoryCell] : "senior";
    if (!category) throw new Error(`Categoría desconocida en "${base}": ${categoryCell}`);

    const tipo = col("tipo")?.toLowerCase();
    let kind: Enums<"tournament_kind">;
    if (tipo) {
      const domesticKind = DOMESTIC_KINDS[tipo];
      if (!domesticKind) throw new Error(`Tipo desconocido en "${base}": ${tipo}`);
      kind = domesticKind;
    } else {
      kind = INTERNATIONAL_KIND_OVERRIDES[base] ?? "copa";
    }

    rows.push({
      base,
      note,
      description: note,
      team_type: section.teamType,
      scope,
      organizer,
      country_code: scope === "domestic" ? section.countryCode : null,
      category,
      kind,
      frequency,
      ...lifespan,
    });
  }

  // Si dos torneos comparten nombre base en el mismo país (o ambos son
  // internacionales), el paréntesis forma parte del nombre para distinguirlos.
  const key = (r: (typeof rows)[number]) => `${r.country_code ?? "INT"}|${r.base}`;
  const counts = new Map<string, number>();
  rows.forEach((r) => counts.set(key(r), (counts.get(key(r)) ?? 0) + 1));

  const tournaments = rows.map(({ base, note, ...rest }) => {
    const duplicated = (counts.get(key({ base, note, ...rest })) ?? 0) > 1;
    const name = duplicated && note ? `${base} (${note})` : base;
    const slugBase = slugify(name);
    return {
      ...rest,
      name,
      description: duplicated ? null : rest.description,
      // Los torneos nacionales llevan el país en el slug: "trofeo-de-campeones-arg".
      slug: rest.country_code ? `${slugBase}-${rest.country_code.toLowerCase()}` : slugBase,
    };
  });

  const seen = new Set<string>();
  for (const t of tournaments) {
    if (seen.has(t.slug)) throw new Error(`Slug repetido: ${t.slug}`);
    seen.add(t.slug);
  }

  return tournaments;
}

export function sqlValue(value: string | number | boolean | null): string {
  if (value === null) return "null";
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return `'${value.replace(/'/g, "''")}'`;
}

/**
 * SQL idempotente: inserta o actualiza por slug los datos descriptivos.
 * Nunca toca el estado ni el puntaje de un torneo ya existente.
 */
export function buildTournamentSeedSql(tournaments: TournamentSeed[]): string {
  const values = tournaments
    .map((t, index) =>
      [
        index + 1,
        t.slug,
        t.name,
        t.description,
        t.team_type,
        t.scope,
        t.organizer,
        t.country_code,
        t.category,
        t.kind,
        t.frequency,
        t.first_year,
        t.last_year,
        t.active,
        t.queue_order ?? null,
      ]
        .map(sqlValue)
        .join(", "),
    )
    .map((row) => `  (${row})`)
    .join(",\n");

  return `-- GENERADO por \`pnpm db:seed:generate\` a partir de docs/torneos.md. No editar a mano.
-- ${tournaments.length} torneos, todos sin puntaje (estado pending).

insert into public.tournament (
  slug, name, description, team_type, scope, organizer, country_id,
  category, kind, frequency, first_year, last_year, active, queue_order
)
select
  v.slug, v.name, v.description, v.team_type::public.team_type, v.scope::public.tournament_scope,
  v.organizer, c.id, v.category::public.team_category, v.kind::public.tournament_kind,
  v.frequency, v.first_year::smallint, v.last_year::smallint, v.active, v.queue_order::smallint
from (values
${values}
) as v(ord, slug, name, description, team_type, scope, organizer, country_code,
       category, kind, frequency, first_year, last_year, active, queue_order)
left join public.country c on c.code = v.country_code
order by v.ord
on conflict (slug) do update set
  name        = excluded.name,
  description = excluded.description,
  team_type   = excluded.team_type,
  scope       = excluded.scope,
  organizer   = excluded.organizer,
  country_id  = excluded.country_id,
  category    = excluded.category,
  kind        = excluded.kind,
  frequency   = excluded.frequency,
  first_year  = excluded.first_year,
  last_year   = excluded.last_year,
  active      = excluded.active,
  queue_order = excluded.queue_order;
`;
}

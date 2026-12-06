import type { SupabaseClient } from "@supabase/supabase-js";
import { buildPalmares, normalizeSearch, type Palmares } from "@/lib/scoring/palmares";
import type { TeamRef } from "@/lib/stream/facts";
import type { Database, Enums } from "@/types/database";

type Client = SupabaseClient<Database>;

/** Un resultado del buscador. Las selecciones juveniles se suman a la mayor de su país. */
export type DirectoryEntry = {
  team: TeamRef;
  fullName: string;
  countryName: string;
  titles: number;
  scoredTitles: number;
  points: number;
  /** Texto normalizado para buscar (nombre, nombre corto y país). */
  search: string;
};

export type TeamSection = {
  label: string;
  category: Enums<"team_category">;
  palmares: Palmares;
};

export type TeamProfile = {
  team: TeamRef;
  fullName: string;
  countryName: string;
  sections: TeamSection[];
  total: number;
  titles: number;
  scoredTitles: number;
};

const CATEGORY_ORDER: Array<Enums<"team_category">> = ["senior", "u23", "u21", "u20", "u19", "u17"];
const SECTION_LABELS: Record<Enums<"team_category">, string> = {
  senior: "Mayores",
  u23: "Sub-23",
  u21: "Sub-21",
  u20: "Sub-20",
  u19: "Sub-19",
  u17: "Sub-17",
};

type TeamRow = {
  id: number;
  slug: string;
  name: string;
  short_name: string | null;
  type: Enums<"team_type">;
  category: Enums<"team_category">;
  country_id: number;
  crest_url: string | null;
};

const TEAM_COLUMNS = "id, slug, name, short_name, type, category, country_id, crest_url";

function teamRef(row: TeamRow, countryCode: string): TeamRef {
  return { slug: row.slug, name: row.short_name ?? row.name, type: row.type, countryCode, crestUrl: row.crest_url };
}

function fail(what: string, error: { message: string } | null): never {
  throw new Error(`No se pudo cargar ${what}: ${error?.message ?? "sin datos"}`);
}

/** Todos los equipos con al menos un título, para el buscador. */
export async function loadTeamDirectory(supabase: Client): Promise<{
  entries: DirectoryEntry[];
  countries: Array<{ code: string; name: string }>;
}> {
  const [teams, summaries, countries] = await Promise.all([
    supabase.from("team").select(TEAM_COLUMNS).returns<TeamRow[]>(),
    supabase.from("team_summary").select("team_id, titles, scored_titles, points"),
    supabase.from("country").select("id, code, name").order("name"),
  ]);
  if (teams.error || !teams.data) fail("los equipos", teams.error);
  if (summaries.error || !summaries.data) fail("los títulos", summaries.error);
  if (countries.error || !countries.data) fail("los países", countries.error);

  const countryById = new Map(countries.data.map((c) => [c.id, c]));
  const summaryById = new Map(summaries.data.map((s) => [s.team_id, s]));

  // Clubes: uno por equipo. Selecciones: una por país (la mayor si existe), sumando sus juveniles.
  const groups = new Map<string, TeamRow[]>();
  for (const team of teams.data) {
    if (!summaryById.has(team.id)) continue;
    const key = team.type === "club" ? `club:${team.id}` : `national:${team.country_id}`;
    groups.set(key, [...(groups.get(key) ?? []), team]);
  }

  const entries: DirectoryEntry[] = [];
  for (const members of groups.values()) {
    const main = [...members].sort(
      (a, b) => CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category),
    )[0];
    const country = countryById.get(main.country_id);
    if (!country) continue;
    const totals = members.reduce(
      (acc, m) => {
        const s = summaryById.get(m.id);
        return s
          ? { titles: acc.titles + s.titles, scoredTitles: acc.scoredTitles + s.scored_titles, points: acc.points + s.points }
          : acc;
      },
      { titles: 0, scoredTitles: 0, points: 0 },
    );
    const ref = teamRef(main, country.code);
    const fullName = main.type === "national" ? country.name : main.name;
    entries.push({
      team: main.type === "national" ? { ...ref, name: country.name } : ref,
      fullName,
      countryName: country.name,
      ...totals,
      search: normalizeSearch(`${fullName} ${main.short_name ?? ""} ${country.name}`),
    });
  }

  entries.sort((a, b) => b.points - a.points || b.titles - a.titles || a.fullName.localeCompare(b.fullName, "es"));
  const usedCountries = new Set(entries.map((e) => e.team.countryCode));
  return {
    entries,
    countries: countries.data.filter((c) => usedCountries.has(c.code)).map(({ code, name }) => ({ code, name })),
  };
}

/** Ficha de un equipo: todo lo ganado, por torneo, con puntos. null si no existe. */
export async function loadTeamProfile(supabase: Client, slug: string): Promise<TeamProfile | null> {
  const { data: team, error } = await supabase
    .from("team")
    .select(TEAM_COLUMNS)
    .eq("slug", slug)
    .returns<TeamRow[]>()
    .maybeSingle();
  if (error) fail("el equipo", error);
  if (!team) return null;

  const { data: country, error: countryError } = await supabase
    .from("country")
    .select("code, name")
    .eq("id", team.country_id)
    .single();
  if (countryError || !country) fail("el país", countryError);

  // Una selección muestra también sus juveniles (suman al ranking de selecciones de su país).
  let members: TeamRow[] = [team];
  if (team.type === "national") {
    const { data, error: membersError } = await supabase
      .from("team")
      .select(TEAM_COLUMNS)
      .eq("type", "national")
      .eq("country_id", team.country_id)
      .returns<TeamRow[]>();
    if (membersError || !data) fail("las selecciones", membersError);
    members = data;
  }

  const ids = members.map((m) => m.id);
  const [editions, tournaments] = await Promise.all([
    supabase
      .from("edition")
      .select("champion_team_id, tournament_id, season_label, year_end, shared")
      .in("champion_team_id", ids)
      .range(0, 4999),
    supabase.from("tournament_public").select("id, slug, name, points"),
  ]);
  if (editions.error || !editions.data) fail("los títulos", editions.error);
  if (tournaments.error || !tournaments.data) fail("los torneos", tournaments.error);

  const tournamentById = new Map(tournaments.data.map((t) => [t.id, t]));
  const sections: TeamSection[] = [];
  for (const member of [...members].sort(
    (a, b) => CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category),
  )) {
    const titles = editions.data
      .filter((e) => e.champion_team_id === member.id)
      .flatMap((e) => {
        const t = tournamentById.get(e.tournament_id);
        return t
          ? [{
              tournamentId: t.id,
              tournamentSlug: t.slug,
              tournamentName: t.name,
              season: e.season_label,
              yearEnd: e.year_end,
              shared: e.shared,
              points: t.points,
            }]
          : [];
      });
    if (titles.length === 0) continue;
    sections.push({ label: SECTION_LABELS[member.category], category: member.category, palmares: buildPalmares(titles) });
  }

  return {
    team: teamRef(team, country.code),
    fullName: team.type === "national" ? country.name : team.name,
    countryName: country.name,
    sections,
    total: sections.reduce((sum, s) => sum + s.palmares.total, 0),
    titles: sections.reduce((sum, s) => sum + s.palmares.titles, 0),
    scoredTitles: sections.reduce((sum, s) => sum + s.palmares.scoredTitles, 0),
  };
}

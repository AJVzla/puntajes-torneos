import type { SupabaseClient } from "@supabase/supabase-js";
import { buildPalmares, normalizeSearch, type Palmares } from "@/lib/scoring/palmares";
import type { Database } from "@/types/database";

type Client = SupabaseClient<Database>;

/** Un resultado del buscador de jugadores. */
export type PlayerEntry = {
  slug: string;
  name: string;
  countryCode: string | null;
  titles: number;
  scoredTitles: number;
  points: number;
};

export type PlayerProfile = {
  slug: string;
  name: string;
  countryCode: string | null;
  countryName: string | null;
  birthDate: string | null;
  wikipedia: string | null;
  palmares: Palmares;
  /** Fuentes de los planteles (sin repetir). */
  sources: string[];
};

export const PLAYER_PAGE_SIZE = 60;

function fail(what: string, error: { message: string } | null): never {
  throw new Error(`No se pudo cargar ${what}: ${error?.message ?? "sin datos"}`);
}

/**
 * Busca en la base (los planteles completos de clubes pueden ser decenas de
 * miles de jugadores): cada palabra tiene que estar en el nombre, sin acentos.
 */
export async function searchPlayers(
  supabase: Client,
  { query, country }: { query: string; country: string | null },
): Promise<{ entries: PlayerEntry[]; total: number }> {
  let request = supabase
    .from("player_summary")
    .select("slug, name, country_code, titles, scored_titles, points", { count: "exact" });
  for (const word of normalizeSearch(query).split(" ").filter(Boolean)) {
    request = request.ilike("search", `%${word}%`);
  }
  if (country) request = request.eq("country_code", country);
  const { data, error, count } = await request
    .order("points", { ascending: false })
    .order("titles", { ascending: false })
    .order("name")
    .range(0, PLAYER_PAGE_SIZE - 1);
  if (error || !data) fail("los jugadores", error);
  return {
    entries: data.map((p) => ({
      slug: p.slug,
      name: p.name,
      countryCode: p.country_code,
      titles: p.titles,
      scoredTitles: p.scored_titles,
      points: p.points,
    })),
    total: count ?? data.length,
  };
}

/** Países (selección del jugador) que tienen algún jugador campeón, para el filtro. */
export async function loadPlayerCountries(supabase: Client): Promise<Array<{ code: string; name: string }>> {
  const [players, countries] = await Promise.all([
    supabase.from("player").select("country_id").not("country_id", "is", null).range(0, 49999),
    supabase.from("country").select("id, code, name").order("name"),
  ]);
  if (players.error || !players.data) fail("los jugadores", players.error);
  if (countries.error || !countries.data) fail("los países", countries.error);
  const used = new Set(players.data.map((p) => p.country_id));
  return countries.data.filter((c) => used.has(c.id)).map(({ code, name }) => ({ code, name }));
}

/** Ficha de un jugador: cada título con su equipo y los puntos. null si no existe. */
export async function loadPlayerProfile(supabase: Client, slug: string): Promise<PlayerProfile | null> {
  const { data: player, error } = await supabase
    .from("player")
    .select("id, slug, name, wikipedia, country_id, birth_date")
    .eq("slug", slug)
    .maybeSingle();
  if (error) fail("el jugador", error);
  if (!player) return null;

  const { data: squads, error: squadsError } = await supabase
    .from("edition_player")
    .select("edition_id, source")
    .eq("player_id", player.id);
  if (squadsError || !squads) fail("los títulos", squadsError);

  const [editions, tournaments, country] = await Promise.all([
    supabase
      .from("edition")
      .select("id, tournament_id, season_label, year_end, shared, champion_team_id")
      .in("id", squads.map((s) => s.edition_id)),
    supabase.from("tournament_public").select("id, slug, name, points"),
    player.country_id
      ? supabase.from("country").select("code, name").eq("id", player.country_id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  if (editions.error || !editions.data) fail("los títulos", editions.error);
  if (tournaments.error || !tournaments.data) fail("los torneos", tournaments.error);
  if (country.error) fail("el país", country.error);

  const teamIds = [...new Set(editions.data.flatMap((e) => (e.champion_team_id ? [e.champion_team_id] : [])))];
  const { data: teams, error: teamsError } = await supabase
    .from("team")
    .select("id, name, short_name, type, country_id")
    .in("id", teamIds);
  if (teamsError || !teams) fail("los equipos", teamsError);
  const { data: teamCountries, error: teamCountriesError } = await supabase
    .from("country")
    .select("id, name")
    .in("id", [...new Set(teams.map((t) => t.country_id))]);
  if (teamCountriesError || !teamCountries) fail("los países", teamCountriesError);

  const countryNameById = new Map(teamCountries.map((c) => [c.id, c.name]));
  const teamNameById = new Map(
    teams.map((t) => [t.id, t.type === "national" ? (countryNameById.get(t.country_id) ?? t.name) : t.name]),
  );
  const tournamentById = new Map(tournaments.data.map((t) => [t.id, t]));
  const titles = editions.data.flatMap((e) => {
    const t = tournamentById.get(e.tournament_id);
    if (!t) return [];
    const team = e.champion_team_id ? teamNameById.get(e.champion_team_id) : undefined;
    return [{
      tournamentId: t.id,
      tournamentSlug: t.slug,
      tournamentName: t.name,
      season: e.season_label,
      yearEnd: e.year_end,
      shared: e.shared,
      points: t.points,
      ...(team ? { team } : {}),
    }];
  });

  return {
    slug: player.slug,
    name: player.name,
    countryCode: country.data?.code ?? null,
    countryName: country.data?.name ?? null,
    birthDate: player.birth_date,
    wikipedia: player.wikipedia,
    palmares: buildPalmares(titles),
    sources: [...new Set(squads.map((s) => s.source))].sort(),
  };
}

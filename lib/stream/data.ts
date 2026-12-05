import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import {
  buildTournamentFacts,
  type EditionRef,
  type TournamentFacts,
} from "./facts";
import type { ControlState, ControlTournament } from "./types";

/**
 * Carga todo lo que necesita el panel de control. Usar solo con el cliente de
 * un admin: lee tournament_score, que RLS solo deja ver al admin.
 */
export async function loadControlData(supabase: SupabaseClient<Database>) {
  const [tournaments, scores, countries, state] = await Promise.all([
    supabase
      .from("tournament")
      .select(
        "id, name, team_type, scope, category, country_id, organizer, active, status, revealed_at",
      )
      // Orden de importancia de docs/orden.md; los que no lo tienen van al final.
      .order("queue_order", { ascending: true, nullsFirst: false })
      .order("id"),
    supabase.from("tournament_score").select("tournament_id, points"),
    supabase.from("country").select("id, code, name").order("name"),
    supabase
      .from("stream_state")
      .select("phase, current_tournament_id, revealed_points, session_id")
      .eq("id", 1)
      .single(),
  ]);

  if (tournaments.error || scores.error || countries.error || state.error) {
    const error =
      tournaments.error ?? scores.error ?? countries.error ?? state.error;
    throw new Error(`No se pudo cargar el panel: ${error?.message}`);
  }

  const pointsById = new Map(
    scores.data.map((s) => [s.tournament_id, s.points]),
  );
  const countryById = new Map(countries.data.map((c) => [c.id, c.code]));

  let session: ControlState["session"] = null;
  if (state.data.session_id) {
    const { data } = await supabase
      .from("stream_session")
      .select("id, title, started_at, ended_at")
      .eq("id", state.data.session_id)
      .maybeSingle();
    if (data && !data.ended_at)
      session = { id: data.id, title: data.title, startedAt: data.started_at };
  }

  const list: ControlTournament[] = tournaments.data.map((t) => ({
    id: t.id,
    name: t.name,
    teamType: t.team_type,
    scope: t.scope,
    category: t.category,
    countryCode: t.country_id ? (countryById.get(t.country_id) ?? null) : null,
    organizer: t.organizer,
    active: t.active,
    status: t.status,
    points: pointsById.get(t.id) ?? null,
    revealedAt: t.revealed_at,
  }));

  const controlState: ControlState = {
    phase: state.data.phase,
    currentTournamentId: state.data.current_tournament_id,
    revealedPoints: state.data.revealed_points,
    session,
  };

  // Los filtros de la cola solo ofrecen países que tienen torneos nacionales.
  const domesticCountries = new Set(tournaments.data.map((t) => t.country_id));
  const facts = controlState.currentTournamentId
    ? await loadTournamentFacts(
        supabase,
        controlState.currentTournamentId,
        countryById,
      )
    : null;

  return {
    tournaments: list,
    countries: countries.data
      .filter((c) => domesticCountries.has(c.id))
      .map((c) => ({ code: c.code, name: c.name })),
    state: controlState,
    facts,
  };
}

/** Ficha de un torneo: frecuencia, desde cuándo, últimos campeones y máximo ganador. Lectura pública. */
export async function loadTournamentFacts(
  supabase: SupabaseClient<Database>,
  tournamentId: number,
  countryCodeById: Map<number, string>,
): Promise<TournamentFacts | null> {
  const [tournament, editions] = await Promise.all([
    supabase
      .from("tournament")
      .select("id, description, frequency, first_year, last_year, active")
      .eq("id", tournamentId)
      .maybeSingle(),
    supabase
      .from("edition")
      .select("season_label, year_end, champion_team_id")
      .eq("tournament_id", tournamentId)
      .not("champion_team_id", "is", null),
  ]);
  if (tournament.error || editions.error) {
    throw new Error(
      `No se pudo cargar la ficha: ${(tournament.error ?? editions.error)?.message}`,
    );
  }
  if (!tournament.data) return null;

  const teamIds = [
    ...new Set(
      editions.data.map((e) => e.champion_team_id).filter((id) => id !== null),
    ),
  ];
  const teams = teamIds.length
    ? await supabase
        .from("team")
        .select("id, slug, name, short_name, type, country_id, crest_url")
        .in("id", teamIds)
    : { data: [], error: null };
  if (teams.error)
    throw new Error(`No se pudo cargar la ficha: ${teams.error.message}`);

  const teamById = new Map(teams.data.map((t) => [t.id, t]));
  const refs: EditionRef[] = editions.data.flatMap((e) => {
    const team =
      e.champion_team_id === null
        ? undefined
        : teamById.get(e.champion_team_id);
    if (!team) return [];
    return [
      {
        season: e.season_label,
        yearEnd: e.year_end,
        team: {
          slug: team.slug,
          name: team.short_name ?? team.name,
          type: team.type,
          countryCode: countryCodeById.get(team.country_id) ?? "",
          crestUrl: team.crest_url,
        },
      },
    ];
  });

  const t = tournament.data;
  return buildTournamentFacts(
    {
      id: t.id,
      description: t.description,
      frequency: t.frequency,
      firstYear: t.first_year,
      lastYear: t.last_year,
      active: t.active,
    },
    refs,
  );
}

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type { ControlState, ControlTournament } from "./types";

/**
 * Carga todo lo que necesita el panel de control. Usar solo con el cliente de
 * un admin: lee tournament_score, que RLS solo deja ver al admin.
 */
export async function loadControlData(supabase: SupabaseClient<Database>) {
  const [tournaments, scores, countries, state] = await Promise.all([
    supabase
      .from("tournament")
      .select("id, name, team_type, scope, category, country_id, organizer, active, status, revealed_at")
      .order("id"),
    supabase.from("tournament_score").select("tournament_id, points"),
    supabase.from("country").select("id, code, name").order("name"),
    supabase.from("stream_state").select("phase, current_tournament_id, revealed_points, session_id").eq("id", 1).single(),
  ]);

  if (tournaments.error || scores.error || countries.error || state.error) {
    const error = tournaments.error ?? scores.error ?? countries.error ?? state.error;
    throw new Error(`No se pudo cargar el panel: ${error?.message}`);
  }

  const pointsById = new Map(scores.data.map((s) => [s.tournament_id, s.points]));
  const countryById = new Map(countries.data.map((c) => [c.id, c.code]));

  let session: ControlState["session"] = null;
  if (state.data.session_id) {
    const { data } = await supabase
      .from("stream_session")
      .select("id, title, started_at, ended_at")
      .eq("id", state.data.session_id)
      .maybeSingle();
    if (data && !data.ended_at) session = { id: data.id, title: data.title, startedAt: data.started_at };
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

  return {
    tournaments: list,
    countries: countries.data.map((c) => ({ code: c.code, name: c.name })),
    state: controlState,
  };
}

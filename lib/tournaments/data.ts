import type { SupabaseClient } from "@supabase/supabase-js";
import { loadTournamentFacts } from "@/lib/stream/data";
import type { TournamentFacts } from "@/lib/stream/facts";
import type { Database, Enums } from "@/types/database";

export type TournamentProfile = {
  slug: string;
  name: string;
  teamType: Enums<"team_type">;
  scope: Enums<"tournament_scope">;
  category: Enums<"team_category">;
  organizer: string;
  country: { code: string; name: string } | null;
  /** Solo si el puntaje ya se publicó: tournament_public no expone los demás. */
  points: number | null;
  facts: TournamentFacts;
};

/** Ficha pública de un torneo: datos, puntaje publicado, podio y todos sus campeones. */
export async function loadTournamentProfile(
  supabase: SupabaseClient<Database>,
  slug: string,
): Promise<TournamentProfile | null> {
  const [tournament, countries] = await Promise.all([
    supabase
      .from("tournament_public")
      .select("id, slug, name, team_type, scope, category, organizer, country_id, points")
      .eq("slug", slug)
      .maybeSingle(),
    supabase.from("country").select("id, code, name"),
  ]);
  if (tournament.error || countries.error) {
    throw new Error(`No se pudo cargar el torneo: ${(tournament.error ?? countries.error)?.message}`);
  }
  const t = tournament.data;
  if (!t) return null;

  const countryById = new Map(countries.data.map((c) => [c.id, c]));
  const facts = await loadTournamentFacts(
    supabase,
    t.id,
    new Map(countries.data.map((c) => [c.id, c.code])),
  );
  if (!facts) return null;

  const country = t.country_id ? countryById.get(t.country_id) : undefined;
  return {
    slug: t.slug,
    name: t.name,
    teamType: t.team_type,
    scope: t.scope,
    category: t.category,
    organizer: t.organizer,
    country: country ? { code: country.code, name: country.name } : null,
    points: t.points,
    facts,
  };
}

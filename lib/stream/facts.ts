/**
 * Datos de la ficha de un torneo (presentación en el panel y en /live).
 * Todo sale de las ediciones cargadas: nada se escribe a mano.
 */
import type { Enums } from "@/types/database";

export type TeamRef = {
  slug: string;
  /** Nombre corto para mostrar ("Argentina", no "Argentina Sub-20"). */
  name: string;
  type: Enums<"team_type">;
  countryCode: string;
  crestUrl: string | null;
};

export type EditionRef = { season: string; yearEnd: number; team: TeamRef };

export type ChampionSeason = { season: string; yearEnd: number; teams: TeamRef[] };

export type TopWinner = { teams: TeamRef[]; titles: number };

export type TournamentFacts = {
  tournamentId: number;
  frequency: string | null;
  since: number | null;
  until: number | null;
  active: boolean;
  editionsCount: number;
  recent: ChampionSeason[];
  topWinner: TopWinner | null;
};

type TournamentInfo = {
  id: number;
  frequency: string | null;
  firstYear: number | null;
  lastYear: number | null;
  active: boolean;
};

const RECENT_COUNT = 5;

/** Primer año que aparece en la temporada: "1929-30" -> 1929. */
export function seasonStartYear(season: string): number | null {
  const match = season.match(/\b(1[89]\d{2}|20\d{2})\b/);
  return match ? Number(match[1]) : null;
}

/** Agrupa por temporada (un título compartido tiene varios campeones) y ordena de la más nueva a la más vieja. */
export function groupBySeason(editions: EditionRef[]): ChampionSeason[] {
  const bySeason = new Map<string, ChampionSeason>();
  for (const e of editions) {
    const entry = bySeason.get(e.season) ?? { season: e.season, yearEnd: e.yearEnd, teams: [] };
    entry.teams.push(e.team);
    bySeason.set(e.season, entry);
  }
  return [...bySeason.values()].sort(
    (a, b) => b.yearEnd - a.yearEnd || b.season.localeCompare(a.season, "es", { numeric: true }),
  );
}

/** El o los equipos con más títulos (si hay empate, todos, ordenados por nombre). */
export function topWinner(editions: EditionRef[]): TopWinner | null {
  const counts = new Map<string, { team: TeamRef; titles: number }>();
  for (const { team } of editions) {
    const entry = counts.get(team.slug) ?? { team, titles: 0 };
    entry.titles += 1;
    counts.set(team.slug, entry);
  }
  const max = Math.max(0, ...[...counts.values()].map((c) => c.titles));
  if (max === 0) return null;
  const teams = [...counts.values()]
    .filter((c) => c.titles === max)
    .map((c) => c.team)
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
  return { teams, titles: max };
}

/**
 * Frecuencia deducida de las ediciones cuando el catálogo no la tiene (torneos
 * históricos): "4 años" si fue regular, o el rango "2–4 años" si no.
 */
export function inferFrequency(yearEnds: number[]): string | null {
  const years = [...new Set(yearEnds)].sort((a, b) => a - b);
  if (years.length < 3) return null;
  const gaps = years.slice(1).map((y, i) => y - years[i]).sort((a, b) => a - b);
  const [min, max] = [gaps[0], gaps[gaps.length - 1]];
  if (min === max) return min === 1 ? "Anual" : `${min} años`;
  return `${min}–${max} años`;
}

export function buildTournamentFacts(tournament: TournamentInfo, editions: EditionRef[]): TournamentFacts {
  const seasons = groupBySeason(editions);
  const oldest = seasons.at(-1);
  return {
    tournamentId: tournament.id,
    frequency: tournament.frequency ?? inferFrequency(editions.map((e) => e.yearEnd)),
    since: tournament.firstYear ?? (oldest ? seasonStartYear(oldest.season) : null),
    until: tournament.active ? null : (tournament.lastYear ?? seasons[0]?.yearEnd ?? null),
    active: tournament.active,
    editionsCount: seasons.length,
    recent: seasons.slice(0, RECENT_COUNT),
    topWinner: topWinner(editions),
  };
}

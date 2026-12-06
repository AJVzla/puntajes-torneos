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

export type ChampionSeason = {
  season: string;
  yearEnd: number;
  teams: TeamRef[];
};

/** Un escalón del podio de máximos ganadores: todos los equipos empatados con esa cantidad de títulos. */
export type PodiumStep = { rank: number; teams: TeamRef[]; titles: number };

export type TournamentFacts = {
  tournamentId: number;
  /** Contexto breve para mostrar debajo del nombre. */
  description: string | null;
  frequency: string | null;
  since: number | null;
  until: number | null;
  active: boolean;
  editionsCount: number;
  recent: ChampionSeason[];
  /** Todas las temporadas con campeón, de la más nueva a la más vieja. */
  champions: ChampionSeason[];
  /** Los 3 con más títulos (con empates puede haber más equipos). */
  topWinners: PodiumStep[];
};

type TournamentInfo = {
  id: number;
  description?: string | null;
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
    const entry = bySeason.get(e.season) ?? {
      season: e.season,
      yearEnd: e.yearEnd,
      teams: [],
    };
    entry.teams.push(e.team);
    bySeason.set(e.season, entry);
  }
  return [...bySeason.values()].sort(
    (a, b) =>
      b.yearEnd - a.yearEnd ||
      b.season.localeCompare(a.season, "es", { numeric: true }),
  );
}

/**
 * Podio de máximos ganadores: agrupa por cantidad de títulos y toma escalones mientras su
 * posición (1 + equipos con más títulos) no pase de `places`. Los empatados quedan juntos.
 */
export function topWinners(editions: EditionRef[], places = 3): PodiumStep[] {
  const counts = new Map<string, { team: TeamRef; titles: number }>();
  for (const { team } of editions) {
    const entry = counts.get(team.slug) ?? { team, titles: 0 };
    entry.titles += 1;
    counts.set(team.slug, entry);
  }
  const byTitles = new Map<number, TeamRef[]>();
  for (const { team, titles } of counts.values())
    byTitles.set(titles, [...(byTitles.get(titles) ?? []), team]);
  const steps: PodiumStep[] = [];
  let rank = 1;
  for (const [titles, group] of [...byTitles.entries()].sort(
    (a, b) => b[0] - a[0],
  )) {
    if (rank > places) break;
    const teams = group.sort((a, b) => a.name.localeCompare(b.name, "es"));
    steps.push({ rank, teams, titles });
    rank += teams.length;
  }
  return steps;
}

/**
 * Frecuencia deducida de las ediciones cuando el catálogo no la tiene. Si la
 * mayoría de los intervalos son iguales (70 % o más) se usa ese ("Anual",
 * "4 años"), aunque haya huecos por guerras; si no, el rango ("2–4 años").
 */
export function inferFrequency(yearEnds: number[]): string | null {
  const years = [...new Set(yearEnds)].sort((a, b) => a - b);
  if (years.length < 3) return null;
  const gaps = years.slice(1).map((y, i) => y - years[i]);
  const counts = new Map<number, number>();
  for (const gap of gaps) counts.set(gap, (counts.get(gap) ?? 0) + 1);
  const [mode, modeCount] = [...counts.entries()].sort(
    (a, b) => b[1] - a[1] || a[0] - b[0],
  )[0];
  if (modeCount / gaps.length >= 0.7)
    return mode === 1 ? "Anual" : `${mode} años`;
  return `${Math.min(...gaps)}–${Math.max(...gaps)} años`;
}

export function buildTournamentFacts(
  tournament: TournamentInfo,
  editions: EditionRef[],
): TournamentFacts {
  const seasons = groupBySeason(editions);
  const oldest = seasons.at(-1);
  return {
    tournamentId: tournament.id,
    description: tournament.description ?? null,
    frequency:
      tournament.frequency ?? inferFrequency(editions.map((e) => e.yearEnd)),
    since:
      tournament.firstYear ?? (oldest ? seasonStartYear(oldest.season) : null),
    until: tournament.active
      ? null
      : (tournament.lastYear ?? seasons[0]?.yearEnd ?? null),
    active: tournament.active,
    editionsCount: seasons.length,
    recent: seasons.slice(0, RECENT_COUNT),
    champions: seasons,
    topWinners: topWinners(editions),
  };
}

/**
 * Palmarés de un equipo: títulos agrupados por torneo y puntos totales.
 * Solo suman los torneos con puntaje publicado (`points` no nulo); el resto
 * aparece como "sin puntuar". Un título compartido vale lo mismo que uno solo.
 */

export type TitleInput = {
  tournamentId: number;
  tournamentSlug: string;
  tournamentName: string;
  season: string;
  yearEnd: number;
  shared: boolean;
  /** Puntaje publicado del torneo, o null si todavía no se puntuó. */
  points: number | null;
  /** Con qué equipo lo ganó (fichas de jugador). */
  team?: string;
};

export type TitleSeason = { season: string; yearEnd: number; shared: boolean; team?: string };

export type PalmaresLine = {
  tournamentId: number;
  slug: string;
  name: string;
  titles: number;
  /** De la más nueva a la más vieja. */
  seasons: TitleSeason[];
  /** Puntos por título (el puntaje del torneo), o null si no se puntuó. */
  points: number | null;
  subtotal: number;
};

export type Palmares = {
  total: number;
  titles: number;
  /** Títulos de torneos ya puntuados (los que suman). */
  scoredTitles: number;
  /** Puntuados primero, de mayor a menor aporte; después los sin puntuar, por cantidad de títulos. */
  lines: PalmaresLine[];
};

export function buildPalmares(titles: TitleInput[]): Palmares {
  const byTournament = new Map<number, PalmaresLine>();
  for (const t of titles) {
    const line = byTournament.get(t.tournamentId) ?? {
      tournamentId: t.tournamentId,
      slug: t.tournamentSlug,
      name: t.tournamentName,
      titles: 0,
      seasons: [],
      points: t.points,
      subtotal: 0,
    };
    line.titles += 1;
    line.seasons.push({ season: t.season, yearEnd: t.yearEnd, shared: t.shared, ...(t.team ? { team: t.team } : {}) });
    line.subtotal = line.points === null ? 0 : line.points * line.titles;
    byTournament.set(t.tournamentId, line);
  }

  const lines = [...byTournament.values()];
  for (const line of lines) {
    line.seasons.sort((a, b) => b.yearEnd - a.yearEnd || b.season.localeCompare(a.season));
  }
  lines.sort((a, b) => {
    const scoredA = a.points !== null;
    const scoredB = b.points !== null;
    if (scoredA !== scoredB) return scoredA ? -1 : 1;
    return b.subtotal - a.subtotal || b.titles - a.titles || a.name.localeCompare(b.name, "es");
  });

  return {
    total: lines.reduce((sum, l) => sum + l.subtotal, 0),
    titles: titles.length,
    scoredTitles: lines.filter((l) => l.points !== null).reduce((sum, l) => sum + l.titles, 0),
    lines,
  };
}

/** Para buscar sin importar mayúsculas ni acentos: "São Paulo" -> "sao paulo". */
export function normalizeSearch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

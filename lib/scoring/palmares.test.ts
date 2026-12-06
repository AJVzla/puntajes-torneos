import { describe, expect, it } from "vitest";
import { buildPalmares, normalizeSearch, type TitleInput } from "./palmares";

const title = (tournamentId: number, season: string, points: number | null, shared = false): TitleInput => ({
  tournamentId,
  tournamentSlug: `t${tournamentId}`,
  tournamentName: `Torneo ${tournamentId}`,
  season,
  yearEnd: Number(season.slice(-4)),
  shared,
  points,
});

describe("buildPalmares", () => {
  it("agrupa por torneo y suma puntaje × títulos", () => {
    const p = buildPalmares([title(1, "2020", 90), title(1, "2022", 90), title(2, "2021", 40)]);
    expect(p.total).toBe(220);
    expect(p.titles).toBe(3);
    expect(p.lines.map((l) => [l.tournamentId, l.titles, l.subtotal])).toEqual([
      [1, 2, 180],
      [2, 1, 40],
    ]);
  });

  it("los torneos sin puntuar no suman y van al final", () => {
    const p = buildPalmares([title(3, "2019", null), title(3, "2018", null), title(1, "2020", 10)]);
    expect(p.total).toBe(10);
    expect(p.scoredTitles).toBe(1);
    expect(p.lines.map((l) => [l.tournamentId, l.points, l.subtotal])).toEqual([
      [1, 10, 10],
      [3, null, 0],
    ]);
  });

  it("un título compartido vale el puntaje completo", () => {
    expect(buildPalmares([title(1, "1990", 50, true)]).total).toBe(50);
  });

  it("ordena las temporadas de la más nueva a la más vieja", () => {
    const p = buildPalmares([title(1, "2001", 5), title(1, "2010", 5), title(1, "1995", 5)]);
    expect(p.lines[0].seasons.map((s) => s.yearEnd)).toEqual([2010, 2001, 1995]);
  });

  it("guarda con qué equipo se ganó cada temporada (fichas de jugador)", () => {
    const p = buildPalmares([{ ...title(1, "2009", 98), team: "Barcelona" }, { ...title(1, "2015", 98), team: "Barcelona" }]);
    expect(p.lines[0].seasons.map((s) => s.team)).toEqual(["Barcelona", "Barcelona"]);
    expect(p.total).toBe(196);
  });

  it("sin títulos da cero", () => {
    expect(buildPalmares([])).toEqual({ total: 0, titles: 0, scoredTitles: 0, lines: [] });
  });
});

describe("normalizeSearch", () => {
  it("ignora acentos, mayúsculas y signos", () => {
    expect(normalizeSearch("São Paulo")).toBe("sao paulo");
    expect(normalizeSearch("Newell's Old Boys")).toBe("newell s old boys");
    expect(normalizeSearch("  1. FC Köln ")).toBe("1 fc koln");
  });
});

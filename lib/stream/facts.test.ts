import { describe, expect, it } from "vitest";
import {
  buildTournamentFacts,
  groupBySeason,
  inferFrequency,
  seasonStartYear,
  topWinners,
  type EditionRef,
  type TeamRef,
} from "./facts";

const team = (slug: string): TeamRef => ({
  slug,
  name: slug.toUpperCase(),
  type: "national",
  countryCode: "ARG",
  crestUrl: null,
});
const ed = (season: string, yearEnd: number, slug: string): EditionRef => ({
  season,
  yearEnd,
  team: team(slug),
});

const editions = [
  ed("1930", 1930, "uru"),
  ed("1934", 1934, "ita"),
  ed("1938", 1938, "ita"),
  ed("1950", 1950, "uru"),
  ed("1958", 1958, "bra"),
  ed("1962", 1962, "bra"),
  ed("1966", 1966, "eng"),
];

describe("seasonStartYear", () => {
  it.each([
    ["1929-30", 1929],
    ["Apertura 2026", 2026],
    ["1959 (Ecuador)", 1959],
    ["sin año", null],
  ])("%s -> %s", (season, year) => expect(seasonStartYear(season)).toBe(year));
});

describe("groupBySeason", () => {
  it("ordena de la más nueva a la más vieja y junta los títulos compartidos", () => {
    const seasons = groupBySeason([
      ed("1990", 1990, "a"),
      ed("2000", 2000, "b"),
      ed("1990", 1990, "c"),
    ]);
    expect(seasons.map((s) => s.season)).toEqual(["2000", "1990"]);
    expect(seasons[1].teams.map((t) => t.slug)).toEqual(["a", "c"]);
  });

  it("desempata temporadas del mismo año por nombre", () => {
    const seasons = groupBySeason([
      ed("1959 (Argentina)", 1959, "a"),
      ed("1959 (Ecuador)", 1959, "b"),
    ]);
    expect(seasons[0].season).toBe("1959 (Ecuador)");
  });
});

describe("topWinners", () => {
  it("junta a los empatados en un escalón y corta cuando la posición pasa de 3", () => {
    expect(topWinners(editions)).toEqual([
      { rank: 1, teams: [team("bra"), team("ita"), team("uru")], titles: 2 },
    ]);
  });

  it("arma el podio con posiciones de competición (1, 2, 2)", () => {
    const podium = topWinners([
      ...editions,
      ed("1970", 1970, "bra"),
      ed("1974", 1974, "ger"),
    ]);
    expect(podium).toEqual([
      { rank: 1, teams: [team("bra")], titles: 3 },
      { rank: 2, teams: [team("ita"), team("uru")], titles: 2 },
    ]);
  });

  it("incluye el tercer escalón aunque tenga empates", () => {
    const podium = topWinners([
      ed("1", 2001, "a"),
      ed("2", 2002, "a"),
      ed("3", 2003, "a"),
      ed("4", 2004, "b"),
      ed("5", 2005, "b"),
      ed("6", 2006, "c"),
      ed("7", 2007, "d"),
    ]);
    expect(podium.map((s) => [s.rank, s.teams.length, s.titles])).toEqual([
      [1, 1, 3],
      [2, 1, 2],
      [3, 2, 1],
    ]);
  });

  it("devuelve una lista vacía sin ediciones", () => {
    expect(topWinners([])).toEqual([]);
  });
});

describe("buildTournamentFacts", () => {
  const info = {
    id: 1,
    frequency: "4 años",
    firstYear: null,
    lastYear: null,
    active: true,
  };

  it("arma últimos 5, máximo ganador y año de inicio desde las ediciones", () => {
    const facts = buildTournamentFacts(info, editions);
    expect(facts.recent.map((s) => s.season)).toEqual([
      "1966",
      "1962",
      "1958",
      "1950",
      "1938",
    ]);
    expect(facts.champions).toHaveLength(facts.editionsCount);
    expect(facts.champions.at(-1)?.season).toBe("1930");
    expect(facts.since).toBe(1930);
    expect(facts.until).toBeNull();
    expect(facts.editionsCount).toBe(7);
  });

  it("prioriza el año de inicio cargado en el torneo y cierra los históricos", () => {
    const facts = buildTournamentFacts(
      { ...info, firstYear: 1928, active: false, lastYear: 1970 },
      editions,
    );
    expect(facts.since).toBe(1928);
    expect(facts.until).toBe(1970);
  });

  it("funciona sin ediciones cargadas", () => {
    const facts = buildTournamentFacts(info, []);
    expect(facts).toMatchObject({
      since: null,
      recent: [],
      topWinners: [],
      editionsCount: 0,
    });
  });
});

describe("inferFrequency", () => {
  it.each([
    [[1930, 1934, 1938, 1950, 1954], "4 años"],
    [
      [1929, 1930, 1931, 1932, 1933, 1934, 1935, 1936, 1940, 1941, 1942],
      "Anual",
    ],
    [[2000, 2001, 2002, 2003], "Anual"],
    [[1960, 1964, 1968, 1972], "4 años"],
    [[1992, 1995, 1997, 1999, 2001, 2005, 2009], "2–4 años"],
    [[1985, 1993], null],
  ])("%j -> %s", (years, label) => expect(inferFrequency(years)).toBe(label));

  it("se usa solo si el catálogo no tiene frecuencia", () => {
    const base = { id: 1, firstYear: null, lastYear: null, active: false };
    expect(
      buildTournamentFacts({ ...base, frequency: null }, editions).frequency,
    ).toBe("4–12 años");
    expect(
      buildTournamentFacts({ ...base, frequency: "Irregular" }, editions)
        .frequency,
    ).toBe("Irregular");
  });
});

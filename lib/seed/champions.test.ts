import { describe, expect, it } from "vitest";
import {
  buildChampionsData,
  buildChampionsSeedSql,
  parseChampionsMarkdown,
  parseClubsMarkdown,
  parseCountriesMarkdown,
  yearEndFromSeason,
} from "./champions";
import type { TournamentSeed } from "./tournaments";

const COUNTRIES_MD = `
| Código | Nombre | Confederación | Estado |
|---|---|---|---|
| ARG | Argentina | CONMEBOL | Activo |
| URU | Uruguay | CONMEBOL | Activo |
| URS | URSS | UEFA | Histórico |
`;

const tournament = (slug: string, overrides: Partial<TournamentSeed> = {}): TournamentSeed => ({
  slug,
  name: slug,
  description: null,
  team_type: "national",
  scope: "continental",
  organizer: "CONMEBOL",
  country_code: null,
  category: "senior",
  kind: "copa",
  frequency: null,
  first_year: null,
  last_year: null,
  active: true,
  ...overrides,
});

const CHAMPIONS_MD = `
# Campeones

## Copa América

\`copa-america\` · Fuente: [Wikipedia](https://example.org)

| Temporada | Campeón | Notas |
|---|---|---|
| 1916 | Uruguay | |
| 1959 (Ecuador) | Uruguay | Edición extra |
| 2024 | Argentina | |

## Sudamericano Sub-20

\`sub-20\`

| Temporada | Campeón | Notas |
|---|---|---|
| 1967 | Argentina | |
`;

describe("parseCountriesMarkdown", () => {
  it("lee código, nombre, confederación y si es histórico", () => {
    const countries = parseCountriesMarkdown(COUNTRIES_MD);
    expect(countries).toHaveLength(3);
    expect(countries[2]).toEqual({ code: "URS", name: "URSS", confederation: "UEFA", active: false });
  });

  it("rechaza confederaciones desconocidas y países repetidos", () => {
    expect(() => parseCountriesMarkdown("| a | b | c | d |\n|-|-|-|-|\n| ARG | Argentina | XYZ | Activo |")).toThrow(
      /Confederación/,
    );
    expect(() => parseCountriesMarkdown(`${COUNTRIES_MD}| ARG | Argentina | CONMEBOL | Activo |`)).toThrow(/repetido/);
  });
});

describe("yearEndFromSeason", () => {
  it.each([
    ["2018-19", 2019],
    ["1999-2000", 2000],
    ["1999-00", 2000],
    ["1959 (Ecuador)", 1959],
    ["Apertura 2026", 2026],
    ["2020", 2020],
  ])("%s -> %i", (season, year) => {
    expect(yearEndFromSeason(season)).toBe(year);
  });

  it("falla si no hay año", () => {
    expect(() => yearEndFromSeason("Apertura")).toThrow();
  });
});

describe("parseChampionsMarkdown + buildChampionsData", () => {
  const countries = parseCountriesMarkdown(COUNTRIES_MD);
  const tournaments = [tournament("copa-america"), tournament("sub-20", { category: "u20" })];

  it("arma equipos por país y categoría, y ediciones con su año", () => {
    const data = buildChampionsData(countries, [], tournaments, parseChampionsMarkdown(CHAMPIONS_MD));
    expect(data.teams.map((t) => t.slug).sort()).toEqual(["argentina", "argentina-sub-20", "uruguay"]);
    expect(data.teams.find((t) => t.slug === "argentina-sub-20")).toMatchObject({
      name: "Argentina Sub-20",
      short_name: "Argentina",
      category: "u20",
    });
    expect(data.editions).toHaveLength(4);
    expect(data.editions[1]).toMatchObject({ season_label: "1959 (Ecuador)", year_end: 1959, notes: "Edición extra" });
    expect(data.editions.every((e) => !e.shared)).toBe(true);
  });

  it("marca como compartidos los títulos con dos campeones en la misma temporada", () => {
    const md = "## X\n`copa-america`\n| T | C | N |\n|-|-|-|\n| 1990 | Uruguay | |\n| 1990 | Argentina | |";
    const data = buildChampionsData(countries, [], tournaments, parseChampionsMarkdown(md));
    expect(data.editions.map((e) => e.shared)).toEqual([true, true]);
  });

  it("falla con países o torneos desconocidos, sin inventar nada", () => {
    const unknownCountry = "## X\n`copa-america`\n| T | C | N |\n|-|-|-|\n| 1990 | Narnia | |";
    expect(() => buildChampionsData(countries, [], tournaments, parseChampionsMarkdown(unknownCountry))).toThrow(/Narnia/);
    const unknownTournament = "## X\n`no-existe`\n| T | C | N |\n|-|-|-|\n| 1990 | Uruguay | |";
    expect(() => buildChampionsData(countries, [], tournaments, parseChampionsMarkdown(unknownTournament))).toThrow(
      /no-existe/,
    );
  });

  it("genera SQL que no toca puntajes", () => {
    const data = buildChampionsData(countries, [], tournaments, parseChampionsMarkdown(CHAMPIONS_MD));
    const sql = buildChampionsSeedSql(countries, data);
    expect(sql).toContain("'1959 (Ecuador)', 1959, 'uruguay', false, 'Edición extra'");
    expect(sql).not.toMatch(/tournament_score|points/);
  });
});

describe("clubes", () => {
  it("asigna /crests/<slug>.png sin pisar escudos cargados por otro lado", () => {
    const countries = parseCountriesMarkdown(COUNTRIES_MD);
    const clubs = parseClubsMarkdown("| Club | País |\n|---|---|\n| Peñarol | URU |", countries);
    const md = "## L\n`copa-libertadores`\n| T | C | N |\n|-|-|-|\n| 1960 | Peñarol | |";
    const libertadores = [tournament("copa-libertadores", { team_type: "club" })];
    const data = buildChampionsData(countries, clubs, libertadores, parseChampionsMarkdown(md));
    const sql = buildChampionsSeedSql(countries, data, ["penarol"]);
    expect(sql).toContain("where slug = any(array['penarol']::text[])");
    expect(sql).toContain("and (crest_url is null or crest_url like '/crests/%')");
    expect(() => buildChampionsSeedSql(countries, data, ["no-existe"])).toThrow(/no-existe/);
  });

  const countries = parseCountriesMarkdown(COUNTRIES_MD);
  const clubs = parseClubsMarkdown("| Club | País |\n|---|---|\n| Peñarol | URU |\n| Nacional | URU |", countries);
  const tournaments = [tournament("copa-libertadores", { team_type: "club" })];

  it("resuelve campeones de torneos de clubes con docs/clubes.md", () => {
    const md = "## L\n`copa-libertadores`\n| T | C | N |\n|-|-|-|\n| 1960 | Peñarol | |\n| 1971 | Nacional | |";
    const data = buildChampionsData(countries, clubs, tournaments, parseChampionsMarkdown(md));
    expect(data.teams).toContainEqual({
      slug: "penarol",
      name: "Peñarol",
      short_name: "Peñarol",
      type: "club",
      country_code: "URU",
      category: "senior",
    });
  });

  it("falla con clubes que no están en el registro o con país desconocido", () => {
    const md = "## L\n`copa-libertadores`\n| T | C | N |\n|-|-|-|\n| 1960 | Danubio | |";
    expect(() => buildChampionsData(countries, clubs, tournaments, parseChampionsMarkdown(md))).toThrow(/Danubio/);
    expect(() => parseClubsMarkdown("| C | P |\n|-|-|\n| Ajax | NED |", countries)).toThrow(/NED/);
  });
});

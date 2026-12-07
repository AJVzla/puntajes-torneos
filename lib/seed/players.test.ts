import { describe, expect, it } from "vitest";
import type { CountrySeed, EditionSeed } from "./champions";
import {
  assignPlayerSlugs,
  buildPlayersData,
  buildPlayersSeedFiles,
  parseCsv,
  parsePlayersCsv,
  toCsv,
  wikipediaTitle,
  type PlayerCsvRow,
} from "./players";

const countries: CountrySeed[] = [
  { code: "BRA", name: "Brasil", confederation: "CONMEBOL", active: true },
  { code: "ARG", name: "Argentina", confederation: "CONMEBOL", active: true },
];
const editions: EditionSeed[] = [
  { tournament_slug: "copa-mundial-de-la-fifa", season_label: "1958", year_end: 1958, team_slug: "brasil", shared: false, notes: null },
  { tournament_slug: "copa-mundial-de-la-fifa", season_label: "1962", year_end: 1962, team_slug: "brasil", shared: false, notes: null },
];
const teamSlug = (_: string, name: string) => name.toLowerCase();
const row = (over: Partial<PlayerCsvRow> = {}): PlayerCsvRow => ({
  torneo: "copa-mundial-de-la-fifa",
  temporada: "1958",
  equipo: "Brasil",
  jugador: "Pelé",
  wikipedia: "Pelé",
  nacimiento: "1940-10-23",
  pais: "BRA",
  fuente: "test",
  ...over,
});

describe("parseCsv / toCsv", () => {
  it("lee comillas, comas y comillas escapadas", () => {
    expect(parseCsv('a,b\n"x, y","di ""hola"""\r\n')).toEqual([{ a: "x, y", b: 'di "hola"' }]);
  });

  it("ida y vuelta", () => {
    const rows = [row({ jugador: 'Juan "el, Mago"' })];
    expect(parsePlayersCsv(toCsv(rows))).toEqual(rows);
  });

  it("falla si falta una columna", () => {
    expect(() => parsePlayersCsv("torneo,temporada\nx,y\n")).toThrow(/faltan columnas/);
  });
});

describe("wikipediaTitle", () => {
  it("decodifica el título del link", () => {
    expect(wikipediaTitle("https://en.wikipedia.org/wiki/Pepe_(footballer,_born_1935)")).toBe("Pepe (footballer, born 1935)");
    expect(wikipediaTitle("https://en.wikipedia.org/wiki/Pel%C3%A9")).toBe("Pelé");
  });
});

describe("assignPlayerSlugs", () => {
  it("usa el nombre y agrega el año solo si hay homónimos", () => {
    const slugs = assignPlayerSlugs([
      { key: "a", name: "Dida", birth_date: "1934-03-26" },
      { key: "b", name: "Dida", birth_date: "1973-10-07" },
      { key: "c", name: "Pelé", birth_date: "1940-10-23" },
    ]);
    expect([...slugs.values()]).toEqual(["dida-1934", "dida-1973", "pele"]);
  });

  it("con el mismo año usa la fecha completa, y sin fecha un número", () => {
    const slugs = assignPlayerSlugs([
      { key: "a", name: "Pedro", birth_date: "1987-07-28" },
      { key: "b", name: "Pedro", birth_date: "1987-01-02" },
      { key: "c", name: "Pedro", birth_date: null },
      { key: "d", name: "Pedro", birth_date: null },
    ]);
    expect([...slugs.values()]).toEqual(["pedro-1987-07-28", "pedro-1987-01-02", "pedro", "pedro-2"]);
  });

  it("mismo nombre y misma fecha con dos artículos es un error del CSV", () => {
    expect(() =>
      assignPlayerSlugs([
        { key: "wiki:Xavi", name: "Xavi", birth_date: "1980-01-25" },
        { key: "wiki:Xavi (footballer, born 1980)", name: "Xavi", birth_date: "1980-01-25" },
      ]),
    ).toThrow(/mismo jugador con dos artículos/);
  });
});

describe("buildPlayersData", () => {
  it("un jugador con varios títulos es uno solo", () => {
    const data = buildPlayersData([row(), row({ temporada: "1962" })], { countries, editions, teamSlug });
    expect(data.players).toHaveLength(1);
    expect(data.entries.map((e) => [e.season_label, e.player_slug])).toEqual([
      ["1958", "pele"],
      ["1962", "pele"],
    ]);
  });

  it("no inventa títulos: el campeón tiene que estar en docs/campeones", () => {
    expect(() => buildPlayersData([row({ temporada: "1966" })], { countries, editions, teamSlug })).toThrow(
      /No hay un título de Brasil/,
    );
    expect(() => buildPlayersData([row({ equipo: "Argentina" })], { countries, editions, teamSlug })).toThrow(
      /No hay un título de Argentina/,
    );
  });

  it("exige fuente y país conocido", () => {
    expect(() => buildPlayersData([row({ fuente: "" })], { countries, editions, teamSlug })).toThrow(/fuente/);
    expect(() => buildPlayersData([row({ pais: "XXX" })], { countries, editions, teamSlug })).toThrow(/País desconocido/);
  });

  it("falla si el mismo jugador aparece dos veces en un plantel", () => {
    expect(() => buildPlayersData([row(), row()], { countries, editions, teamSlug })).toThrow(/repetido/);
  });
});

describe("buildPlayersSeedFiles", () => {
  it("arma inicio, partes con las filas y el paso que aplica todo", () => {
    const files = buildPlayersSeedFiles(buildPlayersData([row()], { countries, editions, teamSlug }));
    expect(files.map((f) => f.name)).toEqual([
      "04a_jugadores_inicio.sql",
      "04b_jugadores_001.sql",
      "04b_jugadores_002.sql",
      "04c_jugadores_aplicar.sql",
    ]);
    expect(files[0].sql).toContain("create schema seed_tmp");
    expect(files[1].sql).toContain("('pele', 'Pelé', 'pele', 'Pelé', 'BRA', '1940-10-23')");
    expect(files[2].sql).toContain("('copa-mundial-de-la-fifa', '1958', 'brasil', 'pele', 'test')");
    expect(files[3].sql).toContain("drop schema seed_tmp cascade");
  });

  it("parte las filas para que ningún archivo pase el tope", () => {
    const rows = Array.from({ length: 40 }, (_, i) => row({ jugador: `Jugador ${i}`, wikipedia: `Jugador ${i}` }));
    const files = buildPlayersSeedFiles(buildPlayersData(rows, { countries, editions, teamSlug }), 1_000);
    const parts = files.filter((f) => f.name.startsWith("04b_"));
    expect(parts.length).toBeGreaterThan(2);
    for (const f of parts) expect(f.sql.length).toBeLessThan(1_300);
    const values = parts.map((f) => f.sql.match(/^ {2}\(/gm)?.length ?? 0).reduce((a, b) => a + b, 0);
    expect(values).toBe(80);
  });
});

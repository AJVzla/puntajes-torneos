import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  buildTournamentSeedSql,
  parseLifespan,
  parseTournamentsMarkdown,
  slugify,
  splitName,
} from "./tournaments";

const catalog = parseTournamentsMarkdown(
  readFileSync(new URL("../../docs/torneos.md", import.meta.url), "utf8"),
);
const bySlug = (slug: string) => {
  const t = catalog.find((x) => x.slug === slug);
  if (!t) throw new Error(`No está ${slug}`);
  return t;
};

describe("helpers", () => {
  it("slugify quita tildes y símbolos", () => {
    expect(slugify("Copa de los Países Bajos")).toBe("copa-de-los-paises-bajos");
    expect(slugify("Recopa de Europa (Cup Winners' Cup)")).toBe("recopa-de-europa-cup-winners-cup");
  });

  it("splitName separa el paréntesis final", () => {
    expect(splitName("Copa de Portugal (Taça de Portugal)")).toEqual({
      base: "Copa de Portugal",
      note: "Taça de Portugal",
    });
    expect(splitName("LaLiga")).toEqual({ base: "LaLiga", note: null });
  });

  it("parseLifespan entiende históricos, nuevos y 'desde'", () => {
    expect(parseLifespan("Histórico (1992–2017)", null)).toEqual({
      active: false,
      first_year: 1992,
      last_year: 2017,
    });
    expect(parseLifespan("Nuevo (2026)", null)).toEqual({ active: true, first_year: 2026, last_year: null });
    expect(parseLifespan("Activo", "4 años (desde 2025)").first_year).toBe(2025);
    expect(parseLifespan("Activo", "Anual desde 2025 (48 equipos)").first_year).toBeNull();
    expect(parseLifespan("Histórico · [definir]", null)).toEqual({
      active: false,
      first_year: null,
      last_year: null,
    });
  });
});

describe("catálogo de docs/torneos.md", () => {
  it("carga todos los torneos con slugs únicos", () => {
    expect(catalog.length).toBeGreaterThan(60);
    expect(new Set(catalog.map((t) => t.slug)).size).toBe(catalog.length);
  });

  it("no carga las etapas de la Intercontinental como torneos", () => {
    expect(catalog.some((t) => /derby de las américas|challenger/i.test(t.name))).toBe(false);
  });

  it("selecciones: mayores y juveniles", () => {
    expect(bySlug("copa-mundial-de-la-fifa")).toMatchObject({
      team_type: "national",
      scope: "global",
      category: "senior",
    });
    expect(bySlug("eurocopa-sub-21")).toMatchObject({ category: "u21", scope: "continental" });
    expect(bySlug("juegos-olimpicos")).toMatchObject({ category: "u23", scope: "global" });
    expect(bySlug("finalissima")).toMatchObject({ scope: "intercontinental", kind: "final_campeones" });
  });

  it("clubes internacionales: ámbito y tipo", () => {
    expect(bySlug("uefa-champions-league")).toMatchObject({
      team_type: "club",
      scope: "continental",
      organizer: "UEFA",
      kind: "copa",
      description: "incluye la Copa de Europa",
    });
    expect(bySlug("copa-intercontinental")).toMatchObject({
      scope: "intercontinental",
      active: false,
      first_year: 1960,
      last_year: 2004,
    });
    expect(bySlug("recopa-sudamericana").kind).toBe("supercopa");
    expect(bySlug("copa-de-ferias")).toMatchObject({ active: false, first_year: 1955 });
  });

  it("distingue torneos con el mismo nombre base", () => {
    expect(bySlug("copa-mundial-de-clubes-de-la-fifa-32-equipos").name).toBe(
      "Copa Mundial de Clubes de la FIFA (32 equipos)",
    );
    expect(bySlug("copa-mundial-de-clubes-de-la-fifa-formato-de-7-equipos").active).toBe(false);
    expect(bySlug("trofeo-de-campeones-arg").kind).toBe("final_campeones");
    expect(bySlug("trofeo-de-campeones-fra").kind).toBe("supercopa");
  });

  it("nacionales: país, organizador y tipo", () => {
    expect(bySlug("copa-del-rey-esp")).toMatchObject({
      scope: "domestic",
      country_code: "ESP",
      organizer: "RFEF / LaLiga",
      kind: "copa",
    });
    expect(bySlug("primera-division-campeonatos-historicos-arg")).toMatchObject({
      kind: "liga",
      active: false,
    });
    expect(bySlug("torneo-apertura-arg").kind).toBe("torneo_corto");
    expect(catalog.filter((t) => t.scope !== "domestic").every((t) => t.country_code === null)).toBe(true);
  });
});

describe("buildTournamentSeedSql", () => {
  it("escapa comillas y nunca toca el puntaje ni el estado", () => {
    const sql = buildTournamentSeedSql(catalog);
    expect(sql).toContain("'Cup Winners'' Cup'");
    expect(sql).toContain("on conflict (slug) do update");
    expect(sql).not.toMatch(/tournament_score|status\s*=|points/);
  });
});

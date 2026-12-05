import { describe, expect, it } from "vitest";
import { applyOrder, parseOrderMarkdown } from "./order";
import type { TournamentSeed } from "./tournaments";

const md = `# Orden

> 1. \`no-es-de-la-lista\` en una cita no cuenta.

## Lista

7. \`copa-libertadores\` · Copa Libertadores
1. \`copa-mundial-de-la-fifa\` · Copa Mundial de la FIFA
`;

const tournament = (slug: string) => ({ slug }) as TournamentSeed;

describe("parseOrderMarkdown", () => {
  it("manda la posición de la línea, no el número", () => {
    expect(parseOrderMarkdown(md)).toEqual(["copa-libertadores", "copa-mundial-de-la-fifa"]);
  });

  it("falla con un torneo repetido", () => {
    expect(() => parseOrderMarkdown(md + "3. `copa-libertadores`\n")).toThrow("repetido");
  });
});

describe("applyOrder", () => {
  const order = ["copa-libertadores", "copa-mundial-de-la-fifa"];

  it("asigna queue_order desde 1", () => {
    const result = applyOrder([tournament("copa-mundial-de-la-fifa"), tournament("copa-libertadores")], order);
    expect(result.map((t) => [t.slug, t.queue_order])).toEqual([
      ["copa-mundial-de-la-fifa", 2],
      ["copa-libertadores", 1],
    ]);
  });

  it("falla si falta un torneo en la lista", () => {
    expect(() => applyOrder([tournament("copa-libertadores"), tournament("copa-mundial-de-la-fifa"), tournament("eurocopa")], order)).toThrow("Faltan en docs/orden.md: eurocopa");
  });

  it("falla si la lista tiene un torneo que no existe", () => {
    expect(() => applyOrder([tournament("copa-libertadores")], order)).toThrow("no existen: copa-mundial-de-la-fifa");
  });
});

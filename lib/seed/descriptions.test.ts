import { describe, expect, it } from "vitest";
import { applyDescriptions, parseDescriptionsMarkdown } from "./descriptions";
import type { TournamentSeed } from "./tournaments";

const md = `# Descripciones

| Torneo | Descripción |
|---|---|
| \`copa-de-ferias\` | Copa europea para ciudades con ferias. |
`;

const tournament = (slug: string, description: string | null) =>
  ({ slug, description }) as TournamentSeed;

describe("parseDescriptionsMarkdown", () => {
  it("lee slug y texto, ignorando encabezados", () => {
    expect([...parseDescriptionsMarkdown(md)]).toEqual([
      ["copa-de-ferias", "Copa europea para ciudades con ferias."],
    ]);
  });

  it("falla con un slug repetido", () => {
    expect(() =>
      parseDescriptionsMarkdown(md + "| `copa-de-ferias` | Otra. |\n"),
    ).toThrow("repetida");
  });
});

describe("applyDescriptions", () => {
  it("usa la descripción del doc y deja null en el resto, aunque tenga aclaración", () => {
    const result = applyDescriptions(
      [
        tournament("copa-de-ferias", null),
        tournament("copa-intercontinental", "Europa vs. Sudamérica"),
      ],
      parseDescriptionsMarkdown(md),
    );
    expect(result.map((t) => t.description)).toEqual([
      "Copa europea para ciudades con ferias.",
      null,
    ]);
  });

  it("falla si describe un torneo que no existe", () => {
    expect(() =>
      applyDescriptions(
        [tournament("otro", null)],
        parseDescriptionsMarkdown(md),
      ),
    ).toThrow("no existe");
  });
});

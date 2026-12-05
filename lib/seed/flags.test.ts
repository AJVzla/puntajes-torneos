import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseCountriesMarkdown } from "./champions";

describe("banderas", () => {
  it("cada país de docs/paises.md tiene su archivo en public/flags", () => {
    const countries = parseCountriesMarkdown(readFileSync("docs/paises.md", "utf8"));
    const missing = countries.filter((c) => !existsSync(`public/flags/${c.code.toLowerCase()}.svg`)).map((c) => c.code);
    expect(missing).toEqual([]);
  });
});

import { describe, expect, it } from "vitest";
import { getScoreTier, isValidPoints } from "./score-tier";

describe("isValidPoints", () => {
  it("acepta enteros de 0 a 100", () => {
    expect(isValidPoints(0)).toBe(true);
    expect(isValidPoints(57)).toBe(true);
    expect(isValidPoints(100)).toBe(true);
  });

  it("rechaza valores fuera de rango o con decimales", () => {
    expect(isValidPoints(-1)).toBe(false);
    expect(isValidPoints(101)).toBe(false);
    expect(isValidPoints(42.5)).toBe(false);
    expect(isValidPoints(Number.NaN)).toBe(false);
  });
});

describe("getScoreTier", () => {
  it.each([
    [100, "elite"],
    [90, "elite"],
    [89, "high"],
    [75, "high"],
    [74, "mid"],
    [50, "mid"],
    [49, "low"],
    [0, "low"],
  ])("%i puntos es %s", (points, tier) => {
    expect(getScoreTier(points).tier).toBe(tier);
  });

  it("lanza con un puntaje inválido", () => {
    expect(() => getScoreTier(120)).toThrow(RangeError);
  });
});

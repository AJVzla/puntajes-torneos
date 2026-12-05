import { describe, expect, it } from "vitest";
import { filterQueue, nextInQueue, randomInQueue, revealedList } from "./queue";
import type { ControlTournament } from "./types";

const t = (
  id: number,
  extra: Partial<ControlTournament> = {},
): ControlTournament => ({
  id,
  name: `T${id}`,
  teamType: "club",
  scope: "domestic",
  category: "senior",
  countryCode: "ARG",
  organizer: "AFA",
  active: true,
  status: "pending",
  points: null,
  revealedAt: null,
  ...extra,
});

const all = [
  t(1),
  t(2, { countryCode: "ESP" }),
  t(3, { teamType: "national", countryCode: null, scope: "global" }),
  t(4, { status: "revealed", points: 80, revealedAt: "2026-12-05T10:00:00Z" }),
  t(5, { status: "scored", points: 50, category: "senior" }),
  t(6, { status: "revealed", points: 90, revealedAt: "2026-12-05T11:00:00Z" }),
];

describe("filterQueue", () => {
  it("excluye revelados", () => {
    expect(
      filterQueue(all, {
        teamType: "all",
        countryCode: "all",
        category: "all",
      }).map((x) => x.id),
    ).toEqual([1, 2, 3, 5]);
  });

  it("filtra por tipo, país e internacionales", () => {
    expect(
      filterQueue(all, {
        teamType: "national",
        countryCode: "all",
        category: "all",
      }).map((x) => x.id),
    ).toEqual([3]);
    expect(
      filterQueue(all, {
        teamType: "all",
        countryCode: "ESP",
        category: "all",
      }).map((x) => x.id),
    ).toEqual([2]);
    expect(
      filterQueue(all, {
        teamType: "all",
        countryCode: "international",
        category: "all",
      }).map((x) => x.id),
    ).toEqual([3]);
  });
});

describe("revealedList", () => {
  it("ordena del más reciente al más viejo", () => {
    expect(revealedList(all).map((x) => x.id)).toEqual([6, 4]);
  });
});

describe("nextInQueue / randomInQueue", () => {
  const queue = filterQueue(all, {
    teamType: "all",
    countryCode: "all",
    category: "all",
  });

  it("avanza y vuelve al principio", () => {
    expect(nextInQueue(queue, null)?.id).toBe(1);
    expect(nextInQueue(queue, 2)?.id).toBe(3);
    expect(nextInQueue(queue, 5)?.id).toBe(1);
    expect(nextInQueue([], 1)).toBeNull();
  });

  it("el aleatorio evita repetir el actual", () => {
    expect(randomInQueue(queue, 1, () => 0)?.id).toBe(2);
    expect(randomInQueue([queue[0]], 1, () => 0.9)?.id).toBe(1);
    expect(randomInQueue([], null)).toBeNull();
  });
});

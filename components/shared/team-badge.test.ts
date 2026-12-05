import { describe, expect, it } from "vitest";
import { teamInitials } from "./team-badge";

describe("teamInitials", () => {
  it.each([
    ["Boca Juniors", "BJ"],
    ["Real Madrid", "RM"],
    ["Paris Saint-Germain", "PSG"],
    ["Schalke 04", "SC"],
    ["Ajax", "AJ"],
    ["Atlético de Madrid", "AM"],
    ["Club América", "AM"],
    ["D.C. United", "DU"],
  ])("%s -> %s", (name, initials) => expect(teamInitials(name)).toBe(initials));
});

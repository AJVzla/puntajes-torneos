import { describe, expect, it } from "vitest";
import { playerInitials } from "./player-avatar";

describe("playerInitials", () => {
  it.each([
    ["Lionel Messi", "LM"],
    ["Pelé", "PE"],
    ["Alfredo Di Stéfano", "AS"],
    ["Ángel Di María", "ÁM"],
  ])("%s -> %s", (name, initials) => expect(playerInitials(name)).toBe(initials));
});

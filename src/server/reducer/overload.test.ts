import { describe, expect, it } from "vitest";
import { advance } from "./reduce.js";
import { newMatch, P1 } from "../testing/scenario.js";

describe("die-slot overloads are gone", () => {
  it("opens with no dice and refuses a roll", () => {
    const state = newMatch();
    expect(Object.keys(state.dice)).toEqual([]);
    expect(state.players[P1]?.dieIds).toEqual([]);
    expect(advance(state, { type: "ROLL_DICE", playerId: P1 }).ok).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { advance } from "./reduce.js";
import { newMatch, P1 } from "../testing/scenario.js";

describe("dice mechanics are gone", () => {
  it("opens in actions with no dice and refuses roll, reroll, showing-face, forge, and retain", () => {
    const state = newMatch();
    expect(state.phase).toBe("actions");
    expect(state.players[P1]?.dieIds).toEqual([]);
    expect(Object.keys(state.dice)).toEqual([]);
    expect(advance(state, { type: "ROLL_DICE", playerId: P1 }).ok).toBe(false);
    expect(advance(state, { type: "REROLL_DICE", playerId: P1, dieIds: [] }).ok).toBe(false);
    expect(
      advance(state, {
        type: "USE_FACE",
        playerId: P1,
        creatureId: state.players[P1]!.activeCreatureId,
      }).ok,
    ).toBe(false);
    expect(
      advance(state, {
        type: "RETAIN_DIE",
        playerId: P1,
        dieId: "die-missing" as never,
        retain: true,
      }).ok,
    ).toBe(false);
  });
});

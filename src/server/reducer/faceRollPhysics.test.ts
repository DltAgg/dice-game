import { describe, expect, it } from "vitest";
import { advance } from "./reduce.js";
import { newMatch, P1 } from "../testing/scenario.js";

describe("dice roll physics removed", () => {
  it("starts in actions and refuses a roll", () => {
    const state = newMatch();
    expect(state.phase).toBe("actions");
    expect(state.players[P1]?.dieIds).toEqual([]);
    expect(advance(state, { type: "ROLL_DICE", playerId: P1 }).ok).toBe(false);
  });
});

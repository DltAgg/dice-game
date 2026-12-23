import { describe, expect, it } from "vitest";
import { advance } from "./reduce.js";
import { newMatch, P1 } from "../testing/scenario.js";

describe("die Stamp is gone", () => {
  it("opens with no dice and refuses a roll", () => {
    const state = newMatch();
    expect(Object.keys(state.dice)).toEqual([]);
    expect(advance(state, { type: "ROLL_DICE", playerId: P1 }).ok).toBe(false);
  });
});

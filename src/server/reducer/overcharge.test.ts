import { describe, expect, it } from "vitest";
import { advance } from "./reduce.js";
import { newMatch, P1 } from "../testing/scenario.js";

describe("dice Overcharge is gone", () => {
  it("opens with no dice and refuses a roll", () => {
    const state = newMatch();
    expect(Object.keys(state.dice)).toEqual([]);
    expect(advance(state, { type: "ROLL_DICE", playerId: P1 }).ok).toBe(false);
    expect(
      advance(state, {
        type: "OVERCHARGE_CARD",
        playerId: P1,
        cardInstanceId: "missing" as never,
        faceCardId: "face-jab" as never,
      }).ok,
    ).toBe(false);
  });
});

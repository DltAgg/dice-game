import { describe, expect, it } from "vitest";
import { DEFAULT_RULES_CONFIG } from "../model/config.js";
import { TEST_BODY_A, TEST_BODY_B, TEST_LEGEND, TEST_SQUAD } from "../testing/fixtures/index.js";
import { newMatch, P1, P2 } from "../testing/scenario.js";
import { createMatch } from "./createMatch.js";

describe("match setup", () => {
  it("gives each player three creatures and no dice", () => {
    const state = newMatch();

    for (const playerId of [P1, P2]) {
      expect(state.players[playerId]?.creatureIds).toHaveLength(3);
      expect(state.players[playerId]?.dieIds).toEqual([]);
      expect(state.phase).toBe("actions");
    }
  });

  it("fills the frontline before the back row", () => {
    const state = newMatch();
    const positions = state.players[P1]?.creatureIds.map(
      (id) => state.creatures[id]?.position,
    );

    expect(positions).toEqual(["frontline", "frontline", "back"]);
  });

  it("places squad index 0–1 frontline and index 2 back", () => {
    const state = createMatch({
      matchId: "m",
      seed: 1,
      config: { ...DEFAULT_RULES_CONFIG, deckMinCards: 0 },
      players: [
        {
          id: P1,
          squad: [TEST_LEGEND, TEST_BODY_A, TEST_BODY_B],
          deck: [],
        },
        {
          id: P2,
          squad: TEST_SQUAD,
          deck: [],
        },
      ],
    });
    const positions = state.players[P1]?.creatureIds.map((id) => ({
      definitionId: state.creatures[id]?.definitionId,
      position: state.creatures[id]?.position,
    }));

    expect(positions).toEqual([
      { definitionId: TEST_LEGEND, position: "frontline" },
      { definitionId: TEST_BODY_A, position: "frontline" },
      { definitionId: TEST_BODY_B, position: "back" },
    ]);
  });

  it("starts with an empty dice map", () => {
    const state = newMatch();
    expect(Object.keys(state.dice)).toEqual([]);
  });
});

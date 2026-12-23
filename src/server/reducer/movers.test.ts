import { describe, expect, it } from "vitest";
import { testCard } from "../testing/fixtures/index.js";
import {
  handCardIdAt,
  newMatch,
  P1,
  withPile,
  withHand,
  withPhase,
  advanceResolvingChain as advance,
} from "../testing/scenario.js";

const REFORGE_TWO = testCard({
  id: "card-test-reforge-two",
  playCost: { mechanical: 2 },
  forge: { faces: 2, target: "own-die" },
  effect: {
    effects: [{ type: "replace-synthetic-face", faces: 2, attribute: "mechanical" }],
  },
});

describe("synthetic replacement movers", () => {
  it("opens replace-synthetic-face for two Mechanical faces", () => {
    const ready = withPile(
      withHand(withPhase(newMatch(), "actions"), P1, [REFORGE_TWO.id]),
      P1,
      10,
    );
    const played = advance(ready, {
      type: "PLAY_CARD",
      playerId: P1,
      cardInstanceId: handCardIdAt(ready, P1, 0),
    });
    expect(played.ok).toBe(false);
    if (!played.ok) expect(played.error).toBe("FACE_NOT_AVAILABLE");
    expect(Object.keys(ready.dice)).toEqual([]);
  });
});

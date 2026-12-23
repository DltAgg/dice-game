import { describe, expect, it } from "vitest";
import { testCard } from "../testing/fixtures/index.js";
import {
  expectOk,
  handCardIdAt,
  newMatch,
  P1,
  withHand,
  withPhase,
  withPile,
  advanceResolvingChain,
} from "../testing/scenario.js";
import { advance } from "./reduce.js";

const REQUIRED_DISCARD = testCard({
  id: "card-test-required-discard",
  playCost: { darkness: 2 },
  effect: {
    effects: [
      { type: "search-deck", amount: 2, filter: ["modify"] },
      { type: "discard-cards", amount: 1 },
    ],
  },
});

const HAND_FILLER = testCard({
  id: "card-test-discard-filler",
  playCost: { arcane: 2 },
  effect: { effects: [{ type: "grant-shield", amount: 1, target: { kind: "choose-ally" } }] },
});

describe("optional pending choices", () => {
  it("does not open a convert-roll choice", () => {
    const state = newMatch();
    expect(Object.keys(state.dice)).toEqual([]);
    expect(advance(state, { type: "ROLL_DICE", playerId: P1 }).ok).toBe(false);
  });

  it("required discard cannot be declined", () => {
    const ready = withPile(
      withHand(withPhase(newMatch(), "actions"), P1, [REQUIRED_DISCARD.id, HAND_FILLER.id]),
      P1,
      10,
    );
    const played = expectOk(
      advanceResolvingChain(ready, {
        type: "PLAY_CARD",
        playerId: P1,
        cardInstanceId: handCardIdAt(ready, P1, 0),
      }),
    );
    expect(played.pendingDecision).toMatchObject({ type: "discard-cards", amount: 1 });
    expect(
      played.pendingDecision?.type === "discard-cards"
        ? played.pendingDecision.optional
        : undefined,
    ).not.toBe(true);

    const declined = advance(played, {
      type: "RESOLVE_DISCARD",
      playerId: P1,
      cardInstanceIds: [],
    });
    expect(declined.ok).toBe(false);
    if (!declined.ok) expect(declined.error).toBe("INVALID_DISCARD");
  });
});

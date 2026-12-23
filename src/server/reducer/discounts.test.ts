import { describe, expect, it } from "vitest";
import { getCard } from "../content/cards.js";
import type { CardDefinition } from "../model/cards.js";
import { asCardId } from "../model/ids.js";
import {
  TEST_PLAYABLE,
  testCard,
} from "../testing/fixtures/index.js";
import {
  expectOk,
  handCardIdAt,
  newMatch,
  P1,
  withHand,
  withPhase,
  advanceResolvingChain as advance,
} from "../testing/scenario.js";
import { createDraft } from "./draft.js";
import { payHeaderCost } from "./payments.js";
import { drainResolution, pushEffect } from "./resolution.js";

const SILENCE_FACE = testCard({
  id: "card-test-silence-face",
  playCost: { mechanical: 2, any: 1 },
  effect: {
    effects: [
      {
        type: "silence",
        hosts: ["face"],
        target: { kind: "choose-opponent-silence-host", hosts: ["face"] },
      },
    ],
  },
});

const actionsReady = (cards: Parameters<typeof withHand>[2]) =>
  withHand(withPhase(newMatch(), "actions"), P1, cards);

describe("play discounts", () => {
  it("a silence instant opens a host choice without pile payment", () => {
    const state = actionsReady([SILENCE_FACE.id]);
    const after = expectOk(
      advance(state, {
        type: "PLAY_CARD",
        playerId: P1,
        cardInstanceId: handCardIdAt(state, P1, 0),
      }),
    );
    expect(after.pendingDecision).toBeNull();
  });

  it("payment helpers are no-ops after pile removal", () => {
    const draft = createDraft(newMatch());
    expect(payHeaderCost(draft, P1, getCard(TEST_PLAYABLE)!, false)).toBeNull();
  });

  it("plays a header-cost instant without pile setup", () => {
    const state = actionsReady([TEST_PLAYABLE]);
    const after = expectOk(
      advance(state, {
        type: "PLAY_CARD",
        playerId: P1,
        cardInstanceId: handCardIdAt(state, P1, 0),
      }),
    );
    expect(after.players[P1]?.hand).not.toContain(handCardIdAt(state, P1, 0));
  });

  it("unknown example card id stays typed for payment helpers", () => {
    const card: CardDefinition = {
      id: asCardId("card-test-example-discount"),
      name: "Example",
      playCost: { mechanical: 1 },
      type: "modify",
      subtypes: [],
      rulesText: "Test.",
    };
    const draft = createDraft(newMatch());
    expect(payHeaderCost(draft, P1, card, false)).toBeNull();
  });
});

describe("play-cost-discount", () => {
  function armPlayCostDiscount(state: ReturnType<typeof newMatch>, amount = 1) {
    const draft = createDraft(state);
    pushEffect(draft, P1, { type: "play-cost-discount", amount }, null, null);
    drainResolution(draft);
    return draft;
  }

  it("arms a play-cost discount and cheapens the next play", () => {
    const ready = withHand(withPhase(newMatch(), "actions"), P1, [TEST_PLAYABLE]);
    const armed = armPlayCostDiscount(ready);
    expect(armed.playCostDiscountThisTurn[P1]).toBe(1);
    const after = expectOk(
      advance(armed, {
        type: "PLAY_CARD",
        playerId: P1,
        cardInstanceId: handCardIdAt(ready, P1, 0),
      }),
    );
    expect(after.players[P1]?.hand).not.toContain(handCardIdAt(ready, P1, 0));
  });

  it("expires at end of turn if unspent", () => {
    const armed = armPlayCostDiscount(withPhase(newMatch(), "actions"));
    expect(armed.playCostDiscountThisTurn[P1]).toBe(1);
    const after = expectOk(advance(armed, { type: "END_TURN", playerId: P1 }));
    expect(after.playCostDiscountThisTurn[P1]).toBeUndefined();
  });
});

import { describe, expect, it } from "vitest";
import { getCard } from "../content/cards.js";
import { DEFAULT_RULES_CONFIG } from "../model/config.js";
import { asCardId, asFaceCardId } from "../model/ids.js";
import type { GameState } from "../model/state.js";
import { legalModifyPlays } from "../rules/cardBehavior.js";
import { advance } from "./reduce.js";
import { testCard } from "../testing/fixtures/builders.js";
import { TEST_SQUAD } from "../testing/fixtures/kit.js";
import {
  expectOk,
  handCardIdAt,
  newMatch,
  P1,
  P2,
  resolveOpenChain,
  withHand,
  withPhase,
} from "../testing/scenario.js";

const LARIAT = asFaceCardId("face-lariat");

const OPEN_PALM = asCardId("card-open-palm");
const STOCK = testCard({ id: "card-test-open-palm-stock" }).id;

function withMeter(state: GameState, meter: number): GameState {
  const player = state.players[P1];
  if (player === undefined) throw new Error("missing p1");
  return { ...state, players: { ...state.players, [P1]: { ...player, meter } } };
}

function ready(meter: number): GameState {
  const stocked = newMatch({
    config: {
      ...DEFAULT_RULES_CONFIG,
      deckMinCards: 0,
      deckMaxCopiesPerCard: 12,
      openingHandSize: 0,
      cardsDrawnPerTurn: 0,
      deckOutEnabled: false,
    },
    players: [
      { id: P1, squad: TEST_SQUAD, deck: Array.from({ length: 5 }, () => STOCK) },
      { id: P2, squad: TEST_SQUAD, deck: Array.from({ length: 5 }, () => STOCK) },
    ],
  });
  return withMeter(withHand(withPhase(stocked, "actions"), P1, [OPEN_PALM, STOCK]), meter);
}

describe("Open Palm", () => {
  it("spends 2 Meter and writes a face onto a card in hand", () => {
    const definition = getCard(OPEN_PALM);
    if (definition === undefined) throw new Error("open palm");
    const state = ready(2);
    const target = handCardIdAt(state, P1, 1);
    const offers = legalModifyPlays(state, P1, definition);
    expect(offers.some((choice) => choice.rewriteCardInstanceId === target && choice.faceCardId === LARIAT)).toBe(
      true,
    );

    const played = resolveOpenChain(
      expectOk(
        advance(state, {
          type: "PLAY_CARD",
          playerId: P1,
          cardInstanceId: handCardIdAt(state, P1, 0),
          rewriteCardInstanceId: target,
          declaredFaceCardId: LARIAT,
        }),
      ),
    );
    expect(played.players[P1]?.meter).toBe(0);
    expect(played.cards[target]?.combatFaceCardId).toBe(LARIAT);
  });

  it("refuses the play when Meter is under 2", () => {
    const definition = getCard(OPEN_PALM);
    if (definition === undefined) throw new Error("open palm");
    const state = ready(1);
    expect(legalModifyPlays(state, P1, definition)).toEqual([]);
    const result = advance(state, {
      type: "PLAY_CARD",
      playerId: P1,
      cardInstanceId: handCardIdAt(state, P1, 0),
      rewriteCardInstanceId: handCardIdAt(state, P1, 1),
      declaredFaceCardId: LARIAT,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBe("INSUFFICIENT_METER");
    expect(state.players[P1]?.meter).toBe(1);
  });
});

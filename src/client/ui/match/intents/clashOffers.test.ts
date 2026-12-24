import { describe, expect, it } from "vitest";
import {
  advance,
  asCardId,
  asCreatureDefinitionId,
  asPlayerId,
  createMatch,
  legalClashCommits,
  TAG_FIGHTER_RULES,
  type GameState,
} from "@server";
import { expectOk, handCardIdAt, resolveOpenChain, withHand } from "@server/testing/scenario.js";
import {
  clashCommitAction,
  clashCommitLabel,
  clashCompleteTechniqueAction,
  clashCompletionLabel,
  clashOffersFor,
} from "./clashOffers.js";

const P1 = asPlayerId("p1");
const P2 = asPlayerId("p2");
const CALL_OUT = asCardId("card-call-out");
const BRACE = asCardId("card-brace");
const RYU_FORM = asCardId("card-ryu-form");
const LOW_BLOW = asCardId("card-low-blow");
const AIR_LAUNCHER = asCardId("card-air-launcher");
const SHIFT = asCardId("card-shift");
const OPEN_PALM = asCardId("card-open-palm");
const MAGNUS = asCreatureDefinitionId("creature-magnus");
const VEGA = asCreatureDefinitionId("creature-vega");
const RYU = asCreatureDefinitionId("creature-ryu");

function clashDeck() {
  return [
    CALL_OUT, CALL_OUT, CALL_OUT,
    BRACE, BRACE, BRACE,
    RYU_FORM, RYU_FORM, RYU_FORM,
    LOW_BLOW, LOW_BLOW, LOW_BLOW,
    AIR_LAUNCHER, AIR_LAUNCHER,
    asCardId("card-anchor"), asCardId("card-anchor"), asCardId("card-anchor"),
    asCardId("card-reforge-grip"), asCardId("card-reforge-grip"), asCardId("card-reforge-grip"),
    asCardId("card-open-palm"), asCardId("card-open-palm"), asCardId("card-open-palm"),
    asCardId("card-vega-drill"), asCardId("card-vega-drill"), asCardId("card-vega-drill"),
    asCardId("card-shift"), asCardId("card-shift"),
    asCardId("card-parry"), asCardId("card-parry"),
  ];
}

function readyBoard(): GameState {
  const squad = [VEGA, MAGNUS, RYU] as const;
  const state = createMatch({
    matchId: "clash-offers",
    seed: 3,
    config: { ...TAG_FIGHTER_RULES, deckOutEnabled: false },
    players: [
      { id: P1, squad, deck: clashDeck() },
      { id: P2, squad, deck: clashDeck() },
    ],
  });
  const magnus = state.players[P1]!.creatureIds.find(
    (id) => state.creatures[id]?.definitionId === MAGNUS,
  )!;
  const vega = state.players[P2]!.creatureIds.find(
    (id) => state.creatures[id]?.definitionId === VEGA,
  )!;
  return {
    ...state,
    players: {
      ...state.players,
      [P1]: { ...state.players[P1]!, activeCreatureId: magnus, meter: 4 },
      [P2]: { ...state.players[P2]!, activeCreatureId: vega, meter: 4 },
    },
  };
}

function defenderTurnAfterCallOut(p2Hand: readonly (typeof BRACE)[]): GameState {
  let state = withHand(readyBoard(), P1, [CALL_OUT]);
  state = withHand(state, P2, p2Hand);
  const source = state.players[P1]!.creatureIds.find(
    (id) => state.creatures[id]?.definitionId === VEGA,
  )!;
  const declared = expectOk(
    advance(state, {
      type: "USE_CARD_HIT",
      playerId: P1,
      cardInstanceId: handCardIdAt(state, P1, 0),
      sourceCreatureId: source,
    }),
  );
  return expectOk(advance(declared, { type: "PASS_PRIORITY", playerId: P1 }));
}

describe("clashOffersFor", () => {
  it("lists Brace and omits Shift, matching legalClashCommits", () => {
    const defenderTurn = defenderTurnAfterCallOut([BRACE, SHIFT]);
    const braceId = handCardIdAt(defenderTurn, P2, 0);
    const offers = clashOffersFor(defenderTurn, P2);
    expect(offers.commits).toEqual(legalClashCommits(defenderTurn, P2));
    expect(offers.commits).toEqual([braceId]);
    expect(offers.completions).toEqual([]);
    expect(clashCommitLabel(defenderTurn, braceId)).toBe("Clash Brace");
    expect(clashCommitAction(P2, braceId)).toEqual({
      type: "CLASH_COMMIT",
      playerId: P2,
      cardInstanceId: braceId,
    });
  });

  it("lists Power Bomb completion after Brace, matching the engine query", () => {
    let state = withHand(readyBoard(), P1, [CALL_OUT]);
    const vega = state.players[P1]!.creatureIds.find(
      (id) => state.creatures[id]?.definitionId === VEGA,
    )!;
    const opened = resolveOpenChain(
      expectOk(
        advance(state, {
          type: "USE_CARD_HIT",
          playerId: P1,
          cardInstanceId: handCardIdAt(state, P1, 0),
          sourceCreatureId: vega,
        }),
      ),
    );
    state = withHand(opened, P1, [SHIFT, OPEN_PALM]);
    state = withHand(state, P2, [BRACE]);
    state = {
      ...state,
      players: {
        ...state.players,
        [P1]: { ...state.players[P1]!, meter: 4 },
        [P2]: { ...state.players[P2]!, meter: 4 },
      },
    };
    const magnus = state.players[P1]!.activeCreatureId;
    const declared = expectOk(
      advance(state, {
        type: "USE_CARD_HIT",
        playerId: P1,
        cardInstanceId: handCardIdAt(state, P1, 0),
        sourceCreatureId: magnus,
      }),
    );
    const defenderTurn = expectOk(advance(declared, { type: "PASS_PRIORITY", playerId: P1 }));
    const braced = expectOk(
      advance(defenderTurn, {
        type: "CLASH_COMMIT",
        playerId: P2,
        cardInstanceId: handCardIdAt(defenderTurn, P2, 0),
      }),
    );
    const punchId = handCardIdAt(braced, P1, 0);
    const offers = clashOffersFor(braced, P1);
    expect(offers.completions).toEqual([
      { techniqueId: "technique-magnus-power-bomb", secondaryCardInstanceId: punchId },
    ]);
    expect(clashCompletionLabel(braced, P1, offers.completions[0]!)).toBe(
      "Complete Power Bomb with Open Palm",
    );
    expect(
      clashCompleteTechniqueAction(P1, "technique-magnus-power-bomb", punchId),
    ).toEqual({
      type: "CLASH_COMPLETE_TECHNIQUE",
      playerId: P1,
      techniqueId: "technique-magnus-power-bomb",
      secondaryCardInstanceId: punchId,
    });
  });
});

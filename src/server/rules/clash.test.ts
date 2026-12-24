import { describe, expect, it } from "vitest";
import { TAG_FIGHTER_RULES } from "../model/config.js";
import { asCardId, asCreatureDefinitionId, asFaceCardId } from "../model/ids.js";
import type { GameState } from "../model/state.js";
import { createMatch } from "../setup/createMatch.js";
import { advance } from "../reducer/reduce.js";
import {
  expectOk,
  handCardIdAt,
  P1,
  P2,
  resolveOpenChain,
  withHand,
} from "../testing/scenario.js";
import {
  hasLegalClashAnswer,
  legalClashCommits,
  legalClashTechniqueCompletions,
} from "./clash.js";
import { hasLegalReactionOffer } from "./reactions.js";

const CALL_OUT = asCardId("card-call-out");
const BRACE = asCardId("card-brace");
const LOW_BLOW = asCardId("card-low-blow");
const AIR_LAUNCHER = asCardId("card-air-launcher");
const MAGNUS = asCreatureDefinitionId("creature-magnus");
const VEGA = asCreatureDefinitionId("creature-vega");
const RYU = asCreatureDefinitionId("creature-ryu");

function clashDeck() {
  return [
    CALL_OUT, CALL_OUT, CALL_OUT,
    BRACE, BRACE, BRACE,
    asCardId("card-ryu-form"), asCardId("card-ryu-form"), asCardId("card-ryu-form"),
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
  let state = createMatch({
    matchId: "clash-query",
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
  state = {
    ...state,
    players: {
      ...state.players,
      [P1]: { ...state.players[P1]!, activeCreatureId: magnus, meter: 4 },
      [P2]: { ...state.players[P2]!, activeCreatureId: vega, meter: 4 },
    },
  };
  return state;
}

function pass(state: GameState, playerId: typeof P1): GameState {
  return expectOk(advance(state, { type: "PASS_PRIORITY", playerId }));
}

describe("clash legality queries", () => {
  it("lists Brace and not Call Out after the defender receives priority", () => {
    let state = withHand(readyBoard(), P1, [CALL_OUT]);
    state = withHand(state, P2, [BRACE, CALL_OUT]);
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
    expect(legalClashCommits(declared, P2)).toEqual([]);
    expect(hasLegalClashAnswer(declared, P2)).toBe(false);
    const defenderTurn = pass(declared, P1);
    const braceId = handCardIdAt(defenderTurn, P2, 0);
    expect(legalClashCommits(defenderTurn, P2)).toEqual([braceId]);
    expect(hasLegalClashAnswer(defenderTurn, P2)).toBe(true);
    expect(hasLegalReactionOffer(defenderTurn, P2)).toBe(true);
    const committed = expectOk(
      advance(defenderTurn, {
        type: "CLASH_COMMIT",
        playerId: P2,
        cardInstanceId: braceId,
      }),
    );
    expect(legalClashCommits(committed, P2)).toEqual([]);
  });

  it("lists Collar Tie while open and hides Power Grab Throw", () => {
    let state = withHand(readyBoard(), P1, [LOW_BLOW, AIR_LAUNCHER, CALL_OUT]);
    state = withHand(state, P2, [BRACE]);
    const magnus = state.players[P1]!.activeCreatureId;
    const hitId = handCardIdAt(state, P1, 0);
    const declaredHit = expectOk(
      advance(state, {
        type: "USE_CARD_HIT",
        playerId: P1,
        cardInstanceId: hitId,
        sourceCreatureId: magnus,
      }),
    );
    const haymaker = asFaceCardId("face-haymaker");
    const declared: GameState = {
      ...declaredHit,
      cards: {
        ...declaredHit.cards,
        [hitId]: { ...declaredHit.cards[hitId]!, combatFaceCardId: haymaker },
      },
      chainStack: declaredHit.chainStack.map((link) =>
        link.cardInstanceId === hitId ? { ...link, faceCardId: haymaker } : link,
      ),
    };
    const defenderTurn = pass(declared, P1);
    const braced = expectOk(
      advance(defenderTurn, {
        type: "CLASH_COMMIT",
        playerId: P2,
        cardInstanceId: handCardIdAt(defenderTurn, P2, 0),
      }),
    );
    const kickId = handCardIdAt(braced, P1, 0);
    const completions = legalClashTechniqueCompletions(braced, P1);
    expect(completions).toEqual([
      { techniqueId: "technique-magnus-collar-tie", secondaryCardInstanceId: kickId },
    ]);
    expect(completions.some((row) => row.techniqueId === "technique-magnus-lariat-throw")).toBe(
      false,
    );
    expect(hasLegalClashAnswer(braced, P1)).toBe(true);
    expect(hasLegalReactionOffer(braced, P1)).toBe(true);
  });

  it("hides a commit the seat cannot pay", () => {
    let state = withHand(readyBoard(), P1, [CALL_OUT]);
    state = {
      ...withHand(state, P2, [BRACE]),
      players: {
        ...state.players,
        [P2]: { ...state.players[P2]!, meter: 0 },
      },
    };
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
    const defenderTurn = pass(declared, P1);
    expect(legalClashCommits(defenderTurn, P2)).toEqual([]);
    expect(hasLegalClashAnswer(defenderTurn, P2)).toBe(false);
  });

  it("does not treat an unanswered window with no clash card as a clash offer", () => {
    const state = withHand(readyBoard(), P1, [CALL_OUT]);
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
    const resolved = resolveOpenChain(declared);
    expect(legalClashCommits(resolved, P2)).toEqual([]);
    expect(legalClashTechniqueCompletions(resolved, P1)).toEqual([]);
  });
});

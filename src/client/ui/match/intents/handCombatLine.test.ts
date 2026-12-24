import { describe, expect, it } from "vitest";
import {
  asCardId,
  asFaceCardId,
  asPlayerId,
  createMatch,
  instancePrintsGrab,
  TAG_FIGHTER_RULES,
  TAG_SKIRMISH_LOADOUT,
  type GameState,
} from "@server";
import { formatHandCombatLine } from "./handCombatLine.js";

const P1 = asPlayerId("p1");
const P2 = asPlayerId("p2");
const CALL_OUT = asCardId("card-call-out");
const BRACE = asCardId("card-brace");
const COUNTER = asCardId("card-counter");
const LOW_BLOW = asCardId("card-low-blow");
const CRUSHING_THROW = asCardId("card-crushing-throw");
const POWER_GRAB = asFaceCardId("face-power-grab");

function startedMatch(): GameState {
  return createMatch({
    matchId: "hand-line",
    seed: 1,
    config: TAG_FIGHTER_RULES,
    players: [
      { id: P1, squad: TAG_SKIRMISH_LOADOUT.squad, deck: TAG_SKIRMISH_LOADOUT.deck },
      { id: P2, squad: TAG_SKIRMISH_LOADOUT.squad, deck: TAG_SKIRMISH_LOADOUT.deck },
    ],
  });
}

function withCardInHand(
  state: GameState,
  cardId: typeof CALL_OUT,
): {
  state: GameState;
  cardInstanceId: GameState["players"][string]["hand"][number];
} {
  const player = state.players[P1]!;
  const inHand = player.hand.find((id) => state.cards[id]?.cardId === cardId);
  if (inHand !== undefined) return { state, cardInstanceId: inHand };
  const fromDeck = player.deck.find((id) => state.cards[id]?.cardId === cardId);
  if (fromDeck === undefined) throw new Error(`${String(cardId)} missing from the Tag Skirmish deck`);
  return {
    cardInstanceId: fromDeck,
    state: {
      ...state,
      players: {
        ...state.players,
        [P1]: {
          ...player,
          hand: [...player.hand, fromDeck],
          deck: player.deck.filter((id) => id !== fromDeck),
        },
      },
      cards: {
        ...state.cards,
        [fromDeck]: { ...state.cards[fromDeck]!, zone: "hand" },
      },
    },
  };
}

describe("formatHandCombatLine", () => {
  it("prints color, strength and strike, sequence role, combat role, and clash cost", () => {
    const opened = withCardInHand(startedMatch(), CALL_OUT);
    expect(formatHandCombatLine(opened.state, opened.cardInstanceId)).toBe(
      "Blue • Medium Punch • Starter • Attack • Clash 1",
    );
  });

  it("prints Colorless, Defense, and clash cost on Brace", () => {
    const opened = withCardInHand(startedMatch(), BRACE);
    expect(formatHandCombatLine(opened.state, opened.cardInstanceId)).toBe(
      "Colorless • Medium Kick • Finisher • Defense • Clash 1",
    );
  });

  it("leaves Counter without a combat role or clash cost", () => {
    const opened = withCardInHand(startedMatch(), COUNTER);
    expect(formatHandCombatLine(opened.state, opened.cardInstanceId)).toBe(
      "Colorless • Heavy Kick • Finisher",
    );
  });

  it("prints Grab on Low Blow between sequence role and Attack", () => {
    const opened = withCardInHand(startedMatch(), LOW_BLOW);
    expect(instancePrintsGrab(opened.state, opened.cardInstanceId)).toBe(true);
    expect(formatHandCombatLine(opened.state, opened.cardInstanceId)).toBe(
      "Red • Medium Punch • Starter • Grab • Attack • Clash 1",
    );
  });

  it("prints Throw on Crushing Throw from the card combat role", () => {
    const opened = withCardInHand(startedMatch(), CRUSHING_THROW);
    expect(instancePrintsGrab(opened.state, opened.cardInstanceId)).toBe(false);
    expect(formatHandCombatLine(opened.state, opened.cardInstanceId)).toBe(
      "Red • Heavy Punch • Finisher • Throw • Clash 2",
    );
  });

  it("prints Grab when a rewrite makes the instance a grab", () => {
    const opened = withCardInHand(startedMatch(), CALL_OUT);
    const rewritten: GameState = {
      ...opened.state,
      cards: {
        ...opened.state.cards,
        [opened.cardInstanceId]: {
          ...opened.state.cards[opened.cardInstanceId]!,
          combatFaceCardId: POWER_GRAB,
        },
      },
    };
    expect(instancePrintsGrab(rewritten, opened.cardInstanceId)).toBe(true);
    expect(formatHandCombatLine(rewritten, opened.cardInstanceId)).toBe(
      "Blue • Medium Punch • Starter • Grab • Attack • Clash 1",
    );
  });
});

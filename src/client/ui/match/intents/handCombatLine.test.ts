import { describe, expect, it } from "vitest";
import {
  asCardId,
  asPlayerId,
  createMatch,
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
  it("prints fighter, face, strength and strike, sequence role, combat role, and clash cost", () => {
    const opened = withCardInHand(startedMatch(), CALL_OUT);
    expect(formatHandCombatLine(opened.state, opened.cardInstanceId)).toBe(
      "Ryu • Projectile • Medium Punch • Starter • Attack • Clash 1",
    );
  });

  it("prints Defense and clash cost on Brace", () => {
    const opened = withCardInHand(startedMatch(), BRACE);
    expect(formatHandCombatLine(opened.state, opened.cardInstanceId)).toBe(
      "Vega • Crescent • Medium Kick • Finisher • Defense • Clash 1",
    );
  });

  it("leaves Counter without a combat role or clash cost", () => {
    const opened = withCardInHand(startedMatch(), COUNTER);
    expect(formatHandCombatLine(opened.state, opened.cardInstanceId)).toBe(
      "Vega • Forward Rush • Heavy Kick • Finisher",
    );
  });
});

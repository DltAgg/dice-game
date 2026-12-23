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

function withCallOutInHand(state: GameState): {
  state: GameState;
  cardInstanceId: GameState["players"][string]["hand"][number];
} {
  const player = state.players[P1]!;
  const inHand = player.hand.find((id) => state.cards[id]?.cardId === CALL_OUT);
  if (inHand !== undefined) return { state, cardInstanceId: inHand };
  const fromDeck = player.deck.find((id) => state.cards[id]?.cardId === CALL_OUT);
  if (fromDeck === undefined) throw new Error("Call Out missing from the Tag Skirmish deck");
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
  it("prints fighter, face, strength and strike, and role", () => {
    const opened = withCallOutInHand(startedMatch());
    expect(formatHandCombatLine(opened.state, opened.cardInstanceId)).toBe(
      "Ryu • Projectile • Medium Punch • Starter",
    );
  });
});

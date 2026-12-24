import { describe, expect, it } from "vitest";
import {
  asCardId,
  asPlayerId,
  createMatch,
  TAG_FIGHTER_RULES,
  TAG_SKIRMISH_LOADOUT,
  type CardId,
  type CardInstanceId,
  type GameState,
} from "@server";
import { stagedAttackOffer } from "./stagedCombat.js";

const P1 = asPlayerId("p1");
const P2 = asPlayerId("p2");
const ANCHOR = asCardId("card-anchor");
const CALL_OUT = asCardId("card-call-out");
const SHIFT = asCardId("card-shift");
const AIR_LAUNCHER = asCardId("card-air-launcher");

function startedMatch(): GameState {
  return createMatch({
    matchId: "staged-combat",
    seed: 1,
    config: TAG_FIGHTER_RULES,
    players: [
      { id: P1, squad: TAG_SKIRMISH_LOADOUT.squad, deck: TAG_SKIRMISH_LOADOUT.deck },
      { id: P2, squad: TAG_SKIRMISH_LOADOUT.squad, deck: TAG_SKIRMISH_LOADOUT.deck },
    ],
  });
}

function takeToHand(state: GameState, cardId: CardId): { state: GameState; id: CardInstanceId } {
  const player = state.players[P1]!;
  const inHand = player.hand.find((id) => state.cards[id]?.cardId === cardId);
  if (inHand !== undefined) return { state, id: inHand };
  const fromDeck = player.deck.find((id) => state.cards[id]?.cardId === cardId);
  if (fromDeck === undefined) throw new Error(`missing ${cardId}`);
  return {
    id: fromDeck,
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

describe("stagedAttackOffer", () => {
  it("offers a hit for one legal staged starter", () => {
    const opened = takeToHand(startedMatch(), ANCHOR);
    const offer = stagedAttackOffer(opened.state, P1, [opened.id]);
    expect(offer?.kind).toBe("hit");
    if (offer?.kind === "hit") expect(offer.cardInstanceId).toBe(opened.id);
  });

  it("offers nothing for an illegal staged extender while the sequence is open", () => {
    const opened = takeToHand(startedMatch(), SHIFT);
    expect(stagedAttackOffer(opened.state, P1, [opened.id])).toBeNull();
  });

  it("offers a Technique when two staged cards match the Active Fighter", () => {
    const withKick = takeToHand(startedMatch(), AIR_LAUNCHER);
    const withLight = takeToHand(withKick.state, ANCHOR);
    const offer = stagedAttackOffer(withLight.state, P1, [withKick.id, withLight.id]);
    expect(offer?.kind).toBe("technique");
  });

  it("does not treat two staged cards as a one-card hit", () => {
    const first = takeToHand(startedMatch(), ANCHOR);
    const second = takeToHand(first.state, CALL_OUT);
    const offer = stagedAttackOffer(second.state, P1, [first.id, second.id]);
    expect(offer?.kind === "hit").toBe(false);
  });
});

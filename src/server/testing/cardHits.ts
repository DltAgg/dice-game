import { ANCHOR, CALL_OUT, SHIFT } from "../content/cards.js";
import { getCreatureDefinition } from "../content/creatures.js";
import { asCardInstanceId, type CardId, type CardInstanceId, type CreatureId, type FaceCardId, type PlayerId } from "../model/ids.js";
import type { CardInstance } from "../model/cards.js";
import type { GameState } from "../model/state.js";
import { matchingTechniques } from "../rules/faceActions.js";
import { advance } from "../reducer/reduce.js";
import type { GameAction } from "../reducer/actions.js";
import { expectOk, resolveOpenChain } from "./scenario.js";

function stockCardFor(state: GameState, creatureId: CreatureId): CardId {
  const creature = state.creatures[creatureId];
  const colors = creature === undefined ? undefined : getCreatureDefinition(creature.definitionId)?.colors;
  if (colors?.includes("blue") === true) return CALL_OUT;
  if (colors?.includes("red") === true) return SHIFT;
  return ANCHOR;
}

/** Puts a hand card whose rewritten face identity is `faceId`, marked for `creatureId`. */
export function showFaceCard(
  state: GameState,
  creatureId: CreatureId,
  faceId: FaceCardId,
): GameState {
  const creature = state.creatures[creatureId];
  if (creature === undefined) throw new Error(`cardHits: unknown creature ${creatureId}`);
  const playerId = creature.ownerId;
  const player = state.players[playerId];
  if (player === undefined) throw new Error(`cardHits: unknown player ${playerId}`);
  const id = asCardInstanceId(
    `hit-${playerId}-${String(Object.keys(state.cards).length)}-${faceId}`,
  );
  const instance: CardInstance = {
    id,
    cardId: stockCardFor(state, creatureId),
    ownerId: playerId,
    zone: "hand",
    attachedToCreatureId: creatureId,
    attachedToFaceCardId: null,
    ritualOrientation: null,
    combatFaceCardId: faceId,
  };
  return {
    ...state,
    cards: { ...state.cards, [id]: instance },
    players: {
      ...state.players,
      [playerId]: { ...player, hand: [...player.hand, id] },
    },
  };
}

export function faceHitCardId(state: GameState, playerId: PlayerId, creatureId: CreatureId): CardInstanceId {
  const hand = state.players[playerId]?.hand ?? [];
  for (let index = hand.length - 1; index >= 0; index -= 1) {
    const id = hand[index];
    if (id !== undefined && state.cards[id]?.attachedToCreatureId === creatureId) return id;
  }
  throw new Error(`cardHits: no hit card for ${creatureId}`);
}

export function declareFaceHit(
  state: GameState,
  playerId: PlayerId,
  creatureId: CreatureId,
) {
  return advance(state, {
    type: "USE_CARD_HIT",
    playerId,
    cardInstanceId: faceHitCardId(state, playerId, creatureId),
    sourceCreatureId: creatureId,
  });
}

export function useFaceHit(state: GameState, playerId: PlayerId, creatureId: CreatureId): GameState {
  return resolveOpenChain(expectOk(declareFaceHit(state, playerId, creatureId)));
}

export function techniqueCards(
  state: GameState,
  playerId: PlayerId,
  primaryFaceId: FaceCardId,
  secondaryFaceId: FaceCardId,
): { readonly state: GameState; readonly primary: CardInstanceId; readonly secondary: CardInstanceId } {
  const activeId = state.players[playerId]?.activeCreatureId;
  if (activeId === undefined) throw new Error("cardHits: no active fighter");
  const withPrimary = showFaceCard(state, activeId, primaryFaceId);
  const withBoth = showFaceCard(withPrimary, activeId, secondaryFaceId);
  const hand = withBoth.players[playerId]?.hand ?? [];
  const secondary = hand[hand.length - 1];
  const primary = hand[hand.length - 2];
  if (primary === undefined || secondary === undefined) throw new Error("cardHits: technique cards");
  return { state: withBoth, primary, secondary };
}

export function techniqueAction(
  state: GameState,
  playerId: PlayerId,
  creatureId: CreatureId,
  techniqueId: string,
): GameAction {
  const match = matchingTechniques(state, playerId, creatureId).find(
    (entry) => entry.techniqueId === techniqueId,
  );
  if (match?.primaryCardInstanceId === undefined || match.secondaryCardInstanceId === undefined) {
    throw new Error(`cardHits: no cards for ${techniqueId}`);
  }
  return {
    type: "USE_TECHNIQUE",
    playerId,
    creatureId,
    techniqueId,
    primaryCardInstanceId: match.primaryCardInstanceId,
    secondaryCardInstanceId: match.secondaryCardInstanceId,
  };
}

export function declareTechnique(
  state: GameState,
  playerId: PlayerId,
  creatureId: CreatureId,
  techniqueId: string,
  primary: CardInstanceId,
  secondary: CardInstanceId,
) {
  return advance(state, {
    type: "USE_TECHNIQUE",
    playerId,
    creatureId,
    techniqueId,
    primaryCardInstanceId: primary,
    secondaryCardInstanceId: secondary,
  });
}

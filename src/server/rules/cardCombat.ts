import { getCard } from "../content/cards.js";
import { getFaceCard } from "../content/faces.js";
import type { CardDefinition, CardInstance } from "../model/cards.js";
import type { FaceCardDefinition } from "../model/faceCards.js";
import type { CardColor } from "../model/color.js";
import type { HitStrength, HitType } from "../model/hitClass.js";
import type { CardInstanceId, FaceCardId } from "../model/ids.js";
import type { SequenceRole } from "../model/offensive.js";
import type { GameState } from "../model/state.js";

/** Hit Strike from strength only. Techniques keep their printed Strike. */
export function strikeFromStrength(strength: HitStrength): number {
  if (strength === "light") return 1;
  if (strength === "medium") return 2;
  return 4;
}

export interface CardCombatProfile {
  readonly hitStrength: HitStrength;
  readonly hitType: HitType;
  readonly sequenceRole: SequenceRole;
  readonly faceCardId: FaceCardId;
  readonly face: FaceCardDefinition;
  readonly colors: readonly CardColor[];
}

export function faceIdOf(
  definition: CardDefinition,
  instance?: Pick<CardInstance, "combatFaceCardId">,
): FaceCardId | undefined {
  return instance?.combatFaceCardId ?? definition.faceCardId;
}

export function combatProfileOf(
  definition: CardDefinition,
  instance?: Pick<CardInstance, "combatFaceCardId">,
): CardCombatProfile | undefined {
  const faceCardId = faceIdOf(definition, instance);
  if (
    definition.hitStrength === undefined ||
    definition.hitType === undefined ||
    definition.sequenceRole === undefined ||
    faceCardId === undefined
  ) {
    return undefined;
  }
  const face = getFaceCard(faceCardId);
  if (face === undefined) return undefined;
  const rewritten = instance?.combatFaceCardId !== undefined;
  const hitStrength = rewritten ? (face.hitStrength ?? definition.hitStrength) : definition.hitStrength;
  const hitType = rewritten ? (face.hitType ?? definition.hitType) : definition.hitType;
  const sequenceRole = rewritten ? (face.sequenceRole ?? definition.sequenceRole) : definition.sequenceRole;
  return {
    hitStrength,
    hitType,
    sequenceRole,
    faceCardId,
    face: {
      ...face,
      hitStrength,
      hitType,
      sequenceRole,
    },
    colors: definition.colors ?? [],
  };
}

export function profileForInstance(
  state: Pick<GameState, "cards">,
  cardInstanceId: CardInstanceId,
): CardCombatProfile | undefined {
  const instance = state.cards[cardInstanceId];
  if (instance === undefined) return undefined;
  const definition = getCard(instance.cardId);
  if (definition === undefined) return undefined;
  return combatProfileOf(definition, instance);
}

/**
 * True when this card instance is a Grab. The card prints Grab, or a
 * rest-of-match rewrite wrote a grab face onto it.
 */
export function instancePrintsGrab(
  state: Pick<GameState, "cards">,
  cardInstanceId: CardInstanceId,
): boolean {
  const instance = state.cards[cardInstanceId];
  if (instance === undefined) return false;
  if (getCard(instance.cardId)?.grab === true) return true;
  if (instance.combatFaceCardId === undefined) return false;
  return getFaceCard(instance.combatFaceCardId)?.faceType === "grab";
}

export function handCardIds(
  state: Pick<GameState, "players">,
  playerId: GameState["activePlayerId"],
): readonly CardInstanceId[] {
  return state.players[playerId]?.hand ?? [];
}

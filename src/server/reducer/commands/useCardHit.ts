import { getCard } from "../../content/cards.js";
import type { GameError } from "../../model/errors.js";
import type { CardInstanceId, CreatureId, PlayerId } from "../../model/ids.js";
import { instancePrintsGrab, profileForInstance, strikeFromStrength } from "../../rules/cardCombat.js";
import { hitCombatRole } from "../../rules/clash.js";
import { attackBanError } from "../exCard.js";
import { openCombatAction, sequenceActionUsed, sequenceDeclarationError } from "../offensive.js";
import { defaultFaceActionTarget } from "../../rules/faceActions.js";
import { moveCard } from "../zones.js";
import { emit, type Draft } from "../draft.js";

export function useCardHit(
  draft: Draft,
  playerId: PlayerId,
  cardInstanceId: CardInstanceId,
  sourceCreatureId: CreatureId,
): GameError | null {
  if (draft.phase !== "actions") return "INVALID_PHASE";
  if (draft.pendingDecision !== null) return "PENDING_DECISION";
  const player = draft.players[playerId];
  if (player === undefined) return "UNKNOWN_ENTITY";
  if (draft.aggressorPlayerId !== playerId) return "INVALID_TARGET";
  if (!player.creatureIds.includes(sourceCreatureId)) return "INVALID_TARGET";
  const creature = draft.creatures[sourceCreatureId];
  if (creature === undefined) return "UNKNOWN_ENTITY";
  const banned = attackBanError(creature, draft.turn);
  if (banned !== null) return banned;

  const card = draft.cards[cardInstanceId];
  if (card === undefined) return "UNKNOWN_ENTITY";
  if (card.ownerId !== playerId || card.zone !== "hand") return "CARD_NOT_AVAILABLE";
  const profile = profileForInstance(draft, cardInstanceId);
  if (profile === undefined) return "CARD_HAS_NO_EFFECT";

  const meterCost = profile.face.meterCost ?? 0;
  const sequenceError = sequenceDeclarationError(draft, playerId, profile.sequenceRole, meterCost);
  if (sequenceError !== null) return sequenceError;
  const sequenceActionId = `face:${profile.faceCardId}`;
  if (sequenceActionUsed(draft, sequenceActionId)) return "ALREADY_USED";

  moveCard(draft, cardInstanceId, "graveyard");
  emit(draft, {
    type: "card-hit-used",
    playerId,
    creatureId: sourceCreatureId,
    cardInstanceId,
    faceCardId: profile.faceCardId,
  });
  openCombatAction(draft, {
    playerId,
    sourceCreatureId,
    declaredTargetCreatureId: defaultFaceActionTarget(draft, playerId),
    effects: [
      {
        type: "damage",
        amount: strikeFromStrength(profile.hitStrength),
        target: { kind: "declared-target" },
      },
    ],
    sequenceRole: profile.sequenceRole,
    meterCost,
    meterGain: profile.face.meterGain ?? 0,
    hitStrength: profile.hitStrength,
    hitType: profile.hitType,
    sequenceActionId,
    faceCardId: profile.faceCardId,
    cardInstanceId,
    combatRole: hitCombatRole(getCard(card.cardId)?.combatRole),
    grabHit: instancePrintsGrab(draft, cardInstanceId),
  });
  return null;
}

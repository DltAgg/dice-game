import { getCreatureDefinition } from "../../content/creatures.js";
import type { EffectDefinition } from "../../model/effects.js";
import type { GameError } from "../../model/errors.js";
import type { CardInstanceId, CreatureId, PlayerId } from "../../model/ids.js";
import { isActiveFighter } from "../../rules/fighters.js";
import {
  defaultFaceActionTarget,
  findTechnique,
} from "../../rules/faceActions.js";
import { profileForInstance } from "../../rules/cardCombat.js";
import { secondaryMatches } from "../../rules/faceActions.js";
import type { FaceCardDefinition } from "../../model/faceCards.js";
import type { FighterTechniqueDefinition } from "../../model/fighterTechniques.js";
import { emit, type Draft } from "../draft.js";
import { attackBanError } from "../exCard.js";
import { openCombatAction, sequenceActionUsed, sequenceDeclarationError } from "../offensive.js";
import { moveCard } from "../zones.js";

export function techniqueDamageBonus(secondaryEffects: readonly EffectDefinition[]): number {
  let bonus = 0;
  for (const effect of secondaryEffects) {
    if (effect.type === "next-attack-bonus") bonus += effect.amount;
  }
  return bonus;
}

export function applyLocalDamageBonus(
  effects: readonly EffectDefinition[],
  bonus: number,
): readonly EffectDefinition[] {
  if (bonus === 0) return effects;
  return effects.map((effect) =>
    effect.type === "damage" ? { ...effect, amount: effect.amount + bonus } : effect,
  );
}

export function residualSecondaryEffects(
  secondaryEffects: readonly EffectDefinition[],
): readonly EffectDefinition[] {
  return secondaryEffects.filter((effect) => effect.type !== "next-attack-bonus");
}

export function assignCardTechniqueInputs(
  state: Pick<import("../../model/state.js").GameState, "cards">,
  technique: Pick<FighterTechniqueDefinition, "primaryFaceId" | "secondary">,
  firstId: CardInstanceId,
  secondId: CardInstanceId,
): { primary: FaceCardDefinition; secondary: FaceCardDefinition } | null {
  if (firstId === secondId) return null;
  const first = profileForInstance(state, firstId);
  const second = profileForInstance(state, secondId);
  if (first === undefined || second === undefined) return null;
  if (first.face.id === technique.primaryFaceId && secondaryMatches(second.face, technique.secondary)) {
    return { primary: first.face, secondary: second.face };
  }
  if (second.face.id === technique.primaryFaceId && secondaryMatches(first.face, technique.secondary)) {
    return { primary: second.face, secondary: first.face };
  }
  return null;
}

export function useTechnique(
  draft: Draft,
  playerId: PlayerId,
  creatureId: CreatureId,
  techniqueId: string,
  primaryCardInstanceId: CardInstanceId,
  secondaryCardInstanceId: CardInstanceId,
): GameError | null {
  if (draft.phase !== "actions") return "INVALID_PHASE";
  if (draft.pendingDecision !== null) return "PENDING_DECISION";
  const player = draft.players[playerId];
  if (player === undefined) return "UNKNOWN_ENTITY";
  if (!isActiveFighter(player, creatureId)) return "INVALID_TARGET";
  const creature = draft.creatures[creatureId];
  if (creature === undefined) return "UNKNOWN_ENTITY";
  if (creature.defeated) return "CREATURE_DEFEATED";
  const banned = attackBanError(creature, draft.turn);
  if (banned !== null) return banned;

  for (const cardInstanceId of [primaryCardInstanceId, secondaryCardInstanceId]) {
    const card = draft.cards[cardInstanceId];
    if (card === undefined) return "UNKNOWN_ENTITY";
    if (card.ownerId !== playerId || card.zone !== "hand") return "CARD_NOT_AVAILABLE";
  }

  const definition = getCreatureDefinition(creature.definitionId);
  const technique = findTechnique(
    [...(definition?.techniques ?? []), ...(creature.addedTechniques ?? [])],
    techniqueId,
  );
  if (technique === undefined) return "CARD_NOT_AVAILABLE";

  const assignment = assignCardTechniqueInputs(
    draft,
    technique,
    primaryCardInstanceId,
    secondaryCardInstanceId,
  );
  if (assignment === null) return "ATTACK_NOT_FUELLED";

  const baseEffects = technique.effects;
  if (baseEffects.length === 0 && (assignment.secondary.secondaryEffects?.length ?? 0) === 0) {
    return "CARD_HAS_NO_EFFECT";
  }

  const role = technique.sequenceRole;
  if (role === undefined && playerId !== draft.activePlayerId) return "INVALID_TARGET";
  const sequenceActionId = `technique:${technique.id}`;
  if (role !== undefined) {
    const sequenceError = sequenceDeclarationError(draft, playerId, role, technique.meterCost ?? 0);
    if (sequenceError !== null) return sequenceError;
    if (sequenceActionUsed(draft, sequenceActionId)) return "ALREADY_USED";
  }

  moveCard(draft, primaryCardInstanceId, "graveyard");
  moveCard(draft, secondaryCardInstanceId, "graveyard");

  const secondaryEffects = assignment.secondary.secondaryEffects ?? [];
  const damageBonus = techniqueDamageBonus(secondaryEffects);
  const resolvedBase = applyLocalDamageBonus(baseEffects, damageBonus);
  const residual = residualSecondaryEffects(secondaryEffects);
  const targetId = defaultFaceActionTarget(draft, playerId);

  emit(draft, {
    type: "technique-used",
    playerId,
    creatureId,
    techniqueId,
    primaryCardInstanceId,
    secondaryCardInstanceId,
    primaryFaceCardId: assignment.primary.id,
    secondaryFaceCardId: assignment.secondary.id,
  });

  const effects = [...resolvedBase, ...residual];
  if (role !== undefined) {
    openCombatAction(draft, {
      playerId,
      sourceCreatureId: creatureId,
      declaredTargetCreatureId: targetId,
      effects,
      sequenceRole: role,
      meterCost: technique.meterCost ?? 0,
      meterGain: technique.meterGain ?? 0,
      hitStrength: technique.hitStrength,
      hitType: technique.hitType,
      sequenceActionId,
      faceCardId: assignment.primary.id,
      endsSequence: technique.endsSequence === true,
      passesInitiative: technique.passesInitiative === true,
      cardInstanceId: primaryCardInstanceId,
      combatRole: technique.combatRole ?? "attack",
    });
    return null;
  }
  return "CARD_HAS_NO_EFFECT";
}

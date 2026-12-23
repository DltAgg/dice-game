import { getCreatureDefinition } from "../content/creatures.js";
import type { FaceCardDefinition } from "../model/dice.js";
import {
  secondaryRequiresFaceId,
  secondaryRequiresFaceType,
  secondaryRequiresHitClass,
  secondaryRequiresSequenceRole,
  type FighterTechniqueDefinition,
  type FighterTechniqueSecondary,
} from "../model/fighterTechniques.js";
import type { CardInstanceId, CreatureId, DieId, PlayerId } from "../model/ids.js";
import { profileForInstance } from "./cardCombat.js";
import type { GameState } from "../model/state.js";
import { fighterAttackBanned, isActiveFighter, opponentActiveId } from "./fighters.js";
import { sequenceActionUsed, sequenceMeterAffordable, sequenceRoleFits } from "./offensive.js";

export function faceActionKey(dieId: DieId): string {
  return `face-action:${dieId}`;
}

export function dieIsFaceActionSpent(
  state: Pick<GameState, "players" | "config">,
  playerId: PlayerId,
  dieId: DieId,
): boolean {
  if (!state.config.consumeDiceOnFaceActions) return false;
  return state.players[playerId]?.spentOncePerTurnKeys.includes(faceActionKey(dieId)) ?? false;
}

/**
 * Another rolled die owned by the same player. Never an opponent die.
 * `activeDieId` is the Active Fighter's die and is excluded, so one showing
 * face cannot fill both inputs of the same Technique. Spec `030`.
 */
export function secondaryDiceFor(
  _state: Pick<GameState, "players" | "dice" | "config">,
  _playerId: PlayerId,
  _activeDieId: DieId,
): readonly DieId[] {
  return [];
}

export function showingFaceCard(
  _state: Pick<GameState, "dice">,
  _dieId: DieId,
): FaceCardDefinition | undefined {
  return undefined;
}

export interface TechniqueInputAssignment {
  readonly primaryDieId: DieId;
  readonly secondaryDieId: DieId;
  readonly primaryFace: FaceCardDefinition;
  readonly secondaryFace: FaceCardDefinition;
}

/**
 * Assign the Technique's two inputs across the Active Fighter's die and one
 * other die. Either die may show `primaryFaceId`. When both assignments fit,
 * the Active Fighter's die stays the primary so the other face still supplies
 * the secondary bonus.
 */
export function assignTechniqueInputs(
  _state: Pick<GameState, "dice">,
  _technique: Pick<FighterTechniqueDefinition, "primaryFaceId" | "secondary">,
  _activeDieId: DieId,
  _otherDieId: DieId,
): TechniqueInputAssignment | null {
  return null;
}

export function secondaryMatches(
  face: FaceCardDefinition,
  secondary: FighterTechniqueSecondary,
): boolean {
  if (secondaryRequiresFaceId(secondary)) return face.id === secondary.faceId;
  if (secondaryRequiresFaceType(secondary)) return face.faceType === secondary.faceType;
  if (secondaryRequiresSequenceRole(secondary)) return face.sequenceRole === secondary.sequenceRole;
  if (!secondaryRequiresHitClass(secondary)) return false;
  const strengthOk = !("hitStrength" in secondary) || face.hitStrength === secondary.hitStrength;
  const strikeOk = !("hitType" in secondary) || face.hitType === secondary.hitType;
  return strengthOk && strikeOk;
}

export function canUseFace(
  _state: GameState,
  _playerId: PlayerId,
  _creatureId: CreatureId,
): boolean {
  return false;
}

export function legalFaceActions(
  _state: GameState,
  _playerId: PlayerId,
): readonly CreatureId[] {
  return [];
}

export interface MatchingTechnique {
  readonly techniqueId: string;
  readonly primaryCardInstanceId?: CardInstanceId;
  readonly secondaryCardInstanceId?: CardInstanceId;
  readonly secondaryDieId?: DieId;
}

export function matchingTechniques(
  state: GameState,
  playerId: PlayerId,
  creatureId: CreatureId,
): readonly MatchingTechnique[] {
  if (state.phase !== "actions") return [];
  const player = state.players[playerId];
  if (player === undefined) return [];
  if (!isActiveFighter(player, creatureId)) return [];
  const creature = state.creatures[creatureId];
  if (creature === undefined || creature.defeated) return [];
  if (fighterAttackBanned(creature, state.turn)) return [];
  const definition = getCreatureDefinition(creature.definitionId);
  const techniques = [
    ...(definition?.techniques ?? []),
    ...(creature.addedTechniques ?? []),
  ];
  if (techniques.length === 0) return [];

  const hand = player.hand;
  const out: MatchingTechnique[] = [];
  for (const technique of techniques) {
    if (technique.sequenceRole !== undefined) {
      if (sequenceActionUsed(state, `technique:${technique.id}`)) continue;
      if (state.aggressorPlayerId !== playerId) continue;
      if (!sequenceRoleFits(state.offensiveState, technique.sequenceRole)) continue;
      if (!sequenceMeterAffordable(state, playerId, technique.meterCost)) continue;
    }
    for (let i = 0; i < hand.length; i += 1) {
      for (let j = i + 1; j < hand.length; j += 1) {
        const first = hand[i]!;
        const second = hand[j]!;
        const a = profileForInstance(state, first);
        const b = profileForInstance(state, second);
        if (a === undefined || b === undefined) continue;
        const firstPrimary =
          a.face.id === technique.primaryFaceId && secondaryMatches(b.face, technique.secondary);
        const secondPrimary =
          b.face.id === technique.primaryFaceId && secondaryMatches(a.face, technique.secondary);
        if (!firstPrimary && !secondPrimary) continue;
        out.push({
          techniqueId: technique.id,
          primaryCardInstanceId: firstPrimary ? first : second,
          secondaryCardInstanceId: firstPrimary ? second : first,
        });
      }
    }
  }
  return out;
}

export function findTechnique(
  definitionTechniques: readonly FighterTechniqueDefinition[] | undefined,
  techniqueId: string,
): FighterTechniqueDefinition | undefined {
  return definitionTechniques?.find((technique) => technique.id === techniqueId);
}

export function defaultFaceActionTarget(
  state: Pick<GameState, "players" | "playerOrder">,
  playerId: PlayerId,
): CreatureId | null {
  return opponentActiveId(state, playerId);
}

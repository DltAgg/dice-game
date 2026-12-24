import { getCreatureDefinition } from "../content/creatures.js";
import type { FighterTechniqueDefinition } from "../model/fighterTechniques.js";
import type { CardInstanceId, CreatureId, PlayerId } from "../model/ids.js";
import { profileForInstance } from "./cardCombat.js";
import type { GameState } from "../model/state.js";
import { fighterAttackBanned, isActiveFighter, opponentActiveId } from "./fighters.js";
import { sequenceActionUsed, sequenceMeterAffordable, sequenceRoleFits } from "./offensive.js";
import { assignTechniqueProfiles } from "./techniqueMatch.js";

export { secondaryMatches } from "./techniqueMatch.js";

export interface MatchingTechnique {
  readonly techniqueId: string;
  readonly primaryCardInstanceId?: CardInstanceId;
  readonly secondaryCardInstanceId?: CardInstanceId;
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
  const fighterColors = definition?.colors;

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
        const assigned = assignTechniqueProfiles(a, b, technique, fighterColors);
        if (assigned === null) continue;
        out.push({
          techniqueId: technique.id,
          primaryCardInstanceId: assigned.primary === a ? first : second,
          secondaryCardInstanceId: assigned.primary === a ? second : first,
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

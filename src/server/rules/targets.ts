import { getCreatureDefinition } from "../content/creatures.js";
import type { CreatureChoiceFilter } from "../model/effects.js";
import type { CreatureId, PlayerId } from "../model/ids.js";
import type { GameState } from "../model/state.js";
import { livingCreaturesOf, opponentOf } from "./creatures.js";

type QueryState = Pick<GameState, "creatures" | "players" | "config">;

export function legalCreaturesForFilter(
  state: QueryState,
  controllerId: PlayerId,
  filter: CreatureChoiceFilter,
  sourceCreatureId: CreatureId | null,
): readonly CreatureId[] {
  const allyIds = livingCreaturesOf(state as GameState, controllerId).map((c) => c.id);
  const enemyIds = livingCreaturesOf(state as GameState, opponentOf(state as GameState, controllerId)).map(
    (c) => c.id,
  );

  const isFrontline = (id: CreatureId): boolean => state.creatures[id]?.position === "frontline";
  const hasToxin = (id: CreatureId): boolean => (state.creatures[id]?.toxinMarkers ?? 0) > 0;
  const damageOverHalf = (id: CreatureId): boolean => {
    const creature = state.creatures[id];
    if (creature === undefined) return false;
    const life = getCreatureDefinition(creature.definitionId)?.life ?? 0;
    return creature.damage > life / 2;
  };

  switch (filter) {
    case "ally":
      return allyIds;
    case "enemy":
      return enemyIds;
    case "self":
      return sourceCreatureId !== null && allyIds.includes(sourceCreatureId) ? [sourceCreatureId] : [];
    case "ally-other":
      return allyIds.filter((id) => id !== sourceCreatureId);
    case "allied-frontline":
      return allyIds.filter(isFrontline);
    case "allied-frontline-other":
      return allyIds.filter((id) => id !== sourceCreatureId && isFrontline(id));
    case "ally-with-toxin":
      return allyIds.filter(hasToxin);
    case "enemy-with-toxin":
      return enemyIds.filter(hasToxin);
    case "ally-damage-over-half":
      return allyIds.filter(damageOverHalf);
    case "ally-with-tokens":
      return allyIds.filter((id) => {
        const creature = state.creatures[id];
        if (creature === undefined) return false;
        return creature.shields > 0 || creature.toxinMarkers > 0;
      });
    case "adjacent-ally":
      return adjacentAllyIds(state, sourceCreatureId);
  }
}

/** Living `creatureIds` neighbors (±1) of `sourceCreatureId` (spec `015`). */
export function adjacentAllyIds(
  state: QueryState,
  sourceCreatureId: CreatureId | null,
): readonly CreatureId[] {
  if (sourceCreatureId === null) return [];
  const ownerId = state.creatures[sourceCreatureId]?.ownerId;
  if (ownerId === undefined) return [];
  const ids = state.players[ownerId]?.creatureIds ?? [];
  const index = ids.indexOf(sourceCreatureId);
  if (index < 0) return [];
  const neighbors: CreatureId[] = [];
  for (const candidate of [ids[index - 1], ids[index + 1]]) {
    if (candidate === undefined) continue;
    const creature = state.creatures[candidate];
    if (creature !== undefined && !creature.defeated) neighbors.push(candidate);
  }
  return neighbors;
}

export function creatureMatchesFilter(
  state: QueryState,
  controllerId: PlayerId,
  filter: CreatureChoiceFilter,
  sourceCreatureId: CreatureId | null,
  creatureId: CreatureId,
): boolean {
  return legalCreaturesForFilter(state, controllerId, filter, sourceCreatureId).includes(creatureId);
}

export function choiceFilterForSelector(
  kind: string,
): CreatureChoiceFilter | "multi" | null {
  switch (kind) {
    case "choose-ally":
      return "ally";
    case "choose-enemy":
      return "enemy";
    case "choose-ally-other":
      return "ally-other";
    case "choose-allied-frontline":
      return "allied-frontline";
    case "choose-allied-frontline-other":
      return "allied-frontline-other";
    case "choose-ally-with-toxin":
      return "ally-with-toxin";
    case "choose-enemy-with-toxin":
      return "enemy-with-toxin";
    case "choose-ally-damage-over-half":
      return "ally-damage-over-half";
    case "choose-ally-with-tokens":
      return "ally-with-tokens";
    case "choose-adjacent-ally":
      return "adjacent-ally";
    case "allied-frontline":
    case "enemy-frontline":
    case "ally-all":
    case "enemy-all":
      return "multi";
    default:
      return null;
  }
}

/**
 * Auto multi-creature selectors. `null` if `kind` is single-target or choose-*.
 */
export function livingCreaturesForMultiSelector(
  state: QueryState,
  controllerId: PlayerId,
  kind: string,
): readonly CreatureId[] | null {
  switch (kind) {
    case "allied-frontline":
      return livingCreaturesOf(state as GameState, controllerId)
        .filter((creature) => creature.position === "frontline")
        .map((creature) => creature.id);
    case "enemy-frontline":
      return livingCreaturesOf(state as GameState, opponentOf(state as GameState, controllerId))
        .filter((creature) => creature.position === "frontline")
        .map((creature) => creature.id);
    case "ally-all":
      return livingCreaturesOf(state as GameState, controllerId).map((creature) => creature.id);
    case "enemy-all":
      return livingCreaturesOf(
        state as GameState,
        opponentOf(state as GameState, controllerId),
      ).map((creature) => creature.id);
    default:
      return null;
  }
}

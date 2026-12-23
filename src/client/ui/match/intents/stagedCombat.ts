import {
  getCreatureDefinition,
  legalCardHits,
  matchingTechniques,
  type CardInstanceId,
  type CreatureId,
  type GameState,
  type PlayerId,
} from "@server";

export type StagedAttack =
  | {
      readonly kind: "hit";
      readonly cardInstanceId: CardInstanceId;
      readonly sourceCreatureId: CreatureId;
    }
  | {
      readonly kind: "technique";
      readonly creatureId: CreatureId;
      readonly techniqueId: string;
      readonly techniqueName: string;
      readonly primaryCardInstanceId: CardInstanceId;
      readonly secondaryCardInstanceId: CardInstanceId;
    };

function preferredHitSource(
  state: GameState,
  playerId: PlayerId,
  cardInstanceId: CardInstanceId,
): CreatureId | null {
  const hits = legalCardHits(state, playerId).filter(
    (hit) => hit.cardInstanceId === cardInstanceId,
  );
  if (hits.length === 0) return null;
  const activeId = state.players[playerId]?.activeCreatureId;
  const active = hits.find((hit) => hit.sourceCreatureId === activeId);
  return (active ?? hits[0])!.sourceCreatureId;
}

function techniqueName(
  state: GameState,
  creatureId: CreatureId,
  techniqueId: string,
): string {
  const creature = state.creatures[creatureId];
  if (creature === undefined) return techniqueId;
  const printed = getCreatureDefinition(creature.definitionId)?.techniques?.find(
    (entry) => entry.id === techniqueId,
  );
  const added = creature.addedTechniques?.find((entry) => entry.id === techniqueId);
  return printed?.name ?? added?.name ?? techniqueId;
}

/**
 * Attack offer for cards staged on the player's cards section.
 * Legality comes from `legalCardHits` and `matchingTechniques`.
 * One staged card is a hit. Two staged cards are a Technique.
 */
export function stagedAttackOffer(
  state: GameState,
  playerId: PlayerId,
  staged: readonly CardInstanceId[],
): StagedAttack | null {
  if (staged.length === 1) {
    const cardInstanceId = staged[0]!;
    const sourceCreatureId = preferredHitSource(state, playerId, cardInstanceId);
    if (sourceCreatureId === null) return null;
    return { kind: "hit", cardInstanceId, sourceCreatureId };
  }
  if (staged.length !== 2) return null;
  const activeId = state.players[playerId]?.activeCreatureId;
  if (activeId === undefined) return null;
  const first = staged[0]!;
  const second = staged[1]!;
  const match = matchingTechniques(state, playerId, activeId).find((entry) => {
    const primary = entry.primaryCardInstanceId;
    const secondary = entry.secondaryCardInstanceId;
    if (primary === undefined || secondary === undefined) return false;
    return (
      (primary === first && secondary === second) ||
      (primary === second && secondary === first)
    );
  });
  if (
    match === undefined ||
    match.primaryCardInstanceId === undefined ||
    match.secondaryCardInstanceId === undefined
  ) {
    return null;
  }
  return {
    kind: "technique",
    creatureId: activeId,
    techniqueId: match.techniqueId,
    techniqueName: techniqueName(state, activeId, match.techniqueId),
    primaryCardInstanceId: match.primaryCardInstanceId,
    secondaryCardInstanceId: match.secondaryCardInstanceId,
  };
}

export const CARD_DRAG_MIME = "application/x-dice-skirmish-card";

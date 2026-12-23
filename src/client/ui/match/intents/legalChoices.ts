import {
  livingCreaturesOf,
  replayableGraveyardTactics,
  type CardInstance,
  type CardInstanceId,
  type CreatureId,
  type FaceCardId,
  type GameState,
  type PlayerId,
} from "@server";

export function replayableGyCards(
  state: GameState,
  playerId: PlayerId,
  excludeInstanceId?: CardInstanceId | null,
): readonly CardInstance[] {
  return replayableGraveyardTactics(state, playerId, excludeInstanceId).flatMap((id) => {
    const card = state.cards[id];
    return card === undefined ? [] : [card];
  });
}

export function opposingOverloadedFaces(
  _state: GameState,
  _controllerId: PlayerId,
): readonly {
  readonly faceCardId: FaceCardId;
  readonly overloads: readonly CardInstance[];
}[] {
  return [];
}

export function legalSplitDamageTargets(
  state: GameState,
  pending: Extract<NonNullable<GameState["pendingDecision"]>, { type: "split-damage" }>,
): readonly CreatureId[] {
  return Object.values(state.creatures)
    .filter((creature) => {
      if (creature.defeated) return false;
      if (pending.attackerId === null) return true;
      if (creature.ownerId === pending.controllerId) return false;
      if (creature.position === "back" && !pending.range) {
        const front = livingCreaturesOf(state, creature.ownerId).filter(
          (candidate) => candidate.position === "frontline",
        );
        if (front.length > 0) return false;
      }
      return true;
    })
    .map((creature) => creature.id);
}

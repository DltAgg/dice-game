import type { CardInstanceId, CreatureId, PlayerId } from "../model/ids.js";
import type { GameState } from "../model/state.js";
import { profileForInstance } from "./cardCombat.js";
import { fighterAttackBanned } from "./fighters.js";
import { sequenceActionUsed, sequenceRoleFits } from "./offensive.js";

export interface LegalCardHit {
  readonly cardInstanceId: CardInstanceId;
  readonly sourceCreatureId: CreatureId;
}

/** A hand card whose traits fit the sequence, from any owned Fighter. */
export function canUseCardHit(
  state: GameState,
  playerId: PlayerId,
  cardInstanceId: CardInstanceId,
  sourceCreatureId: CreatureId,
): boolean {
  if (state.phase !== "actions" || state.status === "finished") return false;
  if (state.pendingDecision !== null) return false;
  if (state.aggressorPlayerId !== playerId) return false;
  const player = state.players[playerId];
  if (player === undefined) return false;
  if (!player.creatureIds.includes(sourceCreatureId)) return false;
  const creature = state.creatures[sourceCreatureId];
  if (creature === undefined) return false;
  if (fighterAttackBanned(creature, state.turn)) return false;
  const card = state.cards[cardInstanceId];
  if (card === undefined || card.ownerId !== playerId || card.zone !== "hand") return false;
  const profile = profileForInstance(state, cardInstanceId);
  if (profile === undefined) return false;
  if (!sequenceRoleFits(state.offensiveState, profile.sequenceRole)) return false;
  if (sequenceActionUsed(state, `face:${profile.faceCardId}`)) return false;
  return true;
}

export function legalCardHits(state: GameState, playerId: PlayerId): readonly LegalCardHit[] {
  const player = state.players[playerId];
  if (player === undefined) return [];
  const out: LegalCardHit[] = [];
  for (const cardInstanceId of player.hand) {
    for (const sourceCreatureId of player.creatureIds) {
      if (canUseCardHit(state, playerId, cardInstanceId, sourceCreatureId)) {
        out.push({ cardInstanceId, sourceCreatureId });
      }
    }
  }
  return out;
}

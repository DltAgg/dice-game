import type { GameError } from "../../model/errors.js";
import type { CardInstanceId, DieId, FaceCardId, PlayerId } from "../../model/ids.js";
import type { Draft } from "../draft.js";

export function activateFace(
  _draft: Draft,
  _playerId: PlayerId,
  _dieId: DieId,
  _slotIndex: number,
): GameError | null {
  return "INVALID_PHASE";
}

export function installFacesOnDie(
  _draft: Draft,
  _playerId: PlayerId,
  _dieId: DieId,
  _slotIndexes: readonly number[],
  _faceCardId: FaceCardId,
  _cardInstanceId: CardInstanceId | null,
): GameError | null {
  return "INVALID_PHASE";
}

export function forgeCard(
  _draft: Draft,
  _playerId: PlayerId,
  _cardInstanceId: CardInstanceId,
  _dieId: DieId,
  _slotIndexes: readonly number[],
  _faceCardId: FaceCardId,
): GameError | null {
  return "INVALID_PHASE";
}

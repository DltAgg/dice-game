import type { GameError } from "../../model/errors.js";
import type { DieId, FaceCardId, PlayerId } from "../../model/ids.js";
import type { Draft } from "../draft.js";

/** Die-slot Reforge is not part of this match. */
export function resolveReplaceSyntheticFace(
  _draft: Draft,
  _playerId: PlayerId,
  _dieId: DieId,
  _slotIndexes: readonly number[],
  _faceCardIds: readonly FaceCardId[],
): GameError | null {
  return "INVALID_PHASE";
}

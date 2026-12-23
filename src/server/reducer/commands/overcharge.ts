import type { GameError } from "../../model/errors.js";
import type { CardInstanceId, FaceCardId, PlayerId } from "../../model/ids.js";
import type { Draft } from "../draft.js";

/** Die Overcharge is not part of this match. */
export function overchargeCard(
  _draft: Draft,
  _playerId: PlayerId,
  _cardInstanceId: CardInstanceId,
  _faceCardId: FaceCardId,
): GameError | null {
  return "INVALID_PHASE";
}

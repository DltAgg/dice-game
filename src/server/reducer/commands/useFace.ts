import type { GameError } from "../../model/errors.js";
import type { CreatureId, PlayerId } from "../../model/ids.js";
import type { Draft } from "../draft.js";

/** Showing-face hits are gone. Card hits use `USE_CARD_HIT`. */
export function useFace(
  _draft: Draft,
  _playerId: PlayerId,
  _creatureId: CreatureId,
): GameError | null {
  return "INVALID_PHASE";
}

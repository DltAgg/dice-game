import type { GameError } from "../../model/errors.js";
import type { CardInstanceId, PlayerId } from "../../model/ids.js";
import { clashCompleteTechnique as complete } from "../clash.js";
import type { Draft } from "../draft.js";

export function clashCompleteTechnique(
  draft: Draft,
  playerId: PlayerId,
  techniqueId: string,
  secondaryCardInstanceId: CardInstanceId,
): GameError | null {
  return complete(draft, playerId, techniqueId, secondaryCardInstanceId);
}

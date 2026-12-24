import type { GameError } from "../../model/errors.js";
import type { CardInstanceId, PlayerId } from "../../model/ids.js";
import { clashCommit as commit } from "../clash.js";
import type { Draft } from "../draft.js";

export function clashCommit(
  draft: Draft,
  playerId: PlayerId,
  cardInstanceId: CardInstanceId,
): GameError | null {
  return commit(draft, playerId, cardInstanceId);
}

import type { GameError } from "../../model/errors.js";
import type { DieId, PlayerId } from "../../model/ids.js";
import type { RNG } from "../../rng/rng.js";
import type { Draft } from "../draft.js";

/** Matches no longer reroll dice. */
export function rerollDice(
  _draft: Draft,
  _playerId: PlayerId,
  _dieIds: readonly DieId[],
  _rng: RNG,
): GameError | null {
  return "INVALID_PHASE";
}

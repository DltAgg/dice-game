import type { GameError } from "../../model/errors.js";
import type { PlayerId } from "../../model/ids.js";
import type { RNG } from "../../rng/rng.js";
import type { Draft } from "../draft.js";

/** Optional die rerolls are not part of this match. */
export function resolveOptionalReroll(
  _draft: Draft,
  _playerId: PlayerId,
  _accept: boolean,
  _rng: RNG,
): GameError | null {
  return "INVALID_PHASE";
}

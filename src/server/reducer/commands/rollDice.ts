import type { DieState } from "../../model/dice.js";
import type { GameError } from "../../model/errors.js";
import { type DieId, type PlayerId } from "../../model/ids.js";
import type { RNG } from "../../rng/rng.js";
import type { Draft } from "../draft.js";
import type { ShownFaceRollEntry } from "./rollPips.js";

/** Matches no longer roll. */
export function rollDice(_draft: Draft, _playerId: PlayerId, _rng: RNG): GameError | null {
  return "INVALID_PHASE";
}

export function publishShownFaceRolls(
  _draft: Draft,
  _rolled: readonly ShownFaceRollEntry[],
): void {
  return;
}

export function rollOneDie(
  _draft: Draft,
  _die: DieState,
  _rng: RNG,
  _force = false,
): ShownFaceRollEntry | undefined {
  return undefined;
}

export function retainDie(
  _draft: Draft,
  _playerId: PlayerId,
  _dieId: DieId,
  _retain: boolean,
): GameError | null {
  return "INVALID_PHASE";
}

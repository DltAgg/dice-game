import type { WhileShowingModifier } from "../model/dice.js";
import type { PlayerId } from "../model/ids.js";
import type { GameState } from "../model/state.js";
import type { Draft } from "../reducer/draft.js";

export type WhileShowingTotals = {
  readonly pierce: number;
  readonly empower: number;
  readonly playDiscount: number;
  readonly forgeDiscount: number;
  readonly reduce: number;
};

const EMPTY: WhileShowingTotals = {
  pierce: 0,
  empower: 0,
  playDiscount: 0,
  forgeDiscount: 0,
  reduce: 0,
};

/** Sum a closed list of stance modifiers (two showing copies stack). */
export function sumWhileShowingModifiers(
  modifiers: readonly WhileShowingModifier[],
): WhileShowingTotals {
  let pierce = 0;
  let empower = 0;
  let playDiscount = 0;
  let forgeDiscount = 0;
  let reduce = 0;
  for (const modifier of modifiers) {
    switch (modifier.type) {
      case "pierce":
        pierce += modifier.amount;
        break;
      case "empower":
        empower += modifier.amount;
        break;
      case "play-discount":
        playDiscount += modifier.amount;
        break;
      case "forge-discount":
        forgeDiscount += modifier.amount;
        break;
      case "reduce":
        reduce += modifier.amount;
        break;
    }
  }
  return { pierce, empower, playDiscount, forgeDiscount, reduce };
}

/** Showing faces are not part of this match. */
export function whileShowingTotals(
  _state: GameState | Draft,
  _playerId: PlayerId,
): WhileShowingTotals {
  return EMPTY;
}

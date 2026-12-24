import { advance, type GameAction, type GameState, type RNG } from "@server";

/** Apply an intent in search. */
export function applySim(
  state: GameState,
  action: GameAction,
  _rng: RNG,
): GameState | null {
  const result = advance(state, action);
  return result.ok ? result.state : null;
}

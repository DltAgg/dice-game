import type { EffectDefinition } from "../model/effects.js";
import type { DieId } from "../model/ids.js";
import type { PendingEffect } from "../model/state.js";
import type { Draft } from "./draft.js";

/** Die-slot Desynthesize is not part of this match. */
export function tryOpenDesynthesizeChoice(
  _draft: Draft,
  _pending: PendingEffect,
  effect: EffectDefinition,
): boolean | null {
  if (effect.type !== "desynthesize") return null;
  if (effect.target.kind !== "choose-any-synthetic-slot") return null;
  return false;
}

export function applyDesynthesize(
  _draft: Draft,
  _pending: PendingEffect,
  effect: EffectDefinition,
): boolean {
  if (effect.type !== "desynthesize") return false;
  return false;
}

export function desynthesizeSlot(
  _draft: Draft,
  _dieId: DieId,
  _slotIndex: number,
): void {
  return;
}

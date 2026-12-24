import type { CardDefinition } from "../model/cards.js";
import type { EffectDefinition } from "../model/effects.js";
import type { GameError } from "../model/errors.js";
import type { PlayerId } from "../model/ids.js";
import type { GameState } from "../model/state.js";
import type { Draft } from "../reducer/draft.js";
import { canSpendMeter } from "./meter.js";

type ChooseEffectModeEffect = Extract<EffectDefinition, { readonly type: "choose-effect-mode" }>;

export type ChooseEffectModeResolution =
  | { readonly kind: "whiff" }
  | {
      readonly kind: "auto";
      readonly mode: readonly EffectDefinition[];
      readonly meterCost: number;
    }
  | {
      readonly kind: "choose";
      readonly modes: readonly (readonly EffectDefinition[])[];
      readonly modeLabels: readonly string[];
      readonly modeMeterCosts: readonly number[];
    };

function defaultModeLabel(index: number): string {
  return `Mode ${String(index + 1)}`;
}

function modeMeterCost(costs: readonly number[] | undefined, index: number): number {
  const cost = costs?.[index] ?? 0;
  return cost > 0 ? cost : 0;
}

function isRetiredFaceRewrite(effect: EffectDefinition): boolean {
  if (effect.type === "replace-synthetic-face") return true;
  if (effect.type !== "choose-effect-mode") return false;
  return effect.modes.every(
    (mode) => mode.length > 0 && mode.every((inner) => inner.type === "replace-synthetic-face"),
  );
}

/**
 * A Choose-one mode is legal when the player can pay its Meter cost.
 * Die-slot rewrites are not part of this match.
 */
export function isEffectModeLegal(
  _state: GameState | Draft,
  _controllerId: PlayerId,
  mode: readonly EffectDefinition[],
): boolean {
  return mode.every((effect) => !isRetiredFaceRewrite(effect));
}

export function legalChooseEffectModes(
  state: GameState | Draft,
  controllerId: PlayerId,
  modes: readonly (readonly EffectDefinition[])[],
  modeLabels?: readonly string[],
  modeMeterCosts?: readonly number[],
): {
  readonly modes: readonly (readonly EffectDefinition[])[];
  readonly modeLabels: readonly string[];
  readonly modeMeterCosts: readonly number[];
} {
  const keptModes: (readonly EffectDefinition[])[] = [];
  const keptLabels: string[] = [];
  const keptCosts: number[] = [];
  for (let index = 0; index < modes.length; index += 1) {
    const mode = modes[index];
    if (mode === undefined || !isEffectModeLegal(state, controllerId, mode)) continue;
    const cost = modeMeterCost(modeMeterCosts, index);
    if (!canSpendMeter(state, controllerId, cost)) continue;
    keptModes.push(mode);
    keptLabels.push(modeLabels?.[index] ?? defaultModeLabel(index));
    keptCosts.push(cost);
  }
  return { modes: keptModes, modeLabels: keptLabels, modeMeterCosts: keptCosts };
}

/**
 * Filter Choose one for resolution: 0 legal → whiff; 1 → auto-pick; 2+ → picker.
 */
export function chooseEffectModeResolution(
  state: GameState | Draft,
  controllerId: PlayerId,
  effect: ChooseEffectModeEffect,
): ChooseEffectModeResolution {
  if (effect.modes.length === 0) return { kind: "whiff" };
  const legal = legalChooseEffectModes(
    state,
    controllerId,
    effect.modes,
    effect.modeLabels,
    effect.modeMeterCosts,
  );
  if (legal.modes.length === 0) return { kind: "whiff" };
  if (legal.modes.length === 1) {
    return { kind: "auto", mode: legal.modes[0]!, meterCost: legal.modeMeterCosts[0] ?? 0 };
  }
  return {
    kind: "choose",
    modes: legal.modes,
    modeLabels: legal.modeLabels,
    modeMeterCosts: legal.modeMeterCosts,
  };
}

/** Reforge-only plays are not part of this match. Other plays stay legal. */
export function playEffectsRefusal(
  _state: GameState | Draft,
  _playerId: PlayerId,
  definition: CardDefinition,
): GameError | null {
  const effects = definition.effect?.effects;
  if (effects === undefined || effects.length === 0) return null;
  if (effects.every((effect) => isRetiredFaceRewrite(effect))) {
    return "INVALID_TARGET";
  }
  return null;
}

export function canResolvePlayEffects(
  state: GameState | Draft,
  playerId: PlayerId,
  definition: CardDefinition,
): boolean {
  return playEffectsRefusal(state, playerId, definition) === null;
}

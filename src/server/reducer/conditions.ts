import type { EffectCondition } from "../model/effects.js";
import type { ConditionExpr } from "../ast/nodes.js";
import type { PlayerId } from "../model/ids.js";
import { livingCreaturesOf, opponentOf } from "../rules/creatures.js";
import type { PendingEffect } from "../model/state.js";
import type { Draft } from "./draft.js";

export type ConditionContext = Pick<
  PendingEffect,
  "controllerId" | "sourceCreatureId"
>;

function poolSymbols(draft: Draft, playerId: PlayerId) {
  return Object.values(draft.symbols).filter(
    (symbol) =>
      symbol.ownerId === playerId && (symbol.status === "rolled" || symbol.status === "available"),
  );
}

function evaluateAtom(draft: Draft, ctx: ConditionContext, when: EffectCondition): boolean {
  switch (when.type) {
    case "source-position": {
      const creature =
        ctx.sourceCreatureId === null ? undefined : draft.creatures[ctx.sourceCreatureId];
      return creature?.position === when.position;
    }
    case "source-is-frontline": {
      const creature =
        ctx.sourceCreatureId === null ? undefined : draft.creatures[ctx.sourceCreatureId];
      return creature?.position === "frontline";
    }
    case "any-enemy-has-toxin":
      return livingCreaturesOf(draft, opponentOf(draft, ctx.controllerId)).some(
        (creature) => creature.toxinMarkers > 0,
      );
    case "any-ally-attacked-this-turn":
      return livingCreaturesOf(draft, ctx.controllerId).some(
        (creature) => creature.attacksUsedThisCombat > 0,
      );
    case "has-other-symbol": {
      const pool = poolSymbols(draft, ctx.controllerId);
      return pool.some((symbol) => {
        if (when.symbol !== undefined && symbol.symbol !== when.symbol) return false;
        return true;
      });
    }
    case "has-adjacent-ally": {
      const ids = draft.players[ctx.controllerId]?.creatureIds ?? [];
      for (let i = 0; i < ids.length; i += 1) {
        const a = ids[i];
        const b = ids[i + 1];
        if (a === undefined || b === undefined) continue;
        const ca = draft.creatures[a];
        const cb = draft.creatures[b];
        if (ca !== undefined && !ca.defeated && cb !== undefined && !cb.defeated) return true;
      }
      return false;
    }
    case "controller-has-frontline":
      return livingCreaturesOf(draft, ctx.controllerId).some(
        (creature) => creature.position === "frontline",
      );
  }
}

function asEffectCondition(when: ConditionExpr): EffectCondition | null {
  switch (when.kind) {
    case "all":
    case "any":
    case "not":
      return null;
    case "source-position":
      return { type: "source-position", position: when.position };
    case "has-other-symbol":
      return {
        type: "has-other-symbol",
        ...(when.symbol !== undefined ? { symbol: when.symbol } : {}),
      };
    default:
      return { type: when.kind };
  }
}

export function evaluateConditionExpr(
  draft: Draft,
  ctx: ConditionContext,
  when: ConditionExpr,
): boolean {
  switch (when.kind) {
    case "all":
      return when.of.every((child) => evaluateConditionExpr(draft, ctx, child));
    case "any":
      return when.of.some((child) => evaluateConditionExpr(draft, ctx, child));
    case "not":
      return !evaluateConditionExpr(draft, ctx, when.of);
    default: {
      const atom = asEffectCondition(when);
      return atom !== null && evaluateAtom(draft, ctx, atom);
    }
  }
}

/** Evaluate a catalogue `conditional.when` or AST `ConditionExpr`. */
export function evaluateCondition(
  draft: Draft,
  pending: ConditionContext,
  when: EffectCondition | ConditionExpr,
): boolean {
  if ("kind" in when) return evaluateConditionExpr(draft, pending, when);
  return evaluateAtom(draft, pending, when);
}

import type { EffectDefinition } from "../model/effects.js";
import type { GameError } from "../model/errors.js";
import type { HitStrength, HitType } from "../model/hitClass.js";
import type { CombatRole } from "../model/combatRole.js";
import type { CardInstanceId, CreatureId, PlayerId } from "../model/ids.js";
import type { SequenceRole } from "../model/offensive.js";
import type { ChainLink } from "../model/state.js";
import { canSpendMeter } from "../rules/meter.js";
import { sequenceActionUsed, sequenceRoleFits } from "../rules/offensive.js";
import { grapplerStarterWhiffs, starterWhiffMark } from "../rules/starterGuard.js";
import {
  combatStrikeBonus,
  lightStarterPunishTargets,
  punishAmount,
  punishIsDue,
  withStrikeBonus,
} from "../rules/fighterStrikeBonus.js";
import { opponentOf } from "../rules/creatures.js";
import { aimedHit } from "./activeHitTarget.js";
import { buildEffectLink, openReactionWindow, pushChainLink } from "./chain.js";
import { endTurn } from "./commands/turn.js";
import { emit, patchCreature, type Draft } from "./draft.js";
import { grantSequenceHitMeter, setComboCount, spendMeter } from "./meter.js";
import { drainResolution, pushEffect } from "./resolution.js";

export { sequenceActionUsed };

export function sequenceDeclarationError(
  draft: Draft,
  playerId: PlayerId,
  role: SequenceRole,
  meterCost: number,
): GameError | null {
  if (draft.phase !== "actions") return "INVALID_PHASE";
  if (draft.aggressorPlayerId !== playerId) return "INVALID_TARGET";
  if (!sequenceRoleFits(draft.offensiveState, role)) return "INVALID_TARGET";
  if (!canSpendMeter(draft, playerId, meterCost)) return "INSUFFICIENT_METER";
  return null;
}

export function beginOffensiveWindow(draft: Draft, aggressorId: PlayerId): void {
  draft.aggressorPlayerId = aggressorId;
  draft.offensiveState = "open";
  draft.offenseSeizedBy = null;
  draft.pendingOffenseSettle = null;
  draft.endSequenceAfterChain = false;
  draft.clash = null;
}

/**
 * Commit a sequence action onto the existing reaction chain. Effects resolve
 * only after the window closes (spec `008` + `030`).
 */
export function openCombatAction(
  draft: Draft,
  args: {
    readonly playerId: PlayerId;
    readonly sourceCreatureId: CreatureId;
    readonly declaredTargetCreatureId: CreatureId | null;
    readonly effects: readonly EffectDefinition[];
    readonly sequenceRole: SequenceRole;
    readonly meterCost: number;
    readonly meterGain: number;
    readonly hitStrength?: HitStrength;
    readonly hitType?: HitType;
    readonly assistReserveId?: CreatureId;
    readonly sequenceActionId: string;
    readonly faceCardId?: import("../model/ids.js").FaceCardId;
    readonly endsSequence?: boolean;
    readonly passesInitiative?: boolean;
    readonly cardInstanceId?: CardInstanceId;
    readonly combatRole?: CombatRole;
    readonly grabHit?: boolean;
  },
): void {
  const base = buildEffectLink({
    kind: "tactic-effect",
    controllerId: args.playerId,
    cardInstanceId: args.cardInstanceId ?? null,
    effects: args.effects,
    sourceCreatureId: args.sourceCreatureId,
    declaredTargetCreatureId: args.declaredTargetCreatureId,
  });
  pushChainLink(draft, {
    ...base,
    kind: "combat-action",
    sequenceRole: args.sequenceRole,
    meterCost: args.meterCost,
    meterGain: args.meterGain,
    ...(args.hitStrength !== undefined ? { hitStrength: args.hitStrength } : {}),
    ...(args.hitType !== undefined ? { hitType: args.hitType } : {}),
    ...(args.assistReserveId !== undefined ? { assistReserveId: args.assistReserveId } : {}),
    sequenceActionId: args.sequenceActionId,
    ...(args.faceCardId !== undefined ? { faceCardId: args.faceCardId } : {}),
    endsSequence: args.sequenceRole === "finisher" || args.endsSequence === true,
    passesInitiative: args.passesInitiative === true,
    combatRole: args.combatRole ?? "attack",
    ...(args.grabHit === true ? { grabHit: true } : {}),
  });
  armLightStarterPunish(draft, args.playerId, args.sequenceRole, args.hitStrength, args.hitType);
  openReactionWindow(draft, args.playerId, "same");
}

/** A non-negated response seized while the combat-action link is still waiting. */
export function noteOffenseSeize(draft: Draft, link: ChainLink): void {
  if (link.seizesOffense !== true) return;
  if (!draft.chainStack.some((item) => item.kind === "combat-action")) return;
  draft.offenseSeizedBy = link.controllerId;
}

export function conductCombatAction(draft: Draft, link: ChainLink): void {
  const role = link.sequenceRole;
  if (role === undefined) return;
  const aimed = aimedHit(draft, link);
  const negated = aimed.negated;
  let blocked = negated;
  const targetId = aimed.declaredTargetCreatureId;
  const targetGone =
    targetId !== null &&
    (draft.creatures[targetId] === undefined || draft.creatures[targetId]?.defeated === true);
  const replaced = link.exReplaced === true;
  const whiff =
    !negated &&
    !targetGone &&
    !replaced &&
    grapplerStarterWhiffs(draft, aimed.sourceCreatureId, targetId, role);
  if (!negated && !targetGone && !replaced && !whiff) {
    const spent = spendMeter(draft, aimed.controllerId, aimed.meterCost ?? 0);
    blocked = spent !== null;
    if (!blocked) {
      grantSequenceHitMeter(draft, aimed);
      const effects = withStrikeBonus(aimed.effects, combatStrikeBonus(draft, aimed));
      for (const effect of [...effects].reverse()) {
        const chainAttack = effect.type === "damage" || effect.type === "assist-hit";
        pushEffect(
          draft,
          aimed.controllerId,
          effect,
          aimed.sourceCreatureId,
          aimed.declaredTargetCreatureId,
          null,
          null,
          null,
          0,
          null,
          false,
          chainAttack,
          aimed.sequenceRole ?? null,
        );
      }
      drainResolution(draft);
    }
  }
  clearDuePunish(draft, aimed.sourceCreatureId);
  if (draft.pendingDecision !== null) {
    draft.pendingOffenseSettle = {
      actorId: aimed.controllerId,
      role,
      negated: blocked,
      endsSequence: aimed.endsSequence === true,
      passesInitiative: aimed.passesInitiative === true,
      sequenceActionId: aimed.sequenceActionId ?? null,
    };
    return;
  }
  settleOffense(draft, aimed.controllerId, role, blocked, aimed, whiff);
}

/** After a paused combat-action body finishes and the chain is idle. */
export function flushPendingOffenseSettle(draft: Draft): void {
  const pending = draft.pendingOffenseSettle;
  if (pending === null || draft.pendingDecision !== null) return;
  draft.pendingOffenseSettle = null;
  const sequence =
    pending.sequenceActionId === null
      ? { endsSequence: pending.endsSequence, passesInitiative: pending.passesInitiative }
      : {
          endsSequence: pending.endsSequence,
          passesInitiative: pending.passesInitiative,
          sequenceActionId: pending.sequenceActionId,
        };
  settleOffense(draft, pending.actorId, pending.role, pending.negated, sequence, false);
}

function settleOffense(
  draft: Draft,
  actorId: PlayerId,
  role: SequenceRole,
  negated: boolean,
  link: {
    readonly endsSequence?: boolean;
    readonly passesInitiative?: boolean;
    readonly sequenceActionId?: string;
    readonly declaredTargetCreatureId?: CreatureId | null;
  },
  whiff: boolean,
): void {
  const seizedBy = draft.offenseSeizedBy;
  draft.offenseSeizedBy = null;
  if (seizedBy !== null && seizedBy !== actorId) {
    draft.aggressorPlayerId = seizedBy;
    draft.offensiveState = "open";
    draft.usedSequenceActionIds = [];
    emit(draft, { type: "offense-seized", playerId: seizedBy });
    emit(draft, {
      type: "offensive-state-changed",
      offensiveState: "open",
      aggressorPlayerId: seizedBy,
    });
    return;
  }
  if (negated) return;
  if (whiff) {
    const ids = [...draft.usedSequenceActionIds];
    if (link.sequenceActionId !== undefined) ids.push(link.sequenceActionId);
    const targetId = link.declaredTargetCreatureId;
    if (targetId != null) ids.push(starterWhiffMark(targetId, draft.turn));
    draft.usedSequenceActionIds = ids;
    return;
  }
  const actor = draft.players[actorId];
  if (actor !== undefined) setComboCount(draft, actorId, actor.comboCount + 1);
  // A finisher finishes the sequence by the same turn pass as `endTurn`.
  // Do not also `returnToOpen`: KO already used that, and a second pass
  // would hand the turn back. A finished match stays on the KO result.
  if (role === "finisher") {
    passTurnAfterSequence(draft, actorId);
    return;
  }
  if (link.endsSequence === true) {
    returnToOpen(draft, link.passesInitiative === true ? opponentOf(draft, actorId) : null);
    return;
  }
  draft.offensiveState = "combo";
  // A KO during this hit passes initiative to the other player first.
  // The hit still connected, so the player who hit stays on offense.
  draft.aggressorPlayerId = actorId;
  if (link.sequenceActionId !== undefined) {
    draft.usedSequenceActionIds = [...draft.usedSequenceActionIds, link.sequenceActionId];
  }
  emit(draft, {
    type: "offensive-state-changed",
    offensiveState: "combo",
    aggressorPlayerId: draft.aggressorPlayerId,
  });
}

/**
 * Return the sequence to Open. Pass initiative only when `nextAggressor` is
 * set. KO and a non-finisher `endsSequence` use this. A finisher and
 * `END_SEQUENCE` pass the turn instead, so this must not call `endTurn`.
 */
export function returnToOpen(draft: Draft, nextAggressor: PlayerId | null): void {
  draft.offensiveState = "open";
  draft.usedSequenceActionIds = [];
  if (nextAggressor !== null) draft.aggressorPlayerId = nextAggressor;
  emit(draft, {
    type: "offensive-state-changed",
    offensiveState: "open",
    aggressorPlayerId: draft.aggressorPlayerId,
  });
}

/**
 * Aggressor stops the sequence. Not a Priority Pass. Ends the turn the same
 * way as `endTurn`: the opposing player becomes the active player.
 */
export function endOffensiveSequence(draft: Draft, playerId: PlayerId): GameError | null {
  if (draft.phase !== "actions") return "INVALID_PHASE";
  if (draft.pendingDecision !== null) return "PENDING_DECISION";
  if (draft.aggressorPlayerId !== playerId) return "NOT_ACTIVE_PLAYER";
  passTurnAfterSequence(draft, playerId);
  return null;
}

function armLightStarterPunish(
  draft: Draft,
  attackerId: PlayerId,
  role: SequenceRole,
  hitStrength: HitStrength | undefined,
  hitType: HitType | undefined,
): void {
  const availableOnTurn = draft.turn + 1;
  for (const creatureId of lightStarterPunishTargets(draft, attackerId, role, hitStrength, hitType)) {
    const amount = punishAmount(draft, creatureId);
    if (amount <= 0) continue;
    patchCreature(draft, creatureId, { delayedAttackBonus: { amount, availableOnTurn } });
  }
}

/** The attack conducted. A punish that was due this turn is spent, hit or not. */
function clearDuePunish(draft: Draft, sourceId: CreatureId | null): void {
  if (!punishIsDue(draft, sourceId, draft.turn)) return;
  if (sourceId === null) return;
  patchCreature(draft, sourceId, { delayedAttackBonus: null });
}

function passTurnAfterSequence(draft: Draft, actorId: PlayerId): void {
  handoffSequenceTurn(draft, actorId);
}

/**
 * Spec `035`. A queued extra actions phase replaces this sequence handoff
 * once. `END_TURN` does not call this. A finisher that already spent the
 * count leaves `endSequenceAfterChain` clear, so the chain drain does not
 * grant a second phase.
 */
export function handoffSequenceTurn(draft: Draft, actorId: PlayerId): void {
  if (draft.status === "finished") return;
  draft.usedSequenceActionIds = [];
  draft.pendingOffenseSettle = null;
  if (draft.stolenSequence) {
    draft.stolenSequence = false;
    endTurn(draft, actorId);
    return;
  }
  if (draft.extraActionPhases > 0) {
    draft.extraActionPhases -= 1;
    beginOffensiveWindow(draft, actorId);
    return;
  }
  endTurn(draft, actorId);
}

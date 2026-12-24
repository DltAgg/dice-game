import { getCreatureDefinition } from "../../content/creatures.js";
import type { GameError } from "../../model/errors.js";
import type { PlayerId } from "../../model/ids.js";
import type { ChainLink } from "../../model/state.js";
import { createRng, type RNG } from "../../rng/rng.js";
import { opponentOf } from "../../rules/creatures.js";
import { attackIgnoreShieldAmount } from "../../rules/discounts.js";
import { emit, patchCreature, type Draft } from "../draft.js";
import { conductEx, linkIsExCard } from "../exCard.js";
import { drainResolution, pushEffect } from "../resolution.js";
import {
  attachEquipment,
  attachOverload,
  moveCard,
  placeRitual,
  refreshRitualOrientations,
} from "../zones.js";
import { relocateResolvedOneShot } from "./playCard.js";
import { finishRitualActivation } from "./ritual.js";
import { conductAssist } from "./assist.js";
import { conductTag } from "./tag.js";
import {
  conductCombatAction,
  flushPendingOffenseSettle,
  handoffSequenceTurn,
  noteOffenseSeize,
} from "../offensive.js";
import { restartSequenceAfterOpponentEnd } from "../sequenceRestart.js";
import { resolveOpenClash } from "../clash.js";
import { applyCardModify } from "../cardModify.js";

export function passPriority(draft: Draft, playerId: PlayerId, rng: RNG): GameError | null {
  const pending = draft.pendingDecision;
  if (pending === null || pending.type !== "reaction-priority") return "INVALID_PHASE";
  if (pending.priorityPlayerId !== playerId) return "NOT_PRIORITY_PLAYER";

  const consecutivePasses = pending.consecutivePasses + 1;
  if (consecutivePasses >= 2) {
    draft.pendingDecision = null;
    emit(draft, {
      type: "priority-passed",
      playerId,
      nextPriorityPlayerId: null,
    });
    return drainChain(draft, rng);
  }

  const nextPriorityPlayerId = opponentOf(draft, playerId);
  draft.pendingDecision = {
    type: "reaction-priority",
    priorityPlayerId: nextPriorityPlayerId,
    consecutivePasses,
  };
  emit(draft, {
    type: "priority-passed",
    playerId,
    nextPriorityPlayerId,
  });
  return null;
}

export function resumeAfterEffectPause(draft: Draft, rng: RNG = createRng(draft.rng)): GameError | null {
  drainResolution(draft);
  if (draft.pendingDecision !== null) return null;
  if (draft.pendingDecision !== null) return null;
  flushPendingOffenseSettle(draft);
  if (draft.pendingDecision !== null) return null;
  return drainChain(draft, rng);
}

/**
 * After both seats pass, resolve the remaining chain LILO without reopening
 * windows between links (ASSUMED in `008`).
 */
function drainChain(draft: Draft, rng: RNG): GameError | null {
  resolveOpenClash(draft);
  let endedBy: PlayerId | null = null;
  let stoppedSequenceActionId: string | undefined;
  while (draft.chainStack.length > 0) {
    if (draft.pendingDecision !== null) return null;

    const link = draft.chainStack.pop();
    if (link === undefined) break;
    // Combat-action finishers already pass the turn when they settle.
    if (!link.negated && link.endsSequence === true && link.kind !== "combat-action") {
      draft.endSequenceAfterChain = true;
      endedBy = link.controllerId;
    }
    if (link.kind === "combat-action" && link.negated && link.sequenceActionId !== undefined) {
      stoppedSequenceActionId = link.sequenceActionId;
    }
    const marked = draft.endSequenceAfterChain;
    conductLink(draft, link, rng);
    if (!marked && draft.endSequenceAfterChain) endedBy = link.controllerId;
    if (draft.pendingDecision !== null) return null;
  }

  clearChainRedirects(draft);
  flushPendingOffenseSettle(draft);
  if (draft.pendingDecision !== null) return null;
  if (!draft.endSequenceAfterChain) return null;
  draft.endSequenceAfterChain = false;
  // A finisher in this same chain already passed the turn, or already spent
  // a queued extra actions phase inside that settle.
  if (draft.status === "finished" || draft.phase !== "actions") return null;
  if (
    !draft.stolenSequence &&
    restartSequenceAfterOpponentEnd(draft, endedBy, stoppedSequenceActionId)
  ) {
    return null;
  }
  handoffSequenceTurn(draft, draft.activePlayerId);
  return null;
}

/** `[Redirect N]` lasts only for the Chain it was armed in. */
function clearChainRedirects(draft: Draft): void {
  for (const creature of Object.values(draft.creatures)) {
    if (creature.redirectDamageThisTurn === 0) continue;
    patchCreature(draft, creature.id, { redirectDamageThisTurn: 0 });
  }
}

function conductLink(draft: Draft, link: ChainLink, rng: RNG): void {
  const negated = link.negated;
  emit(draft, {
    type: "chain-link-resolved",
    linkId: link.id,
    kind: link.kind,
    negated,
  });

  if (link.kind === "combat-action") {
    if (link.tagReserveId !== undefined) {
      conductTag(draft, link);
      return;
    }
    if (link.assistReserveId !== undefined && link.sequenceRole === undefined) {
      conductAssist(draft, link);
      return;
    }
    conductCombatAction(draft, link);
    return;
  }

  if (negated) {
    if (link.kind === "ritual-activate") {
      // Activation costs were paid; exhaust / GY even when the body is negated.
      finishRitualActivation(draft, link);
    } else if (
      link.kind === "ritual-place" ||
      link.kind === "equip-attach" ||
      link.kind === "overload-attach" ||
      (link.kind === "tactic-effect" && link.modify?.subject === "moveset")
    ) {
      if (link.cardInstanceId !== null) {
        moveCard(draft, link.cardInstanceId, "graveyard");
      }
    }
    return;
  }

  noteOffenseSeize(draft, link);

  switch (link.kind) {
    case "tactic-effect": {
      if (linkIsExCard(draft, link)) conductEx(draft, link, rng);
      applyCardModify(draft, link);
      for (const effect of [...link.effects].reverse()) {
        pushEffect(
          draft,
          link.controllerId,
          effect,
          link.sourceCreatureId,
          link.declaredTargetCreatureId,
          null,
          null,
          null,
          0,
          link.cardInstanceId,
        );
      }
      drainResolution(draft);
      relocateResolvedOneShot(draft, link);
      return;
    }
    case "ritual-activate": {
      for (const effect of [...link.effects].reverse()) {
        pushEffect(
          draft,
          link.controllerId,
          effect,
          link.sourceCreatureId,
          link.declaredTargetCreatureId,
          null,
          null,
          null,
          0,
          link.cardInstanceId,
        );
      }
      drainResolution(draft);
      // Exhaust / GY after the body has opened any search (amount uses pre-GY size).
      finishRitualActivation(draft, link);
      return;
    }
    case "ritual-place": {
      if (link.cardInstanceId === null) return;
      moveCard(draft, link.cardInstanceId, "ritual");
      placeRitual(draft, link.cardInstanceId);
      refreshRitualOrientations(draft, link.controllerId);
      return;
    }
    case "equip-attach": {
      if (link.cardInstanceId === null || link.equipTargetCreatureId === null) return;
      moveCard(draft, link.cardInstanceId, "equipment");
      attachEquipment(draft, link.cardInstanceId, link.equipTargetCreatureId);
      return;
    }
    case "overload-attach": {
      if (link.cardInstanceId === null || link.overloadFaceCardId === null) return;
      moveCard(draft, link.cardInstanceId, "overload");
      attachOverload(draft, link.cardInstanceId, link.overloadFaceCardId);
      return;
    }
    case "attack": {
      if (link.attackEffect === null || link.attackerId === null || link.attackTargetId === null) {
        return;
      }
      const ignoreShield = attackIgnoreShieldAmount(draft, link.attackerId, link.controllerId);
      const followUps = link.attackFollowUpEffects;
      if (draft.bladeRainArmed[link.controllerId] === true) {
        const nextArmed = { ...draft.bladeRainArmed };
        delete nextArmed[link.controllerId];
        draft.bladeRainArmed = nextArmed;
        const amount = link.attackEffect.type === "damage" ? link.attackEffect.amount : 0;
        const attacker = draft.creatures[link.attackerId];
        const attackDef =
          attacker === undefined
            ? undefined
            : getCreatureDefinition(attacker.definitionId)?.attacks.find(
                (candidate) => candidate.id === link.attackId,
              );
        draft.pendingDecision = {
          type: "split-damage",
          controllerId: link.controllerId,
          amount,
          maxTargets: 6,
          attackerId: link.attackerId,
          range: attackDef?.range ?? false,
          sourceCreatureId: link.attackerId,
          ignoreShield,
          fromAttack: true,
          thenEffects: followUps,
        };
        return;
      }
      for (const follow of [...followUps].reverse()) {
        pushEffect(draft, link.controllerId, follow, link.attackerId, link.attackTargetId);
      }
      pushEffect(
        draft,
        link.controllerId,
        link.attackEffect,
        link.attackerId,
        link.attackTargetId,
        null,
        null,
        null,
        ignoreShield,
        null,
        true,
      );
      drainResolution(draft);
      return;
    }
  }
}

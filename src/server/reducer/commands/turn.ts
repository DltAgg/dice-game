import { turnStartDrawCount } from "../../model/config.js";
import type { GameError } from "../../model/errors.js";
import type { PlayerId, SymbolInstanceId } from "../../model/ids.js";
import { TURN_PHASE_ORDER, type TurnPhase } from "../../model/state.js";
import { opponentOf } from "../../rules/creatures.js";
import { openingRollDone } from "../../rules/offensive.js";
import { emit, type Draft } from "../draft.js";
import { setComboCount } from "../meter.js";
import { beginOffensiveWindow } from "../offensive.js";
import { clearRollBankQueue } from "../rollBank.js";
import {
  checkVictory,
  clearResourceLocks,
  clearToxinReceiveCapsForOwner,
  drainResolution,
  tickForgeLocksForOwner,
  tickToxins,
} from "../resolution.js";
import { clearTurnTriggerState, fireOnTurnStart } from "../triggers.js";
import { drawCards } from "../zones.js";
import { resetExhaustedRituals } from "./ritual.js";

/* ------------------------------------------------------------- phase --- */

export function advancePhase(draft: Draft): GameError | null {
  const index = TURN_PHASE_ORDER.indexOf(draft.phase);
  const next = TURN_PHASE_ORDER[index + 1];
  // The final phase is left by ending the turn, not by advancing past it.
  if (next === undefined) return "INVALID_PHASE";
  if (draft.phase === "roll" && !openingRollDone(draft)) return "INVALID_PHASE";
  return enterPhase(draft, next);
}

export function enterPhase(draft: Draft, phase: TurnPhase): GameError | null {
  draft.phase = phase;
  emit(draft, { type: "phase-entered", phase });
  if (phase === "roll") {
    draft.rerollAvailable = false;
  }
  if (phase === "actions") {
    beginOffensiveWindow(draft, draft.activePlayerId);
    draft.rerollAvailable = false;
    draft.actEngaged = false;
    draft.usedSequenceActionIds = [];
  }
  return null;
}

/* ---------------------------------------------------------- end turn --- */

export function endTurn(draft: Draft, playerId: PlayerId): GameError | null {
  const nextPlayerId = opponentOf(draft, playerId);
  return finishTurn(draft, playerId, nextPlayerId);
}

function finishTurn(draft: Draft, playerId: PlayerId, nextPlayerId: PlayerId): GameError | null {
  detachDice(draft);
  expireTurnSymbols(draft);
  resetCombatCounters(draft);
  expireUnusedAttackPrevent(draft);
  draft.attackBonusThisTurn = {};
  draft.attackToxinThisTurn = {};
  draft.preventDrawArmed = {};
  draft.ignoreShieldThisTurn = {};
  draft.forgeDiscountThisTurn = {};
  draft.syntheticForgedThisTurn = {};
  draft.playCostDiscountThisTurn = {};
  draft.requirementWildcardsThisTurn = {};
  draft.bladeRainArmed = {};
  draft.facesAppearedThisRoll = [];
  draft.resolveNextFaceEffectTwice = {};
  clearRollBankQueue(draft);
  clearResourceLocks(draft);
  tickForgeLocksForOwner(draft, playerId);
  // Toxin detonates at end of the creature owner's turn (before the switch).
  tickToxins(draft, playerId);
  clearTurnTriggerState(draft);
  expireDelayedAttackBonuses(draft);
  if (draft.config.comboResetsOnEndTurn) {
    setComboCount(draft, playerId, 0);
  }

  emit(draft, { type: "turn-ended", playerId });

  draft.turn += 1;
  draft.activePlayerId = nextPlayerId;
  emit(draft, { type: "turn-started", turn: draft.turn, playerId: nextPlayerId });

  clearToxinReceiveCapsForOwner(draft, nextPlayerId);
  // Standing burn pulses at turn start (auto-target only — no choose pending).
  fireOnTurnStart(draft, nextPlayerId);
  drainResolution(draft);
  // Exhausted once-per-turn rituals come off diagonal; Active-when is a
  // one-time unlock so they return to ready.
  resetExhaustedRituals(draft, nextPlayerId);

  // Same draw as turn 1. Setup deals the opening hand, then this draw.
  // A card played on the opponent's turn has already left the hand. Up-to
  // then sees a full hand and draws nothing, so that card is not replaced.
  const nextHand = draft.players[nextPlayerId]?.hand.length ?? 0;
  const normal = turnStartDrawCount(draft.config, nextHand);
  const playedOffTurn = cardsPlayedOnPreviousTurn(draft, nextPlayerId);
  drawCards(draft, nextPlayerId, Math.max(normal, playedOffTurn));

  checkVictory(draft);
  const nextDice = draft.players[nextPlayerId]?.dieIds.length ?? 0;
  return enterPhase(draft, nextDice === 0 ? "actions" : "roll");
}

/**
 * Cards this player played after the previous turn started and before the
 * turn that just started. That window is the opponent's turn. `finishTurn`
 * has already logged the new `turn-started`.
 */
function cardsPlayedOnPreviousTurn(draft: Draft, playerId: PlayerId): number {
  let passedStart = false;
  let count = 0;
  for (let i = draft.log.length - 1; i >= 0; i -= 1) {
    const event = draft.log[i]?.event;
    if (event === undefined) continue;
    if (event.type === "turn-started") {
      if (!passedStart) {
        passedStart = true;
        continue;
      }
      break;
    }
    if (!passedStart) continue;
    if (event.type === "card-played" && event.playerId === playerId) count += 1;
  }
  return count;
}

function detachDice(draft: Draft): void {
  for (const die of Object.values(draft.dice)) {
    if (die.attachedToCreatureId !== null) {
      draft.dice[die.id] = { ...die, attachedToCreatureId: null };
    }
  }
}

/**
 * Symbols are temporary (bible §15) and, with storing dropped, nothing exempts
 * them. What a player wanted to keep as attributes is already in their pile;
 * Shield sits on a creature. Unbanked turn-pool symbols expire here.
 */
function expireTurnSymbols(draft: Draft): void {
  const expired: SymbolInstanceId[] = [];
  for (const symbol of Object.values(draft.symbols)) {
    expired.push(symbol.id);
    delete draft.symbols[symbol.id];
  }
  if (expired.length > 0) emit(draft, { type: "symbols-expired", symbolIds: expired });
}

/** A punish that was available this turn and was not spent expires with the turn. */
function expireDelayedAttackBonuses(draft: Draft): void {
  for (const creature of Object.values(draft.creatures)) {
    const bonus = creature.delayedAttackBonus;
    if (bonus === null || bonus.availableOnTurn > draft.turn) continue;
    draft.creatures[creature.id] = { ...creature, delayedAttackBonus: null };
  }
}

function resetCombatCounters(draft: Draft): void {
  for (const creature of Object.values(draft.creatures)) {
    if (creature.attacksUsedThisCombat !== 0 || creature.extraAttacksThisTurn !== 0) {
      draft.creatures[creature.id] = {
        ...creature,
        attacksUsedThisCombat: 0,
        extraAttacksThisTurn: 0,
      };
    }
  }
}

/**
 * Spec `009`: unused `[Prevent]` expires at end of turn when config says so.
 * Silent like `extraAttacksThisTurn` EOT clears — no per-creature log spam.
 */
function expireUnusedAttackPrevent(draft: Draft): void {
  if (draft.config.preventExpiry !== "end-of-turn") return;
  for (const creature of Object.values(draft.creatures)) {
    if (creature.attackPreventCount <= 0) continue;
    draft.creatures[creature.id] = {
      ...creature,
      attackPreventCount: 0,
    };
  }
}

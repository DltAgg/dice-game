import { getCard } from "../content/cards.js";
import { getCreatureDefinition } from "../content/creatures.js";
import type { ClashAnswer } from "../model/clash.js";
import type { CombatRole } from "../model/combatRole.js";
import type { GameError } from "../model/errors.js";
import type { CardInstanceId, PlayerId } from "../model/ids.js";
import type { ChainLink } from "../model/state.js";
import { instancePrintsGrab, profileForInstance, strikeFromStrength } from "../rules/cardCombat.js";
import {
  cardClashCost,
  cardClashRole,
  cardSequenceRole,
  clashCommitError,
  clashCompleteTechniqueError,
  waitingCombatLink,
} from "../rules/clash.js";
import { findTechnique } from "../rules/faceActions.js";
import { openReactionWindow } from "./chain.js";
import {
  applyLocalDamageBonus,
  assignCardTechniqueInputs,
  residualSecondaryEffects,
  techniqueDamageBonus,
} from "./commands/useTechnique.js";
import type { Draft } from "./draft.js";
import { spendMeter } from "./meter.js";
import { beginOffensiveWindow } from "./offensive.js";
import { endTurnWithoutDraw } from "./commands/turn.js";
import { moveCard } from "./zones.js";

function recordAnswer(draft: Draft, answer: ClashAnswer): void {
  const waiting = waitingCombatLink(draft);
  if (waiting === undefined) return;
  const previous = draft.clash;
  draft.clash = {
    linkId: waiting.id,
    attackerId: waiting.controllerId,
    answers: [...(previous?.answers ?? []), answer],
  };
}

function afterAnswer(draft: Draft, playerId: PlayerId): void {
  openReactionWindow(draft, playerId, "opponent");
}

export function clashCommit(
  draft: Draft,
  playerId: PlayerId,
  cardInstanceId: CardInstanceId,
): GameError | null {
  const legal = clashCommitError(draft, playerId, cardInstanceId);
  if (legal !== null) return legal;
  const card = draft.cards[cardInstanceId];
  if (card === undefined) return "UNKNOWN_ENTITY";
  const definition = getCard(card.cardId);
  if (definition === undefined) return "UNKNOWN_ENTITY";
  const cost = cardClashCost(draft, cardInstanceId);
  if (cost === undefined) return "CARD_HAS_NO_EFFECT";
  const role = cardClashRole(draft, cardInstanceId);
  if (role === undefined) return "INVALID_TARGET";
  const sequenceRole = cardSequenceRole(draft, cardInstanceId);
  const spent = spendMeter(draft, playerId, cost);
  if (spent !== null) return spent;
  moveCard(draft, cardInstanceId, "graveyard");
  recordAnswer(draft, {
    playerId,
    cardInstanceId,
    techniqueId: null,
    combatRole: role,
    sequenceRole: sequenceRole ?? null,
    endsSequence: definition.endsSequence === true,
  });
  afterAnswer(draft, playerId);
  return null;
}

export function clashCompleteTechnique(
  draft: Draft,
  playerId: PlayerId,
  techniqueId: string,
  secondaryCardInstanceId: CardInstanceId,
): GameError | null {
  const legal = clashCompleteTechniqueError(draft, playerId, techniqueId, secondaryCardInstanceId);
  if (legal !== null) return legal;
  const waiting = waitingCombatLink(draft);
  if (waiting === undefined) return "INVALID_TARGET";
  const firstId = waiting.cardInstanceId;
  if (firstId === null) return "CARD_NOT_AVAILABLE";
  const player = draft.players[playerId];
  if (player === undefined) return "UNKNOWN_ENTITY";
  const creature = draft.creatures[player.activeCreatureId];
  if (creature === undefined) return "UNKNOWN_ENTITY";
  const definition = getCreatureDefinition(creature.definitionId);
  const technique = findTechnique(
    [...(definition?.techniques ?? []), ...(creature.addedTechniques ?? [])],
    techniqueId,
  );
  if (technique === undefined) return "CARD_NOT_AVAILABLE";
  const cost = technique.clashCost;
  if (cost === undefined) return "CARD_HAS_NO_EFFECT";
  const role = technique.sequenceRole;
  if (role === undefined) return "INVALID_TARGET";
  const sequenceActionId = `technique:${technique.id}`;
  const assignment = assignCardTechniqueInputs(
    draft,
    technique,
    firstId,
    secondaryCardInstanceId,
    definition?.colors,
  );
  if (assignment === null) return "ATTACK_NOT_FUELLED";
  const spent = spendMeter(draft, playerId, cost);
  if (spent !== null) return spent;
  moveCard(draft, secondaryCardInstanceId, "graveyard");
  rewriteWaitingAsTechnique(draft, waiting, technique, assignment, sequenceActionId, cost);
  draft.usedSequenceActionIds = [...draft.usedSequenceActionIds, sequenceActionId];
  const combatRole: CombatRole = technique.combatRole ?? "attack";
  recordAnswer(draft, {
    playerId,
    cardInstanceId: firstId,
    techniqueId: technique.id,
    combatRole,
    sequenceRole: role,
    endsSequence: role === "finisher" || technique.endsSequence === true,
  });
  afterAnswer(draft, playerId);
  return null;
}

function rewriteWaitingAsTechnique(
  draft: Draft,
  waiting: ChainLink,
  technique: {
    readonly effects: ChainLink["effects"];
    readonly sequenceRole?: ChainLink["sequenceRole"];
    readonly meterCost?: number;
    readonly meterGain?: number;
    readonly hitStrength?: ChainLink["hitStrength"];
    readonly hitType?: ChainLink["hitType"];
    readonly endsSequence?: boolean;
    readonly passesInitiative?: boolean;
    readonly combatRole?: CombatRole;
    readonly id: string;
  },
  assignment: { primary: { id: ChainLink["faceCardId"]; secondaryEffects?: ChainLink["effects"] }; secondary: { secondaryEffects?: ChainLink["effects"] } },
  sequenceActionId: string,
  cost: number,
): void {
  const index = draft.chainStack.findIndex((link) => link.id === waiting.id);
  if (index < 0) return;
  const secondaryEffects = assignment.secondary.secondaryEffects ?? [];
  const effects = [
    ...applyLocalDamageBonus(technique.effects, techniqueDamageBonus(secondaryEffects)),
    ...residualSecondaryEffects(secondaryEffects),
  ];
  const role = technique.sequenceRole ?? waiting.sequenceRole;
  draft.chainStack[index] = {
    ...waiting,
    effects,
    ...(role !== undefined ? { sequenceRole: role } : {}),
    meterCost: technique.meterCost ?? 0,
    meterGain: technique.meterGain ?? 0,
    ...(technique.hitStrength !== undefined ? { hitStrength: technique.hitStrength } : {}),
    ...(technique.hitType !== undefined ? { hitType: technique.hitType } : {}),
    sequenceActionId,
    ...(assignment.primary.id !== undefined ? { faceCardId: assignment.primary.id } : {}),
    endsSequence: role === "finisher" || technique.endsSequence === true,
    passesInitiative: technique.passesInitiative === true,
    combatRole: technique.combatRole ?? "attack",
    grabHit: false,
    clashCostPaid: cost,
  };
}

/** Resolve an open clash before the waiting hit conducts. */
export function resolveOpenClash(draft: Draft): void {
  const clash = draft.clash;
  if (clash === null) return;
  draft.clash = null;
  const waiting = draft.chainStack.find((link) => link.id === clash.linkId);
  if (waiting === undefined || waiting.negated) return;
  const defenderAnswer = clash.answers.find((answer) => answer.playerId !== clash.attackerId);
  if (defenderAnswer === undefined) return;
  const attackerAnswer = clash.answers.find((answer) => answer.playerId === clash.attackerId);
  const attackerRole = attackerAnswer?.combatRole ?? waiting.combatRole ?? "attack";
  const attackerWins = sideBeats(attackerRole, defenderAnswer.combatRole, attackerAnswer?.sequenceRole ?? waiting.sequenceRole);
  if (attackerWins) {
    if (attackerAnswer?.techniqueId !== undefined && attackerAnswer.techniqueId !== null) return;
    return;
  }
  applyDefenderWin(draft, waiting, defenderAnswer);
}

function sideBeats(
  attackerRole: CombatRole,
  defenderRole: CombatRole,
  attackerSequence: ChainLink["sequenceRole"],
): boolean {
  if (attackerRole === "throw" && defenderRole === "defense") return true;
  if (attackerRole === "attack" && defenderRole === "throw") return attackerSequence === "starter";
  if (attackerRole === "defense" && defenderRole === "attack") return true;
  return false;
}

function applyDefenderWin(draft: Draft, waiting: ChainLink, answer: ClashAnswer): void {
  const steal =
    (waiting.combatRole ?? "attack") === "throw" &&
    answer.combatRole === "attack" &&
    answer.sequenceRole === "starter";
  if (steal) {
    stealSequence(draft, waiting, answer);
    return;
  }
  waiting.negated = true;
  if (answer.endsSequence) draft.endSequenceAfterChain = true;
}

function stealSequence(draft: Draft, waiting: ChainLink, answer: ClashAnswer): void {
  const thief = answer.playerId;
  const stolenFrom = waiting.controllerId;
  if (answer.cardInstanceId === null) {
    waiting.negated = true;
    return;
  }
  const profile = profileForInstance(draft, answer.cardInstanceId);
  const card = draft.cards[answer.cardInstanceId];
  const definition = card === undefined ? undefined : getCard(card.cardId);
  endTurnWithoutDraw(draft, stolenFrom);
  draft.stolenSequence = true;
  beginOffensiveWindow(draft, thief);
  const index = draft.chainStack.findIndex((link) => link.id === waiting.id);
  if (index < 0 || profile === undefined) {
    waiting.negated = true;
    return;
  }
  const sourceId = draft.players[thief]?.activeCreatureId ?? waiting.sourceCreatureId;
  const targetId = draft.players[stolenFrom]?.activeCreatureId ?? waiting.declaredTargetCreatureId;
  draft.chainStack[index] = {
    ...waiting,
    controllerId: thief,
    cardInstanceId: answer.cardInstanceId,
    sourceCreatureId: sourceId,
    declaredTargetCreatureId: targetId,
    effects: [
      {
        type: "damage",
        amount: strikeFromStrength(profile.hitStrength),
        target: { kind: "declared-target" },
      },
    ],
    sequenceRole: "starter",
    meterCost: profile.face.meterCost ?? 0,
    meterGain: profile.face.meterGain ?? 0,
    hitStrength: profile.hitStrength,
    hitType: profile.hitType,
    sequenceActionId: `face:${profile.faceCardId}`,
    faceCardId: profile.faceCardId,
    endsSequence: false,
    combatRole: definition?.combatRole ?? "attack",
    grabHit: instancePrintsGrab(draft, answer.cardInstanceId),
    negated: false,
  };
}

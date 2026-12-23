import { getCard } from "../content/cards.js";
import { getCreatureDefinition } from "../content/creatures.js";
import { getFaceCard } from "../content/faces.js";
import type { CombatRole } from "../model/combatRole.js";
import type { GameError } from "../model/errors.js";
import type { CardInstanceId, PlayerId } from "../model/ids.js";
import type { SequenceRole } from "../model/offensive.js";
import type { ChainLink, GameState } from "../model/state.js";
import { profileForInstance } from "./cardCombat.js";
import { opponentOf } from "./creatures.js";
import type { FighterTechniqueDefinition } from "../model/fighterTechniques.js";
import { findTechnique, secondaryMatches } from "./faceActions.js";
import { fighterAttackBanned, isActiveFighter } from "./fighters.js";
import { canSpendMeter } from "./meter.js";
import { sequenceActionUsed, sequenceRoleFits } from "./offensive.js";

export interface LegalClashTechniqueCompletion {
  readonly techniqueId: string;
  readonly secondaryCardInstanceId: CardInstanceId;
}

/** Punch and kick hits are Attack unless the card prints Throw. */
export function hitCombatRole(printed: CombatRole | undefined): CombatRole {
  return printed === "throw" ? "throw" : "attack";
}

export function waitingCombatLink(state: Pick<GameState, "chainStack">): ChainLink | undefined {
  for (let i = state.chainStack.length - 1; i >= 0; i -= 1) {
    const link = state.chainStack[i];
    if (link === undefined || link.kind !== "combat-action" || link.negated) continue;
    if (link.sequenceRole === undefined) continue;
    return link;
  }
  return undefined;
}

export function isPlainGrabHit(link: ChainLink): boolean {
  if (link.sequenceActionId?.startsWith("technique:") === true) return false;
  if (link.faceCardId === undefined) return false;
  return getFaceCard(link.faceCardId)?.faceType === "grab";
}

/**
 * Defense answers Attack and answers a plain grab hit.
 * A starter Attack answers Throw. Throw answers Defense.
 */
export function clashAnswerFits(
  waiting: ChainLink,
  answerRole: CombatRole,
  answerSequenceRole: SequenceRole | undefined,
): boolean {
  const waitingRole = waiting.combatRole ?? "attack";
  if (waitingRole === "throw") {
    return answerRole === "attack" && answerSequenceRole === "starter";
  }
  if (waitingRole === "defense") return answerRole === "throw";
  if (waitingRole === "attack" || isPlainGrabHit(waiting)) return answerRole === "defense";
  return false;
}

export function cardClashRole(
  state: Pick<GameState, "cards">,
  cardInstanceId: CardInstanceId,
): CombatRole | undefined {
  const instance = state.cards[cardInstanceId];
  if (instance === undefined) return undefined;
  return getCard(instance.cardId)?.combatRole;
}

export function cardClashCost(
  state: Pick<GameState, "cards">,
  cardInstanceId: CardInstanceId,
): number | undefined {
  const instance = state.cards[cardInstanceId];
  if (instance === undefined) return undefined;
  return getCard(instance.cardId)?.clashCost;
}

export function cardSequenceRole(
  state: Pick<GameState, "cards">,
  cardInstanceId: CardInstanceId,
): SequenceRole | undefined {
  return profileForInstance(state, cardInstanceId)?.sequenceRole;
}

function answerCount(state: GameState, playerId: PlayerId): number {
  return state.clash?.answers.filter((answer) => answer.playerId === playerId).length ?? 0;
}

/** Same window gate `CLASH_COMMIT` and `CLASH_COMPLETE_TECHNIQUE` use. */
export function clashWindowError(state: GameState, playerId: PlayerId): GameError | null {
  if (state.status === "finished") return "GAME_FINISHED";
  const pending = state.pendingDecision;
  if (pending === null || pending.type !== "reaction-priority") return "INVALID_PHASE";
  if (pending.priorityPlayerId !== playerId) return "NOT_PRIORITY_PLAYER";
  const waiting = waitingCombatLink(state);
  if (waiting === undefined) return "INVALID_TARGET";
  if (answerCount(state, playerId) >= 1) return "ALREADY_USED";
  const attackerId = waiting.controllerId;
  if (playerId === attackerId) {
    if (state.clash === null || answerCount(state, opponentOf(state, attackerId)) < 1) {
      return "INVALID_TARGET";
    }
  } else if (playerId !== opponentOf(state, attackerId)) {
    return "INVALID_TARGET";
  }
  return null;
}

export function currentClashTarget(
  state: GameState,
  waiting: ChainLink,
  playerId: PlayerId,
): ChainLink {
  if (state.clash === null) return waiting;
  const defender = state.clash.answers.find((answer) => answer.playerId !== waiting.controllerId);
  if (defender === undefined || playerId !== waiting.controllerId) return waiting;
  const sequenceRole = defender.sequenceRole ?? waiting.sequenceRole;
  return {
    ...waiting,
    combatRole: defender.combatRole,
    ...(sequenceRole !== undefined ? { sequenceRole } : {}),
    grabHit: false,
  };
}

/** Same legality `CLASH_COMMIT` uses, before Meter is spent. */
export function clashCommitError(
  state: GameState,
  playerId: PlayerId,
  cardInstanceId: CardInstanceId,
): GameError | null {
  const windowError = clashWindowError(state, playerId);
  if (windowError !== null) return windowError;
  const waiting = waitingCombatLink(state);
  if (waiting === undefined) return "INVALID_TARGET";
  const player = state.players[playerId];
  if (player === undefined) return "UNKNOWN_ENTITY";
  const card = state.cards[cardInstanceId];
  if (card === undefined) return "UNKNOWN_ENTITY";
  if (card.ownerId !== playerId || card.zone !== "hand") return "CARD_NOT_AVAILABLE";
  const definition = getCard(card.cardId);
  if (definition === undefined) return "UNKNOWN_ENTITY";
  const cost = cardClashCost(state, cardInstanceId);
  if (cost === undefined) return "CARD_HAS_NO_EFFECT";
  const role = cardClashRole(state, cardInstanceId);
  if (role === undefined) return "INVALID_TARGET";
  const sequenceRole = cardSequenceRole(state, cardInstanceId);
  const against = currentClashTarget(state, waiting, playerId);
  if (!clashAnswerFits(against, role, sequenceRole)) return "INVALID_TARGET";
  if (!canSpendMeter(state, playerId, cost)) return "INSUFFICIENT_METER";
  return null;
}

function techniqueInputsMatch(
  state: Pick<GameState, "cards">,
  technique: Pick<FighterTechniqueDefinition, "primaryFaceId" | "secondary">,
  firstId: CardInstanceId,
  secondId: CardInstanceId,
): boolean {
  if (firstId === secondId) return false;
  const first = profileForInstance(state, firstId);
  const second = profileForInstance(state, secondId);
  if (first === undefined || second === undefined) return false;
  if (first.face.id === technique.primaryFaceId && secondaryMatches(second.face, technique.secondary)) {
    return true;
  }
  return second.face.id === technique.primaryFaceId && secondaryMatches(first.face, technique.secondary);
}

/** Same legality `CLASH_COMPLETE_TECHNIQUE` uses, before Meter is spent. */
export function clashCompleteTechniqueError(
  state: GameState,
  playerId: PlayerId,
  techniqueId: string,
  secondaryCardInstanceId: CardInstanceId,
): GameError | null {
  const windowError = clashWindowError(state, playerId);
  if (windowError !== null) return windowError;
  const waiting = waitingCombatLink(state);
  if (waiting === undefined) return "INVALID_TARGET";
  if (waiting.controllerId !== playerId) return "INVALID_TARGET";
  const firstId = waiting.cardInstanceId;
  if (firstId === null) return "CARD_NOT_AVAILABLE";
  if (firstId === secondaryCardInstanceId) return "ATTACK_NOT_FUELLED";
  const player = state.players[playerId];
  if (player === undefined) return "UNKNOWN_ENTITY";
  const creatureId = player.activeCreatureId;
  if (!isActiveFighter(player, creatureId)) return "INVALID_TARGET";
  const creature = state.creatures[creatureId];
  if (creature === undefined) return "UNKNOWN_ENTITY";
  if (creature.defeated) return "CREATURE_DEFEATED";
  if (fighterAttackBanned(creature, state.turn)) return "ATTACK_BANNED";
  const second = state.cards[secondaryCardInstanceId];
  if (second === undefined) return "UNKNOWN_ENTITY";
  if (second.ownerId !== playerId || second.zone !== "hand") return "CARD_NOT_AVAILABLE";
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
  if (!sequenceRoleFits(state.offensiveState, role)) return "INVALID_TARGET";
  const sequenceActionId = `technique:${technique.id}`;
  if (sequenceActionUsed(state, sequenceActionId)) return "ALREADY_USED";
  if (!techniqueInputsMatch(state, technique, firstId, secondaryCardInstanceId)) {
    return "ATTACK_NOT_FUELLED";
  }
  if (!canSpendMeter(state, playerId, cost)) return "INSUFFICIENT_METER";
  return null;
}

/** Hand cards `CLASH_COMMIT` would accept right now. */
export function legalClashCommits(
  state: GameState,
  playerId: PlayerId,
): readonly CardInstanceId[] {
  const player = state.players[playerId];
  if (player === undefined) return [];
  return player.hand.filter((cardInstanceId) => clashCommitError(state, playerId, cardInstanceId) === null);
}

/** Technique completions `CLASH_COMPLETE_TECHNIQUE` would accept right now. */
export function legalClashTechniqueCompletions(
  state: GameState,
  playerId: PlayerId,
): readonly LegalClashTechniqueCompletion[] {
  const player = state.players[playerId];
  if (player === undefined) return [];
  const creature = state.creatures[player.activeCreatureId];
  if (creature === undefined) return [];
  const definition = getCreatureDefinition(creature.definitionId);
  const techniques = [...(definition?.techniques ?? []), ...(creature.addedTechniques ?? [])];
  const out: LegalClashTechniqueCompletion[] = [];
  for (const technique of techniques) {
    for (const secondaryCardInstanceId of player.hand) {
      if (clashCompleteTechniqueError(state, playerId, technique.id, secondaryCardInstanceId) === null) {
        out.push({ techniqueId: technique.id, secondaryCardInstanceId });
      }
    }
  }
  return out;
}

/** True when this seat has a clash commit or Technique completion to offer. */
export function hasLegalClashAnswer(state: GameState, playerId: PlayerId): boolean {
  return (
    legalClashCommits(state, playerId).length > 0 ||
    legalClashTechniqueCompletions(state, playerId).length > 0
  );
}

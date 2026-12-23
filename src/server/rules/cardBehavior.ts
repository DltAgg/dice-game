import { getCard } from "../content/cards.js";
import { getCreatureDefinition } from "../content/creatures.js";
import { ALL_FACE_CARDS, getFaceCard } from "../content/faces.js";

const ALL_FACE_IDS = ALL_FACE_CARDS.map((face) => face.id);
import type { CardDefinition } from "../model/cards.js";
import type { GameError } from "../model/errors.js";
import type { CardInstanceId, CreatureId, DieId, FaceCardId, PlayerId } from "../model/ids.js";
import type { GameState } from "../model/state.js";
import { dieForCreature, isLivingReserve } from "./fighters.js";

export interface CardPlayIntent {
  readonly mode: "normal" | "exceptional";
  readonly dieId: DieId | null;
  readonly slotIndex: number | null;
  readonly faceCardId: FaceCardId | null;
  readonly techniqueId: string | null;
  readonly targetCreatureId: CreatureId | null;
  readonly rewriteCardInstanceId: CardInstanceId | null;
}

function outsideChainMeter(definition: CardDefinition): boolean {
  return definition.exceptionalMeterCost !== undefined && definition.exceptionalMeterCost > 0;
}

function priorityWindow(state: GameState, playerId: PlayerId): boolean {
  const pending = state.pendingDecision;
  return pending?.type === "reaction-priority" && pending.priorityPlayerId === playerId;
}

function onYourAct(state: GameState, playerId: PlayerId): boolean {
  return (
    state.phase === "actions" &&
    state.pendingDecision === null &&
    state.activePlayerId === playerId
  );
}

/**
 * Legality for a Response, or a Modify that names a subject. Other Modifies
 * keep the actions-phase play path. A Response needs the reaction window.
 * A Modify that prints an outside-chain Meter cost needs that window or
 * exceptional mode. A Modify that prints no such cost is legal on your turn
 * in the actions phase when its subject can be chosen.
 */
export function behaviorPlayError(
  state: GameState,
  playerId: PlayerId,
  definition: CardDefinition,
  intent: CardPlayIntent,
): GameError | null {
  const combatBehavior =
    definition.type === "response" || definition.modifySubject !== undefined;
  if (!combatBehavior) return null;

  const inWindow = priorityWindow(state, playerId);

  if (intent.mode === "exceptional") {
    if (!outsideChainMeter(definition)) return "INVALID_TARGET";
  } else if (!inWindow) {
    const freeOnYourTurn =
      definition.type === "modify" &&
      definition.modifySubject !== undefined &&
      definition.modifySubject !== "tag" &&
      !outsideChainMeter(definition) &&
      onYourAct(state, playerId);
    if (!freeOnYourTurn) return "INVALID_PHASE";
  }

  if (definition.type === "response") {
    const opponentObject = state.chainStack.some(
      (link) => link.controllerId !== playerId && !link.negated,
    );
    if (!opponentObject) return "INVALID_CHAIN_TARGET";
    return null;
  }

  return modifyContextError(state, playerId, definition, intent);
}

function dieMatchesFighter(
  state: GameState,
  definition: CardDefinition,
  dieId: DieId,
): boolean {
  if (definition.fighterRestriction === undefined) return true;
  const die = state.dice[dieId];
  if (die === undefined) return false;
  const bound = die.boundCreatureId === null ? undefined : state.creatures[die.boundCreatureId];
  if (bound !== undefined) return bound.definitionId === definition.fighterRestriction;
  const owner = state.players[die.ownerId];
  if (owner === undefined) return false;
  const index = owner.dieIds.indexOf(dieId);
  const creatureId = index < 0 ? undefined : owner.creatureIds[index];
  const creature = creatureId === undefined ? undefined : state.creatures[creatureId];
  return creature?.definitionId === definition.fighterRestriction;
}

function modifyContextError(
  state: GameState,
  playerId: PlayerId,
  definition: CardDefinition,
  intent: CardPlayIntent,
): GameError | null {
  const subject = definition.modifySubject;
  if (subject === undefined) return "CARD_HAS_NO_EFFECT";

  if (subject === "tag") {
    if (intent.mode !== "exceptional") return "INVALID_PHASE";
    const player = state.players[playerId];
    if (player === undefined) return "UNKNOWN_ENTITY";
    if (intent.targetCreatureId === null) return "INVALID_TARGET";
    if (!isLivingReserve(state, player, intent.targetCreatureId)) return "INVALID_TARGET";
    return null;
  }

  if (subject === "roll" || subject === "die") {
    if (intent.rewriteCardInstanceId !== null) {
      const target = state.cards[intent.rewriteCardInstanceId];
      if (target === undefined) return "UNKNOWN_ENTITY";
      if (target.ownerId !== playerId || target.zone !== "hand") return "CARD_NOT_AVAILABLE";
      if (intent.faceCardId === null || getFaceCard(intent.faceCardId) === undefined) {
        return "UNKNOWN_ENTITY";
      }
      return null;
    }
    if (intent.dieId === null || intent.slotIndex === null) return "INVALID_TARGET";
    const die = state.dice[intent.dieId];
    if (die === undefined) return "UNKNOWN_ENTITY";
    if (intent.slotIndex < 0 || intent.slotIndex >= die.slots.length) return "INVALID_TARGET";
    if (subject === "roll" && die.rolledSlotIndex === null) return "INVALID_TARGET";
    if (die.ownerId !== playerId) return "INVALID_TARGET";
    if (subject === "die") {
      if (intent.faceCardId === null || getFaceCard(intent.faceCardId) === undefined) {
        return "UNKNOWN_ENTITY";
      }
    }
    if (!dieMatchesFighter(state, definition, intent.dieId)) return "INVALID_TARGET";
    return null;
  }

  if (subject === "moveset") {
    if (definition.addedTechnique === undefined) return "CARD_HAS_NO_EFFECT";
    if (intent.targetCreatureId === null) return "INVALID_TARGET";
    const owner = state.players[playerId];
    const creature = state.creatures[intent.targetCreatureId];
    if (
      owner === undefined ||
      creature === undefined ||
      creature.defeated ||
      !owner.creatureIds.includes(intent.targetCreatureId)
    ) {
      return "INVALID_TARGET";
    }
    if (
      definition.fighterRestriction !== undefined &&
      creature.definitionId !== definition.fighterRestriction
    ) {
      return "INVALID_TARGET";
    }
    const replaceFaceId = definition.replaceFaceId;
    if (replaceFaceId !== undefined) {
      if (intent.rewriteCardInstanceId !== null) {
        const rewritten = state.cards[intent.rewriteCardInstanceId];
        if (rewritten === undefined) return "UNKNOWN_ENTITY";
        if (rewritten.ownerId !== playerId || rewritten.zone !== "hand") return "CARD_NOT_AVAILABLE";
        return null;
      }
      if (intent.dieId === null || intent.slotIndex === null) return "INVALID_TARGET";
      if (intent.faceCardId !== replaceFaceId) return "INVALID_TARGET";
      const die = dieForCreature(state, intent.targetCreatureId);
      if (die === undefined || die.id !== intent.dieId) return "INVALID_TARGET";
      if (intent.slotIndex < 0 || intent.slotIndex >= die.slots.length) return "INVALID_TARGET";
    }
    return null;
  }

  const redirectable = state.chainStack.find(
    (link) =>
      (link.kind === "combat-action" || link.kind === "attack") &&
      (link.declaredTargetCreatureId !== null || link.attackTargetId !== null),
  );
  if (redirectable === undefined) return "INVALID_TARGET";
  if (redirectable.exReplaced === true) return "INVALID_TARGET";
  if (intent.targetCreatureId === null) return "INVALID_TARGET";
  const next = state.creatures[intent.targetCreatureId];
  if (next === undefined || next.defeated) return "INVALID_TARGET";
  return null;
}

export interface ModifyPlayChoice {
  readonly label: string;
  readonly mode: "normal" | "exceptional";
  readonly dieId: DieId | null;
  readonly slotIndex: number | null;
  readonly faceCardId: FaceCardId | null;
  readonly techniqueId: string | null;
  readonly targetCreatureId: CreatureId | null;
  readonly rewriteCardInstanceId: CardInstanceId | null;
}

function blankIntent(mode: "normal" | "exceptional"): CardPlayIntent {
  return {
    mode,
    dieId: null,
    slotIndex: null,
    faceCardId: null,
    techniqueId: null,
    targetCreatureId: null,
    rewriteCardInstanceId: null,
  };
}

function fighterName(state: GameState, playerId: PlayerId, creatureId: CreatureId): string {
  const creature = state.creatures[creatureId];
  if (creature === undefined) return "Fighter";
  const name = getCreatureDefinition(creature.definitionId)?.name ?? "Fighter";
  return creature.ownerId === playerId ? name : `opponent ${name}`;
}

function playMode(
  state: GameState,
  playerId: PlayerId,
  definition: CardDefinition,
): "normal" | "exceptional" | null {
  if (definition.modifySubject === "tag") return outsideChainMeter(definition) ? "exceptional" : null;
  if (priorityWindow(state, playerId)) return "normal";
  if (outsideChainMeter(definition)) return "exceptional";
  if (onYourAct(state, playerId)) return "normal";
  return null;
}

/**
 * Concrete plays the hand can offer for a Modify that names a subject.
 * Empty when the printed timing or the subject has nothing legal to choose.
 */
export function legalModifyPlays(
  state: GameState,
  playerId: PlayerId,
  definition: CardDefinition,
): readonly ModifyPlayChoice[] {
  if (definition.type !== "modify" || definition.modifySubject === undefined) return [];
  const mode = playMode(state, playerId, definition);
  if (mode === null) return [];
  const player = state.players[playerId];
  if (player === undefined) return [];
  const meterNeeded =
    (definition.meterCost ?? 0) +
    (mode === "exceptional" ? (definition.exceptionalMeterCost ?? 0) : 0);
  if (player.meter < meterNeeded) return [];

  const subject = definition.modifySubject;
  const choices: ModifyPlayChoice[] = [];
  const accept = (choice: ModifyPlayChoice): void => {
    const error = behaviorPlayError(state, playerId, definition, {
      mode: choice.mode,
      dieId: choice.dieId,
      slotIndex: choice.slotIndex,
      faceCardId: choice.faceCardId,
      techniqueId: choice.techniqueId,
      targetCreatureId: choice.targetCreatureId,
      rewriteCardInstanceId: choice.rewriteCardInstanceId,
    });
    if (error === null) choices.push(choice);
  };

  if (subject === "tag") {
    for (const creatureId of player.creatureIds) {
      if (!isLivingReserve(state, player, creatureId)) continue;
      accept({
        ...blankIntent(mode),
        label: fighterName(state, playerId, creatureId),
        targetCreatureId: creatureId,
      });
    }
    return choices;
  }

  if (subject === "roll" || subject === "die") {
    if (player.dieIds.length > 0) {
      for (const dieId of player.dieIds) {
        const die = state.dice[dieId];
        if (die === undefined) continue;
        const bound = die.boundCreatureId;
        const who = bound === null ? "Die" : fighterName(state, playerId, bound);
        if (subject === "roll") {
          if (die.rolledSlotIndex === null) continue;
          die.slots.forEach((slot, slotIndex) => {
            if (slotIndex === die.rolledSlotIndex) return;
            const face = getFaceCard(slot.faceCardId)?.name ?? "face";
            accept({
              ...blankIntent(mode),
              label: `${who} · ${face}`,
              dieId,
              slotIndex,
            });
          });
          continue;
        }
        const faces = new Set<FaceCardId>([
          ...die.slots.map((slot) => slot.faceCardId),
          ...player.facePool,
        ]);
        die.slots.forEach((slot, slotIndex) => {
          for (const faceCardId of faces) {
            if (faceCardId === slot.faceCardId) continue;
            const face = getFaceCard(faceCardId)?.name ?? "face";
            accept({
              ...blankIntent(mode),
              label: `${who} slot ${String(slotIndex + 1)} → ${face}`,
              dieId,
              slotIndex,
              faceCardId,
            });
          }
        });
      }
      return choices;
    }
    const faces = ALL_FACE_IDS;
    for (const cardInstanceId of player.hand) {
      const card = state.cards[cardInstanceId];
      if (card === undefined) continue;
      const current = card.combatFaceCardId ?? getCard(card.cardId)?.faceCardId;
      for (const faceCardId of faces) {
        if (faceCardId === current) continue;
        const face = getFaceCard(faceCardId)?.name ?? "face";
        const cardName = getCard(card.cardId)?.name ?? "card";
        accept({
          ...blankIntent(mode),
          label: `${cardName} → ${face}`,
          rewriteCardInstanceId: cardInstanceId,
          faceCardId,
        });
      }
    }
    return choices;
  }

  if (subject === "moveset") {
    const added = definition.addedTechnique;
    if (added === undefined) return choices;
    for (const creatureId of player.creatureIds) {
      const creature = state.creatures[creatureId];
      if (creature === undefined || creature.defeated) continue;
      if (
        definition.fighterRestriction !== undefined &&
        creature.definitionId !== definition.fighterRestriction
      ) {
        continue;
      }
      const who = fighterName(state, playerId, creatureId);
      const replaceFaceId = definition.replaceFaceId;
      if (replaceFaceId !== undefined) {
        const face = getFaceCard(replaceFaceId)?.name ?? "face";
        for (const cardInstanceId of player.hand) {
          if (cardInstanceId === undefined) continue;
          const card = state.cards[cardInstanceId];
          const cardName = card === undefined ? "card" : (getCard(card.cardId)?.name ?? "card");
          accept({
            ...blankIntent(mode),
            label: `${who} · ${cardName} → ${face}`,
            targetCreatureId: creatureId,
            rewriteCardInstanceId: cardInstanceId,
            faceCardId: replaceFaceId,
          });
        }
        continue;
      }
      accept({
        ...blankIntent(mode),
        label: `${who} · ${added.name}`,
        targetCreatureId: creatureId,
      });
    }
    return choices;
  }

  for (const creatureId of Object.keys(state.creatures) as CreatureId[]) {
    const creature = state.creatures[creatureId];
    if (creature === undefined || creature.defeated) continue;
    accept({
      ...blankIntent(mode),
      label: fighterName(state, playerId, creatureId),
      targetCreatureId: creatureId,
    });
  }
  return choices;
}

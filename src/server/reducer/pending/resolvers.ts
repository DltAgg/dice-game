import { getCard } from "../../content/cards.js";
import { getCreatureDefinition } from "../../content/creatures.js";
import type { GameError } from "../../model/errors.js";
import { NATURAL_CONVERT_SYMBOLS } from "../../model/effects.js";
import type {
  AttackId,
  CardInstanceId,
  CreatureId,
  DieId,
  FaceCardId,
  PlayerId,
  SymbolInstanceId,
} from "../../model/ids.js";
import type { DualKindAttribute } from "../../model/attributes.js";
import type { SymbolRequirement, SymbolType } from "../../model/symbols.js";
import type { RNG } from "../../rng/rng.js";
import { replayableGraveyardTactics, searchableInGraveyard } from "../../rules/cards.js";
import { livingCreaturesOf } from "../../rules/creatures.js";
import { creatureMatchesFilter } from "../../rules/targets.js";
import { attack } from "../commands/attack.js";
import { resumeAfterEffectPause } from "../commands/priority.js";
import { emit, patchPlayer, type Draft } from "../draft.js";
import {
  applyDeferredEffect,
  applyPoolSymbolWildcard,
  createSymbol,
  dealDamage,
  pushEffect,
} from "../resolution.js";
import {
  destroyEquipment,
  discardSpecificCards,
  moveCard,
  searchableDeckCards,
  shuffleDeck,
} from "../zones.js";

/**
 * Completes a pending deck or graveyard search. Deck searches require exactly
 * `amount` eligible cards (then shuffle); graveyard searches allow up to
 * `amount` cards returned to hand.
 */
export function resolveSearch(
  draft: Draft,
  playerId: PlayerId,
  cardInstanceIds: readonly CardInstanceId[],
  rng: RNG,
): GameError | null {
  const pending = draft.pendingDecision;
  if (pending === null) return "INVALID_PHASE";
  if (pending.type !== "search-deck" && pending.type !== "search-graveyard") {
    return "INVALID_PHASE";
  }
  if (pending.controllerId !== playerId) return "PENDING_DECISION";

  const unique = new Set(cardInstanceIds);
  if (unique.size !== cardInstanceIds.length) return "INVALID_SEARCH";

  if (pending.type === "search-deck") {
    if (cardInstanceIds.length !== pending.amount) return "INVALID_SEARCH";

    const eligible = new Set(searchableDeckCards(draft, playerId, pending.filter));
    for (const id of cardInstanceIds) {
      if (!eligible.has(id)) return "INVALID_SEARCH";
    }

    for (const id of cardInstanceIds) {
      moveCard(draft, id, "hand");
    }

    shuffleDeck(draft, playerId, rng);
    draft.pendingDecision = null;
    emit(draft, { type: "search-resolved", playerId, cardInstanceIds: [...cardInstanceIds] });
    return resumeAfterEffectPause(draft);
  }

  if (pending.type === "search-graveyard") {
    if (cardInstanceIds.length > pending.amount) return "INVALID_SEARCH";

    const eligible = new Set(
      searchableInGraveyard(draft, playerId, pending.maxPlayCost),
    );
    for (const id of cardInstanceIds) {
      if (!eligible.has(id)) return "INVALID_SEARCH";
    }

    for (const id of cardInstanceIds) {
      moveCard(draft, id, "hand");
    }

    draft.pendingDecision = null;
    emit(draft, { type: "search-resolved", playerId, cardInstanceIds: [...cardInstanceIds] });
    return resumeAfterEffectPause(draft);
  }

  return "INVALID_PHASE";
}

/**
 * Completes a pending discard. The controller names exactly the pending amount
 * of cards currently in hand; those move to the graveyard, then resolution
 * resumes (and any deferred turn-end effects may fire).
 */
export function resolveDiscard(
  draft: Draft,
  playerId: PlayerId,
  cardInstanceIds: readonly CardInstanceId[],
): GameError | null {
  const pending = draft.pendingDecision;
  if (pending === null || pending.type !== "discard-cards") return "INVALID_PHASE";
  if (pending.controllerId !== playerId) return "PENDING_DECISION";

  const unique = new Set(cardInstanceIds);
  if (unique.size !== cardInstanceIds.length) return "INVALID_DISCARD";
  if (pending.optional === true) {
    if (cardInstanceIds.length > pending.amount) return "INVALID_DISCARD";
  } else if (cardInstanceIds.length !== pending.amount) {
    return "INVALID_DISCARD";
  }

  const hand = new Set(draft.players[playerId]?.hand ?? []);
  for (const id of cardInstanceIds) {
    if (!hand.has(id)) return "INVALID_DISCARD";
  }

  discardSpecificCards(draft, playerId, cardInstanceIds);
  if (pending.thenEffects !== undefined && cardInstanceIds.length > 0) {
    for (const effect of [...pending.thenEffects].reverse()) {
      pushEffect(
        draft,
        playerId,
        effect,
        pending.sourceCreatureId ?? null,
        pending.declaredTargetCreatureId ?? null,
        null,
        pending.sourceDieId ?? null,
        pending.sourceSlotIndex ?? null,
        0,
        pending.sourceCardInstanceId,
      );
    }
  }
  draft.pendingDecision = null;
  emit(draft, { type: "discard-resolved", playerId, cardInstanceIds: [...cardInstanceIds] });

  return resumeAfterEffectPause(draft);
}

/**
 * Completes a pending creature choice (overload heal and similar). The chosen
 * creature is stamped onto the deferred effect as its declared target, then
 * resolution resumes.
 */
export function resolveChooseCreature(
  draft: Draft,
  playerId: PlayerId,
  creatureId: CreatureId | null,
): GameError | null {
  const pending = draft.pendingDecision;
  if (pending === null || pending.type !== "choose-creature") return "INVALID_PHASE";
  if (pending.controllerId !== playerId) return "PENDING_DECISION";

  if (creatureId === null) {
    if (pending.optional !== true) return "INVALID_CHOICE";
    draft.pendingDecision = null;
    emit(draft, { type: "choose-creature-resolved", playerId, creatureId: null });
    return resumeAfterEffectPause(draft);
  }

  const creature = draft.creatures[creatureId];
  if (creature === undefined || creature.defeated) return "INVALID_CHOICE";
  if (
    !creatureMatchesFilter(
      draft,
      playerId,
      pending.filter,
      pending.deferred.sourceCreatureId,
      creatureId,
    )
  ) {
    return "INVALID_CHOICE";
  }

  draft.pendingDecision = null;
  emit(draft, { type: "choose-creature-resolved", playerId, creatureId });

  const deferred = {
    ...pending.deferred,
    declaredTargetCreatureId: creatureId,
  };
  // Re-enter applyEffect with a declared target so choose-* cannot loop.
  applyDeferredEffect(draft, deferred);
  return resumeAfterEffectPause(draft);
}

/**
 * Completes a pending ritual choice (destroy-ritual). The chosen card is
 * stamped onto the deferred effect, then resolution resumes.
 */
export function resolveChooseRitual(
  draft: Draft,
  playerId: PlayerId,
  cardInstanceId: CardInstanceId,
): GameError | null {
  const pending = draft.pendingDecision;
  if (pending === null || pending.type !== "choose-ritual") return "INVALID_PHASE";
  if (pending.controllerId !== playerId) return "PENDING_DECISION";

  const card = draft.cards[cardInstanceId];
  if (card === undefined || card.zone !== "ritual") return "INVALID_CHOICE";
  if (pending.filter === "opponent" && card.ownerId === playerId) return "INVALID_CHOICE";

  draft.pendingDecision = null;
  emit(draft, { type: "choose-ritual-resolved", playerId, cardInstanceId });

  const deferred = {
    ...pending.deferred,
    declaredTargetCardInstanceId: cardInstanceId,
  };
  applyDeferredEffect(draft, deferred);
  return resumeAfterEffectPause(draft);
}

/**
 * Completes a pending equipment choice. Creature-scoped (2+ pieces) destroys
 * immediately. Field-wide `choose-opponent-equipment` stamps the deferred
 * effect then resumes.
 */
export function resolveChooseEquipment(
  draft: Draft,
  playerId: PlayerId,
  cardInstanceId: CardInstanceId,
): GameError | null {
  const pending = draft.pendingDecision;
  if (pending === null || pending.type !== "choose-equipment") return "INVALID_PHASE";
  if (pending.controllerId !== playerId) return "PENDING_DECISION";

  const card = draft.cards[cardInstanceId];
  if (card === undefined || card.zone !== "equipment") return "INVALID_CHOICE";

  if (pending.filter === "opponent") {
    if (card.ownerId === playerId) return "INVALID_CHOICE";
    const deferred = pending.deferred;
    if (deferred === undefined) return "INVALID_PHASE";
    draft.pendingDecision = null;
    emit(draft, { type: "choose-equipment-resolved", playerId, cardInstanceId });
    applyDeferredEffect(draft, {
      ...deferred,
      declaredTargetCardInstanceId: cardInstanceId,
    });
    return resumeAfterEffectPause(draft);
  }

  if (pending.creatureId === null) return "INVALID_CHOICE";
  const creature = draft.creatures[pending.creatureId];
  if (creature === undefined || creature.defeated) return "INVALID_CHOICE";
  if (!creature.equipmentIds.includes(cardInstanceId)) return "INVALID_CHOICE";

  draft.pendingDecision = null;
  emit(draft, { type: "choose-equipment-resolved", playerId, cardInstanceId });
  destroyEquipment(draft, cardInstanceId);
  return resumeAfterEffectPause(draft);
}

/**
 * Completes a pending overload choice (`choose-opponent-overload`).
 */
export function resolveChooseOverload(
  draft: Draft,
  playerId: PlayerId,
  cardInstanceId: CardInstanceId,
): GameError | null {
  const pending = draft.pendingDecision;
  if (pending === null || pending.type !== "choose-overload") return "INVALID_PHASE";
  if (pending.controllerId !== playerId) return "PENDING_DECISION";

  const card = draft.cards[cardInstanceId];
  if (card === undefined || card.zone !== "overload") return "INVALID_CHOICE";
  if (pending.filter === "opponent" && card.ownerId === playerId) return "INVALID_CHOICE";

  draft.pendingDecision = null;
  emit(draft, { type: "choose-overload-resolved", playerId, cardInstanceId });

  applyDeferredEffect(draft, {
    ...pending.deferred,
    declaredTargetCardInstanceId: cardInstanceId,
  });
  return resumeAfterEffectPause(draft);
}

/**
 * Completes a pending token-drain choice. Persistent pile drain was removed;
 * the prompt closes without moving tokens.
 */
export function resolveChooseAttributeTokens(
  draft: Draft,
  playerId: PlayerId,
  discarded: SymbolRequirement,
): GameError | null {
  const pending = draft.pendingDecision;
  if (pending === null || pending.type !== "choose-attribute-tokens") return "INVALID_PHASE";
  if (pending.controllerId !== playerId) return "PENDING_DECISION";

  const creature = draft.creatures[pending.creatureId];
  if (creature === undefined || creature.defeated) return "INVALID_CHOICE";
  draft.pendingDecision = null;
  emit(draft, {
    type: "choose-attribute-tokens-resolved",
    playerId,
    creatureId: pending.creatureId,
    discarded,
  });
  return resumeAfterEffectPause(draft);
}

/**
 * Completes a pending forge-from-effect. The controller names one legal die,
 * the pending number of slots, and one eligible face card.
 */
export function resolveForgeFaces(
  _draft: Draft,
  _playerId: PlayerId,
  _dieId: DieId,
  _slotIndexes: readonly number[],
  _faceCardId: FaceCardId,
): GameError | null {
  return "INVALID_PHASE";
}

/**
 * Completes a pending replace-synthetic-face (Reforge / Cross forge).
 */
export { resolveReplaceSyntheticFace } from "./replaceSyntheticFace.js";

export function resolveChooseDie(
  _draft: Draft,
  _playerId: PlayerId,
  _dieId: DieId | null,
): GameError | null {
  return "INVALID_PHASE";
}

export function resolveConvertSymbols(
  draft: Draft,
  playerId: PlayerId,
  replacements: readonly {
    readonly symbolId: SymbolInstanceId;
    readonly into: DualKindAttribute;
  }[],
): GameError | null {
  const pending = draft.pendingDecision;
  if (pending === null || pending.type !== "convert-symbols") return "INVALID_PHASE";
  if (pending.controllerId !== playerId) return "PENDING_DECISION";
  if (replacements.length > pending.amount) return "INVALID_CHOICE";

  const unique = new Set(replacements.map((entry) => entry.symbolId));
  if (unique.size !== replacements.length) return "INVALID_CHOICE";
  const eligible = new Set(pending.eligibleSymbolIds);

  for (const entry of replacements) {
    if (!eligible.has(entry.symbolId)) return "INVALID_CHOICE";
    if (!NATURAL_CONVERT_SYMBOLS.includes(entry.into)) return "INVALID_CHOICE";
    const symbol = draft.symbols[entry.symbolId];
    if (symbol === undefined) return "UNKNOWN_ENTITY";
    if (symbol.ownerId !== playerId) return "INVALID_TARGET";
    if (symbol.status !== "rolled" && symbol.status !== "available") return "SYMBOL_UNAVAILABLE";
    draft.symbols[entry.symbolId] = { ...symbol, symbol: entry.into };
  }

  draft.pendingDecision = null;
  return resumeAfterEffectPause(draft);
}

export function resolveCopyPoolSymbol(
  draft: Draft,
  playerId: PlayerId,
  symbol: SymbolType,
): GameError | null {
  const pending = draft.pendingDecision;
  if (pending === null || pending.type !== "copy-pool-symbol") return "INVALID_PHASE";
  if (pending.controllerId !== playerId) return "PENDING_DECISION";

  const inPool = Object.values(draft.symbols).some(
    (candidate) =>
      candidate.ownerId === playerId &&
      candidate.symbol === symbol &&
      (candidate.status === "rolled" || candidate.status === "available"),
  );
  if (!inPool) return "INVALID_CHOICE";

  createSymbol(draft, playerId, symbol, "available", "effect");
  draft.pendingDecision = null;
  return resumeAfterEffectPause(draft);
}

export function resolveReplayGraveyard(
  draft: Draft,
  playerId: PlayerId,
  cardInstanceId: CardInstanceId,
): GameError | null {
  const pending = draft.pendingDecision;
  if (pending === null || pending.type !== "replay-graveyard-tactic") return "INVALID_PHASE";
  if (pending.controllerId !== playerId) return "PENDING_DECISION";
  if (!replayableGraveyardTactics(draft, playerId, pending.sourceCardInstanceId).includes(cardInstanceId)) {
    return "INVALID_CHOICE";
  }

  const card = draft.cards[cardInstanceId];
  const definition = card === undefined ? undefined : getCard(card.cardId);
  const effects =
    definition?.ritual !== undefined
      ? definition.ritual?.effects
      : definition?.effect?.effects;
  draft.pendingDecision = null;
  if (effects !== undefined) {
    for (const effect of [...effects].reverse()) {
      pushEffect(draft, playerId, effect, null, null, null, null, null, 0, cardInstanceId);
    }
  }
  return resumeAfterEffectPause(draft);
}

export function resolveLookTopDeck(
  draft: Draft,
  playerId: PlayerId,
  keepId: CardInstanceId,
): GameError | null {
  const pending = draft.pendingDecision;
  if (pending === null || pending.type !== "look-top-deck") return "INVALID_PHASE";
  if (pending.controllerId !== playerId) return "PENDING_DECISION";
  if (!pending.cardInstanceIds.includes(keepId)) return "INVALID_CHOICE";

  const rest = pending.cardInstanceIds.filter((id) => id !== keepId);
  draft.pendingDecision = null;
  moveCard(draft, keepId, "hand");
  const player = draft.players[playerId];
  if (player !== undefined && rest.length > 0) {
    const remaining = player.deck.filter((id) => !rest.includes(id));
    patchPlayer(draft, playerId, { deck: [...remaining, ...rest] });
  }
  return resumeAfterEffectPause(draft);
}

export function resolvePeekDeck(
  draft: Draft,
  playerId: PlayerId,
  putOnBottom: boolean,
): GameError | null {
  const pending = draft.pendingDecision;
  if (pending === null || pending.type !== "peek-deck") return "INVALID_PHASE";
  if (pending.controllerId !== playerId) return "PENDING_DECISION";

  const player = draft.players[playerId];
  draft.pendingDecision = null;
  if (putOnBottom && player !== undefined && player.deck[0] === pending.cardInstanceId) {
    patchPlayer(draft, playerId, {
      deck: [...player.deck.slice(1), pending.cardInstanceId],
    });
  }
  return resumeAfterEffectPause(draft);
}

export function resolveDarkPact(
  draft: Draft,
  playerId: PlayerId,
  cardInstanceIds: readonly [CardInstanceId, CardInstanceId],
  rng: RNG,
): GameError | null {
  const pending = draft.pendingDecision;
  if (pending === null || pending.type !== "dark-pact") return "INVALID_PHASE";
  if (pending.controllerId !== playerId) return "PENDING_DECISION";
  if (cardInstanceIds[0] === cardInstanceIds[1]) return "INVALID_CHOICE";

  const deck = new Set(draft.players[playerId]?.deck ?? []);
  for (const id of cardInstanceIds) {
    if (!deck.has(id)) return "INVALID_CHOICE";
    const card = draft.cards[id];
    const definition = card === undefined ? undefined : getCard(card.cardId);
    if (definition === undefined || definition.ritual === undefined) return "INVALID_CHOICE";
  }

  for (const id of cardInstanceIds) {
    moveCard(draft, id, "graveyard");
  }
  shuffleDeck(draft, playerId, rng);
  draft.pendingDecision = null;
  return resumeAfterEffectPause(draft);
}

export function resolveMindControl(
  _draft: Draft,
  _playerId: PlayerId,
  _mode: "strip-one-face" | "strip-one-each",
  _faceCardIds: readonly FaceCardId[],
  _overloadInstanceIds: readonly CardInstanceId[] | undefined,
): GameError | null {
  return "INVALID_PHASE";
}

export function resolveSplitDamage(
  draft: Draft,
  playerId: PlayerId,
  assignments: readonly { readonly creatureId: CreatureId; readonly amount: number }[],
): GameError | null {
  const pending = draft.pendingDecision;
  if (pending === null || pending.type !== "split-damage") return "INVALID_PHASE";
  if (pending.controllerId !== playerId) return "PENDING_DECISION";

  const unique = new Set(assignments.map((entry) => entry.creatureId));
  if (unique.size !== assignments.length) return "INVALID_CHOICE";
  const positive = assignments.filter((entry) => entry.amount > 0);
  if (positive.length > pending.maxTargets) return "INVALID_CHOICE";
  const total = assignments.reduce((sum, entry) => sum + entry.amount, 0);
  if (total !== pending.amount) return "INVALID_CHOICE";
  if (assignments.some((entry) => entry.amount < 0)) return "INVALID_CHOICE";

  for (const entry of assignments) {
    if (!isLegalSplitTarget(draft, pending.attackerId, pending.range, playerId, entry.creatureId)) {
      return "INVALID_CHOICE";
    }
  }

  const ignoreShield = pending.ignoreShield ?? 0;
  const fromAttack = pending.fromAttack === true;
  for (const entry of assignments) {
    if (entry.amount <= 0) continue;
    dealDamage(draft, entry.creatureId, entry.amount, {
      ignoreShield,
      fromAttack,
      dealerId: pending.controllerId,
    });
  }

  if (pending.thenEffects !== undefined) {
    for (const effect of [...pending.thenEffects].reverse()) {
      pushEffect(draft, playerId, effect, pending.sourceCreatureId, null);
    }
  }

  draft.pendingDecision = null;
  return resumeAfterEffectPause(draft);
}

function isLegalSplitTarget(
  draft: Draft,
  attackerId: CreatureId | null,
  range: boolean,
  controllerId: PlayerId,
  creatureId: CreatureId,
): boolean {
  const creature = draft.creatures[creatureId];
  if (creature === undefined || creature.defeated) return false;
  if (attackerId === null) return true;
  if (creature.ownerId === controllerId) return false;
  if (creature.position === "back" && !range) {
    const front = livingCreaturesOf(draft, creature.ownerId).filter(
      (candidate) => candidate.position === "frontline",
    );
    if (front.length > 0) return false;
  }
  return true;
}

export function resolveChooseDieSlot(
  _draft: Draft,
  _playerId: PlayerId,
  _dieId: DieId | null,
  _slotIndex: number | null,
): GameError | null {
  return "INVALID_PHASE";
}

export function resolveChoosePoolSymbol(
  draft: Draft,
  playerId: PlayerId,
  symbolId: SymbolInstanceId,
): GameError | null {
  const pending = draft.pendingDecision;
  if (pending === null || pending.type !== "choose-pool-symbol") return "INVALID_PHASE";
  if (pending.controllerId !== playerId) return "PENDING_DECISION";
  if (!pending.eligibleSymbolIds.includes(symbolId)) return "INVALID_CHOICE";

  draft.pendingDecision = null;
  applyPoolSymbolWildcard(draft, playerId, symbolId);
  return resumeAfterEffectPause(draft);
}

export function resolveOptionalOvercharge(
  _draft: Draft,
  _playerId: PlayerId,
  _accept: boolean,
): GameError | null {
  return "INVALID_PHASE";
}

export function resolveOptionalBonusAttack(
  draft: Draft,
  playerId: PlayerId,
  accept: boolean,
  attackId: AttackId | undefined,
  targetId: CreatureId | undefined,
): GameError | null {
  const pending = draft.pendingDecision;
  if (pending === null || pending.type !== "optional-bonus-attack") return "INVALID_PHASE";
  if (pending.controllerId !== playerId) return "PENDING_DECISION";

  draft.pendingDecision = null;
  if (!accept) return resumeAfterEffectPause(draft);
  if (attackId === undefined || targetId === undefined) return "INVALID_CHOICE";

  const creature = draft.creatures[pending.creatureId];
  if (creature === undefined || creature.defeated) return "CREATURE_DEFEATED";
  if (creature.attacksUsedThisCombat > 0) return "ATTACK_ALREADY_USED";

  const definition = getCreatureDefinition(creature.definitionId);
  const attackDefinition = definition?.attacks.find((candidate) => candidate.id === attackId);
  if (attackDefinition === undefined) return "CARD_NOT_AVAILABLE";
  if (attackDefinition.kind !== "basic") return "INVALID_CHOICE";
  if (attackDefinition.effect === undefined) return "CARD_HAS_NO_EFFECT";

  // Instinct optional basic shares the combined actions window. Same pending
  // type; no extra action.
  const error = attack(draft, playerId, pending.creatureId, attackId, targetId);
  if (error !== null) return error;
  return resumeAfterEffectPause(draft);
}

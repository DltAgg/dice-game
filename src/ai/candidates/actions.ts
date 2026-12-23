import {
  canAffordForge,
  canAffordPlay,
  canOvercharge,
  canResolvePlayEffects,
  diceOf,
  getCard,
  getCreatureDefinition,
  getFaceCard,
  handOf,
  hasPlayableEffect,
  isAttributeSymbol,
  isEnabledHandReaction,
  isEnabledRitualReaction,
  isUnabsorbedPoolSymbol,
  legalOverchargeFaces,
  legalTargetsFor,
  legalCardHits,
  livingCreaturesOf,
  matchingTechniques,
  opponentOf,
  preferredSlotsForForgeFaces,
  resolveFaceForForge,
  ritualsOf,
  tagInLocked,
  TURN_REROLL_KEY,
  type CreatureId,
  type DieId,
  type GameAction,
  type GameState,
  type PlayerId,
} from "@server";

function livingIds(state: GameState): readonly CreatureId[] {
  return Object.values(state.creatures)
    .filter((creature) => !creature.defeated)
    .map((creature) => creature.id);
}

function playCardIntents(
  state: GameState,
  playerId: PlayerId,
  cardInstanceId: ReturnType<typeof handOf>[number]["id"],
  definition: NonNullable<ReturnType<typeof getCard>>,
): readonly GameAction[] {
  if (definition.equipment !== undefined) {
    const hosts = definition.equipment.mayTargetOpponent
      ? livingCreaturesOf(state, opponentOf(state, playerId))
      : livingCreaturesOf(state, playerId);
    return hosts.map((creature) => ({
      type: "PLAY_CARD" as const,
      playerId,
      cardInstanceId,
      declaredTargetCreatureId: creature.id,
    }));
  }
  if (definition.overload !== undefined) {
    const actions: GameAction[] = [];
    for (const die of diceOf(state, playerId)) {
      for (const slot of die.slots) {
        actions.push({
          type: "PLAY_CARD",
          playerId,
          cardInstanceId,
          declaredFaceCardId: slot.faceCardId,
        });
      }
    }
    return actions;
  }
  if (definition.ritual !== undefined) {
    return [{ type: "PLAY_CARD", playerId, cardInstanceId }];
  }
  const actions: GameAction[] = [{ type: "PLAY_CARD", playerId, cardInstanceId }];
  for (const creatureId of livingIds(state)) {
    actions.push({
      type: "PLAY_CARD",
      playerId,
      cardInstanceId,
      declaredTargetCreatureId: creatureId,
    });
  }
  return actions;
}

function absorbIntents(state: GameState, playerId: PlayerId): readonly GameAction[] {
  const actions: GameAction[] = [];
  for (const symbol of Object.values(state.symbols)) {
    if (symbol.ownerId !== playerId || !isUnabsorbedPoolSymbol(symbol)) continue;
    if (isAttributeSymbol(symbol.symbol)) {
      actions.push({ type: "ABSORB_SYMBOL", playerId, symbolId: symbol.id });
    }
  }
  return actions;
}

function attackIntents(state: GameState, playerId: PlayerId): readonly GameAction[] {
  const actions: GameAction[] = [];
  for (const creature of livingCreaturesOf(state, playerId)) {
    const definition = getCreatureDefinition(creature.definitionId);
    if (definition === undefined) continue;
    for (const attack of definition.attacks) {
      for (const targetId of legalTargetsFor(state, creature.id, attack)) {
        actions.push({
          type: "ATTACK",
          playerId,
          attackerId: creature.id,
          attackId: attack.id,
          targetId,
        });
      }
    }
  }
  return actions;
}

function forgeIntents(state: GameState, playerId: PlayerId): readonly GameAction[] {
  const actions: GameAction[] = [];
  for (const card of handOf(state, playerId)) {
    const definition = getCard(card.cardId);
    if (definition === undefined || !canAffordForge(state, playerId, definition)) continue;
    const faceCardId = resolveFaceForForge(state, playerId, definition);
    if (faceCardId === null) continue;
    const ownerId =
      definition.forge.target === "opponent-die" ? opponentOf(state, playerId) : playerId;
    for (const die of diceOf(state, ownerId)) {
      const slotIndexes = preferredSlotsForForgeFaces(die, definition.forge.faces);
      if (slotIndexes === null) continue;
      actions.push({
        type: "FORGE_CARD",
        playerId,
        cardInstanceId: card.id,
        dieId: die.id,
        slotIndexes,
        faceCardId,
      });
    }
  }
  return actions;
}

function overchargeIntents(state: GameState, playerId: PlayerId): readonly GameAction[] {
  const faces = legalOverchargeFaces(state, playerId);
  const actions: GameAction[] = [];
  for (const card of handOf(state, playerId)) {
    if (!canOvercharge(state, playerId, card.id)) continue;
    for (const faceCardId of faces) {
      actions.push({
        type: "OVERCHARGE_CARD",
        playerId,
        cardInstanceId: card.id,
        faceCardId,
      });
    }
  }
  return actions;
}

function playIntents(state: GameState, playerId: PlayerId): readonly GameAction[] {
  const actions: GameAction[] = [];
  for (const card of handOf(state, playerId)) {
    const definition = getCard(card.cardId);
    if (definition === undefined || !hasPlayableEffect(definition)) continue;
    if (!canAffordPlay(state, playerId, definition)) continue;
    if (!canResolvePlayEffects(state, playerId, definition)) continue;
    actions.push(...playCardIntents(state, playerId, card.id, definition));
  }
  return actions;
}

function ritualActivateIntents(state: GameState, playerId: PlayerId): readonly GameAction[] {
  const actions: GameAction[] = [];
  for (const card of ritualsOf(state, playerId)) {
    if (card.ritualOrientation !== "ready") continue;
    actions.push({ type: "ACTIVATE_RITUAL", playerId, cardInstanceId: card.id });
    for (const creatureId of livingIds(state)) {
      actions.push({
        type: "ACTIVATE_RITUAL",
        playerId,
        cardInstanceId: card.id,
        declaredTargetCreatureId: creatureId,
      });
    }
  }
  return actions;
}

function faceActivateIntents(state: GameState, playerId: PlayerId): readonly GameAction[] {
  const actions: GameAction[] = [];
  for (const die of diceOf(state, playerId)) {
    for (const slot of die.slots) {
      const face = getFaceCard(slot.faceCardId);
      if (face?.activated === undefined) continue;
      actions.push({
        type: "ACTIVATE_FACE",
        playerId,
        dieId: die.id,
        slotIndex: slot.index,
      });
    }
  }
  return actions;
}

function reactionIntents(state: GameState, playerId: PlayerId): readonly GameAction[] {
  const actions: GameAction[] = [];
  for (const card of handOf(state, playerId)) {
    const definition = getCard(card.cardId);
    if (definition === undefined || !isEnabledHandReaction(state, playerId, definition)) continue;
    actions.push(...playCardIntents(state, playerId, card.id, definition));
  }
  for (const card of ritualsOf(state, playerId)) {
    if (card.ritualOrientation !== "ready") continue;
    const definition = getCard(card.cardId);
    if (definition === undefined || !isEnabledRitualReaction(state, playerId, definition)) continue;
    actions.push({ type: "ACTIVATE_RITUAL", playerId, cardInstanceId: card.id });
  }
  return actions;
}

function nonEmptyDieSubsets(dieIds: readonly DieId[]): readonly (readonly DieId[])[] {
  const subsets: DieId[][] = [];
  const count = dieIds.length;
  const limit = 1 << count;
  for (let mask = 1; mask < limit; mask += 1) {
    const subset: DieId[] = [];
    for (let index = 0; index < count; index += 1) {
      if ((mask & (1 << index)) === 0) continue;
      const dieId = dieIds[index];
      if (dieId !== undefined) subset.push(dieId);
    }
    subsets.push(subset);
  }
  return subsets;
}

function rollPhaseCandidates(state: GameState, playerId: PlayerId): readonly GameAction[] {
  const spentReroll =
    state.players[playerId]?.spentOncePerTurnKeys.includes(TURN_REROLL_KEY) ?? false;
  if (!state.rerollAvailable && !spentReroll) {
    return [{ type: "ROLL_DICE", playerId }];
  }
  const dieIds = diceOf(state, playerId).map((die) => die.id);
  return [
    { type: "ADVANCE_PHASE", playerId },
    ...nonEmptyDieSubsets(dieIds).map((ids) => ({
      type: "REROLL_DICE" as const,
      playerId,
      dieIds: ids,
    })),
  ];
}

/** Intents for the turn player when no pending decision is open. */
export function turnCandidates(state: GameState, playerId: PlayerId): readonly GameAction[] {
  if (state.activePlayerId !== playerId) return [];
  if (state.phase === "roll") return rollPhaseCandidates(state, playerId);
  return [
    ...absorbIntents(state, playerId),
    ...attackIntents(state, playerId),
    ...playIntents(state, playerId),
    ...forgeIntents(state, playerId),
    ...overchargeIntents(state, playerId),
    ...ritualActivateIntents(state, playerId),
    ...faceActivateIntents(state, playerId),
    ...cardHitIntents(state, playerId),
    ...techniqueIntents(state, playerId),
    ...tagAssistIntents(state, playerId),
    { type: "END_TURN", playerId },
  ];
}

function cardHitIntents(state: GameState, playerId: PlayerId): readonly GameAction[] {
  return legalCardHits(state, playerId).map((hit) => ({
    type: "USE_CARD_HIT" as const,
    playerId,
    cardInstanceId: hit.cardInstanceId,
    sourceCreatureId: hit.sourceCreatureId,
  }));
}

function techniqueIntents(state: GameState, playerId: PlayerId): readonly GameAction[] {
  const activeId = state.players[playerId]?.activeCreatureId;
  if (activeId === undefined) return [];
  return matchingTechniques(state, playerId, activeId).flatMap((match) => {
    if (match.primaryCardInstanceId === undefined || match.secondaryCardInstanceId === undefined) {
      return [];
    }
    return [
      {
        type: "USE_TECHNIQUE" as const,
        playerId,
        creatureId: activeId,
        techniqueId: match.techniqueId,
        primaryCardInstanceId: match.primaryCardInstanceId,
        secondaryCardInstanceId: match.secondaryCardInstanceId,
      },
    ];
  });
}

function tagAssistIntents(state: GameState, playerId: PlayerId): readonly GameAction[] {
  if (state.config.dicePerPlayer < 3) return [];
  const player = state.players[playerId];
  if (player === undefined || state.phase !== "actions") return [];
  const actions: GameAction[] = [];
  for (const creatureId of player.creatureIds) {
    if (creatureId === player.activeCreatureId) continue;
    const creature = state.creatures[creatureId];
    if (creature === undefined || creature.defeated) continue;
    if (!tagInLocked(state, creatureId)) {
      actions.push({ type: "TAG", playerId, reserveCreatureId: creatureId });
    }
    actions.push({ type: "ASSIST", playerId, reserveCreatureId: creatureId });
  }
  return actions;
}

export function reactionWindowCandidates(
  state: GameState,
  playerId: PlayerId,
): readonly GameAction[] {
  return [...reactionIntents(state, playerId), { type: "PASS_PRIORITY", playerId }];
}

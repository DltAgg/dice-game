import {
  findTechnique,
  getCard,
  getCreatureDefinition,
  legalClashCommits,
  legalClashTechniqueCompletions,
  type CardInstanceId,
  type GameAction,
  type GameState,
  type LegalClashTechniqueCompletion,
  type PlayerId,
} from "@server";

/** Query-backed clash offers for the priority seat. Does not decide legality. */
export function clashOffersFor(
  state: GameState,
  playerId: PlayerId,
): {
  readonly commits: readonly CardInstanceId[];
  readonly completions: readonly LegalClashTechniqueCompletion[];
} {
  return {
    commits: legalClashCommits(state, playerId),
    completions: legalClashTechniqueCompletions(state, playerId),
  };
}

export function clashCommitAction(
  playerId: PlayerId,
  cardInstanceId: CardInstanceId,
): Extract<GameAction, { readonly type: "CLASH_COMMIT" }> {
  return { type: "CLASH_COMMIT", playerId, cardInstanceId };
}

export function clashCompleteTechniqueAction(
  playerId: PlayerId,
  techniqueId: string,
  secondaryCardInstanceId: CardInstanceId,
): Extract<GameAction, { readonly type: "CLASH_COMPLETE_TECHNIQUE" }> {
  return {
    type: "CLASH_COMPLETE_TECHNIQUE",
    playerId,
    techniqueId,
    secondaryCardInstanceId,
  };
}

export function clashCommitLabel(state: GameState, cardInstanceId: CardInstanceId): string {
  const instance = state.cards[cardInstanceId];
  const name = instance === undefined ? undefined : getCard(instance.cardId)?.name;
  return `Clash ${name ?? "card"}`;
}

export function clashCompletionLabel(
  state: GameState,
  playerId: PlayerId,
  row: LegalClashTechniqueCompletion,
): string {
  const player = state.players[playerId];
  const creature = player === undefined ? undefined : state.creatures[player.activeCreatureId];
  const definition =
    creature === undefined ? undefined : getCreatureDefinition(creature.definitionId);
  const technique = findTechnique(
    [...(definition?.techniques ?? []), ...(creature?.addedTechniques ?? [])],
    row.techniqueId,
  );
  const secondary = state.cards[row.secondaryCardInstanceId];
  const secondaryName =
    secondary === undefined ? undefined : getCard(secondary.cardId)?.name;
  return `Complete ${technique?.name ?? row.techniqueId} with ${secondaryName ?? "card"}`;
}

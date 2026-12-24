import {
  ALL_CREATURES,
  formatHitClass,
  getCard,
  getCreatureDefinition,
  profileForInstance,
  type CardInstanceId,
  type CombatRole,
  type FaceCardId,
  type GameState,
  type SequenceRole,
} from "@server";

function titleCaseRole(role: SequenceRole | CombatRole): string {
  return role.charAt(0).toUpperCase() + role.slice(1);
}

/** Fighter named by the card, else the fighter whose Technique uses this face. */
export function fighterNameForHandCard(
  state: GameState,
  cardInstanceId: CardInstanceId,
): string | null {
  const instance = state.cards[cardInstanceId];
  if (instance === undefined) return null;
  const definition = getCard(instance.cardId);
  if (definition === undefined) return null;
  if (definition.fighterRestriction !== undefined) {
    return getCreatureDefinition(definition.fighterRestriction)?.name ?? null;
  }
  const profile = profileForInstance(state, cardInstanceId);
  if (profile === undefined) return null;
  const named = fighterNameForFace(profile.faceCardId);
  if (named !== null) return named;
  const owner = state.players[instance.ownerId];
  const activeId = owner?.activeCreatureId;
  if (activeId === undefined) return null;
  const active = state.creatures[activeId];
  if (active === undefined) return null;
  return getCreatureDefinition(active.definitionId)?.name ?? null;
}

function fighterNameForFace(faceCardId: FaceCardId): string | null {
  const owners = ALL_CREATURES.filter((creature) =>
    (creature.techniques ?? []).some((technique) => technique.primaryFaceId === faceCardId),
  );
  return owners.length === 1 ? owners[0]!.name : null;
}

/**
 * Hand combat line: fighter, face identity, strength and strike, sequence role,
 * then printed combat role and clash cost when those fields exist.
 * Example: `Ryu • Projectile • Medium Punch • Starter • Attack • Clash 1`.
 * Counter prints no combat role and no clash cost, so the line stays unchanged
 * for that card.
 */
export function formatHandCombatLine(
  state: GameState,
  cardInstanceId: CardInstanceId,
): string | null {
  const profile = profileForInstance(state, cardInstanceId);
  if (profile === undefined) return null;
  const instance = state.cards[cardInstanceId];
  const definition = instance === undefined ? undefined : getCard(instance.cardId);
  const fighter = fighterNameForHandCard(state, cardInstanceId);
  const hitClass = formatHitClass({
    hitStrength: profile.hitStrength,
    hitType: profile.hitType,
  });
  const combatRole = definition?.combatRole;
  const clashCost = definition?.clashCost;
  const parts = [
    fighter,
    profile.face.name,
    hitClass,
    titleCaseRole(profile.sequenceRole),
    combatRole !== undefined ? titleCaseRole(combatRole) : null,
    clashCost !== undefined ? `Clash ${String(clashCost)}` : null,
  ].filter((part): part is string => part !== null && part.length > 0);
  return parts.join(" • ");
}

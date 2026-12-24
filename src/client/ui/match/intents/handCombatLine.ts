import {
  formatHitClass,
  getCard,
  instancePrintsGrab,
  profileForInstance,
  type CardInstanceId,
  type GameState,
  type SequenceRole,
} from "@server";
import { formatCardColors } from "./colorPrint";

function titleCaseRole(role: SequenceRole): string {
  return role.charAt(0).toUpperCase() + role.slice(1);
}

/**
 * Hand combat line: card color, strength and strike, sequence role,
 * Grab when the engine treats the instance as a grab, then clash cost
 * when that field exists. Printed combat role sits on the name row.
 * Example: `Blue • Medium Punch • Starter • Clash 1`.
 * Low Blow: `Red • Medium Punch • Starter • Grab • Clash 1`.
 * Colorless cards print `Colorless`. Counter prints no clash cost, so
 * the line stays shorter for that card.
 */
export function formatHandCombatLine(
  state: GameState,
  cardInstanceId: CardInstanceId,
): string | null {
  const profile = profileForInstance(state, cardInstanceId);
  if (profile === undefined) return null;
  const instance = state.cards[cardInstanceId];
  const definition = instance === undefined ? undefined : getCard(instance.cardId);
  const hitClass = formatHitClass({
    hitStrength: profile.hitStrength,
    hitType: profile.hitType,
  });
  const clashCost = definition?.clashCost;
  const parts = [
    formatCardColors(profile.colors),
    hitClass,
    titleCaseRole(profile.sequenceRole),
    instancePrintsGrab(state, cardInstanceId) ? "Grab" : null,
    clashCost !== undefined ? `Clash ${String(clashCost)}` : null,
  ].filter((part): part is string => part !== null && part.length > 0);
  return parts.join(" • ");
}

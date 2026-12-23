import { getCard } from "../content/cards.js";
import { getCreatureDefinition } from "../content/creatures.js";
import { getFaceCard } from "../content/faces.js";
import type { GameRulesConfig } from "../model/config.js";
import type { CardId, CreatureDefinitionId, FaceCardId } from "../model/ids.js";

export type LoadoutValidation =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: string };

export interface LoadoutInput {
  readonly squad: readonly CreatureDefinitionId[];
  readonly deck: readonly CardId[];
}

/**
 * A blank face. Named faces print rules, a technique, or a face type.
 */
export function isOpeningBasicFace(id: FaceCardId): boolean {
  const face = getFaceCard(id);
  if (face === undefined) return false;
  if (face.rulesText.trim() !== "") return false;
  if (face.technique !== undefined || face.faceType !== undefined) return false;
  return face.onRoll.length === 0;
}

/**
 * Cards whose subtype includes `combat`, counting copies. Unknown ids are
 * not combat cards. The subtype does not change how a card resolves.
 */
export function responseCombatCount(deck: readonly CardId[]): number {
  let count = 0;
  for (const cardId of deck) {
    const card = getCard(cardId);
    if (card !== undefined && card.subtypes.includes("combat")) count += 1;
  }
  return count;
}

function tacticsDeckSizeFailure(
  deck: readonly CardId[],
  config: GameRulesConfig,
): LoadoutValidation | null {
  if (config.deckSize !== null) {
    if (deck.length !== config.deckSize) {
      return {
        ok: false,
        reason: `tactics deck has ${String(deck.length)} cards, deck size ${String(config.deckSize)}`,
      };
    }
    return null;
  }
  if (deck.length < config.deckMinCards) {
    return {
      ok: false,
      reason: `tactics deck has ${String(deck.length)} cards, min ${String(config.deckMinCards)}`,
    };
  }
  if (deck.length > config.deckMaxCards) {
    return {
      ok: false,
      reason: `tactics deck has ${String(deck.length)} cards, max ${String(config.deckMaxCards)}`,
    };
  }
  return null;
}

/**
 * Tactics deck legality: size in [deckMinCards, deckMaxCards], known card
 * ids, at most deckMaxCopiesPerCard of any single id, and — when
 * deckMaxResponseCombat is not null — at most that many combat-subtype
 * cards in total. At most two EX-subtype cards per `fighterRestriction`
 * (copies count; spec `035`).
 */
export function validateTacticsDeck(
  deck: readonly CardId[],
  config: GameRulesConfig,
): LoadoutValidation {
  const sizeFailure = tacticsDeckSizeFailure(deck, config);
  const combatCap = config.deckMaxResponseCombat;
  if (combatCap !== null) {
    const combatCount = responseCombatCount(deck);
    if (combatCount > combatCap) {
      return {
        ok: false,
        reason: `tactics deck has ${String(combatCount)} response combat cards, max ${String(combatCap)}`,
      };
    }
  }
  if (sizeFailure !== null) return sizeFailure;

  const copies = new Map<CardId, number>();
  for (const cardId of deck) {
    if (getCard(cardId) === undefined) {
      return { ok: false, reason: `unknown card "${cardId}"` };
    }
    const next = (copies.get(cardId) ?? 0) + 1;
    copies.set(cardId, next);
    if (next > config.deckMaxCopiesPerCard) {
      return {
        ok: false,
        reason: `tactics deck has ${String(next)} copies of "${cardId}", max ${String(config.deckMaxCopiesPerCard)}`,
      };
    }
  }

  const exByFighter = new Map<CreatureDefinitionId, number>();
  for (const cardId of deck) {
    const card = getCard(cardId)!;
    if (!(card.subtypes as readonly string[]).includes("ex")) continue;
    if (card.fighterRestriction === undefined) {
      return {
        ok: false,
        reason: `tactics deck includes EX card "${cardId}" without a fighter restriction`,
      };
    }
    const fighterId = card.fighterRestriction;
    const exCount = (exByFighter.get(fighterId) ?? 0) + 1;
    exByFighter.set(fighterId, exCount);
    if (exCount > 2) {
      return {
        ok: false,
        reason: `tactics deck has ${String(exCount)} EX cards for "${fighterId}", max 2`,
      };
    }
  }

  return { ok: true };
}

function validateSquad(
  squad: readonly CreatureDefinitionId[],
  config: GameRulesConfig,
): LoadoutValidation {
  if (squad.length !== config.creaturesPerPlayer) {
    return {
      ok: false,
      reason: `squad has ${String(squad.length)} creatures, need ${String(config.creaturesPerPlayer)}`,
    };
  }
  for (const definitionId of squad) {
    const definition = getCreatureDefinition(definitionId);
    if (definition === undefined) {
      return { ok: false, reason: `unknown creature "${definitionId}"` };
    }
  }
  return { ok: true };
}

/**
 * Full pre-match loadout: squad and tactics deck.
 */
export function validateLoadout(
  loadout: LoadoutInput,
  config: GameRulesConfig,
): LoadoutValidation {
  const squad = validateSquad(loadout.squad, config);
  if (!squad.ok) return squad;

  const tactics = validateTacticsDeck(loadout.deck, config);
  if (!tactics.ok) return tactics;

  return { ok: true };
}

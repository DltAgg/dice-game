/**
 * Public surface of the game engine (`src/server`). The client — store, UI,
 * host adapter, deck tools — imports from `@server` and does not reach into
 * internals except in tests.
 */
export * from "./model/index.js";
export * from "./rng/rng.js";
export * from "./reducer/actions.js";
export { advance, reduce } from "./reducer/reduce.js";
export { AstCompiler, AstExecutor, AstValidator } from "./ast/index.js";
export { createMatch } from "./setup/createMatch.js";
export type { MatchSetup, PlayerSetup } from "./setup/createMatch.js";

export * from "./rules/absorb.js";
export * from "./rules/cards.js";
export * from "./rules/cardBehavior.js";
export * from "./rules/cardCombat.js";
export * from "./rules/cardHits.js";
export * from "./rules/creatures.js";
export * from "./rules/dice.js";
export * from "./rules/faces.js";
export * from "./rules/fighters.js";
export * from "./rules/faceActions.js";
export * from "./rules/loadout.js";
export * from "./rules/meter.js";
export * from "./rules/offensive.js";
export * from "./rules/overcharge.js";
export {
  grantMeter,
  spendMeter,
  setMeter,
  grantMeterFromStrike,
} from "./reducer/meter.js";
export * from "./rules/reforge.js";
export * from "./rules/reactions.js";
export * from "./rules/silence.js";
export * from "./rules/bounce.js";
export * from "./rules/desynthesize.js";
export * from "./rules/symbols.js";
export * from "./rules/tokens.js";
export * from "./rules/targeting.js";
export * from "./rules/targets.js";
export * from "./rules/whileShowing.js";

export { ALL_CARDS, CARDS, getCard } from "./content/cards.js";
export {
  attributeLabel,
  formatEffectRegion,
  formatForgeLine,
  formatInspectEffectLines,
  formatMeterPlayCost,
  formatPlayCostHeader,
  formatPlayCostLine,
  formatRequirementBody,
  formatRequirementLine,
  formatSpendLine,
  formatTypeLine,
} from "./content/cardText.js";
export {
  ALL_CREATURES,
  CREATURES,
  getCreatureDefinition,
} from "./content/creatures.js";
export {
  basicAttackOf,
  formatAttackCost,
  formatAttackFuel,
  attackCostOf,
  formatAttackLine,
  specialAttackOf,
} from "./content/creatureText.js";
export {
  ALL_FACE_CARDS,
  BASIC_FACE_CARDS,
  FACE_CARDS,
  SPECIAL_FACE_CARDS,
  getFaceCard,
} from "./content/faces.js";

/**
 * Builtin loadouts are owned by `content/loadouts` (deck-designer). The
 * catalogue loaders above no longer re-export deck lists.
 */
export {
  AGGRO_DECK,
  AGGRO_SQUAD,
  ALL_BUILTIN_LOADOUTS,
  BURN_DECK,
  BURN_DECK_COUNTS,
  BURN_SQUAD,
  COMBO_MECHANICAL_DECK,
  COMBO_MECHANICAL_SQUAD,
  CONTROL_DECK,
  CONTROL_SQUAD,
  PROTOTYPE_DECK,
  PROTOTYPE_SQUAD,
  TAG_SKIRMISH_LOADOUT,
  TEMPO_DECK,
  TEMPO_DECK_COUNTS,
  TEMPO_LOADOUT,
  TEMPO_SQUAD,
} from "./content/loadouts/index.js";

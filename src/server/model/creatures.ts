import type { StandingTrigger } from "./cards.js";
import type { CardColor } from "./color.js";
import type { EffectDefinition } from "./effects.js";
import type { FighterTechniqueDefinition } from "./fighterTechniques.js";
import type {
  AttackId,
  CardInstanceId,
  CreatureDefinitionId,
  CreatureId,
  PlayerId,
} from "./ids.js";
import type { SymbolRequirement } from "./symbols.js";
import type { Technique } from "./techniques.js";

/** Bible §6: the frontline protects the back. */
export type BattlefieldPosition = "frontline" | "back";

/**
 * Creatures have no ATK/DEF. An attack is a named effect (plus optional
 * printed cost data left on the definition). Pile fuel gates were removed;
 * declare checks targeting, once-per-turn, and a resolvable `effect`.
 */
export interface AttackDefinition {
  readonly id: AttackId;
  readonly name: string;
  /** Basic vs Special as printed on the creature card. */
  readonly kind: "basic" | "special";
  /**
   * Printed `[Requires]` gate. Catalogue data only — not enforced.
   */
  readonly requires?: SymbolRequirement;
  /**
   * Printed `[Spend]`. Catalogue data only — not enforced.
   */
  readonly discards?: SymbolRequirement;
  /** Bible §6: Range lets an attack ignore the frontline restriction. */
  readonly range: boolean;
  /**
   * English rules text for the attack body (after the name), as printed. Kept
   * even when `effect` only models a subset of the clause.
   */
  readonly rulesText: string;
  /**
   * The subset the engine can resolve today. Absent means the attack prints
   * but cannot be declared yet.
   */
  readonly effect?: EffectDefinition;
  /**
   * Additional effects queued after the damage link (Arcane Burst draw, etc.).
   * Existing cards omit this.
   */
  readonly followUpEffects?: readonly EffectDefinition[];
  /**
   * Spec `028`. AND-gated on the showing technique of **this** fighter's
   * bound die. Omit on legacy pile-era attacks (no technique gate).
   */
  readonly requiredTechniques?: readonly Technique[];
}

export interface CreatureDefinition {
  readonly id: CreatureDefinitionId;
  readonly name: string;
  readonly life: number;
  /**
   * Colors this Fighter prints. At least one, unique. When this Fighter is
   * Active, a Technique that asks for no color uses these colors for the
   * first input. A hit ignores color.
   */
  readonly colors: readonly CardColor[];
  /**
   * Catalogue flag from the previous commander-win design. Unused for
   * match termination (no automatic win condition until the 3v3 design).
   */
  readonly legendary?: boolean;
  /** English passive text as printed under the art. Empty when none. */
  readonly passiveRulesText: string;
  /**
   * While this Fighter is Active, a Starter Strike that still lands on him
   * is halved, rounding down, on every turn he is Active. Extenders and
   * finishers are unchanged.
   */
  readonly halveStarterDamage?: boolean;
  /**
   * While this Fighter is Active, a Grappler Active Fighter's first starter
   * of the turn against him does not hit and does not enter combo. The next
   * starter hits. Each later turn asks again.
   */
  readonly grapplerStarterWhiff?: boolean;
  /**
   * Added once when this Fighter executes a grab face hit or a Technique.
   * A Technique whose primary face is a grab still adds this once. Omit
   * when the Fighter has no such bonus.
   */
  readonly executedGrabOrTechniqueBonus?: number;
  /**
   * When the opponent declares a light punch or light kick starter, this
   * Fighter's next sequence attack on the next turn deals this much extra
   * damage. A later qualifying starter refreshes the same amount. Omit
   * when the Fighter has no such punish.
   */
  readonly lightStarterPunish?: number;
  /**
   * When this Fighter is the aggressor's living Active Fighter, an opponent's
   * non-combat effect that would hand off the sequence starts a new one
   * instead, if a legal starter still exists. Spec `038`.
   */
  readonly restartSequenceAfterOpponentEnd?: boolean;
  /**
   * Data-driven standing passives (`010`). Prefer relation filters on shared
   * hooks over special-cased reducer branches.
   */
  readonly standingAbilities?: readonly StandingTrigger[];
  readonly attacks: readonly AttackDefinition[];
  /**
   * Fighting-game archetype id (spec `028`). Matched by
   * `CardDefinition.archetypeRestriction`.
   */
  readonly archetype?: string;
  /**
   * Assist payload while this fighter is Reserve (spec `028`). Empty / omit
   * means ASSIST is illegal (`CARD_HAS_NO_EFFECT`).
   */
  readonly assistEffects?: readonly EffectDefinition[];
  /** Player-facing Assist name. */
  readonly assistName?: string;
  readonly assistRulesText?: string;
  /**
   * Meter for Assist when this Fighter is not showing assist.
   * Omit to use `assistMeterCost`. Showing assist spends nothing. Spec `030`.
   */
  readonly exceptionalAssistMeter?: number;
  /**
   * Two-face Fighter moves (spec `029`). Distinct from attack
   * `requiredTechniques` (spec `028` toolkit gate).
   */
  readonly techniques?: readonly FighterTechniqueDefinition[];
}

export interface CreatureState {
  readonly id: CreatureId;
  readonly definitionId: CreatureDefinitionId;
  readonly ownerId: PlayerId;
  readonly position: BattlefieldPosition;
  /** Damage taken. Max life stays on the definition so it is never desynced. */
  readonly damage: number;
  readonly defeated: boolean;
  readonly attacksUsedThisCombat: number;
  /**
   * Extra attacks allowed this turn beyond `attacksPerCreaturePerCombat`
   * (Wild `[Frenzy]`). Cleared at end of turn.
   */
  readonly extraAttacksThisTurn: number;
  /** Each shield prevents 1 damage once, then is gone. Persists across turns. */
  readonly shields: number;
  /**
   * Remaining incoming **attacks** to cancel whole (spec `009`). Applied before
   * Shields. Unused remainder expires at end of turn by default
   * (`preventExpiry: "end-of-turn"`); `"none"` keeps charges until consumed.
   * Non-attack damage does not consume this.
   */
  readonly attackPreventCount: number;
  /**
   * Extra damage on this creature's next attack only (Varcolac passive). Cleared
   * when spent or at end of turn.
   */
  readonly nextAttackBonus: number;
  /**
   * Toxin counters. At the end of this creature's owner's turn, the creature
   * takes damage equal to its markers, then all markers are cleared. Soft-capped
   * by `GameRulesConfig.maxToxinMarkers` on apply.
   */
  readonly toxinMarkers: number;
  /** Equipment cards currently attached to this creature. */
  readonly equipmentIds: readonly CardInstanceId[];
  /**
   * Once-per-turn standing trigger keys spent this turn
   * (`equip:<id>:on-take-damage`, `creature:<id>:on-attack`, …). Cleared on
   * END_TURN.
   */
  readonly spentOncePerTurnTriggers: readonly string[];
  /**
   * `[Redirect N]` still waiting in this Chain. The next hit or Technique
   * Strike against another of this Fighter's allies moves up to this much
   * damage here, then the charge is spent. Cleared when that Chain ends.
   */
  readonly redirectDamageThisTurn: number;
  /**
   * Venom absorb: extra incoming damage on the next hit. Cleared when consumed
   * or at end of turn.
   */
  readonly nextIncomingDamageBonus: number;
  /**
   * `[Block N]` armed by a Response. The next hit deals this much less
   * (minimum 0), then the charge is spent. Cleared at end of turn if unused.
   */
  readonly nextIncomingDamageReduce?: number;
  /**
   * Adaptive Toxin: remaining markers this creature may still receive until its
   * owner's next turn starts. `null` / omitted = uncapped. Spec `013`.
   */
  readonly toxinReceiveCapRemaining?: number | null;
  /**
   * `[Silence]` expiry turn. Silenced while `GameState.turn < this`. Spec `022`.
   */
  readonly silenceExpiresOnTurn?: number;
  /**
   * Leftover. No longer read. A Moveset card adds a Technique on
   * `addedTechniques` instead of relaxing a printed one.
   */
  readonly enabledTechniqueIds?: readonly string[];
  /**
   * Techniques added by a Moveset card. Used like a printed Technique:
   * two different cards in your hand. One carries the primary face identity.
   * Spec `030`.
   */
  readonly addedTechniques?: readonly FighterTechniqueDefinition[];
  /**
   * `[Tag out]` with `preventTagIn`. This Fighter cannot be Tagged in
   * while `GameState.turn` is below this value. Stamped as `turn + 2`
   * when they leave, so the lock covers their controller's next turn
   * and ends when that turn ends. Assist and a KO replacement ignore it.
   */
  readonly tagInLockedUntilTurn?: number;
  /**
   * Spec `035`. This Fighter cannot declare a face action, a Technique, or a
   * hit Assist while `GameState.turn` equals this value. Absent means no ban.
   */
  readonly attackBannedOnTurn?: number;
  /**
   * One delayed sequence-attack bonus. `availableOnTurn` is the turn it
   * can be spent. `null` when none is armed.
   */
  readonly delayedAttackBonus: DelayedAttackBonus | null;
}

/** A punish stored until a later turn's next sequence attack. */
export interface DelayedAttackBonus {
  readonly amount: number;
  /** `GameState.turn` on which the next sequence attack may spend this. */
  readonly availableOnTurn: number;
}

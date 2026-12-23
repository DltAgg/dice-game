import type { CardDuration, CardInstance, CardModifyIntent } from "./cards.js";
import type { GameRulesConfig } from "./config.js";
import type { CreatureState } from "./creatures.js";
import type { DieState } from "./dice.js";
import type { Attribute } from "./attributes.js";
import type { EffectDefinition } from "./effects.js";
import type { LoggedEvent } from "./events.js";
import type {
  AttackId,
  CardInstanceId,
  CreatureId,
  DieId,
  EffectInstanceId,
  FaceCardId,
  MatchId,
  PlayerId,
  SymbolInstanceId,
} from "./ids.js";
import type { SymbolInstance, SymbolType } from "./symbols.js";
import type { PendingDecision } from "./pendingDecision.js";
import type {
  OffensiveStateName,
  PendingOffenseSettle,
  SequenceRole,
} from "./offensive.js";
import type { HitStrength, HitType } from "./hitClass.js";
import type { RngState } from "../rng/rng.js";

export type { PendingDecision };

/** Chain link kinds for the reaction stack (`008-reaction-chain`). */
export type ChainLinkKind =
  | "tactic-effect"
  | "ritual-place"
  | "ritual-activate"
  | "equip-attach"
  | "overload-attach"
  | "attack"
  | "combat-action";

/**
 * A waiting chain link. Bodies run only after both seats pass priority
 * (LILO). See `docs/specs/008-reaction-chain.md`.
 */
export interface ChainLink {
  readonly id: EffectInstanceId;
  readonly kind: ChainLinkKind;
  readonly controllerId: PlayerId;
  negated: boolean;
  readonly cardInstanceId: CardInstanceId | null;
  /** Effects for tactic-effect / ritual-activate links. */
  readonly effects: readonly EffectDefinition[];
  readonly sourceCreatureId: CreatureId | null;
  readonly declaredTargetCreatureId: CreatureId | null;
  /**
   * Sequence hits aim at the opponent's Active Fighter when this is omitted
   * or true. Shift sets false so the chosen Fighter stays the target.
   */
  readonly followsActive?: boolean;
  readonly equipTargetCreatureId: CreatureId | null;
  readonly overloadFaceCardId: FaceCardId | null;
  readonly attackerId: CreatureId | null;
  readonly attackId: AttackId | null;
  readonly attackTargetId: CreatureId | null;
  readonly attackEffect: EffectDefinition | null;
  /** Queued after `attackEffect` when the attack link conducts. */
  readonly attackFollowUpEffects: readonly EffectDefinition[];
  /** Used when finishing a ritual-activate link (exhaust vs GY). */
  readonly ritualDuration: CardDuration | null;
  /**
   * Sequence role for a `combat-action` link (spec `030`). Other kinds omit it.
   */
  readonly sequenceRole?: SequenceRole;
  /** Spent when a non-negated `combat-action` link conducts. */
  readonly meterCost?: number;
  /** Granted when a non-negated `combat-action` link conducts, after the spend. */
  readonly meterGain?: number;
  /**
   * Strength of a sequence hit. Conduct grants Meter from this, not from
   * `meterPerDamageDealt`. Kick and punch do not change that grant.
   */
  readonly hitStrength?: HitStrength;
  /** Kick or punch on a sequence hit. Paired with `hitStrength`. */
  readonly hitType?: HitType;
  /** Hand reaction that takes offensive control if it resolves (spec `030`). */
  readonly seizesOffense?: boolean;
  /** Spec `030`. Present on a Modify link. Applied when that link conducts. */
  readonly modify?: CardModifyIntent;
  /** Face or technique id used for the once-per-sequence check. */
  readonly sequenceActionId?: string;
  /** Face identity of the card that declared this hit or Technique primary. */
  readonly faceCardId?: FaceCardId;
  /** This action ends the offensive sequence and returns play to Open. */
  readonly endsSequence?: boolean;
  /** This action passes initiative. Not implied by ending the sequence. */
  readonly passesInitiative?: boolean;
  /** Set when the link is a Tag. Conducted by the shared chain. */
  readonly tagReserveId?: CreatureId;
  /** Set when the link is an Assist. Conducted by the shared chain. */
  readonly assistReserveId?: CreatureId;
  /**
   * Spec `035`. Set on the combat-action an EX card replaced. Conduct skips
   * that hit's Strike, its Meter spend, and its sequence-hit grant.
   */
  exReplaced?: boolean;
}

/**
 * Bible §16's turn flow. Two of its steps are not phases here:
 *
 * "Generate Symbols" involves no player decision, so it resolves inside
 * ROLL_DICE and appears in the log as its own events. "End Turn" is the
 * END_TURN action rather than a phase, because a phase offering exactly one
 * legal move is noise rather than a decision point.
 *
 * Turn phases are `roll` and `actions` only — banking happens during actions.
 * `ROLL_DICE` stays in `roll`. The active player may reroll their own dice
 * once; that reroll enters `actions`. Skipping the reroll is `ADVANCE_PHASE`.
 * Rolled pips, Shield absorb onto a creature, attacks, plays, forges, and
 * ready-ritual activates all share that actions window.
 * Unabsorbed pool symbols stay absorbable until used or the turn ends.
 * Rituals cannot activate during roll.
 */
export type TurnPhase = "roll" | "actions";

export const TURN_PHASE_ORDER: readonly TurnPhase[] = ["roll", "actions"];

export type MatchStatus = "in-progress" | "finished";
/**
 * SPDD §17 asks for an explicit resolution structure so that an effect which
 * spawns another effect does not recurse uncontrollably. Effects are pushed
 * here and drained in order before the player is offered another choice.
 */
export interface PendingEffect {
  readonly id: EffectInstanceId;
  readonly controllerId: PlayerId;
  readonly effect: EffectDefinition;
  readonly sourceCreatureId: CreatureId | null;
  readonly declaredTargetCreatureId: CreatureId | null;
  /** Set after choose-ritual / equipment / overload for `declared-*` targets. */
  readonly declaredTargetCardInstanceId: CardInstanceId | null;
  readonly sourceDieId: DieId | null;
  readonly sourceSlotIndex: number | null;
  /**
   * Card instance that originated this effect (tactic, ritual, overload, gear).
   * Null for face on-roll / on-absorb, attacks, and creature passives.
   */
  readonly sourceCardInstanceId: CardInstanceId | null;
  /** Attack damage only: skip this many Shield (spec `012`). */
  readonly ignoreShield: number;
  /**
   * True when this effect is the conducting attack’s Strike (or Blade Rain
   * split of that Strike). Attack-prevent consumes only then. Spec `009`.
   */
  readonly fromAttack: boolean;
  /**
   * True when this effect is Strike damage from a hit or Technique on the
   * Chain. `[Redirect N]` applies only then.
   */
  readonly chainAttack?: boolean;
  /**
   * Sequence role of the combat-action that queued this effect. Starter
   * damage against a Fighter who halves starters reads this.
   */
  readonly sequenceRole?: SequenceRole;
}

export interface PlayerState {
  readonly id: PlayerId;
  readonly creatureIds: readonly CreatureId[];
  readonly dieIds: readonly DieId[];
  /**
   * Face cards available to be forged onto a die — the in-match face pool of
   * bible §12. Built from the player's face deck at setup. A card is either
   * here or backing at least one installed physical face, never both.
   */
  readonly facePool: readonly FaceCardId[];
  /**
   * The tactics deck zones. `deck` is ordered top-first, so drawing takes from
   * the front. Shuffling happens once at setup off the seeded RNG.
   */
  readonly deck: readonly CardInstanceId[];
  readonly hand: readonly CardInstanceId[];
  /** The layouts call this the *cemitério*; it is the discard pile. */
  readonly graveyard: readonly CardInstanceId[];
  /** Equipment this player owns that is currently attached to a creature. */
  readonly equipment: readonly CardInstanceId[];
  /** Overload cards this player owns that are currently attached to a face. */
  readonly overload: readonly CardInstanceId[];
  /** Ritual cards this player owns that are waiting / ready on the engine field. */
  readonly ritual: readonly CardInstanceId[];
  /**
   * Player-scoped once-per-turn keys (Adrenaline reroll, etc.). Cleared on END_TURN.
   */
  readonly spentOncePerTurnKeys: readonly string[];
  /**
   * Tactic Overcharge pips keyed by face card (spec `021`). One entry per
   * spent hand card, in spend order. Shared across copies on this player's
   * dice. Cleared when the last owned copy leaves.
   */
  readonly overchargeByFace: Readonly<Record<string, readonly Attribute[]>>;
  /** Spec `028`. Living Active fighter; Reserve is the other squad members. */
  readonly activeCreatureId: CreatureId;
  /** Spec `028`. Combat momentum; clamped to `meterCap`. */
  readonly meter: number;
  /** Spec `028`. Successful Active `ATTACK` declares this combat. */
  readonly comboCount: number;
}

export interface GameState {
  readonly matchId: MatchId;
  readonly status: MatchStatus;
  readonly turn: number;
  readonly phase: TurnPhase;
  readonly activePlayerId: PlayerId;
  readonly playerOrder: readonly [PlayerId, PlayerId];

  readonly players: Readonly<Record<string, PlayerState>>;
  readonly creatures: Readonly<Record<string, CreatureState>>;
  readonly dice: Readonly<Record<string, DieState>>;
  readonly symbols: Readonly<Record<string, SymbolInstance>>;
  readonly cards: Readonly<Record<string, CardInstance>>;

  /**
   * Immediate effect drain while a chain link is conducting (search/discard
   * pauses live here). Separate from `chainStack`.
   */
  readonly resolutionStack: readonly PendingEffect[];
  /** Waiting reaction-chain links (LILO). Spec `008`. */
  readonly chainStack: readonly ChainLink[];
  /**
   * Set while an effect needs a player choice, or while a reaction window is
   * open. Resolution resumes after the matching resolve / Pass action.
   */
  readonly pendingDecision: PendingDecision | null;
  /**
   * Extra damage on the next attack this turn (Crush and similar). Keyed by
   * player id; cleared at end of turn.
   */
  readonly attackBonusThisTurn: Readonly<Record<string, number>>;
  /**
   * Toxic Blessing and similar: this player's attacks apply this many Toxin
   * markers to the attack target. Cleared at end of turn.
   */
  readonly attackToxinThisTurn: Readonly<Record<string, number>>;
  /**
   * Glimmer and similar: next time this player prevents damage, draw this many
   * cards, then clear. Spec `009`.
   */
  readonly preventDrawArmed: Readonly<Record<string, number>>;
  /** Controller's attacks this turn ignore this many Shield (Rust). */
  readonly ignoreShieldThisTurn: Readonly<Record<string, number>>;
  /** Next FORGE_CARD this turn costs this much less (Gear absorb). */
  readonly forgeDiscountThisTurn: Readonly<Record<string, number>>;
  /**
   * True after this player’s first synthetic `FORGE_CARD` this turn. Natural
   * forge and `forge-faces` do not set it. Cleared on `END_TURN`.
   */
  readonly syntheticForgedThisTurn: Readonly<Record<string, boolean>>;
  /**
   * Next PLAY_CARD this turn costs this much less (On roll `[Discount]`, not
   * forge). Consumed on the next header spend; cleared at end of turn.
   */
  readonly playCostDiscountThisTurn: Readonly<Record<string, number>>;
  /**
   * One-shot Resonance / Catalyst wildcards. Consumed when they cover shortfall
   * on a `[Requires]` / Active-when gate or a `[Spend]` burn this turn.
   */
  readonly requirementWildcardsThisTurn: Readonly<
    Record<string, readonly { readonly fromSymbol?: SymbolType }[]>
  >;
  /** Blade Rain: next attack this turn splits its damage. */
  readonly bladeRainArmed: Readonly<Record<string, boolean>>;
  /**
   * Faces that showed during the last shared `ROLL_DICE` this turn (both
   * seats; Catalyst absorb). Cleared on `END_TURN` / next roll. Spec `013`.
   */
  readonly facesAppearedThisRoll: readonly {
    readonly dieId: DieId;
    readonly slotIndex: number;
    readonly faceCardId: FaceCardId;
  }[];
  /**
   * Overcharge absorb: next face-sourced effect (`sourceDieId` set) resolves
   * twice. Spec `013`.
   */
  readonly resolveNextFaceEffectTwice: Readonly<Record<string, boolean>>;
  /**
   * Banked symbol ids from this shared `ROLL_DICE` (either owner) whose
   * on-absorb triggers wait for on-roll effects (and choices) to finish first.
   */
  readonly rollBankQueue: readonly SymbolInstanceId[];
  /**
   * Seat currently applying offensive pressure (spec `030`). Starts as the
   * turn owner; a seizing reaction can move it. Not `activePlayerId`.
   */
  readonly aggressorPlayerId: PlayerId;
  /** `open` when no sequence is in progress; `combo` while one is. Not a turn phase. */
  readonly offensiveState: OffensiveStateName;
  /** Action ids already used in this sequence. An opponent end can keep them. */
  readonly usedSequenceActionIds: readonly string[];
  /** True after the opening roll, until the phase becomes `actions`. */
  readonly rerollAvailable: boolean;
  /** True after the first Act action that is not the opening reroll or Tag. */
  readonly actEngaged: boolean;
  /**
   * Controller of a seize that resolved while a `combat-action` link was
   * still waiting. Cleared when that action settles.
   */
  readonly offenseSeizedBy: PlayerId | null;
  /**
   * Set when a `combat-action` body pauses on a player choice. Settled once
   * that choice and the chain are idle.
   */
  readonly pendingOffenseSettle: PendingOffenseSettle | null;
  /**
   * A resolved, non-negated link asked to end the sequence. Applied once the
   * chain is idle. Ending the sequence passes the turn.
   */
  readonly endSequenceAfterChain: boolean;
  /**
   * Spec `035`. Extra actions phases queued by a resolved EX body. A sequence
   * handoff spends one. `END_TURN` does not.
   */
  readonly extraActionPhases: number;
  readonly winner: PlayerId | null;
  readonly log: readonly LoggedEvent[];

  /** Carried in state so a match replays identically from its action log. */
  readonly rng: RngState;
  /** Carried in state so a replay is not affected by later balance changes. */
  readonly config: GameRulesConfig;
  /** Deterministic source of instance ids; the engine never calls nanoid. */
  readonly nextInstanceSeq: number;
}

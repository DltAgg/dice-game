import type { EffectDefinition } from "./effects.js";
import type { FighterTechniqueDefinition } from "./fighterTechniques.js";
import type { HitStrength, HitType } from "./hitClass.js";
import type {
  CardId,
  CardInstanceId,
  CreatureDefinitionId,
  CreatureId,
  DieId,
  FaceCardId,
  PlayerId,
} from "./ids.js";
import type { SequenceRole } from "./offensive.js";
import type { SymbolRequirement, SymbolType } from "./symbols.js";

/**
 * The card model, taken from the `Tactics card layout` template in the Card
 * layouts Figma file. See docs/specs/002-card-layer.md for the grammar and the
 * translated catalogue.
 *
 * The shape every card shares:
 *
 *   Name                                  ⟨cost⟩
 *   [Type / … / Attribute]
 *   [Forge] N face [Natural|Synthetic] [Attribute] on your die
 *   or
 *   ⟨effect⟩
 *
 * The **or** is the whole design. Play, forge, or Overcharge — never two on
 * the same use (bible §19–20). The forge half may include optional one-shot
 * bonus effects that fire only on `FORGE_CARD`; they do not run if you play.
 */

/**
 * The only two hand-card kinds (spec `030`). Equipment, overload, and ritual
 * are board regions on the card, not types.
 */
export type CardType = "modify" | "response";

/**
 * Type-line modifiers after the main kind. A ritual region still uses these
 * (`continuous` stays, `reaction` can answer from the field).
 */
export type CardSubtype =
  /** Retired ritual subtype. Leftover copies still leave for GY after activation. */
  | "instant"
  /** Stays in play after activation (rituals); exhausts until the owner's next turn. */
  | "continuous"
  /**
   * May respond from the field in a reaction window; stays and exhausts
   * (once per turn) like continuous.
   */
  | "reaction"
  /**
   * Deckbuilding cap tag. It does not change ritual duration, reaction
   * legality, chain behavior, or where the card goes. A card whose only
   * subtype is combat resolves like a card with subtypes [].
   */
  | "combat"
  /**
   * Replaces a qualifying sequence hit from the priority that declaration
   * already gave the player. Spec `035`. Not a card type and not a bracket.
   */
  | "ex";

/**
 * How a Ritual behaves after activation. Derived from subtypes: `continuous`
 * or `reaction` → stay/exhaust; leftover `instant` → GY. Kept as its own alias
 * because the resolution chain stores it.
 */
export type CardDuration = "instant" | "continuous";

/**
 * How a Ritual sits on the engine field. Preparing is tapped, ready is
 * untapped, exhausted is diagonal (once-per-turn already used this turn).
 */
export type RitualOrientation = "preparing" | "ready" | "exhausted";

/** Which die a forge acts on. */
export type ForgeTarget = "own-die" | "opponent-die";

/**
 * The forge region. Forging replaces the face card backing a physical slot.
 * The player names the face. There is no face kind and no attribute.
 */
export interface ForgeRegion {
  readonly faces: number;
  readonly target: ForgeTarget;
  /**
   * Optional one-shot effects that fire only on `FORGE_CARD` after a successful
   * install. Play still uses `effect` / equipment / overload / ritual. Absent
   * or empty = forge installs only (legacy).
   */
  readonly effects?: readonly EffectDefinition[];
  /**
   * Extra print after the generated `[Forge] …` line (e.g. `[Empower 1].`).
   * Player-facing; `effects` is engine authority. Omit when there is no bonus.
   */
  readonly rulesText?: string;
}

/**
 * The effect region. `requires` is the `[Requires: …]` hold-gate vs the
 * owner's attribute pile (must hold; not spent). Resonance wildcards may cover
 * shortfall. Header `[Spend]` is `playCost` (`payHeaderCost`); `[Discount]`
 * never reduces this gate. Forge does not check `effect.requires`.
 *
 * Rituals print `[Active when: …]` for `ritual.activeWhen` and `[Spend: …]`
 * for `ritual.spend`. Attack `[Requires: …]` is the same kind of gate on
 * `AttackDefinition.requires`. Extra burn that is not a gate belongs in
 * `playCost` / attack `discards` / `ritual.spend`. Any of these maps may
 * include `any` generic pips (`{ arcane: 1, any: 2 }`).
 */
export interface EffectRegion {
  readonly requires?: SymbolRequirement;
  readonly effects: readonly EffectDefinition[];
}

/**
 * Standing abilities granted while attached / while a passive or continuous
 * ritual is eligible. Closed union of what the reducer honours (`010`).
 *
 * Prefer shared events + relation filters over coupled types
 * (`on-ally-attack`, `on-opponent-roll-symbol`). See
 * `.cursor/skills/implement-hooks/SKILL.md`.
 */
export type CreatureRelation = "self" | "ally" | "ally-other" | "any";
export type PlayerRelation = "controller" | "opponent" | "any";

export type StandingTrigger =
  /**
   * Adds to attack damage the bearer deals. Optional `attackKinds` (War Axe:
   * Basic only).
   */
  {
      readonly type: "attack-damage-bonus";
      readonly amount: number;
      readonly attackKinds?: readonly ("basic" | "special")[];
      /**
       * Who receives the bonus. Default `self` (gear on the attacker).
       * `left-ally`: the previous living creature in the owner's `creatureIds`
       * (War Banner).
       */
      readonly bearerRelation?: "self" | "left-ally";
    }
  /**
   * Reduce PLAY_CARD / ritual place / equip / overload pile cost (not FORGE).
   * Min cost 0. `oncePerTurn` spends a host key on the first matching play.
   */
  | {
      readonly type: "play-cost-discount";
      readonly amount: number;
      readonly oncePerTurn?: boolean;
      readonly cardTypes?: readonly CardType[];
      readonly subtypes?: readonly CardSubtype[];
    }
  /** Attacker ignores this many Shield on the attack target (War Minotaur). */
  | {
      readonly type: "ignore-shield";
      readonly amount: number;
    }
  /** After the bearer deals HP damage (Venomous Fangs, Blade of Serene Light). */
  | {
      readonly type: "on-deal-damage";
      readonly effects: readonly EffectDefinition[];
    }
  /**
   * After a toxin tick deals HP damage. Default `damagedOwner: "controller"`
   * (Toxic Heart — an ally of the filter owner took the tick). Burn listeners
   * use `"opponent"` so enemy ticks apply extra markers / damage.
   * `declared-target` is the damaged creature.
   */
  | {
      readonly type: "on-toxin-damage";
      readonly damagedOwner?: PlayerRelation;
      readonly effects: readonly EffectDefinition[];
    }
  /**
   * When a player's turn begins (`finishTurn` after the incoming holder is
   * set). Toxin now ticks at end of the previous owner's turn, not here.
   * Filter whose turn with `whoseTurn` (default `controller`). Do not queue
   * `choose-*` effects — the incoming player is already active; auto selectors
   * only (`most-damaged-enemy`, `source-creature`).
   */
  | {
      readonly type: "on-turn-start";
      readonly whoseTurn?: PlayerRelation;
      readonly effects: readonly EffectDefinition[];
    }
  /**
   * When a player rolls a die showing this symbol. Filter whose roll with
   * `rollingPlayer` (default `controller` — Black Plague).
   */
  | {
      readonly type: "on-roll-symbol";
      readonly symbol: SymbolType;
      readonly rollingPlayer?: PlayerRelation;
      readonly effects: readonly EffectDefinition[];
    }
  /**
   * When a pip is banked into the owner's pile or Shield is granted on absorb.
   * Default absorber is the host (`self`). Optional `symbols` filter; omit
   * to fire on any absorb. `oncePerTurn` spends a host key.
   */
  | {
      readonly type: "on-absorb";
      readonly symbols?: readonly SymbolType[];
      readonly absorberRelation?: CreatureRelation;
      readonly oncePerTurn?: boolean;
      readonly effects: readonly EffectDefinition[];
    }
  /**
   * When a creature declares an attack. Default attacker is the host (`self`).
   * Optional `attackKinds` / `oncePerTurn`.
   */
  | {
      readonly type: "on-attack";
      readonly attackKinds?: readonly ("basic" | "special")[];
      readonly attackerRelation?: CreatureRelation;
      readonly oncePerTurn?: boolean;
      readonly effects: readonly EffectDefinition[];
    }
  /**
   * Incoming damage on the host. `[Reduce N]` is `reduceBy`: applies inside
   * `dealDamage` before prevent/Shields; optional `effects` queue after HP is dealt.
   */
  | {
      readonly type: "on-take-damage";
      readonly reduceBy?: number;
      readonly oncePerTurn?: boolean;
      readonly effects?: readonly EffectDefinition[];
    }
  /** When a player discards cards. Default `discardingPlayer: "controller"`. */
  | {
      readonly type: "on-discard";
      readonly discardingPlayer?: PlayerRelation;
      readonly effects: readonly EffectDefinition[];
    }
  /**
   * When a creature changes battlefield position (ally swap / reposition).
   * Default `creatureRelation: "self"` (the host moved). Enemy push is banned.
   */
  | {
      readonly type: "on-change-position";
      readonly creatureRelation?: CreatureRelation;
      readonly effects: readonly EffectDefinition[];
    };

/** @deprecated Use `StandingTrigger` — alias kept for existing imports. */
export type EquipmentAbility = StandingTrigger;

/**
 * How the card attaches. Present on Equipment cards; its presence is what
 * makes PLAY_CARD install the card rather than resolve `effect`.
 */
export interface EquipmentRegion {
  /** Black Plague can sit on an opposing creature; most equipment cannot. */
  readonly mayTargetOpponent: boolean;
  readonly abilities: readonly EquipmentAbility[];
}

/**
 * Overload attachment. Present on playable Overloads; its presence is what
 * makes PLAY_CARD install onto a face card rather than resolve as a one-shot.
 */
export interface OverloadRegion {
  /** When set, only faces producing these symbols may host the overload. */
  readonly faceSymbols?: readonly SymbolType[];
  /** Fired when any die face showing this face card is rolled. */
  readonly onRoll: readonly EffectDefinition[];
  /**
   * Fired when a symbol is absorbed from a die showing this face card
   * (Mutant Spores, Wild Echo). Omit or leave empty when deferred.
   */
  readonly onAbsorb?: readonly EffectDefinition[];
}

/**
 * Ritual field presence. Present on playable Rituals; PLAY_CARD places the card
 * onto the engine area in `preparing`, and ACTIVATE_RITUAL fires the effects
 * once the orientation is `ready`.
 */
export interface RitualRegion {
  /**
   * One-time unlock vs the owner's attribute pile (spec `016`). When met (or
   * absent), the ritual becomes `ready` and does not return to `preparing` when
   * the pile changes unless an effect says so. Absent when the print has no
   * `[Active when: …]` (e.g. Paradox) — ready on place.
   */
  readonly activeWhen?: SymbolRequirement;
  /**
   * Optional pile burn on `ACTIVATE_RITUAL` (printed `[Spend: …]`). Does not
   * apply to standing-only fire while ready.
   */
  readonly spend?: SymbolRequirement;
  readonly effects: readonly EffectDefinition[];
  /**
   * Standing triggers while this continuous ritual is `ready` on the field
   * (Abyssal Sacrifice, Serrated Stinger). Instant leftover and reaction
   * rituals ignore — reaction stays/exhausts for activate, not standing fire.
   * Standing fire does not spend Active-when / Spend or exhaust the ritual.
   */
  readonly standingAbilities?: readonly StandingTrigger[];
}

export interface CardDefinition {
  readonly id: CardId;
  readonly name: string;
  /**
   * Leftover pile header. Not the cost a player pays to play the card.
   * The play cost is Meter (`meterPlayCost`).
   */
  readonly playCost?: SymbolRequirement;
  readonly type: CardType;
  readonly subtypes: readonly CardSubtype[];
  readonly forge: ForgeRegion;
  /**
   * Tags that satisfy face forge restrictions (e.g. `"echo"` for Arcane Echo).
   */
  readonly forgeTags?: readonly "echo"[];
  /**
   * English rules text for the effect region, as printed below "or". Taken from
   * the Figma layouts after translation. Empty string means the layout's
   * "Não possui" — the card forges and does nothing else.
   *
   * Kept as prose rather than derived from `effect`, because most of the
   * catalogue names vocabulary the engine cannot express yet and the printed
   * wording is the authority the UI must follow.
   */
  readonly rulesText: string;
  /**
   * Instant / reaction one-shot effect region. Absent while unimplemented, or
   * when the card's only playable region is equipment / overload / ritual / forge.
   */
  readonly effect?: EffectRegion;
  /** Present when playing this card attaches it to a creature. */
  readonly equipment?: EquipmentRegion;
  /** Present when playing this card attaches it to a face card. */
  readonly overload?: OverloadRegion;
  /** Present when playing this card places it in the ritual zone. */
  readonly ritual?: RitualRegion;
  /**
   * Spec `028`. Legal to play only if this definition is in your squad and
   * living.
   */
  readonly fighterRestriction?: CreatureDefinitionId;
  /** Spec `035`. Present on an EX card. The hit this card may replace. */
  readonly exGate?: ExGate;
  /** Spec `035`. Chain-attack Strike when the EX body resolves. */
  readonly exStrike?: number;
  /** Spec `035`. Forced rerolls after that Strike. */
  readonly exReroll?: ExReroll;
  /** Spec `035`. When the body resolves, that Fighter cannot attack on turn + 2. */
  readonly exAttackBan?: boolean;
  /** Spec `035`. When the body resolves, queue one extra actions phase. */
  readonly exExtraActionPhase?: boolean;
  /**
   * Spec `028`. Legal if any living squad fighter's `archetype` matches.
   */
  readonly archetypeRestriction?: string;
  /**
   * Meter spent on every play. Part of the play cost. Omit = 0.
   */
  readonly meterCost?: number;
  /**
   * Spec `030`. When this hand reaction resolves and a combat-action link is
   * still waiting, this player becomes the Aggressor. Does not cancel damage.
   */
  readonly seizesOffense?: boolean;
  /**
   * Spec `030`. When this chain link resolves and was not negated, the
   * sequence ends. Ending the sequence passes the turn.
   */
  readonly endsSequence?: boolean;
  /**
   * What a Modify rewrites. Omit when the Modify is an effect, attachment,
   * or ritual rather than a die, roll, moveset, target, or tag change.
   */
  readonly modifySubject?: ModifySubject;
  /**
   * Spec `030`. The Technique a Moveset card adds to one of your living
   * Fighters, Active or Reserve. Printed Techniques stay usable without
   * this card. The Technique is still used only while that Fighter is Active.
   */
  readonly addedTechnique?: FighterTechniqueDefinition;
  /**
   * Spec `030`. `[Replace]` writes this face onto the chosen slot of that
   * Fighter's die for the rest of the match.
   */
  readonly replaceFaceId?: FaceCardId;
  /**
   * Spent only for exceptional mode. Normal mode does not spend it.
   * When every legal play is that mode (a Tag Modify), this is the
   * card's play cost. A card that can also be played for free keeps
   * this as a mode cost. Spec `030`.
   */
  readonly exceptionalMeterCost?: number;
  /**
   * Spec `030`. Omit to derive it: equipment, overload, and continuous
   * rituals are persistent. Everything else is one-shot.
   */
  readonly lifecycle?: CardLifecycle;
  /**
   * One-shot only. Where the card sits after it resolves. Omit to discard
   * it (graveyard). Not a separate lifecycle.
   */
  readonly afterResolveZone?: CardZone;
  /**
   * Combat traits used when this card is played as a hit or as a Technique
   * input. A hit's Strike comes from strength: light 1, medium 2, heavy 4.
   */
  readonly hitStrength?: HitStrength;
  readonly hitType?: HitType;
  readonly sequenceRole?: SequenceRole;
  /**
   * Face identity this card carries for Technique primaries, grab, and
   * secondary bonuses. The face catalogue still owns name, type, and
   * secondary effects.
   */
  readonly faceCardId?: FaceCardId;
}

/** Spec `030`. One-shot discards after resolution. Persistent stays in play. */
export type CardLifecycle = "one-shot" | "persistent";

/**
 * What a Modify acts on. Not a separate card type.
 * `roll` changes the showing face. `die` writes a slot permanently.
 */
export type ModifySubject = "roll" | "die" | "moveset" | "target" | "tag";

/**
 * Spec `035`. The sequence hit an EX card may replace. Strength is optional:
 * when it is omitted, any strength of that role and strike matches.
 */
export interface ExGate {
  readonly sequenceRole: SequenceRole;
  readonly hitType: HitType;
  readonly hitStrength?: HitStrength;
}

/**
 * Spec `035`. Forced rerolls after the EX Strike. `times` is sequential.
 * `strikePer` is chain-attack damage once per result whose face id equals
 * `strikePerFaceId`.
 */
export interface ExReroll {
  readonly scope: "restricted-fighter" | "controller";
  readonly times: number;
  readonly strikePerFaceId?: FaceCardId;
  readonly strikePer?: number;
}

/** Chosen when a Modify is declared. Conduct reads this off the Chain link. */
export interface CardModifyIntent {
  readonly subject: ModifySubject;
  readonly dieId: DieId | null;
  readonly slotIndex: number | null;
  readonly faceCardId: FaceCardId | null;
  readonly techniqueId: string | null;
  /** Hand card whose face identity is rewritten. */
  readonly rewriteCardInstanceId?: CardInstanceId | null;
}

/**
 * Where a card instance sits. `equipment`, `overload` and `ritual` are board
 * zones: the card is attached or waiting on the field, not sitting in a pile.
 */
export type CardZone = "deck" | "hand" | "graveyard" | "equipment" | "overload" | "ritual";

export interface CardInstance {
  readonly id: CardInstanceId;
  readonly cardId: CardId;
  readonly ownerId: PlayerId;
  readonly zone: CardZone;
  /** Set only while `zone === "equipment"`. */
  readonly attachedToCreatureId: CreatureId | null;
  /**
   * Set only while `zone === "overload"`. The overload sits on this face card;
   * every die face that references it will fire the overload when rolled.
   */
  readonly attachedToFaceCardId: FaceCardId | null;
  /** Set only while `zone === "ritual"`. */
  readonly ritualOrientation: RitualOrientation | null;
  /**
   * `[Silence]` expiry turn while in zone `ritual`. Silenced while
   * `GameState.turn < this`. Spec `022`.
   */
  readonly silenceExpiresOnTurn?: number;
  /**
   * Face identity written onto this instance by Replace, Choose face, or
   * Reforge. Omit to use the definition's `faceCardId`.
   */
  readonly combatFaceCardId?: FaceCardId;
}

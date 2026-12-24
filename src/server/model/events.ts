import type { GameError } from "./errors.js";
import type {
  AttackId,
  CardId,
  CardInstanceId,
  CreatureId,
  DieId,
  EffectInstanceId,
  FaceCardId,
  PlayerId,
  SymbolInstanceId,
} from "./ids.js";
import type { Attribute } from "./attributes.js";
import type { CardType } from "./cards.js";
import type { CreatureChoiceFilter } from "./effects.js";
import type { BounceHost, BounceHostChoice, SilenceHost, SilenceHostChoice } from "./targeting.js";
import type { SymbolRequirement, SymbolType } from "./symbols.js";
import type { ChainLinkKind, TurnPhase } from "./state.js";
import type { OffensiveStateName } from "./offensive.js";

/**
 * The event log is the seam reactions and triggered abilities will hang off
 * (SPDD §25). Building it now costs nothing and means the card layer will not
 * need the reducer rewritten to notice that something happened.
 *
 * Rejected actions never appear here: an illegal action leaves state untouched
 * (SPDD §35), so it cannot append to the log either. The error is returned.
 */
export type GameEvent =
  | { readonly type: "match-started"; readonly firstPlayerId: PlayerId }
  | { readonly type: "turn-started"; readonly turn: number; readonly playerId: PlayerId }
  | { readonly type: "phase-entered"; readonly phase: TurnPhase }
  | {
      readonly type: "die-rolled";
      readonly dieId: DieId;
      readonly slotIndex: number;
      /** First inherent pip, when the face yields any. */
      readonly symbol?: SymbolType;
    }
  | {
      readonly type: "die-skipped";
      readonly dieId: DieId;
      readonly reason: "stunned" | "retained";
    }
  | {
      readonly type: "die-retained";
      readonly dieId: DieId;
      readonly playerId: PlayerId;
    }
  | {
      readonly type: "die-released";
      readonly dieId: DieId;
      readonly playerId: PlayerId;
    }
  | {
      readonly type: "symbol-generated";
      readonly symbolId: SymbolInstanceId;
      readonly symbol: SymbolType;
      readonly ownerId: PlayerId;
      readonly source: "roll" | "effect";
    }
  | {
      readonly type: "symbol-absorbed";
      readonly symbolId: SymbolInstanceId;
      readonly playerId: PlayerId;
      /** Set when absorbing Shield onto a creature; null for attribute pile bank. */
      readonly creatureId: CreatureId | null;
    }
  | {
      readonly type: "symbols-consumed";
      readonly symbolIds: readonly SymbolInstanceId[];
      readonly reason: "card-requires";
    }
  | { readonly type: "symbols-expired"; readonly symbolIds: readonly SymbolInstanceId[] }
  | {
      readonly type: "effect-resolved";
      readonly effectId: EffectInstanceId;
      readonly effectType: string;
    }
  | {
      readonly type: "attack-declared";
      readonly attackerId: CreatureId;
      readonly attackId: AttackId;
      readonly targetId: CreatureId;
    }
  /** Wild `[Frenzy]`: raises that creature’s attack allowance this turn. */
  | {
      readonly type: "extra-attacks-granted";
      readonly creatureId: CreatureId;
      readonly amount: number;
    }
  | {
      readonly type: "damage-dealt";
      readonly creatureId: CreatureId;
      readonly amount: number;
    }
  | { readonly type: "creature-healed"; readonly creatureId: CreatureId; readonly amount: number }
  | {
      readonly type: "life-drained";
      readonly fromCreatureId: CreatureId;
      readonly toCreatureId: CreatureId;
      readonly amount: number;
    }
  | { readonly type: "creature-defeated"; readonly creatureId: CreatureId }
  | {
      readonly type: "tag-switched";
      readonly playerId: PlayerId;
      readonly fromCreatureId: CreatureId;
      readonly toCreatureId: CreatureId;
    }
  | {
      readonly type: "assist-declared";
      readonly playerId: PlayerId;
      readonly reserveCreatureId: CreatureId;
    }
  | {
      readonly type: "card-hit-used";
      readonly playerId: PlayerId;
      readonly creatureId: CreatureId;
      readonly cardInstanceId: CardInstanceId;
      readonly faceCardId: FaceCardId;
    }
  | {
      readonly type: "face-used";
      readonly playerId: PlayerId;
      readonly creatureId: CreatureId;
      readonly dieId: DieId;
      readonly faceCardId: FaceCardId;
    }
  | {
      readonly type: "technique-used";
      readonly playerId: PlayerId;
      readonly creatureId: CreatureId;
      readonly techniqueId: string;
      readonly primaryCardInstanceId?: CardInstanceId;
      readonly secondaryCardInstanceId?: CardInstanceId;
      readonly primaryDieId?: DieId;
      readonly secondaryDieId?: DieId;
      readonly primaryFaceCardId: FaceCardId;
      readonly secondaryFaceCardId: FaceCardId;
    }
  | {
      readonly type: "offensive-state-changed";
      readonly offensiveState: OffensiveStateName;
      readonly aggressorPlayerId: PlayerId;
    }
  | { readonly type: "offense-seized"; readonly playerId: PlayerId }
  | {
      readonly type: "meter-changed";
      readonly playerId: PlayerId;
      readonly delta: number;
      readonly meter: number;
    }
  | {
      readonly type: "combo-changed";
      readonly playerId: PlayerId;
      readonly comboCount: number;
    }
  | {
      readonly type: "attribute-token-gained";
      readonly playerId: PlayerId;
      readonly attribute: Attribute;
      readonly amount: number;
    }
  | {
      readonly type: "attribute-tokens-discarded";
      readonly playerId: PlayerId;
      /** Attacking creature when the burn is an attack discard; omit otherwise. */
      readonly creatureId?: CreatureId;
      readonly discarded: SymbolRequirement;
    }
  | {
      readonly type: "attribute-tokens-moved";
      readonly fromPlayerId: PlayerId;
      readonly toPlayerId: PlayerId;
      readonly tokens: SymbolRequirement;
      readonly copy: boolean;
    }
  | {
      readonly type: "attribute-tokens-drained";
      readonly fromPlayerId: PlayerId;
      readonly toPlayerId: PlayerId;
      readonly drained: SymbolRequirement;
      /** Creature named as the targeting context (choose-enemy). */
      readonly creatureId?: CreatureId;
    }
  | {
      readonly type: "cards-milled";
      readonly playerId: PlayerId;
      readonly cardInstanceIds: readonly CardInstanceId[];
    }
  | { readonly type: "shield-gained"; readonly creatureId: CreatureId; readonly amount: number }
  | {
      readonly type: "shield-removed";
      readonly creatureId: CreatureId;
      readonly amount: number;
      readonly shieldsRemaining: number;
    }
  | {
      readonly type: "damage-prevented";
      readonly creatureId: CreatureId;
      readonly amount: number;
      readonly shieldsRemaining: number;
      /** What absorbed the damage. Spec `009` distinguishes attack-prevent vs shield. */
      readonly source: "attack-prevent" | "shield" | "effect";
    }
  | {
      readonly type: "card-drawn";
      readonly playerId: PlayerId;
      readonly cardInstanceId: CardInstanceId;
    }
  /** Logged instead of a draw when the deck is empty; §37 makes this harmless. */
  | { readonly type: "deck-empty"; readonly playerId: PlayerId }
  | {
      readonly type: "card-discarded";
      readonly playerId: PlayerId;
      readonly cardInstanceId: CardInstanceId;
    }
  | {
      readonly type: "card-played";
      readonly playerId: PlayerId;
      readonly cardInstanceId: CardInstanceId;
      readonly cardId: CardId;
    }
  | {
      readonly type: "equipment-attached";
      readonly cardInstanceId: CardInstanceId;
      readonly creatureId: CreatureId;
    }
  | {
      readonly type: "equipment-destroyed";
      readonly cardInstanceId: CardInstanceId;
      readonly creatureId: CreatureId;
    }
  | {
      readonly type: "overload-attached";
      readonly cardInstanceId: CardInstanceId;
      readonly faceCardId: FaceCardId;
      readonly playerId: PlayerId;
    }
  | {
      readonly type: "overload-detached";
      readonly cardInstanceId: CardInstanceId;
      readonly faceCardId: FaceCardId;
      readonly playerId: PlayerId;
    }
  | {
      readonly type: "ritual-placed";
      readonly cardInstanceId: CardInstanceId;
      readonly playerId: PlayerId;
    }
  | {
      readonly type: "ritual-orientation-changed";
      readonly cardInstanceId: CardInstanceId;
      readonly orientation: "preparing" | "ready" | "exhausted";
    }
  | {
      readonly type: "ritual-activated";
      readonly cardInstanceId: CardInstanceId;
      readonly playerId: PlayerId;
    }
  | {
      readonly type: "toxin-applied";
      readonly creatureId: CreatureId;
      readonly amount: number;
      readonly total: number;
    }
  | {
      readonly type: "toxin-tick";
      readonly creatureId: CreatureId;
      readonly amount: number;
    }
  | {
      readonly type: "search-started";
      readonly playerId: PlayerId;
      readonly amount: number;
      readonly filter: readonly CardType[] | "graveyard";
    }
  | {
      readonly type: "search-resolved";
      readonly playerId: PlayerId;
      readonly cardInstanceIds: readonly CardInstanceId[];
    }
  | {
      readonly type: "discard-started";
      readonly playerId: PlayerId;
      readonly amount: number;
    }
  | {
      readonly type: "discard-resolved";
      readonly playerId: PlayerId;
      readonly cardInstanceIds: readonly CardInstanceId[];
    }
  | {
      readonly type: "choose-creature-started";
      readonly playerId: PlayerId;
      readonly filter: CreatureChoiceFilter;
    }
  | {
      readonly type: "choose-creature-resolved";
      readonly playerId: PlayerId;
      readonly creatureId: CreatureId | null;
    }
  | {
      readonly type: "choose-ritual-started";
      readonly playerId: PlayerId;
      readonly filter: "opponent";
    }
  | {
      readonly type: "choose-ritual-resolved";
      readonly playerId: PlayerId;
      readonly cardInstanceId: CardInstanceId;
    }
  | {
      readonly type: "choose-equipment-started";
      readonly playerId: PlayerId;
      readonly creatureId?: CreatureId;
      readonly filter?: "opponent";
    }
  | {
      readonly type: "choose-equipment-resolved";
      readonly playerId: PlayerId;
      readonly cardInstanceId: CardInstanceId;
    }
  | {
      readonly type: "choose-overload-started";
      readonly playerId: PlayerId;
      readonly filter: "opponent";
    }
  | {
      readonly type: "choose-overload-resolved";
      readonly playerId: PlayerId;
      readonly cardInstanceId: CardInstanceId;
    }
  | {
      readonly type: "choose-attribute-tokens-started";
      readonly playerId: PlayerId;
      readonly creatureId: CreatureId;
      readonly amount: number;
    }
  | {
      readonly type: "choose-attribute-tokens-resolved";
      readonly playerId: PlayerId;
      readonly creatureId: CreatureId;
      readonly discarded: SymbolRequirement;
    }
  | {
      readonly type: "ritual-destroyed";
      readonly cardInstanceId: CardInstanceId;
      readonly playerId: PlayerId;
    }
  | {
      readonly type: "face-forged";
      readonly playerId: PlayerId;
      /** Null when the install came from a `forge-faces` effect, not FORGE_CARD. */
      readonly cardInstanceId: CardInstanceId | null;
      readonly dieId: DieId;
      readonly slotIndex: number;
      readonly faceCardId: FaceCardId;
    }
  | {
      readonly type: "face-overcharged";
      readonly playerId: PlayerId;
      readonly cardInstanceId: CardInstanceId;
      readonly faceCardId: FaceCardId;
      readonly attribute: Attribute;
    }
  | {
      readonly type: "forge-faces-started";
      readonly playerId: PlayerId;
      readonly faces: number;
      readonly attribute: Attribute;
      readonly target: "own-die" | "opponent-die";
    }
  | {
      readonly type: "forge-faces-resolved";
      readonly playerId: PlayerId;
      readonly dieId: DieId;
      readonly slotIndexes: readonly number[];
      readonly faceCardId: FaceCardId;
    }
  | {
      readonly type: "replace-synthetic-face-started";
      readonly playerId: PlayerId;
      readonly faces: number;
      readonly attribute: Attribute;
      readonly fromAttribute?: Attribute;
    }
  | {
      readonly type: "replace-synthetic-face-resolved";
      readonly playerId: PlayerId;
      readonly dieId: DieId;
      readonly slotIndexes: readonly number[];
      readonly removedFaceCardIds: readonly FaceCardId[];
      readonly installedFaceCardIds: readonly FaceCardId[];
    }
  | {
      readonly type: "effect-mode-chosen";
      readonly playerId: PlayerId;
      readonly modeIndex: number;
      readonly modeLabel: string;
    }
  | { readonly type: "turn-ended"; readonly playerId: PlayerId }
  | { readonly type: "match-finished"; readonly winnerId: PlayerId }
  | { readonly type: "resolution-aborted"; readonly error: GameError }
  | {
      readonly type: "chain-link-added";
      readonly linkId: EffectInstanceId;
      readonly kind: ChainLinkKind;
      readonly controllerId: PlayerId;
    }
  | {
      readonly type: "reaction-priority-opened";
      readonly priorityPlayerId: PlayerId;
    }
  | {
      readonly type: "priority-passed";
      readonly playerId: PlayerId;
      readonly nextPriorityPlayerId: PlayerId | null;
    }
  | {
      readonly type: "chain-link-negated";
      readonly linkId: EffectInstanceId;
    }
  | {
      readonly type: "chain-link-resolved";
      readonly linkId: EffectInstanceId;
      readonly kind: ChainLinkKind;
      readonly negated: boolean;
    }
  | {
      readonly type: "choose-silence-host-started";
      readonly playerId: PlayerId;
      readonly hosts: readonly SilenceHost[];
    }
  | {
      readonly type: "choose-silence-host-resolved";
      readonly playerId: PlayerId;
      readonly choice: SilenceHostChoice;
    }
  | {
      readonly type: "host-silenced";
      readonly host: SilenceHost;
      readonly expiresOnTurn: number;
      readonly creatureId?: CreatureId;
      readonly cardInstanceId?: CardInstanceId;
      readonly dieId?: DieId;
      readonly slotIndex?: number;
    }
  | {
      readonly type: "choose-bounce-card-started";
      readonly playerId: PlayerId;
      readonly hosts: readonly BounceHost[];
    }
  | {
      readonly type: "choose-bounce-card-resolved";
      readonly playerId: PlayerId;
      readonly choice: BounceHostChoice;
    }
  | {
      readonly type: "card-bounced";
      readonly cardInstanceId: CardInstanceId;
      readonly fromZone: "ritual" | "equipment" | "overload";
      readonly ownerId: PlayerId;
    }
  | {
      readonly type: "face-desynthesized";
      readonly dieId: DieId;
      readonly slotIndex: number;
      readonly fromFaceCardId: FaceCardId;
      readonly toFaceCardId: FaceCardId;
      readonly dieOwnerId: PlayerId;
      readonly returnedOwnerId: PlayerId;
    };

export interface LoggedEvent {
  readonly seq: number;
  readonly turn: number;
  readonly event: GameEvent;
}

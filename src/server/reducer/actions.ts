import type {
  AttackId,
  CardInstanceId,
  CreatureId,
  FaceCardId,
  PlayerId,
  SymbolInstanceId,
} from "../model/ids.js";
import type { Attribute } from "../model/attributes.js";
import type { SymbolRequirement, SymbolType } from "../model/symbols.js";
import type { SilenceHostChoice, BounceHostChoice } from "../model/targeting.js";

/**
 * Actions describe intent, never outcome (SPDD §34). There is no DEAL_DAMAGE
 * action carrying an amount, because the amount is the host's to derive.
 *
 * Every action names its actor so the host can check the sender against the
 * claim rather than trusting the connection it arrived on.
 */
export type GameAction =
  /**
   * Bank an unabsorbed attribute into the player's pile, or grant Shield onto
   * a living owned creature (`creatureId` required for Shield only). Spec `016`.
   */
  | {
      readonly type: "ABSORB_SYMBOL";
      readonly playerId: PlayerId;
      readonly symbolId: SymbolInstanceId;
      /** Required when absorbing Shield; omitted for attribute pile banking. */
      readonly creatureId?: CreatureId;
    }
  | {
      readonly type: "ATTACK";
      readonly playerId: PlayerId;
      readonly attackerId: CreatureId;
      readonly attackId: AttackId;
      readonly targetId: CreatureId;
    }
  /**
   * Spec `030`. Tag Active with a living Reserve. Free, once per turn
   * (`tag-this-turn`), in the opening window or the closing window.
   * The switch resolves with the Chain. A closing Tag then ends the turn.
   */
  | {
      readonly type: "TAG";
      readonly playerId: PlayerId;
      readonly reserveCreatureId: CreatureId;
    }
  /**
   * Spec `030`. After your Active Fighter is KOed, name the living Reserve
   * that becomes Active. Mandatory while `replace-ko-active` is pending.
   * Does not spend the once-per-turn Tag or Meter, and is not a Chain object.
   */
  | {
      readonly type: "RESOLVE_REPLACE_KO_ACTIVE";
      readonly playerId: PlayerId;
      readonly creatureId: CreatureId;
    }
  /**
   * Spec `030`. After `[Tag out]`, the owner names the living Reserve that
   * becomes Active. Does not spend the once-per-turn Tag or Meter.
   */
  | {
      readonly type: "RESOLVE_TAG_OUT";
      readonly playerId: PlayerId;
      readonly creatureId: CreatureId;
    }
  /**
   * Spec `030`. A Reserve Fighter's Assist, including a KOed Reserve.
   * Free when the Fighter's exceptional Meter is 0; otherwise that Meter,
   * or `assistMeterCost`. Resolves on the Chain.
   */
  | {
      readonly type: "ASSIST";
      readonly playerId: PlayerId;
      readonly reserveCreatureId: CreatureId;
    }
  /**
   * Spec `030`. The Aggressor stops the offensive sequence. Not a Priority Pass.
   * Does not move initiative.
   */
  | { readonly type: "END_SEQUENCE"; readonly playerId: PlayerId }
  /**
   * The Active Fighter uses a Technique. Two different hand cards are the inputs.
   */
  | {
      readonly type: "USE_TECHNIQUE";
      readonly playerId: PlayerId;
      readonly creatureId: CreatureId;
      readonly techniqueId: string;
      readonly primaryCardInstanceId?: CardInstanceId | undefined;
      readonly secondaryCardInstanceId?: CardInstanceId | undefined;
    }
  /**
   * Play a hand card as a hit. The card's traits apply. The card effect does not.
   * The source Fighter may be Active, Reserve, or defeated.
   */
  | {
      readonly type: "USE_CARD_HIT";
      readonly playerId: PlayerId;
      readonly cardInstanceId: CardInstanceId;
      readonly sourceCreatureId: CreatureId;
    }
  /** The card's effect region — Instant resolve, Equipment attach, Overload attach, or Ritual place. */
  | {
      readonly type: "PLAY_CARD";
      readonly playerId: PlayerId;
      readonly cardInstanceId: CardInstanceId;
      readonly declaredTargetCreatureId?: CreatureId;
      /** Required when playing an Overload onto a face card. */
      readonly declaredFaceCardId?: FaceCardId;
      /**
       * Spec `030`. `exceptional` spends `exceptionalMeterCost` and may be
       * played outside the reaction window. Omit for the normal mode.
       */
      readonly mode?: "normal" | "exceptional";
      readonly techniqueId?: string;
      readonly rewriteCardInstanceId?: CardInstanceId;
    }
  /** Activates a ready Ritual on the engine field. */
  | {
      readonly type: "ACTIVATE_RITUAL";
      readonly playerId: PlayerId;
      readonly cardInstanceId: CardInstanceId;
      readonly declaredTargetCreatureId?: CreatureId;
    }
  /**
   * Completes a pending deck search: chosen cards move to hand, then the deck
   * is shuffled.
   */
  | {
      readonly type: "RESOLVE_SEARCH";
      readonly playerId: PlayerId;
      readonly cardInstanceIds: readonly CardInstanceId[];
    }
  /**
   * Completes a pending discard: the named hand cards go to the graveyard.
   */
  | {
      readonly type: "RESOLVE_DISCARD";
      readonly playerId: PlayerId;
      readonly cardInstanceIds: readonly CardInstanceId[];
    }
  /**
   * Completes a pending creature choice (overload heal and similar).
   */
  | {
      readonly type: "RESOLVE_CHOOSE_CREATURE";
      readonly playerId: PlayerId;
      /** `null` declines an optional choice. */
      readonly creatureId: CreatureId | null;
    }
  /**
   * Completes a pending ritual choice (Dispel Circle / destroy-ritual).
   */
  | {
      readonly type: "RESOLVE_CHOOSE_RITUAL";
      readonly playerId: PlayerId;
      readonly cardInstanceId: CardInstanceId;
    }
  /**
   * Completes a pending equipment choice (creature-scoped 2+ pieces, or
   * field-wide `choose-opponent-equipment`).
   */
  | {
      readonly type: "RESOLVE_CHOOSE_EQUIPMENT";
      readonly playerId: PlayerId;
      readonly cardInstanceId: CardInstanceId;
    }
  /**
   * Completes a pending overload choice (`choose-opponent-overload`).
   */
  | {
      readonly type: "RESOLVE_CHOOSE_OVERLOAD";
      readonly playerId: PlayerId;
      readonly cardInstanceId: CardInstanceId;
    }
  /**
   * Completes a pending token-strip choice (Siphon Sigil / Hexbrand mix).
   * `discarded` must total the pending `amount` and be a subset of the
   * creature's current tokens.
   */
  | {
      readonly type: "RESOLVE_CHOOSE_ATTRIBUTE_TOKENS";
      readonly playerId: PlayerId;
      readonly discarded: SymbolRequirement;
    }
  | {
      readonly type: "RESOLVE_CHOOSE_EFFECT_MODE";
      readonly playerId: PlayerId;
      readonly modeIndex: number;
    }
  | {
      readonly type: "RESOLVE_CONVERT_SYMBOLS";
      readonly playerId: PlayerId;
      readonly replacements: readonly {
        readonly symbolId: SymbolInstanceId;
        readonly into: Attribute;
      }[];
    }
  | {
      readonly type: "RESOLVE_COPY_POOL_SYMBOL";
      readonly playerId: PlayerId;
      readonly symbol: SymbolType;
    }
  | {
      readonly type: "RESOLVE_REPLAY_GRAVEYARD";
      readonly playerId: PlayerId;
      readonly cardInstanceId: CardInstanceId;
    }
  | {
      readonly type: "RESOLVE_LOOK_TOP_DECK";
      readonly playerId: PlayerId;
      readonly keepId: CardInstanceId;
    }
  | {
      readonly type: "RESOLVE_PEEK_DECK";
      readonly playerId: PlayerId;
      readonly putOnBottom: boolean;
    }
  | {
      readonly type: "RESOLVE_DARK_PACT";
      readonly playerId: PlayerId;
      readonly cardInstanceIds: readonly [CardInstanceId, CardInstanceId];
    }
  | {
      readonly type: "RESOLVE_MIND_CONTROL";
      readonly playerId: PlayerId;
      readonly mode: "strip-one-face" | "strip-one-each";
      readonly faceCardIds: readonly FaceCardId[];
      /**
       * Required for `strip-one-each` when a chosen face has 2+ overloads:
       * one attached instance per chosen face. Omit only when every chosen
       * face has exactly one overload.
       */
      readonly overloadInstanceIds?: readonly CardInstanceId[];
    }
  | {
      readonly type: "RESOLVE_SPLIT_DAMAGE";
      readonly playerId: PlayerId;
      readonly assignments: readonly { readonly creatureId: CreatureId; readonly amount: number }[];
    }
  /**
   * Completes a pending mixed Silence host pick (creature / ritual / face slot).
   * Spec `022`.
   */
  | {
      readonly type: "RESOLVE_CHOOSE_SILENCE_HOST";
      readonly playerId: PlayerId;
      readonly choice: SilenceHostChoice;
    }
  /**
   * Completes a pending mixed Bounce card pick (ritual / equipment / overload).
   * Spec `023`.
   */
  | {
      readonly type: "RESOLVE_CHOOSE_BOUNCE_CARD";
      readonly playerId: PlayerId;
      readonly choice: BounceHostChoice;
    }
  /**
   * Completes a pending pool-symbol choice (Catalyst roll wildcard). Spec `013`.
   */
  | {
      readonly type: "RESOLVE_CHOOSE_POOL_SYMBOL";
      readonly playerId: PlayerId;
      readonly symbolId: SymbolInstanceId;
    }
  /**
   * Completes Instinct optional bonus basic during the actions window. Spec `013`.
   */
  | {
      readonly type: "RESOLVE_OPTIONAL_BONUS_ATTACK";
      readonly playerId: PlayerId;
      readonly accept: boolean;
      readonly attackId?: AttackId;
      readonly targetId?: CreatureId;
    }
  /**
   * Pass reaction priority. Legal only during `reaction-priority` for the
   * priority seat. Two consecutive passes drain the chain (spec `008`).
   */
  | { readonly type: "PASS_PRIORITY"; readonly playerId: PlayerId }
  /**
   * Commit a hand card as the clash answer and spend that card's clash cost.
   * Legal only in the reaction window, for the player who has priority.
   */
  | {
      readonly type: "CLASH_COMMIT";
      readonly playerId: PlayerId;
      readonly cardInstanceId: CardInstanceId;
    }
  /**
   * Complete a Technique from the waiting hit card and one hand card.
   * Spends the Technique clash cost. That completion is this player's one
   * clash answer.
   */
  | {
      readonly type: "CLASH_COMPLETE_TECHNIQUE";
      readonly playerId: PlayerId;
      readonly techniqueId: string;
      readonly secondaryCardInstanceId: CardInstanceId;
    }
  | { readonly type: "ADVANCE_PHASE"; readonly playerId: PlayerId }
  | { readonly type: "END_TURN"; readonly playerId: PlayerId };

export type GameActionType = GameAction["type"];

import type { CardColor } from "./color.js";
import type { CombatRole } from "./combatRole.js";
import type { HitStrength, HitType } from "./hitClass.js";
import type { FaceCardId } from "./ids.js";
import type { SequenceRole } from "./offensive.js";

/**
 * Combat traits a hand card carries for a hit, a Technique input, or a clash.
 * A hit's Strike comes from strength: light 1, medium 2, heavy 4.
 * Missing `clashCost` means the card cannot be committed to a clash. Cost 0
 * is legal.
 */
export interface CardCombatPrint {
  readonly hitStrength?: HitStrength;
  readonly hitType?: HitType;
  readonly sequenceRole?: SequenceRole;
  /**
   * Face identity this card carries for Technique primaries, grab, and
   * secondary bonuses. The face catalogue still owns name, type, and
   * secondary effects.
   */
  readonly faceCardId?: FaceCardId;
  /**
   * Colors this card prints. Omit or empty means colorless. A hit ignores
   * color. The first Technique input must print a color the Technique asks
   * for, or a color the Active Fighter prints when the Technique asks for
   * no color.
   */
  readonly colors?: readonly CardColor[];
  /**
   * Clash role when this card is committed. A punch or kick hit is Attack
   * unless this prints otherwise. Parry, Brace, Guard, and Cover print Defense.
   */
  readonly combatRole?: CombatRole;
  /**
   * When true, this card prints Grab. Omit when the card is not a grab.
   * A rewritten card is also a Grab hit when the rewritten face is a grab face.
   */
  readonly grab?: boolean;
  /**
   * Meter spent to commit this card to a clash. Separate from play cost and
   * from the hit's conduct Meter. Omit when the card cannot clash.
   */
  readonly clashCost?: number;
}

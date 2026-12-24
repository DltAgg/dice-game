import type { FaceCardId } from "./ids.js";
import type { EffectDefinition } from "./effects.js";
import type { FaceType } from "./faceTypes.js";
import type { HitStrength, HitType } from "./hitClass.js";
import type { SequenceRole } from "./offensive.js";
import type { Technique } from "./techniques.js";

/**
 * Face identity a card carries for hit and Technique matching.
 * It is not rolled and it is not shown on a die.
 */
export interface FaceCardDefinition {
  readonly id: FaceCardId;
  readonly name: string;
  readonly technique?: Technique;
  readonly faceType?: FaceType;
  readonly hitStrength?: HitStrength;
  readonly hitType?: HitType;
  readonly primaryEffects?: readonly EffectDefinition[];
  readonly secondaryEffects?: readonly EffectDefinition[];
  readonly sequenceRole?: SequenceRole;
  readonly endsSequence?: boolean;
  readonly passesInitiative?: boolean;
  readonly meterCost?: number;
  readonly meterGain?: number;
  readonly rulesText: string;
}

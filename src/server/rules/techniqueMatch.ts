import type { CardColor } from "../model/color.js";
import { cardPrintsAnyColor } from "../model/color.js";
import type { FaceCardDefinition } from "../model/faceCards.js";
import {
  secondaryRequiresFaceId,
  secondaryRequiresFaceType,
  secondaryRequiresHitClass,
  secondaryRequiresSequenceRole,
  type FighterTechniqueClass,
  type FighterTechniqueDefinition,
  type FighterTechniqueSecondary,
} from "../model/fighterTechniques.js";
import type { CardInstanceId } from "../model/ids.js";
import type { GameState } from "../model/state.js";
import { profileForInstance, type CardCombatProfile } from "./cardCombat.js";

type TechniqueMatchFields = Pick<FighterTechniqueDefinition, "primary" | "secondary" | "colors">;

export function classMatches(
  profile: {
    readonly hitStrength?: CardCombatProfile["hitStrength"];
    readonly hitType?: CardCombatProfile["hitType"];
    readonly sequenceRole?: CardCombatProfile["sequenceRole"];
  },
  requirement: FighterTechniqueClass,
): boolean {
  if (secondaryRequiresSequenceRole(requirement)) {
    return profile.sequenceRole === requirement.sequenceRole;
  }
  if (!secondaryRequiresHitClass(requirement)) return false;
  const strengthOk = !("hitStrength" in requirement) || profile.hitStrength === requirement.hitStrength;
  const strikeOk = !("hitType" in requirement) || profile.hitType === requirement.hitType;
  return strengthOk && strikeOk;
}

export function secondaryMatches(
  face: FaceCardDefinition,
  secondary: FighterTechniqueSecondary,
): boolean {
  if (secondaryRequiresFaceId(secondary)) return face.id === secondary.faceId;
  if (secondaryRequiresFaceType(secondary)) return face.faceType === secondary.faceType;
  return classMatches(face, secondary);
}

/**
 * Colors the first input must print. Technique colors win when printed.
 * Otherwise the Active Fighter's colors. Empty means the input cannot match.
 */
export function requiredPrimaryColors(
  techniqueColors: readonly CardColor[] | undefined,
  fighterColors: readonly CardColor[] | undefined,
): readonly CardColor[] {
  if (techniqueColors !== undefined && techniqueColors.length > 0) return techniqueColors;
  return fighterColors ?? [];
}

export function primaryMatches(
  profile: CardCombatProfile,
  primary: FighterTechniqueClass,
  requiredColors: readonly CardColor[],
): boolean {
  if (requiredColors.length === 0) return false;
  if (!cardPrintsAnyColor(profile.colors, requiredColors)) return false;
  return classMatches(profile, primary);
}

export function assignTechniqueProfiles(
  first: CardCombatProfile,
  second: CardCombatProfile,
  technique: TechniqueMatchFields,
  fighterColors: readonly CardColor[] | undefined,
): { primary: CardCombatProfile; secondary: CardCombatProfile } | null {
  const requiredColors = requiredPrimaryColors(technique.colors, fighterColors);
  if (
    primaryMatches(first, technique.primary, requiredColors) &&
    secondaryMatches(second.face, technique.secondary)
  ) {
    return { primary: first, secondary: second };
  }
  if (
    primaryMatches(second, technique.primary, requiredColors) &&
    secondaryMatches(first.face, technique.secondary)
  ) {
    return { primary: second, secondary: first };
  }
  return null;
}

export function assignCardTechniqueInputs(
  state: Pick<GameState, "cards">,
  technique: TechniqueMatchFields,
  firstId: CardInstanceId,
  secondId: CardInstanceId,
  fighterColors: readonly CardColor[] | undefined,
): { primary: FaceCardDefinition; secondary: FaceCardDefinition } | null {
  if (firstId === secondId) return null;
  const first = profileForInstance(state, firstId);
  const second = profileForInstance(state, secondId);
  if (first === undefined || second === undefined) return null;
  const assigned = assignTechniqueProfiles(first, second, technique, fighterColors);
  if (assigned === null) return null;
  return { primary: assigned.primary.face, secondary: assigned.secondary.face };
}

export function techniqueInputsMatch(
  state: Pick<GameState, "cards">,
  technique: TechniqueMatchFields,
  firstId: CardInstanceId,
  secondId: CardInstanceId,
  fighterColors: readonly CardColor[] | undefined,
): boolean {
  return assignCardTechniqueInputs(state, technique, firstId, secondId, fighterColors) !== null;
}

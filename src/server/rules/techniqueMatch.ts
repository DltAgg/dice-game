import type { CardColor } from "../model/color.js";
import { cardPrintsColor } from "../model/color.js";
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

export function primaryMatches(
  profile: CardCombatProfile,
  primary: FighterTechniqueClass,
  fighterColor: CardColor | undefined,
): boolean {
  if (fighterColor === undefined) return false;
  if (!cardPrintsColor(profile.colors, fighterColor)) return false;
  return classMatches(profile, primary);
}

export function assignTechniqueProfiles(
  first: CardCombatProfile,
  second: CardCombatProfile,
  technique: Pick<FighterTechniqueDefinition, "primary" | "secondary">,
  fighterColor: CardColor | undefined,
): { primary: CardCombatProfile; secondary: CardCombatProfile } | null {
  if (primaryMatches(first, technique.primary, fighterColor) && secondaryMatches(second.face, technique.secondary)) {
    return { primary: first, secondary: second };
  }
  if (primaryMatches(second, technique.primary, fighterColor) && secondaryMatches(first.face, technique.secondary)) {
    return { primary: second, secondary: first };
  }
  return null;
}

export function assignCardTechniqueInputs(
  state: Pick<GameState, "cards">,
  technique: Pick<FighterTechniqueDefinition, "primary" | "secondary">,
  firstId: CardInstanceId,
  secondId: CardInstanceId,
  fighterColor: CardColor | undefined,
): { primary: FaceCardDefinition; secondary: FaceCardDefinition } | null {
  if (firstId === secondId) return null;
  const first = profileForInstance(state, firstId);
  const second = profileForInstance(state, secondId);
  if (first === undefined || second === undefined) return null;
  const assigned = assignTechniqueProfiles(first, second, technique, fighterColor);
  if (assigned === null) return null;
  return { primary: assigned.primary.face, secondary: assigned.secondary.face };
}

export function techniqueInputsMatch(
  state: Pick<GameState, "cards">,
  technique: Pick<FighterTechniqueDefinition, "primary" | "secondary">,
  firstId: CardInstanceId,
  secondId: CardInstanceId,
  fighterColor: CardColor | undefined,
): boolean {
  return assignCardTechniqueInputs(state, technique, firstId, secondId, fighterColor) !== null;
}

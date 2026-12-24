import type { CombatRole } from "./combatRole.js";
import type { CardInstanceId, EffectInstanceId, PlayerId } from "./ids.js";
import type { SequenceRole } from "./offensive.js";

/** One clash answer. Completing a Technique is that player's one answer. */
export interface ClashAnswer {
  readonly playerId: PlayerId;
  readonly cardInstanceId: CardInstanceId | null;
  readonly techniqueId: string | null;
  readonly combatRole: CombatRole;
  readonly sequenceRole: SequenceRole | null;
  readonly endsSequence: boolean;
}

/** Open clash on one waiting combat action. */
export interface ClashState {
  readonly linkId: EffectInstanceId;
  readonly attackerId: PlayerId;
  readonly answers: readonly ClashAnswer[];
}

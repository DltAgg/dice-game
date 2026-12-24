import type { CardId, CreatureDefinitionId } from "@server";

/** Bump when the stored shape changes; unknown versions are refused. */
export const DECK_SCHEMA_VERSION = 3;

/** Older saved decks still readable. Dice fields are dropped on load. */
export const LEGACY_DECK_SCHEMA_VERSION = 2;

export type SavedDeckId = string;

export interface SavedDeck {
  readonly schemaVersion: typeof DECK_SCHEMA_VERSION;
  readonly id: SavedDeckId;
  readonly name: string;
  readonly squad: readonly CreatureDefinitionId[];
  readonly deck: readonly CardId[];
  /** ISO timestamp; set by the repository, never by the engine. */
  readonly updatedAt: string;
  /** Built-in prototype cannot be deleted. */
  readonly builtin?: boolean;
}

export interface DeckDraft {
  readonly name: string;
  readonly squad: readonly CreatureDefinitionId[];
  readonly deck: readonly CardId[];
}

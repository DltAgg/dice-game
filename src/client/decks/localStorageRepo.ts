import { nanoid } from "nanoid";
import type { DeckRepository } from "./repository.js";
import { isBuiltinDeckId, withBuiltinDecks } from "./prototype.js";
import {
  DECK_SCHEMA_VERSION,
  LEGACY_DECK_SCHEMA_VERSION,
  type SavedDeck,
} from "./types.js";

const STORAGE_KEY = "dice-skirmish.decks.v1";

interface StorageBlob {
  readonly schemaVersion: number;
  readonly decks: readonly unknown[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function migrateSavedDeck(value: unknown): SavedDeck | null {
  if (!isRecord(value)) return null;
  const version = value.schemaVersion;
  if (version !== DECK_SCHEMA_VERSION && version !== LEGACY_DECK_SCHEMA_VERSION) return null;
  if (typeof value.id !== "string" || typeof value.name !== "string") return null;
  if (!Array.isArray(value.squad) || !Array.isArray(value.deck)) return null;
  if (typeof value.updatedAt !== "string") return null;
  return {
    schemaVersion: DECK_SCHEMA_VERSION,
    id: value.id,
    name: value.name,
    squad: value.squad as SavedDeck["squad"],
    deck: value.deck as SavedDeck["deck"],
    updatedAt: value.updatedAt,
  };
}

function readStorage(): SavedDeck[] {
  if (typeof localStorage === "undefined") return [];
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw === null || raw === "") return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return [];
    const blob = parsed as Partial<StorageBlob>;
    const version = blob.schemaVersion;
    if (
      (version !== DECK_SCHEMA_VERSION && version !== LEGACY_DECK_SCHEMA_VERSION) ||
      !Array.isArray(blob.decks)
    ) {
      return [];
    }
    return blob.decks
      .map(migrateSavedDeck)
      .filter((deck): deck is SavedDeck => deck !== null)
      .filter((deck) => !isBuiltinDeckId(deck.id));
  } catch {
    return [];
  }
}

function writeStorage(decks: readonly SavedDeck[]): void {
  if (typeof localStorage === "undefined") return;
  const userDecks = decks.filter((deck) => !isBuiltinDeckId(deck.id));
  const blob = { schemaVersion: DECK_SCHEMA_VERSION, decks: userDecks };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(blob));
}

/**
 * Persists drafts whether or not they are tournament-legal. Play / match setup
 * must call `validateSavedDeck` (or `validateLoadout`) before starting a game.
 */
export function createLocalStorageDeckRepository(): DeckRepository {
  return {
    list: () => withBuiltinDecks(readStorage()),

    get: (id) => withBuiltinDecks(readStorage()).find((deck) => deck.id === id),

    save: (draft, id) => {
      if (id !== undefined && isBuiltinDeckId(id)) {
        throw new Error("deck repository: cannot overwrite a builtin deck");
      }
      const current = readStorage();
      const existing = id !== undefined ? current.find((deck) => deck.id === id) : undefined;
      const saved: SavedDeck = {
        schemaVersion: DECK_SCHEMA_VERSION,
        id: existing?.id ?? id ?? nanoid(10),
        name: draft.name.trim() || "Untitled deck",
        squad: [...draft.squad],
        deck: [...draft.deck],
        updatedAt: new Date().toISOString(),
      };
      writeStorage([...current.filter((deck) => deck.id !== saved.id), saved]);
      return saved;
    },

    remove: (id) => {
      if (isBuiltinDeckId(id)) return false;
      const current = readStorage();
      const next = current.filter((deck) => deck.id !== id);
      if (next.length === current.length) return false;
      writeStorage(next);
      return true;
    },
  };
}

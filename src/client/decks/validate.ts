import {
  rulesConfigForLoadout,
  validateLoadout,
  type GameRulesConfig,
  type LoadoutValidation,
} from "@server";
import type { DeckDraft, SavedDeck } from "./types.js";

export function validateSavedDeck(
  deck: Pick<SavedDeck, "squad" | "deck"> | DeckDraft,
  config: GameRulesConfig = rulesConfigForLoadout(),
): LoadoutValidation {
  return validateLoadout(
    {
      squad: deck.squad,
      deck: deck.deck,
    },
    config,
  );
}

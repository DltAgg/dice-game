import type { CardInstanceId, GameState, PlayerId } from "@server";
import {
  clashCommitLabel,
  clashCompletionLabel,
  clashOffersFor,
} from "../intents/clashOffers";
import { btnHandPrimary } from "../styles";

/** Clash commit and Technique completion buttons from the engine queries. */
export function ClashOfferBar({
  state,
  playerId,
  canAct,
  onCommit,
  onComplete,
}: {
  state: GameState;
  playerId: PlayerId;
  canAct: boolean;
  onCommit: (cardInstanceId: CardInstanceId) => void;
  onComplete: (techniqueId: string, secondaryCardInstanceId: CardInstanceId) => void;
}) {
  const offers = clashOffersFor(state, playerId);
  if (offers.commits.length === 0 && offers.completions.length === 0) return null;

  return (
    <div
      className="flex flex-wrap items-center gap-2 rounded border border-amber-800/40 bg-black/25 px-3 py-2"
      data-clash-offers
    >
      <span className="text-xs font-semibold uppercase tracking-[0.16em] text-amber-200/70">
        Clash
      </span>
      {offers.commits.map((cardInstanceId) => (
        <button
          key={cardInstanceId}
          type="button"
          className={canAct ? btnHandPrimary : `${btnHandPrimary} opacity-40`}
          disabled={!canAct}
          onClick={() => onCommit(cardInstanceId)}
        >
          {clashCommitLabel(state, cardInstanceId)}
        </button>
      ))}
      {offers.completions.map((row) => (
        <button
          key={`${row.techniqueId}:${row.secondaryCardInstanceId}`}
          type="button"
          className={canAct ? btnHandPrimary : `${btnHandPrimary} opacity-40`}
          disabled={!canAct}
          onClick={() => onComplete(row.techniqueId, row.secondaryCardInstanceId)}
        >
          {clashCompletionLabel(state, playerId, row)}
        </button>
      ))}
    </div>
  );
}

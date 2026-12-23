import { useEffect, useState } from "react";
import {
  getCard,
  type CardInstanceId,
  type CreatureId,
  type GameState,
  type PlayerId,
} from "@server";
import {
  CARD_DRAG_MIME,
  stagedAttackOffer,
} from "../intents/stagedCombat";
import { btnHandPrimary } from "../styles";

/**
 * Dice-free combat. The player stages hand cards on this cards section.
 * One staged card is a hit when the server says that hit is legal.
 * Two staged cards are a Technique when the server says that Technique is legal.
 * Playing the card for its effect stays on the hand dock.
 */
export function CardCombatTray({
  state,
  playerId,
  label,
  actingPlayerId,
  canAct,
  onUseCardHit,
  onUseTechnique,
}: {
  state: GameState;
  playerId: PlayerId;
  label: string;
  actingPlayerId: PlayerId;
  canAct: boolean;
  onUseCardHit: (cardInstanceId: CardInstanceId, sourceCreatureId: CreatureId) => void;
  onUseTechnique: (
    creatureId: CreatureId,
    techniqueId: string,
    primaryCardInstanceId: CardInstanceId,
    secondaryCardInstanceId: CardInstanceId,
  ) => void;
}) {
  const player = state.players[playerId];
  const interactive =
    canAct &&
    playerId === actingPlayerId &&
    state.status === "in-progress" &&
    state.pendingDecision === null &&
    state.phase === "actions";
  const [staged, setStaged] = useState<readonly CardInstanceId[]>([]);
  const [dropActive, setDropActive] = useState(false);

  useEffect(() => {
    setStaged([]);
  }, [state.matchId, playerId]);

  useEffect(() => {
    const hand = new Set(player?.hand ?? []);
    setStaged((current) => current.filter((id) => hand.has(id)));
  }, [player?.hand]);

  const offer = interactive ? stagedAttackOffer(state, playerId, staged) : null;

  const stageCard = (cardInstanceId: CardInstanceId) => {
    if (!interactive) return;
    const card = state.cards[cardInstanceId];
    if (card === undefined || card.ownerId !== playerId || card.zone !== "hand") return;
    setStaged((current) => {
      if (current.includes(cardInstanceId)) return current;
      if (current.length === 0) return [cardInstanceId];
      if (current.length === 1) return [current[0]!, cardInstanceId];
      return [current[0]!, cardInstanceId];
    });
  };

  const unstage = (cardInstanceId: CardInstanceId) => {
    setStaged((current) => current.filter((id) => id !== cardInstanceId));
  };

  return (
    <section
      className={
        dropActive
          ? "rounded-lg border border-[var(--accent)] bg-stone-950/70 px-3 py-2 text-xs text-stone-200"
          : "rounded-lg border border-stone-700/80 bg-stone-950/70 px-3 py-2 text-xs text-stone-200"
      }
      data-cards-section={playerId}
      onDragOver={(event) => {
        if (!interactive) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        setDropActive(true);
      }}
      onDragLeave={() => setDropActive(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDropActive(false);
        const raw =
          event.dataTransfer.getData(CARD_DRAG_MIME) ||
          event.dataTransfer.getData("text/plain");
        if (raw.length === 0) return;
        stageCard(raw as CardInstanceId);
      }}
    >
      <h2 className="mb-2 font-medium text-stone-100">{label}</h2>
      <p className="mb-2 text-stone-500">
        {interactive
          ? "Drop a hand card here to stage a hit. Drop a second card for a Technique."
          : "Staged cards wait here."}
      </p>
      <div className="flex min-h-[2.5rem] flex-wrap gap-1">
        {staged.map((cardInstanceId) => {
          const card = state.cards[cardInstanceId];
          const name = card === undefined ? "Card" : (getCard(card.cardId)?.name ?? "Card");
          return (
            <button
              key={cardInstanceId}
              type="button"
              className="rounded border border-stone-600 bg-stone-900 px-2 py-1 text-stone-100"
              onClick={() => unstage(cardInstanceId)}
            >
              {name}
            </button>
          );
        })}
      </div>
      {offer !== null ? (
        <button
          type="button"
          className={`${btnHandPrimary} mt-2`}
          onClick={() => {
            if (offer.kind === "hit") {
              onUseCardHit(offer.cardInstanceId, offer.sourceCreatureId);
              return;
            }
            onUseTechnique(
              offer.creatureId,
              offer.techniqueId,
              offer.primaryCardInstanceId,
              offer.secondaryCardInstanceId,
            );
          }}
        >
          {offer.kind === "technique" ? `Attack · ${offer.techniqueName}` : "Attack"}
        </button>
      ) : null}
    </section>
  );
}

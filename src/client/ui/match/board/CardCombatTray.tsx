import {
  getCard,
  getCreatureDefinition,
  legalCardHits,
  matchingTechniques,
  profileForInstance,
  type CardInstanceId,
  type CreatureId,
  type GameState,
  type PlayerId,
} from "@server";
import { btnHandPrimary } from "../styles";

/**
 * Dice-free combat. A hand card can be declared as a hit from any owned
 * Fighter, or paired with another hand card as the Active Fighter's Technique.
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
  const hits = interactive ? legalCardHits(state, playerId) : [];
  const activeId = player?.activeCreatureId;
  const techniques =
    interactive && activeId !== undefined ? matchingTechniques(state, playerId, activeId) : [];

  return (
    <section className="rounded-lg border border-stone-700/80 bg-stone-950/70 px-3 py-2 text-xs text-stone-200">
      <h2 className="mb-2 font-medium text-stone-100">{label}</h2>
      {hits.length === 0 && techniques.length === 0 ? (
        <p className="text-stone-500">No card hit or Technique is legal.</p>
      ) : null}
      <div className="flex flex-col gap-1">
        {hits.map((hit) => {
          const card = state.cards[hit.cardInstanceId];
          const definition = card === undefined ? undefined : getCard(card.cardId);
          const profile = profileForInstance(state, hit.cardInstanceId);
          const fighter = state.creatures[hit.sourceCreatureId];
          const fighterName =
            fighter === undefined
              ? "Fighter"
              : (getCreatureDefinition(fighter.definitionId)?.name ?? "Fighter");
          const faceName = profile?.face.name ?? "card";
          return (
            <button
              key={`${hit.cardInstanceId}:${hit.sourceCreatureId}`}
              type="button"
              className={btnHandPrimary}
              onClick={() => onUseCardHit(hit.cardInstanceId, hit.sourceCreatureId)}
            >
              Hit · {definition?.name ?? "Card"} · {faceName} · {fighterName}
            </button>
          );
        })}
        {techniques.map((match) => {
          const primaryCardInstanceId = match.primaryCardInstanceId;
          const secondaryCardInstanceId = match.secondaryCardInstanceId;
          if (
            activeId === undefined ||
            primaryCardInstanceId === undefined ||
            secondaryCardInstanceId === undefined
          ) {
            return null;
          }
          const active = state.creatures[activeId];
          const definition =
            active === undefined ? undefined : getCreatureDefinition(active.definitionId);
          const technique =
            definition?.techniques?.find((entry) => entry.id === match.techniqueId) ??
            active?.addedTechniques?.find((entry) => entry.id === match.techniqueId);
          const primary = state.cards[primaryCardInstanceId];
          const secondary = state.cards[secondaryCardInstanceId];
          const primaryName = primary === undefined ? "card" : (getCard(primary.cardId)?.name ?? "card");
          const secondaryName =
            secondary === undefined ? "card" : (getCard(secondary.cardId)?.name ?? "card");
          return (
            <button
              key={`${match.techniqueId}:${primaryCardInstanceId}:${secondaryCardInstanceId}`}
              type="button"
              className={btnHandPrimary}
              onClick={() =>
                onUseTechnique(
                  activeId,
                  match.techniqueId,
                  primaryCardInstanceId,
                  secondaryCardInstanceId,
                )
              }
            >
              {technique?.name ?? match.techniqueId} · {primaryName} + {secondaryName}
            </button>
          );
        })}
      </div>
    </section>
  );
}

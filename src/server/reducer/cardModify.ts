import { getCard } from "../content/cards.js";
import type { CardInstanceId, FaceCardId } from "../model/ids.js";
import type { ChainLink } from "../model/state.js";
import { patchCreature, type Draft } from "./draft.js";
import { performTagSwitch } from "./commands/tag.js";
import { attachEquipment, moveCard } from "./zones.js";

function rewriteCardFace(
  draft: Draft,
  cardInstanceId: CardInstanceId | null | undefined,
  faceCardId: FaceCardId | null,
): void {
  if (cardInstanceId === null || cardInstanceId === undefined || faceCardId === null) return;
  const card = draft.cards[cardInstanceId];
  if (card === undefined) return;
  draft.cards[card.id] = { ...card, combatFaceCardId: faceCardId };
}

/** Apply a Modify when its Chain link conducts. Roll, die, and Replace rewrite a hand card. */
export function applyCardModify(draft: Draft, link: ChainLink): void {
  const modify = link.modify;
  if (modify === undefined) return;

  if (modify.subject === "roll" || modify.subject === "die") {
    rewriteCardFace(draft, modify.rewriteCardInstanceId ?? null, modify.faceCardId);
    return;
  }

  if (modify.subject === "moveset") {
    const cardInstanceId = link.cardInstanceId;
    const creatureId = link.declaredTargetCreatureId;
    const instance = cardInstanceId === null ? undefined : draft.cards[cardInstanceId];
    const definition = instance === undefined ? undefined : getCard(instance.cardId);
    const added = definition?.addedTechnique;
    const creature = creatureId === null ? undefined : draft.creatures[creatureId];
    if (added === undefined || creature === undefined) {
      if (cardInstanceId !== null) moveCard(draft, cardInstanceId, "graveyard");
      return;
    }
    const existing = creature.addedTechniques ?? [];
    if (!existing.some((technique) => technique.id === added.id)) {
      patchCreature(draft, creature.id, { addedTechniques: [...existing, added] });
    }
    const replaceFaceId = definition?.replaceFaceId;
    if (replaceFaceId !== undefined) {
      rewriteCardFace(draft, modify.rewriteCardInstanceId ?? null, replaceFaceId);
    }
    if (cardInstanceId !== null) {
      moveCard(draft, cardInstanceId, "equipment");
      attachEquipment(draft, cardInstanceId, creature.id);
    }
    return;
  }

  if (modify.subject === "target") {
    const next = link.declaredTargetCreatureId;
    if (next === null) return;
    const destination = draft.creatures[next];
    if (destination === undefined || destination.defeated) return;
    const index = draft.chainStack.findIndex(
      (item) =>
        (item.kind === "combat-action" || item.kind === "attack") &&
        (item.declaredTargetCreatureId !== null || item.attackTargetId !== null),
    );
    const current = index < 0 ? undefined : draft.chainStack[index];
    if (current === undefined) return;
    if (current.exReplaced === true) return;
    if (current.followsActive === false) return;
    draft.chainStack[index] = {
      ...current,
      followsActive: false,
      declaredTargetCreatureId: current.declaredTargetCreatureId !== null ? next : null,
      attackTargetId: current.attackTargetId !== null ? next : current.attackTargetId,
    };
    return;
  }

  if (link.declaredTargetCreatureId === null) return;
  performTagSwitch(draft, link.controllerId, link.declaredTargetCreatureId);
}

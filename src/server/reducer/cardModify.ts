import { getCard } from "../content/cards.js";
import type { CardInstanceId, DieId, FaceCardId } from "../model/ids.js";
import type { ChainLink } from "../model/state.js";
import { patchCreature, patchDie, type Draft } from "./draft.js";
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

function rewriteDieSlot(
  draft: Draft,
  dieId: DieId | null,
  slotIndex: number | null,
  faceCardId: FaceCardId,
): void {
  if (dieId === null || slotIndex === null) return;
  const die = draft.dice[dieId];
  if (die === undefined || slotIndex < 0 || slotIndex >= die.slots.length) return;
  const slots = die.slots.map((slot, index) =>
    index === slotIndex ? { ...slot, faceCardId } : slot,
  );
  patchDie(draft, dieId, { slots });
}

/** Apply a Modify when its Chain link conducts. Roll, die, and Replace rewrite a hand card, or a die slot when a fixture match still has dice. */
export function applyCardModify(draft: Draft, link: ChainLink): void {
  const modify = link.modify;
  if (modify === undefined) return;

  if (modify.subject === "roll" || modify.subject === "die") {
    if (modify.rewriteCardInstanceId !== undefined && modify.rewriteCardInstanceId !== null) {
      rewriteCardFace(draft, modify.rewriteCardInstanceId, modify.faceCardId);
      return;
    }
    if (modify.dieId === null || modify.slotIndex === null) return;
    if (modify.subject === "roll") {
      patchDie(draft, modify.dieId, { rolledSlotIndex: modify.slotIndex });
      return;
    }
    if (modify.faceCardId === null) return;
    rewriteDieSlot(draft, modify.dieId, modify.slotIndex, modify.faceCardId);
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
      if (modify.rewriteCardInstanceId !== undefined && modify.rewriteCardInstanceId !== null) {
        rewriteCardFace(draft, modify.rewriteCardInstanceId, replaceFaceId);
      } else if (modify.faceCardId === replaceFaceId) {
        rewriteDieSlot(draft, modify.dieId, modify.slotIndex, replaceFaceId);
      }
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

import { describe, expect, it } from "vitest";
import type { CardSubtype, CardType } from "../model/cards.js";
import { meterPlayCost } from "../rules/cards.js";
import { ALL_CARDS, COVER, GUARD, getCard } from "./cards.js";

/**
 * A card is Modify or Response. Equipment, overload, and ritual are regions
 * on that card, not types. Instant / Continuous / Reaction stay subtype
 * modifiers on a ritual region. `combat` is a deckbuilding cap tag and does
 * not change resolution.
 */

const CARD_TYPES = ["modify", "response"] as const satisfies readonly CardType[];

describe("card type ↔ region consistency", () => {
  it.each(ALL_CARDS)("$name: type is Modify or Response", (card) => {
    expect(CARD_TYPES).toContain(card.type);
  });

  it.each(ALL_CARDS)("$name: at most one play region", (card) => {
    const regions = [card.effect, card.equipment, card.overload, card.ritual].filter(
      (region) => region !== undefined,
    );
    expect(regions.length, `${card.name} has more than one play region`).toBeLessThanOrEqual(1);
  });

  it.each(ALL_CARDS)("$name: has no forge region", (card) => {
    expect(card.forge).toBeUndefined();
  });

  it("lists every CardSubtype so new ones cannot be forgotten", () => {
    const known: Record<CardSubtype, true> = {
      instant: true,
      continuous: true,
      reaction: true,
      combat: true,
      ex: true,
    };
    expect(Object.keys(known).sort()).toEqual([
      "combat",
      "continuous",
      "ex",
      "instant",
      "reaction",
    ]);
    expect(CARD_TYPES.every((type) => !(type in known))).toBe(true);
  });

  it.each(ALL_CARDS)("$name: live rituals are not Instant subtype", (card) => {
    if (card.ritual !== undefined) {
      expect(
        card.subtypes.includes("instant"),
        `${card.name} is type ritual but still has Instant subtype`,
      ).toBe(false);
    }
  });

  it.each(ALL_CARDS)("$name: rules text does not repeat its Meter play cost", (card) => {
    if (meterPlayCost(card) <= 0) return;
    expect(card.rulesText).not.toMatch(/spend\s+\d+\s+meter/i);
    expect(card.rulesText).not.toMatch(/costs?\s+\d+\s+meter/i);
  });

  it("prints Defense on Guard and Cover, and has no Counter card", () => {
    expect(getCard(GUARD)?.combatRole).toBe("defense");
    expect(getCard(COVER)?.combatRole).toBe("defense");
    expect(ALL_CARDS.some((card) => card.id === "card-counter")).toBe(false);
    expect(ALL_CARDS.some((card) => card.rulesText.includes("[Counter]"))).toBe(false);
  });

});

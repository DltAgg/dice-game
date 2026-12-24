import { describe, expect, it } from "vitest";
import { ALL_CARDS, AIR_LAUNCHER, BRACE, COVER, CRUSHING_THROW, GUARD, OPEN_PALM, PARRY, SHIFT, getCard } from "../content/cards.js";
import { MAGNUS, RYU, VEGA } from "../content/creatures.js";
import {
  AGGRO_LOADOUT,
  ALL_BUILTIN_LOADOUTS,
  BURN_LOADOUT,
  COMBO_MECHANICAL_LOADOUT,
  CONTROL_LOADOUT,
  PROTOTYPE_DECK,
  TAG_SKIRMISH_LOADOUT,
  TEMPO_DECK,
  TEMPO_LOADOUT,
} from "../content/loadouts/index.js";
import { DEFAULT_RULES_CONFIG, TAG_FIGHTER_RULES } from "../model/config.js";
import { asCardId } from "../model/ids.js";
import {
  responseCombatCount,
  validateLoadout,
  validateTacticsDeck,
} from "./loadout.js";

describe("validateTacticsDeck", () => {
  it("accepts the Tag Skirmish tactics list under TAG_FIGHTER_RULES", () => {
    expect(TAG_SKIRMISH_LOADOUT.deck).toHaveLength(30);
    expect(responseCombatCount(TAG_SKIRMISH_LOADOUT.deck)).toBe(9);
    expect(validateTacticsDeck(TAG_SKIRMISH_LOADOUT.deck, TAG_FIGHTER_RULES)).toEqual({
      ok: true,
    });
  });

  it("aliases retired builtin names to Tag Skirmish", () => {
    expect(TEMPO_LOADOUT).toBe(TAG_SKIRMISH_LOADOUT);
    expect(CONTROL_LOADOUT).toBe(TAG_SKIRMISH_LOADOUT);
    expect(AGGRO_LOADOUT).toBe(TAG_SKIRMISH_LOADOUT);
    expect(COMBO_MECHANICAL_LOADOUT).toBe(TAG_SKIRMISH_LOADOUT);
    expect(BURN_LOADOUT).toBe(TAG_SKIRMISH_LOADOUT);
    expect(PROTOTYPE_DECK).toBe(TEMPO_DECK);
    expect(ALL_BUILTIN_LOADOUTS).toEqual([TAG_SKIRMISH_LOADOUT]);
  });

  it("refuses a deck below the minimum", () => {
    const result = validateTacticsDeck([OPEN_PALM], DEFAULT_RULES_CONFIG);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toMatch(/min 40/);
  });

  it("refuses a deck above the maximum", () => {
    const oversized = Array.from(
      { length: DEFAULT_RULES_CONFIG.deckMaxCards + 1 },
      () => OPEN_PALM,
    );
    expect(oversized).toHaveLength(51);
    const result = validateTacticsDeck(oversized, DEFAULT_RULES_CONFIG);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toMatch(/max 50/);
  });

  it("enforces an exact deck size when one is configured", () => {
    const exact = { ...DEFAULT_RULES_CONFIG, deckSize: 2 };
    expect(validateTacticsDeck([OPEN_PALM, OPEN_PALM], exact)).toEqual({ ok: true });
    const short = validateTacticsDeck([OPEN_PALM], exact);
    expect(short.ok).toBe(false);
    if (!short.ok) expect(short.reason).toMatch(/deck size 2/);
  });

  it("uses the configured copy cap", () => {
    const cap = { ...DEFAULT_RULES_CONFIG, deckMinCards: 0, deckMaxCopiesPerCard: 2 };
    expect(validateTacticsDeck([OPEN_PALM, OPEN_PALM], cap)).toEqual({ ok: true });
    const over = validateTacticsDeck([OPEN_PALM, OPEN_PALM, OPEN_PALM], cap);
    expect(over.ok).toBe(false);
    if (!over.ok) expect(over.reason).toMatch(/max 2/);
  });

  it("refuses one copy over the per-id cap", () => {
    const result = validateTacticsDeck(
      [OPEN_PALM, OPEN_PALM, OPEN_PALM, OPEN_PALM],
      { ...DEFAULT_RULES_CONFIG, deckMinCards: 0 },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toMatch(/copies/);
  });

  it("refuses an unknown card id", () => {
    const result = validateTacticsDeck(
      [OPEN_PALM, asCardId("card-not-real")],
      { ...DEFAULT_RULES_CONFIG, deckMinCards: 0 },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toMatch(/unknown card/);
  });

  it("caps response combat cards under TAG_FIGHTER_RULES", () => {
    expect(TAG_FIGHTER_RULES.deckMaxResponseCombat).toBe(9);
    expect(DEFAULT_RULES_CONFIG.deckMaxResponseCombat).toBeNull();

    const three = (id: typeof PARRY) => [id, id, id];
    const nine = [...three(PARRY), ...three(BRACE), ...three(SHIFT)];
    const filler = [
      asCardId("card-shoulder-toss"),
      asCardId("card-reforge-grip"),
      asCardId("card-vega-drill"),
      asCardId("card-ryu-form"),
      asCardId("card-low-blow"),
      asCardId("card-call-out"),
      asCardId("card-anchor"),
    ].flatMap((id) => three(id));
    const atLeastMin = (head: readonly (typeof PARRY)[]) =>
      [...head, ...filler].slice(0, TAG_FIGHTER_RULES.deckMinCards);
    expect(responseCombatCount(nine)).toBe(9);
    expect(validateTacticsDeck(atLeastMin([...nine, OPEN_PALM]), TAG_FIGHTER_RULES)).toEqual({
      ok: true,
    });
    expect(
      validateTacticsDeck(atLeastMin([...nine, OPEN_PALM, OPEN_PALM]), TAG_FIGHTER_RULES),
    ).toEqual({
      ok: true,
    });

    const over = validateTacticsDeck([...nine, PARRY], TAG_FIGHTER_RULES);
    expect(over).toEqual({
      ok: false,
      reason: "tactics deck has 10 response combat cards, max 9",
    });

    const uncapped = { ...DEFAULT_RULES_CONFIG, deckMinCards: 0, deckMaxCopiesPerCard: 12 };
    expect(validateTacticsDeck(Array.from({ length: 10 }, () => PARRY), uncapped)).toEqual({
      ok: true,
    });
  });

  it("keeps Parry, Brace, Guard, Cover, and Shift playable as before, with subtype combat", () => {
    expect(getCard(PARRY)).toMatchObject({
      type: "response",
      subtypes: ["combat"],
      lifecycle: "one-shot",
      endsSequence: true,
      rulesText: "[Parry].",
      effect: {
        effects: [
          {
            type: "grant-attack-prevent",
            amount: 1,
            target: { kind: "chain-attack-target" },
          },
        ],
      },
    });
    expect(getCard(BRACE)).toMatchObject({
      type: "response",
      subtypes: ["combat"],
      lifecycle: "one-shot",
      rulesText: "[Block 2].",
      effect: {
        effects: [
          {
            type: "reduce-damage",
            amount: 2,
            target: { kind: "chain-attack-target" },
          },
        ],
      },
    });
    const shift = getCard(SHIFT);
    expect(shift).toMatchObject({
      type: "modify",
      subtypes: ["combat"],
      lifecycle: "one-shot",
      modifySubject: "target",
      rulesText: "[Redirect] that hit onto the Fighter you choose.",
    });
    expect(shift?.effect).toBeUndefined();

    expect(getCard(GUARD)).toMatchObject({
      type: "response",
      subtypes: ["combat"],
      lifecycle: "one-shot",
      rulesText: "[Block 1].",
      combatRole: "defense",
      clashCost: 1,
      hitStrength: "light",
      hitType: "kick",
      sequenceRole: "extender",
      faceCardId: "face-kick",
    });
    expect(getCard(COVER)).toMatchObject({
      type: "response",
      subtypes: ["combat"],
      lifecycle: "one-shot",
      rulesText: "[Block 3].",
      combatRole: "defense",
      clashCost: 2,
      hitStrength: "heavy",
      hitType: "punch",
      sequenceRole: "finisher",
      faceCardId: "face-heavy",
    });
  });

  it("includes every Tag Skirmish deck card in the catalogue", () => {
    const catalogueIds = new Set(ALL_CARDS.map((card) => card.id));
    for (const id of new Set(TAG_SKIRMISH_LOADOUT.deck)) {
      expect(catalogueIds.has(id)).toBe(true);
    }
  });

  it("caps EX cards per fighter restriction", () => {
    const exRules = { ...TAG_FIGHTER_RULES, deckMinCards: 0, deckMaxCopiesPerCard: 3 };

    expect(validateTacticsDeck([], exRules)).toEqual({ ok: true });
    expect(validateTacticsDeck([CRUSHING_THROW], exRules)).toEqual({ ok: true });
    expect(validateTacticsDeck([CRUSHING_THROW, CRUSHING_THROW], exRules)).toEqual({ ok: true });

    expect(
      validateTacticsDeck(
        [CRUSHING_THROW, CRUSHING_THROW, AIR_LAUNCHER, AIR_LAUNCHER],
        exRules,
      ),
    ).toEqual({ ok: true });

    const threeMagnus = validateTacticsDeck(
      [CRUSHING_THROW, CRUSHING_THROW, CRUSHING_THROW],
      exRules,
    );
    expect(threeMagnus.ok).toBe(false);
    if (!threeMagnus.ok) {
      expect(threeMagnus.reason).toMatch(/EX cards for "creature-magnus", max 2/);
      expect(threeMagnus.reason).not.toMatch(/copies of/);
      expect(threeMagnus.reason).not.toMatch(/response combat/);
    }

    expect(responseCombatCount([CRUSHING_THROW, AIR_LAUNCHER])).toBe(0);
  });

  it("allows an EX card in the deck when its Fighter is not in the squad", () => {
    const exRules = { ...TAG_FIGHTER_RULES, deckMinCards: 0 };
    expect(validateTacticsDeck([CRUSHING_THROW], exRules)).toEqual({ ok: true });
    expect(TAG_SKIRMISH_LOADOUT.deck).toContain(CRUSHING_THROW);
    expect(
      validateLoadout(
        {
          ...TAG_SKIRMISH_LOADOUT,
          squad: [VEGA, RYU, VEGA],
        },
        TAG_FIGHTER_RULES,
      ),
    ).toEqual({ ok: true });
  });
});

describe("validateLoadout", () => {
  it("accepts the Tag Skirmish loadout under TAG_FIGHTER_RULES", () => {
    expect(validateLoadout(TAG_SKIRMISH_LOADOUT, TAG_FIGHTER_RULES)).toEqual({ ok: true });
  });

  it("refuses a short squad", () => {
    const result = validateLoadout(
      { ...TAG_SKIRMISH_LOADOUT, squad: TAG_SKIRMISH_LOADOUT.squad.slice(0, 2) },
      TAG_FIGHTER_RULES,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toMatch(/squad/);
  });

  it("accepts a squad with a repeated fighter", () => {
    expect(
      validateLoadout(
        { ...TAG_SKIRMISH_LOADOUT, squad: [VEGA, MAGNUS, VEGA] },
        TAG_FIGHTER_RULES,
      ),
    ).toEqual({ ok: true });
  });

  it("accepts two copies of the same fighter plus a third", () => {
    expect(
      validateLoadout(
        { ...TAG_SKIRMISH_LOADOUT, squad: [RYU, RYU, MAGNUS] },
        TAG_FIGHTER_RULES,
      ),
    ).toEqual({ ok: true });
  });
});

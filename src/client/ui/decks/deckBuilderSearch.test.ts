import { describe, expect, it } from "vitest";
import { ALL_CARDS, getCard, asCardId } from "@server";
import {
  CATALOGUE_FILTERS,
  catalogueSearchLabel,
  matchesCardQuery,
  matchesCatalogueFilter,
} from "./deckBuilderSearch.js";

const BRACE = getCard(asCardId("card-brace"));
const GUARD = getCard(asCardId("card-guard"));
const COVER = getCard(asCardId("card-cover"));
const PARRY = getCard(asCardId("card-parry"));
const CRUSHING_THROW = getCard(asCardId("card-crushing-throw"));
const SHOULDER_TOSS = getCard(asCardId("card-shoulder-toss"));
const LEG_CATCH = getCard(asCardId("card-leg-catch"));
const CLOSE_TOSS = getCard(asCardId("card-close-toss"));
const CALL_OUT = getCard(asCardId("card-call-out"));

describe("deck builder catalogue filters", () => {
  it("lists All, Modify, Response, Attack, Defense, and Throw", () => {
    expect(CATALOGUE_FILTERS.map((entry) => entry.label)).toEqual([
      "All",
      "Modify",
      "Response",
      "Attack",
      "Defense",
      "Throw",
    ]);
  });

  it("uses search labels that match the new filters", () => {
    expect(catalogueSearchLabel("all")).toBe("Search all cards…");
    expect(catalogueSearchLabel("modify")).toBe("Search modifies…");
    expect(catalogueSearchLabel("response")).toBe("Search responses…");
    expect(catalogueSearchLabel("attack")).toBe("Search attacks…");
    expect(catalogueSearchLabel("defense")).toBe("Search defenses…");
    expect(catalogueSearchLabel("throw")).toBe("Search throws…");
  });

  it("filters Attack, Defense, and Throw by printed combat role", () => {
    expect(CALL_OUT).toBeDefined();
    expect(BRACE).toBeDefined();
    expect(GUARD).toBeDefined();
    expect(COVER).toBeDefined();
    expect(PARRY).toBeDefined();
    expect(CRUSHING_THROW).toBeDefined();
    expect(SHOULDER_TOSS).toBeDefined();
    expect(LEG_CATCH).toBeDefined();
    expect(CLOSE_TOSS).toBeDefined();
    if (
      CALL_OUT === undefined ||
      BRACE === undefined ||
      GUARD === undefined ||
      COVER === undefined ||
      PARRY === undefined ||
      CRUSHING_THROW === undefined ||
      SHOULDER_TOSS === undefined ||
      LEG_CATCH === undefined ||
      CLOSE_TOSS === undefined
    ) {
      return;
    }
    expect(matchesCatalogueFilter(CALL_OUT, "attack")).toBe(true);
    expect(matchesCatalogueFilter(BRACE, "defense")).toBe(true);
    expect(matchesCatalogueFilter(GUARD, "defense")).toBe(true);
    expect(matchesCatalogueFilter(COVER, "defense")).toBe(true);
    expect(matchesCatalogueFilter(PARRY, "defense")).toBe(true);
    expect(ALL_CARDS.filter((card) => matchesCatalogueFilter(card, "defense")).map((card) => card.id)).toEqual(
      ["card-brace", "card-guard", "card-cover", "card-parry"],
    );
    expect(matchesCatalogueFilter(CRUSHING_THROW, "throw")).toBe(true);
    expect(matchesCatalogueFilter(SHOULDER_TOSS, "throw")).toBe(true);
    expect(matchesCatalogueFilter(LEG_CATCH, "throw")).toBe(true);
    expect(matchesCatalogueFilter(CLOSE_TOSS, "throw")).toBe(true);
    expect(ALL_CARDS.filter((card) => matchesCatalogueFilter(card, "throw")).map((card) => card.id)).toEqual(
      ["card-crushing-throw", "card-shoulder-toss", "card-leg-catch", "card-close-toss"],
    );
  });

  it("matches a printed combat role in search", () => {
    expect(CRUSHING_THROW).toBeDefined();
    if (CRUSHING_THROW === undefined) return;
    expect(matchesCardQuery(CRUSHING_THROW, "throw")).toBe(true);
  });
});

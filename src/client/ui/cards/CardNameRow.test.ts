import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CardNameRow } from "./CardNameRow";
import { formatCombatRole } from "./combatRolePrint.js";

describe("formatCombatRole", () => {
  it("title-cases Attack, Defense, and Throw", () => {
    expect(formatCombatRole("attack")).toBe("Attack");
    expect(formatCombatRole("defense")).toBe("Defense");
    expect(formatCombatRole("throw")).toBe("Throw");
  });
});

describe("CardNameRow", () => {
  it("puts the printed combat role on the right of the name", () => {
    const html = renderToStaticMarkup(
      createElement(CardNameRow, { name: "Low Blow", combatRole: "attack" }),
    );
    expect(html).toContain("data-card-name-row");
    expect(html.indexOf("Low Blow")).toBeGreaterThan(-1);
    expect(html.indexOf("Low Blow")).toBeLessThan(html.indexOf("Attack"));
    expect(html).toContain('data-combat-role="attack"');
  });

  it("shows Throw on a Technique name row", () => {
    const html = renderToStaticMarkup(
      createElement(CardNameRow, { name: "Collar Tie", combatRole: "throw" }),
    );
    expect(html.indexOf("Collar Tie")).toBeLessThan(html.indexOf("Throw"));
    expect(html).toContain('data-combat-role="throw"');
  });

  it("shows Defense on a Guard name row", () => {
    const html = renderToStaticMarkup(
      createElement(CardNameRow, { name: "Guard", combatRole: "defense" }),
    );
    expect(html.indexOf("Guard")).toBeLessThan(html.indexOf("Defense"));
    expect(html).toContain('data-combat-role="defense"');
  });
});

import { describe, expect, it } from "vitest";
import type { AttackDefinition } from "../model/creatures.js";
import { asAttackId, asFaceCardId } from "../model/ids.js";
import { secondaryMatches } from "../rules/faceActions.js";
import { ALL_CARDS } from "./cards.js";
import { ALL_CREATURES, MAGNUS, RYU, VEGA } from "./creatures.js";
import { ALL_FACE_CARDS, getFaceCard, JAB } from "./faces.js";
import { formatAttackCost, formatAttackFuel, formatAttackLine } from "./creatureText.js";

const TAG_SQUAD = [VEGA, MAGNUS, RYU] as const;

describe("creature catalogue", () => {
  it("includes the Tag Skirmish trio", () => {
    const ids = new Set(ALL_CREATURES.map((creature) => creature.id));
    for (const id of TAG_SQUAD) expect(ids.has(id)).toBe(true);
    expect(ids.size).toBe(TAG_SQUAD.length);
  });

  it("gives every fighter a passive", () => {
    for (const creature of ALL_CREATURES) {
      expect(creature.passiveRulesText.length).toBeGreaterThan(0);
    }
  });

  it("prints exactly 3 Techniques on every Tag Skirmish Fighter", () => {
    for (const id of TAG_SQUAD) {
      const definition = ALL_CREATURES.find((creature) => creature.id === id);
      expect(definition?.techniques, id).toHaveLength(3);
    }
    const vega = ALL_CREATURES.find((creature) => creature.id === VEGA);
    expect(vega?.techniques?.map((technique) => technique.name)).toEqual([
      "Step Kick",
      "Confirm Kick",
      "Rolling Throw",
    ]);
    const ryu = ALL_CREATURES.find((creature) => creature.id === RYU);
    expect(ryu?.techniques?.map((technique) => technique.name)).toEqual([
      "Check Focus",
      "Charged Shot",
      "Close Throw",
    ]);
    const magnus = ALL_CREATURES.find((creature) => creature.id === MAGNUS);
    expect(magnus?.techniques?.map((technique) => technique.name)).toEqual([
      "Collar Tie",
      "Power Grab Throw",
      "Power Bomb",
    ]);
  });

  it("hits with a face or a two-face technique, not a basic or special attack", () => {
    for (const creature of TAG_SQUAD) {
      const definition = ALL_CREATURES.find((entry) => entry.id === creature);
      expect(definition?.attacks).toEqual([]);
      expect(definition?.techniques).toHaveLength(3);
    }
    const step = VEGA && ALL_CREATURES.find((entry) => entry.id === VEGA);
    const stepKick = step?.techniques?.find((technique) => technique.id === "technique-vega-step-jab");
    expect(stepKick?.name).toBe("Step Kick");
    expect(stepKick?.primary).toEqual({ hitType: "kick" });
    expect(stepKick?.sequenceRole).toBe("starter");
    expect(stepKick?.effects[0]).toMatchObject({ type: "damage", amount: 2 });
    expect(stepKick?.secondary).toEqual({
      hitStrength: "light",
    });
    const collar = ALL_CREATURES.find((entry) => entry.id === MAGNUS);
    const lariatTie = collar?.techniques?.find((technique) => technique.id === "technique-magnus-collar-tie");
    expect(lariatTie?.name).toBe("Collar Tie");
    expect(lariatTie?.primary).toEqual({ hitStrength: "heavy" });
    expect(lariatTie?.sequenceRole).toBe("starter");
    expect(lariatTie?.effects[0]).toMatchObject({ type: "damage", amount: 3 });
    expect(lariatTie?.secondary).toEqual({
      hitType: "kick",
    });
    const check = ALL_CREATURES.find((entry) => entry.id === RYU);
    const checkFocus = check?.techniques?.find((technique) => technique.id === "technique-ryu-check-fire");
    expect(checkFocus?.name).toBe("Check Focus");
    expect(checkFocus?.primary).toEqual({ hitType: "punch" });
    expect(checkFocus?.sequenceRole).toBe("starter");
    expect(checkFocus?.effects[0]).toMatchObject({ type: "damage", amount: 2 });
    expect(checkFocus?.secondary).toEqual({
      sequenceRole: "extender",
    });
    expect(getFaceCard(JAB)?.primaryEffects?.[0]).toMatchObject({ type: "damage", amount: 1 });
    const dash = getFaceCard(asFaceCardId("face-dash"));
    expect(dash?.sequenceRole).toBe("extender");
    expect(dash === undefined ? false : secondaryMatches(dash, { sequenceRole: "extender" })).toBe(true);
    const projectile = getFaceCard(asFaceCardId("face-projectile"));
    expect(projectile?.faceType).toBe("projectile");
    expect(projectile === undefined ? false : secondaryMatches(projectile, { faceType: "projectile" })).toBe(true);
    const kick = getFaceCard(asFaceCardId("face-flash-kick"));
    expect(kick?.hitStrength).toBe("light");
    expect(kick?.hitType).toBe("kick");
    expect(kick === undefined ? false : secondaryMatches(kick, { hitStrength: "light", hitType: "kick" })).toBe(true);
    expect(kick === undefined ? false : secondaryMatches(kick, { hitType: "punch" })).toBe(false);
    for (const face of ALL_FACE_CARDS) {
      if ((face.primaryEffects?.length ?? 0) === 0) continue;
      expect(face.hitStrength, face.id).toBeDefined();
      expect(face.hitType, face.id).toBeDefined();
    }
    for (const creature of ALL_CREATURES) {
      for (const technique of creature.techniques ?? []) {
        expect(technique.hitStrength, technique.id).toBeDefined();
        expect(technique.hitType, technique.id).toBeDefined();
      }
    }
  });
});

describe("English creature printing", () => {
  it("prints attack lines as Name: body", () => {
    const attack: AttackDefinition = {
      id: asAttackId("attack-example-heavy-axe"),
      name: "Heavy Axe",
      kind: "basic",
      requires: { martial: 2 },
      range: false,
      rulesText: "[Strike 3].",
    };
    expect(formatAttackLine(attack)).toBe("Heavy Axe: [Strike 3].");
  });

  it("prints Requires and Spend when an attack has both", () => {
    const attack: AttackDefinition = {
      id: asAttackId("attack-example-war-charge"),
      name: "War Charge",
      kind: "special",
      requires: { martial: 1, wild: 1 },
      discards: { martial: 1 },
      range: false,
      rulesText: "[Strike 4].",
    };
    expect(formatAttackFuel(attack)).toBe("[Requires: Martial + Wild] [Spend: Martial]");
  });

  it("prints attack costs as Attr + Attr", () => {
    expect(formatAttackCost({ mechanical: 2 })).toBe("2 x Mechanical");
    expect(formatAttackCost({ martial: 1, toxin: 1 })).toBe("Martial + Toxin");
  });

  it("gives every Fighter a Throw Technique and leaves Throw cards unrestricted", () => {
    const ryu = ALL_CREATURES.find((creature) => creature.id === RYU);
    const closeThrow = ryu?.techniques?.find((technique) => technique.id === "technique-ryu-close-throw");
    expect(closeThrow?.name).toBe("Close Throw");
    expect(closeThrow?.combatRole).toBe("throw");
    expect(closeThrow?.primary).toEqual({ hitType: "punch" });
    expect(closeThrow?.secondary).toEqual({ hitStrength: "light" });
    expect(closeThrow?.rulesText).toBe("Blue Punch + Light: [Strike 2].");
    const vega = ALL_CREATURES.find((creature) => creature.id === VEGA);
    const rollingThrow = vega?.techniques?.find(
      (technique) => technique.id === "technique-vega-rolling-throw",
    );
    expect(rollingThrow?.name).toBe("Rolling Throw");
    expect(rollingThrow?.combatRole).toBe("throw");
    expect(rollingThrow?.colors).toBeUndefined();
    expect(rollingThrow?.rulesText).toBe("Yellow Kick + Light: [Strike 2].");
    const magnus = ALL_CREATURES.find((creature) => creature.id === MAGNUS);
    expect(magnus?.colors).toEqual(["red", "yellow"]);
    const collar = magnus?.techniques?.find((technique) => technique.id === "technique-magnus-collar-tie");
    expect(collar?.colors).toEqual(["red", "yellow"]);
    expect(collar?.rulesText).toBe("Red or Yellow Heavy + Kick: [Strike 3].");
    const throwCards = ALL_CARDS.filter((card) =>
      ["card-shoulder-toss", "card-leg-catch", "card-close-toss"].includes(card.id),
    );
    expect(throwCards).toHaveLength(3);
    for (const card of throwCards) {
      expect(card.combatRole).toBe("throw");
      expect(card.fighterRestriction).toBeUndefined();
      expect(card.clashCost).toBe(1);
    }
  });

});

import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";
import { describe, expect, it } from "vitest";

const SCHEMA_DIR = dirname(fileURLToPath(import.meta.url));
const CONTENT_DIR = dirname(SCHEMA_DIR);

function readJson(path: string): Record<string, unknown> {
  return JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
}

function jsonFiles(directory: string): readonly string[] {
  return readdirSync(directory)
    .filter((name) => name.endsWith(".json") && !name.startsWith("_"))
    .map((name) => join(directory, name));
}

function formatErrors(
  errors: readonly { instancePath?: string; message?: string }[] | null | undefined,
): string {
  return (errors ?? [])
    .map((error) => `${error.instancePath || "/"} ${error.message ?? "invalid"}`)
    .join("\n");
}

const ajv = new Ajv2020({ allErrors: true, strict: true });
ajv.addSchema(readJson(join(SCHEMA_DIR, "defs.schema.json")));
ajv.addSchema(readJson(join(SCHEMA_DIR, "effect.schema.json")));

const validateCard = ajv.compile(readJson(join(SCHEMA_DIR, "card.schema.json")));
const validateCreature = ajv.compile(readJson(join(SCHEMA_DIR, "creature.schema.json")));
const validateFace = ajv.compile(readJson(join(SCHEMA_DIR, "face.schema.json")));
const validateLoadout = ajv.compile(readJson(join(SCHEMA_DIR, "loadout.schema.json")));

describe("catalogue JSON schemas", () => {
  it.each(jsonFiles(join(CONTENT_DIR, "cards")))("%s matches card.schema.json", (path) => {
    expect(validateCard(readJson(path)), formatErrors(validateCard.errors)).toBe(true);
  });

  it.each(jsonFiles(join(CONTENT_DIR, "creatures")))("%s matches creature.schema.json", (path) => {
    expect(validateCreature(readJson(path)), formatErrors(validateCreature.errors)).toBe(true);
  });

  it.each(jsonFiles(join(CONTENT_DIR, "faces")))("%s matches face.schema.json", (path) => {
    expect(validateFace(readJson(path)), formatErrors(validateFace.errors)).toBe(true);
  });

  it("accepts face-jab and rejects a kind token in the face id", () => {
    const jab = readJson(join(CONTENT_DIR, "faces", "face-jab.json"));
    expect(validateFace(jab), formatErrors(validateFace.errors)).toBe(true);
    for (const token of ["natural", "synthetic", "untyped"]) {
      expect(validateFace({ ...jab, id: `face-${token}-jab` })).toBe(false);
    }
  });

  it.each(jsonFiles(join(CONTENT_DIR, "loadouts")))("%s matches loadout.schema.json", (path) => {
    expect(validateLoadout(readJson(path)), formatErrors(validateLoadout.errors)).toBe(true);
  });

  it("rejects a ritual without a ritual region", () => {
    expect(
      validateCard({
        id: "card-example",
        name: "Example",
        type: "modify",
        subtypes: ["continuous"],
        attribute: "arcane",
        forge: { faces: 1, kind: "synthetic", attribute: "arcane", target: "own-die" },
        rulesText: "[Draw 1].",
      }),
    ).toBe(false);
  });

  it("rejects equipment missing mayTargetOpponent", () => {
    expect(
      validateCard({
        id: "card-example",
        name: "Example",
        type: "modify",
        subtypes: [],
        attribute: "martial",
        forge: { faces: 1, kind: "natural", attribute: "martial", target: "own-die" },
        rulesText: "[Empower 1].",
        equipment: { abilities: [] },
      }),
    ).toBe(false);
  });

  it("rejects an unknown effect type", () => {
    expect(
      validateCard({
        id: "card-example",
        name: "Example",
        type: "modify",
        subtypes: [],
        attribute: "arcane",
        forge: { faces: 1, kind: "synthetic", attribute: "arcane", target: "own-die" },
        rulesText: "Do a new verb.",
        effect: { effects: [{ type: "envenom", amount: 1 }] },
      }),
    ).toBe(false);
  });

  it("rejects heal without a target", () => {
    expect(
      validateCard({
        id: "card-example",
        name: "Example",
        type: "modify",
        subtypes: [],
        attribute: "luminar",
        forge: { faces: 1, kind: "natural", attribute: "luminar", target: "own-die" },
        rulesText: "[Heal 2].",
        effect: { effects: [{ type: "heal", amount: 2 }] },
      }),
    ).toBe(false);
  });

  it("rejects Shield pips of an attribute", () => {
    expect(
      validateFace({
        id: "face-shield",
        name: "Shield",
        kind: "untyped",
        symbol: "shield",
        rulesText: "",
        onAbsorb: [],
        maxOverloads: 1,
        forgeRestriction: null,
        pips: { luminar: 1 },
      }),
    ).toBe(false);
  });

  it("rejects an untyped face that is not Shield", () => {
    expect(
      validateFace({
        id: "face-star",
        name: "Star",
        kind: "untyped",
        symbol: "arcane",
        rulesText: "",
        onAbsorb: [],
        maxOverloads: 1,
        forgeRestriction: null,
      }),
    ).toBe(false);
  });

  it("accepts damage targeting every living enemy", () => {
    expect(
      validateCard({
        id: "card-example",
        name: "Example",
        type: "modify",
        subtypes: [],
        forge: { faces: 1, target: "own-die" },
        rulesText: "[Strike 1] each enemy.",
        effect: {
          effects: [{ type: "damage", amount: 1, target: { kind: "enemy-all" } }],
        },
      }),
    ).toBe(true);
  });

  it("accepts forge.effects and forge.rulesText alongside a play effect", () => {
    expect(
      validateCard({
        id: "card-example",
        name: "Example",
        type: "modify",
        subtypes: [],
        forge: {
          faces: 1,
          target: "own-die",
          effects: [{ type: "next-attack-bonus", amount: 1 }],
          rulesText: "[Empower 1].",
        },
        rulesText: "[Strike 2].",
        effect: {
          effects: [{ type: "damage", amount: 2, target: { kind: "choose-enemy" } }],
        },
      }),
    ).toBe(true);
  });

  it("accepts combatRole and clashCost, and rejects an unknown role", () => {
    const brace = readJson(join(CONTENT_DIR, "cards", "card-brace.json"));
    expect(
      validateCard({ ...brace, combatRole: "defense", clashCost: 0 }),
      formatErrors(validateCard.errors),
    ).toBe(true);
    expect(validateCard(brace), formatErrors(validateCard.errors)).toBe(true);
    expect(validateCard({ ...brace, combatRole: "guard" })).toBe(false);
  });

  it("accepts grab true and rejects grab false", () => {
    const lowBlow = readJson(join(CONTENT_DIR, "cards", "card-low-blow.json"));
    expect(validateCard(lowBlow), formatErrors(validateCard.errors)).toBe(true);
    expect(validateCard({ ...lowBlow, grab: true }), formatErrors(validateCard.errors)).toBe(true);
    expect(validateCard({ ...lowBlow, grab: false })).toBe(false);
  });

  it("accepts AST mark with a token", () => {
    expect(
      validateCard({
        id: "card-example",
        name: "Example",
        type: "modify",
        subtypes: [],
        forge: { faces: 1, target: "own-die" },
        rulesText: "[Mark 1 Toxin].",
        effect: {
          effects: [
            {
              op: "mark",
              token: "toxin",
              amount: { kind: "literal", value: 1 },
              target: { kind: "choose-enemy" },
            },
          ],
        },
      }),
    ).toBe(true);
  });
});

import { describe, expect, it } from "vitest";
import { getFaceCard } from "../content/faces.js";
import { DEFAULT_RULES_CONFIG } from "../model/config.js";
import type { CreatureDefinitionId, FaceCardId } from "../model/ids.js";
import type { GameState } from "../model/state.js";
import { createDraft } from "./draft.js";
import { grantMeter, setMeter, spendMeter } from "./meter.js";
import { advance } from "./reduce.js";
import {
  clampMeter,
  legalFaceActions,
  matchingTechniques,
  meterOf,
} from "../index.js";
import { declareFaceHit, showFaceCard, techniqueAction } from "../testing/cardHits.js";
import {
  asTestAttackId,
  asTestCreatureId,
  asTestFaceId,
  TEST_BODY_B,
  TEST_LEGEND,
  testAttack,
  testCreature,
  testFace,
} from "../testing/fixtures/index.js";
import { expectOk, newMatch, P1, P2, resolveOpenChain } from "../testing/scenario.js";

/** Test overlay for two-face techniques. Ids are fixtures, not catalogue fighters. */
const LARIAT = asTestFaceId("grappler-lariat");
const JAB = asTestFaceId("grappler-jab");
const COMMAND_GRAB = asTestFaceId("grappler-command-grab");
const GUARD = asTestFaceId("grappler-guard");
const MOVEMENT = asTestFaceId("grappler-movement");
const TAG = asTestFaceId("grappler-tag");
const GRAPPLER = asTestCreatureId("grappler");

const CONFIG = {
  ...DEFAULT_RULES_CONFIG,
  deckMinCards: 0,
  deckOutEnabled: false,
  consumeDiceOnFaceActions: true,
  maxFacesOfSameAttributePerDie: 6,
  startingMaxOnRollFacesPerDie: 6,
  faceDeckMaxCards: 24,
  faceDeckMaxPerAttribute: 12,
};

function installGrapplerCatalogue(): void {
  testFace({
    id: LARIAT,
    name: "Lariat",
    faceType: "attack",
    primaryEffects: [{ type: "damage", amount: 2, target: { kind: "declared-target" } }],
    secondaryEffects: [{ type: "next-attack-bonus", amount: 1 }],
  });
  testFace({
    id: JAB,
    name: "Jab",
    faceType: "attack",
    primaryEffects: [{ type: "damage", amount: 1, target: { kind: "declared-target" } }],
    secondaryEffects: [{ type: "damage", amount: 1, target: { kind: "declared-target" } }],
  });
  testFace({
    id: COMMAND_GRAB,
    name: "Command Grab",
    faceType: "grab",
    primaryEffects: [{ type: "damage", amount: 1, target: { kind: "declared-target" } }],
    secondaryEffects: [{ type: "next-attack-bonus", amount: 1 }],
  });
  testFace({
    id: GUARD,
    name: "Guard",
    faceType: "guard",
    primaryEffects: [
      { type: "grant-shield", amount: 1, target: { kind: "source-creature" } },
    ],
    secondaryEffects: [
      { type: "grant-shield", amount: 1, target: { kind: "source-creature" } },
    ],
  });
  testFace({
    id: MOVEMENT,
    name: "Movement",
    faceType: "attack",
    primaryEffects: [],
    secondaryEffects: [],
  });
  testFace({
    id: TAG,
    name: "Tag",
    faceType: "tag",
    primaryEffects: [],
    secondaryEffects: [],
  });
  testCreature({
    id: GRAPPLER,
    name: "Grappler",
    life: 16,
    attacks: [
      testAttack({
        id: asTestAttackId("grappler-stub"),
        name: "Stub",
        effect: { type: "damage", amount: 1, target: { kind: "declared-target" } },
      }),
    ],
    techniques: [
      {
        id: "technique-grappler-power-lariat",
        name: "Power Lariat",
        primaryFaceId: LARIAT,
        hitStrength: "heavy",
        hitType: "punch",
        secondary: { faceType: "grab" },
        sequenceRole: "starter",
        effects: [{ type: "damage", amount: 3, target: { kind: "declared-target" } }],
      },
      {
        id: "technique-grappler-lariat-guard",
        name: "Lariat Guard",
        primaryFaceId: LARIAT,
        hitStrength: "medium",
        hitType: "punch",
        secondary: { faceType: "guard" },
        sequenceRole: "starter",
        effects: [{ type: "damage", amount: 2, target: { kind: "declared-target" } }],
      },
      {
        id: "technique-grappler-jab-command",
        name: "Jab Command",
        primaryFaceId: JAB,
        hitStrength: "light",
        hitType: "punch",
        secondary: { faceId: COMMAND_GRAB },
        sequenceRole: "starter",
        effects: [{ type: "damage", amount: 2, target: { kind: "declared-target" } }],
      },
    ],
  });
}

const SQUAD: readonly CreatureDefinitionId[] = [GRAPPLER, TEST_BODY_B, TEST_LEGEND];
function grapplerMatch(): GameState {
  installGrapplerCatalogue();
  return newMatch({
    config: CONFIG,
    players: [
      {
        id: P1,
        squad: SQUAD,
        deck: [],
      },
      {
        id: P2,
        squad: SQUAD,
        deck: [],
      },
    ],
  });
}

const PRIMARY: readonly FaceCardId[] = [LARIAT, JAB, COMMAND_GRAB, GUARD, MOVEMENT, TAG];
const SECONDARY: readonly FaceCardId[] = [COMMAND_GRAB, GUARD, LARIAT, JAB, MOVEMENT, TAG];

function creatureAt(state: GameState, playerId: typeof P1 | typeof P2, index: number) {
  const id = state.players[playerId]?.creatureIds[index];
  if (id === undefined) throw new Error("missing fighter");
  return id;
}

function show(
  state: GameState,
  playerId: typeof P1 | typeof P2,
  dieIndex: number,
  slotIndex: number,
): GameState {
  const layout = dieIndex === 0 ? PRIMARY : SECONDARY;
  const faceId = layout[slotIndex];
  if (faceId === undefined) throw new Error("slot");
  return showFaceCard(state, creatureAt(state, playerId, dieIndex), faceId);
}

function activeId(state: GameState, playerId: typeof P1 | typeof P2) {
  return state.players[playerId]!.activeCreatureId;
}

function useTech(state: GameState, techniqueId: string) {
  const declared = advance(state, techniqueAction(state, P1, activeId(state, P1), techniqueId));
  if (!declared.ok) return declared;
  return { ...declared, state: resolveOpenChain(declared.state) };
}

function damageOf(state: GameState, playerId: typeof P1 | typeof P2): number {
  return state.creatures[activeId(state, playerId)]?.damage ?? 0;
}

function shieldsOf(state: GameState, playerId: typeof P1 | typeof P2): number {
  return state.creatures[activeId(state, playerId)]?.shields ?? 0;
}

describe("029 fighter combat core", () => {
  it("Grappler die has named typed faces with primary/secondary", () => {
    installGrapplerCatalogue();
    expect(getFaceCard(LARIAT)?.faceType).toBe("attack");
    expect(getFaceCard(LARIAT)?.primaryEffects?.[0]).toMatchObject({
      type: "damage",
      amount: 2,
    });
    expect(getFaceCard(COMMAND_GRAB)?.faceType).toBe("grab");
    expect(getFaceCard(COMMAND_GRAB)?.secondaryEffects?.[0]).toMatchObject({
      type: "next-attack-bonus",
      amount: 1,
    });
    expect(getFaceCard(LARIAT)?.faceType).toBe("attack");
    const state = grapplerMatch();
    expect(state.phase).toBe("actions");
    expect(state.players[P1]?.dieIds).toEqual([]);
  });

  it("a Lariat card hit deals light-or-face Strike from the rewritten card", () => {
    let state = grapplerMatch();
    state = show(state, P1, 0, 0);
    const before = damageOf(state, P2);
    const meterBefore = meterOf(state, P1);
    const result = resolveOpenChain(expectOk(declareFaceHit(state, P1, activeId(state, P1))));
    expect(damageOf(result, P2)).toBe(before + 1);
    expect(meterOf(result, P1)).toBe(meterBefore + 2);
    expect(legalFaceActions(result, P1)).toEqual([]);
  });

  it("Power Lariat + Grab-type applies base 3 + Grab Secondary (+1 damage)", () => {
    let state = grapplerMatch();
    state = show(state, P1, 0, 0);
    state = show(state, P1, 1, 0);
    const before = damageOf(state, P2);
    const meterBefore = meterOf(state, P1);
    const matches = matchingTechniques(state, P1, activeId(state, P1));
    expect(matches.some((m) => m.techniqueId === "technique-grappler-power-lariat")).toBe(true);
    const result = expectOk(
      useTech(state, "technique-grappler-power-lariat"),
    );
    expect(damageOf(result, P2)).toBe(before + 4);
    expect(meterOf(result, P1)).toBe(meterBefore + 4);
  });

  it("Lariat + Guard resolves differently (damage 2 + self Shield)", () => {
    let state = grapplerMatch();
    state = show(state, P1, 0, 0);
    state = show(state, P1, 1, 1);
    const beforeDmg = damageOf(state, P2);
    const beforeShield = shieldsOf(state, P1);
    const result = expectOk(
      useTech(state, "technique-grappler-lariat-guard"),
    );
    expect(damageOf(result, P2)).toBe(beforeDmg + 2);
    expect(shieldsOf(result, P1)).toBe(beforeShield);
  });

  it("specific-face secondary requirement (Jab + Command Grab id)", () => {
    let state = grapplerMatch();
    state = show(state, P1, 0, 1);
    state = show(state, P1, 1, 0);
    const before = damageOf(state, P2);
    const result = expectOk(
      useTech(state, "technique-grappler-jab-command"),
    );
    expect(damageOf(result, P2)).toBe(before + 3);
  });

  it("resolves a technique when the primary face is showing on either die", () => {
    let owned = grapplerMatch();
    owned = show(owned, P1, 0, 0);
    owned = show(owned, P1, 1, 0);
    const active = activeId(owned, P1);
    expect(matchingTechniques(owned, P1, active).map((match) => match.techniqueId)).toContain("technique-grappler-power-lariat");
    const ownedBefore = damageOf(owned, P2);
    const ownedResult = expectOk(
      useTech(owned, "technique-grappler-power-lariat"),
    );
    expect(damageOf(ownedResult, P2)).toBe(ownedBefore + 4);
    expect(ownedResult.log.some((entry) => entry.event.type === "technique-used")).toBe(true);

    let swapped = grapplerMatch();
    swapped = show(swapped, P1, 0, 2);
    swapped = show(swapped, P1, 1, 2);
    const swappedActive = activeId(swapped, P1);
    expect(matchingTechniques(swapped, P1, swappedActive).map((match) => match.techniqueId)).toContain("technique-grappler-power-lariat");
    const swappedBefore = damageOf(swapped, P2);
    const swappedResult = expectOk(
      useTech(swapped, "technique-grappler-power-lariat"),
    );
    expect(damageOf(swappedResult, P2)).toBe(swappedBefore + 4);
    expect(swappedResult.log.some((entry) => {
      const event = entry.event;
      return (
        event.type === "technique-used" &&
        event.primaryFaceCardId === LARIAT &&
        event.secondaryFaceCardId === COMMAND_GRAB
      );
    })).toBe(true);
  });

  it("illegal: wrong face, unrolled die, same die as secondary, non-matching secondary", () => {
    let state = grapplerMatch();
    state = show(state, P1, 0, 4);
    const noPrimary = advance(state, {
      type: "USE_FACE",
      playerId: P1,
      creatureId: activeId(state, P1),
    });
    expect(noPrimary.ok).toBe(false);
    if (!noPrimary.ok) expect(noPrimary.state).toBe(state);

    const unrolled = grapplerMatch();
    expect(unrolled.players[P1]?.hand ?? []).toEqual([]);
    expect(advance(unrolled, { type: "USE_FACE", playerId: P1, creatureId: activeId(unrolled, P1) }).ok).toBe(
      false,
    );

    let same = grapplerMatch();
    same = show(same, P1, 0, 0);
    same = show(same, P1, 1, 0);
    const sameCard = same.players[P1]!.hand[0]!;
    const sameFail = advance(same, {
      type: "USE_TECHNIQUE",
      playerId: P1,
      creatureId: activeId(same, P1),
      techniqueId: "technique-grappler-power-lariat",
      primaryCardInstanceId: sameCard,
      secondaryCardInstanceId: sameCard,
    });
    expect(sameFail.ok).toBe(false);
    if (!sameFail.ok) {
      expect(sameFail.state).toBe(same);
      expect(sameFail.error).toBe("ATTACK_NOT_FUELLED");
    }

    let mismatch = grapplerMatch();
    mismatch = show(mismatch, P1, 0, 0);
    mismatch = show(mismatch, P1, 1, 1);
    const mismatchHand = mismatch.players[P1]?.hand ?? [];
    const mismatchFail = advance(mismatch, {
      type: "USE_TECHNIQUE",
      playerId: P1,
      creatureId: activeId(mismatch, P1),
      techniqueId: "technique-grappler-power-lariat",
      primaryCardInstanceId: mismatchHand[0]!,
      secondaryCardInstanceId: mismatchHand[1]!,
    });
    expect(mismatchFail.ok).toBe(false);
    if (!mismatchFail.ok) {
      expect(mismatchFail.state).toBe(mismatch);
      expect(mismatchFail.error).toBe("ATTACK_NOT_FUELLED");
    }
  });

  it("Meter query / grant / spend / set clamp; new actions do not change Meter", () => {
    const state = grapplerMatch();
    expect(meterOf(state, P1)).toBe(0);
    expect(clampMeter(99, 8)).toBe(8);
    expect(clampMeter(-3, 8)).toBe(0);

    const draft = createDraft(state);
    grantMeter(draft, P1, 3);
    expect(draft.players[P1]?.meter).toBe(3);
    setMeter(draft, P1, 100);
    expect(draft.players[P1]?.meter).toBe(draft.config.meterCap);
    expect(spendMeter(draft, P1, 2)).toBeNull();
    expect(draft.players[P1]?.meter).toBe(draft.config.meterCap - 2);
    expect(spendMeter(draft, P1, 99)).toBe("INSUFFICIENT_METER");

    let play = grapplerMatch();
    play = {
      ...play,
      players: { ...play.players, [P1]: { ...play.players[P1]!, meter: 5 } },
    };
    play = show(play, P1, 0, 0);
    const afterFace = resolveOpenChain(expectOk(declareFaceHit(play, P1, activeId(play, P1))));
    expect(meterOf(afterFace, P1)).toBe(7);

    let tech = grapplerMatch();
    tech = {
      ...tech,
      players: { ...tech.players, [P1]: { ...tech.players[P1]!, meter: 4 } },
    };
    tech = show(tech, P1, 0, 0);
    tech = show(tech, P1, 1, 0);
    const afterTech = expectOk(useTech(tech, "technique-grappler-power-lariat"));
    expect(meterOf(afterTech, P1)).toBe(8);
  });

  it("extensibility: second fixture fighter uses the same code path", () => {
    const strikerFace = asTestFaceId("fixture-striker-slash");
    const boostFace = asTestFaceId("fixture-striker-boost");
    const fillerA = asTestFaceId("fixture-striker-a");
    const fillerB = asTestFaceId("fixture-striker-b");
    const fillerC = asTestFaceId("fixture-striker-c");
    const fillerD = asTestFaceId("fixture-striker-d");
    const striker = asTestCreatureId("fixture-striker");

    testFace({
      id: strikerFace,
      name: "Slash",
      faceType: "attack",
      primaryEffects: [{ type: "damage", amount: 3, target: { kind: "declared-target" } }],
      secondaryEffects: [],
    });
    testFace({
      id: boostFace,
      name: "Boost",
      faceType: "grab",
      primaryEffects: [],
      secondaryEffects: [{ type: "next-attack-bonus", amount: 2 }],
    });
    for (const id of [fillerA, fillerB, fillerC, fillerD] as const) {
      testFace({
        id,
        name: "Filler",
        faceType: "attack",
        primaryEffects: [],
        secondaryEffects: [],
      });
    }
    testCreature({
      id: striker,
      name: "Striker",
      life: 12,
      attacks: [
        testAttack({
          id: asTestAttackId("fixture-striker-stub"),
          name: "Stub",
          effect: { type: "damage", amount: 1, target: { kind: "declared-target" } },
        }),
      ],
      techniques: [
        {
          id: "technique-fixture-striker-power-slash",
          name: "Power Slash",
          primaryFaceId: strikerFace as FaceCardId,
          hitStrength: "heavy",
          hitType: "punch",
          secondary: { faceType: "grab" },
          sequenceRole: "starter",
          effects: [{ type: "damage", amount: 2, target: { kind: "declared-target" } }],
        },
      ],
    });

    let state = newMatch({
      config: CONFIG,
      players: [
        {
          id: P1,
          squad: [striker, TEST_BODY_B, TEST_LEGEND],
          deck: [],
        },
        {
          id: P2,
          squad: [striker, TEST_BODY_B, TEST_LEGEND],
          deck: [],
        },
      ],
    });
    state = showFaceCard(state, activeId(state, P1), strikerFace);
    state = showFaceCard(state, state.players[P1]!.creatureIds[1]!, boostFace);
    const before = damageOf(state, P2);
    const declared = expectOk(
      advance(state, techniqueAction(state, P1, activeId(state, P1), "technique-fixture-striker-power-slash")),
    );
    const result = resolveOpenChain(declared);
    expect(damageOf(result, P2)).toBe(before + 4);
  });
});

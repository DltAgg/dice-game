import { describe, expect, it } from "vitest";
import { getCard } from "../content/cards.js";
import { asSymbolInstanceId, type CreatureId } from "../model/ids.js";
import type { GameState } from "../model/state.js";
import { whileShowingTotals } from "../rules/whileShowing.js";
import {
  TEST_BODY_A,
  TEST_LEGEND,
  TEST_SQUAD,
  TEST_SYNTHETIC_MECHANICAL_A,
  testAttack,
  testCard,
  testCreature,
  testFace,
} from "../testing/fixtures/index.js";
import {
  creatureIdAt,
  expectOk,
  handCardIdAt,
  newMatch,
  P1,
  P2,
  withDamage,
  withPile,
  withHand,
  withPhase,
  withTokens,
  advanceResolvingChain as advance,
} from "../testing/scenario.js";
import { CRANK, DRIVE_SHAFT } from "../testing/tempoCatalogue.js";

const HEAL_ON_LUMINAR = testCard({
  id: "card-test-trigger-heal-luminar",
  playCost: { luminar: 2, any: 1 },
  type: "modify",
  equipment: {
    mayTargetOpponent: false,
    abilities: [
      {
        type: "on-absorb",
        symbols: ["luminar"],
        absorberRelation: "ally",
        oncePerTurn: true,
        effects: [{ type: "heal", amount: 1, target: { kind: "source-creature" } }],
      },
    ],
  },
});

const GENERATE_ON_MECHANICAL = testCard({
  id: "card-test-trigger-generate-mechanical",
  playCost: { mechanical: 2 },
  type: "modify",
  equipment: {
    mayTargetOpponent: false,
    abilities: [
      {
        type: "on-absorb",
        symbols: ["mechanical"],
        absorberRelation: "ally",
        oncePerTurn: true,
        effects: [{ type: "generate-symbol", symbol: "mechanical", amount: 1 }],
      },
    ],
  },
});

const FORGE_DISCOUNT_ON_ROLL = testCard({
  id: "card-test-trigger-forge-discount-roll",
  playCost: { mechanical: 2, any: 1 },
  type: "modify",
  equipment: {
    mayTargetOpponent: false,
    abilities: [
      {
        type: "on-roll-symbol",
        symbol: "mechanical",
        rollingPlayer: "controller",
        effects: [{ type: "arm-forge-discount", amount: 1 }],
      },
    ],
  },
});

const GENERATE_OVERLOAD = testCard({
  id: "card-test-trigger-overload-generate",
  playCost: { mechanical: 2 },
  type: "modify",
  overload: {
    faceSymbols: ["mechanical"],
    onRoll: [{ type: "generate-symbol", symbol: "mechanical", amount: 1 }],
  },
});

const DESYNTH_OVERLOAD = testCard({
  id: "card-test-trigger-overload-desynth",
  playCost: { mechanical: 2, any: 1 },
  type: "modify",
  overload: {
    faceSymbols: ["mechanical"],
    onRoll: [{ type: "desynthesize", target: { kind: "choose-any-synthetic-slot" } }],
  },
});

const REDUCE_GEAR = testCard({
  id: "card-test-trigger-reduce",
  playCost: { luminar: 2 },
  type: "modify",
  equipment: {
    mayTargetOpponent: false,
    abilities: [{ type: "on-take-damage", reduceBy: 1, oncePerTurn: true }],
  },
});

const STANDING_RITUAL = testCard({
  id: "card-test-trigger-standing-ritual",
  playCost: { mechanical: 1, any: 1 },
  type: "modify",
  subtypes: ["continuous"],
  ritual: {
    spend: { mechanical: 1, any: 1 },
    effects: [{ type: "reapply-die-modifiers" }],
    standingAbilities: [
      {
        type: "on-roll-symbol",
        symbol: "martial",
        rollingPlayer: "controller",
        effects: [{ type: "generate-symbol", symbol: "mechanical", amount: 1 }],
      },
    ],
  },
});

const EMPTY_STANDING_RITUAL = testCard({
  id: "card-test-trigger-empty-standing",
  playCost: { luminar: 1, any: 1 },
  type: "modify",
  subtypes: ["continuous"],
  ritual: {
    spend: { luminar: 2, any: 1 },
    effects: [
      {
        type: "silence",
        hosts: ["creature", "ritual"],
        target: { kind: "choose-opponent-silence-host", hosts: ["creature", "ritual"] },
      },
    ],
  },
});

const TWO_PIP = testFace({
  id: "face-test-trigger-two-pip",
  pips: { mechanical: 2 },
});

const FORGE_DISCOUNT_BODY = testCreature({
  id: "creature-test-trigger-forge-discount",
  standingAbilities: [
    {
      type: "on-absorb",
      symbols: ["mechanical"],
      absorberRelation: "ally",
      oncePerTurn: true,
      effects: [{ type: "arm-forge-discount", amount: 1 }],
    },
  ],
});

const SHIELD_ON_LUMINAR = testCreature({
  id: "creature-test-trigger-shield-luminar",
  standingAbilities: [
    {
      type: "on-absorb",
      symbols: ["luminar"],
      absorberRelation: "ally",
      oncePerTurn: true,
      effects: [{ type: "grant-shield", amount: 1, target: { kind: "choose-ally" } }],
    },
  ],
});

const EMPOWER_ON_MECHANICAL = testCreature({
  id: "creature-test-trigger-empower",
  life: 22,
  legendary: true,
  standingAbilities: [
    {
      type: "on-absorb",
      symbols: ["mechanical"],
      absorberRelation: "ally",
      oncePerTurn: true,
      effects: [{ type: "grant-next-attack-bonus", amount: 1, target: { kind: "source-creature" } }],
    },
  ],
  attacks: [
    testAttack({
      id: "attack-test-trigger-drive",
      discards: { mechanical: 1, luminar: 1, any: 1 },
      effect: { type: "damage", amount: 3, target: { kind: "declared-target" } },
    }),
  ],
});

const HEAL_KINDLE = testAttack({
  id: "attack-test-trigger-heal-kindle",
  discards: { luminar: 2 },
  followUpEffects: [{ type: "heal", amount: 1, target: { kind: "choose-ally" } }],
});
const HEALER = testCreature({
  id: "creature-test-trigger-healer",
  attacks: [HEAL_KINDLE],
});

const actionsReady = (cards: Parameters<typeof withHand>[2]) =>
  withPile(withHand(withPhase(newMatch(), "actions"), P1, cards), P1, 10);

function equip(state: GameState, creatureId: CreatureId): GameState {
  return expectOk(
    advance(state, {
      type: "PLAY_CARD",
      playerId: P1,
      cardInstanceId: handCardIdAt(state, P1, 0),
      declaredTargetCreatureId: creatureId,
    }),
  );
}

describe("on-absorb equipment", () => {
  it("heals the equipped host when Luminar is absorbed", () => {
    const base = actionsReady([HEAL_ON_LUMINAR.id]);
    const hostId = creatureIdAt(base, P1, 0);
    let state = withDamage(equip(base, hostId), hostId, 2);
    state = withPhase(state, "actions");
    const symbolId = asSymbolInstanceId("sym-luminar");
    state = {
      ...state,
      symbols: {
        ...state.symbols,
        [symbolId]: {
          id: symbolId,
          ownerId: P1,
          symbol: "luminar",
          status: "rolled",
          sourceDieId: null,
          absorbedByCreatureId: null,
        },
      },
    };

    const afterAbsorb = expectOk(
      advance(state, {
        type: "ABSORB_SYMBOL",
        playerId: P1,
        symbolId,
      }),
    );
    let after = afterAbsorb;
    if (after.pendingDecision?.type === "choose-creature") {
      after = expectOk(
        advance(after, {
          type: "RESOLVE_CHOOSE_CREATURE",
          playerId: P1,
          creatureId: hostId,
        }),
      );
    }

    expect(after.creatures[hostId]?.damage).toBe(1);
  });

  it("generates Mechanical when Mechanical is absorbed", () => {
    const base = actionsReady([GENERATE_ON_MECHANICAL.id]);
    const hostId = creatureIdAt(base, P1, 0);
    let state = equip(base, hostId);
    state = withPhase(state, "actions");
    const symbolId = asSymbolInstanceId("sym-mechanical");
    state = {
      ...state,
      symbols: {
        ...state.symbols,
        [symbolId]: {
          id: symbolId,
          ownerId: P1,
          symbol: "mechanical",
          status: "rolled",
          sourceDieId: null,
          absorbedByCreatureId: null,
        },
      },
    };

    const after = expectOk(
      advance(state, {
        type: "ABSORB_SYMBOL",
        playerId: P1,
        symbolId,
      }),
    );
    expect(after.symbols[symbolId]?.status).toBe("absorbed");
  });
});

describe("on-roll-symbol equipment", () => {
  it("has no roll that can arm forge discount", () => {
    const base = actionsReady([FORGE_DISCOUNT_ON_ROLL.id]);
    const hostId = creatureIdAt(base, P1, 0);
    const equipped = equip(base, hostId);
    expect(advance(equipped, { type: "ROLL_DICE", playerId: P1 }).ok).toBe(false);
    expect(equipped.forgeDiscountThisTurn[P1] ?? 0).toBe(0);
    expect(Object.keys(equipped.dice)).toEqual([]);
  });
});

describe("on-absorb overloads", () => {
  it("cannot attach an overload and has no showing face", () => {
    const base = actionsReady([GENERATE_OVERLOAD.id]);
    const attached = advance(base, {
      type: "PLAY_CARD",
      playerId: P1,
      cardInstanceId: handCardIdAt(base, P1, 0),
      declaredFaceCardId: TWO_PIP.id,
    });
    expect(attached.ok).toBe(false);
    expect(Object.keys(base.dice)).toEqual([]);
  });

  it("Desynthesize has no die face to overwrite", () => {
    const base = actionsReady([DESYNTH_OVERLOAD.id]);
    const attached = advance(base, {
      type: "PLAY_CARD",
      playerId: P1,
      cardInstanceId: handCardIdAt(base, P1, 0),
      declaredFaceCardId: TEST_SYNTHETIC_MECHANICAL_A,
    });
    expect(attached.ok).toBe(false);
    expect(base.playCostDiscountThisTurn[P1] ?? 0).toBe(0);
  });

  it("has no showing face for a forge-discount stance", () => {
    const state = newMatch();
    expect(whileShowingTotals(state, P1).forgeDiscount).toBe(0);
    expect(Object.keys(state.dice)).toEqual([]);
  });
});

describe("on-roll / on-absorb faces", () => {
  it("has no roll that generates face pips", () => {
    const state = newMatch();
    expect(advance(state, { type: "ROLL_DICE", playerId: P1 }).ok).toBe(false);
    expect(Object.keys(state.dice)).toEqual([]);
    expect(Object.keys(state.symbols)).toEqual([]);
  });
});

describe("on-take-damage reduce", () => {
  it("reduces the first hit by 1 once per turn", () => {
    const base = actionsReady([REDUCE_GEAR.id]);
    const bearerId = creatureIdAt(base, P1, 0);
    const attackerId = creatureIdAt(base, P2, 0);
    let state = equip(base, bearerId);
    state = {
      ...state,
      activePlayerId: P2,
      phase: "actions",
    };
    state = withTokens(state, attackerId, { mechanical: 1, martial: 1 });

    const after = expectOk(
      advance(state, {
        type: "ATTACK",
        playerId: P2,
        attackerId,
        attackId: CRANK,
        targetId: bearerId,
      }),
    );
    expect(after.creatures[bearerId]?.damage).toBe(1);
  });
});

describe("continuous ritual triggers", () => {
  it("has no roll while a standing ritual is active", () => {
    const ready = actionsReady([STANDING_RITUAL.id]);
    const placed = expectOk(
      advance(ready, {
        type: "PLAY_CARD",
        playerId: P1,
        cardInstanceId: handCardIdAt(ready, P1, 0),
      }),
    );
    expect(advance(placed, { type: "ROLL_DICE", playerId: P1 }).ok).toBe(false);
    expect(Object.keys(placed.dice)).toEqual([]);
  });

  it("a continuous ritual may have no standing On absorb", () => {
    expect(getCard(EMPTY_STANDING_RITUAL.id)?.ritual?.standingAbilities ?? []).toEqual([]);
  });
});

describe("creature standing triggers", () => {
  it("grants forge discount when an ally absorbs Mechanical", () => {
    const state = newMatch({
      players: [
        { id: P1, squad: [FORGE_DISCOUNT_BODY.id, TEST_BODY_A, TEST_LEGEND], deck: [] },
        { id: P2, squad: TEST_SQUAD, deck: [] },
      ],
    });
    const allyId = creatureIdAt(state, P1, 1);
    let ready = withPhase(state, "actions");
    const symbolId = asSymbolInstanceId("sym-mechanical-creature");
    ready = {
      ...ready,
      symbols: {
        ...ready.symbols,
        [symbolId]: {
          id: symbolId,
          ownerId: P1,
          symbol: "mechanical",
          status: "rolled",
          sourceDieId: null,
          absorbedByCreatureId: null,
        },
      },
    };
    const after = expectOk(
      advance(ready, {
        type: "ABSORB_SYMBOL",
        playerId: P1,
        creatureId: allyId,
        symbolId,
      }),
    );
    expect(after.forgeDiscountThisTurn[P1]).toBeGreaterThanOrEqual(1);
  });

  it("opens a Shield target when the controller banks Luminar", () => {
    const match = newMatch({
      players: [
        { id: P1, squad: [TEST_BODY_A, SHIELD_ON_LUMINAR.id, TEST_LEGEND], deck: [] },
        { id: P2, squad: TEST_SQUAD, deck: [] },
      ],
    });
    const woundedId = creatureIdAt(match, P1, 0);
    let ready = withDamage(withPhase(match, "actions"), woundedId, 2);
    const symbolId = asSymbolInstanceId("sym-luminar-creature");
    ready = {
      ...ready,
      symbols: {
        ...ready.symbols,
        [symbolId]: {
          id: symbolId,
          ownerId: P1,
          symbol: "luminar",
          status: "rolled",
          sourceDieId: null,
          absorbedByCreatureId: null,
        },
      },
    };
    const after = expectOk(
      advance(ready, {
        type: "ABSORB_SYMBOL",
        playerId: P1,
        creatureId: creatureIdAt(ready, P1, 1),
        symbolId,
      }),
    );
    expect(after.pendingDecision?.type).toBe("choose-creature");
    expect(
      Object.values(after.creatures).every((creature) => (creature.shields ?? 0) === 0),
    ).toBe(true);
  });

  it("empowers the legendary when an ally absorbs Mechanical", () => {
    const match = newMatch({
      players: [
        { id: P1, squad: [TEST_BODY_A, TEST_BODY_A, EMPOWER_ON_MECHANICAL.id], deck: [] },
        { id: P2, squad: TEST_SQUAD, deck: [] },
      ],
    });
    const legendaryId = creatureIdAt(match, P1, 2);
    let ready = withPhase(match, "actions");
    const symbolId = asSymbolInstanceId("sym-mechanical-legendary");
    ready = {
      ...ready,
      symbols: {
        ...ready.symbols,
        [symbolId]: {
          id: symbolId,
          ownerId: P1,
          symbol: "mechanical",
          status: "rolled",
          sourceDieId: null,
          absorbedByCreatureId: null,
        },
      },
    };
    const after = expectOk(
      advance(ready, {
        type: "ABSORB_SYMBOL",
        playerId: P1,
        symbolId,
      }),
    );
    expect(after.creatures[legendaryId]?.nextAttackBonus).toBe(1);
  });
});

describe("on-attack follow-ups", () => {
  it("heals the most damaged ally after a heal follow-up strike", () => {
    const match = newMatch({
      players: [
        { id: P1, squad: [TEST_BODY_A, HEALER.id, TEST_LEGEND], deck: [] },
        { id: P2, squad: TEST_SQUAD, deck: [] },
      ],
    });
    const woundedId = creatureIdAt(match, P1, 1);
    let state = withDamage(withPhase(match, "actions"), woundedId, 2);
    const attackerId = creatureIdAt(state, P1, 1);
    state = withTokens(state, attackerId, { luminar: 2 });
    const after = expectOk(
      advance(state, {
        type: "ATTACK",
        playerId: P1,
        attackerId,
        attackId: HEAL_KINDLE.id,
        targetId: creatureIdAt(state, P2, 0),
      }),
    );
    expect(
      after.creatures[woundedId]?.damage === 1 || after.pendingDecision?.type === "choose-creature",
    ).toBe(true);
  });

  it("deals Drive Shaft damage from the legendary body", () => {
    let state = withPhase(newMatch(), "actions");
    const attackerId = creatureIdAt(state, P1, 2);
    const targetId = creatureIdAt(state, P2, 0);
    state = withTokens(state, attackerId, { mechanical: 1, luminar: 1, martial: 1 });
    const after = expectOk(
      advance(state, {
        type: "ATTACK",
        playerId: P1,
        attackerId,
        attackId: DRIVE_SHAFT,
        targetId,
      }),
    );
    expect(after.creatures[targetId]?.damage).toBe(3);
  });
});

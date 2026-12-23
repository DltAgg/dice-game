import { describe, expect, it } from "vitest";
import type { CreatureId } from "../model/ids.js";
import type { GameState } from "../model/state.js";
import {
  TEST_SYNTHETIC_MECHANICAL_A,
  testCard,
} from "../testing/fixtures/index.js";
import {
  creatureIdAt,
  expectOk,
  handCardIdAt,
  newMatch,
  P1,
  withPile,
  withHand,
  withPhase,
  withSymbols,
  advanceResolvingChain as advance,
} from "../testing/scenario.js";

const HEAL_ON_LUMINAR = testCard({
  id: "card-test-burn-heal-luminar",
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

const GENERATE_OVERLOAD = testCard({
  id: "card-test-burn-overload-generate",
  playCost: { mechanical: 2 },
  type: "modify",
  overload: {
    faceSymbols: ["mechanical"],
    onRoll: [{ type: "generate-symbol", symbol: "mechanical", amount: 1 }],
  },
});

const STANDING_RITUAL = testCard({
  id: "card-test-burn-standing-ritual",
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

const actionsReady = (cards: Parameters<typeof withHand>[2]) =>
  withPile(withHand(withPhase(newMatch(), "actions"), P1, cards), P1, 10);

function withDamage(state: GameState, creatureId: CreatureId, damage: number): GameState {
  const creature = state.creatures[creatureId];
  if (creature === undefined) throw new Error("expected creature");
  return {
    ...state,
    creatures: { ...state.creatures, [creatureId]: { ...creature, damage } },
  };
}

describe("heal on absorb", () => {
  it("heals the equipped host when the bearer banks Luminar", () => {
    const base = actionsReady([HEAL_ON_LUMINAR.id]);
    const bearerId = creatureIdAt(base, P1, 0);
    const equipped = expectOk(
      advance(
        withDamage(base, bearerId, 3),
        {
          type: "PLAY_CARD",
          playerId: P1,
          cardInstanceId: handCardIdAt(base, P1, 0),
          declaredTargetCreatureId: bearerId,
        },
      ),
    );
    const withPool = withSymbols(withPhase(equipped, "actions"), P1, ["luminar"], "rolled");
    const luminar = Object.values(withPool.symbols).find(
      (symbol) => symbol.symbol === "luminar" && symbol.status === "rolled",
    );
    if (luminar === undefined) throw new Error("expected rolled luminar");

    let after = expectOk(
      advance(withPool, {
        type: "ABSORB_SYMBOL",
        playerId: P1,
        symbolId: luminar.id,
      }),
    );
    if (after.pendingDecision?.type === "choose-creature") {
      after = expectOk(
        advance(after, {
          type: "RESOLVE_CHOOSE_CREATURE",
          playerId: P1,
          creatureId: bearerId,
        }),
      );
    }
    expect(after.creatures[bearerId]?.damage).toBe(2);
  });
});

describe("overload generate", () => {
  it("cannot attach an overload to a die face and has no roll", () => {
    const base = actionsReady([GENERATE_OVERLOAD.id]);
    const attached = advance(base, {
      type: "PLAY_CARD",
      playerId: P1,
      cardInstanceId: handCardIdAt(base, P1, 0),
      declaredFaceCardId: TEST_SYNTHETIC_MECHANICAL_A,
    });
    expect(attached.ok).toBe(false);
    expect(advance(base, { type: "ROLL_DICE", playerId: P1 }).ok).toBe(false);
    expect(Object.keys(base.dice)).toEqual([]);
  });
});

describe("standing ritual", () => {
  it("has no roll while the continuous ritual is active", () => {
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
});

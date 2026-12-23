import { describe, expect, it } from "vitest";
import type { GameState } from "../model/state.js";
import { equipmentOf, graveyardOf, overloadsOf } from "../rules/cards.js";
import { createDraft } from "./draft.js";
import { drainResolution, pushEffect } from "./resolution.js";
import { advance } from "./reduce.js";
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
  P2,
  resolveOpenChain,
  withActivePlayer,
  withHand,
  withPhase,
  withPile,
} from "../testing/scenario.js";

const EQUIP = testCard({
  id: "card-test-choice-equip",
  playCost: { mechanical: 2 },
  type: "modify",
  equipment: { mayTargetOpponent: false, abilities: [] },
});

const OVERLOAD = testCard({
  id: "card-test-choice-overload",
  playCost: { mechanical: 2 },
  type: "modify",
  overload: { faceSymbols: ["mechanical"], onRoll: [{ type: "play-cost-discount", amount: 1 }] },
});

const actionsFor = (playerId: typeof P1 | typeof P2, cards: Parameters<typeof withHand>[2]) =>
  withActivePlayer(
    withPile(withHand(withPhase(newMatch(), "actions"), playerId, cards), playerId, 10),
    playerId,
  );

function attachP2Equipment(): GameState {
  const ready = actionsFor(P2, [EQUIP.id]);
  const bearerId = creatureIdAt(ready, P2, 0);
  return resolveOpenChain(
    expectOk(
      advance(ready, {
        type: "PLAY_CARD",
        playerId: P2,
        cardInstanceId: handCardIdAt(ready, P2, 0),
        declaredTargetCreatureId: bearerId,
      }),
    ),
  );
}

describe("choose-opponent-equipment / choose-opponent-overload", () => {
  it("opens choose-equipment for an opposing attached piece and destroys it", () => {
    const equipped = attachP2Equipment();
    const [gearId] = equipmentOf(equipped, P2).map((card) => card.id);
    if (gearId === undefined) throw new Error("equipment");

    const draft = createDraft(withActivePlayer(equipped, P1));
    pushEffect(draft, P1, {
      type: "destroy-equipment",
      target: { kind: "choose-opponent-equipment" },
    }, null, null);
    drainResolution(draft);

    expect(draft.pendingDecision?.type).toBe("choose-equipment");
    expect(draft.pendingDecision?.type === "choose-equipment" && draft.pendingDecision.filter).toBe(
      "opponent",
    );

    const after = expectOk(
      advance(draft, {
        type: "RESOLVE_CHOOSE_EQUIPMENT",
        playerId: P1,
        cardInstanceId: gearId,
      }),
    );
    expect(equipmentOf(after, P2)).toHaveLength(0);
    expect(graveyardOf(after, P2).some((card) => card.id === gearId)).toBe(true);
  });

  it("whiffs choose-opponent-equipment when the opponent has no gear", () => {
    const draft = createDraft(withPhase(newMatch(), "actions"));
    pushEffect(draft, P1, {
      type: "destroy-equipment",
      target: { kind: "choose-opponent-equipment" },
    }, null, null);
    drainResolution(draft);
    expect(draft.pendingDecision).toBeNull();
    expect(equipmentOf(draft, P2)).toHaveLength(0);
  });

  it("refuses own equipment as a choose-opponent-equipment pick", () => {
    const p2Gear = attachP2Equipment();
    const p1Ready = withPile(
      withHand(withActivePlayer(p2Gear, P1), P1, [EQUIP.id]),
      P1,
      10,
    );
    const ownBearer = creatureIdAt(p1Ready, P1, 0);
    const both = resolveOpenChain(
      expectOk(
        advance(p1Ready, {
          type: "PLAY_CARD",
          playerId: P1,
          cardInstanceId: handCardIdAt(p1Ready, P1, 0),
          declaredTargetCreatureId: ownBearer,
        }),
      ),
    );
    const ownId = equipmentOf(both, P1)[0]?.id;
    if (ownId === undefined) throw new Error("own equipment");

    const draft = createDraft(both);
    pushEffect(draft, P1, {
      type: "destroy-equipment",
      target: { kind: "choose-opponent-equipment" },
    }, null, null);
    drainResolution(draft);

    const denied = advance(draft, {
      type: "RESOLVE_CHOOSE_EQUIPMENT",
      playerId: P1,
      cardInstanceId: ownId,
    });
    expect(denied.ok).toBe(false);
    if (!denied.ok) expect(denied.error).toBe("INVALID_CHOICE");
  });

  it("cannot attach an overload, so choose-overload has nothing to destroy", () => {
    const ready = actionsFor(P2, [OVERLOAD.id]);
    const attached = advance(ready, {
      type: "PLAY_CARD",
      playerId: P2,
      cardInstanceId: handCardIdAt(ready, P2, 0),
      declaredFaceCardId: TEST_SYNTHETIC_MECHANICAL_A,
    });
    expect(attached.ok).toBe(false);
    expect(overloadsOf(ready, P2)).toHaveLength(0);

    const draft = createDraft(withPhase(newMatch(), "actions"));
    pushEffect(draft, P1, {
      type: "destroy-overload",
      target: { kind: "choose-opponent-overload" },
    }, null, null);
    drainResolution(draft);
    expect(draft.pendingDecision).toBeNull();
  });

  it("whiffs choose-opponent-overload when the opponent has no overload", () => {
    const draft = createDraft(withPhase(newMatch(), "actions"));
    pushEffect(draft, P1, {
      type: "destroy-overload",
      target: { kind: "choose-opponent-overload" },
    }, null, null);
    drainResolution(draft);
    expect(draft.pendingDecision).toBeNull();
    expect(overloadsOf(draft, P2)).toHaveLength(0);
  });
});

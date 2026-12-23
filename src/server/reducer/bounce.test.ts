import { describe, expect, it } from "vitest";
import { asCardInstanceId, asEffectInstanceId, type CreatureId } from "../model/ids.js";
import type { BounceHostChoice } from "../model/targeting.js";
import type { GameState } from "../model/state.js";
import { equipmentOf, graveyardOf, handOf, overloadsOf, ritualsOf } from "../rules/cards.js";
import { createDraft } from "./draft.js";
import { applyDeferredEffect, drainResolution } from "./resolution.js";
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
  advanceResolvingChain as advance,
} from "../testing/scenario.js";

const BOUNCE = testCard({
  id: "card-test-bounce",
  playCost: { arcane: 2 },
  effect: {
    effects: [
      {
        type: "bounce",
        hosts: ["ritual", "equipment", "overload"],
        target: { kind: "choose-opponent-bounce-card", hosts: ["ritual", "equipment", "overload"] },
      },
    ],
  },
});

const PLACE_RITUAL = testCard({
  id: "card-test-bounce-ritual",
  playCost: { darkness: 2 },
  type: "modify",
  subtypes: ["continuous"],
  ritual: {
    spend: { darkness: 1 },
    effects: [
      {
        type: "drain-life",
        amount: 2,
        target: { kind: "choose-enemy" },
        with: { kind: "choose-ally" },
      },
    ],
  },
});

const EQUIP = testCard({
  id: "card-test-bounce-equip",
  playCost: { mechanical: 2 },
  type: "modify",
  equipment: { mayTargetOpponent: false, abilities: [] },
});

const OVERLOAD = testCard({
  id: "card-test-bounce-overload",
  playCost: { mechanical: 2 },
  type: "modify",
  overload: { faceSymbols: ["mechanical"], onRoll: [{ type: "play-cost-discount", amount: 1 }] },
});

const actionsReady = (playerId: typeof P1 | typeof P2, cards: Parameters<typeof withHand>[2]) =>
  withPile(withHand(withPhase(newMatch(), "actions"), playerId, cards), playerId, 10);

function playBounce(state: GameState): GameState {
  const ready = withActivePlayer(
    withPile(withHand(withPhase(state, "actions"), P1, [BOUNCE.id]), P1, 10),
    P1,
  );
  return expectOk(
    advance(ready, {
      type: "PLAY_CARD",
      playerId: P1,
      cardInstanceId: handCardIdAt(ready, P1, 0),
    }),
  );
}

function chooseBounce(state: GameState, choice: BounceHostChoice): GameState {
  expect(state.pendingDecision?.type).toBe("choose-bounce-card");
  return expectOk(
    advance(state, { type: "RESOLVE_CHOOSE_BOUNCE_CARD", playerId: P1, choice }),
  );
}

function eventTypesOf(state: GameState): readonly string[] {
  return state.log.map((entry) => entry.event.type);
}

function placeP2Ritual(): GameState {
  const ready = withActivePlayer(actionsReady(P2, [PLACE_RITUAL.id]), P2);
  return resolveOpenChain(
    expectOk(
      advance(ready, {
        type: "PLAY_CARD",
        playerId: P2,
        cardInstanceId: handCardIdAt(ready, P2, 0),
      }),
    ),
  );
}

function attachP2Equipment(): GameState {
  const ready = withActivePlayer(actionsReady(P2, [EQUIP.id]), P2);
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

describe("[Bounce] instant", () => {
  it("returns an opposing ritual to its owner's hand, not the graveyard", () => {
    const placed = placeP2Ritual();
    const ritual = ritualsOf(placed, P2)[0];
    if (ritual === undefined) throw new Error("ritual");
    expect(ritual.ritualOrientation).not.toBeNull();

    const after = chooseBounce(playBounce(placed), {
      host: "ritual",
      cardInstanceId: ritual.id,
    });
    expect(ritualsOf(after, P2)).toHaveLength(0);
    expect(graveyardOf(after, P2).some((card) => card.id === ritual.id)).toBe(false);
    const inHand = handOf(after, P2).find((card) => card.id === ritual.id);
    expect(inHand).toBeDefined();
    expect(inHand?.zone).toBe("hand");
    expect(inHand?.ritualOrientation).toBeNull();
    expect(eventTypesOf(after)).toContain("card-bounced");
    expect(eventTypesOf(after)).not.toContain("ritual-destroyed");
  });

  it("detaches opposing equipment from the creature into the owner's hand", () => {
    const equipped = attachP2Equipment();
    const gear = equipmentOf(equipped, P2)[0];
    if (gear === undefined) throw new Error("equipment");
    const bearerId = gear.attachedToCreatureId as CreatureId;

    const after = chooseBounce(playBounce(equipped), {
      host: "equipment",
      cardInstanceId: gear.id,
    });
    expect(equipmentOf(after, P2)).toHaveLength(0);
    expect(after.creatures[bearerId]?.equipmentIds.includes(gear.id)).toBe(false);
    expect(handOf(after, P2).some((card) => card.id === gear.id)).toBe(true);
    expect(graveyardOf(after, P2).some((card) => card.id === gear.id)).toBe(false);
    expect(eventTypesOf(after)).not.toContain("equipment-destroyed");
  });

  it("cannot attach an overload to a die face", () => {
    const ready = withActivePlayer(actionsReady(P2, [OVERLOAD.id]), P2);
    const attached = advance(ready, {
      type: "PLAY_CARD",
      playerId: P2,
      cardInstanceId: handCardIdAt(ready, P2, 0),
      declaredFaceCardId: TEST_SYNTHETIC_MECHANICAL_A,
    });
    expect(attached.ok).toBe(false);
    expect(overloadsOf(ready, P2)).toHaveLength(0);
    expect(Object.keys(ready.dice)).toEqual([]);
  });

  it("opens a mixed chooser when at least one legal host exists", () => {
    const state = playBounce(attachP2Equipment());
    expect(state.pendingDecision?.type).toBe("choose-bounce-card");
    expect(eventTypesOf(state)).toContain("choose-bounce-card-started");
  });

  it("whiffs when the legal set is empty", () => {
    const state = playBounce(newMatch());
    expect(state.pendingDecision).toBeNull();
    expect(eventTypesOf(state)).not.toContain("card-bounced");
  });

  it("applies the same opcode from an injected overload-sourced effect", () => {
    const equipped = attachP2Equipment();
    const gear = equipmentOf(equipped, P2)[0];
    if (gear === undefined) throw new Error("equipment");
    const draft = createDraft(withActivePlayer(equipped, P1));
    applyDeferredEffect(draft, {
      id: asEffectInstanceId("eff-bounce-overload"),
      controllerId: P1,
      effect: {
        type: "bounce",
        hosts: ["equipment"],
        target: { kind: "declared-equipment" },
      },
      sourceCreatureId: null,
      declaredTargetCreatureId: null,
      declaredTargetCardInstanceId: gear.id,
      sourceDieId: null,
      sourceSlotIndex: null,
      sourceCardInstanceId: asCardInstanceId("injected-overload"),
      ignoreShield: 0,
      fromAttack: false,
    });
    drainResolution(draft);
    expect(equipmentOf(draft, P2)).toHaveLength(0);
    expect(handOf(draft, P2).some((card) => card.id === gear.id)).toBe(true);
  });

  it("does not fire on-discard", () => {
    const placed = placeP2Ritual();
    const ritual = ritualsOf(placed, P2)[0];
    if (ritual === undefined) throw new Error("ritual");
    const after = chooseBounce(playBounce(placed), {
      host: "ritual",
      cardInstanceId: ritual.id,
    });
    expect(eventTypesOf(after)).not.toContain("card-discarded");
    expect(eventTypesOf(after)).not.toContain("discard-started");
  });
});

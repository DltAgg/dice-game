import { describe, expect, it, vi } from "vitest";
import {
  advance,
  asCardId,
  asCreatureDefinitionId,
  createMatch,
  hasLegalClashAnswer,
  hasLegalReactionOffer,
  TAG_FIGHTER_RULES,
} from "@server";
import { asTestCardId, testCard } from "@server/testing/fixtures/index.js";
import {
  creatureIdAt,
  expectOk,
  handCardIdAt,
  newMatch,
  P1,
  P2,
  withAttributePool,
  withPile,
  withHand,
  withPhase,
  withTokens,
} from "@server/testing/scenario.js";
import { autoPassPriorityAction, drainEmptyReactionPriority, tryAutoPassPriority } from "./autoPassPriority.js";
import { DRIVE_SHAFT, DRIVE_SHAFT_FUEL } from "@server/testing/tempoCatalogue.js";
import type { GameState } from "@server";

const PREVENT_REACTION = testCard({
  id: asTestCardId("auto-pass-prevent"),
  type: "response",
  playCost: { luminar: 1 },
  forge: { faces: 1, target: "own-die" },
  effect: {
    effects: [
      { type: "grant-attack-prevent", amount: 1, target: { kind: "chain-attack-target" } },
    ],
  },
});

function openedAttack(
  hand: Parameters<typeof withHand>[2],
  p2Pool?: Parameters<typeof withAttributePool>[2],
) {
  const base = withPhase(newMatch(), "actions");
  const attacker = creatureIdAt(base, P1, 2);
  const target = creatureIdAt(base, P2, 0);
  const fueled = withTokens(base, attacker, DRIVE_SHAFT_FUEL);
  const withP2 =
    p2Pool === undefined ? withPile(fueled, P2, 10) : withAttributePool(fueled, P2, p2Pool);
  const combat = withHand(withP2, P2, hand);
  return expectOk(
    advance(combat, {
      type: "ATTACK",
      playerId: P1,
      attackerId: attacker,
      attackId: DRIVE_SHAFT,
      targetId: target,
    }),
  );
}

const CALL_OUT = asCardId("card-call-out");
const BRACE = asCardId("card-brace");
const RYU_FORM = asCardId("card-ryu-form");
const MAGNUS = asCreatureDefinitionId("creature-magnus");
const VEGA = asCreatureDefinitionId("creature-vega");
const RYU = asCreatureDefinitionId("creature-ryu");

function clashDeck() {
  return [
    CALL_OUT, CALL_OUT, CALL_OUT,
    BRACE, BRACE, BRACE,
    RYU_FORM, RYU_FORM, RYU_FORM,
    asCardId("card-low-blow"), asCardId("card-low-blow"), asCardId("card-low-blow"),
    asCardId("card-air-launcher"), asCardId("card-air-launcher"),
    asCardId("card-anchor"), asCardId("card-anchor"), asCardId("card-anchor"),
    asCardId("card-reforge-grip"), asCardId("card-reforge-grip"), asCardId("card-reforge-grip"),
    asCardId("card-open-palm"), asCardId("card-open-palm"), asCardId("card-open-palm"),
    asCardId("card-vega-drill"), asCardId("card-vega-drill"), asCardId("card-vega-drill"),
    asCardId("card-shift"), asCardId("card-shift"),
    asCardId("card-parry"), asCardId("card-parry"),
  ];
}

/** P2 holds priority after Call Out, with Brace legal to clash. */
function openedBraceClash(): GameState {
  const squad = [VEGA, MAGNUS, RYU] as const;
  let state = createMatch({
    matchId: "auto-pass-clash",
    seed: 3,
    config: { ...TAG_FIGHTER_RULES, deckOutEnabled: false },
    players: [
      { id: P1, squad, deck: clashDeck() },
      { id: P2, squad, deck: clashDeck() },
    ],
  });
  const magnus = state.players[P1]!.creatureIds.find(
    (id) => state.creatures[id]?.definitionId === MAGNUS,
  )!;
  const vegaP1 = state.players[P1]!.creatureIds.find(
    (id) => state.creatures[id]?.definitionId === VEGA,
  )!;
  const vegaP2 = state.players[P2]!.creatureIds.find(
    (id) => state.creatures[id]?.definitionId === VEGA,
  )!;
  state = {
    ...state,
    players: {
      ...state.players,
      [P1]: { ...state.players[P1]!, activeCreatureId: magnus, meter: 4 },
      [P2]: { ...state.players[P2]!, activeCreatureId: vegaP2, meter: 4 },
    },
  };
  state = withHand(state, P1, [CALL_OUT]);
  state = withHand(state, P2, [BRACE]);
  const declared = expectOk(
    advance(state, {
      type: "USE_CARD_HIT",
      playerId: P1,
      cardInstanceId: handCardIdAt(state, P1, 0),
      sourceCreatureId: vegaP1,
    }),
  );
  return expectOk(advance(declared, { type: "PASS_PRIORITY", playerId: P1 }));
}

describe("autoPassPriorityAction", () => {
  it("returns PASS_PRIORITY for the hotseat priority seat with no offer", () => {
    const state = openedAttack([]);
    expect(state.pendingDecision).toEqual({
      type: "reaction-priority",
      priorityPlayerId: P2,
      consecutivePasses: 0,
    });
    expect(
      autoPassPriorityAction({
        state,
        mode: "local",
        localPlayerId: null,
        canAct: true,
      }),
    ).toEqual({ type: "PASS_PRIORITY", playerId: P2 });
  });

  it("does not skip a window when Brace is a legal clash answer", () => {
    const state = openedBraceClash();
    expect(state.pendingDecision).toMatchObject({
      type: "reaction-priority",
      priorityPlayerId: P2,
    });
    expect(hasLegalClashAnswer(state, P2)).toBe(true);
    expect(hasLegalReactionOffer(state, P2)).toBe(true);
    expect(
      autoPassPriorityAction({
        state,
        mode: "local",
        localPlayerId: null,
        canAct: true,
      }),
    ).toBeNull();
  });

  it("does not skip a window when a legal prevent reaction is in hand", () => {
    const state = openedAttack([PREVENT_REACTION.id]);
    expect(
      autoPassPriorityAction({
        state,
        mode: "local",
        localPlayerId: null,
        canAct: true,
      }),
    ).toBeNull();
  });

  it("does not auto-pass when a chain-legal prevent is in hand", () => {
    const state = openedAttack([PREVENT_REACTION.id], { mechanical: 10 });
    expect(
      autoPassPriorityAction({
        state,
        mode: "local",
        localPlayerId: null,
        canAct: true,
      }),
    ).toBeNull();
  });

  it("never passes for the opponent online", () => {
    const state = openedAttack([]);
    expect(
      autoPassPriorityAction({
        state,
        mode: "client",
        localPlayerId: P1,
        canAct: false,
      }),
    ).toBeNull();
    expect(
      autoPassPriorityAction({
        state,
        mode: "host",
        localPlayerId: P1,
        canAct: true,
      }),
    ).toBeNull();
  });

  it("lets the online priority seat submit PASS_PRIORITY", () => {
    const state = openedAttack([]);
    expect(
      autoPassPriorityAction({
        state,
        mode: "client",
        localPlayerId: P2,
        canAct: true,
      }),
    ).toEqual({ type: "PASS_PRIORITY", playerId: P2 });
  });

  it("drainEmptyReactionPriority collapses a two-seat empty window before paint", () => {
    const opened = openedAttack([]);
    expect(opened.pendingDecision?.type).toBe("reaction-priority");
    const drained = drainEmptyReactionPriority(opened);
    expect(drained.pendingDecision?.type).not.toBe("reaction-priority");
    expect(drained.chainStack).toHaveLength(0);
  });

  it("drainEmptyReactionPriority keeps the window when Brace can clash", () => {
    const opened = openedBraceClash();
    expect(opened.pendingDecision?.type).toBe("reaction-priority");
    const drained = drainEmptyReactionPriority(opened);
    expect(drained.pendingDecision).toMatchObject({
      type: "reaction-priority",
      priorityPlayerId: P2,
    });
  });

  it("drainEmptyReactionPriority stops when a seat has a legal Respond", () => {
    const opened = openedAttack([PREVENT_REACTION.id]);
    const drained = drainEmptyReactionPriority(opened);
    expect(drained.pendingDecision).toEqual({
      type: "reaction-priority",
      priorityPlayerId: P2,
      consecutivePasses: 0,
    });
  });

  it("drainEmptyReactionPriority keeps the window when a legal reaction is in hand", () => {
    const opened = openedAttack([PREVENT_REACTION.id], { mechanical: 10 });
    expect(opened.pendingDecision?.type).toBe("reaction-priority");
    const drained = drainEmptyReactionPriority(opened);
    expect(drained.pendingDecision?.type).toBe("reaction-priority");
  });

  it("dispatches the Pass intent when the helper runs", () => {
    const state = openedAttack([]);
    const dispatch = vi.fn(() => true);
    expect(
      tryAutoPassPriority({
        state,
        mode: "local",
        localPlayerId: null,
        canAct: true,
        dispatch,
      }),
    ).toBe(true);
    expect(dispatch).toHaveBeenCalledOnce();
    expect(dispatch).toHaveBeenCalledWith({ type: "PASS_PRIORITY", playerId: P2 });
  });

  it("store-style drain: dispatching Pass on an empty window advances the chain", () => {
    let state = openedAttack([]);
    const dispatch = (action: Parameters<typeof advance>[1]): boolean => {
      const result = advance(state, action);
      if (!result.ok) return false;
      state = result.state;
      return true;
    };
    expect(
      tryAutoPassPriority({
        state,
        mode: "local",
        localPlayerId: null,
        canAct: true,
        dispatch,
      }),
    ).toBe(true);
    expect(state.pendingDecision?.type === "reaction-priority").toBe(true);
    expect(state.pendingDecision?.type === "reaction-priority" && state.pendingDecision.priorityPlayerId).toBe(
      P1,
    );
    expect(
      tryAutoPassPriority({
        state,
        mode: "local",
        localPlayerId: null,
        canAct: true,
        dispatch,
      }),
    ).toBe(true);
    expect(state.pendingDecision?.type).not.toBe("reaction-priority");
  });
});

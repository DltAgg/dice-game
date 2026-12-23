import { describe, expect, it } from "vitest";
import { DEFAULT_RULES_CONFIG } from "../model/config.js";
import type { DieFaceLayout } from "../model/dice.js";
import type { CreatureDefinitionId } from "../model/ids.js";
import type { GameState } from "../model/state.js";
import { legalCardHits } from "../rules/cardHits.js";
import { matchingTechniques } from "../rules/faceActions.js";
import { declareFaceHit, showFaceCard, techniqueAction } from "../testing/cardHits.js";
import { advance } from "./reduce.js";
import {
  asTestAttackId,
  asTestCreatureId,
  asTestFaceId,
  TEST_BODY_B,
  TEST_LEGEND,
  testAttack,
  testCard,
  testCreature,
  testFace,
} from "../testing/fixtures/index.js";
import {
  expectOk,
  handCardIdAt,
  newMatch,
  P1,
  P2,
  resolveOpenChain,
  withHand,
} from "../testing/scenario.js";

const JAB = asTestFaceId("seq-jab");
const METER_JAB = asTestFaceId("seq-meter-jab");
const LARIAT = asTestFaceId("seq-lariat");
const FINISH = asTestFaceId("seq-finish");
const GRAB = asTestFaceId("seq-grab");
const GUARD = asTestFaceId("seq-guard");
const FIGHTER = asTestCreatureId("seq-fighter");

const REVERSAL = testCard({
  id: "card-test-reversal",
  name: "Reversal",
  type: "response",
  subtypes: [],
  playCost: { martial: 2 },
  seizesOffense: true,
  rulesText: "Seize the offense.",
  effect: {
    effects: [{ type: "damage", amount: 1, target: { kind: "declared-target" } }],
  },
});

const ANSWER = testCard({
  id: "card-test-answer",
  name: "Answer",
  type: "response",
  subtypes: [],
  playCost: { martial: 2 },
  rulesText: "Respond.",
  effect: { effects: [{ type: "draw-cards", amount: 1 }] },
});

const COUNTER = testCard({
  id: "card-test-counter-sequence",
  name: "Counter",
  type: "response",
  subtypes: [],
  playCost: { martial: 2 },
  rulesText: "Negate that card.",
  effect: { effects: [{ type: "negate-card", cardTypes: "any" }] },
});

const PARRY = testCard({
  id: "card-test-parry",
  name: "Parry",
  type: "response",
  subtypes: [],
  playCost: { martial: 2 },
  rulesText: "Prevent that attack. This ends the sequence.",
  effect: {
    effects: [
      { type: "grant-attack-prevent", amount: 1, target: { kind: "chain-attack-target" } },
    ],
  },
});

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

function install(): void {
  testFace({
    id: JAB,
    name: "Jab",
    faceType: "attack",
    sequenceRole: "starter",
    hitStrength: "light",
    hitType: "punch",
    primaryEffects: [{ type: "damage", amount: 2, target: { kind: "declared-target" } }],
  });
  testFace({
    id: METER_JAB,
    name: "Meter Jab",
    faceType: "attack",
    sequenceRole: "starter",
    hitStrength: "light",
    hitType: "punch",
    meterCost: 2,
    meterGain: 1,
    primaryEffects: [{ type: "damage", amount: 2, target: { kind: "declared-target" } }],
  });
  testFace({
    id: LARIAT,
    name: "Lariat",
    faceType: "attack",
    sequenceRole: "extender",
    hitStrength: "medium",
    hitType: "punch",
    primaryEffects: [{ type: "damage", amount: 1, target: { kind: "declared-target" } }],
    secondaryEffects: [{ type: "next-attack-bonus", amount: 1 }],
  });
  testFace({
    id: FINISH,
    name: "Finisher",
    faceType: "attack",
    sequenceRole: "finisher",
    hitStrength: "heavy",
    hitType: "punch",
    primaryEffects: [{ type: "damage", amount: 3, target: { kind: "declared-target" } }],
    secondaryEffects: [{ type: "next-attack-bonus", amount: 1 }],
  });
  testFace({
    id: GRAB,
    name: "Command Grab",
    faceType: "grab",
    primaryEffects: [{ type: "damage", amount: 1, target: { kind: "declared-target" } }],
    secondaryEffects: [{ type: "next-attack-bonus", amount: 1 }],
  });
  testFace({
    id: GUARD,
    name: "Guard",
    faceType: "guard",
    secondaryEffects: [
      { type: "grant-shield", amount: 1, target: { kind: "source-creature" } },
    ],
  });
  testCreature({
    id: FIGHTER,
    name: "Sequence Fighter",
    life: 20,
    attacks: [
      testAttack({
        id: asTestAttackId("seq-stub"),
        name: "Stub",
        effect: { type: "damage", amount: 1, target: { kind: "declared-target" } },
      }),
    ],
    techniques: [
      {
        id: "technique-seq-lariat-grab",
        name: "Lariat Grab",
        primaryFaceId: LARIAT,
        hitStrength: "heavy",
        hitType: "punch",
        secondary: { faceType: "grab" },
        sequenceRole: "starter",
        effects: [{ type: "damage", amount: 3, target: { kind: "declared-target" } }],
      },
      {
        id: "technique-seq-lariat-finish",
        name: "Lariat Finish",
        primaryFaceId: LARIAT,
        hitStrength: "heavy",
        hitType: "punch",
        secondary: { faceId: FINISH },
        sequenceRole: "starter",
        effects: [{ type: "damage", amount: 2, target: { kind: "declared-target" } }],
      },
      {
        id: "technique-seq-lariat-extend",
        name: "Lariat Extend",
        primaryFaceId: LARIAT,
        hitStrength: "medium",
        hitType: "punch",
        secondary: { faceType: "grab" },
        sequenceRole: "extender",
        effects: [{ type: "damage", amount: 1, target: { kind: "declared-target" } }],
      },
      {
        id: "technique-seq-power-bomb",
        name: "Power Bomb",
        primaryFaceId: LARIAT,
        hitStrength: "heavy",
        hitType: "punch",
        secondary: { faceType: "grab" },
        sequenceRole: "finisher",
        effects: [{ type: "damage", amount: 5, target: { kind: "declared-target" } }],
      },
    ],
  });
}

const MIXED: DieFaceLayout = [JAB, LARIAT, FINISH, GRAB, GUARD, JAB];
const METER_DIE: DieFaceLayout = [
  METER_JAB,
  METER_JAB,
  METER_JAB,
  METER_JAB,
  METER_JAB,
  METER_JAB,
];
const SQUAD: readonly CreatureDefinitionId[] = [FIGHTER, TEST_BODY_B, TEST_LEGEND];

function matchWith(_layout?: DieFaceLayout, consumeDiceOnFaceActions = true): GameState {
  install();
  return newMatch({
    config: { ...CONFIG, consumeDiceOnFaceActions },
    players: [
      { id: P1, squad: SQUAD, deck: [] },
      { id: P2, squad: SQUAD, deck: [] },
    ],
  });
}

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
  const faceId = MIXED[slotIndex];
  if (faceId === undefined) throw new Error("slot");
  return showFaceCard(state, creatureAt(state, playerId, dieIndex), faceId);
}

function activeId(state: GameState, playerId: typeof P1 | typeof P2) {
  return state.players[playerId]!.activeCreatureId;
}

function damageOf(state: GameState, playerId: typeof P1 | typeof P2): number {
  return state.creatures[activeId(state, playerId)]?.damage ?? 0;
}

function withMeter(state: GameState, playerId: typeof P1 | typeof P2, meter: number): GameState {
  const player = state.players[playerId];
  if (player === undefined) throw new Error("player");
  return { ...state, players: { ...state.players, [playerId]: { ...player, meter } } };
}

function readyMixed(consumeDiceOnFaceActions = true): GameState {
  return show(
    show(show(show(matchWith(MIXED, consumeDiceOnFaceActions), P1, 0, 0), P1, 1, 0), P2, 0, 0),
    P2,
    1,
    0,
  );
}

function useFace(state: GameState, playerId: typeof P1 | typeof P2) {
  return declareFaceHit(state, playerId, activeId(state, playerId));
}

function useTech(state: GameState, playerId: typeof P1 | typeof P2, techniqueId: string) {
  return advance(state, techniqueAction(state, playerId, activeId(state, playerId), techniqueId));
}

function comboCounts(state: GameState, playerId: typeof P1 | typeof P2): readonly number[] {
  return state.log.flatMap((entry) =>
    entry.event.type === "combo-changed" && entry.event.playerId === playerId
      ? [entry.event.comboCount]
      : [],
  );
}

function resolvedKinds(state: GameState): readonly string[] {
  return state.log.flatMap((entry) =>
    entry.event.type === "chain-link-resolved" ? [entry.event.kind] : [],
  );
}

describe("030 offensive control", () => {
  it("starts in actions and refuses roll and reroll", () => {
    const opened = matchWith(METER_DIE);
    expect(opened.phase).toBe("actions");
    expect(advance(opened, { type: "ROLL_DICE", playerId: P1 }).ok).toBe(false);
    expect(advance(opened, { type: "REROLL_DICE", playerId: P1, dieIds: [] }).ok).toBe(false);
    const ended = expectOk(advance(opened, { type: "END_TURN", playerId: P1 }));
    expect(ended.players[P1]?.spentOncePerTurnKeys).not.toContain("turn-reroll");
    expect(ended.phase).toBe("actions");
  });

  it("rejects a reroll after offense is no longer open", () => {
    const opened = readyMixed();
    const resolved = resolveOpenChain(expectOk(useFace(opened, P1)));
    expect(resolved.offensiveState).toBe("combo");
    const reroll = advance(resolved, {
      type: "REROLL_DICE",
      playerId: P1,
      dieIds: [],
    });
    expect(reroll.ok).toBe(false);
    if (!reroll.ok) expect(reroll.error).toBe("INVALID_PHASE");
  });

  it("establishes combo from a starter and refuses another starter on the same face", () => {
    const opened = readyMixed(false);
    expect(legalCardHits(opened, P1).length).toBeGreaterThan(0);
    const declared = expectOk(useFace(opened, P1));
    expect(declared.pendingDecision?.type).toBe("reaction-priority");
    expect(damageOf(declared, P2)).toBe(0);

    const combo = resolveOpenChain(declared);
    expect(combo.phase).toBe("actions");
    expect(combo.offensiveState).toBe("combo");
    expect(combo.aggressorPlayerId).toBe(P1);
    expect(combo.players[P1]?.comboCount).toBe(1);
    expect(damageOf(combo, P2)).toBe(1);
    expect(combo.players[P1]?.spentOncePerTurnKeys.some((key) => key.startsWith("face-action:"))).toBe(
      false,
    );

    const restocked = show(combo, P1, 0, 0);
    const secondStarter = useFace(restocked, P1);
    expect(secondStarter.ok).toBe(false);
    if (!secondStarter.ok) expect(secondStarter.error).toBe("INVALID_TARGET");
  });

  it("extends combo, then a finisher ends the turn", () => {
    let state = readyMixed(false);
    state = resolveOpenChain(expectOk(useFace(state, P1)));
    state = show(state, P1, 0, 1);
    const extended = resolveOpenChain(expectOk(useFace(state, P1)));
    expect(extended.offensiveState).toBe("combo");
    expect(extended.activePlayerId).toBe(P1);
    expect(extended.players[P1]?.comboCount).toBe(2);
    expect(damageOf(extended, P2)).toBe(3);

    const showingFinisher = show(extended, P1, 0, 2);
    const afterFinish = resolveOpenChain(expectOk(useFace(showingFinisher, P1)));
    expect(afterFinish.activePlayerId).toBe(P2);
    expect(afterFinish.phase).toBe("actions");
    expect(afterFinish.turn).toBe(extended.turn + 1);
    const p2Actions = afterFinish;
    expect(p2Actions.offensiveState).toBe("open");
    expect(p2Actions.aggressorPlayerId).toBe(P2);
    expect(afterFinish.players[P1]?.comboCount).toBe(0);
    expect(comboCounts(afterFinish, P1)).toEqual([1, 2, 3, 0]);
    const again = declareFaceHit(show(afterFinish, P1, 0, 0), P1, activeId(afterFinish, P1));
    expect(again.ok).toBe(false);
  });

  it("refuses an extender while the sequence is open", () => {
    const showingExtender = show(readyMixed(), P1, 0, 1);
    const denied = useFace(showingExtender, P1);
    expect(denied.ok).toBe(false);
    if (!denied.ok) expect(denied.error).toBe("INVALID_TARGET");
  });

  it("applies a secondary bonus through the chain from either die", () => {
    const showing = show(show(readyMixed(), P1, 0, 1), P1, 1, 3);
    const opened = expectOk(
      useTech(showing, P1, "technique-seq-lariat-grab"),
    );
    const resolved = resolveOpenChain(opened);
    expect(damageOf(resolved, P2)).toBe(4);
    expect(resolved.offensiveState).toBe("combo");

    const swapped = show(show(readyMixed(), P1, 0, 3), P1, 1, 1);
    const swappedOpened = expectOk(useTech(swapped, P1, "technique-seq-lariat-grab"));
    expect(
      swappedOpened.log.some((entry) => {
        const event = entry.event;
        return (
          event.type === "technique-used" &&
          event.primaryFaceCardId === LARIAT &&
          event.secondaryFaceCardId === GRAB
        );
      }),
    ).toBe(true);
    const swappedResolved = resolveOpenChain(swappedOpened);
    expect(damageOf(swappedResolved, P2)).toBe(4);
    expect(swappedResolved.offensiveState).toBe("combo");

    const specific = show(show(readyMixed(), P1, 0, 1), P1, 1, 2);
    const specificOk = resolveOpenChain(
      expectOk(
        useTech(specific, P1, "technique-seq-lariat-finish"),
      ),
    );
    expect(damageOf(specificOk, P2)).toBe(3);

    const wrongFace = show(show(readyMixed(), P1, 0, 1), P1, 1, 4);
    const wrongHand = wrongFace.players[P1]?.hand ?? [];
    const wrong = advance(wrongFace, {
      type: "USE_TECHNIQUE",
      playerId: P1,
      creatureId: activeId(wrongFace, P1),
      techniqueId: "technique-seq-lariat-finish",
      primaryCardInstanceId: wrongHand.at(-2)!,
      secondaryCardInstanceId: wrongHand.at(-1)!,
    });
    expect(wrong.ok).toBe(false);
    if (!wrong.ok) expect(wrong.error).toBe("ATTACK_NOT_FUELLED");
  });

  it("spends and grants meter while resolving, and rejects a short meter", () => {
    const rolled = showFaceCard(matchWith(METER_DIE), activeId(matchWith(METER_DIE), P1), METER_JAB);
    const short = withMeter(rolled, P1, 1);
    const denied = useFace(short, P1);
    expect(denied.ok).toBe(false);
    if (!denied.ok) expect(denied.error).toBe("INSUFFICIENT_METER");
    if (!denied.ok) expect(denied.state.players[P1]?.meter).toBe(1);
    expect(short.players[P1]?.spentOncePerTurnKeys.some((key) => key.startsWith("face-action:"))).toBe(
      false,
    );

    const paid = withMeter(rolled, P1, 2);
    const resolved = resolveOpenChain(expectOk(useFace(paid, P1)));
    expect(resolved.players[P1]?.meter).toBe(3);
    expect(damageOf(resolved, P2)).toBe(1);
    expect(resolved.offensiveState).toBe("combo");
    expect(resolved.phase).toBe("actions");
    const deltas = resolved.log.flatMap((entry) =>
      entry.event.type === "meter-changed" && entry.event.playerId === P1
        ? [entry.event.delta]
        : [],
    );
    expect(deltas).toEqual([-2, 1, 2]);
  });

  it("runs a hit, a response, meter, and a control transfer", () => {
    const opened = matchWith(METER_DIE, false);
    const rerolled = showFaceCard(
      showFaceCard(opened, activeId(opened, P1), METER_JAB),
      activeId(opened, P2),
      METER_JAB,
    );
    expect(rerolled.phase).toBe("actions");

    const stocked = withMeter(
      withMeter(withHand(withHand(rerolled, P2, [REVERSAL.id]), P1, [ANSWER.id]), P1, 2),
      P2,
      2,
    );
    const state = showFaceCard(
      showFaceCard(stocked, activeId(stocked, P1), METER_JAB),
      activeId(stocked, P2),
      METER_JAB,
    );
    const declared = expectOk(useFace(state, P1));
    expect(declared.pendingDecision).toMatchObject({
      type: "reaction-priority",
      priorityPlayerId: P1,
    });
    expect(damageOf(declared, P2)).toBe(0);

    const yielded = expectOk(
      advance(declared, { type: "PASS_PRIORITY", playerId: P1 }),
    );
    const answered = expectOk(
      advance(yielded, {
        type: "PLAY_CARD",
        playerId: P2,
        cardInstanceId: handCardIdAt(yielded, P2, 0),
        declaredTargetCreatureId: activeId(yielded, P1),
      }),
    );
    expect(answered.pendingDecision).toMatchObject({
      type: "reaction-priority",
      priorityPlayerId: P2,
    });
    const yieldedAgain = expectOk(
      advance(answered, { type: "PASS_PRIORITY", playerId: P2 }),
    );
    const nested = expectOk(
      advance(yieldedAgain, {
        type: "PLAY_CARD",
        playerId: P1,
        cardInstanceId: handCardIdAt(yieldedAgain, P1, 0),
      }),
    );
    const resolved = resolveOpenChain(nested);
    expect(resolvedKinds(resolved)).toEqual(["tactic-effect", "tactic-effect", "combat-action"]);
    expect(damageOf(resolved, P1)).toBe(1);
    expect(damageOf(resolved, P2)).toBe(1);
    expect(resolved.players[P1]?.meter).toBe(3);
    expect(resolved.aggressorPlayerId).toBe(P2);
    expect(resolved.offensiveState).toBe("open");
    expect(resolved.phase).toBe("actions");

    const seized = resolveOpenChain(expectOk(useFace(resolved, P2)));
    expect(seized.aggressorPlayerId).toBe(P2);
    expect(seized.offensiveState).toBe("combo");
    expect(damageOf(seized, P1)).toBe(2);

    const turnOwner = useFace(show(seized, P1, 0, 0), P1);
    expect(turnOwner.ok).toBe(false);
    if (!turnOwner.ok) expect(turnOwner.error).toBe("INVALID_TARGET");
  });

  it("rejects a repeated face hit and still allows that face as a Technique primary", () => {
    let state = resolveOpenChain(expectOk(useFace(readyMixed(false), P1)));
    expect(state.offensiveState).toBe("combo");
    state = show(state, P1, 0, 1);
    const extended = resolveOpenChain(expectOk(useFace(state, P1)));
    const again = useFace(show(extended, P1, 0, 1), P1);
    expect(again.ok).toBe(false);
    if (!again.ok) expect(again.error).toBe("ALREADY_USED");

    const withGrab = show(show(extended, P1, 0, 1), P1, 1, 3);
    const technique = expectOk(
      useTech(withGrab, P1, "technique-seq-lariat-extend"),
    );
    expect(technique.chainStack.some((link) => link.sequenceActionId === "technique:technique-seq-lariat-extend")).toBe(
      true,
    );
  });

  it("does not apply a later effect after an earlier link KOs its target", () => {
    const ready = readyMixed(false);
    const target = activeId(ready, P2);
    const wounded = {
      ...ready,
      creatures: {
        ...ready.creatures,
        [target]: { ...ready.creatures[target]!, damage: 19 },
      },
    };
    const declared = withHand(expectOk(useFace(wounded, P1)), P2, [REVERSAL.id]);
    const passed = expectOk(advance(declared, { type: "PASS_PRIORITY", playerId: P1 }));
    const answered = expectOk(
      advance(passed, {
        type: "PLAY_CARD",
        playerId: P2,
        cardInstanceId: handCardIdAt(passed, P2, 0),
        declaredTargetCreatureId: target,
      }),
    );
    const resolved = resolveOpenChain(answered);
    expect(resolved.creatures[target]?.defeated).toBe(true);
    expect(resolved.creatures[target]?.damage).toBe(20);
  });

  it("ends the sequence by passing the turn, not by yielding Priority", () => {
    const opened = resolveOpenChain(expectOk(useFace(readyMixed(false), P1)));
    expect(opened.offensiveState).toBe("combo");
    expect(opened.players[P1]?.comboCount).toBe(1);
    const ended = expectOk(advance(opened, { type: "END_SEQUENCE", playerId: P1 }));
    expect(ended.activePlayerId).toBe(P2);
    expect(ended.phase).toBe("actions");
    const p2Actions = ended;
    expect(p2Actions.offensiveState).toBe("open");
    expect(p2Actions.aggressorPlayerId).toBe(P2);
    expect(ended.turn).toBe(opened.turn + 1);
    expect(ended.pendingDecision).toBeNull();
    expect(ended.chainStack).toHaveLength(0);
    const continued = declareFaceHit(show(ended, P1, 0, 0), P1, activeId(ended, P1));
    expect(continued.ok).toBe(false);
  });

  it("does not let Counter answer a hit", () => {
    const opened = withHand(readyMixed(false), P2, [COUNTER.id]);
    const declared = expectOk(useFace(opened, P1));
    const yielded = expectOk(advance(declared, { type: "PASS_PRIORITY", playerId: P1 }));
    const answered = advance(yielded, {
      type: "PLAY_CARD",
      playerId: P2,
      cardInstanceId: handCardIdAt(yielded, P2, 0),
    });
    expect(answered.ok).toBe(false);
  });

  it("does not count or continue a parried hit, and passes the turn", () => {
    const opened = withHand(readyMixed(false), P2, [PARRY.id]);
    const declared = expectOk(useFace(opened, P1));
    const yielded = expectOk(advance(declared, { type: "PASS_PRIORITY", playerId: P1 }));
    const answered = expectOk(
      advance(yielded, {
        type: "PLAY_CARD",
        playerId: P2,
        cardInstanceId: handCardIdAt(yielded, P2, 0),
      }),
    );
    const resolved = resolveOpenChain(answered);
    expect(damageOf(resolved, P2)).toBe(0);
    expect(resolved.players[P1]?.comboCount).toBe(0);
    expect(comboCounts(resolved, P1)).toEqual([]);
    expect(resolved.activePlayerId).toBe(P2);
    expect(resolved.phase).toBe("actions");
    expect(resolved.turn).toBe(opened.turn + 1);
    expect(resolved.endSequenceAfterChain).toBe(false);
  });

  it("allows a starter, extender, and finisher after Tag on the same turn", () => {
    let state = readyMixed(false);
    const player = state.players[P1];
    if (player === undefined) throw new Error("player");
    const taggedOpen = {
      ...state,
      players: {
        ...state.players,
        [P1]: {
          ...player,
          spentOncePerTurnKeys: [...player.spentOncePerTurnKeys, "tag-this-turn"],
        },
      },
    };
    expect(legalCardHits(show(taggedOpen, P1, 0, 0), P1).length).toBeGreaterThan(0);
    const finisherOpen = show(taggedOpen, P1, 0, 2);
    const finisherId = finisherOpen.players[P1]?.hand.at(-1);
    expect(legalCardHits(finisherOpen, P1).some((hit) => hit.cardInstanceId === finisherId)).toBe(false);
    const extenderWhileOpen = useFace(show(taggedOpen, P1, 0, 1), P1);
    expect(extenderWhileOpen.ok).toBe(false);

    state = resolveOpenChain(expectOk(useFace(state, P1)));
    expect(state.offensiveState).toBe("combo");
    const comboPlayer = state.players[P1];
    if (comboPlayer === undefined) throw new Error("player");
    const tagged = {
      ...state,
      players: {
        ...state.players,
        [P1]: {
          ...comboPlayer,
          spentOncePerTurnKeys: [...comboPlayer.spentOncePerTurnKeys, "tag-this-turn"],
        },
      },
    };
    const starterWhileCombo = useFace(show(tagged, P1, 0, 0), P1);
    expect(starterWhileCombo.ok).toBe(false);
    expect(legalCardHits(show(tagged, P1, 0, 1), P1).length).toBeGreaterThan(0);
    const finisherFace = show(tagged, P1, 0, 2);
    const declared = expectOk(useFace(finisherFace, P1));
    expect(declared.chainStack.at(-1)?.sequenceRole).toBe("finisher");
    expect(declared.offensiveState).toBe("combo");
    expect(declared.activePlayerId).toBe(P1);

    const technique = show(show(tagged, P1, 0, 1), P1, 1, 3);
    const active = activeId(technique, P1);
    expect(
      matchingTechniques(technique, P1, active).some(
        (match) => match.techniqueId === "technique-seq-power-bomb",
      ),
    ).toBe(true);
    expect(
      matchingTechniques(technique, P1, active).some(
        (match) => match.techniqueId === "technique-seq-lariat-extend",
      ),
    ).toBe(true);
    const used = expectOk(
      useTech(technique, P1, "technique-seq-power-bomb"),
    );
    expect(used.chainStack.at(-1)?.sequenceRole).toBe("finisher");
  });

  it("passes the turn once when a finisher KOs", () => {
    let state = readyMixed(false);
    state = resolveOpenChain(expectOk(useFace(state, P1)));
    const turn = state.turn;
    const target = activeId(state, P2);
    const victim = state.creatures[target];
    if (victim === undefined) throw new Error("victim");
    state = show(state, P1, 0, 2);
    state = {
      ...state,
      creatures: {
        ...state.creatures,
        [target]: { ...victim, damage: 17 },
      },
    };
    const paused = resolveOpenChain(expectOk(useFace(state, P1)));
    expect(paused.creatures[target]?.defeated).toBe(true);
    expect(paused.players[P2]?.activeCreatureId).toBe(target);
    expect(paused.pendingDecision).toMatchObject({
      type: "replace-ko-active",
      controllerId: P2,
      defeatedCreatureId: target,
    });
    expect(paused.offensiveState).toBe("open");
    expect(paused.aggressorPlayerId).toBe(P1);
    expect(paused.activePlayerId).toBe(P1);
    expect(paused.turn).toBe(turn);
    const reserve = paused.players[P2]?.creatureIds.find((id) => id !== target);
    if (reserve === undefined) throw new Error("reserve");
    const after = expectOk(
      advance(paused, {
        type: "RESOLVE_REPLACE_KO_ACTIVE",
        playerId: P2,
        creatureId: reserve,
      }),
    );
    expect(after.players[P2]?.activeCreatureId).toBe(reserve);
    expect(after.pendingDecision).toBeNull();
    expect(after.activePlayerId).toBe(P2);
    expect(after.turn).toBe(turn + 1);
    expect(after.phase).toBe("actions");
    const p2Actions = after;
    expect(p2Actions.aggressorPlayerId).toBe(P2);
    expect(p2Actions.offensiveState).toBe("open");
  });
});

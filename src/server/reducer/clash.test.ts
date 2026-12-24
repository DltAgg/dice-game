import { describe, expect, it } from "vitest";
import { TAG_FIGHTER_RULES } from "../model/config.js";
import { asCardId, asCreatureDefinitionId, asFaceCardId } from "../model/ids.js";
import type { GameState } from "../model/state.js";
import { createMatch } from "../setup/createMatch.js";
import { advance } from "./reduce.js";
import {
  expectOk,
  handCardIdAt,
  P1,
  P2,
  resolveOpenChain,
  withHand,
} from "../testing/scenario.js";

const CALL_OUT = asCardId("card-call-out");
const BRACE = asCardId("card-brace");
const PARRY = asCardId("card-parry");
const GUARD = asCardId("card-guard");
const LOW_BLOW = asCardId("card-low-blow");
const AIR_LAUNCHER = asCardId("card-air-launcher");
const SHIFT = asCardId("card-shift");
const CRUSHING_THROW = asCardId("card-crushing-throw");
const SHOULDER_TOSS = asCardId("card-shoulder-toss");
const CLOSE_TOSS = asCardId("card-close-toss");
const ANCHOR = asCardId("card-anchor");
const MAGNUS = asCreatureDefinitionId("creature-magnus");
const VEGA = asCreatureDefinitionId("creature-vega");
const RYU = asCreatureDefinitionId("creature-ryu");
const HAYMAKER = asFaceCardId("face-haymaker");

function rewriteWaitingHeavy(state: GameState, cardInstanceId: ReturnType<typeof handCardIdAt>): GameState {
  return {
    ...state,
    cards: {
      ...state.cards,
      [cardInstanceId]: { ...state.cards[cardInstanceId]!, combatFaceCardId: HAYMAKER },
    },
    chainStack: state.chainStack.map((link) =>
      link.cardInstanceId === cardInstanceId ? { ...link, faceCardId: HAYMAKER } : link,
    ),
  };
}

function clashDeck() {
  return [
    CALL_OUT, CALL_OUT, CALL_OUT,
    BRACE, BRACE, BRACE,
    PARRY, PARRY, PARRY,
    asCardId("card-ryu-form"), asCardId("card-ryu-form"), asCardId("card-ryu-form"),
    LOW_BLOW, LOW_BLOW, LOW_BLOW,
    SHIFT, SHIFT, SHIFT,
    AIR_LAUNCHER, AIR_LAUNCHER,
    asCardId("card-anchor"), asCardId("card-anchor"), asCardId("card-anchor"),
    asCardId("card-reforge-grip"), asCardId("card-reforge-grip"),
    asCardId("card-open-palm"), asCardId("card-open-palm"), asCardId("card-open-palm"),
    asCardId("card-vega-drill"), asCardId("card-vega-drill"), asCardId("card-vega-drill"),
    CRUSHING_THROW,
  ];
}

function tagMatch(): GameState {
  const squad = [VEGA, MAGNUS, RYU] as const;
  const seat = { squad, deck: clashDeck() };
  return createMatch({
    matchId: "clash",
    seed: 3,
    config: { ...TAG_FIGHTER_RULES, deckOutEnabled: false },
    players: [
      { id: P1, ...seat },
      { id: P2, ...seat },
    ],
  });
}

function fighter(state: GameState, playerId: typeof P1, definitionId: typeof MAGNUS) {
  const id = state.players[playerId]?.creatureIds.find(
    (creatureId) => state.creatures[creatureId]?.definitionId === definitionId,
  );
  if (id === undefined) throw new Error(String(definitionId));
  return id;
}

function withActive(state: GameState, playerId: typeof P1, creatureId: ReturnType<typeof fighter>): GameState {
  const player = state.players[playerId];
  if (player === undefined) throw new Error("player");
  return {
    ...state,
    players: { ...state.players, [playerId]: { ...player, activeCreatureId: creatureId } },
  };
}

function withMeter(state: GameState, playerId: typeof P1, meter: number): GameState {
  const player = state.players[playerId];
  if (player === undefined) throw new Error("player");
  return {
    ...state,
    players: { ...state.players, [playerId]: { ...player, meter } },
  };
}

function readyBoard(): GameState {
  let state = tagMatch();
  state = withActive(state, P1, fighter(state, P1, MAGNUS));
  state = withActive(state, P2, fighter(state, P2, VEGA));
  state = withMeter(state, P1, 4);
  state = withMeter(state, P2, 4);
  return state;
}

function declareHit(state: GameState, playerId: typeof P1, source = fighter(state, playerId, MAGNUS)) {
  return expectOk(
    advance(state, {
      type: "USE_CARD_HIT",
      playerId,
      cardInstanceId: handCardIdAt(state, playerId, 0),
      sourceCreatureId: source,
    }),
  );
}

function pass(state: GameState, playerId: typeof P1): GameState {
  return expectOk(advance(state, { type: "PASS_PRIORITY", playerId }));
}

describe("clash", () => {
  it("unanswered Call Out starter still deals Strike 2 and enters combo", () => {
    const ready = withHand(readyBoard(), P1, [CALL_OUT]);
    const target = ready.players[P2]!.activeCreatureId;
    const before = ready.creatures[target]!.damage;
    const declared = declareHit(ready, P1, fighter(ready, P1, VEGA));
    const hit = resolveOpenChain(declared);
    expect(hit.creatures[target]?.damage).toBe(before + 2);
    expect(hit.offensiveState).toBe("combo");
  });

  it("Brace clash commit spends clash cost and stops damage", () => {
    let state = withHand(readyBoard(), P1, [CALL_OUT]);
    state = withHand(state, P2, [BRACE]);
    const target = state.players[P2]!.activeCreatureId;
    const before = state.creatures[target]!.damage;
    const declared = declareHit(state, P1, fighter(state, P1, VEGA));
    const defenderTurn = pass(declared, P1);
    const committed = expectOk(
      advance(defenderTurn, {
        type: "CLASH_COMMIT",
        playerId: P2,
        cardInstanceId: handCardIdAt(defenderTurn, P2, 0),
      }),
    );
    expect(committed.players[P2]?.meter).toBe(3);
    const resolved = resolveOpenChain(committed);
    expect(resolved.creatures[target]?.damage).toBe(before);
    expect(resolved.offensiveState).toBe("open");
    expect(resolved.activePlayerId).toBe(P1);
  });

  it("Parry clash commit ends the sequence", () => {
    let state = withHand(readyBoard(), P1, [CALL_OUT]);
    state = withHand(state, P2, [PARRY]);
    const declared = declareHit(state, P1, fighter(state, P1, VEGA));
    const defenderTurn = pass(declared, P1);
    const committed = expectOk(
      advance(defenderTurn, {
        type: "CLASH_COMMIT",
        playerId: P2,
        cardInstanceId: handCardIdAt(defenderTurn, P2, 0),
      }),
    );
    expect(committed.players[P2]?.meter).toBe(2);
    const resolved = resolveOpenChain(committed);
    expect(resolved.activePlayerId).toBe(P2);
    expect(resolved.turn).toBe(declared.turn + 1);
  });

  it("Guard clash commit spends clash cost and stops damage", () => {
    let state = withHand(readyBoard(), P1, [CALL_OUT]);
    state = withHand(state, P2, [GUARD]);
    const target = state.players[P2]!.activeCreatureId;
    const before = state.creatures[target]!.damage;
    const declared = declareHit(state, P1, fighter(state, P1, VEGA));
    const defenderTurn = pass(declared, P1);
    const committed = expectOk(
      advance(defenderTurn, {
        type: "CLASH_COMMIT",
        playerId: P2,
        cardInstanceId: handCardIdAt(defenderTurn, P2, 0),
      }),
    );
    expect(committed.players[P2]?.meter).toBe(3);
    const resolved = resolveOpenChain(committed);
    expect(resolved.creatures[target]?.damage).toBe(before);
    expect(resolved.offensiveState).toBe("open");
    expect(resolved.activePlayerId).toBe(P1);
  });

  it("Call Out cannot clash against an Attack", () => {
    let state = withHand(readyBoard(), P1, [CALL_OUT]);
    state = withHand(state, P2, [CALL_OUT]);
    const declared = declareHit(state, P1, fighter(state, P1, VEGA));
    const defenderTurn = pass(declared, P1);
    const denied = advance(defenderTurn, {
      type: "CLASH_COMMIT",
      playerId: P2,
      cardInstanceId: handCardIdAt(defenderTurn, P2, 0),
    });
    expect(denied.ok).toBe(false);
    expect(denied.state).toBe(defenderTurn);
  });

  it("insufficient Meter refuses the commit and spends nothing", () => {
    let state = withHand(readyBoard(), P1, [CALL_OUT]);
    state = withHand(withMeter(state, P2, 0), P2, [BRACE]);
    const declared = declareHit(state, P1, fighter(state, P1, VEGA));
    const defenderTurn = pass(declared, P1);
    const denied = advance(defenderTurn, {
      type: "CLASH_COMMIT",
      playerId: P2,
      cardInstanceId: handCardIdAt(defenderTurn, P2, 0),
    });
    expect(denied.ok).toBe(false);
    if (denied.ok) return;
    expect(denied.error).toBe("INSUFFICIENT_METER");
    expect(denied.state).toBe(defenderTurn);
    expect(denied.state.players[P2]?.meter).toBe(0);
    expect(denied.state.players[P2]?.hand).toHaveLength(1);
  });

  it("PLAY_CARD Brace still works when the player is not using the clash commit", () => {
    let state = withHand(readyBoard(), P1, [CALL_OUT]);
    state = withHand(state, P2, [BRACE]);
    const target = state.players[P2]!.activeCreatureId;
    const before = state.creatures[target]!.damage;
    const declared = declareHit(state, P1, fighter(state, P1, VEGA));
    const defenderTurn = pass(declared, P1);
    const played = expectOk(
      advance(defenderTurn, {
        type: "PLAY_CARD",
        playerId: P2,
        cardInstanceId: handCardIdAt(defenderTurn, P2, 0),
      }),
    );
    const resolved = resolveOpenChain(played);
    expect(resolved.creatures[target]?.damage).toBe(before);
    expect(resolved.offensiveState).toBe("combo");
    expect(resolved.players[P2]?.meter).toBe(5);
  });

  it("Power Grab Throw completion is refused while the sequence is open", () => {
    let state = withHand(readyBoard(), P1, [LOW_BLOW, CALL_OUT]);
    state = withHand(state, P2, [BRACE]);
    const declared = declareHit(state, P1);
    const defenderTurn = pass(declared, P1);
    const braced = expectOk(
      advance(defenderTurn, {
        type: "CLASH_COMMIT",
        playerId: P2,
        cardInstanceId: handCardIdAt(defenderTurn, P2, 0),
      }),
    );
    const denied = advance(braced, {
      type: "CLASH_COMPLETE_TECHNIQUE",
      playerId: P1,
      techniqueId: "technique-magnus-lariat-throw",
      secondaryCardInstanceId: handCardIdAt(braced, P1, 0),
    });
    expect(denied.ok).toBe(false);
    expect(denied.state).toBe(braced);
    expect(denied.state.players[P1]?.meter).toBe(4);
  });

  it("Power Grab Throw completion is legal in combo, beats Brace, and conducts the Technique Strike", () => {
    let state = withHand(readyBoard(), P1, [CALL_OUT]);
    const opened = resolveOpenChain(declareHit(state, P1, fighter(state, P1, VEGA)));
    expect(opened.offensiveState).toBe("combo");
    state = withMeter(withHand(opened, P1, [SHIFT, CALL_OUT]), P1, 4);
    state = withHand(withMeter(state, P2, 4), P2, [BRACE]);
    const shift = handCardIdAt(state, P1, 0);
    const declaredShift = expectOk(
      advance(state, {
        type: "USE_CARD_HIT",
        playerId: P1,
        cardInstanceId: shift,
        sourceCreatureId: fighter(state, P1, MAGNUS),
      }),
    );
    const waiting: GameState = declaredShift;
    const defenderTurn = pass(waiting, P1);
    const braced = expectOk(
      advance(defenderTurn, {
        type: "CLASH_COMMIT",
        playerId: P2,
        cardInstanceId: handCardIdAt(defenderTurn, P2, 0),
      }),
    );
    const completed = expectOk(
      advance(braced, {
        type: "CLASH_COMPLETE_TECHNIQUE",
        playerId: P1,
        techniqueId: "technique-magnus-lariat-throw",
        secondaryCardInstanceId: handCardIdAt(braced, P1, 0),
      }),
    );
    expect(completed.players[P1]?.hand).toHaveLength(0);
    expect(completed.cards[shift]?.zone).toBe("graveyard");
    expect(completed.usedSequenceActionIds).toContain("technique:technique-magnus-lariat-throw");
    expect(completed.chainStack.some((link) => link.combatRole === "throw")).toBe(true);
    const target = completed.players[P2]!.activeCreatureId;
    const before = completed.creatures[target]!.damage;
    const resolved = resolveOpenChain(completed);
    // Printed Strike 4, Call Out secondary +1, Magnus Technique +1.
    expect(resolved.creatures[target]?.damage).toBe(before + 6);
    expect(resolved.players[P1]?.meter).toBe(6);
  });

  it("Collar Tie completion is legal while open, is a starter Throw, and beats Brace", () => {
    let state = withHand(readyBoard(), P1, [LOW_BLOW, AIR_LAUNCHER]);
    state = withHand(state, P2, [BRACE]);
    const declared = rewriteWaitingHeavy(declareHit(state, P1), handCardIdAt(state, P1, 0));
    const defenderTurn = pass(declared, P1);
    const braced = expectOk(
      advance(defenderTurn, {
        type: "CLASH_COMMIT",
        playerId: P2,
        cardInstanceId: handCardIdAt(defenderTurn, P2, 0),
      }),
    );
    const completed = expectOk(
      advance(braced, {
        type: "CLASH_COMPLETE_TECHNIQUE",
        playerId: P1,
        techniqueId: "technique-magnus-collar-tie",
        secondaryCardInstanceId: handCardIdAt(braced, P1, 0),
      }),
    );
    expect(completed.chainStack.some((link) => link.combatRole === "throw")).toBe(true);
    const target = completed.players[P2]!.activeCreatureId;
    const before = completed.creatures[target]!.damage;
    const resolved = resolveOpenChain(completed);
    expect(resolved.creatures[target]?.damage).toBeGreaterThan(before);
    expect(resolved.offensiveState).toBe("combo");
  });

  it("a mismatched second card is refused and the clash cost is not spent", () => {
    let state = withHand(readyBoard(), P1, [LOW_BLOW, CALL_OUT]);
    state = withHand(state, P2, [BRACE]);
    const declared = rewriteWaitingHeavy(declareHit(state, P1), handCardIdAt(state, P1, 0));
    const defenderTurn = pass(declared, P1);
    const braced = expectOk(
      advance(defenderTurn, {
        type: "CLASH_COMMIT",
        playerId: P2,
        cardInstanceId: handCardIdAt(defenderTurn, P2, 0),
      }),
    );
    const denied = advance(braced, {
      type: "CLASH_COMPLETE_TECHNIQUE",
      playerId: P1,
      techniqueId: "technique-magnus-collar-tie",
      secondaryCardInstanceId: handCardIdAt(braced, P1, 0),
    });
    expect(denied.ok).toBe(false);
    expect(denied.state.players[P1]?.meter).toBe(4);
  });

  it("steal passes the turn with no draw; after the stolen sequence ends the other player draws up to 5", () => {
    let state = withHand(readyBoard(), P1, [CALL_OUT]);
    const combo = resolveOpenChain(declareHit(state, P1, fighter(state, P1, VEGA)));
    state = withHand(withMeter(combo, P1, 5), P1, [SHIFT, CALL_OUT]);
    state = withHand(withMeter(state, P2, 5), P2, [CALL_OUT, BRACE, PARRY, GUARD, SHIFT]);
    const throwDeclared = expectOk(
      advance(state, {
        type: "USE_TECHNIQUE",
        playerId: P1,
        creatureId: fighter(state, P1, MAGNUS),
        techniqueId: "technique-magnus-lariat-throw",
        primaryCardInstanceId: handCardIdAt(state, P1, 0),
        secondaryCardInstanceId: handCardIdAt(state, P1, 1),
      }),
    );
    expect(throwDeclared.chainStack.at(-1)?.combatRole).toBe("throw");
    const defenderTurn = pass(throwDeclared, P1);
    const p2HandBefore = defenderTurn.players[P2]!.hand.length;
    const stolen = expectOk(
      advance(defenderTurn, {
        type: "CLASH_COMMIT",
        playerId: P2,
        cardInstanceId: handCardIdAt(defenderTurn, P2, 0),
      }),
    );
    const afterSteal = resolveOpenChain(stolen);
    expect(afterSteal.activePlayerId).toBe(P2);
    expect(afterSteal.turn).toBe(throwDeclared.turn + 1);
    expect(afterSteal.players[P2]?.hand.length).toBe(p2HandBefore - 1);
    expect(afterSteal.stolenSequence).toBe(true);
    const p1Hand = afterSteal.players[P1]!.hand.length;
    const ended = expectOk(advance(afterSteal, { type: "END_SEQUENCE", playerId: P2 }));
    expect(ended.activePlayerId).toBe(P1);
    expect(ended.players[P1]?.hand.length).toBe(5);
    expect(ended.players[P1]?.hand.length).toBeGreaterThan(p1Hand);
    expect(ended.players[P2]?.hand.length).toBe(afterSteal.players[P2]?.hand.length);
    expect(ended.stolenSequence).toBe(false);
  });

  it("Low Blow hit is a Grab and Defense answers it", () => {
    let state = withHand(readyBoard(), P1, [LOW_BLOW]);
    state = withHand(state, P2, [BRACE]);
    const declared = declareHit(state, P1);
    expect(declared.chainStack.at(-1)?.grabHit).toBe(true);
    expect(declared.chainStack.at(-1)?.combatRole).toBe("attack");
    const defenderTurn = pass(declared, P1);
    const committed = expectOk(
      advance(defenderTurn, {
        type: "CLASH_COMMIT",
        playerId: P2,
        cardInstanceId: handCardIdAt(defenderTurn, P2, 0),
      }),
    );
    const target = committed.players[P2]!.activeCreatureId;
    const before = committed.creatures[target]!.damage;
    const resolved = resolveOpenChain(committed);
    expect(resolved.creatures[target]?.damage).toBe(before);
    expect(resolved.offensiveState).toBe("open");
  });

  it("Collar Tie is a starter Throw and beats Defense", () => {
    let state = withHand(readyBoard(), P1, [SHIFT, AIR_LAUNCHER]);
    state = withHand(state, P2, [BRACE]);
    const declared = expectOk(
      advance(state, {
        type: "USE_TECHNIQUE",
        playerId: P1,
        creatureId: fighter(state, P1, MAGNUS),
        techniqueId: "technique-magnus-collar-tie",
        primaryCardInstanceId: handCardIdAt(state, P1, 0),
        secondaryCardInstanceId: handCardIdAt(state, P1, 1),
      }),
    );
    expect(declared.chainStack.at(-1)?.combatRole).toBe("throw");
    expect(declared.chainStack.at(-1)?.sequenceRole).toBe("starter");
    const defenderTurn = pass(declared, P1);
    const braceDenied = advance(defenderTurn, {
      type: "CLASH_COMMIT",
      playerId: P2,
      cardInstanceId: handCardIdAt(defenderTurn, P2, 0),
    });
    expect(braceDenied.ok).toBe(false);
    const target = defenderTurn.players[P2]!.activeCreatureId;
    const before = defenderTurn.creatures[target]!.damage;
    const resolved = resolveOpenChain(defenderTurn);
    expect(resolved.creatures[target]?.damage).toBeGreaterThan(before);
    expect(resolved.offensiveState).toBe("combo");
  });

  it("a starter Attack answers Collar Tie", () => {
    let state = withHand(readyBoard(), P1, [SHIFT, AIR_LAUNCHER]);
    state = withHand(withMeter(state, P2, 4), P2, [CALL_OUT]);
    const declared = expectOk(
      advance(state, {
        type: "USE_TECHNIQUE",
        playerId: P1,
        creatureId: fighter(state, P1, MAGNUS),
        techniqueId: "technique-magnus-collar-tie",
        primaryCardInstanceId: handCardIdAt(state, P1, 0),
        secondaryCardInstanceId: handCardIdAt(state, P1, 1),
      }),
    );
    const defenderTurn = pass(declared, P1);
    const stolen = expectOk(
      advance(defenderTurn, {
        type: "CLASH_COMMIT",
        playerId: P2,
        cardInstanceId: handCardIdAt(defenderTurn, P2, 0),
      }),
    );
    const afterSteal = resolveOpenChain(stolen);
    expect(afterSteal.activePlayerId).toBe(P2);
    expect(afterSteal.stolenSequence).toBe(true);
  });

  it("Vega can commit Shoulder Toss against Defense", () => {
    let state = withHand(readyBoard(), P1, [CALL_OUT]);
    state = withActive(state, P1, fighter(state, P1, VEGA));
    state = withHand(state, P2, [BRACE]);
    const declared = declareHit(state, P1, fighter(state, P1, VEGA));
    const defenderTurn = pass(declared, P1);
    const braced = expectOk(
      advance(defenderTurn, {
        type: "CLASH_COMMIT",
        playerId: P2,
        cardInstanceId: handCardIdAt(defenderTurn, P2, 0),
      }),
    );
    state = withHand(braced, P1, [SHOULDER_TOSS]);
    const answered = expectOk(
      advance(state, {
        type: "CLASH_COMMIT",
        playerId: P1,
        cardInstanceId: handCardIdAt(state, P1, 0),
      }),
    );
    expect(answered.clash?.answers.some((answer) => answer.combatRole === "throw")).toBe(true);
    const target = answered.players[P2]!.activeCreatureId;
    const before = answered.creatures[target]!.damage;
    const resolved = resolveOpenChain(answered);
    expect(resolved.creatures[target]?.damage).toBeGreaterThan(before);
  });

  it("Ryu can commit Close Toss against Defense", () => {
    let state = withHand(readyBoard(), P1, [CALL_OUT]);
    state = withActive(state, P1, fighter(state, P1, RYU));
    state = withHand(state, P2, [BRACE]);
    const declared = declareHit(state, P1, fighter(state, P1, RYU));
    const defenderTurn = pass(declared, P1);
    const braced = expectOk(
      advance(defenderTurn, {
        type: "CLASH_COMMIT",
        playerId: P2,
        cardInstanceId: handCardIdAt(defenderTurn, P2, 0),
      }),
    );
    state = withHand(braced, P1, [CLOSE_TOSS]);
    const answered = expectOk(
      advance(state, {
        type: "CLASH_COMMIT",
        playerId: P1,
        cardInstanceId: handCardIdAt(state, P1, 0),
      }),
    );
    expect(answered.clash?.answers.some((answer) => answer.combatRole === "throw")).toBe(true);
    const target = answered.players[P2]!.activeCreatureId;
    const before = answered.creatures[target]!.damage;
    const resolved = resolveOpenChain(answered);
    expect(resolved.creatures[target]?.damage).toBeGreaterThan(before);
  });

  it("Close Throw is legal for Ryu with a blue punch plus a light card", () => {
    let state = readyBoard();
    state = withActive(state, P1, fighter(state, P1, RYU));
    state = withHand(state, P1, [CALL_OUT, ANCHOR]);
    const declared = expectOk(
      advance(state, {
        type: "USE_TECHNIQUE",
        playerId: P1,
        creatureId: fighter(state, P1, RYU),
        techniqueId: "technique-ryu-close-throw",
        primaryCardInstanceId: handCardIdAt(state, P1, 0),
        secondaryCardInstanceId: handCardIdAt(state, P1, 1),
      }),
    );
    expect(declared.chainStack.at(-1)?.combatRole).toBe("throw");
    expect(declared.chainStack.at(-1)?.sequenceRole).toBe("starter");
    expect(declared.chainStack.at(-1)?.sequenceActionId).toBe("technique:technique-ryu-close-throw");
  });

  it("Crushing Throw hit is a Throw", () => {
    let state = withHand(readyBoard(), P1, [CALL_OUT]);
    const combo = resolveOpenChain(declareHit(state, P1, fighter(state, P1, VEGA)));
    expect(combo.offensiveState).toBe("combo");
    state = withHand(combo, P1, [CRUSHING_THROW]);
    state = withHand(state, P2, [BRACE, CALL_OUT]);
    const declared = declareHit(state, P1);
    expect(declared.chainStack.at(-1)?.combatRole).toBe("throw");
    expect(declared.chainStack.at(-1)?.grabHit).toBeUndefined();
    const defenderTurn = pass(declared, P1);
    const braceDenied = advance(defenderTurn, {
      type: "CLASH_COMMIT",
      playerId: P2,
      cardInstanceId: handCardIdAt(defenderTurn, P2, 0),
    });
    expect(braceDenied.ok).toBe(false);
    const answered = expectOk(
      advance(defenderTurn, {
        type: "CLASH_COMMIT",
        playerId: P2,
        cardInstanceId: handCardIdAt(defenderTurn, P2, 1),
      }),
    );
    const afterSteal = resolveOpenChain(answered);
    expect(afterSteal.stolenSequence).toBe(true);
    expect(afterSteal.activePlayerId).toBe(P2);
  });
});

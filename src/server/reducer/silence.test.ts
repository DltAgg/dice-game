import { describe, expect, it } from "vitest";
import type { CardInstance } from "../model/cards.js";
import {
  asCardInstanceId,
  asEffectInstanceId,
  asSymbolInstanceId,
  type CreatureId,
} from "../model/ids.js";
import type { GameState } from "../model/state.js";
import { isCreatureSilenced, isRitualSilenced } from "../rules/silence.js";
import { createDraft } from "./draft.js";
import { applyDeferredEffect, drainResolution } from "./resolution.js";
import {
  TEST_SQUAD,
  testAttack,
  testCard,
  testCreature,
} from "../testing/fixtures/index.js";
import {
  creatureIdAt,
  expectOk,
  handCardIdAt,
  newMatch,
  P1,
  P2,
  withActivePlayer,
  withHand,
  withPhase,
  withPile,
  advanceResolvingChain as advance,
} from "../testing/scenario.js";
import { CRANK } from "../testing/tempoCatalogue.js";

const SILENCE = testCard({
  id: "card-test-silence",
  playCost: { arcane: 2 },
  effect: {
    effects: [
      {
        type: "silence",
        hosts: ["creature", "ritual", "face"],
        target: { kind: "choose-opponent-silence-host", hosts: ["creature", "ritual", "face"] },
      },
    ],
  },
});

const EQUIP = testCard({
  id: "card-test-silence-equip",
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
        effects: [{ type: "next-attack-bonus", amount: 1 }],
      },
    ],
  },
});

const ACTIVATE_RITUAL = testCard({
  id: "card-test-silence-activate-ritual",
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

const STANDING_RITUAL = testCard({
  id: "card-test-silence-standing-ritual",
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

const FOLLOW_UP_ATTACK = testAttack({
  id: "attack-test-silence-follow-up",
  requires: { mechanical: 2, any: 1 },
  discards: { mechanical: 2 },
  followUpEffects: [{ type: "replace-synthetic-face", faces: 1, attribute: "mechanical" }],
});
const FOLLOW_UP_BODY = testCreature({
  id: "creature-test-silence-follow-up",
  attacks: [FOLLOW_UP_ATTACK],
});

const actionsReady = (playerId: typeof P1 | typeof P2, cards: Parameters<typeof withHand>[2]) =>
  withPile(withHand(withPhase(newMatch(), "actions"), playerId, cards), playerId, 10);

function playSilence(state: GameState): GameState {
  const ready = withActivePlayer(
    withPile(withHand(withPhase(state, "actions"), P1, [SILENCE.id]), P1, 10),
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

function chooseSilence(
  state: GameState,
  choice: {
    readonly host: "creature";
    readonly creatureId: CreatureId;
  } | {
    readonly host: "ritual";
    readonly cardInstanceId: ReturnType<typeof asCardInstanceId>;
  },
): GameState {
  expect(state.pendingDecision?.type).toBe("choose-silence-host");
  return expectOk(
    advance(state, { type: "RESOLVE_CHOOSE_SILENCE_HOST", playerId: P1, choice }),
  );
}

function attachEquipment(state: GameState, ownerId: typeof P2, creatureId: CreatureId): GameState {
  const given = withHand(state, ownerId, [EQUIP.id]);
  const cardInstanceId = handCardIdAt(given, ownerId, 0);
  const card = given.cards[cardInstanceId];
  if (card === undefined) throw new Error("equipment instance");
  const attached: CardInstance = {
    ...card,
    zone: "equipment",
    attachedToCreatureId: creatureId,
  };
  const owner = given.players[ownerId];
  if (owner === undefined) throw new Error("owner");
  const creature = given.creatures[creatureId];
  if (creature === undefined) throw new Error("creature");
  return {
    ...given,
    cards: { ...given.cards, [cardInstanceId]: attached },
    players: {
      ...given.players,
      [ownerId]: {
        ...owner,
        hand: owner.hand.filter((id) => id !== cardInstanceId),
        equipment: [...owner.equipment, cardInstanceId],
      },
    },
    creatures: {
      ...given.creatures,
      [creatureId]: { ...creature, equipmentIds: [...creature.equipmentIds, cardInstanceId] },
    },
  };
}

describe("[Silence] instant", () => {
  it("opens a mixed chooser when any opposing host exists", () => {
    const state = playSilence(newMatch());
    expect(state.pendingDecision?.type).toBe("choose-silence-host");
    expect(eventTypesOf(state)).toContain("choose-silence-host-started");
  });

  it("silences an opposing creature: standing and equipment skip, Strike still deals", () => {
    const attackerId = creatureIdAt(newMatch(), P2, 0);
    const targetId = creatureIdAt(newMatch(), P1, 0);
    let state = attachEquipment(newMatch(), P2, attackerId);
    state = chooseSilence(playSilence(state), { host: "creature", creatureId: attackerId });
    expect(isCreatureSilenced(state, attackerId)).toBe(true);
    expect(state.creatures[attackerId]?.silenceExpiresOnTurn).toBe(state.turn + 2);

    const allyId = creatureIdAt(state, P2, 1);
    const symbolId = asSymbolInstanceId("sym-mechanical-silence");
    state = withActivePlayer(withPhase(state, "actions"), P2);
    state = {
      ...state,
      symbols: {
        ...state.symbols,
        [symbolId]: {
          id: symbolId,
          ownerId: P2,
          symbol: "mechanical",
          status: "rolled",
          sourceDieId: null,
          absorbedByCreatureId: null,
        },
      },
    };
    const beforeDiscount = state.forgeDiscountThisTurn[P2] ?? 0;
    state = expectOk(
      advance(state, { type: "ABSORB_SYMBOL", playerId: P2, symbolId, creatureId: allyId }),
    );
    expect(state.forgeDiscountThisTurn[P2] ?? 0).toBe(beforeDiscount);

    state = withPile(state, P2, 10);
    const afterAttack = expectOk(
      advance(state, {
        type: "ATTACK",
        playerId: P2,
        attackerId,
        attackId: CRANK,
        targetId,
      }),
    );
    expect(afterAttack.creatures[targetId]?.damage).toBe(2);
    expect(afterAttack.pendingDecision?.type).not.toBe("replace-synthetic-face");
  });

  it("skips attack follow-up effects on a silenced attacker", () => {
    const match = newMatch({
      players: [
        { id: P1, squad: TEST_SQUAD, deck: [] },
        { id: P2, squad: [FOLLOW_UP_BODY.id, ...TEST_SQUAD.slice(1)], deck: [] },
      ],
    });
    const attackerId = creatureIdAt(match, P2, 0);
    const targetId = creatureIdAt(match, P1, 0);
    let state = chooseSilence(playSilence(match), {
      host: "creature",
      creatureId: attackerId,
    });
    state = withPile(withActivePlayer(withPhase(state, "actions"), P2), P2, 10);
    const after = expectOk(
      advance(state, {
        type: "ATTACK",
        playerId: P2,
        attackerId,
        attackId: FOLLOW_UP_ATTACK.id,
        targetId,
      }),
    );
    expect(after.creatures[targetId]?.damage).toBe(2);
    expect(after.pendingDecision).toBeNull();
  });

  it("makes ACTIVATE_RITUAL illegal and skips continuous standing", () => {
    let state = actionsReady(P2, [ACTIVATE_RITUAL.id, STANDING_RITUAL.id]);
    state = withActivePlayer(state, P2);
    const pactId = handCardIdAt(state, P2, 0);
    const shopId = handCardIdAt(state, P2, 1);
    state = expectOk(
      advance(state, { type: "PLAY_CARD", playerId: P2, cardInstanceId: pactId }),
    );
    const ritualId = Object.values(state.cards).find(
      (card) => card.cardId === ACTIVATE_RITUAL.id && card.zone === "ritual",
    )?.id;
    if (ritualId === undefined) throw new Error("pact");
    state = {
      ...state,
      cards: {
        ...state.cards,
        [ritualId]: { ...state.cards[ritualId]!, ritualOrientation: "ready" },
      },
    };

    state = withActivePlayer(withPhase(state, "actions"), P2);
    state = expectOk(
      advance(state, { type: "PLAY_CARD", playerId: P2, cardInstanceId: shopId }),
    );
    const shopRitualId = Object.values(state.cards).find(
      (card) => card.cardId === STANDING_RITUAL.id && card.zone === "ritual",
    )?.id;
    if (shopRitualId === undefined) throw new Error("shop");
    state = {
      ...state,
      cards: {
        ...state.cards,
        [shopRitualId]: { ...state.cards[shopRitualId]!, ritualOrientation: "ready" },
      },
    };

    state = chooseSilence(playSilence(state), { host: "ritual", cardInstanceId: ritualId });
    expect(isRitualSilenced(state, ritualId)).toBe(true);

    state = withActivePlayer(withPhase(state, "actions"), P2);
    const activate = advance(state, {
      type: "ACTIVATE_RITUAL",
      playerId: P2,
      cardInstanceId: ritualId,
    });
    expect(activate.ok).toBe(false);
    if (activate.ok) return;
    expect(activate.error).toBe("CARD_NOT_AVAILABLE");

    state = chooseSilence(playSilence(activate.state), {
      host: "ritual",
      cardInstanceId: shopRitualId,
    });
    expect(isRitualSilenced(state, shopRitualId)).toBe(true);

    const opened = withActivePlayer(withPhase(state, "actions"), P2);
    expect(advance(opened, { type: "ROLL_DICE", playerId: P2 }).ok).toBe(false);
    expect(Object.keys(opened.dice)).toEqual([]);
  });

  it("has no die slot to silence or roll", () => {
    const state = newMatch();
    expect(Object.keys(state.dice)).toEqual([]);
    expect(state.players[P2]?.dieIds).toEqual([]);
    expect(advance(withActivePlayer(state, P2), { type: "ROLL_DICE", playerId: P2 }).ok).toBe(false);
  });

  it("lasts through the opponent's turn and clears at the start of the silencer's next turn", () => {
    const creatureId = creatureIdAt(newMatch(), P2, 0);
    let state = chooseSilence(playSilence(newMatch()), {
      host: "creature",
      creatureId,
    });
    expect(state.turn).toBe(1);
    expect(isCreatureSilenced(state, creatureId)).toBe(true);

    state = withActivePlayer(state, P1);
    state = expectOk(advance(state, { type: "END_TURN", playerId: P1 }));
    expect(state.turn).toBe(2);
    expect(isCreatureSilenced(state, creatureId)).toBe(true);

    state = expectOk(advance(state, { type: "END_TURN", playerId: P2 }));
    expect(state.turn).toBe(3);
    expect(isCreatureSilenced(state, creatureId)).toBe(false);
  });

  it("whiffs when the legal set is empty", () => {
    const draft = createDraft(withPhase(newMatch(), "actions"));
    applyDeferredEffect(draft, {
      id: asEffectInstanceId("eff-silence-whiff"),
      controllerId: P1,
      effect: {
        type: "silence",
        hosts: ["ritual"],
        target: { kind: "choose-opponent-silence-host", hosts: ["ritual"] },
      },
      sourceCreatureId: null,
      declaredTargetCreatureId: null,
      declaredTargetCardInstanceId: null,
      sourceDieId: null,
      sourceSlotIndex: null,
      sourceCardInstanceId: null,
      ignoreShield: 0,
      fromAttack: false,
    });
    drainResolution(draft);
    expect(draft.pendingDecision).toBeNull();
    expect(Object.values(draft.creatures).some((creature) => creature.silenceExpiresOnTurn !== undefined)).toBe(
      false,
    );
  });

  it("applies the same opcode from an injected overload-sourced effect", () => {
    const creatureId = creatureIdAt(newMatch(), P2, 0);
    const draft = createDraft(withPhase(newMatch(), "actions"));
    applyDeferredEffect(draft, {
      id: asEffectInstanceId("eff-silence-overload"),
      controllerId: P1,
      effect: {
        type: "silence",
        hosts: ["creature"],
        target: { kind: "declared-target" },
      },
      sourceCreatureId: null,
      declaredTargetCreatureId: creatureId,
      declaredTargetCardInstanceId: null,
      sourceDieId: null,
      sourceSlotIndex: null,
      sourceCardInstanceId: asCardInstanceId("injected-overload"),
      ignoreShield: 0,
      fromAttack: false,
    });
    drainResolution(draft);
    expect(isCreatureSilenced(draft, creatureId)).toBe(true);
    expect(draft.creatures[creatureId]?.silenceExpiresOnTurn).toBe(draft.turn + 2);
    expect(Object.keys(draft.dice)).toEqual([]);
  });
});

function eventTypesOf(state: GameState): readonly string[] {
  return state.log.map((entry) => entry.event.type);
}

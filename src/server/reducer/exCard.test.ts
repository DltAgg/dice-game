import { describe, expect, it } from "vitest";
import { TAG_SKIRMISH_LOADOUT } from "../content/loadouts/index.js";
import { TAG_FIGHTER_RULES } from "../model/config.js";
import type { CardInstance } from "../model/cards.js";
import {
  asCardId,
  asCardInstanceId,
  asCreatureDefinitionId,
  asFaceCardId,
  type CardId,
  type CreatureDefinitionId,
  type CreatureId,
  type FaceCardId,
  type PlayerId,
} from "../model/ids.js";
import type { GameState } from "../model/state.js";
import type { RNG } from "../rng/rng.js";
import { hasLegalReactionOffer } from "../rules/reactions.js";
import { TURN_REROLL_KEY } from "../rules/offensive.js";
import { createMatch } from "../setup/createMatch.js";
import { testCard, testCreature, testFace } from "../testing/fixtures/builders.js";
import {
  expectOk,
  handCardIdAt,
  P1,
  P2,
  resolveOpenChain,
  withHand,
} from "../testing/scenario.js";
import { advance, reduce } from "./reduce.js";
import { declareFaceHit, showFaceCard, techniqueAction } from "../testing/cardHits.js";

const VEGA = asCreatureDefinitionId("creature-vega");
const MAGNUS = asCreatureDefinitionId("creature-magnus");
const RYU = asCreatureDefinitionId("creature-ryu");
const GRAB = asFaceCardId("face-power-grab");
const KICK = asFaceCardId("face-flash-kick");
const VEGA_FLASH_KICK = KICK;
const MAGNUS_BOOT_KICK = asFaceCardId("face-boot-kick");
const HEAVY = asFaceCardId("face-heavy");
const RUSH = asFaceCardId("face-blitz-rush");
const LARIAT = asFaceCardId("face-lariat");
const JAB = asFaceCardId("face-jab");
const RYU_FORWARD_RUSH = asFaceCardId("face-forward-rush");
const COUNTER = asCardId("card-counter");
const PARRY = asCardId("card-parry");
const BRACE = asCardId("card-brace");
const CRUSHING_THROW = asCardId("card-crushing-throw");
const AIR_LAUNCHER = asCardId("card-air-launcher");
const POWER_BOMB = "technique-magnus-power-bomb";
const CHASE_KICK = "technique-vega-chase-kick";
const BAN_FIGHTER = asCreatureDefinitionId("creature-test-ex-ban");

const THROW = testCard({
  id: "card-test-crushing-throw",
  name: "Crushing Throw",
  type: "modify",
  subtypes: ["ex"],
  fighterRestriction: MAGNUS,
  meterCost: 8,
  exGate: { sequenceRole: "finisher", hitType: "punch", hitStrength: "heavy" },
  exStrike: 6,
  exDraw: 2,
  exDrawStrike: { faceCardId: GRAB, amount: 2 },
  exAttackBan: true,
  rulesText: "Heavy Punch Finisher.",
});

const LAUNCH = testCard({
  id: "card-test-air-launcher",
  name: "Air Launcher",
  type: "modify",
  subtypes: ["ex"],
  fighterRestriction: VEGA,
  meterCost: 8,
  exGate: { sequenceRole: "finisher", hitType: "kick" },
  exStrike: 3,
  exDraw: 3,
  exExtraActionPhase: true,
  rulesText: "Kick Finisher.",
});

const REDIRECT = testCard({
  id: "card-test-ex-redirect",
  name: "Redirect",
  type: "modify",
  subtypes: [],
  modifySubject: "target",
  rulesText: "Redirect.",
});

const STRIKE_MOD = testCard({
  id: "card-test-ex-strike-mod",
  name: "Strike Mod",
  type: "modify",
  subtypes: [],
  rulesText: "Strike.",
  effect: {
    effects: [{ type: "damage", amount: 3, target: { kind: "declared-target" } }],
  },
});

const LIGHT_KICK = testFace({
  id: "face-test-ex-light-kick",
  name: "Light Kick Finisher",
  faceType: "attack",
  sequenceRole: "finisher",
  hitStrength: "light",
  hitType: "kick",
  primaryEffects: [{ type: "damage", amount: 1, target: { kind: "declared-target" } }],
});

testCreature({
  id: BAN_FIGHTER,
  name: "Ban Fighter",
  life: 20,
  assistEffects: [
    {
      type: "assist-hit",
      amount: 2,
      hitStrength: "light",
      hitType: "punch",
      sequenceRole: "starter",
      target: { kind: "declared-target" },
    },
  ],
  attacks: [],
});

const BAN_EX = testCard({
  id: "card-test-ex-ban-assist",
  name: "Ban Assist EX",
  type: "modify",
  subtypes: ["ex"],
  fighterRestriction: BAN_FIGHTER,
  meterCost: 8,
  exGate: { sequenceRole: "finisher", hitType: "punch", hitStrength: "heavy" },
  exStrike: 6,
  exAttackBan: true,
  rulesText: "Heavy Punch Finisher.",
});

function actions(): GameState {
  const squad = [VEGA, MAGNUS, RYU] as const;
  const seat = { squad, deck: [] as const };
  const match = createMatch({
    matchId: "match-ex",
    seed: 5,
    config: { ...TAG_FIGHTER_RULES, deckMinCards: 0, deckOutEnabled: false },
    players: [
      { id: P1, ...seat },
      { id: P2, ...seat },
    ],
  });
  if (match.phase !== "actions" || match.pendingDecision !== null) {
    throw new Error(`expected actions, phase ${match.phase}`);
  }
  return match;
}

function fighter(state: GameState, playerId: PlayerId, definitionId: CreatureDefinitionId): CreatureId {
  const id = state.players[playerId]?.creatureIds.find(
    (creatureId) => state.creatures[creatureId]?.definitionId === definitionId,
  );
  if (id === undefined) throw new Error(String(definitionId));
  return id;
}

function show(state: GameState, creatureId: CreatureId, faceId: FaceCardId): GameState {
  return showFaceCard(state, creatureId, faceId);
}

function withActive(state: GameState, playerId: PlayerId, creatureId: CreatureId): GameState {
  const player = state.players[playerId];
  if (player === undefined) throw new Error("player");
  return {
    ...state,
    players: { ...state.players, [playerId]: { ...player, activeCreatureId: creatureId } },
  };
}

function withMeter(state: GameState, playerId: PlayerId, meter: number): GameState {
  const player = state.players[playerId];
  if (player === undefined) throw new Error("player");
  return { ...state, players: { ...state.players, [playerId]: { ...player, meter } } };
}

function withDeckTop(state: GameState, playerId: PlayerId, cardId: CardId): GameState {
  const player = state.players[playerId];
  if (player === undefined) throw new Error("player");
  const id = asCardInstanceId(`given-${playerId}-deck-${cardId}`);
  const instance: CardInstance = {
    id,
    cardId,
    ownerId: playerId,
    zone: "deck",
    attachedToCreatureId: null,
    attachedToFaceCardId: null,
    ritualOrientation: null,
  };
  return {
    ...state,
    cards: { ...state.cards, [id]: instance },
    players: { ...state.players, [playerId]: { ...player, deck: [id, ...player.deck] } },
  };
}

function defenderId(state: GameState): CreatureId {
  const id = state.players[P2]?.activeCreatureId;
  if (id === undefined) throw new Error("defender");
  return id;
}

function reserveId(state: GameState, playerId: PlayerId): CreatureId {
  const player = state.players[playerId];
  const id = player?.creatureIds.find((creatureId) => creatureId !== player.activeCreatureId);
  if (id === undefined) throw new Error("reserve");
  return id;
}

function damage(state: GameState, creatureId: CreatureId): number {
  return state.creatures[creatureId]?.damage ?? 0;
}

function meterOf(state: GameState, playerId: PlayerId): number {
  return state.players[playerId]?.meter ?? -1;
}

function meterDeltas(state: GameState, playerId: PlayerId): number[] {
  const deltas: number[] = [];
  for (const entry of state.log) {
    const event = entry.event;
    if (event.type === "meter-changed" && event.playerId === playerId) deltas.push(event.delta);
  }
  return deltas;
}

function scriptedRng(slots: readonly number[]): RNG {
  const queue = [...slots];
  return {
    next() {
      throw new Error("next");
    },
    integer() {
      const next = queue.shift();
      if (next === undefined) throw new Error("rng underrun");
      return next;
    },
    pick() {
      throw new Error("pick");
    },
    snapshot: () => ({ seed: 1, cursor: queue.length }),
  };
}

function play(
  state: GameState,
  playerId: PlayerId,
  index = 0,
  target: CreatureId | null = null,
) {
  return advance(state, {
    type: "PLAY_CARD",
    playerId,
    cardInstanceId: handCardIdAt(state, playerId, index),
    ...(target !== null ? { declaredTargetCreatureId: target } : {}),
  });
}

function pass(state: GameState, playerId: PlayerId): GameState {
  return expectOk(advance(state, { type: "PASS_PRIORITY", playerId }));
}

function useTechnique(
  state: GameState,
  creatureId: CreatureId,
  techniqueId: string,
  _secondaryCreatureId: CreatureId,
): GameState {
  return expectOk(advance(state, techniqueAction(state, P1, creatureId, techniqueId)));
}

/** Active Magnus showing Grab, Ryu showing Charge, Crushing Throw in hand, Meter set. */
function withCards(state: GameState, playerId: PlayerId, cards: readonly CardId[]): GameState {
  const player = state.players[playerId];
  if (player === undefined) throw new Error("player");
  let next = state;
  const hand = [...player.hand];
  const instances = { ...state.cards };
  for (const [index, cardId] of cards.entries()) {
    const id = asCardInstanceId(`given-${playerId}-extra-${String(index)}-${cardId}`);
    instances[id] = {
      id,
      cardId,
      ownerId: playerId,
      zone: "hand",
      attachedToCreatureId: null,
      attachedToFaceCardId: null,
      ritualOrientation: null,
    };
    hand.push(id);
  }
  next = {
    ...next,
    cards: instances,
    players: { ...next.players, [playerId]: { ...player, hand } },
  };
  return next;
}

function powerBombWindow(meter = 8, cards: readonly CardId[] = [THROW.id]): GameState {
  const opened = actions();
  const magnus = fighter(opened, P1, MAGNUS);
  const ryu = fighter(opened, P1, RYU);
  const shown = show(show(withActive(withMeter(opened, P1, meter), P1, magnus), magnus, HEAVY), ryu, asFaceCardId("face-projectile"));
  return { ...withCards(shown, P1, cards), offensiveState: "combo" };
}

function declarePowerBomb(state: GameState): GameState {
  return useTechnique(state, fighter(state, P1, MAGNUS), POWER_BOMB, fighter(state, P1, RYU));
}

function chaseWindow(cards: readonly CardId[]): GameState {
  const opened = actions();
  const vega = fighter(opened, P1, VEGA);
  const magnus = fighter(opened, P1, MAGNUS);
  const held = withHand(withMeter(opened, P1, 8), P1, cards);
  const shown = show(show(held, vega, VEGA_FLASH_KICK), magnus, HEAVY);
  return { ...shown, offensiveState: "combo" };
}

function declareChase(state: GameState): GameState {
  return useTechnique(state, fighter(state, P1, VEGA), CHASE_KICK, fighter(state, P1, MAGNUS));
}

/** Vega's heavy kick finisher, which Air Launcher can replace. Chase Kick is an extender. */
function kickFinisherWindow(cards: readonly CardId[]): GameState {
  const opened = actions();
  const vega = fighter(opened, P1, VEGA);
  const held = withHand(withMeter(opened, P1, 8), P1, cards);
  const shown = show(withActive(held, P1, vega), vega, RUSH);
  return { ...shown, offensiveState: "combo" };
}

function declareKickFinisher(state: GameState): GameState {
  return expectOk(
    declareFaceHit(state, P1, fighter(state, P1, VEGA)),
  );
}

function resolvePlayed(played: GameState, slots: readonly number[]): GameState {
  const passed = pass(played, P1);
  return expectOk(reduce(passed, { type: "PASS_PRIORITY", playerId: P2 }, scriptedRng(slots)));
}

function openActions(state: GameState, _playerId: PlayerId): GameState {
  return state;
}

function endSequence(state: GameState, playerId: PlayerId): GameState {
  const ready = state.phase === "actions" ? state : openActions(state, playerId);
  return expectOk(advance(ready, { type: "END_SEQUENCE", playerId }));
}

describe("spec 035 EX cards", () => {
  it("replaces a heavy punch finisher and spends 8 before the chain resolves", () => {
    const ready = powerBombWindow();
    const declared = declarePowerBomb(ready);
    const defender = defenderId(declared);
    expect(declared.pendingDecision).toMatchObject({
      type: "reaction-priority",
      priorityPlayerId: P1,
      consecutivePasses: 0,
    });

    const played = expectOk(play(declared, P1));
    expect(meterOf(played, P1)).toBe(0);
    expect(damage(played, defender)).toBe(0);
    expect(played.chainStack[0]).toMatchObject({
      kind: "combat-action",
      negated: false,
      exReplaced: true,
      sequenceRole: "finisher",
      hitStrength: "heavy",
      hitType: "punch",
      sourceCreatureId: fighter(played, P1, MAGNUS),
    });
    expect(played.chainStack.at(-1)?.kind).toBe("tactic-effect");
    expect(played.pendingDecision).toMatchObject({
      priorityPlayerId: P1,
      consecutivePasses: 0,
    });
    expect(meterDeltas(played, P1)).toEqual([-8]);

    const resolved = resolvePlayed(played, [0, 3]);
    expect(damage(resolved, defender)).toBe(7);
    expect(meterOf(resolved, P1)).toBe(0);
    expect(meterOf(resolved, P2)).toBe(0);
    expect(meterDeltas(resolved, P1)).toEqual([-8]);
    expect(resolved.chainStack[0]?.kind).toBeUndefined();
  });

  it("deals the original Power Bomb strike when no EX card replaces it", () => {
    const declared = declarePowerBomb(powerBombWindow(0, []));
    const defender = defenderId(declared);
    const resolved = resolveOpenChain(declared);
    expect(damage(resolved, defender)).toBe(7);
    expect(meterDeltas(resolved, P1)).toContain(4);
    expect(meterOf(resolved, P2)).toBe(1);
  });

  it("deals Crushing Throw Strike 6 plus Magnus and never rerolls", () => {
    const declared = declarePowerBomb(powerBombWindow());
    const defender = defenderId(declared);
    const resolved = resolvePlayed(expectOk(play(declared, P1)), []);
    expect(damage(resolved, defender)).toBe(7);
    expect(Object.keys(resolved.dice)).toEqual([]);
    expect(resolved.log.some((entry) => entry.event.type === "dice-rerolled")).toBe(false);
    expect(resolved.players[P1]?.spentOncePerTurnKeys.includes(TURN_REROLL_KEY)).toBe(false);
    expect(resolved.rerollAvailable).toBe(false);
  });

  it("refuses Shift against Crushing Throw and Air Launcher", () => {
    for (const card of [THROW, LAUNCH]) {
      const opened = actions();
      const attacker = fighter(opened, P1, card === THROW ? MAGNUS : VEGA);
      const face = card === THROW ? HEAVY : RUSH;
      const held = withHand(withMeter(opened, P1, 8), P1, [card.id]);
      const ready = {
        ...show(withActive(held, P1, attacker), attacker, face),
        offensiveState: "combo" as const,
      };
      const played = expectOk(play(expectOk(declareFaceHit(ready, P1, attacker)), P1));
      const yielded = pass(played, P1);
      const reserve = reserveId(yielded, P2);
      const holding = withHand(yielded, P2, [REDIRECT.id]);
      const shifted = play(holding, P2, 0, reserve);
      expect(shifted.ok).toBe(false);
      if (!shifted.ok) expect(shifted.error).toBe("INVALID_TARGET");
      expect(holding.chainStack.some((link) => link.exReplaced === true)).toBe(true);
      expect(holding.players[P2]?.hand).toHaveLength(1);
    }
  });

  it("refuses EX after the attacker passes, above another link, with no attack, or on the wrong gate", () => {
    const declared = declarePowerBomb(powerBombWindow());
    const passed = pass(declared, P1);
    const afterPass = advance(passed, {
      type: "PLAY_CARD",
      playerId: P1,
      cardInstanceId: handCardIdAt(passed, P1, 0),
    });
    expect(afterPass.ok).toBe(false);
    if (!afterPass.ok) expect(afterPass.error).toBe("NOT_PRIORITY_PLAYER");
    expect(afterPass.state).toBe(passed);

    const returned = {
      ...declared,
      pendingDecision: {
        type: "reaction-priority" as const,
        priorityPlayerId: P1,
        consecutivePasses: 1,
      },
    };
    const late = play(returned, P1);
    expect(late.ok).toBe(false);
    expect(late.state).toBe(returned);
    expect(meterOf(returned, P1)).toBe(8);

    const covered = powerBombWindow(8, [REDIRECT.id, THROW.id]);
    const hit = declarePowerBomb(covered);
    const defender = defenderId(hit);
    const redirected = expectOk(play(hit, P1, 0, defender));
    const buried = play(redirected, P1);
    expect(buried.ok).toBe(false);
    expect(buried.state).toBe(redirected);
    expect(redirected.chainStack.some((link) => link.exReplaced === true)).toBe(false);
    expect(meterOf(redirected, P1)).toBe(8);

    const idle = withHand(withMeter(actions(), P1, 8), P1, [THROW.id]);
    const noAttack = play(idle, P1);
    expect(noAttack.ok).toBe(false);
    expect(noAttack.state).toBe(idle);
    expect(meterOf(idle, P1)).toBe(8);
    expect(idle.players[P1]?.hand).toHaveLength(1);

    const jabbed = actions();
    const magnus = fighter(jabbed, P1, MAGNUS);
    const jab = show(
      withHand(withMeter(withActive(jabbed, P1, magnus), P1, 8), P1, [THROW.id]),
      magnus,
      GRAB,
    );
    const light = expectOk(
      declareFaceHit(jab, P1, magnus),
    );
    const wrongJab = play(light, P1);
    expect(wrongJab.ok).toBe(false);
    expect(wrongJab.state).toBe(light);

    const kick = declareChase(chaseWindow([THROW.id]));
    const wrongKick = play(kick, P1);
    expect(wrongKick.ok).toBe(false);
    expect(wrongKick.state).toBe(kick);
  });

  it("spends nothing when Meter is short and will not spend the same 8 twice", () => {
    const short = powerBombWindow(7);
    const declared = declarePowerBomb(short);
    const missed = play(declared, P1);
    expect(missed.ok).toBe(false);
    if (!missed.ok) expect(missed.error).toBe("INSUFFICIENT_METER");
    expect(missed.state).toBe(declared);
    expect(meterOf(declared, P1)).toBe(7);
    expect(declared.players[P1]?.hand).toHaveLength(1);

    const ready = declarePowerBomb(powerBombWindow(8, [THROW.id, THROW.id]));
    const first = expectOk(play(ready, P1));
    expect(meterOf(first, P1)).toBe(0);
    expect(first.players[P1]?.hand).toHaveLength(1);
    const second = play(first, P1);
    expect(second.ok).toBe(false);
    if (!second.ok) expect(second.error).toBe("CARD_NOT_AVAILABLE");
    expect(second.state).toBe(first);
    expect(meterOf(first, P1)).toBe(0);
  });

  it("lets Counter answer an ordinary card and refuses it on an EX card or a hit", () => {
    const opened = withHand(withMeter(actions(), P1, 0), P1, [STRIKE_MOD.id]);
    const defender = defenderId(opened);
    const played = expectOk(play(opened, P1, 0, defender));
    const countered = expectOk(play(withHand(played, P2, [COUNTER]), P2));
    const drained = resolveOpenChain(countered);
    expect(damage(drained, defender)).toBe(0);

    const hit = declarePowerBomb(powerBombWindow(0, []));
    const passed = pass(hit, P1);
    const armed = withHand(passed, P2, [COUNTER]);
    const onHit = play(armed, P2);
    expect(onHit.ok).toBe(false);
    expect(onHit.state).toBe(armed);

    const exHit = declarePowerBomb(powerBombWindow());
    const exPlayed = expectOk(play(exHit, P1));
    const exPassed = pass(exPlayed, P1);
    const exArmed = withHand(exPassed, P2, [COUNTER]);
    const onEx = play(exArmed, P2);
    expect(onEx.ok).toBe(false);
    expect(onEx.state).toBe(exArmed);
    expect(exArmed.chainStack.every((link) => link.negated === false)).toBe(true);
    expect(meterOf(exArmed, P2)).toBe(0);

    const parryHand = withHand(exPassed, P2, [PARRY]);
    const parried = expectOk(play(parryHand, P2));
    expect(parried.chainStack.some((link) => link.kind === "combat-action" && link.negated)).toBe(
      false,
    );
    expect(parried.chainStack.at(-1)?.cardInstanceId).toBe(handCardIdAt(parryHand, P2, 0));
  });

  it("lets Parry negate the replaced attack without the EX body or a Meter refund", () => {
    const declared = declarePowerBomb(powerBombWindow());
    const n = declared.turn;
    const defender = defenderId(declared);
    const played = expectOk(play(declared, P1));
    const passed = pass(played, P1);
    const parried = expectOk(play(withHand(passed, P2, [PARRY]), P2));
    const resolved = resolveOpenChain(parried);

    expect(damage(resolved, defender)).toBe(0);
    expect(Object.keys(resolved.dice)).toEqual([]);
    expect(meterOf(resolved, P1)).toBe(0);
    expect(meterDeltas(resolved, P1)).toEqual([-8]);
    expect(resolved.extraActionPhases).toBe(0);
    expect(resolved.activePlayerId).toBe(P2);
    expect(resolved.phase).toBe("actions");
    expect(resolved.turn).toBe(n + 1);
    expect(resolved.players[P1]?.comboCount).toBe(0);
    for (const creature of Object.values(resolved.creatures)) {
      expect(creature.attackBannedOnTurn).toBeUndefined();
    }

    const bannedTurn = openActions(endSequence(resolved, P2), P1);
    expect(bannedTurn.turn).toBe(n + 2);
    const magnus = fighter(bannedTurn, P1, MAGNUS);
    const jab = show(withActive(bannedTurn, P1, magnus), magnus, GRAB);
    const attack = declareFaceHit(jab, P1, magnus);
    expect(attack.ok).toBe(true);
  });

  it("still applies Block to the EX strike", () => {
    const declared = declarePowerBomb(powerBombWindow());
    const defender = defenderId(declared);
    const played = expectOk(play(declared, P1));
    const braced = expectOk(play(withHand(pass(played, P1), P2, [BRACE]), P2));
    const toDefender = pass(braced, P2);
    const resolved = expectOk(
      reduce(toDefender, { type: "PASS_PRIORITY", playerId: P1 }, scriptedRng([0, 3])),
    );
    expect(damage(resolved, defender)).toBe(5);
  });

  it("bans the restricted Fighter on turn + 2 and leaves other attacks legal later", () => {
    const declared = declarePowerBomb(powerBombWindow());
    const n = declared.turn;
    const resolved = resolvePlayed(expectOk(play(declared, P1)), [0, 3]);
    const magnus = fighter(resolved, P1, MAGNUS);
    expect(resolved.creatures[magnus]?.attackBannedOnTurn).toBe(n + 2);
    expect(resolved.turn).toBe(n + 1);
    expect(resolved.activePlayerId).toBe(P2);

    const banned = openActions(endSequence(resolved, P2), P1);
    expect(banned.turn).toBe(n + 2);
    const active = withActive(banned, P1, magnus);
    const jab = show(active, magnus, LARIAT);
    const face = declareFaceHit(jab, P1, magnus);
    expect(face.ok).toBe(false);
    if (!face.ok) expect(face.error).toBe("ATTACK_BANNED");
    expect(face.state).toBe(jab);

    const ryu = fighter(jab, P1, RYU);
    const techState = show(show(jab, magnus, HEAVY), ryu, asFaceCardId("face-projectile"));
    const techniqueCards = techState.players[P1]?.hand ?? [];
    const technique = advance(techState, {
      type: "USE_TECHNIQUE",
      playerId: P1,
      creatureId: magnus,
      techniqueId: POWER_BOMB,
      primaryCardInstanceId: techniqueCards.at(-2)!,
      secondaryCardInstanceId: techniqueCards.at(-1)!,
    });
    expect(technique.ok).toBe(false);
    if (!technique.ok) expect(technique.error).toBe("ATTACK_BANNED");
    expect(technique.state).toBe(techState);

    const vega = fighter(techState, P1, VEGA);
    const other = show(withActive(techState, P1, vega), vega, JAB);
    const otherHit = expectOk(
      declareFaceHit(other, P1, vega),
    );
    expect(otherHit.chainStack.some((link) => link.kind === "combat-action")).toBe(true);

    const later = openActions(endSequence(endSequence(banned, P1), P2), P1);
    expect(later.turn).toBe(n + 4);
    const free = show(withActive(later, P1, fighter(later, P1, MAGNUS)), fighter(later, P1, MAGNUS), GRAB);
    const freed = expectOk(
      declareFaceHit(free, P1, fighter(free, P1, MAGNUS)),
    );
    const dealt = resolveOpenChain(freed);
    expect(damage(dealt, defenderId(dealt))).toBeGreaterThan(0);
  });

  it("bans a hit Assist on the stamped Fighter", () => {
    const squad = [BAN_FIGHTER, VEGA, RYU] as const;
    const seat = { squad, deck: [] as const };
    const match = createMatch({
      matchId: "match-ex-ban",
      seed: 9,
      config: { ...TAG_FIGHTER_RULES, deckMinCards: 0, deckOutEnabled: false },
      players: [
        { id: P1, ...seat },
        { id: P2, ...seat },
      ],
    });
    const opened = openActions(match, P1);
    const bannedFighter = fighter(opened, P1, BAN_FIGHTER);
    const held = withHand(withMeter(opened, P1, 8), P1, [BAN_EX.id]);
    const ready = {
      ...show(held, bannedFighter, HEAVY),
      offensiveState: "combo" as const,
    };
    const n = ready.turn;
    const declared = expectOk(
      declareFaceHit(ready, P1, bannedFighter),
    );
    const resolved = resolvePlayed(expectOk(play(declared, P1)), []);
    expect(resolved.creatures[fighter(resolved, P1, BAN_FIGHTER)]?.attackBannedOnTurn).toBe(n + 2);

    const onBan = openActions(endSequence(resolved, P2), P1);
    const vega = fighter(onBan, P1, VEGA);
    const reserve = withActive(onBan, P1, vega);
    const assist = advance(reserve, {
      type: "ASSIST",
      playerId: P1,
      reserveCreatureId: fighter(reserve, P1, BAN_FIGHTER),
    });
    expect(assist.ok).toBe(false);
    if (!assist.ok) expect(assist.error).toBe("ATTACK_BANNED");
    expect(assist.state).toBe(reserve);
  });

  it("replaces a kick finisher with Air Launcher and grants one extra actions phase", () => {
    const ready = kickFinisherWindow([LAUNCH.id]);
    const declared = declareKickFinisher(ready);
    const n = declared.turn;
    const defender = defenderId(declared);
    const alone = resolveOpenChain(declareKickFinisher(kickFinisherWindow([])));
    expect(damage(alone, defenderId(alone))).toBe(4);

    const played = expectOk(play(declared, P1));
    expect(meterOf(played, P1)).toBe(0);
    const passed = withDeckTop(pass(played, P1), P1, LAUNCH.id);
    const hand = passed.players[P1]?.hand.length;
    const deck = passed.players[P1]?.deck.length;
    const resolved = expectOk(
      reduce(passed, { type: "PASS_PRIORITY", playerId: P2 }, scriptedRng([])),
    );

    expect(damage(resolved, defender)).toBe(3);
    expect(Object.keys(resolved.dice)).toEqual([]);
    expect(resolved.activePlayerId).toBe(P1);
    expect(resolved.turn).toBe(n);
    expect(resolved.phase).toBe("actions");
    expect(resolved.offensiveState).toBe("open");
    expect(resolved.aggressorPlayerId).toBe(P1);
    expect(resolved.rerollAvailable).toBe(false);
    expect(resolved.pendingDecision).toBeNull();
    expect(resolved.chainStack).toHaveLength(0);
    expect(resolved.extraActionPhases).toBe(0);
    expect(resolved.players[P1]?.hand.length).toBe((hand ?? 0) + 1);
    expect(resolved.players[P1]?.deck.length).toBe((deck ?? 0) - 1);
    expect(
      resolved.log.slice(passed.log.length).some((entry) => entry.event.type === "turn-started"),
    ).toBe(false);
    expect(resolved.log.some((entry) => entry.event.type === "dice-rerolled")).toBe(false);
    expect(resolved.players[P1]?.spentOncePerTurnKeys.includes(TURN_REROLL_KEY)).toBe(false);
    expect(resolved.creatures[fighter(resolved, P1, MAGNUS)]?.attackBannedOnTurn).toBeUndefined();

    const ended = endSequence(resolved, P1);
    expect(ended.activePlayerId).toBe(P2);
    expect(ended.turn).toBe(n + 1);
    expect(ended.phase).toBe("actions");
    expect(ended.extraActionPhases).toBe(0);
  });

  it("accepts a light kick finisher for Air Launcher and still passes the turn for Crushing Throw", () => {
    const opened = actions();
    const vega = fighter(opened, P1, VEGA);
    const ready = {
      ...show(withHand(withMeter(withActive(opened, P1, vega), P1, 8), P1, [LAUNCH.id]), vega, LIGHT_KICK.id),
      offensiveState: "combo" as const,
    };
    const declared = expectOk(declareFaceHit(ready, P1, vega));
    expect(declared.chainStack[0]).toMatchObject({
      hitType: "kick",
      hitStrength: "light",
      sequenceRole: "finisher",
    });
    const played = expectOk(play(declared, P1));
    expect(played.chainStack[0]?.exReplaced).toBe(true);

    const punch = declarePowerBomb(powerBombWindow(8, [LAUNCH.id]));
    const refused = play(punch, P1);
    expect(refused.ok).toBe(false);
    expect(refused.state).toBe(punch);

    const crushing = resolvePlayed(expectOk(play(declarePowerBomb(powerBombWindow()), P1)), [0, 3]);
    expect(crushing.activePlayerId).toBe(P2);
    expect(crushing.phase).toBe("actions");
    expect(crushing.turn).toBe(2);
    expect(crushing.extraActionPhases).toBe(0);
  });

  it("refuses Crushing Throw unless Magnus is Active and declared the hit", () => {
    const opened = actions();
    const ryu = fighter(opened, P1, RYU);
    const magnus = fighter(opened, P1, MAGNUS);
    const ryuActive = {
      ...show(withHand(withMeter(withActive(opened, P1, ryu), P1, 8), P1, [THROW.id]), ryu, RYU_FORWARD_RUSH),
      offensiveState: "combo" as const,
    };
    const declared = expectOk(declareFaceHit(ryuActive, P1, ryu));
    const refused = play(declared, P1);
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.error).toBe("CARD_NOT_AVAILABLE");
    expect(refused.state).toBe(declared);
    expect(meterOf(declared, P1)).toBe(8);

    const magnusActive = {
      ...show(
        withHand(withMeter(withActive(opened, P1, magnus), P1, 8), P1, [THROW.id]),
        ryu,
        RYU_FORWARD_RUSH,
      ),
      offensiveState: "combo" as const,
    };
    const otherHit = expectOk(
      declareFaceHit(magnusActive, P1, ryu),
    );
    const stillRefused = play(otherHit, P1);
    expect(stillRefused.ok).toBe(false);
    expect(stillRefused.state).toBe(otherHit);
    expect(meterOf(otherHit, P1)).toBe(8);
  });

  it("does not spend a queued extra actions phase on END_TURN", () => {
    const opened = actions();
    const queued = { ...opened, extraActionPhases: 1 };
    const ended = expectOk(advance(queued, { type: "END_TURN", playerId: P1 }));
    expect(ended.extraActionPhases).toBe(1);
    expect(ended.turn).toBe(opened.turn + 1);
    expect(ended.activePlayerId).toBe(P2);
    expect(ended.phase).toBe("actions");
  });

  it("plays the catalogue EX cards and holds priority while one is legal", () => {
    const declared = declarePowerBomb(powerBombWindow(8, [CRUSHING_THROW]));
    expect(hasLegalReactionOffer(declared, P1)).toBe(true);
    expect(hasLegalReactionOffer(declared, P2)).toBe(false);
    const short = declarePowerBomb(powerBombWindow(7, [CRUSHING_THROW]));
    expect(hasLegalReactionOffer(short, P1)).toBe(false);

    const defender = defenderId(declared);
    const played = expectOk(play(declared, P1));
    expect(meterOf(played, P1)).toBe(0);
    const resolved = resolvePlayed(played, [0, 3]);
    expect(damage(resolved, defender)).toBe(7);
    expect(resolved.activePlayerId).toBe(P2);
    expect(resolved.creatures[fighter(resolved, P1, MAGNUS)]?.attackBannedOnTurn).toBe(3);

    const chase = declareKickFinisher(kickFinisherWindow([AIR_LAUNCHER]));
    expect(hasLegalReactionOffer(chase, P1)).toBe(true);
    const launched = expectOk(play(chase, P1));
    const after = resolvePlayed(launched, [0, 1, 4]);
    expect(damage(after, defenderId(after))).toBe(3);
    expect(after.activePlayerId).toBe(P1);
    expect(after.turn).toBe(chase.turn);
    expect(after.phase).toBe("actions");
    expect(after.rerollAvailable).toBe(false);
  });

  it("deals 6, not 5 or 11, when Crushing Throw replaces Magnus Heavy", () => {
    const opened = actions();
    const magnus = fighter(opened, P1, MAGNUS);
    const ready = {
      ...withCards(show(withActive(withMeter(opened, P1, 8), P1, magnus), magnus, HEAVY), P1, [THROW.id]),
      offensiveState: "combo" as const,
    };
    const declared = expectOk(
      declareFaceHit(ready, P1, magnus),
    );
    const resolved = resolvePlayed(expectOk(play(declared, P1)), [0, 3]);
    expect(damage(resolved, defenderId(declared))).toBe(6);
  });

  it("lets Vega attack on the banned turn after Tag switches Magnus out", () => {
    const squad = TAG_SKIRMISH_LOADOUT.squad;
    const seat = {
      squad,
      deck: [] as const,
    };
    const match = createMatch({
      matchId: "match-ex-tag-ban",
      seed: 4,
      config: { ...TAG_FIGHTER_RULES, deckMinCards: 0, deckOutEnabled: false },
      players: [
        { id: P1, ...seat },
        { id: P2, ...seat },
      ],
    });
    const opened = openActions(match, P1);
    const magnus = fighter(opened, P1, MAGNUS);
    const vega = fighter(opened, P1, VEGA);
    const ryu = fighter(opened, P1, RYU);
    const ready = {
      ...withCards(
        show(
          show(withActive(withMeter(opened, P1, 8), P1, magnus), magnus, HEAVY),
          vega,
          JAB,
        ),
        P1,
        [CRUSHING_THROW],
      ),
      offensiveState: "combo" as const,
    };
    const declared = useTechnique(ready, magnus, POWER_BOMB, vega);
    const n = declared.turn;
    const resolved = resolvePlayed(expectOk(play(declared, P1)), [0, 1]);
    expect(resolved.creatures[magnus]?.attackBannedOnTurn).toBe(n + 2);
    expect(resolved.creatures[vega]?.attackBannedOnTurn).toBeUndefined();
    expect(resolved.creatures[ryu]?.attackBannedOnTurn).toBeUndefined();

    const banned = openActions(endSequence(resolved, P2), P1);
    expect(banned.turn).toBe(n + 2);
    expect(banned.players[P1]?.activeCreatureId).toBe(magnus);
    const tagged = resolveOpenChain(
      expectOk(advance(banned, { type: "TAG", playerId: P1, reserveCreatureId: vega })),
    );
    expect(tagged.activePlayerId).toBe(P1);
    expect(tagged.phase).toBe("actions");
    expect(tagged.players[P1]?.activeCreatureId).toBe(vega);
    expect(tagged.creatures[vega]?.attackBannedOnTurn).toBeUndefined();
    expect(tagged.creatures[magnus]?.attackBannedOnTurn).toBe(n + 2);

    const shown = show(show(tagged, vega, JAB), magnus, GRAB);
    expect(declareFaceHit(shown, P1, vega).ok).toBe(true);
    const vegaHit = declareFaceHit(shown, P1, vega);
    expect(vegaHit.ok).toBe(true);

    const step = show(show(tagged, vega, asFaceCardId("face-dash")), magnus, MAGNUS_BOOT_KICK);
    const technique = advance(step, techniqueAction(step, P1, vega, "technique-vega-step-jab"));
    expect(technique.ok).toBe(true);

    const magnusHit = declareFaceHit(show(tagged, magnus, GRAB), P1, magnus);
    expect(magnusHit.ok).toBe(false);
    if (!magnusHit.ok) expect(magnusHit.error).toBe("ATTACK_BANNED");
  });
});

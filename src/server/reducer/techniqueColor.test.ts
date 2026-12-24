import { describe, expect, it } from "vitest";
import { TAG_FIGHTER_RULES } from "../model/config.js";
import {
  asCardId,
  asCreatureDefinitionId,
  asFaceCardId,
  type CreatureDefinitionId,
  type CreatureId,
} from "../model/ids.js";
import type { GameState } from "../model/state.js";
import { matchingTechniques } from "../rules/faceActions.js";
import { createMatch } from "../setup/createMatch.js";
import {
  asTestCardId,
  asTestCreatureId,
  testCard,
  testCreature,
} from "../testing/fixtures/index.js";
import { expectOk, handCardIdAt, P1, P2, resolveOpenChain, withHand } from "../testing/scenario.js";
import { advance } from "./reduce.js";

const ANCHOR = asCardId("card-anchor");
const AIR_LAUNCHER = asCardId("card-air-launcher");
const BRACE = asCardId("card-brace");
const CALL_OUT = asCardId("card-call-out");
const SHIFT = asCardId("card-shift");
const FOCUS = asFaceCardId("face-focus");
const VEGA = asCreatureDefinitionId("creature-vega");
const MAGNUS = asCreatureDefinitionId("creature-magnus");
const RYU = asCreatureDefinitionId("creature-ryu");
const SQUAD = [VEGA, MAGNUS, RYU] as const;
const FLASH_KICK = asFaceCardId("face-flash-kick");
const JAB = asFaceCardId("face-jab");
const DUAL = asTestCreatureId("dual-color");
const ASKS_RED = asTestCreatureId("asks-red");
const BLUE_KICK = asTestCardId("blue-kick");
const RED_KICK = asTestCardId("red-kick");
const LIGHT_PUNCH = asTestCardId("light-punch");

testCard({
  id: BLUE_KICK,
  name: "Blue Kick",
  colors: ["blue"],
  hitStrength: "light",
  hitType: "kick",
  sequenceRole: "extender",
  faceCardId: FLASH_KICK,
});
testCard({
  id: RED_KICK,
  name: "Red Kick",
  colors: ["red"],
  hitStrength: "light",
  hitType: "kick",
  sequenceRole: "extender",
  faceCardId: FLASH_KICK,
});
testCard({
  id: LIGHT_PUNCH,
  name: "Light Punch",
  colors: ["yellow"],
  hitStrength: "light",
  hitType: "punch",
  sequenceRole: "starter",
  faceCardId: JAB,
});
testCreature({
  id: DUAL,
  name: "Dual",
  colors: ["yellow", "blue"],
  techniques: [
    {
      id: "technique-dual-kick",
      name: "Dual Kick",
      primary: { hitType: "kick" },
      hitStrength: "light",
      hitType: "kick",
      secondary: { hitStrength: "light" },
      sequenceRole: "starter",
      effects: [{ type: "damage", amount: 2, target: { kind: "declared-target" } }],
    },
  ],
});
testCreature({
  id: ASKS_RED,
  name: "Asks Red",
  colors: ["yellow"],
  techniques: [
    {
      id: "technique-asks-red-kick",
      name: "Asks Red Kick",
      colors: ["red"],
      primary: { hitType: "kick" },
      hitStrength: "light",
      hitType: "kick",
      secondary: { hitStrength: "light" },
      sequenceRole: "starter",
      effects: [{ type: "damage", amount: 2, target: { kind: "declared-target" } }],
    },
  ],
});
const DECK = [
  ANCHOR, ANCHOR, ANCHOR,
  AIR_LAUNCHER, AIR_LAUNCHER,
  BRACE, BRACE, BRACE,
  CALL_OUT, CALL_OUT, CALL_OUT,
  SHIFT, SHIFT, SHIFT,
  asCardId("card-parry"), asCardId("card-parry"),
  asCardId("card-shoulder-toss"), asCardId("card-shoulder-toss"),
  asCardId("card-open-palm"), asCardId("card-open-palm"),
  asCardId("card-low-blow"), asCardId("card-low-blow"),
  asCardId("card-reforge-grip"), asCardId("card-reforge-grip"),
  asCardId("card-vega-drill"), asCardId("card-vega-drill"),
  asCardId("card-ryu-form"), asCardId("card-ryu-form"),
];

function tagMatch(squad: readonly CreatureDefinitionId[] = SQUAD): GameState {
  return createMatch({
    matchId: "technique-color",
    seed: 3,
    config: { ...TAG_FIGHTER_RULES, deckMinCards: 0, deckOutEnabled: false },
    players: [
      { id: P1, squad, deck: DECK },
      { id: P2, squad, deck: DECK },
    ],
  });
}

function fighter(state: GameState, definitionId: CreatureDefinitionId): CreatureId {
  const id = state.players[P1]?.creatureIds.find(
    (creatureId) => state.creatures[creatureId]?.definitionId === definitionId,
  );
  if (id === undefined) throw new Error(String(definitionId));
  return id;
}

function withActive(state: GameState, creatureId: CreatureId): GameState {
  const player = state.players[P1];
  if (player === undefined) throw new Error("p1");
  return {
    ...state,
    players: { ...state.players, [P1]: { ...player, activeCreatureId: creatureId } },
  };
}

describe("Technique color matching", () => {
  it("refuses a colorless card as the first input", () => {
    let state = withActive(tagMatch(), fighter(tagMatch(), VEGA));
    state = withHand(state, P1, [BRACE, ANCHOR]);
    const vega = fighter(state, VEGA);
    expect(matchingTechniques(state, P1, vega).map((row) => row.techniqueId)).not.toContain(
      "technique-vega-step-jab",
    );
    const refused = advance(state, {
      type: "USE_TECHNIQUE",
      playerId: P1,
      creatureId: vega,
      techniqueId: "technique-vega-step-jab",
      primaryCardInstanceId: handCardIdAt(state, P1, 0),
      secondaryCardInstanceId: handCardIdAt(state, P1, 1),
    });
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.error).toBe("ATTACK_NOT_FUELLED");
  });

  it("accepts a matching color plus class as the first input", () => {
    let state = withActive(tagMatch(), fighter(tagMatch(), VEGA));
    state = withHand(state, P1, [AIR_LAUNCHER, ANCHOR]);
    const vega = fighter(state, VEGA);
    const match = matchingTechniques(state, P1, vega).find(
      (row) => row.techniqueId === "technique-vega-step-jab",
    );
    expect(match).toBeDefined();
    const declared = expectOk(
      advance(state, {
        type: "USE_TECHNIQUE",
        playerId: P1,
        creatureId: vega,
        techniqueId: "technique-vega-step-jab",
        primaryCardInstanceId: match!.primaryCardInstanceId,
        secondaryCardInstanceId: match!.secondaryCardInstanceId,
      }),
    );
    expect(declared.chainStack.at(-1)?.sequenceRole).toBe("starter");
  });

  it("lets the second input ignore color, including a colorless card", () => {
    let state = withActive(tagMatch(), fighter(tagMatch(), RYU));
    state = withHand(state, P1, [CALL_OUT, BRACE]);
    const brace = handCardIdAt(state, P1, 1);
    state = {
      ...state,
      cards: {
        ...state.cards,
        [brace]: { ...state.cards[brace]!, combatFaceCardId: FOCUS },
      },
    };
    const ryu = fighter(state, RYU);
    const match = matchingTechniques(state, P1, ryu).find(
      (row) => row.techniqueId === "technique-ryu-check-fire",
    );
    expect(match).toBeDefined();
    const declared = expectOk(
      advance(state, {
        type: "USE_TECHNIQUE",
        playerId: P1,
        creatureId: ryu,
        techniqueId: "technique-ryu-check-fire",
        primaryCardInstanceId: match!.primaryCardInstanceId,
        secondaryCardInstanceId: match!.secondaryCardInstanceId,
      }),
    );
    expect(declared.chainStack.at(-1)?.sequenceActionId).toBe("technique:technique-ryu-check-fire");
  });

  it("lets any Fighter use a card of another color as a hit", () => {
    let state = withActive(tagMatch(), fighter(tagMatch(), VEGA));
    state = withHand(state, P1, [CALL_OUT]);
    const vega = fighter(state, VEGA);
    const target = state.players[P2]!.activeCreatureId;
    const before = state.creatures[target]!.damage;
    const declared = expectOk(
      advance(state, {
        type: "USE_CARD_HIT",
        playerId: P1,
        cardInstanceId: handCardIdAt(state, P1, 0),
        sourceCreatureId: vega,
      }),
    );
    const hit = resolveOpenChain(declared);
    expect(hit.creatures[target]?.damage).toBe(before + 2);
  });

  it("completes a clash Technique with the new color and class inputs", () => {
    let state = withActive(tagMatch(), fighter(tagMatch(), MAGNUS));
    state = {
      ...state,
      players: {
        ...state.players,
        [P1]: { ...state.players[P1]!, meter: 4 },
        [P2]: { ...state.players[P2]!, meter: 4 },
      },
    };
    const openedHand = withHand(state, P1, [CALL_OUT]);
    const opened = resolveOpenChain(
      expectOk(
        advance(openedHand, {
          type: "USE_CARD_HIT",
          playerId: P1,
          cardInstanceId: handCardIdAt(openedHand, P1, 0),
          sourceCreatureId: fighter(state, VEGA),
        }),
      ),
    );
    state = withHand(opened, P1, [SHIFT, CALL_OUT]);
    state = withHand(state, P2, [BRACE]);
    const shift = handCardIdAt(state, P1, 0);
    const declared = expectOk(
      advance(state, {
        type: "USE_CARD_HIT",
        playerId: P1,
        cardInstanceId: shift,
        sourceCreatureId: fighter(state, MAGNUS),
      }),
    );
    const defenderTurn = expectOk(advance(declared, { type: "PASS_PRIORITY", playerId: P1 }));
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
    expect(completed.chainStack.some((link) => link.combatRole === "throw")).toBe(true);
    expect(completed.usedSequenceActionIds).toContain("technique:technique-magnus-lariat-throw");
  });

  it("lets a two-color Fighter take a primary card of either printed color", () => {
    const squad = [DUAL, MAGNUS, RYU] as const;
    let yellow = withActive(tagMatch(squad), fighter(tagMatch(squad), DUAL));
    yellow = withHand(yellow, P1, [AIR_LAUNCHER, LIGHT_PUNCH]);
    const dual = fighter(yellow, DUAL);
    expect(
      matchingTechniques(yellow, P1, dual).map((row) => row.techniqueId),
    ).toContain("technique-dual-kick");

    let blue = withActive(tagMatch(squad), fighter(tagMatch(squad), DUAL));
    blue = withHand(blue, P1, [BLUE_KICK, LIGHT_PUNCH]);
    expect(
      matchingTechniques(blue, P1, fighter(blue, DUAL)).map((row) => row.techniqueId),
    ).toContain("technique-dual-kick");
  });

  it("lets a Technique that prints its own colors take a matching card the Fighter does not print", () => {
    const squad = [ASKS_RED, MAGNUS, RYU] as const;
    let state = withActive(tagMatch(squad), fighter(tagMatch(squad), ASKS_RED));
    state = withHand(state, P1, [RED_KICK, LIGHT_PUNCH]);
    const asksRed = fighter(state, ASKS_RED);
    const match = matchingTechniques(state, P1, asksRed).find(
      (row) => row.techniqueId === "technique-asks-red-kick",
    );
    expect(match).toBeDefined();
    const declared = expectOk(
      advance(state, {
        type: "USE_TECHNIQUE",
        playerId: P1,
        creatureId: asksRed,
        techniqueId: "technique-asks-red-kick",
        primaryCardInstanceId: match!.primaryCardInstanceId,
        secondaryCardInstanceId: match!.secondaryCardInstanceId,
      }),
    );
    expect(declared.chainStack.at(-1)?.sequenceActionId).toBe("technique:technique-asks-red-kick");
  });

  it("refuses a primary card that prints none of the required colors", () => {
    const dualSquad = [DUAL, MAGNUS, RYU] as const;
    let dualState = withActive(tagMatch(dualSquad), fighter(tagMatch(dualSquad), DUAL));
    dualState = withHand(dualState, P1, [RED_KICK, LIGHT_PUNCH]);
    expect(
      matchingTechniques(dualState, P1, fighter(dualState, DUAL)).map((row) => row.techniqueId),
    ).not.toContain("technique-dual-kick");

    const asksSquad = [ASKS_RED, MAGNUS, RYU] as const;
    let asksState = withActive(tagMatch(asksSquad), fighter(tagMatch(asksSquad), ASKS_RED));
    asksState = withHand(asksState, P1, [AIR_LAUNCHER, LIGHT_PUNCH]);
    expect(
      matchingTechniques(asksState, P1, fighter(asksState, ASKS_RED)).map((row) => row.techniqueId),
    ).not.toContain("technique-asks-red-kick");
  });
});

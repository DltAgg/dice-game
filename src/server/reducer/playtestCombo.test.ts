import { describe, expect, it } from "vitest";
import { BRACE } from "../content/cards.js";
import { MAGNUS, RYU, VEGA } from "../content/creatures.js";
import { TAG_SKIRMISH_LOADOUT } from "../content/loadouts/index.js";
import { TAG_FIGHTER_RULES } from "../model/config.js";
import {
  asFaceCardId,
  type CreatureDefinitionId,
  type CreatureId,
  type FaceCardId,
} from "../model/ids.js";
import type { GameState } from "../model/state.js";
import { matchingTechniques } from "../rules/faceActions.js";
import { legalCardHits } from "../rules/cardHits.js";
import { createMatch } from "../setup/createMatch.js";
import { expectOk, handCardIdAt, P1, P2, resolveOpenChain, withHand } from "../testing/scenario.js";
import { advance } from "./reduce.js";
import { declareFaceHit, showFaceCard } from "../testing/cardHits.js";

const JAB = asFaceCardId("face-jab");
const MAGNUS_POWER_GRAB = asFaceCardId("face-power-grab");
const VEGA_FLASH_KICK = asFaceCardId("face-flash-kick");
const VEGA_BLITZ_RUSH = asFaceCardId("face-blitz-rush");
const DASH = asFaceCardId("face-dash");
const PROJECTILE = asFaceCardId("face-projectile");
const FOCUS = asFaceCardId("face-focus");
const CRESCENT = asFaceCardId("face-crescent");

function inActions(): GameState {
  const match = createMatch({
    matchId: "match-playtest-combo",
    seed: 1,
    config: TAG_FIGHTER_RULES,
    players: [
      {
        id: P1,
        squad: TAG_SKIRMISH_LOADOUT.squad,
        deck: TAG_SKIRMISH_LOADOUT.deck,
      },
      {
        id: P2,
        squad: TAG_SKIRMISH_LOADOUT.squad,
        deck: TAG_SKIRMISH_LOADOUT.deck,
      },
    ],
  });
  return match;
}

function fighter(state: GameState, definitionId: CreatureDefinitionId): CreatureId {
  const id = state.players[P1]?.creatureIds.find(
    (creatureId) => state.creatures[creatureId]?.definitionId === definitionId,
  );
  if (id === undefined) throw new Error(definitionId);
  return id;
}

function show(state: GameState, creatureId: CreatureId, faceId: FaceCardId): GameState {
  return showFaceCard(state, creatureId, faceId);
}

function hitSources(state: GameState, playerId: typeof P1 | typeof P2): readonly CreatureId[] {
  return [...new Set(legalCardHits(state, playerId).map((hit) => hit.sourceCreatureId))];
}

function withActive(state: GameState, creatureId: CreatureId): GameState {
  const player = state.players[P1];
  if (player === undefined) throw new Error("p1");
  return {
    ...state,
    players: { ...state.players, [P1]: { ...player, activeCreatureId: creatureId } },
  };
}

describe("playtest hits and techniques", () => {
  it("lets Vega Chase Kick from Flash Kick and Power Grab once the sequence is in combo", () => {
    let state = inActions();
    const vega = fighter(state, VEGA);
    const magnus = fighter(state, MAGNUS);
    state = show(show(state, vega, VEGA_FLASH_KICK), magnus, MAGNUS_POWER_GRAB);
    expect(state.players[P1]?.activeCreatureId).toBe(vega);
    expect(matchingTechniques(state, P1, vega).map((match) => match.techniqueId)).not.toContain(
      "technique-vega-chase-kick",
    );
    const combo = resolveOpenChain(
      expectOk(declareFaceHit(state, P1, magnus)),
    );
    expect(combo.offensiveState).toBe("combo");
    const chased = show(combo, magnus, JAB);
    const chase = matchingTechniques(chased, P1, vega).find(
      (match) => match.techniqueId === "technique-vega-chase-kick",
    );
    expect(chase).toBeDefined();
    const declared = expectOk(
      advance(chased, {
        type: "USE_TECHNIQUE",
        playerId: P1,
        creatureId: vega,
        techniqueId: "technique-vega-chase-kick",
        primaryCardInstanceId: chase!.primaryCardInstanceId,
        secondaryCardInstanceId: chase!.secondaryCardInstanceId,
      }),
    );
    expect(declared.chainStack.at(-1)).toMatchObject({
      sequenceRole: "extender",
      hitType: "kick",
    });
  });

  it("lets Projectile fuel Focused Shot and then Charged Shot", () => {
    let state = inActions();
    const ryu = fighter(state, RYU);
    const magnus = fighter(state, MAGNUS);
    const vega = fighter(state, VEGA);
    state = withActive(
      show(show(show(state, ryu, PROJECTILE), magnus, MAGNUS_POWER_GRAB), vega, VEGA_FLASH_KICK),
      ryu,
    );
    const combo = resolveOpenChain(
      expectOk(declareFaceHit(state, P1, magnus)),
    );
    const focusedReady = show(combo, ryu, JAB);
    const focused = matchingTechniques(focusedReady, P1, ryu).find(
      (match) => match.techniqueId === "technique-ryu-focused-shot",
    );
    expect(focused).toBeDefined();
    const afterFocused = resolveOpenChain(
      expectOk(
        advance(focusedReady, {
          type: "USE_TECHNIQUE",
          playerId: P1,
          creatureId: ryu,
          techniqueId: "technique-ryu-focused-shot",
          primaryCardInstanceId: focused!.primaryCardInstanceId,
        secondaryCardInstanceId: focused!.secondaryCardInstanceId,
        }),
      ),
    );
    const chargedReady = show(show(afterFocused, ryu, PROJECTILE), vega, VEGA_FLASH_KICK);
    const charged = matchingTechniques(chargedReady, P1, ryu).find(
      (match) => match.techniqueId === "technique-ryu-charged-shot",
    );
    expect(charged).toBeDefined();
    const declared = expectOk(
      advance(chargedReady, {
        type: "USE_TECHNIQUE",
        playerId: P1,
        creatureId: ryu,
        techniqueId: "technique-ryu-charged-shot",
        primaryCardInstanceId: charged!.primaryCardInstanceId,
        secondaryCardInstanceId: charged!.secondaryCardInstanceId,
      }),
    );
    expect(declared.chainStack.at(-1)?.sequenceActionId).toBe("technique:technique-ryu-charged-shot");
  });

  it("lets Power Grab fuel Collar Tie and then Power Grab Throw", () => {
    let state = inActions();
    const magnus = fighter(state, MAGNUS);
    const vega = fighter(state, VEGA);
    state = withActive(show(show(state, magnus, MAGNUS_POWER_GRAB), vega, DASH), magnus);
    const collar = matchingTechniques(state, P1, magnus).find(
      (match) => match.techniqueId === "technique-magnus-collar-tie",
    );
    expect(collar).toBeDefined();
    const combo = resolveOpenChain(
      expectOk(
        advance(state, {
          type: "USE_TECHNIQUE",
          playerId: P1,
          creatureId: magnus,
          techniqueId: "technique-magnus-collar-tie",
          primaryCardInstanceId: collar!.primaryCardInstanceId,
        secondaryCardInstanceId: collar!.secondaryCardInstanceId,
        }),
      ),
    );
    const thrownReady = show(show(combo, magnus, MAGNUS_POWER_GRAB), vega, PROJECTILE);
    const thrown = matchingTechniques(thrownReady, P1, magnus).find(
      (match) => match.techniqueId === "technique-magnus-lariat-throw",
    );
    expect(thrown).toBeDefined();
    const declared = expectOk(
      advance(thrownReady, {
        type: "USE_TECHNIQUE",
        playerId: P1,
        creatureId: magnus,
        techniqueId: "technique-magnus-lariat-throw",
        primaryCardInstanceId: thrown!.primaryCardInstanceId,
        secondaryCardInstanceId: thrown!.secondaryCardInstanceId,
      }),
    );
    expect(declared.chainStack.at(-1)?.sequenceActionId).toBe("technique:technique-magnus-lariat-throw");
  });

  it("lets Chase Kick use Flash Kick after that face already hit", () => {
    let state = inActions();
    const vega = fighter(state, VEGA);
    const magnus = fighter(state, MAGNUS);
    state = show(show(state, vega, VEGA_FLASH_KICK), magnus, MAGNUS_POWER_GRAB);
    const combo = resolveOpenChain(
      expectOk(declareFaceHit(state, P1, magnus)),
    );
    const hit = resolveOpenChain(
      expectOk(declareFaceHit(combo, P1, vega)),
    );
    expect(hit.usedSequenceActionIds).toContain("face:face-flash-kick");
    const chased = show(hit, magnus, JAB);
    const chase = matchingTechniques(chased, P1, vega).find(
      (match) => match.techniqueId === "technique-vega-chase-kick",
    );
    expect(chase).toBeDefined();
    const declared = expectOk(
      advance(chased, {
        type: "USE_TECHNIQUE",
        playerId: P1,
        creatureId: vega,
        techniqueId: "technique-vega-chase-kick",
        primaryCardInstanceId: chase!.primaryCardInstanceId,
        secondaryCardInstanceId: chase!.secondaryCardInstanceId,
      }),
    );
    expect(declared.chainStack.at(-1)?.sequenceActionId).toBe("technique:technique-vega-chase-kick");
  });

  it("enters Combo from a lone starter face, then leaves it when the sequence ends", () => {
    let open = inActions();
    const vega = fighter(open, VEGA);
    open = show(open, vega, JAB);
    expect(open.offensiveState).toBe("open");
    expect(hitSources(open, P1)).toContain(vega);

    const combo = resolveOpenChain(
      expectOk(declareFaceHit(open, P1, vega)),
    );
    expect(combo.offensiveState).toBe("combo");
    expect(combo.players[P1]?.comboCount).toBe(1);
    expect(legalCardHits(combo, P1).some((hit) => hit.cardInstanceId === open.players[P1]?.hand.at(-1))).toBe(
      false,
    );

    const stopped = expectOk(advance(combo, { type: "END_SEQUENCE", playerId: P1 }));
    expect(stopped.activePlayerId).toBe(P2);
    expect(stopped.phase).toBe("actions");
    expect(stopped.offensiveState).toBe("open");
    expect(stopped.aggressorPlayerId).toBe(P2);
    expect(legalCardHits(stopped, P1)).toEqual([]);
  });

  it("lets a Reserve hit with a showing face and keeps Techniques on the Active Fighter", () => {
    let state = inActions();
    const vega = fighter(state, VEGA);
    const ryu = fighter(state, RYU);
    expect(state.players[P1]?.activeCreatureId).toBe(vega);
    state = show(state, ryu, PROJECTILE);
    expect(hitSources(state, P1)).toContain(ryu);
    expect(matchingTechniques(state, P1, ryu)).toEqual([]);

    const hit = expectOk(declareFaceHit(state, P1, ryu));
    expect(hit.chainStack.at(-1)?.sourceCreatureId).toBe(ryu);

    const technique = advance(state, {
      type: "USE_TECHNIQUE",
      playerId: P1,
      creatureId: ryu,
      techniqueId: "technique-ryu-check-fire",
      primaryCardInstanceId: state.players[P1]!.hand[0],
      secondaryCardInstanceId: state.players[P1]!.hand[1],
    });
    expect(technique.ok).toBe(false);
    if (!technique.ok) expect(technique.error).toBe("INVALID_TARGET");
  });

  it("enters Combo from a starter Technique, then accepts an extender Technique", () => {
    let state = inActions();
    const vega = fighter(state, VEGA);
    const ryu = fighter(state, RYU);
    state = show(show(state, vega, DASH), ryu, FOCUS);
    const step = matchingTechniques(state, P1, vega).find(
      (match) => match.techniqueId === "technique-vega-step-jab",
    );
    expect(step).toBeDefined();

    const combo = resolveOpenChain(
      expectOk(
        advance(state, {
          type: "USE_TECHNIQUE",
          playerId: P1,
          creatureId: vega,
          techniqueId: step!.techniqueId,
          primaryCardInstanceId: step!.primaryCardInstanceId,
        secondaryCardInstanceId: step!.secondaryCardInstanceId,
        }),
      ),
    );
    expect(combo.offensiveState).toBe("combo");
    expect(combo.players[P1]?.comboCount).toBe(1);

    const continued = show(withActive(combo, ryu), ryu, PROJECTILE);
    const shot = matchingTechniques(continued, P1, ryu).find(
      (match) => match.techniqueId === "technique-ryu-focused-shot",
    );
    expect(shot).toBeDefined();
    const extended = resolveOpenChain(
      expectOk(
        advance(continued, {
          type: "USE_TECHNIQUE",
          playerId: P1,
          creatureId: ryu,
          techniqueId: shot!.techniqueId,
          primaryCardInstanceId: shot!.primaryCardInstanceId,
        secondaryCardInstanceId: shot!.secondaryCardInstanceId,
        }),
      ),
    );
    expect(extended.offensiveState).toBe("combo");
    expect(extended.activePlayerId).toBe(P1);
    expect(extended.players[P1]?.comboCount).toBe(2);
  });

  it("refuses a finisher as the first hit and allows it after a starter", () => {
    let state = inActions();
    const magnus = fighter(state, MAGNUS);
    const vega = fighter(state, VEGA);
    const ryu = fighter(state, RYU);
    state = show(show(show(state, magnus, MAGNUS_POWER_GRAB), vega, VEGA_BLITZ_RUSH), ryu, CRESCENT);
    expect(hitSources(state, P1)).toEqual(expect.arrayContaining([magnus, vega, ryu]));

    const rush = declareFaceHit(state, P1, vega);
    expect(rush.ok).toBe(false);
    if (!rush.ok) expect(rush.error).toBe("INVALID_TARGET");
    const charge = declareFaceHit(state, P1, ryu);
    expect(charge.ok).toBe(false);
    if (!charge.ok) expect(charge.error).toBe("INVALID_TARGET");

    const combo = resolveOpenChain(
      expectOk(declareFaceHit(state, P1, magnus)),
    );
    expect(combo.offensiveState).toBe("combo");
    const broke = {
      ...combo,
      players: {
        ...combo.players,
        [P1]: { ...combo.players[P1]!, meter: 0 },
      },
    };
    expect(hitSources(broke, P1)).toContain(vega);
    expect(hitSources(broke, P1)).toContain(ryu);

    const finished = resolveOpenChain(
      expectOk(declareFaceHit(broke, P1, vega)),
    );
    expect(finished.activePlayerId).toBe(P2);
    expect(finished.phase).toBe("actions");

    const extended = resolveOpenChain(
      expectOk(declareFaceHit(broke, P1, ryu)),
    );
    expect(extended.activePlayerId).toBe(P2);
    expect(extended.phase).toBe("actions");
  });

  it("lets a KOed Fighter's showing Jab open the sequence", () => {
    let state = inActions();
    const vega = state.players[P2]?.creatureIds.find(
      (creatureId) => state.creatures[creatureId]?.definitionId === VEGA,
    );
    if (vega === undefined) throw new Error("p2 vega");
    state = show(state, vega, JAB);
    const creature = state.creatures[vega];
    if (creature === undefined) throw new Error("vega");
    state = {
      ...state,
      activePlayerId: P2,
      aggressorPlayerId: P2,
      creatures: {
        ...state.creatures,
        [vega]: { ...creature, defeated: true, damage: 99 },
      },
    };
    expect(state.creatures[vega]?.defeated).toBe(true);
    expect(hitSources(state, P2)).toContain(vega);
    const declared = expectOk(declareFaceHit(state, P2, vega));
    expect(declared.chainStack.at(-1)).toMatchObject({
      kind: "combat-action",
      sequenceRole: "starter",
      sourceCreatureId: vega,
    });
  });

  it("lets Dash fuel Step Kick and then Confirm Kick, and the Dash hit still can", () => {
    let state = inActions();
    const vega = fighter(state, VEGA);
    const ryu = fighter(state, RYU);
    state = show(show(state, vega, DASH), ryu, FOCUS);
    const matches = matchingTechniques(state, P1, vega);
    const step = matches.find((match) => match.techniqueId === "technique-vega-step-jab");
    expect(step).toBeDefined();
    if (step === undefined) throw new Error("inputs");

    const combo = resolveOpenChain(
      expectOk(
        advance(state, {
          type: "USE_TECHNIQUE",
          playerId: P1,
          creatureId: vega,
          techniqueId: step!.techniqueId,
          primaryCardInstanceId: step!.primaryCardInstanceId,
        secondaryCardInstanceId: step!.secondaryCardInstanceId,
        }),
      ),
    );
    expect(combo.offensiveState).toBe("combo");
    expect(combo.usedSequenceActionIds).not.toContain("face:face-dash");
    expect(
      matchingTechniques(combo, P1, vega).some(
        (match) => match.techniqueId === "technique-vega-confirm-kick",
      ),
    ).toBe(true);
    expect(hitSources(combo, P1)).toContain(vega);

    const restocked = show(show(combo, vega, DASH), ryu, FOCUS);
    const dashHit = declareFaceHit(restocked, P1, vega);
    expect(dashHit.ok).toBe(true);

    const confirm = matchingTechniques(restocked, P1, vega).find(
      (match) => match.techniqueId === "technique-vega-confirm-kick",
    );
    expect(confirm).toBeDefined();
    const again = expectOk(
      advance(restocked, {
        type: "USE_TECHNIQUE",
        playerId: P1,
        creatureId: vega,
        techniqueId: "technique-vega-confirm-kick",
        primaryCardInstanceId: confirm!.primaryCardInstanceId,
        secondaryCardInstanceId: confirm!.secondaryCardInstanceId,
      }),
    );
    expect(again.chainStack.at(-1)?.sequenceActionId).toBe("technique:technique-vega-confirm-kick");
  });

  it("lets Dash extend after Brace answers Grab", () => {
    let state = withHand(inActions(), P2, [BRACE]);
    const vega = fighter(state, VEGA);
    const magnus = fighter(state, MAGNUS);
    state = show(show(state, magnus, MAGNUS_POWER_GRAB), vega, DASH);
    const defender = state.players[P2]!.activeCreatureId;

    const declared = expectOk(declareFaceHit(state, P1, magnus));
    expect(declared.offensiveState).toBe("open");
    expect(declared.pendingDecision?.type).toBe("reaction-priority");
    const during = declareFaceHit(declared, P1, vega);
    expect(during.ok).toBe(false);
    if (!during.ok) expect(during.error).toBe("PENDING_DECISION");

    const yielded = expectOk(advance(declared, { type: "PASS_PRIORITY", playerId: P1 }));
    const answered = expectOk(
      advance(yielded, {
        type: "PLAY_CARD",
        playerId: P2,
        cardInstanceId: handCardIdAt(yielded, P2, 0),
      }),
    );
    const resolved = resolveOpenChain(answered);
    expect(resolved.creatures[defender]?.damage).toBe(1);
    expect(resolved.log.some((entry) => entry.event.type === "chain-link-negated")).toBe(false);
    expect(resolved.offensiveState).toBe("combo");
    expect(resolved.aggressorPlayerId).toBe(P1);
    expect(resolved.pendingDecision).toBeNull();
    expect(resolved.chainStack).toHaveLength(0);

    const extended = declareFaceHit(resolved, P1, vega);
    expect(extended.ok).toBe(true);
    if (extended.ok) {
      expect(extended.state.chainStack.at(-1)?.sequenceRole).toBe("extender");
    }
  });
});

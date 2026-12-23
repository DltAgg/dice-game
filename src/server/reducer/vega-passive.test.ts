import { describe, expect, it } from "vitest";
import { getCreatureDefinition } from "../content/creatures.js";
import { TAG_FIGHTER_RULES } from "../model/config.js";
import {
  asCardId,
  asCreatureDefinitionId,
  asFaceCardId,
  type CreatureDefinitionId,
  type CreatureId,
  type FaceCardId,
  type PlayerId,
} from "../model/ids.js";
import type { GameState } from "../model/state.js";
import { createMatch } from "../setup/createMatch.js";
import { expectOk, handCardIdAt, P1, P2, resolveOpenChain, withHand } from "../testing/scenario.js";
import { advance } from "./reduce.js";
import { declareFaceHit, showFaceCard, useFaceHit } from "../testing/cardHits.js";

const VEGA_ID = asCreatureDefinitionId("creature-vega");
const MAGNUS_ID = asCreatureDefinitionId("creature-magnus");
const RYU_ID = asCreatureDefinitionId("creature-ryu");
const QUICK = asFaceCardId("face-quick-grab");
const JAB = asFaceCardId("face-jab");
const LARIAT = asFaceCardId("face-lariat");
const FLASH = asFaceCardId("face-flash-kick");
const BLITZ = asFaceCardId("face-blitz-rush");
const DASH = asFaceCardId("face-dash");
const HEAVY = asFaceCardId("face-heavy");
const CRESCENT = asFaceCardId("face-crescent");
const GRAB = asFaceCardId("face-power-grab");
const PARRY = asCardId("card-parry");

function skirmishActions(): GameState {
  const squad = [VEGA_ID, MAGNUS_ID, RYU_ID] as const;
  const seat = { squad, deck: [] as const };
  const match = createMatch({
    matchId: "match-vega-passive",
    seed: 1,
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

function fighterOf(state: GameState, definitionId: CreatureDefinitionId, playerId: PlayerId): CreatureId {
  const id = state.players[playerId]?.creatureIds.find(
    (creatureId) => state.creatures[creatureId]?.definitionId === definitionId,
  );
  if (id === undefined) throw new Error(String(definitionId));
  return id;
}

function showFace(state: GameState, creatureId: CreatureId, faceId: FaceCardId): GameState {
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

function damageOf(state: GameState, creatureId: CreatureId): number {
  return state.creatures[creatureId]?.damage ?? 0;
}

function useFace(state: GameState, playerId: PlayerId, creatureId: CreatureId): GameState {
  return useFaceHit(state, playerId, creatureId);
}

function parry(state: GameState): GameState {
  const passed = expectOk(advance(state, { type: "PASS_PRIORITY", playerId: P1 }));
  const holding = withHand(passed, P2, [PARRY]);
  const played = expectOk(
    advance(holding, {
      type: "PLAY_CARD",
      playerId: P2,
      cardInstanceId: handCardIdAt(holding, P2, 0),
    }),
  );
  return resolveOpenChain(played);
}

/** Vega has landed Quick Grab. Combo is open for an extender. */
function afterVegaStarter(state: GameState, vega: CreatureId): GameState {
  return useFace(showFace(withActive(state, P1, vega), vega, QUICK), P1, vega);
}

describe("Vega passive", () => {
  it("sets the restart flag only on Vega and prints the restart in holder voice", () => {
    const text = getCreatureDefinition(VEGA_ID)?.passiveRulesText ?? "";
    expect(getCreatureDefinition(VEGA_ID)?.restartSequenceAfterOpponentEnd).toBe(true);
    expect(getCreatureDefinition(MAGNUS_ID)?.restartSequenceAfterOpponentEnd).toBeUndefined();
    expect(getCreatureDefinition(RYU_ID)?.restartSequenceAfterOpponentEnd).toBeUndefined();
    expect(text).toContain("your sequence");
    expect(text).toContain("starter");
    expect(text).toContain("hit");
    expect(text).toContain("Technique");
  });

  it("keeps her turn open at combo 0 with the parried hit and the earlier starter spent", () => {
    const opened = skirmishActions();
    const vega = fighterOf(opened, VEGA_ID, P1);
    const magnus = fighterOf(opened, MAGNUS_ID, P1);
    const ryu = fighterOf(opened, RYU_ID, P1);
    const defender = fighterOf(opened, VEGA_ID, P2);
    const started = afterVegaStarter(opened, vega);
    expect(started.players[P1]?.comboCount).toBe(1);
    const meter = started.players[P1]?.meter;
    const damage = damageOf(started, defender);
    const declared = expectOk(
      declareFaceHit(showFace(showFace(showFace(started, vega, JAB), magnus, LARIAT), ryu, CRESCENT), P1, magnus),
    );
    const restarted = parry(declared);
    expect(restarted.activePlayerId).toBe(P1);
    expect(restarted.phase).toBe("actions");
    expect(restarted.aggressorPlayerId).toBe(P1);
    expect(restarted.offensiveState).toBe("open");
    expect(restarted.players[P1]?.comboCount).toBe(0);
    expect(restarted.usedSequenceActionIds).toContain("face:face-quick-grab");
    expect(restarted.usedSequenceActionIds).toContain("face:face-lariat");
    expect(damageOf(restarted, defender)).toBe(damage);
    expect(restarted.players[P1]?.meter).toBe(meter);
  });

  it("declares a different unused starter for its printed damage", () => {
    const opened = skirmishActions();
    const vega = fighterOf(opened, VEGA_ID, P1);
    const magnus = fighterOf(opened, MAGNUS_ID, P1);
    const defender = fighterOf(opened, VEGA_ID, P2);
    const started = afterVegaStarter(opened, vega);
    const declared = expectOk(
      declareFaceHit(showFace(showFace(started, vega, JAB), magnus, LARIAT), P1, magnus),
    );
    const restarted = parry(declared);
    const before = damageOf(restarted, defender);
    const hit = useFace(showFace(restarted, vega, JAB), P1, vega);
    expect(hit.offensiveState).toBe("combo");
    expect(damageOf(hit, defender)).toBe(before + 1);
  });

  it("refuses the spent starter, an extender, and a finisher while the new sequence is open", () => {
    const opened = skirmishActions();
    const vega = fighterOf(opened, VEGA_ID, P1);
    const magnus = fighterOf(opened, MAGNUS_ID, P1);
    const started = afterVegaStarter(opened, vega);
    const declared = expectOk(
      declareFaceHit(showFace(showFace(started, vega, JAB), magnus, LARIAT), P1, magnus),
    );
    const restarted = parry(declared);
    expect(restarted.offensiveState).toBe("open");
    const spent = declareFaceHit(showFace(restarted, vega, QUICK), P1, vega);
    const extender = declareFaceHit(showFace(restarted, vega, FLASH), P1, vega);
    const finisher = declareFaceHit(showFace(restarted, vega, BLITZ), P1, vega);
    expect(spent.ok).toBe(false);
    expect(extender.ok).toBe(false);
    expect(finisher.ok).toBe(false);
    if (!spent.ok) expect(spent.error).toBe("ALREADY_USED");
    if (!extender.ok) expect(extender.error).toBe("INVALID_TARGET");
    if (!finisher.ok) expect(finisher.error).toBe("INVALID_TARGET");
  });

  it("hands the turn over when no unused starter remains", () => {
    const opened = skirmishActions();
    const vega = fighterOf(opened, VEGA_ID, P1);
    const magnus = fighterOf(opened, MAGNUS_ID, P1);
    const ryu = fighterOf(opened, RYU_ID, P1);
    const started = afterVegaStarter(opened, vega);
    const declared = expectOk(
      declareFaceHit(showFace(showFace(showFace(started, vega, DASH), magnus, HEAVY), ryu, CRESCENT), P1, vega),
    );
    const handed = parry(declared);
    expect(handed.activePlayerId).toBe(P2);
    expect(handed.phase).toBe("actions");
  });

  it("hands the turn over on her own finisher", () => {
    const opened = skirmishActions();
    const vega = fighterOf(opened, VEGA_ID, P1);
    const started = afterVegaStarter(opened, vega);
    const finished = useFace(showFace(started, vega, BLITZ), P1, vega);
    expect(finished.activePlayerId).toBe(P2);
    expect(finished.phase).toBe("actions");
  });

  it("hands the turn over on END_SEQUENCE", () => {
    const opened = skirmishActions();
    const vega = fighterOf(opened, VEGA_ID, P1);
    const started = afterVegaStarter(opened, vega);
    const ended = expectOk(advance(started, { type: "END_SEQUENCE", playerId: P1 }));
    expect(ended.activePlayerId).toBe(P2);
    expect(ended.phase).toBe("actions");
  });

  it("hands the turn over when the Active Fighter is not Vega", () => {
    const opened = skirmishActions();
    const vega = fighterOf(opened, VEGA_ID, P1);
    const magnus = fighterOf(opened, MAGNUS_ID, P1);
    const started = useFace(showFace(withActive(opened, P1, magnus), magnus, GRAB), P1, magnus);
    const declared = expectOk(
      declareFaceHit(showFace(showFace(started, vega, JAB), magnus, LARIAT), P1, magnus),
    );
    const handed = parry(declared);
    expect(handed.activePlayerId).toBe(P2);
    expect(handed.phase).toBe("actions");
  });
});

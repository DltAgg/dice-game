import { describe, expect, it } from "vitest";
import { getCard } from "../content/cards.js";
import { TAG_FIGHTER_RULES } from "../model/config.js";
import {
  asCardId,
  asCreatureDefinitionId,
  asFaceCardId,
  type CreatureDefinitionId,
  type CreatureId,
} from "../model/ids.js";
import type { GameState } from "../model/state.js";
import { createMatch } from "../setup/createMatch.js";
import { expectOk, handCardIdAt, P1, P2, resolveOpenChain, withHand } from "../testing/scenario.js";
import { showFaceCard, techniqueAction } from "../testing/cardHits.js";
import { advance } from "./reduce.js";

const LOW_BLOW = asCardId("card-low-blow");
const MAGNUS_POWER_GRAB = asFaceCardId("face-power-grab");
const VEGA_FLASH_KICK = asFaceCardId("face-flash-kick");
const VEGA_ID = asCreatureDefinitionId("creature-vega");
const MAGNUS_ID = asCreatureDefinitionId("creature-magnus");
const RYU_ID = asCreatureDefinitionId("creature-ryu");

function skirmishActions(): GameState {
  const squad = [VEGA_ID, MAGNUS_ID, RYU_ID] as const;
  const seat = { squad, deck: [] as const };
  return createMatch({
    matchId: "match-low-blow",
    seed: 1,
    config: { ...TAG_FIGHTER_RULES, deckMinCards: 0, deckOutEnabled: false },
    players: [
      { id: P1, ...seat },
      { id: P2, ...seat },
    ],
  });
}

function fighterOf(state: GameState, definitionId: CreatureDefinitionId): CreatureId {
  const id = state.players[P1]?.creatureIds.find(
    (creatureId) => state.creatures[creatureId]?.definitionId === definitionId,
  );
  if (id === undefined) throw new Error(String(definitionId));
  return id;
}

function withActive(state: GameState, creatureId: CreatureId): GameState {
  const player = state.players[P1];
  if (player === undefined) throw new Error("player");
  return {
    ...state,
    players: { ...state.players, [P1]: { ...player, activeCreatureId: creatureId } },
  };
}

function damageOf(state: GameState): number {
  const active = state.players[P2]?.activeCreatureId;
  if (active === undefined) throw new Error("active");
  return state.creatures[active]?.damage ?? 0;
}

describe("Low Blow", () => {
  it("rewrites a hand card to Power Grab and strikes 4, plus the light kick's +1", () => {
    const definition = getCard(LOW_BLOW);
    expect(definition?.name).toBe("Low Blow");
    expect(definition?.grab).toBe(true);
    expect(definition?.combatRole).toBe("attack");
    expect(definition?.rulesText).toBe(
      "Stays on Fighter.\n[Replace] a card in your hand to Power Grab. [Moveset Low Blow].\nLow Blow · Medium Punch · Starter\nRed Heavy + Light: [Strike 4].",
    );
    expect(definition?.addedTechnique).toMatchObject({
      sequenceRole: "starter",
      hitStrength: "medium",
      hitType: "punch",
      primary: { hitStrength: "heavy" },
      secondary: { hitStrength: "light" },
      effects: [{ type: "damage", amount: 4, target: { kind: "declared-target" } }],
    });

    const opened = skirmishActions();
    const magnus = fighterOf(opened, MAGNUS_ID);
    const vega = fighterOf(opened, VEGA_ID);
    const stocked = showFaceCard(
      showFaceCard(showFaceCard(opened, vega, VEGA_FLASH_KICK), magnus, asFaceCardId("face-heavy")),
      magnus,
      asFaceCardId("face-jab"),
    );
    const rewriteId = stocked.players[P1]!.hand.at(-1)!;
    const handed = withHand(stocked, P1, [LOW_BLOW]);
    const withStock = {
      ...handed,
      cards: { ...handed.cards, ...stocked.cards },
      players: {
        ...handed.players,
        [P1]: {
          ...handed.players[P1]!,
          hand: [...handed.players[P1]!.hand, ...stocked.players[P1]!.hand],
        },
      },
    };
    const played = resolveOpenChain(
      expectOk(
        advance(withStock, {
          type: "PLAY_CARD",
          playerId: P1,
          cardInstanceId: handCardIdAt(withStock, P1, 0),
          declaredTargetCreatureId: magnus,
          rewriteCardInstanceId: rewriteId,
        }),
      ),
    );
    expect(played.cards[rewriteId]?.combatFaceCardId).toBe(MAGNUS_POWER_GRAB);
    expect(played.creatures[magnus]?.addedTechniques?.map((technique) => technique.id)).toContain(
      "technique-magnus-low-blow",
    );

    const ready = withActive(played, magnus);
    const before = damageOf(ready);
    const declared = expectOk(
      advance(ready, techniqueAction(ready, P1, magnus, "technique-magnus-low-blow")),
    );
    const hit = resolveOpenChain(declared);
    expect(damageOf(hit)).toBe(before + 6);
    expect(hit.offensiveState).toBe("combo");
  });

  it("refuses the moveset on a Fighter other than Magnus", () => {
    const opened = skirmishActions();
    const vega = fighterOf(opened, VEGA_ID);
    const stocked = showFaceCard(opened, vega, asFaceCardId("face-jab"));
    const rewriteId = stocked.players[P1]!.hand.at(-1)!;
    const handed = withHand(stocked, P1, [LOW_BLOW]);
    const ready = {
      ...handed,
      cards: { ...handed.cards, ...stocked.cards },
      players: {
        ...handed.players,
        [P1]: { ...handed.players[P1]!, hand: [...handed.players[P1]!.hand, rewriteId] },
      },
    };
    const refused = advance(ready, {
      type: "PLAY_CARD",
      playerId: P1,
      cardInstanceId: handCardIdAt(ready, P1, 0),
      declaredTargetCreatureId: vega,
      rewriteCardInstanceId: rewriteId,
    });
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.error).toBe("INVALID_TARGET");
  });
});

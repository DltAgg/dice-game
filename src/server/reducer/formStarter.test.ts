import { describe, expect, it } from "vitest";
import { RYU_FORM } from "../content/cards.js";
import { getCreatureDefinition } from "../content/creatures.js";
import { TAG_FIGHTER_RULES } from "../model/config.js";
import {
  asCreatureDefinitionId,
  asFaceCardId,
  type CreatureDefinitionId,
  type CreatureId,
} from "../model/ids.js";
import type { GameState } from "../model/state.js";
import { matchingTechniques } from "../rules/faceActions.js";
import { createMatch } from "../setup/createMatch.js";
import { expectOk, handCardIdAt, P1, P2, resolveOpenChain, withHand } from "../testing/scenario.js";
import { declareFaceHit, showFaceCard, techniqueAction } from "../testing/cardHits.js";
import { advance } from "./reduce.js";

const FORM_ID = asFaceCardId("face-form");
const JAB = asFaceCardId("face-jab");
const VEGA_FLASH_KICK = asFaceCardId("face-flash-kick");
const VEGA_ID = asCreatureDefinitionId("creature-vega");
const MAGNUS_ID = asCreatureDefinitionId("creature-magnus");
const RYU_ID = asCreatureDefinitionId("creature-ryu");

function skirmishActions(): GameState {
  const squad = [VEGA_ID, MAGNUS_ID, RYU_ID] as const;
  const seat = { squad, deck: [] as const };
  const match = createMatch({
    matchId: "match-form-starter",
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

function keepCards(base: GameState, extra: GameState): GameState {
  return {
    ...base,
    cards: { ...base.cards, ...extra.cards },
    players: {
      ...base.players,
      [P1]: {
        ...base.players[P1]!,
        hand: [...base.players[P1]!.hand, ...extra.players[P1]!.hand],
      },
    },
  };
}

function playForm(state: GameState, ryuId: CreatureId): GameState {
  const stocked = showFaceCard(state, ryuId, JAB);
  const cardId = stocked.players[P1]!.hand.at(-1)!;
  const handed = keepCards(withHand(stocked, P1, [RYU_FORM]), stocked);
  const played = expectOk(
    advance(handed, {
      type: "PLAY_CARD",
      playerId: P1,
      cardInstanceId: handCardIdAt(handed, P1, 0),
      declaredTargetCreatureId: ryuId,
      rewriteCardInstanceId: cardId,
    }),
  );
  return resolveOpenChain(played);
}

function damageOf(state: GameState): number {
  const active = state.players[P2]?.activeCreatureId;
  if (active === undefined) throw new Error("active");
  return state.creatures[active]?.damage ?? 0;
}

describe("Ryu Form card starter", () => {
  it("prints the restart flag and writes Form onto a hand card", () => {
    expect(getCreatureDefinition(RYU_ID)?.name).toBe("Ryu");
    const opened = skirmishActions();
    const ryu = fighterOf(opened, RYU_ID);
    const formed = playForm(withActive(opened, ryu), ryu);
    const rewritten = Object.values(formed.cards).find((card) => card.combatFaceCardId === FORM_ID);
    expect(rewritten).toBeDefined();
    expect(formed.offensiveState).toBe("open");
  });

  it("strikes with Form when that card is used as a hit", () => {
    const opened = skirmishActions();
    const ryu = fighterOf(opened, RYU_ID);
    const formed = playForm(withActive(opened, ryu), ryu);
    const formCard = Object.values(formed.cards).find((card) => card.combatFaceCardId === FORM_ID);
    if (formCard === undefined) throw new Error("form card");
    const ready = {
      ...formed,
      cards: {
        ...formed.cards,
        [formCard.id]: { ...formCard, zone: "hand" as const, attachedToCreatureId: ryu },
      },
      players: {
        ...formed.players,
        [P1]: { ...formed.players[P1]!, hand: [formCard.id] },
      },
    };

    const before = damageOf(ready);
    const declared = expectOk(declareFaceHit(ready, P1, ryu));
    expect(
      declared.chainStack.some(
        (link) => link.kind === "combat-action" && link.sequenceRole === "starter",
      ),
    ).toBe(true);
    const hit = resolveOpenChain(declared);
    expect(damageOf(hit)).toBe(before + 1);
    expect(hit.offensiveState).toBe("combo");
  });

  it("refuses the Form starter once the sequence is in combo", () => {
    const opened = skirmishActions();
    const ryu = fighterOf(opened, RYU_ID);
    const jabbing = showFaceCard(withActive(opened, ryu), ryu, JAB);
    const jab = resolveOpenChain(expectOk(declareFaceHit(jabbing, P1, ryu)));
    expect(jab.offensiveState).toBe("combo");

    const formed = playForm(jab, ryu);
    const formCard = Object.values(formed.cards).find((card) => card.combatFaceCardId === FORM_ID);
    if (formCard === undefined) throw new Error("form card");
    const ready = {
      ...formed,
      cards: {
        ...formed.cards,
        [formCard.id]: { ...formCard, zone: "hand" as const, attachedToCreatureId: ryu },
      },
      players: {
        ...formed.players,
        [P1]: { ...formed.players[P1]!, hand: [formCard.id] },
      },
    };
    const refused = declareFaceHit(ready, P1, ryu);
    expect(refused.ok).toBe(false);
  });

  it("resolves Beast Form as a starter the same turn Form rewrites a hand card", () => {
    const opened = skirmishActions();
    const ryu = fighterOf(opened, RYU_ID);
    const vega = fighterOf(opened, VEGA_ID);
    const ready = showFaceCard(withActive(opened, ryu), vega, VEGA_FLASH_KICK);
    const formed = playForm(ready, ryu);
    const formCard = Object.values(formed.cards).find((card) => card.combatFaceCardId === FORM_ID);
    if (formCard === undefined) throw new Error("form card");
    const armed = {
      ...formed,
      cards: {
        ...formed.cards,
        [formCard.id]: { ...formCard, zone: "hand" as const, attachedToCreatureId: ryu },
      },
      players: {
        ...formed.players,
        [P1]: {
          ...formed.players[P1]!,
          hand: [
            formCard.id,
            ...formed.players[P1]!.hand.filter((id) => formed.cards[id]?.combatFaceCardId === VEGA_FLASH_KICK),
          ],
        },
      },
    };

    expect(matchingTechniques(armed, P1, ryu).map((match) => match.techniqueId)).toContain(
      "technique-ryu-beast-form",
    );

    const declared = expectOk(
      advance(armed, techniqueAction(armed, P1, ryu, "technique-ryu-beast-form")),
    );
    expect(
      declared.chainStack.some(
        (link) =>
          link.kind === "combat-action" &&
          link.sequenceRole === "starter" &&
          link.sequenceActionId === "technique:technique-ryu-beast-form",
      ),
    ).toBe(true);
  });
});

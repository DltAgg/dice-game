import { describe, expect, it } from "vitest";
import { TAG_FIGHTER_RULES } from "../model/config.js";
import { asCardId, asCreatureDefinitionId } from "../model/ids.js";
import { TAG_SKIRMISH_LOADOUT } from "../content/loadouts/index.js";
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

const ANCHOR = asCardId("card-anchor");
const OPEN_PALM = asCardId("card-open-palm");
const VEGA_DRILL = asCardId("card-vega-drill");

function tagMatch() {
  return createMatch({
    matchId: "card-hits",
    seed: 3,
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
}

describe("card hits without dice", () => {
  it("starts in actions with no dice", () => {
    const state = tagMatch();
    expect(state.phase).toBe("actions");
    expect(state.players[P1]?.dieIds).toEqual([]);
    expect(advance(state, { type: "ROLL_DICE", playerId: P1 }).ok).toBe(false);
    expect(
      advance(state, {
        type: "USE_FACE",
        playerId: P1,
        creatureId: state.players[P1]!.activeCreatureId,
      }).ok,
    ).toBe(false);
  });

  it("plays Anchor as a light punch starter for Strike 1", () => {
    const ready = withHand(tagMatch(), P1, [ANCHOR]);
    const source = ready.players[P1]!.activeCreatureId;
    const target = ready.players[P2]!.activeCreatureId;
    const before = ready.creatures[target]!.damage;
    const declared = expectOk(
      advance(ready, {
        type: "USE_CARD_HIT",
        playerId: P1,
        cardInstanceId: handCardIdAt(ready, P1, 0),
        sourceCreatureId: source,
      }),
    );
    const hit = resolveOpenChain(declared);
    expect(hit.creatures[target]?.damage).toBe(before + 1);
    expect(hit.offensiveState).toBe("combo");
    expect(hit.players[P1]?.hand).toEqual([]);
  });

  it("plays a card for effect without using its hit", () => {
    const ready = withHand(tagMatch(), P1, [ANCHOR]);
    const played = expectOk(
      advance(ready, {
        type: "PLAY_CARD",
        playerId: P1,
        cardInstanceId: handCardIdAt(ready, P1, 0),
      }),
    );
    expect(played.chainStack.some((link) => link.kind === "combat-action")).toBe(false);
    expect(played.offensiveState).toBe("open");
  });

  it("uses Vega Drill and Anchor as a Dash Technique", () => {
    let state = tagMatch();
    const vega = state.players[P1]!.creatureIds.find(
      (id) => state.creatures[id]?.definitionId === asCreatureDefinitionId("creature-vega"),
    )!;
    state = {
      ...state,
      players: {
        ...state.players,
        [P1]: { ...state.players[P1]!, activeCreatureId: vega },
      },
    };
    const ready = withHand(state, P1, [VEGA_DRILL, ANCHOR]);
    const drill = handCardIdAt(ready, P1, 0);
    const anchor = handCardIdAt(ready, P1, 1);
    const declared = expectOk(
      advance(ready, {
        type: "USE_TECHNIQUE",
        playerId: P1,
        creatureId: vega,
        techniqueId: "technique-vega-step-jab",
        primaryCardInstanceId: drill,
        secondaryCardInstanceId: anchor,
      }),
    );
    expect(declared.chainStack.at(-1)?.sequenceRole).toBe("starter");
  });

  it("rewrites a hand card with Open Palm without rolling a die", () => {
    const opened = tagMatch();
    const withMeter = {
      ...opened,
      players: {
        ...opened.players,
        [P1]: { ...opened.players[P1]!, meter: 2 },
      },
    };
    const ready = withHand(withMeter, P1, [OPEN_PALM, ANCHOR]);
    const palm = handCardIdAt(ready, P1, 0);
    const anchor = handCardIdAt(ready, P1, 1);
    const declared = expectOk(
      advance(ready, {
        type: "PLAY_CARD",
        playerId: P1,
        cardInstanceId: palm,
        rewriteCardInstanceId: anchor,
        declaredFaceCardId: "face-focus" as never,
      }),
    );
    const resolved = resolveOpenChain(declared);
    expect(resolved.cards[anchor]?.combatFaceCardId).toBe("face-focus");
  });
});

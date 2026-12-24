import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  asCardId,
  asPlayerId,
  createMatch,
  TAG_FIGHTER_RULES,
  TAG_SKIRMISH_LOADOUT,
  type CardId,
  type GameState,
} from "@server";
import { HandStrip } from "./HandStrip";

const P1 = asPlayerId("p1");
const P2 = asPlayerId("p2");
const LOW_BLOW = asCardId("card-low-blow");
const COUNTER = asCardId("card-counter");
const CRUSHING_THROW = asCardId("card-crushing-throw");

function startedMatch(): GameState {
  return createMatch({
    matchId: "hand-name-row",
    seed: 1,
    config: TAG_FIGHTER_RULES,
    players: [
      { id: P1, squad: TAG_SKIRMISH_LOADOUT.squad, deck: TAG_SKIRMISH_LOADOUT.deck },
      { id: P2, squad: TAG_SKIRMISH_LOADOUT.squad, deck: TAG_SKIRMISH_LOADOUT.deck },
    ],
  });
}

function withCardsInHand(state: GameState, cardIds: readonly CardId[]): GameState {
  const player = state.players[P1]!;
  const moving = cardIds.flatMap((cardId) => {
    const inHand = player.hand.find((id) => state.cards[id]?.cardId === cardId);
    if (inHand !== undefined) return [];
    const fromDeck = player.deck.find((id) => state.cards[id]?.cardId === cardId);
    if (fromDeck === undefined) throw new Error(`${String(cardId)} missing from the Tag Skirmish deck`);
    return [fromDeck];
  });
  if (moving.length === 0) return state;
  return {
    ...state,
    players: {
      ...state.players,
      [P1]: {
        ...player,
        hand: [...player.hand, ...moving],
        deck: player.deck.filter((id) => !moving.includes(id)),
      },
    },
    cards: {
      ...state.cards,
      ...Object.fromEntries(moving.map((id) => [id, { ...state.cards[id]!, zone: "hand" }])),
    },
  };
}

function renderHand(state: GameState): string {
  return renderToStaticMarkup(
    createElement(HandStrip, {
      state,
      playerId: P1,
      phase: "actions",
      canAct: true,
      reactionWindow: false,
      selected: null,
      onPlay: () => undefined,
      onCancel: () => undefined,
    }),
  );
}

function nameRowFor(html: string, name: string): string {
  const nameAt = html.indexOf(`>${name}<`);
  expect(nameAt).toBeGreaterThan(-1);
  const rowEnd = html.indexOf("</p>", nameAt);
  expect(rowEnd).toBeGreaterThan(nameAt);
  return html.slice(nameAt, rowEnd);
}

describe("HandStrip name row", () => {
  it("puts Attack on the Low Blow name row and keeps Grab on the combat line", () => {
    const html = renderHand(withCardsInHand(startedMatch(), [LOW_BLOW]));
    const nameRow = nameRowFor(html, "Low Blow");
    const grabLine = "Red • Medium Punch • Starter • Grab • Clash 1";
    expect(nameRow).toContain('data-combat-role="attack"');
    expect(nameRow).toContain(">Attack<");
    expect(html).toContain(grabLine);
    expect(html).not.toContain("Grab • Attack");
  });

  it("puts Throw on a dealt Throw card and leaves Counter without a role label", () => {
    const html = renderHand(withCardsInHand(startedMatch(), [CRUSHING_THROW, COUNTER]));
    const throwRow = nameRowFor(html, "Crushing Throw");
    expect(throwRow).toContain('data-combat-role="throw"');
    expect(throwRow).toContain(">Throw<");
    expect(html).toContain("Red • Heavy Punch • Finisher • Clash 2");
    const counterRow = nameRowFor(html, "Counter");
    expect(counterRow).not.toContain("data-combat-role");
    expect(counterRow).not.toContain("Attack");
    expect(counterRow).not.toContain("Throw");
  });
});

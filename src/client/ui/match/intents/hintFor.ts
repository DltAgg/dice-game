import {
  getCard,
  hasLegalReactionOffer,
  uniqueBounceHosts,
  uniqueSilenceHosts,
  type BounceHost,
  type CardInstanceId,
  type CardType,
  type CreatureChoiceFilter,
  type GameState,
  type SilenceHost,
} from "@server";
import {
  type Intent,
} from "./types";
import { chooseCreaturePrompt } from "./chooseCreaturePrompt";

export function playDefHasOverload(state: GameState, cardInstanceId: CardInstanceId): boolean {
  const instance = state.cards[cardInstanceId];
  if (instance === undefined) return false;
  return getCard(instance.cardId)?.overload !== undefined;
}

export function chooseCreatureFilterHint(filter: CreatureChoiceFilter): string {
  switch (filter) {
    case "ally":
      return "Choose one of your creatures (overload / effect target).";
    case "enemy":
      return "Choose an enemy creature (overload / effect target).";
    case "self":
      return "Confirm the source creature, or pick it on the board.";
    case "ally-other":
      return "Choose a different allied creature.";
    case "allied-frontline":
      return "Choose an allied frontline creature.";
    case "allied-frontline-other":
      return "Choose a different allied frontline creature (reposition / swap).";
    case "ally-with-toxin":
      return "Choose an allied creature with toxin.";
    case "enemy-with-toxin":
      return "Choose an enemy creature with toxin.";
    case "ally-damage-over-half":
      return "Choose an allied creature with more than half damage.";
    case "ally-with-tokens":
      return "Choose an allied creature with Shield or Toxin.";
    case "adjacent-ally":
      return "Choose an adjacent allied creature.";
  }
}

export function formatCardTypeList(types: readonly CardType[]): string {
  const labels = types.map((type) => type.charAt(0).toUpperCase() + type.slice(1));
  if (labels.length === 0) return "card";
  if (labels.length === 1) return labels[0] ?? "card";
  if (labels.length === 2) return `${labels[0] ?? ""} or ${labels[1] ?? ""}`;
  return `${labels.slice(0, -1).join(", ")}, or ${labels[labels.length - 1] ?? ""}`;
}

const SILENCE_HOST_LABEL: Readonly<Record<SilenceHost, string>> = {
  creature: "creature",
  ritual: "ritual",
  face: "face",
};

export function chooseSilenceHostHint(hosts: readonly SilenceHost[]): string {
  const labels = uniqueSilenceHosts(hosts)
    .filter((host) => host !== "face")
    .map((host) => SILENCE_HOST_LABEL[host]);
  if (labels.length === 0) {
    return "Choose an opposing creature or ritual to Silence.";
  }
  if (labels.length === 1) return `Choose an opposing ${labels[0] ?? "host"} to Silence.`;
  if (labels.length === 2) {
    return `Choose an opposing ${labels[0] ?? ""} or ${labels[1] ?? ""} to Silence.`;
  }
  return `Choose an opposing ${labels.slice(0, -1).join(", ")}, or ${labels[labels.length - 1] ?? ""} to Silence.`;
}

const BOUNCE_HOST_LABEL: Readonly<Record<BounceHost, string>> = {
  ritual: "ritual",
  equipment: "equipment",
  overload: "overload",
};

export function chooseBounceCardHint(hosts: readonly BounceHost[]): string {
  const labels = uniqueBounceHosts(hosts).map((host) => BOUNCE_HOST_LABEL[host]);
  if (labels.length === 0) {
    return "Choose an opposing ritual, equipment, or overload to Bounce.";
  }
  if (labels.length === 1) return `Choose an opposing ${labels[0] ?? "card"} to Bounce.`;
  if (labels.length === 2) {
    return `Choose an opposing ${labels[0] ?? ""} or ${labels[1] ?? ""} to Bounce.`;
  }
  return `Choose an opposing ${labels.slice(0, -1).join(", ")}, or ${labels[labels.length - 1] ?? ""} to Bounce.`;
}

export function maxPlayCostPhrase(maxPlayCost: number): string {
  return maxPlayCost === 1
    ? "cost 1 pile token or less"
    : `cost ${String(maxPlayCost)} pile tokens or less`;
}

export function hintFor(intent: Intent, state: GameState, isPendingChooser: boolean): string {
  if (state.pendingDecision?.type === "search-deck") {
    const types = formatCardTypeList(state.pendingDecision.filter);
    return isPendingChooser
      ? `Choose ${types} cards from the deck search, then confirm.`
      : "Waiting for the opponent to search their deck.";
  }
  if (state.pendingDecision?.type === "search-graveyard") {
    const cost =
      state.pendingDecision.maxPlayCost !== undefined
        ? ` that ${maxPlayCostPhrase(state.pendingDecision.maxPlayCost)}`
        : "";
    return isPendingChooser
      ? `Choose up to ${String(state.pendingDecision.amount)} card(s)${cost} from your graveyard to return to hand.`
      : "Waiting for the opponent to choose from their graveyard.";
  }
  if (state.pendingDecision?.type === "discard-cards") {
    if (!isPendingChooser) return "Waiting for the opponent to discard.";
    const n = String(state.pendingDecision.amount);
    return state.pendingDecision.optional === true
      ? `You may discard up to ${n} card(s) from your hand, or Decline.`
      : `Choose ${n} card(s) from your hand to discard.`;
  }
  if (state.pendingDecision?.type === "choose-creature") {
    if (!isPendingChooser) return "Waiting for the opponent to choose a creature.";
    const prompt = chooseCreaturePrompt(state, state.pendingDecision.filter);
    return state.pendingDecision.optional === true
      ? `${prompt.detail} Or Decline.`
      : prompt.detail;
  }
  if (state.pendingDecision?.type === "choose-ritual") {
    if (!isPendingChooser) return "Waiting for the opponent to choose a ritual.";
    return "Choose an opposing ritual on the field to destroy.";
  }
  if (state.pendingDecision?.type === "choose-equipment") {
    const fieldWide = state.pendingDecision.filter === "opponent";
    return isPendingChooser
      ? fieldWide
        ? "Choose an opposing equipment on the field to destroy."
        : "Choose 1 Equipment on that creature to destroy."
      : "Waiting for the opponent to choose equipment to destroy.";
  }
  if (state.pendingDecision?.type === "choose-overload") {
    if (!isPendingChooser) return "Waiting for the opponent to choose an overload.";
    return "Choose an opposing overload on the field to destroy.";
  }
  if (state.pendingDecision?.type === "choose-attribute-tokens") {
    return isPendingChooser
      ? `Choose ${String(state.pendingDecision.amount)} leftover pip(s) to discard.`
      : "Waiting for the opponent to discard leftover pips.";
  }
  if (state.pendingDecision?.type === "forge-faces") {
    return "That choice is not part of this match.";
  }
  if (state.pendingDecision?.type === "replace-synthetic-face") {
    return "That choice is not part of this match.";
  }
  if (state.pendingDecision?.type === "choose-effect-mode") {
    if (!isPendingChooser) return "Waiting for the opponent to choose a mode.";
    return `Choose one: ${state.pendingDecision.modeLabels.join(" or ")}.`;
  }
  if (state.pendingDecision?.type === "choose-die") {
    return "That choice is not part of this match.";
  }
  if (state.pendingDecision?.type === "convert-symbols") {
    return isPendingChooser
      ? `Convert up to ${String(state.pendingDecision.amount)} eligible symbol(s) into Natural attributes (or confirm with fewer / none).`
      : "Waiting for the opponent to convert symbols.";
  }
  if (state.pendingDecision?.type === "copy-pool-symbol") {
    return isPendingChooser
      ? "Choose another available pool symbol type to copy."
      : "Waiting for the opponent to copy a pool symbol.";
  }
  if (state.pendingDecision?.type === "replay-graveyard-tactic") {
    return isPendingChooser
      ? "Choose an Instant or Ritual from your graveyard to replay (no pile cost or Requires gate)."
      : "Waiting for the opponent to replay a graveyard tactic.";
  }
  if (state.pendingDecision?.type === "look-top-deck") {
    return isPendingChooser
      ? "Look at the top cards: pick one to keep in hand (the other goes to the bottom)."
      : "Waiting for the opponent to look at their deck.";
  }
  if (state.pendingDecision?.type === "peek-deck") {
    return isPendingChooser
      ? "Peek at the top card: Keep it on top, or put it on the bottom."
      : "Waiting for the opponent to peek at their deck.";
  }
  if (state.pendingDecision?.type === "dark-pact") {
    return isPendingChooser
      ? "Choose exactly two Rituals from your deck with different attributes."
      : "Waiting for the opponent to resolve Dark Pact.";
  }
  if (state.pendingDecision?.type === "mind-control") {
    return "That choice is not part of this match.";
  }
  if (state.pendingDecision?.type === "split-damage") {
    return isPendingChooser
      ? `Assign ${String(state.pendingDecision.amount)} damage across up to ${String(state.pendingDecision.maxTargets)} creature(s).`
      : "Waiting for the opponent to assign split damage.";
  }
  if (state.pendingDecision?.type === "optional-reroll") {
    return "That choice is not part of this match.";
  }
  if (state.pendingDecision?.type === "choose-die-slot") {
    return "That choice is not part of this match.";
  }
  if (state.pendingDecision?.type === "choose-silence-host") {
    if (!isPendingChooser) return "Waiting for the opponent to choose a host to Silence.";
    return chooseSilenceHostHint(state.pendingDecision.hosts);
  }
  if (state.pendingDecision?.type === "choose-bounce-card") {
    if (!isPendingChooser) return "Waiting for the opponent to choose a card to Bounce.";
    return chooseBounceCardHint(state.pendingDecision.hosts);
  }
  if (state.pendingDecision?.type === "choose-pool-symbol") {
    return isPendingChooser
      ? "Choose a synthetic symbol from your pool (Catalyst wildcard)."
      : "Waiting for the opponent to choose a pool symbol.";
  }
  if (state.pendingDecision?.type === "optional-overcharge") {
    return "That choice is not part of this match.";
  }
  if (state.pendingDecision?.type === "optional-bonus-attack") {
    return isPendingChooser
      ? "Instinct: Decline, or declare this creature's basic attack (pick a legal target)."
      : "Waiting for the opponent to decide on a bonus basic attack.";
  }
  if (state.pendingDecision?.type === "replace-ko-active") {
    return isPendingChooser
      ? "Choose a living Reserve to replace the KOed Active Fighter."
      : "Waiting for a living Reserve to replace the KOed Active Fighter.";
  }
  if (state.pendingDecision?.type === "tag-out-active") {
    return isPendingChooser
      ? "Tag out the Active Fighter. Choose a living Reserve to become Active."
      : "Waiting for a living Reserve to replace the tagged-out Active Fighter.";
  }
  if (state.pendingDecision?.type === "reaction-priority") {
    const who = state.pendingDecision.priorityPlayerId;
    if (!hasLegalReactionOffer(state, who)) {
      return "No legal response — passing priority…";
    }
    return isPendingChooser
      ? `Your reaction priority (${who}): Pass, or play a Reaction / activate a ready ritual-reaction.`
      : `${who} holds reaction priority. Waiting.`;
  }
  if (state.status === "finished") {
    return "Match over. Start a new match to play again.";
  }

  switch (intent.kind) {
    case "absorb": {
      const pip = state.symbols[intent.symbolId];
      const name = pip?.symbol ?? "Shield";
      return `Absorb ${name}: click a living owned creature to grant Shield. Illegal targets stay dim.`;
    }
    case "attack":
      return intent.attackId === undefined
        ? "Choose an attack on the selected creature."
        : "Click an enemy creature to attack.";
    case "play":
      if (playDefHasOverload(state, intent.cardInstanceId)) {
        return "That play is not part of this match.";
      }
      return "Click a legal creature (equipment / targeted effect).";
    case "forge":
    case "overcharge":
      return "That play is not part of this match.";
    default:
      break;
  }

  switch (state.phase) {
    case "actions":
      return "Use a hand card as a hit, declare a Technique with two hand cards, play a card for its effect, Tag, or Assist. End turn from the phase bar when finished.";
  }
}

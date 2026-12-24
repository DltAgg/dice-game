import type { CardDefinition } from "../model/cards.js";
import { asCardId, type CardId } from "../model/ids.js";
import cardOrder from "./cards/_order.json";
import { catalogueFromModules } from "./catalogueLoader.js";
import { lookupOverlayCard } from "./runtimeOverlay.js";

/**
 * Live catalogue is the first-playtest tag team (spec `030`): Vega, Magnus,
 * and Ryu, plus Response and Modify cards. The play cost a player sees is
 * Meter (`meterPlayCost`). Header `playCost` remains unused pile data.
 */

export const BRACE: CardId = asCardId("card-brace");
export const GUARD: CardId = asCardId("card-guard");
export const COVER: CardId = asCardId("card-cover");
export const PARRY: CardId = asCardId("card-parry");
export const OPEN_PALM: CardId = asCardId("card-open-palm");
export const REFORGE_GRIP: CardId = asCardId("card-reforge-grip");
export const VEGA_DRILL: CardId = asCardId("card-vega-drill");
export const RYU_FORM: CardId = asCardId("card-ryu-form");
export const LOW_BLOW: CardId = asCardId("card-low-blow");
export const SHIFT: CardId = asCardId("card-shift");
export const CALL_OUT: CardId = asCardId("card-call-out");
export const ANCHOR: CardId = asCardId("card-anchor");
export const CRUSHING_THROW: CardId = asCardId("card-crushing-throw");
export const AIR_LAUNCHER: CardId = asCardId("card-air-launcher");
export const SHOULDER_TOSS: CardId = asCardId("card-shoulder-toss");
export const LEG_CATCH: CardId = asCardId("card-leg-catch");
export const CLOSE_TOSS: CardId = asCardId("card-close-toss");

const cardModules = import.meta.glob("./cards/card-*.json", { eager: true, import: "default" });
const loadedCards = catalogueFromModules<CardDefinition>(cardModules, cardOrder);

export const CARDS: Readonly<Record<string, CardDefinition>> = loadedCards.byId;
export const getCard = (id: CardId): CardDefinition | undefined =>
  lookupOverlayCard(id) ?? CARDS[id];
export const ALL_CARDS: readonly CardDefinition[] = loadedCards.list;

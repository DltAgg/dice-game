/**
 * Fighter and card color. A Technique's first input must print a color the
 * Technique asks for, or a color the Active Fighter prints when the Technique
 * asks for no color. A hit ignores color. Empty card colors means colorless.
 */
export const CARD_COLORS = ["yellow", "blue", "red"] as const;

export type CardColor = (typeof CARD_COLORS)[number];

export function cardPrintsColor(
  colors: readonly CardColor[] | undefined,
  color: CardColor,
): boolean {
  return colors?.includes(color) === true;
}

/** True when the card prints at least one of the required colors. */
export function cardPrintsAnyColor(
  colors: readonly CardColor[] | undefined,
  required: readonly CardColor[],
): boolean {
  return required.some((color) => cardPrintsColor(colors, color));
}

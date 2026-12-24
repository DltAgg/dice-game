/**
 * Fighter and card color. A Technique's first input must print the Active
 * Fighter's color. A hit ignores color. Empty card colors means colorless.
 */
export const CARD_COLORS = ["yellow", "blue", "red"] as const;

export type CardColor = (typeof CARD_COLORS)[number];

export function cardPrintsColor(
  colors: readonly CardColor[] | undefined,
  color: CardColor,
): boolean {
  return colors?.includes(color) === true;
}

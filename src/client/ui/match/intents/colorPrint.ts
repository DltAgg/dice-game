import type { CardColor } from "@server";

/** Title-case a printed color. `yellow` becomes `Yellow`. */
export function formatColorName(color: CardColor): string {
  return color.charAt(0).toUpperCase() + color.slice(1);
}

/**
 * Card colors for the hand combat line. Empty or omitted prints `Colorless`.
 * More than one color prints each name, in catalogue order.
 */
export function formatCardColors(colors: readonly CardColor[] | undefined): string {
  if (colors === undefined || colors.length === 0) return "Colorless";
  return colors.map(formatColorName).join(" ");
}

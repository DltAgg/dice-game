import type { CardColor } from "@server";
import { formatColorName } from "../intents/colorPrint";

const TONE: Record<CardColor, string> = {
  yellow: "text-amber-200/90",
  blue: "text-sky-300/90",
  red: "text-rose-300/90",
};

/** Fighter color beside a name already shown on the match board. */
export function FighterColorLabel({ color }: { color: CardColor }) {
  return (
    <span
      className={`shrink-0 text-[0.6rem] font-semibold uppercase tracking-[0.12em] ${TONE[color]}`}
      data-fighter-color={color}
    >
      {formatColorName(color)}
    </span>
  );
}

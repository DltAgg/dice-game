import type { CardColor } from "@server";
import { formatColorName } from "../intents/colorPrint";

const TONE: Record<CardColor, string> = {
  yellow: "text-amber-200/90",
  blue: "text-sky-300/90",
  red: "text-rose-300/90",
};

/** Every printed Fighter color beside a name already shown on the match board. */
export function FighterColorLabel({ colors }: { colors: readonly CardColor[] }) {
  if (colors.length === 0) return null;
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1"
      data-fighter-colors={colors.join(" ")}
    >
      {colors.map((color) => (
        <span
          key={color}
          className={`text-[0.6rem] font-semibold uppercase tracking-[0.12em] ${TONE[color]}`}
          data-fighter-color={color}
        >
          {formatColorName(color)}
        </span>
      ))}
    </span>
  );
}

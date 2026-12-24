import type { CombatRole } from "@server";
import { formatCombatRole } from "./combatRolePrint";

/**
 * Card or Technique name on the left, printed combat role on the right.
 * A missing role leaves the right side empty.
 */
export function CardNameRow({
  name,
  combatRole,
  className = "",
  nameClassName = "",
  roleClassName = "text-[0.65rem] font-semibold uppercase tracking-[0.12em] text-amber-100/80",
}: {
  name: string;
  combatRole?: CombatRole;
  className?: string;
  nameClassName?: string;
  roleClassName?: string;
}) {
  return (
    <p className={`flex items-baseline justify-between gap-2 ${className}`.trim()} data-card-name-row>
      <span className={`min-w-0 truncate ${nameClassName}`.trim()}>{name}</span>
      {combatRole !== undefined ? (
        <span className={`shrink-0 ${roleClassName}`.trim()} data-combat-role={combatRole}>
          {formatCombatRole(combatRole)}
        </span>
      ) : null}
    </p>
  );
}

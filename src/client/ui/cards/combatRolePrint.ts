import type { CombatRole } from "@server";

/** Title-case a printed combat role. `throw` becomes `Throw`. */
export function formatCombatRole(role: CombatRole): string {
  return role.charAt(0).toUpperCase() + role.slice(1);
}

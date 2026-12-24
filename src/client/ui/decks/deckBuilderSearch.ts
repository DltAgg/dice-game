import type { CardDefinition, CardType, CombatRole } from "@server";

/** Main hand-deck kinds from `CardType`. */
export const CARD_TYPE_FILTERS = ["modify", "response"] as const satisfies readonly CardType[];

/** Printed clash roles used as catalogue filters. */
export const COMBAT_ROLE_FILTERS = [
  "attack",
  "defense",
  "throw",
] as const satisfies readonly CombatRole[];

export type CatalogueFilter = "all" | CardType | CombatRole;

export const CATALOGUE_FILTERS: readonly {
  readonly id: CatalogueFilter;
  readonly label: string;
}[] = [
  { id: "all", label: "All" },
  ...CARD_TYPE_FILTERS.map((id) => ({
    id,
    label: id.charAt(0).toUpperCase() + id.slice(1),
  })),
  ...COMBAT_ROLE_FILTERS.map((id) => ({
    id,
    label: id.charAt(0).toUpperCase() + id.slice(1),
  })),
];

export function normalizeQuery(raw: string): string {
  return raw.trim().toLowerCase();
}

function isCombatRoleFilter(filter: CatalogueFilter): filter is CombatRole {
  return filter === "attack" || filter === "defense" || filter === "throw";
}

/** Hand-deck cards for the active catalogue tab. */
export function matchesCatalogueFilter(card: CardDefinition, filter: CatalogueFilter): boolean {
  if (filter === "all") return true;
  if (isCombatRoleFilter(filter)) return card.combatRole === filter;
  return card.type === filter;
}

/** Full-text match over hand-deck catalogue fields. */
export function matchesCardQuery(card: CardDefinition, query: string): boolean {
  if (query.length === 0) return true;
  const haystack = [
    card.name,
    card.id,
    card.type,
    card.combatRole ?? "",
    ...card.subtypes,
    card.rulesText,
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(query);
}

export function catalogueSearchLabel(filter: CatalogueFilter): string {
  if (filter === "all") return "Search all cards…";
  if (filter === "modify") return "Search modifies…";
  if (filter === "response") return "Search responses…";
  if (filter === "attack") return "Search attacks…";
  if (filter === "defense") return "Search defenses…";
  return "Search throws…";
}

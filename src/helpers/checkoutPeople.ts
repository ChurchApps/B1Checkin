import type { PersonInterface, VisitInterface } from "./Interfaces";

// Every selected visit must be visible to staff and covered by the same pickup list.
// A single guest may have no household, but missing IDs cannot establish a shared one.
export function checkoutPeople(visits: VisitInterface[], people: PersonInterface[], householdId?: string) {
  if (visits.some(v => !v.id || !v.personId)) throw new Error("Incomplete checkout visit");
  const ids = new Set(visits.map(v => v.personId!));
  const children = people.filter(p => p.id && ids.has(p.id));
  if (!ids.size || children.length !== ids.size || new Set(children.map(p => p.id)).size !== ids.size) {
    throw new Error("Incomplete checkout roster");
  }
  if ((!householdId && ids.size > 1) || children.some(p => (p.householdId || "") !== (householdId || ""))) {
    throw new Error("Ambiguous checkout household");
  }
  return children;
}

// Name search can return visits from several check-ins. A reprint must keep
// the original code with its own visits, even if the keypad contains partial input.
export function reprintGroups(visits: VisitInterface[]) {
  const groups = new Map<string, VisitInterface[]>();
  for (const visit of visits) {
    const code = visit.securityCode?.trim();
    if (!code || code.length !== 4) return new Map<string, VisitInterface[]>();
    const group = groups.get(code) || [];
    group.push(visit);
    groups.set(code, group);
  }
  return groups;
}

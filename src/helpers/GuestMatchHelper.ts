import type { PersonInterface } from "./Interfaces";

const clean = (value?: string) => (value || "").normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();

// Reuse a record without asking anyone only when the whole name matches inside the family being checked in.
// Every other person with that name stays a separate record, so a guest never picks up a stranger's label or pickup list.
export function findHouseholdGuest(first: string, last: string, householdId: string, people: PersonInterface[]): PersonInterface | null {
  if (!householdId) return null;
  return people.find(p => p.id && p.householdId === householdId && p.membershipStatus !== "Deceased" &&
    clean(p.name?.first) === clean(first) && clean(p.name?.last) === clean(last)) || null;
}

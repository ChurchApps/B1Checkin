import { readArrivals, writeArrivals } from "./ArrivalStore";

export interface Arrival { scope: string; digits: string; at: number; }
export const expiry = 2 * 60 * 60 * 1000;
export const maxWaiting = 50;

export function updateQueue(rows: Arrival[], scope: string, action?: string | Arrival, now = Date.now()) {
  if (!scope) throw new Error("No service selected");
  const active = rows.filter(row => row.at <= now && now - row.at < expiry);
  if (typeof action === "string") {
    if (!/^\d{4}$/.test(action)) throw new Error("Invalid phone suffix");
    if (active.length >= maxWaiting) throw new Error("Queue full");
    active.push({ scope, digits: action, at: now });
  } else if (action) {
    const index = active.findIndex(row => row.scope === scope && row.at === action.at && row.digits === action.digits);
    if (index >= 0) active.splice(index, 1);
  }
  return active;
}

let tail = Promise.resolve();
function locked<T>(run: () => Promise<T>): Promise<T> {
  const pending = tail.then(async () => typeof navigator !== "undefined" && navigator.locks
    ? await navigator.locks.request("b1arrivals", run) : run());
  tail = pending.then(() => {}, () => {});
  return pending;
}

async function edit(change: (rows: Arrival[]) => Arrival[]) {
  const previous = await readArrivals() || "[]";
  const next = change(JSON.parse(previous));
  const serialized = JSON.stringify(next);
  if (serialized !== previous) await writeArrivals(serialized);
  return next;
}

export function arrivals(scope: string, action?: string | Arrival) {
  return locked(async () => {
    const next = await edit(rows => updateQueue(rows, scope, action));
    return next.filter(row => row.scope === scope);
  });
}

// Read once for all visible services. No digits leave the store for this screen.
export function arrivalCounts(scopes: string[]) {
  return locked(async () => {
    const counts = new Map<string, number>();
    if (!scopes.length) return counts;
    const rows = await edit(stored => updateQueue(stored, scopes[0]));
    for (const row of rows) {
      if (scopes.includes(row.scope)) counts.set(row.scope, (counts.get(row.scope) || 0) + 1);
    }
    return counts;
  });
}

export function forgetArrivals(api: string, userId: string) {
  return locked(async () => {
    await edit(rows => rows.filter(row => {
      // Older anonymous lists cannot be safely assigned to a staff member.
      try {
        const [host, owner, , service] = JSON.parse(row.scope);
        return service && (host !== api || owner !== userId);
      } catch {
        return false;
      }
    }));
  });
}

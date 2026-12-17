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
export function arrivals(scope: string, action?: string | Arrival) {
  const run = async () => {
    const previous = await readArrivals() || "[]";
    const next = updateQueue(JSON.parse(previous), scope, action);
    const serialized = JSON.stringify(next);
    if (serialized !== previous) await writeArrivals(serialized);
    return next.filter(row => row.scope === scope);
  };
  const pending = tail.then(async () => typeof navigator !== "undefined" && navigator.locks
    ? await navigator.locks.request("b1arrivals", run) : run());
  tail = pending.then(() => {}, () => {});
  return pending;
}

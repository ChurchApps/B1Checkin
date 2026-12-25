import AsyncStorage from "@react-native-async-storage/async-storage";
import { endpoint, selfHosted } from "./SelfHost";

const ADDRESS_KEY = "@ServerAddress";
const PROBE_TIMEOUT_MS = 10000;

export type ServerProblem = "invalid" | "unreachable" | "notB1";

export class ServerError extends Error {
  constructor(public problem: ServerProblem) { super("Server address: " + problem); }
}

// A church running its own B1 server can point the station at it. Empty means the server this app was built for.
export class ServerHelper {
  static address = "";

  static get isOwnServer() { return selfHosted || !!this.address; }

  static async load() {
    this.address = (await AsyncStorage.getItem(ADDRESS_KEY)) || "";
  }

  static async save(address: string) {
    if (address) await AsyncStorage.setItem(ADDRESS_KEY, address);
    else await AsyncStorage.removeItem(ADDRESS_KEY);
    this.address = address;
  }

  // Turns what someone typed ("church.example.org/api/") into the API's base address.
  static parse(text: string) {
    const typed = text.trim().replace(/[?#].*$/, "").replace(/\/+$/, "").replace(/\/(health|membership|attendance)$/, "");
    try {
      return endpoint(/^[a-z][a-z\d+.-]*:\/\//i.test(typed) ? typed : "https://" + typed);
    } catch {
      throw new ServerError("invalid");
    }
  }

  // Checks that a B1 API answers. People often type their site's address, where the API is under /api.
  static async find(text: string) {
    const base = this.parse(text);
    let answered = false;
    for (const api of base.endsWith("/api") ? [base] : [base, base + "/api"]) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
      try {
        const response = await fetch(api + "/health", { signal: controller.signal });
        answered = true;
        const health = await response.json();
        if (Array.isArray(health?.modules) && ["membership", "attendance"].every(name => health.modules.includes(name))) return api;
      } catch {
        // Not here; the next candidate or the error below covers it.
      } finally {
        clearTimeout(timer);
      }
    }
    throw new ServerError(answered ? "notB1" : "unreachable");
  }
}

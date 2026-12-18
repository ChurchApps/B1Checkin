// Deferred import keeps older native runtimes without SecureStore bootable.
const storage = () => require("expo-secure-store") as typeof import("expo-secure-store");
const key = "b1arrivals";

export async function readArrivals(): Promise<string | null> {
  return storage().getItemAsync(key);
}

export async function writeArrivals(value: string) {
  if (value === "[]") await storage().deleteItemAsync(key);
  else await storage().setItemAsync(key, value);
}

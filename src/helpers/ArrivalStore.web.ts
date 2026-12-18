// Never store phone digits in localStorage. A non-exportable origin key protects
// the payload at rest. As with the session, trusted same-origin code can read it.
interface Vault { key: CryptoKey; iv: Uint8Array<ArrayBuffer>; ciphertext: ArrayBuffer; }

async function access(write?: Vault | null) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("b1arrivals", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("vault");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<Vault | undefined>((resolve, reject) => {
      const tx = db.transaction("vault", write === undefined ? "readonly" : "readwrite");
      const store = tx.objectStore("vault");
      const result = write === undefined ? store.get(1) : write ? store.put(write, 1) : store.delete(1);
      tx.oncomplete = () => resolve(write === undefined ? result.result : undefined);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function readArrivals(): Promise<string | null> {
  const vault = await access();
  if (!vault) return null;
  const data = await crypto.subtle.decrypt({ name: "AES-GCM", iv: vault.iv }, vault.key, vault.ciphertext);
  return new TextDecoder().decode(data);
}

export async function writeArrivals(value: string) {
  if (value === "[]") return void await access(null);
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(value));
  await access({ key, iv, ciphertext });
}

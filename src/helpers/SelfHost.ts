// Set by scripts/selfhost.sh: the whole build targets one church's servers.
export const selfHosted = process.env.EXPO_PUBLIC_STAGE === "selfhost";

export function endpoint(raw?: string) {
  if (!raw) throw new Error("Missing self-host endpoint");
  const url = new URL(raw);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.username || url.password || url.search || url.hash ||
      !(url.protocol === "https:" || (local && url.protocol === "http:"))) {
    throw new Error("Use HTTPS for self-host endpoints");
  }
  return url.href.replace(/\/+$/, "");
}

export function roots() {
  return {
    api: endpoint(process.env.EXPO_PUBLIC_API_ROOT),
    content: endpoint(process.env.EXPO_PUBLIC_CONTENT_ROOT),
    app: endpoint(process.env.EXPO_PUBLIC_APP_ROOT)
  };
}

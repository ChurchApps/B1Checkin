// Loopback static server. Put a TLS reverse proxy in front for LAN use.
import { createServer } from "node:http";
import { createReadStream, existsSync, statSync } from "node:fs";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(process.env.DIST_DIR || fileURLToPath(new URL("../dist/", import.meta.url))) + sep;
const index = root + "index.html";
if (!existsSync(index)) throw new Error("Run scripts/selfhost.sh first");
const types = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".png": "image/png", ".ico": "image/x-icon",
  ".svg": "image/svg+xml", ".ttf": "font/ttf", ".woff2": "font/woff2", ".jpg": "image/jpeg"
};
createServer((req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Cache-Control", "no-cache");
  if (req.method !== "GET" && req.method !== "HEAD") return res.writeHead(405).end();
  try {
    const path = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    // Kiosk state is in memory. A refresh must bootstrap login, even on a deep link.
    if (!extname(path) || extname(path) === ".html") return path === "/" ? send(index) : res.writeHead(302, { Location: "/" }).end();
    const file = resolve(root, "." + path);
    if (!file.startsWith(root) || file.includes(sep + ".") || !statSync(file).isFile()) return res.writeHead(404).end();
    return send(file);
  } catch {
    res.writeHead(404).end();
  }
  function send(file) {
    res.setHeader("Content-Type", types[extname(file)] || "application/octet-stream");
    createReadStream(file).on("error", () => res.destroy()).pipe(res);
  }
}).listen(Number(process.env.PORT || 8096), "127.0.0.1", function () {
  console.log("Kiosk listening on http://127.0.0.1:" + this.address().port);
});

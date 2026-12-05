import { promises as fs } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import type { AddressInfo } from "node:net";

const CONTENT_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".map": "application/json; charset=utf-8",
};

function isLoopbackHost(host: string | undefined): boolean {
  if (!host) return false;
  const name = host.split(":")[0]?.toLowerCase();
  return name === "127.0.0.1" || name === "localhost" || name === "[::1]";
}

export async function serveDashboard(options: { dir: string; port: number }): Promise<number> {
  const root = await fs.realpath(path.resolve(options.dir));
  const server = createServer(async (req, res) => {
    try {
      if (!isLoopbackHost(req.headers.host)) {
        res.writeHead(403).end("forbidden");
        return;
      }
      if (req.method !== "GET" && req.method !== "HEAD") {
        res.writeHead(405).end("method not allowed");
        return;
      }
      const url = new URL(req.url ?? "/", `http://${req.headers.host}`);
      let relative = decodeURIComponent(url.pathname);
      if (relative === "/") relative = "/index.html";
      if (relative.includes("\0") || relative.includes("..")) {
        res.writeHead(400).end("bad path");
        return;
      }
      const candidate = path.resolve(root, `.${relative}`);
      if (!candidate.startsWith(root)) {
        res.writeHead(403).end("forbidden");
        return;
      }
      const real = await fs.realpath(candidate);
      if (!real.startsWith(root)) {
        res.writeHead(403).end("forbidden");
        return;
      }
      const stats = await fs.stat(real);
      if (!stats.isFile()) {
        res.writeHead(404).end("not found");
        return;
      }
      const content = await fs.readFile(real);
      res.writeHead(200, {
        "content-type": CONTENT_TYPES[path.extname(real)] ?? "application/octet-stream",
        "content-length": content.length,
        "content-security-policy":
          "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; script-src 'self'; connect-src 'self'",
        "x-content-type-options": "nosniff",
        "referrer-policy": "no-referrer",
        "cache-control": "no-store",
      });
      res.end(req.method === "HEAD" ? undefined : content);
    } catch {
      res.writeHead(404).end("not found");
    }
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(options.port, "127.0.0.1", () => resolve());
  });
  const address = server.address() as AddressInfo;
  process.stdout.write(`EffectSpec dashboard: http://127.0.0.1:${address.port}\n`);

  await new Promise<void>((resolve) => {
    const stop = () => resolve();
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
  });
  await new Promise<void>((resolve) => server.close(() => resolve()));
  return 0;
}

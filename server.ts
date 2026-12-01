import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const ALLOWED_MAPS_HOSTS = new Set([
  "maps.app.goo.gl",
  "goo.gl",
  "g.co",
  "share.google",
  "www.share.google",
  "maps.google.com",
  "maps.google.co.id",
  "www.google.com",
  "www.google.co.id",
  "google.com",
  "google.co.id",
]);

function extractCoordsFromText(text: string): string | null {
  const patterns = [
    /!8m2!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/,
    /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/,
    /staticmap\?[^"']*?center=(-?\d+\.\d+)(?:,|%2C)(-?\d+\.\d+)/i,
    /[?&](?:ll|center|q)=(-?\d+\.\d+)(?:,|%2C)(-?\d+\.\d+)/i,
    /@(-?\d+\.\d+),(-?\d+\.\d+)/,
    /\[null,null,(-?\d+\.\d+),(-?\d+\.\d+)\]/,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m?.[1] && m?.[2]) {
      const lat = Number(m[1]);
      const lng = Number(m[2]);
      if (
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        lat >= -90 &&
        lat <= 90 &&
        lng >= -180 &&
        lng <= 180
      ) {
        return `${m[1]},${m[2]}`;
      }
    }
  }
  return null;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "1mb" }));

  // Resolve Google Maps short URLs (maps.app.goo.gl / goo.gl / share.google) so the embedded map shows the exact pin
  app.get("/api/maps/resolve", async (req: Request, res: Response) => {
    const rawInput =
      typeof req.query.url === "string" ? req.query.url.trim() : "";
    const urlMatch = rawInput.match(/https?:\/\/[^\s<>"{}|\\^`\[\]]+/i);
    const rawUrl = (urlMatch?.[0] || rawInput).replace(/[),.;]+$/, "").trim();
    if (!rawUrl) {
      res.status(400).json({ error: "URL tidak valid." });
      return;
    }

    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      res.status(400).json({ error: "Format URL tidak valid." });
      return;
    }

    if (
      (parsed.protocol !== "https:" && parsed.protocol !== "http:") ||
      !ALLOWED_MAPS_HOSTS.has(parsed.hostname.toLowerCase())
    ) {
      res.status(400).json({ error: "Domain URL Maps tidak didukung." });
      return;
    }

    try {
      const response = await fetch(parsed.toString(), {
        method: "GET",
        redirect: "follow",
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
          "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8",
        },
        signal: AbortSignal.timeout(6000),
      });

      const finalUrl = response.url || parsed.toString();
      const urlCoords = extractCoordsFromText(finalUrl);
      if (urlCoords) {
        res.json({ resolvedUrl: finalUrl, coords: urlCoords });
        return;
      }

      const html = (await response.text()).slice(0, 350_000);
      const htmlCoords = extractCoordsFromText(html);
      if (htmlCoords) {
        res.json({
          resolvedUrl: `https://www.google.com/maps?q=${htmlCoords}`,
          coords: htmlCoords,
        });
        return;
      }

      const metaRedirect =
        html.match(/content=["']\d+;\s*url=([^"']+)["']/i)?.[1] ||
        html.match(
          /property=["']og:url["'][^>]*content=["'](https:\/\/www\.google\.com\/maps[^"']+)["']/i
        )?.[1];
      if (metaRedirect) {
        res.json({
          resolvedUrl: metaRedirect.replace(/&amp;/g, "&"),
          coords: extractCoordsFromText(metaRedirect),
        });
        return;
      }

      res.json({ resolvedUrl: finalUrl, coords: null });
    } catch {
      res.json({ resolvedUrl: parsed.toString(), coords: null });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: "spa",
    });

    app.get("/@vite/client", (_req: Request, res: Response) => {
      res.type("application/javascript").send(`
import "/node_modules/vite/dist/client/env.mjs";
const sheetsMap = new Map();
if ("document" in globalThis) {
  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {
    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
}
const cspNonce = "document" in globalThis ? document.querySelector("meta[property=csp-nonce]")?.nonce : undefined;
let lastInsertedStyle;
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    if (cspNonce) style.setAttribute("nonce", cspNonce);
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement("afterend", style);
    }
    lastInsertedStyle = style;
  } else {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== "." && url[0] !== "/") return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return \`\${pathname}?\${queryToInject}\${search ? "&" + search.slice(1) : ""}\${hash || ""}\`;
}
export class ErrorOverlay extends (typeof HTMLElement !== "undefined" ? HTMLElement : Object) {}
`);
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (req: Request, res: Response, next) => {
      if (req.path.startsWith("/api/")) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});

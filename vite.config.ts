import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

/**
 * Stamp public/sw.js's cache VERSION with a hash of the emitted bundle, so a
 * new deploy installs a fresh cache and the old one (with its stale hashed
 * chunks and models) is evicted on activate.
 */
function stampServiceWorker(): Plugin {
  let outDir = "dist";
  let bundleNames: string[] = [];
  return {
    name: "stamp-service-worker",
    apply: "build",
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    writeBundle(_options, bundle) {
      bundleNames = Object.keys(bundle).sort();
    },
    closeBundle() {
      const swPath = resolve(outDir, "sw.js");
      if (!existsSync(swPath)) return;
      const hash = createHash("sha256")
        .update(bundleNames.join("|"))
        .digest("hex")
        .slice(0, 10);
      const src = readFileSync(swPath, "utf8");
      const stamped = src.replace(
        /const VERSION = '[^']*';/,
        `const VERSION = 'scene-${hash}';`,
      );
      if (stamped === src) {
        throw new Error(
          "stamp-service-worker: VERSION line not found in sw.js",
        );
      }
      writeFileSync(swPath, stamped);
    },
  };
}

/**
 * Serve api/leaderboard.ts under `vite dev` too, so dev matches the deployed
 * edge function (offline fallback without Upstash env) instead of a 404.
 */
function devLeaderboardApi(): Plugin {
  return {
    name: "dev-leaderboard-api",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use("/api/leaderboard", async (req, res, next) => {
        // connect also prefix-matches "/api/leaderboard.ts" (the module the
        // client imports types from); only the bare endpoint is the API.
        const path = (req.originalUrl ?? "").split("?")[0];
        if (path !== "/api/leaderboard") return next();
        try {
          let body = "";
          for await (const c of req) body += String(c);
          const headers = new Headers();
          for (const [k, v] of Object.entries(req.headers)) {
            if (typeof v === "string") headers.set(k, v);
          }
          const mod = await server.ssrLoadModule("/api/leaderboard.ts");
          const response: Response = await mod.default(
            new Request(`http://${req.headers.host}${req.originalUrl}`, {
              method: req.method,
              headers,
              body:
                req.method === "GET" || req.method === "HEAD"
                  ? undefined
                  : body,
            }),
          );
          res.statusCode = response.status;
          response.headers.forEach((v, k) => res.setHeader(k, v));
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (err) {
          server.config.logger.error(`dev-leaderboard-api: ${String(err)}`);
          res.statusCode = 500;
          res.end();
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), stampServiceWorker(), devLeaderboardApi()],
  // Pre-bundle up front so a cold dev start doesn't re-optimize mid-load
  // and briefly load two copies of React ("Invalid hook call").
  optimizeDeps: {
    include: ["zustand", "zustand/react/shallow"],
  },
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
  },
  build: {
    target: "es2022",
    sourcemap: false,
  },
});

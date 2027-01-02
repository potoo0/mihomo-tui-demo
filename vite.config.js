import { readFileSync } from "node:fs";

import tailwindcss from "@tailwindcss/vite";
import themes from "daisyui/theme/object.js";
import { defineConfig } from "vite";

import { gitInfo } from "./scripts/git-info.mjs";
import { readLocalCore } from "./scripts/local-core.mjs";

const releaseVersions = JSON.parse(
  readFileSync(new URL("./versions.json", import.meta.url), "utf8"),
);
const mihomoRelease = releaseVersions.mihomo;
const mihomoReleasePath = `/api/releases/mihomo/${mihomoRelease.version}`;
const mihomoReleaseUrl =
  `https://github.com/MetaCubeX/mihomo/releases/download/` +
  `${mihomoRelease.version}/mihomo-linux-arm64-${mihomoRelease.version}.gz`;

function releaseProxy() {
  return {
    [mihomoReleasePath]: {
      target: mihomoReleaseUrl,
      ignorePath: true,
      changeOrigin: true,
      followRedirects: true,
      headers: {
        accept: "application/octet-stream",
        "user-agent": "mihomo-tui-demo/1.0",
      },
      configure(proxy) {
        proxy.on("proxyRes", (proxyRes) => {
          proxyRes.headers["cache-control"] = "public, max-age=31536000, immutable";
          proxyRes.headers.etag = `"${mihomoRelease.sha256}"`;
          proxyRes.headers["x-release-sha256"] = mihomoRelease.sha256;
        });
      },
    },
  };
}

export default defineConfig({
  base: "./",
  define: {
    __DEMO_GIT__: JSON.stringify(gitInfo()),
    __DEMO_THEMES__: JSON.stringify(Object.keys(themes).sort()),
  },
  plugins: [tailwindcss(), {
    name: "local-mihomo",
    configureServer(server) {
      // Run before the GitHub proxy, keeping the browser's checksum check.
      server.middlewares.use(async (req, res, next) => {
        if (req.url !== mihomoReleasePath || !["GET", "HEAD"].includes(req.method)) {
          return next();
        }
        try {
          const bytes = await readLocalCore(mihomoRelease.version);
          if (!bytes) return next();
          res.setHeader("Content-Type", "application/octet-stream");
          res.setHeader("Content-Length", bytes.length);
          res.setHeader("Cache-Control", "no-store");
          res.end(bytes);
        } catch (error) {
          next(error);
        }
      });
    },
  }],
  optimizeDeps: {
    exclude: ["unkernel"],
  },
  build: {
    target: "es2022",
    sourcemap: false,
  },
  server: {
    host: "127.0.0.1",
    proxy: releaseProxy(),
  },
  preview: {
    host: "127.0.0.1",
    proxy: releaseProxy(),
  },
});

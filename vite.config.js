import { readFileSync } from "node:fs";

import { defineConfig } from "vite";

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

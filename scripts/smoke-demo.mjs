import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

import { MemoryFs, createKernel } from "unkernel/node";

import { GUEST_ENV, SETUP_SCRIPT, TUI_COMMAND } from "../src/guest-runtime.js";

const root = new URL("../public/", import.meta.url);
const distro = new URL("alpine.erofs", root);
const versions = JSON.parse(
  await readFile(new URL("../versions.json", import.meta.url), "utf8"),
);
const mihomoRelease = versions.mihomo;
const mihomoUrl =
  `https://github.com/MetaCubeX/mihomo/releases/download/` +
  `${mihomoRelease.version}/mihomo-linux-arm64-${mihomoRelease.version}.gz`;
const startupTimeoutMs = 45_000;
const memoryMiB = Number(process.env.DEMO_MEMORY_MIB ?? 200);
const memoryFallbackMiB = [160].filter((size) => size < memoryMiB);

let kernel;
let tui;

try {
  console.log("Booting pinned Alpine image through unkernel...");
  const [tuiArchive, mihomoConfig, tuiConfig, proxyProvider, ruleProvider] =
    await Promise.all([
      readFile(new URL("mihomo-tui.tar.gz.bin", root)),
      readFile(new URL("demo/mihomo.yaml", root), "utf8"),
      readFile(new URL("demo/tui.yaml", root), "utf8"),
      readFile(new URL("demo/fixtures/proxy-provider.yaml", root), "utf8"),
      readFile(new URL("demo/fixtures/rule-provider.yaml", root), "utf8"),
    ]);
  const demoFs = new MemoryFs({
    "mihomo-tui.tar.gz.bin": tuiArchive,
    demo: {
      "mihomo.yaml": mihomoConfig,
      "tui.yaml": tuiConfig,
      fixtures: {
        "proxy-provider.yaml": proxyProvider,
        "rule-provider.yaml": ruleProvider,
      },
    },
  });

  kernel = await createKernel({
    distro,
    memoryMiB,
    memoryFallbackMiB,
    mounts: {
      "/demo": demoFs,
    },
  });

  console.log(`Downloading pinned mihomo ${mihomoRelease.version}...`);
  const mihomoResponse = await fetch(mihomoUrl, { redirect: "follow" });
  if (!mihomoResponse.ok) {
    throw new Error(`mihomo download returned HTTP ${mihomoResponse.status}`);
  }
  const mihomo = new Uint8Array(await mihomoResponse.arrayBuffer());
  const actualSha256 = createHash("sha256").update(mihomo).digest("hex");
  if (actualSha256 !== mihomoRelease.sha256) {
    throw new Error(
      `mihomo checksum mismatch: expected ${mihomoRelease.sha256}, got ${actualSha256}`,
    );
  }
  demoFs.writeFile("mihomo.gz.bin", mihomo);

  console.log("Starting released mihomo core and fixtures...");
  const setup = await kernel.exec("sh", ["-lc", SETUP_SCRIPT], {
    env: GUEST_ENV,
    timeout: startupTimeoutMs,
  });
  if (setup.exitCode !== 0) {
    throw new Error(setup.stderr.trim() || setup.stdout.trim() || "setup failed");
  }

  const versionResponse = await kernel.fetch("http://127.0.0.1:19093/version");
  if (!versionResponse.ok) {
    throw new Error(`Mihomo API returned HTTP ${versionResponse.status}`);
  }
  const version = await versionResponse.json();
  console.log(`Mihomo API ready: ${version.version}`);

  console.log("Starting released mihomo-tui in a guest PTY...");
  tui = await kernel.spawn("sh", ["-lc", TUI_COMMAND], {
    cols: 120,
    rows: 40,
    env: GUEST_ENV,
  });

  const reader = tui.output.getReader();
  const chunks = [];
  let outputBytes = 0;
  const outputLoop = (async () => {
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        outputBytes += value.length;
      }
    } catch {
      // Closing the PTY ends the output stream.
    }
  })();
  const deadline = Date.now() + 5_000;
  while (Date.now() < deadline && outputBytes < 4_096) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  if (outputBytes === 0) {
    throw new Error("mihomo-tui produced no terminal output");
  }
  console.log(`TUI PTY ready: ${outputBytes} bytes of terminal output`);

  await tui.write("L");
  await new Promise((resolve) => setTimeout(resolve, 300));
  await tui.write("\x1b[A");
  await tui.write("\r");

  const runtimePath = "demo/tui.runtime.yaml";
  const runtimeDeadline = Date.now() + 4_000;
  let language;
  while (Date.now() < runtimeDeadline) {
    if (demoFs.exists(runtimePath)) {
      const match = /^\s+language:\s*(en|zh-CN)\s*$/m.exec(demoFs.readText(runtimePath));
      language = match?.[1];
      if (language) break;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  if (language !== "en") {
    throw new Error(`TUI language sidecar was not updated: ${language ?? "missing"}`);
  }
  console.log("TUI language sidecar synchronized: en");
  await reader.cancel();
  await outputLoop;
} finally {
  await tui?.close().catch(() => {});
  await kernel?.stop({ reason: "smoke test complete" }).catch(() => {});
}

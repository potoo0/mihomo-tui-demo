import xterm from "@xterm/headless";
import assert from "node:assert/strict";
import { stripVTControlCharacters } from "node:util";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

import { createKernel } from "unkernel/node";

import {
  RUNTIME_FILE,
  TUI_ARCHIVE,
  createDemoUser,
  loadGuestFiles,
  readAlpineVersion,
  setupGuest,
  spawnTui,
  writeTuiLanguage,
} from "../src/guest-runtime.js";

import { readLocalCore } from "./local-core.mjs";

const root = new URL("../public/", import.meta.url);
const distro = new URL("alpine.erofs", root);
const versions = JSON.parse(
  await readFile(new URL("../versions.json", import.meta.url), "utf8"),
);
const mihomoRelease = versions.mihomo;
const mihomoUrl =
  `https://github.com/MetaCubeX/mihomo/releases/download/` +
  `${mihomoRelease.version}/mihomo-linux-arm64-${mihomoRelease.version}.gz`;
const memoryMiB = Number(process.env.DEMO_MEMORY_MIB ?? 200);
const memoryFallbackMiB = [160].filter((size) => size < memoryMiB);

let kernel;
let tui;

try {
  console.log("Booting pinned Alpine image through unkernel...");
  const { guestFs, configFs, mounts } = await loadGuestFiles(path => readFile(new URL(path, root)));
  guestFs.writeFile(TUI_ARCHIVE, await readFile(new URL(TUI_ARCHIVE, root)));
  kernel = await createKernel({
    distro,
    memoryMiB,
    memoryFallbackMiB,
    mounts,
  });

  const alpineVersion = await readAlpineVersion(kernel);
  assert.match(alpineVersion, /^\d+\.\d+/, "Expected a version in /etc/alpine-release");
  console.log("Alpine Linux", alpineVersion);
  await createDemoUser(kernel);
  let mihomo = await readLocalCore(mihomoRelease.version);
  if (!mihomo) {
    console.log(`Downloading pinned mihomo ${mihomoRelease.version}...`);
    const response = await fetch(mihomoUrl, { redirect: "follow" });
    if (!response.ok) {
      throw new Error(`mihomo download returned HTTP ${response.status}`);
    }
    mihomo = new Uint8Array(await response.arrayBuffer());
  }
  const actualSha256 = createHash("sha256").update(mihomo).digest("hex");
  if (actualSha256 !== mihomoRelease.sha256) {
    throw new Error(
      `mihomo checksum mismatch: expected ${mihomoRelease.sha256}, got ${actualSha256}`,
    );
  }
  guestFs.writeFile("mihomo.gz.bin", mihomo);

  console.log("Starting mihomo core and fixtures...");
  const setup = await setupGuest(kernel);
  if (setup.exitCode !== 0) {
    throw new Error([setup.stdout, setup.stderr].join("\n").trim() || "setup failed");
  }

  const versionResponse = await kernel.fetch("http://127.0.0.1:19093/version");
  if (!versionResponse.ok) {
    throw new Error(`Mihomo API returned HTTP ${versionResponse.status}`);
  }
  const version = await versionResponse.json();
  console.log(`Mihomo API ready: ${version.version}`);

  console.log("Starting mihomo-tui in a guest PTY...");
  tui = await spawnTui(kernel, { cols: 120, rows: 40 });

  const reader = tui.output.getReader();
  const terminal = new xterm.Terminal({ cols: 120, rows: 40, allowProposedApi: true });
  function screen() {
    const buffer = terminal.buffer.active;
    return Array.from({ length: terminal.rows }, (_, i) =>
      buffer.getLine(buffer.baseY + i)?.translateToString(true)).join("\n");
  }
  const chunks = [];

  const outputLoop = (async () => {
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        terminal.write(value);
        chunks.push(value);
      }
    } catch {
      // Closing the PTY ends the output stream.
    }
  })();
  await expectScreen("", /Demo Standard\s*·\s*\S+ 前应用/);
  await expectScreen("L", /English/);
  await tui.write("\x1b[A");
  await tui.write("\r");

  const runtimeDeadline = Date.now() + 4_000;
  let language;
  while (Date.now() < runtimeDeadline) {
    if (configFs.exists(RUNTIME_FILE)) {
      const match = /^\s+language:\s*(en|zh-CN)\s*$/m.exec(configFs.readText(RUNTIME_FILE));
      language = match?.[1];
      if (language) break;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  if (language !== "en") {
    throw new Error(`TUI language sidecar was not updated: ${language ?? "missing"}`);
  }
  console.log("TUI language sidecar synchronized: en");

  function expectScreen(input, pattern) {
    return expectOutput(input, pattern, screen);
  }

  function recentOutput() {
    return stripVTControlCharacters(Buffer.concat(chunks).toString());
  }

  async function expectOutput(input, pattern, read = recentOutput) {
    chunks.length = 0;
    if (input) await tui.write(input);
    const deadline = Date.now() + 15_000;
    let output;
    while (Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      output = read();
      const match = output.match(pattern);
      if (match) return match[0];
    }
    throw new Error(`Expected ${pattern} after ${input}, got ${output.trim().slice(0, 1500)}`);
  }

  async function applyProfile(advanced, debug = advanced) {
    await expectScreen("\r", /stream\.example\.com:\s*127\.0\.0\.1/);
    await expectOutput("\r", /Profile\s*applied/);
    await expectOutput("q", /Configuration:\s*Applied/);

    await verifyConfig(advanced, debug);
  }

  async function api(path, method = "GET") {
    const response = await kernel.fetch(`http://127.0.0.1:19093/${path}`, { method });
    if (method === "DELETE") {
      assert.equal(response.status, 204);
      return;
    }
    assert.equal(response.status, 200);
    return response.json();
  }

  async function verifyTraffic(advanced, closedId) {
    const routes = [
      ["stream.example.com", "Demo Route"],
      ["download.example.com", "Demo Backup"],
      ["chat.example.org", "Demo Route"],
    ];
    const deadline = Date.now() + 15_000;
    while (Date.now() < deadline) {
      const { connections } = await api("connections");
      const active = routes.map(([host, group]) => connections?.find(c =>
        c.metadata.host === host && c.id !== closedId && c.download > 0 &&
        c.chains.includes(advanced ? "Custom Route" : group)
      ));
      if (active.every(Boolean)) {
        for (const c of active) assert.equal(c.metadata.destinationIP, "127.0.0.1");
        return active[0].id;
      }
      await new Promise(resolve => setTimeout(resolve, 300));
    }
    throw new Error("Expected active stream, download and chat connections on the selected routes");
  }

  async function verifyConfig(advanced, debug = advanced) {
    const config = await api("configs");
    assert.equal(config["log-level"], debug ? "debug" : "info");
    const { proxies } = await api("proxies");
    assert.equal(Boolean(proxies["Custom Direct"]), advanced);
    assert.equal(Boolean(proxies["Custom Route"]), advanced);
    const { rules } = await api("rules");
    assert.equal(rules.filter(rule => rule.proxy === "Custom Route").length, advanced ? 3 : 0);
    if (advanced) {
      assert.equal(rules[0].payload, "19093");
      assert.equal(proxies["Custom Route"].now, "Custom Direct");
    }
    console.log(`Verified Core settings (custom routing=${advanced}, debug=${debug})`);
  }

  await expectScreen("", /Demo Standard\s*·\s*applied/);
  await expectScreen("2", /stream\.example\.com/);
  await expectScreen("5", /ads\.example\.org.*REJECT/);
  await expectScreen("", /api\.example\.com/);
  await verifyTraffic(false);
  await expectScreen("7", /Demo Standard\s*·\s*applied/);
  await expectScreen("x", /Stopped/);
  const pid = await expectScreen("s", /Running \(PID \d+\)/);
  await verifyConfig(false);
  await expectScreen("\t", /Name:\s*Demo Advanced/);
  await applyProfile(true);
  await expectScreen("\x1b[Z", /Profile\s+Demo Advanced/);
  const oldPid = pid.match(/\d+/)[0];
  await expectScreen("r", new RegExp(`Running \\(PID (?!${oldPid}\\))\\d+\\)`));
  console.log("TUI stop, start and restart passed");
  await verifyConfig(true);
  const streamId = await verifyTraffic(true);
  await api(`connections/${streamId}`, "DELETE");
  await verifyTraffic(true, streamId);
  console.log("Connections, Logs, Advanced routing and automatic reconnection passed");
  await expectScreen("\t", /Name:\s*Demo Advanced/);

  // Unbind Debug Mode, leaving Custom Routing, then bind it again.
  for (const debug of [false, true]) {
    await expectOutput("o", /Override\s*bindings/);
    if (debug) await tui.write("\x1b[B");
    await tui.write(" ");
    await expectScreen("\r", /Configuration:\s*Applied/);
    await applyProfile(true, debug);
  }
  await expectScreen("\x1b[B", /Name:\s*Demo Standard/);
  await applyProfile(false);
  await expectOutput("q", /CLI: ↑/);
  const running = /Mihomo: Running \(PID \d+\)/;
  const inputLine = () => {
    const buffer = terminal.buffer.active;
    return buffer.getLine(buffer.baseY + buffer.cursorY)?.translateToString(true) ?? "";
  };
  await expectOutput("\x1b[A", /mihomo-tui core status$/, inputLine);
  await expectOutput("\x1b[A", /mihomo-tui core --help$/, inputLine);
  await expectOutput("\x1b[B", /mihomo-tui core status$/, inputLine);
  const before = await expectOutput("\r", running);
  console.log("Shell history navigation and Core status passed");
  await expectOutput("whoami; command -v mihomo-tui\r", /demo\s+\/home\/demo\/\.local\/bin\/mihomo-tui/);
  await expectOutput("sudo id -u\r", /[Pp]assword.*:/);
  await expectOutput("demo\r", /(?:^|\n)0\r?\n/);
  console.log("Guest demo authenticated with sudo");
  const after = await expectOutput("mihomo-tui core restart\r", running);
  if (before === after) throw new Error("Core restart did not change PID");
  await expectOutput("mihomo-tui core stop\r", /Mihomo: Stopped/);
  await expectOutput("mihomo-tui core install\r", /requires manage.mode: service/);
  await expectOutput("mihomo-tui core start\r", running);
  // A saved runtime language takes precedence over the base config.
  const saved = configFs.readText(RUNTIME_FILE);
  await writeTuiLanguage(kernel, "zh-CN");
  await expectScreen("mihomo-tui\r", /配置方案\s+Demo Standard/);
  await expectOutput("q", /normal/, () => terminal.buffer.active.type);
  await writeTuiLanguage(kernel, "en");
  assert.equal(configFs.readText(RUNTIME_FILE), saved);
  await expectOutput("\x1b[A", /mihomo-tui$/, inputLine);
  await expectScreen("\r", /Data directory/);
  console.log("Guest language changes preserved the other runtime settings");
  console.log("Direct CLI status, restart, stop, service refusal and start passed");
  terminal.dispose();
  await reader.cancel();
  await outputLoop;
} finally {
  await tui?.close().catch(() => {});
  await kernel?.stop({ reason: "smoke test complete" }).catch(() => {});
}

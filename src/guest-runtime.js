import { MemoryFs } from "unkernel";

const CONFIG_DIR = "/home/demo/.config/mihomo-tui";
export const RUNTIME_FILE = "config.runtime.yaml";

export const TUI_ARCHIVE = "mihomo-tui.tar.gz.bin";

const GUEST_FILES = [
  "demo/create-user.sh",
  "demo/setup.sh",
  "demo/language.sh",
  "demo/terminal.sh",
  "demo/traffic.sh",
  "demo/mihomo.yaml",
  "demo/fixtures/proxy-provider.yaml",
  "demo/fixtures/rule-provider.yaml",
];

const GUEST_ENV = Object.freeze({
  HTTP_PROXY: "http://127.0.0.1:9",
  HTTPS_PROXY: "http://127.0.0.1:9",
  ALL_PROXY: "http://127.0.0.1:9",
  NO_PROXY: "127.0.0.1,localhost",
  http_proxy: "http://127.0.0.1:9",
  https_proxy: "http://127.0.0.1:9",
  all_proxy: "http://127.0.0.1:9",
  no_proxy: "127.0.0.1,localhost",
  COLORTERM: "truecolor",
});

// Vite serves public/ over HTTP. The Node smoke test reads it from disk.
export async function loadGuestFiles(readAsset) {
  const guestFs = new MemoryFs();
  const configFs = new MemoryFs();
  await Promise.all([
    ...GUEST_FILES.map(async (path) => {
      guestFs.writeFile(path, await readAsset(path));
    }),
    readAsset("demo/tui.yaml").then((data) => configFs.writeFile("config.yaml", data)),
  ]);
  return { guestFs, configFs, mounts: { "/demo": guestFs, [CONFIG_DIR]: configFs } };
}

export async function readAlpineVersion(kernel) {
  try {
    const result = await kernel.exec("cat", ["/etc/alpine-release"], { timeout: 2_000 });
    return result.exitCode === 0 ? result.stdout.trim() : "";
  } catch {
    // Missing version metadata should not prevent the guest from starting.
    return "";
  }
}

export async function createDemoUser(kernel) {
  const result = await kernel.exec("sh", ["/demo/demo/create-user.sh"], { user: "root" });
  if (result.exitCode !== 0) throw new Error(result.stderr || result.stdout);
}

export function setupGuest(kernel) {
  return kernel.exec("sh", ["-l", "/demo/demo/setup.sh"], {
    user: "demo",
    env: GUEST_ENV,
    timeout: 45_000,
  });
}

// Write through the guest to keep its filesystem cache in sync.
export async function writeTuiLanguage(kernel, language) {
  if (language !== "en" && language !== "zh-CN") throw new Error("Unsupported language");
  const result = await kernel.exec("sh", [
    "/demo/demo/language.sh", language, CONFIG_DIR, RUNTIME_FILE,
  ], { user: "demo" });
  if (result.exitCode !== 0) throw new Error(result.stderr || result.stdout);
}

export function spawnTui(kernel, size) {
  return kernel.spawn("sh", ["-l", "/demo/demo/terminal.sh"], {
    ...size,
    user: "demo",
    env: GUEST_ENV,
  });
}

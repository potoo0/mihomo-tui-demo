import { FitAddon } from "@xterm/addon-fit";
import { Terminal } from "@xterm/xterm";
import { MemoryFs, checkSupport, createKernel } from "unkernel/web";

import "@xterm/xterm/css/xterm.css";
import releaseVersions from "../versions.json";
import { CONFIG_DIR, GUEST_ENV, RUNTIME_FILE, SETUP_SCRIPT, TUI_COMMAND, createDemoUser } from "./guest-runtime.js";
import { applyTranslations, currentLanguage, setLanguage, t } from "./i18n.js";
import "./style.css";

const ASSETS = {
  tui: "mihomo-tui.tar.gz.bin",
  distro: "alpine.erofs",
  mihomoConfig: "demo/mihomo.yaml",
  tuiConfig: "demo/tui.yaml",
  proxyProvider: "demo/fixtures/proxy-provider.yaml",
  ruleProvider: "demo/fixtures/rule-provider.yaml",
};

const terminalElement = document.querySelector("#terminal");
const terminalCard = document.querySelector("#terminal-card");
const focusHint = document.querySelector("#focus-hint");
const statusCard = document.querySelector(".status-card");
const statusOrb = document.querySelector("#status-orb");
const statusTitle = document.querySelector("#status-title");
const statusDetail = document.querySelector("#status-detail");
const terminalState = document.querySelector("#terminal-state");
const errorPanel = document.querySelector("#error-panel");
const errorTitle = document.querySelector("#error-title");
const errorDetail = document.querySelector("#error-detail");
const restartButton = document.querySelector("#restart-button");
const errorRestartButton = document.querySelector("#error-restart-button");
const fullscreenButton = document.querySelector("#fullscreen-button");
const stageElements = new Map(
  [...document.querySelectorAll("[data-stage]")].map((element) => [element.dataset.stage, element]),
);

for (const element of document.querySelectorAll("[data-release-version]")) {
  const version = releaseVersions[element.dataset.releaseVersion]?.version;
  if (version) element.textContent = version;
}

let statusState = {
  titleKey: "status.initialTitle",
  detailKey: "status.initialDetail",
  mode: "working",
};
let errorState;

function renderStatus() {
  statusTitle.textContent = t(statusState.titleKey);
  statusDetail.textContent = statusState.detailKey
    ? t(statusState.detailKey, statusState.detailVariables)
    : statusState.detailText;
  statusCard.classList.toggle("show-shortcuts", statusState.detailKey === "status.readyDetail");
  statusOrb.dataset.mode = statusState.mode;
  terminalState.textContent = t(`terminal.${statusState.mode}`);
  terminalState.dataset.mode = statusState.mode;
}

function renderErrorPanel() {
  if (!errorState) return;
  errorTitle.textContent = t(errorState.titleKey);
  errorDetail.textContent = errorState.detailText;
}

applyTranslations();
renderStatus();

const terminal = new Terminal({
  allowTransparency: true,
  convertEol: false,
  cursorBlink: true,
  cursorStyle: "block",
  fontFamily: '"SFMono-Regular", "Cascadia Code", "Liberation Mono", monospace',
  fontSize: 14,
  fontWeight: "400",
  fontWeightBold: "700",
  letterSpacing: 0,
  lineHeight: 1.12,
  scrollback: 2_000,
  theme: {
    background: "#07110f",
    foreground: "#d6e3dd",
    cursor: "#87f5c6",
    cursorAccent: "#07110f",
    selectionBackground: "#1b5141",
    black: "#07110f",
    red: "#ff7b72",
    green: "#87f5c6",
    yellow: "#f2cc75",
    blue: "#79b8ff",
    magenta: "#d2a8ff",
    cyan: "#72d6d0",
    white: "#e7f0eb",
    brightBlack: "#60756c",
    brightRed: "#ff9b92",
    brightGreen: "#a6ffda",
    brightYellow: "#ffe08a",
    brightBlue: "#a5d1ff",
    brightMagenta: "#e2c5ff",
    brightCyan: "#a1eeea",
    brightWhite: "#ffffff",
  },
});

const fitAddon = new FitAddon();
terminal.loadAddon(fitAddon);
terminal.open(terminalElement);

let kernel;
let pty;
let terminalCleanup;
let disposed = false;
let languageWatcherCleanup;

function assetUrl(path) {
  return new URL(`${import.meta.env.BASE_URL}${path}`, window.location.href).href;
}

function setStage(name, state) {
  const element = stageElements.get(name);
  if (!element) return;
  element.classList.toggle("is-active", state === "active");
  element.classList.toggle("is-done", state === "done");
  element.classList.toggle("is-error", state === "error");
}

function setStatus(titleKey, detailKey, mode = "working", detailVariables = {}) {
  statusState = { titleKey, detailKey, mode, detailVariables };
  renderStatus();
}

function writeSystem(message, tone = "muted") {
  const colors = {
    accent: "\x1b[38;2;135;245;198m",
    error: "\x1b[38;2;255;123;114m",
    muted: "\x1b[38;2;125;148;138m",
    plain: "\x1b[38;2;214;227;221m",
  };
  terminal.writeln(`${colors[tone]}${message}\x1b[0m`);
}

function showError(titleKey, detailText) {
  statusState = { titleKey, detailText, mode: "error" };
  errorState = { titleKey, detailText };
  renderStatus();
  renderErrorPanel();
  errorPanel.hidden = false;
  writeSystem(`\r\n${detailText}`, "error");
}

async function fetchAsset(path) {
  const response = await fetch(assetUrl(path));
  if (!response.ok) {
    throw new Error(t("errors.assetDownload", { path, status: response.status }));
  }
  return new Uint8Array(await response.arrayBuffer());
}

async function fetchText(path) {
  const response = await fetch(assetUrl(path));
  if (!response.ok) {
    throw new Error(t("errors.assetDownload", { path, status: response.status }));
  }
  return response.text();
}

async function loadGuestFiles() {
  const [
    tui,
    mihomoConfig,
    tuiConfig,
    proxyProvider,
    ruleProvider,
  ] = await Promise.all([
    fetchAsset(ASSETS.tui),
    fetchText(ASSETS.mihomoConfig),
    fetchText(ASSETS.tuiConfig),
    fetchText(ASSETS.proxyProvider),
    fetchText(ASSETS.ruleProvider),
  ]);

  const guestFs = new MemoryFs({
    "mihomo-tui.tar.gz.bin": tui,
    demo: {
      "mihomo.yaml": mihomoConfig,
      fixtures: {
        "proxy-provider.yaml": proxyProvider,
        "rule-provider.yaml": ruleProvider,
      },
    },
  });
  const configFs = new MemoryFs({ "config.yaml": tuiConfig });
  languageWatcherCleanup?.();
  languageWatcherCleanup = watchTuiLanguage(configFs);
  return { guestFs, configFs };
}

function sha256Hex(buffer) {
  return [...new Uint8Array(buffer)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function fetchMihomoRelease() {
  const release = releaseVersions.mihomo;
  const path = `api/releases/mihomo/${release.version}`;
  const response = await fetch(assetUrl(path), {
    headers: { accept: "application/octet-stream" },
  });
  if (!response.ok) {
    throw new Error(t("errors.releaseDownload", { status: response.status }));
  }

  const bytes = new Uint8Array(await response.arrayBuffer());
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  if (sha256Hex(digest) !== release.sha256) {
    throw new Error(t("errors.checksumMismatch"));
  }
  return bytes;
}

function runtimeConfigLanguage(raw) {
  let inUi = false;
  for (const line of raw.split(/\r?\n/)) {
    if (/^\S/.test(line)) {
      inUi = line.trim() === "ui:";
      continue;
    }
    if (!inUi) continue;
    const match = /^\s+language:\s*["']?([^"'\s]+)["']?\s*$/.exec(line);
    if (match?.[1] === "en" || match?.[1] === "zh-CN") return match[1];
  }
  return undefined;
}

function watchTuiLanguage(fs) {
  let timer;
  let stopped = false;

  const synchronize = () => {
    if (stopped || !fs.exists(RUNTIME_FILE)) return;
    let language;
    try {
      language = runtimeConfigLanguage(fs.readText(RUNTIME_FILE));
    } catch {
      return;
    }
    if (!language || language === currentLanguage()) return;
    setLanguage(language);
    applyTranslations();
    renderStatus();
    renderErrorPanel();
  };

  const unsubscribe = fs.onChange(() => {
    if (stopped) return;
    clearTimeout(timer);
    timer = setTimeout(synchronize, 75);
  });
  const interval = setInterval(synchronize, 500);

  return () => {
    stopped = true;
    clearTimeout(timer);
    clearInterval(interval);
    unsubscribe();
  };
}

function terminalSize() {
  fitAddon.fit();
  return {
    cols: Math.max(80, terminal.cols),
    rows: Math.max(24, terminal.rows),
  };
}

function bindTerminal(session) {
  terminalReset();
  // The PTY starts a shell first. Wait for the TUI to enter its alternate screen.
  let started = false;
  const bufferSubscription = terminal.buffer.onBufferChange(({ type }) => {
    if (type === "alternate") {
      started = true;
      setStage("tui", "done");
      setStatus("status.readyTitle", "status.readyDetail", "ready");
    } else if (started) {
      setStatus("status.readyTitle", "status.shellDetail", "ready");
    }
  });
  const dataSubscription = terminal.onData((data) => {
    void session.write(data);
  });
  const resizeSubscription = terminal.onResize(({ cols, rows }) => {
    void session.resize(cols, rows);
  });

  terminalCleanup = () => {
    bufferSubscription.dispose();
    dataSubscription.dispose();
    resizeSubscription.dispose();
  };

  void (async () => {
    const reader = session.output.getReader();
    try {
      while (!disposed) {
        const { done, value } = await reader.read();
        if (done) break;
        terminal.write(value);
      }
    } catch (error) {
      if (!disposed) {
        writeSystem(t("system.outputClosed", { error: error.message }), "error");
      }
    }
  })();

  void session.ended.then(({ type, code, signal }) => {
    if (disposed) return;
    terminalCleanup?.();
    terminalCleanup = undefined;
    const failed = !started || type !== "exit" || code !== 0;
    if (failed) setStage("tui", "error");
    setStatus("status.endedTitle", "status.endedDetail", failed ? "error" : "idle");
    writeSystem(`\r\n${t("system.tuiExited", { type, code: code ?? signal ?? "?" })}`, failed ? "error" : "muted");
  });
}

function terminalReset() {
  terminalResetCleanup();
  terminal.reset();
  terminal.clear();
}

function terminalResetCleanup() {
  terminalCleanup?.();
  terminalCleanup = undefined;
}

async function startDemo() {
  errorPanel.hidden = true;
  restartButton.disabled = true;
  errorRestartButton.disabled = true;
  terminalReset();
  setStage("kernel", "active");
  setStage("core", "idle");
  setStage("tui", "idle");
  setStatus("status.checkTitle", "status.checkDetail");

  writeSystem(t("system.title"), "accent");
  writeSystem(t("system.preparing"), "muted");

  try {
    const support = await checkSupport();
    if (!support.ok) {
      throw new Error(t("errors.unsupported", { problems: support.problems.join("; ") }));
    }

    setStatus("status.downloadTitle", "status.downloadDetail");
    const { guestFs, configFs } = await loadGuestFiles();

    setStatus("status.kernelTitle", "status.kernelDetail");

    kernel = await createKernel({
      distro: assetUrl(ASSETS.distro),
      memoryMiB: 200,
      memoryFallbackMiB: [160],
      mounts: {
        "/demo": guestFs,
        [CONFIG_DIR]: configFs,
      },
      onProgress(progress) {
        if (progress.stage === "download" || progress.stage === "compile") {
          setStatus("status.kernelTitle", "status.kernelProgress", "working", {
            stage: progress.stage,
          });
        }
      },
    });

    await createDemoUser(kernel);
    setStage("kernel", "done");
    setStage("core", "active");
    setStatus("status.coreTitle", "status.coreDownloadDetail");
    writeSystem(t("system.linuxReady"), "plain");

    const mihomo = await fetchMihomoRelease();
    guestFs.writeFile("mihomo.gz.bin", mihomo);

    setStatus("status.coreTitle", "status.coreDetailLong");
    const setup = await kernel.exec("sh", ["-lc", SETUP_SCRIPT], {
      user: "demo",
      env: GUEST_ENV,
      timeout: 45_000,
    });
    if (setup.exitCode !== 0) {
      const detail = [setup.stdout, setup.stderr].join("\n").trim() || t("errors.setupFailed");
      throw new Error(detail);
    }

    setStage("core", "done");
    setStage("tui", "active");
    setStatus("status.tuiTitle", "status.tuiDetailLong");

    const size = terminalSize();
    pty = await kernel.spawn("sh", ["-lc", TUI_COMMAND], {
      ...size,
      user: "demo",
      env: GUEST_ENV,
    });
    bindTerminal(pty);
    terminal.focus();
    focusHint.classList.add("is-hidden");
  } catch (error) {
    console.error(error);
    setStage("kernel", "error");
    setStage("core", "error");
    setStage("tui", "error");
    showError("errors.startTitle", error instanceof Error ? error.message : String(error));
  } finally {
    restartButton.disabled = false;
    errorRestartButton.disabled = false;
  }
}

function restartDemo() {
  window.location.reload();
}

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else {
      await terminalCard.requestFullscreen();
    }
  } catch (error) {
    console.warn("Fullscreen is unavailable", error);
  }
}

restartButton.addEventListener("click", restartDemo);
errorRestartButton.addEventListener("click", restartDemo);
fullscreenButton.addEventListener("click", toggleFullscreen);

terminalElement.addEventListener("pointerdown", () => {
  terminal.focus();
  focusHint.classList.add("is-hidden");
});

terminalElement.addEventListener("focusin", () => {
  focusHint.classList.add("is-hidden");
});

window.addEventListener("resize", () => {
  if (pty) {
    const size = terminalSize();
    void pty.resize(size.cols, size.rows);
  } else {
    fitAddon.fit();
  }
});

document.addEventListener("fullscreenchange", () => {
  requestAnimationFrame(() => {
    const size = terminalSize();
    if (pty) void pty.resize(size.cols, size.rows);
  });
});

window.addEventListener("beforeunload", () => {
  disposed = true;
  languageWatcherCleanup?.();
  terminalCleanup?.();
  void pty?.close();
  void kernel?.stop({ reason: "page closed" });
});

requestAnimationFrame(() => {
  fitAddon.fit();
  void startDemo();
});

const storageKey = "mihomo-tui-demo.theme";

function terminalTheme(style) {
  // Resolve the tokens after data-theme changes. xterm accepts CSS colors.
  const color = (name) => style.getPropertyValue(`--color-${name}`).trim();
  const background = color("base-100");
  const foreground = color("base-content");
  const primary = color("primary");
  const mix = (from, to, amount) => `color-mix(in oklab, ${from}, ${to} ${amount}%)`;

  // xterm's extended palette starts at 16. mihomo-tui uses 130 for shortcuts.
  const extendedAnsi = [];
  extendedAnsi[130 - 16] = primary;

  const ink = style.colorScheme === "dark" ? "white" : "black";
  const highlight = mix(primary, ink, 60);
  const theme = {
    background,
    foreground,
    cursor: highlight,
    cursorAccent: background,
    selectionBackground: highlight,
    selectionForeground: background,
    black: background,
    brightBlack: mix(background, foreground, 65),
    white: foreground,
    brightWhite: mix(foreground, ink, 35),
    extendedAnsi,
  };
  const roles = {
    red: "error",
    green: "success",
    yellow: "warning",
    blue: "info",
    magenta: "secondary",
    cyan: "accent",
  };
  for (const [ansi, role] of Object.entries(roles)) {
    theme[ansi] = color(role);
    const bright = "bright" + ansi[0].toUpperCase() + ansi.slice(1);
    theme[bright] = mix(theme[ansi], theme.brightWhite, 25);
  }
  return theme;
}

export function setupThemePicker(onThemeChange) {
  const picker = document.querySelector("#theme-picker");
  const toggle = picker.querySelector("summary");
  const menu = picker.querySelector("ul");
  const root = document.documentElement;

  function select(theme) {
    root.dataset.theme = theme;
    for (const button of menu.querySelectorAll("button")) {
      button.setAttribute("aria-pressed", String(button.value === theme));
    }
    const style = getComputedStyle(root);
    document.querySelector('meta[name="theme-color"]').content = style.backgroundColor;
    onThemeChange(terminalTheme(style));
  }

  for (const theme of __DEMO_THEMES__) {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.value = theme;
    button.innerHTML = `
      <span aria-hidden="true" class="flex gap-1 rounded-field bg-base-100 p-1.5 border border-base-content/15">
        <span class="size-3 rounded-full bg-primary"></span>
        <span class="size-3 rounded-full bg-secondary"></span>
        <span class="size-3 rounded-full bg-accent"></span>
        <span class="size-3 rounded-full bg-neutral"></span>
      </span>`;
    button.firstElementChild.dataset.theme = theme;
    button.append(theme[0].toUpperCase() + theme.slice(1));
    button.addEventListener("click", () => {
      select(theme);
      picker.open = false;
      toggle.focus();
      try {
        localStorage.setItem(storageKey, theme);
      } catch {
        // Storage may be disabled for this origin.
      }
    });
    item.append(button);
    menu.append(item);
  }

  let initial = root.dataset.theme;
  try {
    const saved = localStorage.getItem(storageKey);
    if (__DEMO_THEMES__.includes(saved)) initial = saved;
  } catch {
    // Keep the default theme.
  }
  select(initial);

  picker.addEventListener("toggle", () => {
    if (picker.open) {
      const active = menu.querySelector('[aria-pressed="true"]');
      menu.scrollTop = active.parentElement.offsetTop - menu.clientHeight / 2;
    }
  });
  document.addEventListener("click", (event) => {
    if (!picker.contains(event.target)) picker.open = false;
  });
  picker.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      picker.open = false;
      toggle.focus();
    }
  });
}

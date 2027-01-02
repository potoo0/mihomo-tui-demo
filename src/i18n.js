import en from "./locales/en.js";
import zhCN from "./locales/zh-CN.js";

const DEFAULT_LANGUAGE = "en";
const LANGUAGE_KEY = "mihomo-tui-demo.language";
const LOCALES = {
  "zh-CN": zhCN,
  en,
};

function supportedLanguage(value) {
  return Object.hasOwn(LOCALES, value) ? value : undefined;
}

function initialLanguage() {
  const requested = supportedLanguage(new URL(location.href).searchParams.get("lang"));
  if (requested) return requested;
  try {
    const saved = supportedLanguage(localStorage.getItem(LANGUAGE_KEY));
    if (saved) return saved;
  } catch {
    // Storage may be disabled for this origin.
  }
  const preferred = navigator.languages?.[0] || navigator.language;
  return /^zh(?:-|$)/i.test(preferred) ? "zh-CN" : DEFAULT_LANGUAGE;
}

let activeLanguage = initialLanguage();

export function currentLanguage() {
  return activeLanguage;
}

export function setLanguage(language) {
  activeLanguage = supportedLanguage(language) ?? DEFAULT_LANGUAGE;
  try {
    localStorage.setItem(LANGUAGE_KEY, activeLanguage);
  } catch {
    // Keep the in-memory choice when persistence is unavailable.
  }
  const url = new URL(location.href);
  if (url.searchParams.has("lang")) {
    url.searchParams.set("lang", activeLanguage);
    history.replaceState(history.state, "", url);
  }
}

export function t(key, variables = {}) {
  const template = LOCALES[activeLanguage]?.[key] ?? LOCALES[DEFAULT_LANGUAGE]?.[key] ?? key;
  return template.replace(/\{(\w+)\}/g, (match, name) =>
    Object.hasOwn(variables, name) ? String(variables[name]) : match,
  );
}

export function applyTranslations(root = document) {
  document.documentElement.lang = activeLanguage;
  document.title = t("meta.title");
  document.querySelector('meta[name="description"]')?.setAttribute("content", t("meta.description"));

  for (const button of root.querySelectorAll("[data-lang]")) {
    const active = button.dataset.lang === activeLanguage;
    button.setAttribute("aria-pressed", String(active));
    button.classList.toggle("btn-primary", active);
  }

  for (const element of root.querySelectorAll("[data-i18n]")) {
    element.textContent = t(element.dataset.i18n);
  }
  for (const element of root.querySelectorAll("[data-i18n-aria-label]")) {
    element.setAttribute("aria-label", t(element.dataset.i18nAriaLabel));
  }
}

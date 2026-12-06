import en from "./locales/en.js";
import zhCN from "./locales/zh-CN.js";

const DEFAULT_LANGUAGE = "zh-CN";
const LOCALES = {
  "zh-CN": zhCN,
  en,
};

function supportedLanguage(value) {
  return Object.hasOwn(LOCALES, value) ? value : undefined;
}

let activeLanguage = DEFAULT_LANGUAGE;

export function currentLanguage() {
  return activeLanguage;
}

export function setLanguage(language) {
  activeLanguage = supportedLanguage(language) ?? DEFAULT_LANGUAGE;
  return activeLanguage;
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

  for (const element of root.querySelectorAll("[data-i18n]")) {
    element.textContent = t(element.dataset.i18n);
  }
  for (const element of root.querySelectorAll("[data-i18n-aria-label]")) {
    element.setAttribute("aria-label", t(element.dataset.i18nAriaLabel));
  }
}

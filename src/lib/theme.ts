export type ThemeMode = "light" | "dark" | "winter";
export type ThemeChoice = ThemeMode | "auto";

// Start with the seasonal default for browsers that only have a legacy choice.
export const THEME_STORAGE_KEY = "ok2mkj-theme-v2";
export const SNOW_STORAGE_KEY = "ok2mkj-winter-snow";
const themeChangeEvent = "ok2mkj-theme-change";

export function pragueCalendarDate(date: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Prague",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(date);
  return {
    year: Number(parts.find(part => part.type === "year")?.value),
    month: Number(parts.find(part => part.type === "month")?.value),
    day: Number(parts.find(part => part.type === "day")?.value),
  };
}

export function resolveThemeMode(choice: string, month: number, day: number): ThemeMode {
  if (choice === "light" || choice === "dark" || choice === "winter") return choice;
  return month === 12 || (month === 1 && day <= 6) ? "winter" : "light";
}

function normalizeThemeChoice(value: string | null | undefined): ThemeChoice {
  return value === "light" || value === "dark" || value === "winter" ? value : "auto";
}

function paintAppearance(choice: ThemeChoice, theme: ThemeMode, snow: boolean) {
  const root = document.documentElement;
  root.dataset.themeChoice = choice;
  root.dataset.theme = theme === "winter" ? "dark" : theme;
  root.toggleAttribute("data-winter", theme === "winter");
  root.toggleAttribute("data-winter-snow", snow);
  root.style.colorScheme = root.dataset.theme;
}

function readStoredAppearance() {
  try {
    return {
      choice: normalizeThemeChoice(localStorage.getItem(THEME_STORAGE_KEY)),
      snow: localStorage.getItem(SNOW_STORAGE_KEY) !== "off",
    };
  } catch {
    return { choice: readThemeChoice(), snow: readSnowEnabled() };
  }
}

export function readThemeChoice(): ThemeChoice {
  return normalizeThemeChoice(document.documentElement.dataset.themeChoice);
}

// Older views still call the original two-mode API.
export function readThemeMode(): ThemeMode {
  if (typeof document === "undefined") return "light";
  const root = document.documentElement;
  if (root.hasAttribute("data-winter")) return "winter";
  return root.dataset.theme === "dark" ? "dark" : "light";
}

export function readSnowEnabled() {
  return document.documentElement.hasAttribute("data-winter-snow");
}

export function refreshAppearance(choice = readThemeChoice(), snow = readSnowEnabled()) {
  const { month, day } = pragueCalendarDate(new Date());
  paintAppearance(choice, resolveThemeMode(choice, month, day), snow);
  window.dispatchEvent(new Event(themeChangeEvent));
}

export function saveThemeChoice(choice: ThemeChoice) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, choice);
  } catch {
    // The current tab still applies the preference.
  }
  refreshAppearance(choice);
}

export const saveThemeMode = saveThemeChoice;

export function saveSnowEnabled(enabled: boolean) {
  try {
    localStorage.setItem(SNOW_STORAGE_KEY, enabled ? "on" : "off");
  } catch {
    // The current tab still applies the preference.
  }
  refreshAppearance(readThemeChoice(), enabled);
}

export function subscribeAppearance(listener: () => void) {
  window.addEventListener(themeChangeEvent, listener);
  return () => window.removeEventListener(themeChangeEvent, listener);
}

export function syncAppearance(event: StorageEvent) {
  if (event.key !== null && event.key !== THEME_STORAGE_KEY && event.key !== SNOW_STORAGE_KEY) return;
  const { choice, snow } = readStoredAppearance();
  refreshAppearance(choice, snow);
}

export const themeInitScript = `
  (() => {
    let choice = "auto";
    let snow = true;
    try {
      choice = (${normalizeThemeChoice.toString()})(localStorage.getItem("${THEME_STORAGE_KEY}"));
      snow = localStorage.getItem("${SNOW_STORAGE_KEY}") !== "off";
    } catch {}
    const { month, day } = (${pragueCalendarDate.toString()})(new Date());
    const theme = (${resolveThemeMode.toString()})(choice, month, day);
    (${paintAppearance.toString()})(choice, theme, snow);
  })();
`;

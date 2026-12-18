"use client";

import { useEffect, useSyncExternalStore, useState } from "react";

import {
  pragueCalendarDate,
  readSnowEnabled,
  readThemeChoice,
  refreshAppearance,
  saveSnowEnabled,
  saveThemeChoice,
  subscribeAppearance,
  syncAppearance,
  type ThemeChoice,
} from "@/src/lib/theme";

function christmasCountdown(date: Date) {
  const { year, month, day } = pragueCalendarDate(date);
  if ((month === 12 && day >= 24) || (month === 1 && day <= 6)) return "Krásné svátky";
  const christmas = Date.UTC(year, 11, 23, 23);
  const remaining = Math.ceil((christmas - date.getTime()) / 60_000);
  const days = Math.floor(remaining / 1440);
  const hours = Math.floor((remaining % 1440) / 60);
  const minutes = remaining % 60;
  return `${days} d · ${hours} h · ${minutes} min`;
}

export function ThemeToggle() {
  const choice = useSyncExternalStore<ThemeChoice>(subscribeAppearance, readThemeChoice, () => "auto");
  const snow = useSyncExternalStore(subscribeAppearance, readSnowEnabled, () => true);
  const [countdown, setCountdown] = useState("");

  useEffect(() => {
    let timer: number | undefined;
    function syncVisibility() {
      window.clearInterval(timer);
      document.documentElement.toggleAttribute("data-page-hidden", document.hidden);
      if (!document.hidden) {
        refreshAppearance();
        timer = window.setInterval(() => refreshAppearance(), 30_000);
      }
    }
    function updateCountdown() {
      if (document.documentElement.hasAttribute("data-winter")) setCountdown(christmasCountdown(new Date()));
    }
    const unsubscribe = subscribeAppearance(updateCountdown);
    syncVisibility();
    document.addEventListener("visibilitychange", syncVisibility);
    window.addEventListener("storage", syncAppearance);
    return () => {
      window.clearInterval(timer);
      unsubscribe();
      document.removeEventListener("visibilitychange", syncVisibility);
      window.removeEventListener("storage", syncAppearance);
    };
  }, []);

  return (
    <header className="theme-bar">
      <div className="winter-lights" aria-hidden="true" />
      <div className="theme-bar-inner">
        <div className="winter-transmission">
          <span className="winter-transmission-dot" aria-hidden="true" />
          <span>CQ XMAS DE OK2MKJ</span>
          <span className="winter-countdown" aria-label="Odpočet do Štědrého dne">{countdown || "Štědrý den"}</span>
        </div>
        <div className="theme-options">
          <label>
            <span>Motiv</span>
            <select value={choice} onChange={(event) => saveThemeChoice(event.target.value as ThemeChoice)}>
              <option value="auto">Automaticky</option>
              <option value="light">Světlý</option>
              <option value="dark">Tmavý</option>
              <option value="winter">Winter / Christmas</option>
            </select>
          </label>
          <label className="winter-snow-option">
            <input type="checkbox" checked={snow} onChange={(event) => saveSnowEnabled(event.target.checked)} />
            <span>Sněžení</span>
          </label>
        </div>
      </div>
    </header>
  );
}
